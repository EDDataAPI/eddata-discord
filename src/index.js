const http = require('node:http')
const { Client, GatewayIntentBits, REST, Routes, ActivityType } = require('discord.js')
const { RateLimiterMemory } = require('rate-limiter-flexible')
const Package = require('../package.json')
const config = require('./config')
const logger = require('./logger')
const { closeDb } = require('./db')
const { getCommodityList, searchSystems, apiGet } = require('./api/eddata-client')
const { formatShipName, formatModuleName } = require('./ui/shipyard-names')
const { allCommands, commandMap } = require('./commands')
const { startGalnetFeedTask } = require('./tasks/galnet-feed')
const { startStatusMonitorTask } = require('./tasks/status-monitor')
const { buildHudCard, ACCENT_ED_ERROR } = require('./ui/components-v2')
const metrics = require('./metrics')

const startTime = Date.now()
const userRateLimiter = new RateLimiterMemory({ points: 10, duration: 30 })

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
})

let galnetTask = null
let statusMonitorTask = null
let healthServer = null
let shuttingDown = false

async function registerSlashCommands () {
  const rest = new REST({ version: '10' }).setToken(config.DISCORD_TOKEN)
  const body = allCommands.map(cmd => cmd.data.toJSON())
  logger.info({ count: body.length }, 'Registering global Discord slash commands...')
  await rest.put(Routes.applicationCommands(config.DISCORD_CLIENT_ID), { body })
  logger.info({ count: body.length }, 'Global Discord slash commands registered')
}

async function handleAutocomplete (interaction) {
  const focused = interaction.options.getFocused(true)
  const query = String(focused.value || '').trim().toLowerCase()

  if (focused.name === 'commodity' || (interaction.commandName === 'commodity' && focused.name === 'name')) {
    const list = await getCommodityList()
    const matches = list
      .filter(c => !query || c.slug.includes(query))
      .slice(0, 25)
      .map(c => ({ name: c.label, value: c.slug }))
    await interaction.respond(matches)
    return
  }

  if (focused.name === 'system' || (interaction.commandName === 'system' && focused.name === 'name')) {
    const systems = await searchSystems(query)
    const matches = systems
      .slice(0, 25)
      .map(s => ({ name: s.systemName, value: s.systemName }))
    await interaction.respond(matches)
    return
  }

  if (focused.name === 'ship') {
    const ships = await apiGet('/v2/shipyard/ships').catch(() => [])
    const matches = (Array.isArray(ships) ? ships : [])
      .map(s => ({ slug: s.shipName, label: formatShipName(s.shipName) }))
      .filter(s => !query || s.slug.includes(query) || s.label.toLowerCase().includes(query))
      .slice(0, 25)
      .map(s => ({ name: s.label.slice(0, 100), value: s.slug }))
    await interaction.respond(matches)
    return
  }

  if (focused.name === 'module') {
    const mods = await apiGet('/v2/outfitting/modules', { search: query, limit: 25 }).catch(() => [])
    const matches = (Array.isArray(mods) ? mods : [])
      .slice(0, 25)
      .map(m => ({ name: formatModuleName(m.moduleName).slice(0, 100), value: m.moduleName }))
    await interaction.respond(matches)
    return
  }

  await interaction.respond([])
}

client.on('interactionCreate', async (interaction) => {
  if (interaction.isAutocomplete()) {
    try {
      await handleAutocomplete(interaction)
    } catch (err) {
      logger.debug({ err: err.message }, 'Autocomplete error')
    }
    return
  }

  if (!interaction.isChatInputCommand()) return

  const command = commandMap.get(interaction.commandName)
  if (!command) return

  try {
    await userRateLimiter.consume(interaction.user.id)
  } catch {
    metrics.commandsTotal.inc({ command: interaction.commandName, status: 'rate_limited' })
    await interaction.reply(buildHudCard({
      title: 'Rate Limit Reached',
      sections: ['Please wait a few seconds before sending another EDData command.'],
      accentColor: ACCENT_ED_ERROR,
      ephemeral: true
    })).catch(() => {})
    return
  }

  const isEphemeral = interaction.commandName === 'setup' || interaction.commandName === 'profile'
  try {
    await interaction.deferReply({ flags: isEphemeral ? 1 << 6 : 0 })
    await command.execute(interaction)
    metrics.commandsTotal.inc({ command: interaction.commandName, status: 'ok' })
  } catch (err) {
    metrics.commandsTotal.inc({ command: interaction.commandName, status: 'error' })
    logger.error({ err, command: interaction.commandName, guildId: interaction.guildId }, 'Slash command execution failed')
    const errorPayload = buildHudCard({
      title: 'Command Execution Failed',
      sections: ['An unexpected error occurred while querying EDData. Please try again in a moment.'],
      accentColor: ACCENT_ED_ERROR,
      ephemeral: isEphemeral
    })
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(errorPayload).catch(() => {})
    } else {
      await interaction.reply(errorPayload).catch(() => {})
    }
  }
})

client.once('clientReady', async () => {
  const guilds = await client.guilds.fetch().catch(() => client.guilds.cache)
  logger.info({
    tag: client.user.tag,
    guilds: guilds.size,
    version: Package.version
  }, 'EDData Discord Bot online')

  client.user.setPresence({
    activities: [{ name: 'EDDN Live • eddata.app', type: ActivityType.Watching }],
    status: 'online'
  })

  galnetTask = startGalnetFeedTask(client)
  statusMonitorTask = startStatusMonitorTask(client)
})

// Internal healthcheck & Prometheus metrics HTTP server
healthServer = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    if (pathname === '/health') {
      const ready = client.isReady()
      res.writeHead(ready ? 200 : 503, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      })
      res.end(JSON.stringify({
        status: ready ? 'healthy' : 'starting',
        version: Package.version,
        uptime: Math.floor((Date.now() - startTime) / 1000),
        discord: {
          ready,
          tag: client.user?.tag || null,
          pingMs: client.ws.ping
        }
      }))
      return
    }
    if (pathname === '/metrics') {
      const ready = client.isReady()
      metrics.botReadyGauge.set(ready ? 1 : 0)
      if (typeof client.ws.ping === 'number' && client.ws.ping >= 0) {
        metrics.wsPingMsGauge.set(client.ws.ping)
      }
      metrics.guildsGauge.set(client.guilds.cache.size)
      const metricsOutput = await metrics.register.metrics()
      res.writeHead(200, {
        'Content-Type': metrics.register.contentType,
        'Cache-Control': 'no-store'
      })
      res.end(metricsOutput)
      return
    }
    res.writeHead(404)
    res.end('Not Found')
  } catch (err) {
    logger.error({ err }, 'Health/metrics HTTP handler error')
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
    }
    res.end(JSON.stringify({ error: 'Internal server error' }))
  }
})

healthServer.listen(config.EDDATA_DISCORD_HEALTH_PORT, () => {
  logger.info({ port: config.EDDATA_DISCORD_HEALTH_PORT }, 'Healthcheck server listening')
})

async function shutdown (signal, exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal, exitCode }, 'Shutting down EDData Discord Bot...')
  if (galnetTask) galnetTask.stop()
  if (statusMonitorTask) statusMonitorTask.stop()
  if (healthServer) healthServer.close()
  try { await client.destroy() } catch {}
  closeDb()
  process.exit(exitCode)
}

process.on('SIGTERM', () => shutdown('SIGTERM', 0))
process.on('SIGINT', () => shutdown('SIGINT', 0))
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'))
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception — shutting down')
  shutdown('uncaughtException', 1)
})

;(async () => {
  try {
    await registerSlashCommands()
    await client.login(config.DISCORD_TOKEN)
  } catch (err) {
    logger.fatal({ err }, 'Failed to start EDData Discord Bot')
    process.exit(1)
  }
})()

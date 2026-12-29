const { Registry, Counter, Gauge, collectDefaultMetrics } = require('@prometheus-io/client')

const register = new Registry()
collectDefaultMetrics({
  register,
  prefix: 'eddata_discord_'
})

const botReadyGauge = new Gauge({
  name: 'eddata_discord_ready',
  help: '1 if the Discord gateway connection is ready, 0 otherwise',
  registers: [register]
})

const wsPingMsGauge = new Gauge({
  name: 'eddata_discord_ws_ping_ms',
  help: 'Discord WebSocket gateway ping in milliseconds',
  registers: [register]
})

const guildsGauge = new Gauge({
  name: 'eddata_discord_guilds_total',
  help: 'Total Discord servers (guilds) the bot is connected to',
  registers: [register]
})

const commandsTotal = new Counter({
  name: 'eddata_discord_commands_total',
  help: 'Total Discord slash commands executed',
  labelNames: ['command', 'status'],
  registers: [register]
})

const serviceUpGauge = new Gauge({
  name: 'eddata_discord_service_up',
  help: '1 if monitored EDData service is reachable, 0 if down',
  labelNames: ['service'],
  registers: [register]
})

const alertsSentTotal = new Counter({
  name: 'eddata_discord_alerts_sent_total',
  help: 'Total status alerts dispatched to Discord channels',
  labelNames: ['service', 'state'],
  registers: [register]
})

module.exports = {
  register,
  botReadyGauge,
  wsPingMsGauge,
  guildsGauge,
  commandsTotal,
  serviceUpGauge,
  alertsSentTotal
}

const { SlashCommandBuilder } = require('discord.js')
const Package = require('../../package.json')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  section,
  mediaGallery,
  linkButton,
  formatNumber,
  formatRelativeTime,
  ACCENT_ED_CYAN,
  ACCENT_ED_GREEN
} = require('../ui/components-v2')
const { renderStatusChart } = require('../ui/charts')

const data = new SlashCommandBuilder()
  .setName('status')
  .setDescription('View live EDData platform health, versions, and database statistics')

async function execute (interaction) {
  const [stats, dbHealth, version, guilds] = await Promise.all([
    apiGet('/v2/stats').catch(() => null),
    apiGet('/api/health/database').catch(() => null),
    apiGet('/v2/version').catch(() => null),
    interaction.client.guilds.fetch().catch(() => interaction.client.guilds.cache)
  ])

  const systems = Math.max(stats?.systems || 0, dbHealth?.database?.systems || 0)
  const stations = Math.max(stats?.stations?.stations || 0, dbHealth?.database?.stations || 0)
  const carriers = stats?.stations?.carriers || 0
  const orders = stats?.trade?.orders || 0
  const markets = stats?.trade?.markets || 0
  const memMB = Math.round(process.memoryUsage().rss / 1024 / 1024)
  const pingMs = Math.max(0, Math.round(interaction.client.ws.ping || 0))
  const dbOk = Boolean(dbHealth?.database?.connected)
  const updatedStr = stats?.timestamp ? formatRelativeTime(stats.timestamp) : ''

  const servicesSection = section([
    '### ⚙️ Services & Runtime',
    [
      `🤖 **Discord Bot:** \`v${Package.version}\` (\`${memMB} MB\` RAM • \`${guilds.size}\` Servers • \`${pingMs} ms\` • Node \`${process.version}\`)`,
      `🔌 **REST API:** \`v${version?.version || '?'}\``,
      `🗄️ **SQLite Databases:** ${dbOk ? '🟢 Connected (WAL)' : '🟠 Checking…'}`
    ].join('\n')
  ], linkButton('Uptime Monitor', config.EDDATA_STATUS_URL))

  const galaxySection = section([
    '### 🌌 Live Galaxy Telemetry',
    [
      `✨ **Star Systems:** \`${formatNumber(systems)}\``,
      `🛰️ **Stations:** \`${formatNumber(stations)}\``,
      `🚀 **Fleet Carriers:** \`${formatNumber(carriers)}\``,
      `🏪 **Active Markets:** \`${formatNumber(markets)}\``,
      `📦 **Trade Orders:** \`${formatNumber(orders)}\``
    ].join('\n'),
    updatedStr ? `-# Stats refreshed${updatedStr}` : null
  ], linkButton('Live Metrics', 'https://metrics.eddata.app'))

  const devSection = section([
    '### 📖 Developer & OpenAPI 3.1',
    'Open REST API v2 • Live EDDN (Market, Mining, Shipyard, Outfitting, Powerplay) • `180 req/min`'
  ], linkButton('API Docs', `${config.EDDATA_WWW_URL}/api-docs`))

  const sections = []
  const files = []

  try {
    const png = renderStatusChart({ systems, stations, carriers, markets, orders, memMB, pingMs })
    if (png) {
      files.push({ attachment: png, name: 'status-hud.png' })
      sections.push(mediaGallery('status-hud.png', 'EDData Platform Telemetry HUD'))
    }
  } catch {}

  sections.push(servicesSection, galaxySection, devSection)

  return interaction.editReply(buildHudCard({
    title: '📡 EDData Platform Status',
    headerInfo: dbOk ? '🟢 **All Systems Operational**' : '🟠 **Degraded Telemetry**',
    sections,
    files,
    accentColor: dbOk ? ACCENT_ED_GREEN : ACCENT_ED_CYAN,
    buttons: [
      linkButton('EDData.app', config.EDDATA_WWW_URL),
      linkButton('Live Metrics', 'https://metrics.eddata.app'),
      linkButton('Status', config.EDDATA_STATUS_URL),
      linkButton('Donate', config.EDDATA_DONATE_URL)
    ]
  }))
}

module.exports = { data, execute }

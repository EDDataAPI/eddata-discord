const { SlashCommandBuilder } = require('discord.js')
const Package = require('../../package.json')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  ACCENT_ED_CYAN
} = require('../ui/components-v2')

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

  const summary = [
    `**Bot Version:** \`v${Package.version}\` • **API Version:** \`v${version?.version || '?'}\``,
    `**Connected Servers:** \`${guilds.size}\` • **Bot RAM:** \`${memMB} MB\``,
    `**Database Status:** ${dbHealth?.database?.connected ? '🟢 Connected' : '🟠 Unknown'}`
  ].join('\n')

  const dbLines = [
    `**Star Systems:** \`${systems.toLocaleString('en-US')}\` • **Stations:** \`${stations.toLocaleString('en-US')}\` • **Fleet Carriers:** \`${carriers.toLocaleString('en-US')}\``,
    `**Trade Orders:** \`${orders.toLocaleString('en-US')}\` • **Active Markets:** \`${markets.toLocaleString('en-US')}\``
  ].join('\n')

  return interaction.editReply(buildHudCard({
    title: '📡 EDData Platform Status',
    sections: [summary, dbLines],
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons([linkButton('API Docs', `${config.EDDATA_WWW_URL}/api-docs`)])
  }))
}

module.exports = { data, execute }

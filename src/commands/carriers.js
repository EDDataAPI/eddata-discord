const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatNumber,
  formatRelativeTime,
  ACCENT_ED_ORANGE
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('carriers')
  .setDescription('Browse or search live Fleet Carriers in EDData')
  .addStringOption(opt =>
    opt.setName('search')
      .setDescription('Filter by Carrier callsign/name or Star System')
      .setRequired(false)
  )
  .addStringOption(opt =>
    opt.setName('access')
      .setDescription('Filter by docking access')
      .addChoices(
        { name: 'Public (all)', value: 'all' },
        { name: 'Squadron & Friends', value: 'squadronFriends' },
        { name: 'Private (none)', value: 'none' }
      )
      .setRequired(false)
  )

async function execute (interaction) {
  const query = interaction.options.getString('search')?.trim().toLowerCase() || ''
  const access = interaction.options.getString('access') || ''

  const carriers = await apiGet('/v2/stations', { type: 'FleetCarrier', limit: 500 }) || []
  const filtered = carriers.filter(c => {
    if (access && c.carrierDockingAccess !== access) return false
    if (query) {
      return (c.stationName || '').toLowerCase().includes(query) ||
        (c.systemName || '').toLowerCase().includes(query)
    }
    return true
  })

  const top = filtered.slice(0, 8)
  const body = top.length > 0
    ? top.map((c, idx) =>
        `**${idx + 1}.** \`${c.stationName}\` — **${c.systemName || 'System unknown'}**\n` +
        `-# Docking: \`${c.carrierDockingAccess || 'unknown'}\`${formatRelativeTime(c.updatedAt)}`
    ).join('\n')
    : 'No matching Fleet Carriers found.'

  const filterSummary = [
    query ? `Query: \`${query}\`` : null,
    access ? `Access: \`${access}\`` : null
  ].filter(Boolean).join(' • ')

  return interaction.editReply(buildHudCard({
    title: '🚀 Live Fleet Carriers',
    headerInfo: `**${formatNumber(filtered.length)} matching**${filterSummary ? ` • ${filterSummary}` : ''} • Showing top ${top.length}`,
    sections: [body],
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('All Carriers', `${config.EDDATA_WWW_URL}/fleetcarriers`)])
  }))
}

module.exports = { data, execute }

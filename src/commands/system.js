const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatPad,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('system')
  .setDescription('Inspect a star system: coordinates, Powerplay, stations & markets')
  .addStringOption(opt =>
    opt.setName('name')
      .setDescription('Star system name (e.g. Sol, Shinrarta Dezhra)')
      .setRequired(true)
      .setAutocomplete(true)
  )

async function execute (interaction) {
  const name = interaction.options.getString('name', true).trim()
  const system = await apiGet(`/v2/system/name/${encodeURIComponent(name)}`)

  if (!system) {
    return interaction.editReply(buildHudCard({
      title: `System Not Found — ${name}`,
      sections: [`No star system matching **${name}** is currently indexed in EDData.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const stations = await apiGet(`/v2/system/address/${system.systemAddress}/stations`) || []
  const permanentStations = stations.filter(s => s.stationType !== 'FleetCarrier')
  const carriers = stations.filter(s => s.stationType === 'FleetCarrier')

  const coords = `${Number(system.systemX).toFixed(2)} / ${Number(system.systemY).toFixed(2)} / ${Number(system.systemZ).toFixed(2)}`
  const powerplayLine = system.controllingPower
    ? `**Powerplay:** ${system.controllingPower}${system.powerplayState ? ` (${system.powerplayState})` : ''}`
    : '**Powerplay:** Unoccupied / Unknown'

  const overview = [
    `**System Address:** \`${system.systemAddress}\``,
    `**Coordinates (X/Y/Z):** \`${coords}\``,
    powerplayLine,
    `**Stations:** ${permanentStations.length} permanent • **Fleet Carriers:** ${carriers.length}`
  ].join('\n')

  const stationLines = permanentStations.slice(0, 6).map(s =>
    `• **${s.stationName}** — ${s.stationType || 'Station'} • Pad \`${formatPad(s.maxLandingPadSize)}\`${s.primaryEconomy ? ` • ${s.primaryEconomy}` : ''}`
  )

  const sections = [overview]
  if (stationLines.length > 0) {
    sections.push(`**Key Stations**\n${stationLines.join('\n')}`)
  }

  const webUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(system.systemName.replaceAll(' ', '_'))}`

  return interaction.editReply(buildHudCard({
    title: `🌌 ${system.systemName}`,
    sections,
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('Open System Map', webUrl)])
  }))
}

module.exports = { data, execute }

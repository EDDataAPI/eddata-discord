const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  section,
  mediaGallery,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatStationBadge,
  formatNumber,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { renderSystemChart } = require('../ui/charts')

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
      headerInfo: 'No matching star system is currently indexed in EDData.',
      sections: [],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const stations = await apiGet(`/v2/system/address/${system.systemAddress}/stations`) || []
  const permanentStations = stations.filter(s => s.stationType !== 'FleetCarrier')
  const carriers = stations.filter(s => s.stationType === 'FleetCarrier')

  const coords = `${Number(system.systemX).toFixed(2)} / ${Number(system.systemY).toFixed(2)} / ${Number(system.systemZ).toFixed(2)}`
  const powerplayLine = system.controllingPower
    ? `⚡ **Powerplay:** **${system.controllingPower}**${system.powerplayState ? ` (\`${system.powerplayState}\`)` : ''}`
    : '⚡ **Powerplay:** Unoccupied / Unknown'

  const webUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(system.systemName.replaceAll(' ', '_'))}`

  const overviewSection = section([
    '### 🧭 Navigation & Territory',
    [
      `🆔 **System Address:** \`${system.systemAddress}\``,
      `📐 **Coordinates (X/Y/Z):** \`${coords}\``,
      powerplayLine,
      `🛰️ **Stations:** \`${formatNumber(permanentStations.length)}\` • 🚀 **Fleet Carriers:** \`${formatNumber(carriers.length)}\``
    ].join('\n')
  ], linkButton('System Map', webUrl))

  const sections = []
  const files = []

  try {
    const png = renderSystemChart({ system, permanentCount: permanentStations.length, carrierCount: carriers.length })
    if (png) {
      files.push({ attachment: png, name: 'system-hud.png' })
      sections.push(mediaGallery('system-hud.png', `${system.systemName} Telemetry HUD`))
    }
  } catch {}

  sections.push(overviewSection)

  if (permanentStations.length > 0) {
    const stationLines = permanentStations.slice(0, 6).map(s =>
      `• **${s.stationName}** ${formatStationBadge(s)} — ${s.stationType || 'Station'}${s.primaryEconomy ? ` • ${s.primaryEconomy}` : ''}`
    )
    sections.push(`### 🛰️ Key Stations (Pad \`${formatPad(Math.max(...permanentStations.map(s => s.maxLandingPadSize || 0)))}\` max)\n${stationLines.join('\n')}`)
  }

  return interaction.editReply(buildHudCard({
    title: `🌌 ${system.systemName}`,
    headerInfo: system.controllingPower
      ? `⚡ **${system.controllingPower}**${system.powerplayState ? ` • ${system.powerplayState}` : ''}`
      : 'Independent / Unoccupied System',
    sections,
    files,
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('Open System', webUrl)])
  }))
}

module.exports = { data, execute }

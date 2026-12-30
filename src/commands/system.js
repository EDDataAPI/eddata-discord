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
  formatRelativeTime,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { renderSystemChart } = require('../ui/charts')
const { findGalacticRegion } = require('../utils/codex-regions')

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

  const [stationsData, ringsData] = await Promise.all([
    apiGet(`/v2/system/address/${system.systemAddress}/stations`).catch(() => []),
    apiGet(`/v2/system/name/${encodeURIComponent(system.systemName)}/rings`).catch(() => null)
  ])
  const stations = Array.isArray(stationsData) ? stationsData : []
  const permanentStations = stations.filter(s => s.stationType !== 'FleetCarrier')
  const carriers = stations.filter(s => s.stationType === 'FleetCarrier')
  const rings = Array.isArray(ringsData?.rings) ? ringsData.rings : (Array.isArray(ringsData) ? ringsData : [])
  const totalHotspots = rings.reduce((acc, r) => acc + (Array.isArray(r.hotspots) ? r.hotspots.reduce((s, h) => s + (h.count || 1), 0) : 0), 0)

  const coords = `${Number(system.systemX).toFixed(2)} / ${Number(system.systemY).toFixed(2)} / ${Number(system.systemZ).toFixed(2)}`
  const region = findGalacticRegion(system.systemX, system.systemY, system.systemZ)
  const ppUpdated = system.powerplayUpdatedAt ? formatRelativeTime(system.powerplayUpdatedAt) : ''
  const powersList = Array.isArray(system.powers) && system.powers.length > 0 ? system.powers : []
  const powerplayLine = system.controllingPower
    ? `⚡ **Powerplay:** **${system.controllingPower}**${system.powerplayState ? ` (\`${system.powerplayState}\`)` : ''}${ppUpdated}`
    : (powersList.length > 0
        ? `⚡ **Powerplay:** Contested (${powersList.slice(0, 3).join(', ')})${ppUpdated}`
        : `⚡ **Powerplay:** Unoccupied / Unknown${ppUpdated}`)
  const ringsLine = rings.length > 0
    ? `⛏️ **Mining Rings:** \`${formatNumber(rings.length)}\` ring(s)${totalHotspots > 0 ? ` • \`${formatNumber(totalHotspots)}\` hotspots` : ''}`
    : null

  const webUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(system.systemName.replaceAll(' ', '_'))}`

  const overviewSection = section([
    '### 🧭 Navigation & Territory',
    [
      `🆔 **System Address:** \`${system.systemAddress}\``,
      `📐 **Coordinates (X/Y/Z):** \`${coords}\`${region ? ` • 🌍 **${region}**` : ''}`,
      powerplayLine,
      `🛰️ **Stations:** \`${formatNumber(permanentStations.length)}\` • 🚀 **Fleet Carriers:** \`${formatNumber(carriers.length)}\``,
      ringsLine
    ].filter(Boolean).join('\n')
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

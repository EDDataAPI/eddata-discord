const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getFrontierProfile } = require('../api/auth-client')
const { getGuildConfig, getUserProfile } = require('../db')
const {
  buildHudCard,
  section,
  mediaGallery,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatStationBadge,
  formatNumber,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { renderNearestChart } = require('../ui/charts')

const SERVICES = [
  { name: 'Material Trader', value: 'material-trader' },
  { name: 'Technology Broker', value: 'technology-broker' },
  { name: 'Interstellar Factors', value: 'interstellar-factors' },
  { name: 'Black Market', value: 'black-market' },
  { name: 'Universal Cartographics', value: 'universal-cartographics' },
  { name: 'Vista Genomics', value: 'vista-genomics' },
  { name: 'Pioneer Supplies', value: 'pioneer-supplies' },
  { name: 'Bartender', value: 'bartender' },
  { name: 'Shipyard', value: 'shipyard' },
  { name: 'Outfitting', value: 'outfitting' },
  { name: 'Engineer', value: 'engineer' },
  { name: 'Search & Rescue', value: 'search-and-rescue' },
  { name: 'Apex Interstellar', value: 'apex-interstellar' },
  { name: 'Frontline Solutions', value: 'frontline-solutions' },
  { name: 'Contacts', value: 'contacts' },
  { name: 'Refuel', value: 'refuel' },
  { name: 'Repair', value: 'repair' }
]

const data = new SlashCommandBuilder()
  .setName('nearest')
  .setDescription('Find the nearest station offering a specific service')
  .addStringOption(opt =>
    opt.setName('service')
      .setDescription('Station service to search for')
      .setRequired(true)
      .addChoices(...SERVICES)
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (defaults to your /profile or server home system)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addIntegerOption(opt =>
    opt.setName('pad')
      .setDescription('Minimum landing pad size')
      .addChoices(
        { name: 'Small (S+)', value: 1 },
        { name: 'Medium (M+)', value: 2 },
        { name: 'Large (L)', value: 3 }
      )
      .setRequired(false)
  )

async function execute (interaction) {
  const service = interaction.options.getString('service', true)
  const explicitSystem = interaction.options.getString('system')?.trim()
  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem
  const pad = interaction.options.getInteger('pad') || userProfile?.defaultPad || 1

  if (!system) {
    return interaction.editReply(buildHudCard({
      title: 'Reference System Required',
      subtitle: 'No system specified, and no personal or server default is set',
      sections: [
        'Please pass a `system` parameter, save your personal location with **`/profile set system:<Star System>`**, or ask an admin to set a server default with **`/setup home-system`**.'
      ],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const results = await apiGet(
    `/v2/system/name/${encodeURIComponent(system)}/nearest/${encodeURIComponent(service)}`,
    { minLandingPadSize: pad }
  )

  const list = Array.isArray(results) ? results.slice(0, 8) : []
  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `No ${service} Found Near ${system}`,
      subtitle: `Minimum Landing Pad: ${formatPad(pad)}+`,
      sections: [`No stations with **${service}** (Pad \`${formatPad(pad)}+\`) were found near **${system}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const label = SERVICES.find(s => s.value === service)?.name || service
  const originSource = explicitSystem
    ? ''
    : (frontier?.currentSystem ? ' *(Live Frontier)*' : (userProfile?.homeSystem ? ' *(Profile)*' : ' *(Server)*'))
  const systemUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(system.replaceAll(' ', '_'))}`

  const best = list[0]
  const bestUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent((best.systemName || system).replaceAll(' ', '_'))}`
  const closestSection = section([
    `### 🏆 Closest Match — ${best.stationName}`,
    [
      `📍 **System:** **${best.systemName}** (\`${best.distance} Ly\`)`,
      `🛰️ **Type:** ${best.stationType || 'Station'} • **Pad:** ${formatStationBadge(best)}${best.distanceToArrival ? ` • **Arrival:** \`${formatNumber(Math.round(best.distanceToArrival))} Ls\`` : ''}`
    ].join('\n')
  ], linkButton('Open System', bestUrl))

  const sections = []
  const files = []

  try {
    const png = renderNearestChart({ serviceLabel: label, system, padLabel: formatPad(pad), rows: list })
    if (png) {
      files.push({ attachment: png, name: 'nearest-chart.png' })
      sections.push(mediaGallery('nearest-chart.png', `Nearest ${label} from ${system}`))
    }
  } catch {}

  sections.push(closestSection)

  if (list.length > 1) {
    const otherLines = list.slice(1, 6).map((s, idx) =>
      `**${idx + 2}.** \`${s.distance} Ly\` — **${s.stationName}** (${s.systemName}) ${formatStationBadge(s)} • *${s.stationType || 'Station'}*${s.distanceToArrival ? ` • \`${formatNumber(Math.round(s.distanceToArrival))} Ls\`` : ''}`
    )
    sections.push(`### 📋 More Nearby Stations\n${otherLines.join('\n')}`)
  }

  return interaction.editReply(buildHudCard({
    title: `🧭 Nearest ${label}`,
    headerInfo: `📍 **Origin:** **${system}**${originSource} • **Pad:** \`${formatPad(pad)}+\` • **Top ${Math.min(list.length, 6)}**`,
    sections,
    files,
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons([linkButton(`Origin: ${system}`, systemUrl)])
  }))
}

module.exports = { data, execute }

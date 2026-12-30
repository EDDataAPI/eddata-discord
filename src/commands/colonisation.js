const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getFrontierProfile } = require('../api/auth-client')
const { getGuildConfig, getUserProfile } = require('../db')
const {
  buildHudCard,
  section,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatStationBadge,
  formatNumber,
  formatCredits,
  formatRelativeTime,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const COLONISATION_MATERIALS = [
  { name: 'Steel', value: 'steel' },
  { name: 'Titanium', value: 'titanium' },
  { name: 'Aluminium', value: 'aluminium' },
  { name: 'CMM Composite', value: 'cmmcomposite' },
  { name: 'Liquid Oxygen', value: 'liquidoxygen' },
  { name: 'Insulating Membrane', value: 'insulatingmembrane' },
  { name: 'Ceramic Composites', value: 'ceramiccomposites' },
  { name: 'Polymers', value: 'polymers' },
  { name: 'Water', value: 'water' },
  { name: 'Computer Components', value: 'computercomponents' },
  { name: 'Copper', value: 'copper' },
  { name: 'Semiconductors', value: 'semiconductors' },
  { name: 'Superconductors', value: 'superconductors' },
  { name: 'Structural Regulators', value: 'structuralregulators' },
  { name: 'Emergency Power Cells', value: 'emergencypowercells' }
]

const data = new SlashCommandBuilder()
  .setName('colonisation')
  .setDescription('Find nearest high-stock stations supplying Trailblazers construction materials')
  .addStringOption(opt =>
    opt.setName('material')
      .setDescription('Construction commodity to source')
      .setRequired(true)
      .addChoices(...COLONISATION_MATERIALS)
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Target colonisation system (defaults to your /profile or server home)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addIntegerOption(opt =>
    opt.setName('max_distance')
      .setDescription('Max distance in Ly (default 150)')
      .setMinValue(10)
      .setMaxValue(500)
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('min_stock')
      .setDescription('Minimum available stock in tons (default 500)')
      .setMinValue(1)
      .setMaxValue(100000)
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('pad')
      .setDescription('Minimum landing pad size (default Large)')
      .addChoices(
        { name: 'Small (S+)', value: 1 },
        { name: 'Medium (M+)', value: 2 },
        { name: 'Large (L)', value: 3 }
      )
      .setRequired(false)
  )

async function execute (interaction) {
  const material = interaction.options.getString('material', true)
  const explicitSystem = interaction.options.getString('system')?.trim()
  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem
  const maxDistance = interaction.options.getInteger('max_distance') || 150
  const minStock = interaction.options.getInteger('min_stock') || 500
  const pad = interaction.options.getInteger('pad') || 3

  if (!system) {
    return interaction.editReply(buildHudCard({
      title: 'Target System Required',
      sections: ['Please pass a `system` parameter or configure your home system via **`/profile set`** or **`/setup home-system`**.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const results = await apiGet(
    `/v2/system/name/${encodeURIComponent(system)}/commodity/name/${encodeURIComponent(material)}/nearby/exports`,
    {
      maxDistance,
      minVolume: minStock,
      minLandingPadSize: pad,
      fleetCarriers: 'false',
      sort: 'distance'
    }
  )

  const label = COLONISATION_MATERIALS.find(m => m.value === material)?.name || material
  const list = Array.isArray(results) ? results.slice(0, 8) : []

  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `No ${label} Supply Near ${system}`,
      sections: [`No non-carrier stations with at least **${formatNumber(minStock)}t** of **${label}** (Pad \`${formatPad(pad)}+\`) within **${maxDistance} Ly** of **${system}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const best = list[0]
  const bestUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent((best.systemName || system).replaceAll(' ', '_'))}`
  const closestSection = section([
    `### 🏗️ Nearest Supply — ${best.stationName}`,
    [
      `📍 **System:** **${best.systemName}** (\`${best.distance} Ly\`)`,
      `📦 **Stock:** \`${formatNumber(best.stock)}t\` • 💰 **Buy:** \`${formatCredits(best.buyPrice)}\` • **Pad:** ${formatStationBadge(best)}${formatRelativeTime(best.updatedAt)}`
    ].join('\n')
  ], linkButton('Open System', bestUrl))

  const sections = [closestSection]
  if (list.length > 1) {
    const more = list.slice(1, 8).map((row, idx) =>
      `**${idx + 2}.** \`${row.distance} Ly\` — **${row.stationName}** (${row.systemName}) ${formatStationBadge(row)} • \`${formatNumber(row.stock)}t\` @ \`${formatCredits(row.buyPrice)}\``
    )
    sections.push(`### 📋 More Supply Stations\n${more.join('\n')}`)
  }

  const webUrl = `${config.EDDATA_WWW_URL}/commodity/${encodeURIComponent(material)}/exporters`
  return interaction.editReply(buildHudCard({
    title: `🏗️ Colonisation Supply — ${label}`,
    headerInfo: `📍 **Target:** **${system}** • **Radius:** \`${maxDistance} Ly\` • **Min Stock:** \`${formatNumber(minStock)}t\` • **Pad:** \`${formatPad(pad)}+\``,
    sections,
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton(`All ${label} Exporters`, webUrl)])
  }))
}

module.exports = { data, execute }

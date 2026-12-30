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
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const TRADER_TYPES = [
  { name: 'Raw Materials (Extraction / Refinery)', value: 'raw', economies: ['Extraction', 'Refinery'] },
  { name: 'Manufactured Materials (Industrial)', value: 'manufactured', economies: ['Industrial'] },
  { name: 'Encoded Data (High Tech / Military)', value: 'encoded', economies: ['HighTech', 'High Tech', 'Military'] }
]

const data = new SlashCommandBuilder()
  .setName('materials')
  .setDescription('Find the nearest Material Trader by category (Raw, Manufactured, or Encoded)')
  .addStringOption(opt =>
    opt.setName('category')
      .setDescription('Material Trader category')
      .setRequired(true)
      .addChoices(...TRADER_TYPES.map(t => ({ name: t.name, value: t.value })))
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (defaults to your /profile or server home)')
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
  const category = interaction.options.getString('category', true)
  const explicitSystem = interaction.options.getString('system')?.trim()
  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem
  const pad = interaction.options.getInteger('pad') || userProfile?.defaultPad || 1

  if (!system) {
    return interaction.editReply(buildHudCard({
      title: 'Reference System Required',
      sections: ['Please pass a `system` parameter or configure your home system via **`/profile set`** or **`/setup home-system`**.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const results = await apiGet(
    `/v2/system/name/${encodeURIComponent(system)}/nearest/material-trader`,
    { minLandingPadSize: pad }
  )

  const traderDef = TRADER_TYPES.find(t => t.value === category) || TRADER_TYPES[0]
  const all = Array.isArray(results) ? results : []
  const matching = all
    .filter(s => traderDef.economies.some(e => (s.primaryEconomy || '').toLowerCase() === e.toLowerCase()))
    .slice(0, 6)
  const list = matching.length > 0 ? matching : all.slice(0, 6)

  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `No ${traderDef.name} Found`,
      sections: [`No Material Traders (Pad \`${formatPad(pad)}+\`) were found near **${system}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const best = list[0]
  const bestUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent((best.systemName || system).replaceAll(' ', '_'))}`
  const closestSection = section([
    `### 🧪 Closest Trader — ${best.stationName}`,
    [
      `📍 **System:** **${best.systemName}** (\`${best.distance} Ly\`)`,
      `🛰️ **Economy:** ${best.primaryEconomy || 'Unknown'} • **Pad:** ${formatStationBadge(best)}${best.distanceToArrival ? ` • **Arrival:** \`${formatNumber(Math.round(best.distanceToArrival))} Ls\`` : ''}`
    ].join('\n')
  ], linkButton('Open System', bestUrl))

  const sections = [closestSection]
  if (list.length > 1) {
    const more = list.slice(1).map((s, idx) =>
      `**${idx + 2}.** \`${s.distance} Ly\` — **${s.stationName}** (${s.systemName}) ${formatStationBadge(s)} • *${s.primaryEconomy || 'Station'}*${s.distanceToArrival ? ` • \`${formatNumber(Math.round(s.distanceToArrival))} Ls\`` : ''}`
    )
    sections.push(`### 📋 More Matching Traders\n${more.join('\n')}`)
  }

  const systemUrl = `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(system.replaceAll(' ', '_'))}`
  return interaction.editReply(buildHudCard({
    title: `🧪 Nearest ${traderDef.value.toUpperCase()} Material Trader`,
    headerInfo: `📍 **Origin:** **${system}** • **Economy:** ${traderDef.economies.join(' / ')} • **Pad:** \`${formatPad(pad)}+\``,
    sections,
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons([linkButton(`Origin: ${system}`, systemUrl)])
  }))
}

module.exports = { data, execute }

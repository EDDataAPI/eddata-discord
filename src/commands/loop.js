const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getFrontierProfile } = require('../api/auth-client')
const { getGuildConfig, getUserProfile } = require('../db')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatCredits,
  formatPad,
  ACCENT_ED_GREEN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('loop')
  .setDescription('Find the highest-profit A↔B round-trip trade loops')
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (defaults to live Frontier / profile system)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addIntegerOption(opt =>
    opt.setName('max_hop')
      .setDescription('Maximum jump distance between station A and B in Ly (default: 40)')
      .setMinValue(5)
      .setMaxValue(200)
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('pad')
      .setDescription('Minimum landing pad size (default: Large)')
      .addChoices(
        { name: 'Small (S+)', value: 1 },
        { name: 'Medium (M+)', value: 2 },
        { name: 'Large (L)', value: 3 }
      )
      .setRequired(false)
  )
  .addBooleanOption(opt =>
    opt.setName('carriers')
      .setDescription('Include Fleet Carriers (default: false)')
      .setRequired(false)
  )

async function execute (interaction) {
  const explicitSystem = interaction.options.getString('system')?.trim()
  const maxHop = interaction.options.getInteger('max_hop') || 40
  const pad = interaction.options.getInteger('pad') || 3
  const carriers = interaction.options.getBoolean('carriers') ?? false

  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem || null

  const params = {
    maxHopDistance: maxHop,
    minLandingPadSize: pad,
    fleetCarriers: carriers,
    limit: 5
  }
  if (system) {
    params.systemName = system
    params.maxDistance = 150
  }

  const res = await apiGet('/v2/trade/loops', params)
  const loops = Array.isArray(res?.results) ? res.results : []

  if (loops.length === 0) {
    return interaction.editReply(buildHudCard({
      title: '🔁 No Trade Loops Found',
      headerInfo: system ? `📍 **Origin: ${system}** • Max Hop: \`${maxHop} Ly\` • Pad: \`${formatPad(pad)}+\`` : `🌌 **Galaxy-Wide** • Max Hop: \`${maxHop} Ly\``,
      sections: ['No profitable A↔B loops matched your criteria. Try increasing `max_hop` or relaxing `pad`.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons([linkButton('Trade Loops', `${config.EDDATA_WWW_URL}/trading`)])
    }))
  }

  const sections = loops.map((loop, idx) => {
    const dist = Number.isFinite(loop.distanceFromOrigin) ? ` • \`${Math.round(loop.distanceFromOrigin)} Ly away\`` : ''
    return (
      `**#${idx + 1} — +${formatCredits(loop.totalProfitPerTon)} / T** • Hop: \`${loop.hopDistance} Ly\`${dist}\n` +
      `📤 **${loop.leg1.from.stationName}** (${loop.leg1.from.systemName}) → **${loop.leg1.to.stationName}** (${loop.leg1.to.systemName})\n` +
      `-# Buy \`${loop.leg1.commodityName}\` @ ${formatCredits(loop.leg1.buyPrice)} → Sell @ ${formatCredits(loop.leg1.sellPrice)} (**+${formatCredits(loop.leg1.profitPerTon)}/T**)\n` +
      `📥 **Return:** Buy \`${loop.leg2.commodityName}\` @ ${formatCredits(loop.leg2.buyPrice)} → Sell @ ${formatCredits(loop.leg2.sellPrice)} (**+${formatCredits(loop.leg2.profitPerTon)}/T**)`
    )
  })

  return interaction.editReply(buildHudCard({
    title: '🔁 Best A↔B Trade Loops',
    headerInfo: system
      ? `📍 **Origin: ${system}** • Max Hop: \`${maxHop} Ly\` • Pad: \`${formatPad(pad)}+\``
      : `🌌 **Galaxy-Wide Top Loops** • Max Hop: \`${maxHop} Ly\` • Pad: \`${formatPad(pad)}+\``,
    sections,
    accentColor: ACCENT_ED_GREEN,
    buttons: defaultFooterButtons([linkButton('Trade Loops', `${config.EDDATA_WWW_URL}/trading`)])
  }))
}

module.exports = { data, execute }

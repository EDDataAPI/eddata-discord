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
  formatNumber,
  formatPad,
  ACCENT_ED_CYAN,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { formatModuleName } = require('../ui/shipyard-names')

const data = new SlashCommandBuilder()
  .setName('module')
  .setDescription('Find the nearest station selling an outfitting module')
  .addStringOption(opt =>
    opt.setName('module')
      .setDescription('Module to search for (e.g. hyperdrive, shield, fuelscoop)')
      .setRequired(true)
      .setAutocomplete(true)
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (defaults to live Frontier / profile system)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addIntegerOption(opt =>
    opt.setName('max_distance')
      .setDescription('Maximum distance in light-years (default: 150 Ly)')
      .setMinValue(10)
      .setMaxValue(2000)
      .setRequired(false)
  )

async function execute (interaction) {
  const mod = interaction.options.getString('module', true).trim().toLowerCase()
  const modLabel = formatModuleName(mod)
  const explicitSystem = interaction.options.getString('system')?.trim()
  const maxDistance = interaction.options.getInteger('max_distance') || 150

  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem || null

  const params = { limit: 8 }
  if (system) {
    params.systemName = system
    params.maxDistance = maxDistance
  }

  const res = await apiGet(`/v2/outfitting/module/${encodeURIComponent(mod)}`, params)
  const list = Array.isArray(res?.results) ? res.results : []

  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `🔧 Module Not Found — ${modLabel}`,
      headerInfo: system ? `📍 **Origin: ${system}** • Radius: \`${maxDistance} Ly\`` : '🌌 **Galaxy-Wide Search**',
      sections: ['No stations currently report this module in stock via EDDN. Try a wider `max_distance` or search `/v2/outfitting/modules?search=...`.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons([linkButton('Shipyard & Outfitting', `${config.EDDATA_WWW_URL}/shipyard`)])
    }))
  }

  const top = list[0]
  const topDist = Number.isFinite(top.distance) ? `\`${Math.round(top.distance)} Ly\` — ` : ''
  const topArrival = Number.isFinite(top.distanceToArrival) ? ` • ${formatNumber(Math.round(top.distanceToArrival))} Ls` : ''
  const sections = [
    section(
      [
        `**#1 ${topDist}${top.stationName}** \`${formatPad(top.maxLandingPadSize)}\``,
        `System: **${top.systemName}**${topArrival}`
      ],
      linkButton('Open System', `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(top.systemName)}`)
    )
  ]

  if (list.length > 1) {
    sections.push(list.slice(1).map((s, i) => {
      const dist = Number.isFinite(s.distance) ? `\`${Math.round(s.distance)} Ly\` — ` : ''
      const arr = Number.isFinite(s.distanceToArrival) ? ` • ${formatNumber(Math.round(s.distanceToArrival))} Ls` : ''
      return `**${i + 2}.** ${dist}**${s.stationName}** (${s.systemName}) \`${formatPad(s.maxLandingPadSize)}\`${arr}`
    }).join('\n'))
  }

  return interaction.editReply(buildHudCard({
    title: `🔧 Outfitting — ${modLabel}`,
    headerInfo: system ? `📍 **Origin: ${system}** • Radius: \`${maxDistance} Ly\`` : '🌌 **Galaxy-Wide Recent Sightings**',
    sections,
    accentColor: system ? ACCENT_ED_CYAN : ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('Shipyard & Outfitting', `${config.EDDATA_WWW_URL}/shipyard`)])
  }))
}

module.exports = { data, execute }

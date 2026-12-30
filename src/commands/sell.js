const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getFrontierProfile } = require('../api/auth-client')
const { getGuildConfig, getUserProfile } = require('../db')
const {
  buildHudCard,
  mediaGallery,
  linkButton,
  defaultFooterButtons,
  formatStationBadge,
  formatNumber,
  formatCredits,
  formatRelativeTime,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { renderTradeRankChart } = require('../ui/charts')

function buildTradeCommand (mode) {
  const isSell = mode === 'sell'
  const verb = isSell ? 'sell' : 'buy'
  const endpointSuffix = isSell ? 'imports' : 'exports'

  const data = new SlashCommandBuilder()
    .setName(verb)
    .setDescription(isSell ? 'Find the best stations to sell a commodity' : 'Find the best stations to buy a commodity')
    .addStringOption(opt =>
      opt.setName('commodity')
        .setDescription('Commodity name (e.g. platinum, tritium, opal)')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addStringOption(opt =>
      opt.setName('system')
        .setDescription('Reference star system (optional; uses server home system or galaxy-wide)')
        .setRequired(false)
        .setAutocomplete(true)
    )
    .addIntegerOption(opt =>
      opt.setName('max_distance')
        .setDescription('Max distance in Ly (1-500, default 100)')
        .setMinValue(1)
        .setMaxValue(500)
        .setRequired(false)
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
    .addBooleanOption(opt =>
      opt.setName('carriers')
        .setDescription('Include Fleet Carriers? (default: true)')
        .setRequired(false)
    )
    .addStringOption(opt =>
      opt.setName('station_type')
        .setDescription('Filter by orbital or surface stations')
        .addChoices(
          { name: 'Orbital only', value: 'orbital' },
          { name: 'Surface only', value: 'surface' }
        )
        .setRequired(false)
    )

  async function execute (interaction) {
    const commodity = interaction.options.getString('commodity', true).trim().toLowerCase()
    const explicitSystem = interaction.options.getString('system')?.trim()
    const userProfile = getUserProfile(interaction.user.id)
    const guildCfg = getGuildConfig(interaction.guildId)
    const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
    const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem || null
    const maxDistance = interaction.options.getInteger('max_distance') || 100
    const pad = interaction.options.getInteger('pad') || userProfile?.defaultPad || null
    const explicitCarriers = interaction.options.getBoolean('carriers')
    const carriers = explicitCarriers !== null
      ? explicitCarriers
      : (userProfile?.includeCarriers === 0 ? false : (userProfile?.includeCarriers === 1 ? true : null))
    const stationType = interaction.options.getString('station_type')

    const params = {
      minLandingPadSize: pad,
      stationType,
      fleetCarriers: carriers === null ? undefined : String(carriers)
    }

    let endpoint
    if (system) {
      endpoint = `/v2/system/name/${encodeURIComponent(system)}/commodity/name/${encodeURIComponent(commodity)}/nearby/${endpointSuffix}`
      params.maxDistance = maxDistance
    } else {
      endpoint = `/v2/commodity/name/${encodeURIComponent(commodity)}/${endpointSuffix}`
      params.limit = 10
    }

    const results = await apiGet(endpoint, params)
    if (!results) {
      return interaction.editReply(buildHudCard({
        title: `No Data Found — ${commodity.toUpperCase()}`,
        sections: [
          system
            ? `Could not resolve reference system **${system}** or no recent orders were found.`
            : `No recent ${verb} orders found for **${commodity}**.`
        ],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons()
      }))
    }

    const top = Array.isArray(results) ? results.slice(0, 8) : []
    if (top.length === 0) {
      return interaction.editReply(buildHudCard({
        title: `${isSell ? 'Best Sell Locations' : 'Best Buy Locations'} — ${commodity.toUpperCase()}`,
        sections: ['No matching stations found with the current filters. Try increasing `max_distance` or relaxing pad/carrier filters.'],
        accentColor: ACCENT_ED_ORANGE,
        buttons: defaultFooterButtons()
      }))
    }

    const lines = top.map((row, idx) => {
      const price = isSell ? formatCredits(row.sellPrice) : formatCredits(row.buyPrice)
      const volume = isSell
        ? `Demand: **${formatNumber(row.demand)}**`
        : `Stock: **${formatNumber(row.stock)}**`
      const dist = row.distance !== undefined && row.distance !== null ? ` • ${row.distance} Ly` : ''
      const badge = formatStationBadge(row)
      const pp = row.controllingPower
        ? ` • ⚡ ${row.controllingPower}${row.powerplayState ? ` (${row.powerplayState})` : ''}`
        : ''
      const age = formatRelativeTime(row.updatedAt)
      return `**${idx + 1}.** \`${price}\` — **${row.stationName}** (${row.systemName}${dist}) ${badge}\n` +
        `-# ${volume} • ${row.stationType || 'Station'}${pp}${age}`
    })

    const originSource = explicitSystem
      ? ''
      : (frontier?.currentSystem ? ' *(Live Frontier)*' : (userProfile?.homeSystem ? ' *(Profile)*' : (guildCfg?.homeSystem ? ' *(Server)*' : '')))
    const headerInfo = system
      ? `📍 **Origin:** **${system}**${originSource} • **Radius:** \`${maxDistance} Ly\` • **Top ${top.length} / ${results.length}**`
      : `🌌 **Scope:** **Galaxy-wide** • **Top ${top.length} / ${results.length}**`
    const webUrl = `${config.EDDATA_WWW_URL}/commodity/${encodeURIComponent(commodity)}/${isSell ? 'importers' : 'exporters'}`
    const sections = []
    const files = []

    try {
      const scopeText = system ? `Within ${maxDistance} Ly of ${system}` : 'Galaxy-wide'
      const png = renderTradeRankChart({ commodity, mode, scope: scopeText, rows: top })
      if (png) {
        files.push({ attachment: png, name: 'trade-chart.png' })
        sections.push(mediaGallery('trade-chart.png', `${commodity.toUpperCase()} ${mode} prices`))
      }
    } catch {}

    sections.push(lines.join('\n'))

    return interaction.editReply(buildHudCard({
      title: `${isSell ? '💰 Best Sell' : '🛒 Best Buy'} — ${commodity.toUpperCase()}`,
      headerInfo,
      sections,
      files,
      footer: 'EDData.app • Live EDDN Trade Telemetry',
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons([linkButton('View on EDData', webUrl)])
    }))
  }

  return { data, execute }
}

module.exports = buildTradeCommand('sell')
module.exports.buildTradeCommand = buildTradeCommand

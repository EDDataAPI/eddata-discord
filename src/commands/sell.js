const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getGuildConfig } = require('../db')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatCredits,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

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
    const guildCfg = getGuildConfig(interaction.guildId)
    const system = interaction.options.getString('system')?.trim() || guildCfg?.homeSystem || null
    const maxDistance = interaction.options.getInteger('max_distance') || 100
    const pad = interaction.options.getInteger('pad')
    const carriers = interaction.options.getBoolean('carriers')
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
        ? `Demand: **${Number(row.demand || 0).toLocaleString('en-US')}**`
        : `Stock: **${Number(row.stock || 0).toLocaleString('en-US')}**`
      const dist = row.distance !== undefined && row.distance !== null ? ` • ${row.distance} Ly` : ''
      const padLabel = formatPad(row.maxLandingPadSize)
      const pp = row.controllingPower ? ` • ⚡ ${row.controllingPower}` : ''
      return `**${idx + 1}. ${row.stationName}** (${row.systemName}${dist})\n` +
        `> **${price}** • ${volume} • Pad \`${padLabel}\` • ${row.stationType || 'Station'}${pp}`
    })

    const scopeLabel = system ? `within ${maxDistance} Ly of ${system}` : 'Galaxy-wide'
    const webUrl = `${config.EDDATA_WWW_URL}/commodity/${encodeURIComponent(commodity)}/${isSell ? 'importers' : 'exporters'}`

    return interaction.editReply(buildHudCard({
      title: `${isSell ? '💰 Best Sell' : '🛒 Best Buy'} — ${commodity.toUpperCase()} (${scopeLabel})`,
      sections: [lines.join('\n\n')],
      footer: `EDData.app • Showing top ${top.length} of ${results.length} matching markets`,
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons([linkButton('View on EDData', webUrl)])
    }))
  }

  return { data, execute }
}

module.exports = buildTradeCommand('sell')
module.exports.buildTradeCommand = buildTradeCommand

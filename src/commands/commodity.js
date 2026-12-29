const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  section,
  mediaGallery,
  linkButton,
  defaultFooterButtons,
  formatCredits,
  formatNumber,
  formatStationBadge,
  formatRelativeTime,
  ACCENT_ED_CYAN,
  ACCENT_ED_GREEN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')
const { renderCommodityChart } = require('../ui/charts')

const data = new SlashCommandBuilder()
  .setName('commodity')
  .setDescription('View live market summary and price ranges for a commodity')
  .addStringOption(opt =>
    opt.setName('name')
      .setDescription('Commodity name (e.g. platinum, tritium, gold)')
      .setRequired(true)
      .setAutocomplete(true)
  )

function formatMarketLine (row, mode, idx) {
  const price = mode === 'sell' ? formatCredits(row.sellPrice) : formatCredits(row.buyPrice)
  const qty = mode === 'sell'
    ? `Demand: **${formatNumber(row.demand)}**`
    : `Stock: **${formatNumber(row.stock)}**`
  const badge = formatStationBadge(row)
  const age = formatRelativeTime(row.updatedAt)
  return `**${idx + 1}.** \`${price}\` — **${row.stationName}** (${row.systemName}) ${badge}\n-# ${qty}${age}`
}

async function execute (interaction) {
  const name = interaction.options.getString('name', true).trim().toLowerCase()
  const [imports, exports] = await Promise.all([
    apiGet(`/v2/commodity/name/${encodeURIComponent(name)}/imports`, { limit: 3 }),
    apiGet(`/v2/commodity/name/${encodeURIComponent(name)}/exports`, { limit: 3 })
  ])

  const topSell = Array.isArray(imports) ? imports.slice(0, 3) : []
  const topBuy = Array.isArray(exports) ? exports.slice(0, 3) : []
  const bestSell = topSell[0] || null
  const bestBuy = topBuy[0] || null

  if (!bestSell && !bestBuy) {
    return interaction.editReply(buildHudCard({
      title: `Commodity Not Found — ${name.toUpperCase()}`,
      subtitle: 'Galaxy-wide live EDDN market scan',
      sections: [`No active market orders found for **${name}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const spread = bestSell && bestBuy && bestBuy.buyPrice > 0
    ? bestSell.sellPrice - bestBuy.buyPrice
    : null

  let spreadLine
  if (spread !== null && spread > 0) {
    spreadLine = `🟢 **Max Trade Profit:** \`+${formatCredits(spread)} / T\``
  } else if (spread !== null && spread < 0) {
    spreadLine = `⛏️ **Trade Spread:** \`${formatCredits(spread)} / T\` *(Mined / Rare — no positive buy → sell margin)*`
  } else if (spread === 0) {
    spreadLine = 'ℹ️ **Trade Spread:** `0 CR / T`'
  } else {
    spreadLine = 'ℹ️ **Market Profile:** One-way market (buy or sell side unavailable)'
  }

  const overview = [
    bestSell
      ? `📈 **Best Sell:** \`${formatCredits(bestSell.sellPrice)}\` at **${bestSell.stationName}** (${bestSell.systemName})`
      : '📈 **Best Sell:** No active demand',
    bestBuy
      ? `📉 **Lowest Buy:** \`${formatCredits(bestBuy.buyPrice)}\` at **${bestBuy.stationName}** (${bestBuy.systemName})`
      : '📉 **Lowest Buy:** No active supply',
    spreadLine
  ].join('\n')

  const webUrl = `${config.EDDATA_WWW_URL}/commodity/${encodeURIComponent(name)}`
  const sections = [overview]
  const files = []

  try {
    const png = renderCommodityChart({ name, topSell, topBuy })
    if (png) {
      files.push({ attachment: png, name: 'commodity-chart.png' })
      sections.push(mediaGallery('commodity-chart.png', `${name.toUpperCase()} Price Spread Chart`))
    }
  } catch {}

  if (topSell.length > 0) {
    sections.push(section([
      '### 💰 Top Sell Markets (Highest Sell Price)',
      topSell.map((r, i) => formatMarketLine(r, 'sell', i)).join('\n')
    ], linkButton('All Sell Orders', `${webUrl}/importers`)))
  }

  if (topBuy.length > 0) {
    sections.push(section([
      '### 🛒 Lowest Buy Markets (Lowest Buy Price)',
      topBuy.map((r, i) => formatMarketLine(r, 'buy', i)).join('\n')
    ], linkButton('All Buy Orders', `${webUrl}/exporters`)))
  }

  return interaction.editReply(buildHudCard({
    title: `📦 ${name.toUpperCase()}`,
    headerInfo: 'Live Commodity Market Telemetry • **Galaxy-wide**',
    sections,
    files,
    accentColor: spread !== null && spread > 0 ? ACCENT_ED_GREEN : ACCENT_ED_CYAN,
    buttons: defaultFooterButtons([linkButton('Commodity Page', webUrl)])
  }))
}

module.exports = { data, execute }

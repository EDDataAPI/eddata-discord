const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatCredits,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('commodity')
  .setDescription('View live market summary and price ranges for a commodity')
  .addStringOption(opt =>
    opt.setName('name')
      .setDescription('Commodity name (e.g. platinum, tritium, gold)')
      .setRequired(true)
      .setAutocomplete(true)
  )

async function execute (interaction) {
  const name = interaction.options.getString('name', true).trim().toLowerCase()
  const [imports, exports] = await Promise.all([
    apiGet(`/v2/commodity/name/${encodeURIComponent(name)}/imports`, { limit: 3 }),
    apiGet(`/v2/commodity/name/${encodeURIComponent(name)}/exports`, { limit: 3 })
  ])

  const bestSell = Array.isArray(imports) && imports[0] ? imports[0] : null
  const bestBuy = Array.isArray(exports) && exports[0] ? exports[0] : null

  if (!bestSell && !bestBuy) {
    return interaction.editReply(buildHudCard({
      title: `Commodity Not Found — ${name.toUpperCase()}`,
      sections: [`No active market orders found for **${name}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const spread = bestSell && bestBuy && bestBuy.buyPrice > 0
    ? bestSell.sellPrice - bestBuy.buyPrice
    : null

  const summary = [
    bestBuy
      ? `**Lowest Buy:** **${formatCredits(bestBuy.buyPrice)}** at ${bestBuy.stationName} (${bestBuy.systemName}) — Stock: ${Number(bestBuy.stock || 0).toLocaleString('en-US')}`
      : '**Lowest Buy:** No active supply',
    bestSell
      ? `**Highest Sell:** **${formatCredits(bestSell.sellPrice)}** at ${bestSell.stationName} (${bestSell.systemName}) — Demand: ${Number(bestSell.demand || 0).toLocaleString('en-US')}`
      : '**Highest Sell:** No active demand',
    spread !== null ? `**Max Profit Spread:** **+${formatCredits(spread)} / T**` : null
  ].filter(Boolean).join('\n')

  const webUrl = `${config.EDDATA_WWW_URL}/commodity/${encodeURIComponent(name)}`

  return interaction.editReply(buildHudCard({
    title: `📦 Commodity Telemetry — ${name.toUpperCase()}`,
    sections: [summary],
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons([linkButton('Commodity Page', webUrl)])
  }))
}

module.exports = { data, execute }

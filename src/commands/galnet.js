const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const MAX_SINGLE_BODY = 3400
const MAX_MULTI_BODY = 1100

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function formatGalnetDate (isoDate) {
  if (!isoDate) return 'GalNet Broadcast'
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return String(isoDate)
  const day = String(d.getUTCDate()).padStart(2, '0')
  const month = MONTHS[d.getUTCMonth()]
  const edYear = d.getUTCFullYear() + 1286
  const unix = Math.floor(d.getTime() / 1000)
  return `${day} ${month} ${edYear} • <t:${unix}:R>`
}

function formatGalnetBody (article, maxLen = MAX_SINGLE_BODY) {
  const raw = (article.content || article.text || article.body || '')
    .replace(/\r\n/g, '\n')
    .trim()

  // Turn single line breaks into clean spaced paragraphs for comfortable reading
  const paragraphs = raw
    .split(/\n+/)
    .map(p => p.trim())
    .filter(Boolean)

  let formatted = paragraphs.join('\n\n')
  if (formatted.length > maxLen) {
    formatted = `${formatted.slice(0, maxLen).trimEnd()}…`
  }
  return formatted
}

function buildGalnetCard (article) {
  const dateLabel = formatGalnetDate(article.date || article.publishedAt)
  const body = formatGalnetBody(article, MAX_SINGLE_BODY)
  const newsUrl = `${config.EDDATA_WWW_URL}/news`

  return buildHudCard({
    title: `📰 ${article.title}`,
    subtitle: `GalNet News • ${dateLabel}`,
    sections: [body],
    footer: 'EDData.app • GalNet News Broadcast',
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('All GalNet News', newsUrl)])
  })
}

const data = new SlashCommandBuilder()
  .setName('galnet')
  .setDescription('Read the latest GalNet News articles')
  .addIntegerOption(opt =>
    opt.setName('count')
      .setDescription('Number of articles to display (1-3, default 1)')
      .setMinValue(1)
      .setMaxValue(3)
      .setRequired(false)
  )

async function execute (interaction) {
  const count = interaction.options.getInteger('count') || 1
  const articles = await apiGet('/v2/news/galnet')

  if (!Array.isArray(articles) || articles.length === 0) {
    return interaction.editReply(buildHudCard({
      title: 'GalNet News Unavailable',
      subtitle: 'GalNet News Broadcast',
      sections: ['No GalNet News articles are currently available from the API.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  if (count === 1) {
    return interaction.editReply(buildGalnetCard(articles[0]))
  }

  const slice = articles.slice(0, count)
  const perArticleLimit = Math.floor(3300 / slice.length)
  const sections = slice.map(a => {
    const dateLabel = formatGalnetDate(a.date || a.publishedAt)
    const body = formatGalnetBody(a, Math.min(MAX_MULTI_BODY, perArticleLimit))
    return `### ${a.title}\n-# ${dateLabel}\n\n${body}`
  })

  return interaction.editReply(buildHudCard({
    title: '📰 GalNet News Feed',
    subtitle: `Latest ${slice.length} GalNet Broadcasts`,
    sections,
    footer: 'EDData.app • GalNet News Broadcast',
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('All GalNet News', `${config.EDDATA_WWW_URL}/news`)])
  }))
}

module.exports = {
  data,
  execute,
  buildGalnetCard,
  formatGalnetDate,
  formatGalnetBody
}

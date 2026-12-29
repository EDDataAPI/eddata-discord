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
      sections: ['No GalNet News articles are currently available from the API.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const slice = articles.slice(0, count)
  const sections = slice.map(a => {
    const rawBody = (a.content || a.text || a.body || '').replaceAll('\r\n', '\n').trim()
    const snippet = rawBody.length > 900 ? `${rawBody.slice(0, 900)}…` : rawBody
    const dateLine = a.date || a.publishedAt ? `*(${a.date || a.publishedAt})*` : ''
    return `**${a.title}** ${dateLine}\n${snippet}`
  })

  return interaction.editReply(buildHudCard({
    title: '📰 GalNet News Feed',
    sections,
    accentColor: ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([linkButton('All GalNet News', `${config.EDDATA_WWW_URL}/news`)])
  }))
}

module.exports = { data, execute }

const cron = require('node-cron')
const config = require('../config')
const logger = require('../logger')
const { apiGet } = require('../api/eddata-client')
const {
  getGalnetSubscribedGuilds,
  isGalnetPublished,
  markGalnetPublished
} = require('../db')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  ACCENT_ED_ORANGE
} = require('../ui/components-v2')

let seededInitial = false

async function pollGalnetFeed (client) {
  try {
    const articles = await apiGet('/v2/news/galnet')
    if (!Array.isArray(articles) || articles.length === 0) return

    // On first run after fresh DB, seed existing articles so we don't spam historical news
    if (!seededInitial) {
      for (const article of articles) {
        const id = article.id || article.slug || article.title
        if (id && !isGalnetPublished(id)) {
          markGalnetPublished(id)
        }
      }
      seededInitial = true
      return
    }

    const newArticles = articles.filter(a => {
      const id = a.id || a.slug || a.title
      return id && !isGalnetPublished(id)
    })

    if (newArticles.length === 0) return

    const targets = getGalnetSubscribedGuilds()
    for (const article of newArticles.reverse()) {
      const id = article.id || article.slug || article.title
      markGalnetPublished(id)

      if (targets.length === 0) continue

      const rawBody = (article.content || article.text || article.body || '').replaceAll('\r\n', '\n').trim()
      const snippet = rawBody.length > 1200 ? `${rawBody.slice(0, 1200)}…` : rawBody
      const payload = buildHudCard({
        title: `📰 GalNet: ${article.title}`,
        sections: [snippet],
        footer: `EDData.app • GalNet News${article.date ? ` • ${article.date}` : ''}`,
        accentColor: ACCENT_ED_ORANGE,
        buttons: defaultFooterButtons([linkButton('Read on EDData', `${config.EDDATA_WWW_URL}/news`)])
      })

      for (const { guildId, galnetChannelId } of targets) {
        try {
          const channel = await client.channels.fetch(galnetChannelId)
          if (channel && channel.isTextBased()) {
            await channel.send(payload)
          }
        } catch (err) {
          logger.warn({ guildId, galnetChannelId, err: err.message }, 'Failed to post GalNet article to channel')
        }
      }
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'GalNet feed poll failed')
  }
}

function startGalnetFeedTask (client) {
  // Initial seed shortly after ready
  setTimeout(() => pollGalnetFeed(client), 15000).unref()
  return cron.schedule('*/15 * * * *', () => pollGalnetFeed(client))
}

module.exports = {
  startGalnetFeedTask
}

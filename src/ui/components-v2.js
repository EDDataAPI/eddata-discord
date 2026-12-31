const config = require('../config')

// Discord Components V2 constants (REST API v10)
const IS_COMPONENTS_V2 = 1 << 15
const ACCENT_ED_ORANGE = 0xFF7100
const ACCENT_ED_CYAN = 0x0DD3FF
const ACCENT_ED_GREEN = 0x22C55E
const ACCENT_ED_ERROR = 0xFF3333

const DEFAULT_THUMBNAIL_URL = `${config.EDDATA_WWW_URL}/icons/icon-192x192.png`

// 68 invisible Braille Blank characters inline on footer enforce uniform full-width V2 cards
const WIDTH_PADDING = '\u2800'.repeat(68)

function textDisplay (content) {
  return { type: 10, content }
}

function separator (spacing = 1, divider = true) {
  return { type: 14, divider, spacing }
}

function thumbnail (url, description = 'EDData') {
  return {
    type: 11,
    media: { url },
    description
  }
}

function section (texts, accessory) {
  return {
    type: 9,
    components: texts.filter(Boolean).map(t => textDisplay(t)),
    accessory
  }
}

function mediaGallery (attachmentName, description = 'EDData Chart') {
  return {
    type: 12,
    items: [
      {
        media: { url: `attachment://${attachmentName}` },
        description
      }
    ]
  }
}

function linkButton (label, url) {
  return {
    type: 2,
    style: 5,
    label,
    url
  }
}

function actionRow (components) {
  return {
    type: 1,
    components
  }
}

/**
 * Build a modern, uniform-width Elite Dangerous HUD Components V2 message payload
 * Uses V2 Section (type 9) + Thumbnail (type 11) header, clean dividers, inline width padding,
 * and single-row ActionRow buttons (up to 5 per row).
 */
function buildHudCard ({
  title,
  subtitle = null,
  headerInfo = null,
  sections = [],
  footer = 'EDData.app • Live EDDN Telemetry',
  accentColor = ACCENT_ED_ORANGE,
  thumbnailUrl = DEFAULT_THUMBNAIL_URL,
  buttons = [],
  files = [],
  ephemeral = false
}) {
  const innerComponents = []

  if (title) {
    const headerTexts = [`## ${title}`]
    if (headerInfo) headerTexts.push(headerInfo)
    if (subtitle) headerTexts.push(`-# ${subtitle}`)

    if (thumbnailUrl) {
      innerComponents.push(section(headerTexts, thumbnail(thumbnailUrl)))
    } else {
      innerComponents.push(textDisplay(headerTexts.join('\n')))
    }
    innerComponents.push(separator(1))
  }

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i]
    if (typeof sec === 'string' && sec.trim().length > 0) {
      innerComponents.push(textDisplay(sec))
      if (i < sections.length - 1) {
        innerComponents.push(separator(1))
      }
    } else if (sec && typeof sec === 'object' && sec.type) {
      innerComponents.push(sec)
      if (i < sections.length - 1) {
        innerComponents.push(separator(1))
      }
    }
  }

  innerComponents.push(separator(1))
  innerComponents.push(textDisplay(`-# ${footer} ${WIDTH_PADDING}`))

  if (buttons.length > 0) {
    // Keep up to 5 buttons cleanly on a single row (Discord native ActionRow max)
    for (let i = 0; i < buttons.length; i += 5) {
      innerComponents.push(actionRow(buttons.slice(i, i + 5)))
    }
  }

  const payload = {
    flags: IS_COMPONENTS_V2 | (ephemeral ? 1 << 6 : 0),
    allowed_mentions: { parse: [] },
    components: [
      {
        type: 17,
        accent_color: accentColor,
        components: innerComponents
      }
    ]
  }

  if (Array.isArray(files) && files.length > 0) {
    payload.files = files
  }

  return payload
}

function defaultFooterButtons (extraButtons = []) {
  return [
    ...extraButtons,
    linkButton('EDData.app', config.EDDATA_WWW_URL),
    linkButton('Status', config.EDDATA_STATUS_URL),
    linkButton('Donate', config.EDDATA_DONATE_URL)
  ]
}

function formatPad (size) {
  if (size === 3) return 'L'
  if (size === 2) return 'M'
  if (size === 1) return 'S'
  return '?'
}

function formatStationBadge (row) {
  if (row?.stationType === 'FleetCarrier') return '`FC`'
  return `\`${formatPad(row?.maxLandingPadSize)}\``
}

function formatNumber (val) {
  return Number(val || 0).toLocaleString('en-US')
}

function formatCredits (val) {
  return `${formatNumber(val)} CR`
}

function formatRelativeTime (isoString) {
  if (!isoString) return ''
  const ms = Date.parse(isoString)
  if (!Number.isFinite(ms)) return ''
  return ` • <t:${Math.floor(ms / 1000)}:R>`
}

module.exports = {
  IS_COMPONENTS_V2,
  ACCENT_ED_ORANGE,
  ACCENT_ED_CYAN,
  ACCENT_ED_GREEN,
  ACCENT_ED_ERROR,
  DEFAULT_THUMBNAIL_URL,
  textDisplay,
  separator,
  thumbnail,
  section,
  mediaGallery,
  buildHudCard,
  linkButton,
  actionRow,
  defaultFooterButtons,
  formatPad,
  formatStationBadge,
  formatNumber,
  formatCredits,
  formatRelativeTime
}

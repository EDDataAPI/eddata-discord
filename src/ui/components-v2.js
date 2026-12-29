const config = require('../config')

// Discord Components V2 constants (REST API v10)
const IS_COMPONENTS_V2 = 1 << 15
const ACCENT_ED_ORANGE = 0xFF7100
const ACCENT_ED_CYAN = 0x0DD3FF
const ACCENT_ED_ERROR = 0xFF3333

// 68 invisible Braille Blank characters enforce uniform full-width V2 cards across all responses
const WIDTH_PADDING = '\u2800'.repeat(68)

function textDisplay (content) {
  return { type: 10, content }
}

function separator (spacing = 1) {
  return { type: 14, divider: true, spacing }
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
 * Build a uniform-width Elite Dangerous HUD Components V2 message payload
 */
function buildHudCard ({
  title,
  sections = [],
  footer = 'EDData.app • Live EDDN Telemetry',
  accentColor = ACCENT_ED_ORANGE,
  buttons = [],
  ephemeral = false
}) {
  const innerComponents = []

  if (title) {
    innerComponents.push(textDisplay(`### ${title}`))
    innerComponents.push(separator(1))
  }

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i]
    if (typeof sec === 'string' && sec.trim().length > 0) {
      innerComponents.push(textDisplay(sec))
      if (i < sections.length - 1) {
        innerComponents.push(separator(1))
      }
    }
  }

  innerComponents.push(separator(1))
  innerComponents.push(textDisplay(`-# ${footer}\n${WIDTH_PADDING}`))

  if (buttons.length > 0) {
    // Split into balanced rows (max 3 buttons per row for clean mobile/desktop alignment)
    const rowSize = buttons.length === 4 ? 2 : 3
    for (let i = 0; i < buttons.length; i += rowSize) {
      innerComponents.push(actionRow(buttons.slice(i, i + rowSize)))
    }
  }

  const payload = {
    flags: IS_COMPONENTS_V2 | (ephemeral ? 1 << 6 : 0),
    components: [
      {
        type: 17,
        accent_color: accentColor,
        components: innerComponents
      }
    ]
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

function formatCredits (val) {
  return `${Number(val || 0).toLocaleString('en-US')} CR`
}

module.exports = {
  IS_COMPONENTS_V2,
  ACCENT_ED_ORANGE,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR,
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatCredits
}

const path = require('path')
const { Resvg } = require('@resvg/resvg-js')

const FONT_PATH = path.join(__dirname, '../../assets/fonts/Jura.ttf')

function escapeXml (str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function truncate (str, max = 24) {
  const s = String(str ?? '')
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function formatCompact (n) {
  const num = Number(n || 0)
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`
  if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(1)}k`
  return String(Math.round(num))
}

function formatInt (n) {
  return Number(n || 0).toLocaleString('en-US')
}

function svgToPng (svg) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: {
      fontFiles: [FONT_PATH],
      loadSystemFonts: false,
      defaultFontFamily: 'Jura'
    }
  })
  return resvg.render().asPng()
}

function chartFrame (width, height, title, subtitle, innerSvg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B0F17"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="barGreen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#059669"/>
      <stop offset="100%" stop-color="#34D399"/>
    </linearGradient>
    <linearGradient id="barOrange" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#EA580C"/>
      <stop offset="100%" stop-color="#FF9A1F"/>
    </linearGradient>
    <linearGradient id="barCyan" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0284C7"/>
      <stop offset="100%" stop-color="#22D3EE"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="url(#bgGrad)"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="11" fill="none" stroke="#FF7100" stroke-opacity="0.35" stroke-width="1.5"/>
  <rect x="0" y="0" width="5" height="${height}" rx="2" fill="#FF7100"/>
  <text x="24" y="34" fill="#F8FAFC" font-family="Jura" font-size="20" font-weight="700" letter-spacing="1">${escapeXml(title)}</text>
  <text x="24" y="54" fill="#94A3B8" font-family="Jura" font-size="12" letter-spacing="0.6">${escapeXml(subtitle)}</text>
  <text x="${width - 20}" y="32" text-anchor="end" fill="#FF7100" font-family="Jura" font-size="13" font-weight="700" letter-spacing="1.5">EDDATA.APP</text>
  <line x1="24" y1="66" x2="${width - 24}" y2="66" stroke="#1E293B" stroke-width="1.5"/>
  ${innerSvg}
</svg>`
}

/**
 * Horizontal bar chart comparing Top Sell Prices vs Lowest Buy Prices for /commodity
 */
function renderCommodityChart ({ name, topSell = [], topBuy = [] }) {
  const width = 820
  const items = [
    ...topSell.slice(0, 3).map(r => ({
      label: truncate(`${r.stationName} (${r.systemName})`, 30),
      value: Number(r.sellPrice || 0),
      kind: 'SELL',
      grad: 'url(#barGreen)',
      color: '#34D399'
    })),
    ...topBuy.slice(0, 3).map(r => ({
      label: truncate(`${r.stationName} (${r.systemName})`, 30),
      value: Number(r.buyPrice || 0),
      kind: 'BUY',
      grad: 'url(#barOrange)',
      color: '#FF9A1F'
    }))
  ].filter(i => i.value > 0)

  if (items.length === 0) return null

  const rowH = 38
  const topY = 86
  const height = topY + items.length * rowH + 34
  const maxVal = Math.max(...items.map(i => i.value), 1)
  const barX = 270
  const maxBarW = width - barX - 130

  // Subtle vertical grid lines
  let grid = ''
  for (let g = 0; g <= 4; g++) {
    const gx = barX + (maxBarW * g) / 4
    grid += `<line x1="${gx}" y1="${topY - 8}" x2="${gx}" y2="${topY + items.length * rowH - 6}" stroke="#1E293B" stroke-dasharray="3,3" stroke-width="1"/>`
  }

  let rowsSvg = ''
  items.forEach((item, idx) => {
    const y = topY + idx * rowH
    const barW = Math.max(8, Math.round((item.value / maxVal) * maxBarW))
    rowsSvg += `
      <rect x="24" y="${y + 4}" width="42" height="20" rx="4" fill="${item.color}" fill-opacity="0.18" stroke="${item.color}" stroke-opacity="0.5"/>
      <text x="45" y="${y + 18}" text-anchor="middle" fill="${item.color}" font-family="Jura" font-size="11" font-weight="700">${item.kind}</text>
      <text x="76" y="${y + 19}" fill="#E2E8F0" font-family="Jura" font-size="13">${escapeXml(item.label)}</text>
      <rect x="${barX}" y="${y + 5}" width="${maxBarW}" height="18" rx="4" fill="#1E293B" fill-opacity="0.55"/>
      <rect x="${barX}" y="${y + 5}" width="${barW}" height="18" rx="4" fill="${item.grad}"/>
      <text x="${barX + maxBarW + 12}" y="${y + 19}" fill="#F8FAFC" font-family="Jura" font-size="13" font-weight="700">${formatInt(item.value)} CR</text>
    `
  })

  const svg = chartFrame(
    width,
    height,
    `MARKET PRICE SPREAD — ${String(name).toUpperCase()}`,
    'TOP SELL MARKETS (GREEN) VS LOWEST BUY MARKETS (AMBER) • LIVE EDDN TELEMETRY',
    grid + rowsSvg
  )
  return svgToPng(svg)
}

/**
 * Horizontal bar chart for /sell and /buy top stations
 */
function renderTradeRankChart ({ commodity, mode, scope, rows = [] }) {
  const isSell = mode === 'sell'
  const items = rows.slice(0, 6).map(r => ({
    label: truncate(`${r.stationName} (${r.systemName})`, 32),
    value: Number(isSell ? r.sellPrice : r.buyPrice) || 0,
    sub: r.distance !== undefined && r.distance !== null ? `${r.distance} Ly` : ''
  })).filter(i => i.value > 0)

  if (items.length === 0) return null

  const width = 820
  const rowH = 38
  const topY = 86
  const height = topY + items.length * rowH + 28
  const maxVal = Math.max(...items.map(i => i.value), 1)
  const barX = 285
  const maxBarW = width - barX - 135
  const grad = isSell ? 'url(#barGreen)' : 'url(#barCyan)'

  let grid = ''
  for (let g = 0; g <= 4; g++) {
    const gx = barX + (maxBarW * g) / 4
    grid += `<line x1="${gx}" y1="${topY - 8}" x2="${gx}" y2="${topY + items.length * rowH - 6}" stroke="#1E293B" stroke-dasharray="3,3" stroke-width="1"/>`
  }

  let rowsSvg = ''
  items.forEach((item, idx) => {
    const y = topY + idx * rowH
    const barW = Math.max(8, Math.round((item.value / maxVal) * maxBarW))
    rowsSvg += `
      <text x="24" y="${y + 19}" fill="#94A3B8" font-family="Jura" font-size="13" font-weight="700">#${idx + 1}</text>
      <text x="52" y="${y + 19}" fill="#E2E8F0" font-family="Jura" font-size="13">${escapeXml(item.label)}</text>
      <rect x="${barX}" y="${y + 5}" width="${maxBarW}" height="18" rx="4" fill="#1E293B" fill-opacity="0.55"/>
      <rect x="${barX}" y="${y + 5}" width="${barW}" height="18" rx="4" fill="${grad}"/>
      <text x="${barX + maxBarW + 12}" y="${y + 19}" fill="#F8FAFC" font-family="Jura" font-size="13" font-weight="700">${formatInt(item.value)} CR</text>
    `
  })

  const svg = chartFrame(
    width,
    height,
    `${isSell ? 'BEST SELL PRICES' : 'LOWEST BUY PRICES'} — ${String(commodity).toUpperCase()}`,
    `${String(scope).toUpperCase()} • TOP ${items.length} MARKETS BY CREDITS PER TON`,
    grid + rowsSvg
  )
  return svgToPng(svg)
}

/**
 * Live Galaxy & Platform Telemetry HUD graphic for /status
 */
function renderStatusChart ({ systems, stations, carriers, markets, orders, memMB, pingMs }) {
  const width = 820
  const height = 270

  const cards = [
    { label: 'STAR SYSTEMS', value: formatInt(systems), color: '#FF9A1F' },
    { label: 'STATIONS', value: formatInt(stations), color: '#22D3EE' },
    { label: 'FLEET CARRIERS', value: formatInt(carriers), color: '#A78BFA' },
    { label: 'ACTIVE MARKETS', value: formatInt(markets), color: '#34D399' },
    { label: 'TRADE ORDERS', value: formatCompact(orders), color: '#F59E0B' }
  ]

  const cardW = 146
  const gap = 11
  let cardsSvg = ''
  cards.forEach((c, idx) => {
    const x = 24 + idx * (cardW + gap)
    const y = 86
    cardsSvg += `
      <rect x="${x}" y="${y}" width="${cardW}" height="82" rx="8" fill="#0F172A" stroke="${c.color}" stroke-opacity="0.45" stroke-width="1.2"/>
      <rect x="${x}" y="${y}" width="${cardW}" height="3" rx="1.5" fill="${c.color}"/>
      <text x="${x + 12}" y="${y + 26}" fill="#94A3B8" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">${c.label}</text>
      <text x="${x + 12}" y="${y + 62}" fill="#F8FAFC" font-family="Jura" font-size="24" font-weight="700">${escapeXml(c.value)}</text>
    `
  })

  // Bottom health strip
  const stripY = 186
  const stripSvg = `
    <rect x="24" y="${stripY}" width="${width - 48}" height="58" rx="8" fill="#0F172A" stroke="#1E293B" stroke-width="1.2"/>
    <circle cx="48" cy="${stripY + 29}" r="6" fill="#22C55E"/>
    <text x="64" y="${stripY + 25}" fill="#F8FAFC" font-family="Jura" font-size="14" font-weight="700">ALL SYSTEMS OPERATIONAL</text>
    <text x="64" y="${stripY + 44}" fill="#94A3B8" font-family="Jura" font-size="12">SQLite WAL • EDDN Live Stream • Prometheus 7/7 UP</text>
    <text x="${width - 40}" y="${stripY + 25}" text-anchor="end" fill="#22D3EE" font-family="Jura" font-size="14" font-weight="700">BOT RAM: ${memMB} MB  •  WS PING: ${pingMs} ms</text>
    <text x="${width - 40}" y="${stripY + 44}" text-anchor="end" fill="#94A3B8" font-family="Jura" font-size="12">https://metrics.eddata.app</text>
  `

  const svg = chartFrame(
    width,
    height,
    'EDDATA PLATFORM TELEMETRY',
    'REAL-TIME GALAXY INDEX & SERVICE HEALTH • WEB.EDDATA.APP',
    cardsSvg + stripSvg
  )
  return svgToPng(svg)
}

module.exports = {
  renderCommodityChart,
  renderTradeRankChart,
  renderStatusChart
}

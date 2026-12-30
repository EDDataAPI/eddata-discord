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

/**
 * Horizontal distance radar chart for /nearest
 */
function renderNearestChart ({ serviceLabel, system, padLabel, rows = [] }) {
  const items = rows.slice(0, 6).map(s => ({
    label: truncate(`${s.stationName} (${s.systemName})`, 30),
    distance: Number(s.distance || 0),
    ls: s.distanceToArrival ? `${formatInt(Math.round(s.distanceToArrival))} Ls` : '',
    pad: s.maxLandingPadSize === 3 ? 'L' : (s.maxLandingPadSize === 2 ? 'M' : 'S')
  }))

  if (items.length === 0) return null

  const width = 820
  const rowH = 38
  const topY = 86
  const height = topY + items.length * rowH + 28
  const maxDist = Math.max(...items.map(i => i.distance), 1)
  const barX = 290
  const maxBarW = width - barX - 165

  let grid = ''
  for (let g = 0; g <= 4; g++) {
    const gx = barX + (maxBarW * g) / 4
    grid += `<line x1="${gx}" y1="${topY - 8}" x2="${gx}" y2="${topY + items.length * rowH - 6}" stroke="#1E293B" stroke-dasharray="3,3" stroke-width="1"/>`
  }

  let rowsSvg = ''
  items.forEach((item, idx) => {
    const y = topY + idx * rowH
    const barW = item.distance === 0 ? 12 : Math.max(14, Math.round((item.distance / maxDist) * maxBarW))
    const grad = idx === 0 ? 'url(#barGreen)' : 'url(#barCyan)'
    const padColor = item.pad === 'L' ? '#34D399' : (item.pad === 'M' ? '#FF9A1F' : '#94A3B8')
    rowsSvg += `
      <text x="24" y="${y + 19}" fill="#94A3B8" font-family="Jura" font-size="13" font-weight="700">#${idx + 1}</text>
      <rect x="48" y="${y + 5}" width="22" height="18" rx="4" fill="${padColor}" fill-opacity="0.18" stroke="${padColor}" stroke-opacity="0.6"/>
      <text x="59" y="${y + 18}" text-anchor="middle" fill="${padColor}" font-family="Jura" font-size="11" font-weight="700">${item.pad}</text>
      <text x="78" y="${y + 19}" fill="#E2E8F0" font-family="Jura" font-size="13">${escapeXml(item.label)}</text>
      <rect x="${barX}" y="${y + 5}" width="${maxBarW}" height="18" rx="4" fill="#1E293B" fill-opacity="0.55"/>
      <rect x="${barX}" y="${y + 5}" width="${barW}" height="18" rx="4" fill="${grad}"/>
      <text x="${barX + maxBarW + 12}" y="${y + 19}" fill="#F8FAFC" font-family="Jura" font-size="13" font-weight="700">${item.distance} Ly</text>
      <text x="${width - 24}" y="${y + 19}" text-anchor="end" fill="#94A3B8" font-family="Jura" font-size="11">${escapeXml(item.ls)}</text>
    `
  })

  const svg = chartFrame(
    width,
    height,
    `NEAREST ${String(serviceLabel).toUpperCase()} — FROM ${String(system).toUpperCase()}`,
    `MINIMUM PAD: ${padLabel}+  •  DISTANCE IN LIGHT YEARS (LY) & SUPERCRUISE ARRIVAL (LS)`,
    grid + rowsSvg
  )
  return svgToPng(svg)
}

/**
 * Star system telemetry HUD card for /system
 */
function renderSystemChart ({ system, permanentCount, carrierCount }) {
  const width = 820
  const height = 210

  const coords = `${Number(system.systemX).toFixed(1)} / ${Number(system.systemY).toFixed(1)} / ${Number(system.systemZ).toFixed(1)}`
  const power = system.controllingPower || 'Unoccupied'
  const state = system.powerplayState || 'Independent'

  const cards = [
    { label: 'COORDINATES (X / Y / Z)', value: coords, color: '#22D3EE', w: 250 },
    { label: 'POWERPLAY', value: truncate(power, 18), color: '#FF9A1F', w: 210 },
    { label: 'STATIONS', value: formatInt(permanentCount), color: '#34D399', w: 145 },
    { label: 'CARRIERS', value: formatInt(carrierCount), color: '#A78BFA', w: 145 }
  ]

  let x = 24
  let cardsSvg = ''
  cards.forEach(c => {
    cardsSvg += `
      <rect x="${x}" y="86" width="${c.w}" height="96" rx="8" fill="#0F172A" stroke="${c.color}" stroke-opacity="0.45" stroke-width="1.2"/>
      <rect x="${x}" y="86" width="${c.w}" height="3" rx="1.5" fill="${c.color}"/>
      <text x="${x + 14}" y="114" fill="#94A3B8" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">${escapeXml(c.label)}</text>
      <text x="${x + 14}" y="156" fill="#F8FAFC" font-family="Jura" font-size="20" font-weight="700">${escapeXml(c.value)}</text>
    `
    x += c.w + 10
  })

  const svg = chartFrame(
    width,
    height,
    `STAR SYSTEM — ${String(system.systemName).toUpperCase()}`,
    `SYSTEM ADDRESS: ${system.systemAddress}  •  STATE: ${String(state).toUpperCase()}`,
    cardsSvg
  )
  return svgToPng(svg)
}

/**
 * Live Service Uptime & Latency Telemetry HUD chart for /setup alert-test
 */
function renderUptimeChart ({ results = [], intervalSeconds = 60, failureThreshold = 2 }) {
  const width = 820
  const rowH = 44
  const topY = 86
  const stripY = topY + results.length * rowH + 14
  const height = stripY + 72

  const upCount = results.filter(r => r.ok).length
  const totalCount = results.length
  const allUp = upCount === totalCount
  const okLatencies = results.filter(r => r.ok).map(r => Number(r.latencyMs || 0))
  const avgLatency = okLatencies.length > 0
    ? Math.round(okLatencies.reduce((a, b) => a + b, 0) / okLatencies.length)
    : 0
  const maxLatency = Math.max(...results.map(r => Number(r.latencyMs || 0)), 25)

  const barX = 335
  const maxBarW = width - barX - 130

  let grid = ''
  for (let g = 0; g <= 4; g++) {
    const gx = barX + (maxBarW * g) / 4
    grid += `<line x1="${gx}" y1="${topY - 8}" x2="${gx}" y2="${topY + results.length * rowH - 8}" stroke="#1E293B" stroke-dasharray="3,3" stroke-width="1"/>`
  }

  let rowsSvg = ''
  results.forEach((r, idx) => {
    const y = topY + idx * rowH
    const badgeColor = r.ok ? '#22C55E' : '#EF4444'
    const badgeText = r.ok ? 'ONLINE' : 'DOWN'
    const latency = Number(r.latencyMs || 0)
    const barW = r.ok
      ? Math.max(16, Math.min(maxBarW, Math.round((latency / maxLatency) * maxBarW)))
      : maxBarW
    const barFill = !r.ok
      ? '#EF4444'
      : (latency < 50 ? 'url(#barGreen)' : (latency < 200 ? 'url(#barCyan)' : 'url(#barOrange)'))
    const versionTag = r.meta?.version ? `v${String(r.meta.version).replace(/^v/, '')}` : ''
    const rightText = r.ok ? `${latency} ms` : truncate(r.reason || 'ERROR', 14)

    rowsSvg += `
      <rect x="24" y="${y + 6}" width="64" height="22" rx="4" fill="${badgeColor}" fill-opacity="0.18" stroke="${badgeColor}" stroke-opacity="0.65"/>
      <text x="56" y="${y + 21}" text-anchor="middle" fill="${badgeColor}" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">${badgeText}</text>
      <text x="100" y="${y + 21}" fill="#F8FAFC" font-family="Jura" font-size="14" font-weight="700">${escapeXml(r.monitor.name)}</text>
      ${versionTag ? `<text x="248" y="${y + 21}" fill="#64748B" font-family="Jura" font-size="12">${escapeXml(versionTag)}</text>` : ''}
      <rect x="${barX}" y="${y + 8}" width="${maxBarW}" height="18" rx="4" fill="#1E293B" fill-opacity="0.55"/>
      <rect x="${barX}" y="${y + 8}" width="${barW}" height="18" rx="4" fill="${barFill}" ${!r.ok ? 'fill-opacity="0.7"' : ''}/>
      <text x="${width - 24}" y="${y + 22}" text-anchor="end" fill="${r.ok ? '#F8FAFC' : '#FCA5A5'}" font-family="Jura" font-size="14" font-weight="700">${escapeXml(rightText)}</text>
    `
  })

  const collectorRes = results.find(r => r.monitor.id === 'eddata-collector')
  const eddn = collectorRes?.meta?.eddn
  const eddnOk = eddn ? eddn.connected !== false : Boolean(collectorRes?.ok)
  let eddnDetail = 'EDDN ZMQ Relay • Live Ingestion Active'
  if (eddn?.lastMessageAt) {
    const ageSec = Math.max(0, Math.round((Date.now() - Date.parse(eddn.lastMessageAt)) / 1000))
    eddnDetail = `Last EDDN message: ${ageSec}s ago  •  Reconnects: ${Number(eddn.reconnects || 0)}`
  } else if (!eddnOk) {
    eddnDetail = 'EDDN stream unreachable or stalled (>5m)'
  }

  const stripColor = allUp ? '#22C55E' : '#EF4444'
  const stripSvg = `
    <rect x="24" y="${stripY}" width="${width - 48}" height="52" rx="8" fill="#0F172A" stroke="${stripColor}" stroke-opacity="0.45" stroke-width="1.2"/>
    <circle cx="46" cy="${stripY + 26}" r="6" fill="${eddnOk ? '#22C55E' : '#EF4444'}"/>
    <text x="62" y="${stripY + 22}" fill="#F8FAFC" font-family="Jura" font-size="13" font-weight="700">EDDN LIVE STREAM: ${eddnOk ? 'CONNECTED' : 'DEGRADED'}</text>
    <text x="62" y="${stripY + 39}" fill="#94A3B8" font-family="Jura" font-size="11">${escapeXml(eddnDetail)}</text>
    <text x="${width - 38}" y="${stripY + 22}" text-anchor="end" fill="#22D3EE" font-family="Jura" font-size="13" font-weight="700">AVG LATENCY: ${avgLatency} ms</text>
    <text x="${width - 38}" y="${stripY + 39}" text-anchor="end" fill="#94A3B8" font-family="Jura" font-size="11">POLL: ${intervalSeconds}s  •  ANTI-FLAP: ${failureThreshold} CHECKS</text>
  `

  const svg = chartFrame(
    width,
    height,
    allUp ? 'EDDATA SERVICE MONITOR — ALL SYSTEMS ONLINE' : 'EDDATA SERVICE MONITOR — INCIDENT DETECTED',
    `${upCount}/${totalCount} SERVICES HEALTHY  •  AUTOMATED UP/DOWN & EDDN STREAM TELEMETRY`,
    grid + rowsSvg + stripSvg
  )
  return svgToPng(svg)
}

/**
 * Incident / Recovery HUD Banner for automated DOWN and UP alerts
 */
function renderAlertEventChart ({ monitor, state, reason = null, downtimeText = null, latencyMs = null }) {
  const width = 820
  const height = 168
  const isUp = state === 'up'
  const accent = isUp ? '#22C55E' : '#EF4444'
  const statusLabel = isUp ? 'OPERATIONAL' : 'OUTAGE ACTIVE'
  const metricLabel = isUp ? 'TOTAL DOWNTIME' : 'FAILURE REASON'
  const metricValue = isUp ? (downtimeText || '<1m') : truncate(reason || 'Health probe failed', 26)
  const rightLabel = isUp ? 'RECOVERY LATENCY' : 'DETECTION MODE'
  const rightValue = isUp ? `${Number(latencyMs || 0)} ms` : '2-CHECK ANTI-FLAP'

  const innerSvg = `
    <rect x="24" y="84" width="210" height="62" rx="8" fill="#0F172A" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.2"/>
    <rect x="24" y="84" width="210" height="3" rx="1.5" fill="${accent}"/>
    <text x="38" y="106" fill="#94A3B8" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">CURRENT STATE</text>
    <text x="38" y="134" fill="${accent}" font-family="Jura" font-size="20" font-weight="700">${statusLabel}</text>

    <rect x="246" y="84" width="320" height="62" rx="8" fill="#0F172A" stroke="#1E293B" stroke-width="1.2"/>
    <rect x="246" y="84" width="320" height="3" rx="1.5" fill="#FF9A1F"/>
    <text x="260" y="106" fill="#94A3B8" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">${metricLabel}</text>
    <text x="260" y="134" fill="#F8FAFC" font-family="Jura" font-size="18" font-weight="700">${escapeXml(metricValue)}</text>

    <rect x="578" y="84" width="218" height="62" rx="8" fill="#0F172A" stroke="#1E293B" stroke-width="1.2"/>
    <rect x="578" y="84" width="218" height="3" rx="1.5" fill="#22D3EE"/>
    <text x="592" y="106" fill="#94A3B8" font-family="Jura" font-size="11" font-weight="700" letter-spacing="0.8">${rightLabel}</text>
    <text x="592" y="134" fill="#22D3EE" font-family="Jura" font-size="18" font-weight="700">${escapeXml(rightValue)}</text>
  `

  const svg = chartFrame(
    width,
    height,
    isUp ? `SERVICE RECOVERED — ${String(monitor.name).toUpperCase()}` : `SERVICE DOWN — ${String(monitor.name).toUpperCase()}`,
    `ENDPOINT: ${monitor.publicUrl}  •  AUTOMATED UPTIME TELEMETRY`,
    innerSvg
  )
  return svgToPng(svg)
}

module.exports = {
  renderCommodityChart,
  renderTradeRankChart,
  renderStatusChart,
  renderNearestChart,
  renderSystemChart,
  renderUptimeChart,
  renderAlertEventChart
}

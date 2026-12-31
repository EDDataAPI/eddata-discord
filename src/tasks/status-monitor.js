const { AttachmentBuilder } = require('discord.js')
const config = require('../config')
const logger = require('../logger')
const metrics = require('../metrics')
const { getAlertSubscribedGuilds } = require('../db')
const { renderUptimeChart, renderAlertEventChart } = require('../ui/charts')
const {
  buildHudCard,
  section,
  mediaGallery,
  linkButton,
  ACCENT_ED_GREEN,
  ACCENT_ED_ERROR,
  ACCENT_ED_ORANGE
} = require('../ui/components-v2')

const FAILURE_THRESHOLD = 4
const STARTUP_GRACE_MS = 3 * 60 * 1000
const PROBE_TIMEOUT_MS = 8000
const EDDN_STALE_MS = 5 * 60 * 1000
const monitorStartedAt = Date.now()

const MONITORS = [
  {
    id: 'eddata-api',
    name: 'EDData API',
    probeUrl: `${config.EDDATA_API_INTERNAL_URL}/v2/version`,
    publicUrl: config.EDDATA_API_PUBLIC_URL
  },
  {
    id: 'eddata-www',
    name: 'EDData Web',
    probeUrl: `${config.EDDATA_WWW_INTERNAL_URL}/api/health`,
    publicUrl: config.EDDATA_WWW_URL
  },
  {
    id: 'eddata-auth',
    name: 'EDData Auth',
    probeUrl: `${config.EDDATA_AUTH_INTERNAL_URL}/health`,
    publicUrl: 'https://auth.eddata.app'
  },
  {
    id: 'eddata-collector',
    name: 'EDDN Collector',
    probeUrl: `${config.EDDATA_COLLECTOR_INTERNAL_URL}/health`,
    publicUrl: 'https://collector.eddata.app',
    checkEddnStream: true
  }
]

const monitorStates = new Map()

function formatDuration (ms) {
  const totalSec = Math.max(1, Math.round(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  const parts = []
  if (hours > 0) parts.push(`${hours}h`)
  if (mins > 0) parts.push(`${mins}m`)
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`)
  return parts.join(' ')
}

function alertButtons () {
  return [
    linkButton('API HUD', config.EDDATA_API_PUBLIC_URL),
    linkButton('Collector HUD', 'https://collector.eddata.app'),
    linkButton('Status Page', config.EDDATA_STATUS_URL),
    linkButton('Live Metrics', config.EDDATA_METRICS_URL)
  ]
}

function buildDownAlertCard (monitor, reason, detectedAtMs) {
  const ts = Math.floor(detectedAtMs / 1000)
  const files = []
  const sections = []

  try {
    const png = renderAlertEventChart({ monitor, state: 'down', reason })
    if (png) {
      files.push(new AttachmentBuilder(png, { name: 'alert-hud.png' }))
      sections.push(mediaGallery('alert-hud.png', `${monitor.name} outage telemetry`))
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to render DOWN alert chart')
  }

  sections.push(
    section([
      '### 🚨 Outage Telemetry',
      `**Service:** ${monitor.name} (\`${monitor.id}\`) • **State:** 🔴 \`DOWN\``,
      `**Reason:** \`${reason}\` • **Detected:** <t:${ts}:F> (<t:${ts}:R>)`
    ], linkButton('Open Endpoint', monitor.publicUrl))
  )

  return buildHudCard({
    title: `🔴 Service Outage — ${monitor.name}`,
    headerInfo: `Confirmed after **${FAILURE_THRESHOLD} consecutive failed checks**`,
    subtitle: 'EDData Automated Uptime & EDDN Stream Monitor',
    sections,
    footer: 'EDData.app • Automated Incident Monitor',
    accentColor: ACCENT_ED_ERROR,
    buttons: alertButtons(),
    files
  })
}

function buildUpAlertCard (monitor, downtimeMs, latencyMs, recoveredAtMs) {
  const ts = Math.floor(recoveredAtMs / 1000)
  const downtimeText = formatDuration(downtimeMs)
  const files = []
  const sections = []

  try {
    const png = renderAlertEventChart({ monitor, state: 'up', downtimeText, latencyMs })
    if (png) {
      files.push(new AttachmentBuilder(png, { name: 'alert-hud.png' }))
      sections.push(mediaGallery('alert-hud.png', `${monitor.name} recovery telemetry`))
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to render UP alert chart')
  }

  sections.push(
    section([
      '### ✅ Service Restored',
      `**Service:** ${monitor.name} (\`${monitor.id}\`) • **State:** 🟢 \`OPERATIONAL\``,
      `**Downtime:** \`${downtimeText}\` • **Latency:** \`${latencyMs} ms\` • **Recovered:** <t:${ts}:R>`
    ], linkButton('Open Endpoint', monitor.publicUrl))
  )

  return buildHudCard({
    title: `🟢 Service Recovered — ${monitor.name}`,
    headerInfo: `Back online after **${downtimeText}** downtime`,
    subtitle: 'EDData Automated Uptime & EDDN Stream Monitor',
    sections,
    footer: 'EDData.app • Automated Incident Monitor',
    accentColor: ACCENT_ED_GREEN,
    buttons: alertButtons(),
    files
  })
}

function buildTestAlertCard (results) {
  const upCount = results.filter(r => r.ok).length
  const totalCount = results.length
  const allUp = upCount === totalCount
  const nowUnix = Math.floor(Date.now() / 1000)
  const files = []
  const sections = []

  try {
    const png = renderUptimeChart({
      results,
      intervalSeconds: config.ALERT_POLL_INTERVAL_SECONDS,
      failureThreshold: FAILURE_THRESHOLD
    })
    if (png) {
      files.push(new AttachmentBuilder(png, { name: 'uptime-hud.png' }))
      sections.push(mediaGallery('uptime-hud.png', 'EDData Live Service Telemetry'))
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to render uptime test chart')
  }

  const serviceLines = results.map(r => {
    const icon = r.ok ? '🟢' : '🔴'
    const versionBadge = r.meta?.version ? ` \`v${String(r.meta.version).replace(/^v/, '')}\`` : ''
    let detail = r.ok ? `\`${r.latencyMs} ms\`` : `\`${r.reason}\``
    if (r.monitor.checkEddnStream && r.ok && r.meta?.eddn?.lastMessageAt) {
      const msgUnix = Math.floor(Date.parse(r.meta.eddn.lastMessageAt) / 1000)
      if (Number.isFinite(msgUnix)) {
        detail += ` • EDDN <t:${msgUnix}:R>`
      }
    }
    return `${icon} **${r.monitor.name}**${versionBadge} — ${detail}`
  })

  sections.push(
    section([
      '### 🛰️ Live Probe Results',
      serviceLines.join('\n')
    ], linkButton('Open Status', config.EDDATA_STATUS_URL))
  )

  sections.push(
    section([
      '### 🛡️ Alerting Policy & Coverage',
      `Poll interval: \`${config.ALERT_POLL_INTERVAL_SECONDS}s\` • Anti-flap: \`${FAILURE_THRESHOLD} checks\` • EDDN stall guard: \`5m\``,
      `Verified <t:${nowUnix}:R> — automatic **DOWN** & **UP (downtime + latency)** cards post here.`
    ], linkButton('EDData.app', config.EDDATA_WWW_URL))
  )

  return buildHudCard({
    title: allUp ? '🟢 Status Monitor — All Systems Operational' : '🟠 Status Monitor — Issues Detected',
    headerInfo: `**${upCount}/${totalCount} Services Online** • Live Uptime & EDDN Telemetry`,
    subtitle: `Probe interval ${config.ALERT_POLL_INTERVAL_SECONDS}s • Anti-flap threshold ${FAILURE_THRESHOLD} checks`,
    sections,
    footer: 'EDData.app • Automated Service Monitor',
    accentColor: allUp ? ACCENT_ED_GREEN : (upCount === 0 ? ACCENT_ED_ERROR : ACCENT_ED_ORANGE),
    buttons: alertButtons(),
    files
  })
}

async function probeMonitor (monitor) {
  const started = Date.now()
  try {
    const res = await fetch(monitor.probeUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      headers: { 'User-Agent': 'EDData-Discord-Monitor/1.16' }
    })
    const latencyMs = Date.now() - started
    const body = await res.json().catch(() => null)
    const meta = {
      version: body?.version || body?.apiVersion || null,
      eddn: body?.eddn || null
    }

    if (!res.ok) {
      return {
        monitor,
        ok: false,
        latencyMs,
        reason: `HTTP ${res.status} ${res.statusText || 'Error'}`.trim(),
        meta
      }
    }
    if (monitor.checkEddnStream) {
      if (!body || !body.eddn) {
        return {
          monitor,
          ok: false,
          latencyMs,
          reason: 'Invalid Collector Health JSON (missing eddn telemetry)',
          meta
        }
      }
      if (body.eddn.connected === false) {
        return {
          monitor,
          ok: false,
          latencyMs,
          reason: 'EDDN Stream Disconnected (eddn.connected=false)',
          meta
        }
      }
      if (body?.eddn?.lastMessageAt) {
        const ageMs = Date.now() - Date.parse(body.eddn.lastMessageAt)
        if (Number.isFinite(ageMs) && ageMs > EDDN_STALE_MS) {
          return {
            monitor,
            ok: false,
            latencyMs,
            reason: `EDDN Stream Stalled (no message for ${formatDuration(ageMs)})`,
            meta
          }
        }
      }
    }
    return { monitor, ok: true, latencyMs, reason: null, meta }
  } catch (err) {
    const latencyMs = Date.now() - started
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'
    const reason = isTimeout
      ? `Connection Timeout (>${Math.round(PROBE_TIMEOUT_MS / 1000)}s)`
      : (err?.cause?.code || err?.message || 'Connection Failed')
    return { monitor, ok: false, latencyMs, reason, meta: {} }
  }
}

async function broadcastAlert (client, monitorId, stateLabel, payload) {
  const targets = getAlertSubscribedGuilds()
  if (targets.length === 0) return

  for (const { guildId, alertChannelId } of targets) {
    try {
      const channel = await client.channels.fetch(alertChannelId)
      if (channel && channel.isTextBased()) {
        await channel.send(payload)
        metrics.alertsSentTotal.inc({ service: monitorId, state: stateLabel })
      }
    } catch (err) {
      logger.warn({ guildId, alertChannelId, monitorId, err: err.message }, 'Failed to post status alert to channel')
    }
  }
}

let cycleInFlight = false

async function runHealthCycle (client, silentInitial = false) {
  if (cycleInFlight) {
    logger.debug('Skipping overlapping status monitor health cycle')
    return []
  }
  cycleInFlight = true
  try {
    const results = await Promise.all(MONITORS.map(probeMonitor))

    for (const res of results) {
      const { monitor, ok, latencyMs, reason } = res
      metrics.serviceUpGauge.set({ service: monitor.id }, ok ? 1 : 0)

      const prev = monitorStates.get(monitor.id)
      if (!prev) {
        monitorStates.set(monitor.id, {
          status: ok ? 'up' : 'down',
          alertedDown: false,
          consecutiveFailures: ok ? 0 : FAILURE_THRESHOLD,
          downSince: ok ? null : Date.now(),
          lastError: reason,
          lastLatencyMs: latencyMs
        })
        if (!ok && !silentInitial) {
          logger.warn({ service: monitor.id, reason }, 'Service detected DOWN on initial check')
        }
        continue
      }

      prev.lastLatencyMs = latencyMs

      const inStartupGrace = Date.now() - monitorStartedAt < STARTUP_GRACE_MS

      if (ok) {
        const shouldSendUpAlert = prev.status === 'down' && prev.alertedDown
        const downSince = prev.downSince || Date.now()
        prev.status = 'up'
        prev.alertedDown = false
        prev.consecutiveFailures = 0
        prev.downSince = null
        prev.lastError = null

        if (shouldSendUpAlert && !inStartupGrace) {
          const now = Date.now()
          const downtimeMs = Math.max(1000, now - downSince)
          logger.info({ service: monitor.id, downtimeMs, latencyMs }, 'Service recovered — dispatching UP alert')
          const payload = buildUpAlertCard(monitor, downtimeMs, latencyMs, now)
          await broadcastAlert(client, monitor.id, 'up', payload)
        }
      } else {
        prev.consecutiveFailures += 1
        prev.lastError = reason

        if (inStartupGrace) {
          logger.debug({ service: monitor.id, consecutiveFailures: prev.consecutiveFailures }, 'Suppressing DOWN alert during startup grace period')
          continue
        }

        if (prev.status === 'up' && prev.consecutiveFailures >= FAILURE_THRESHOLD) {
          const now = Date.now()
          prev.status = 'down'
          prev.alertedDown = true
          prev.downSince = now
          logger.warn({ service: monitor.id, reason }, 'Service confirmed DOWN — dispatching DOWN alert')
          const payload = buildDownAlertCard(monitor, reason, now)
          await broadcastAlert(client, monitor.id, 'down', payload)
        }
      }
    }

    return results
  } finally {
    cycleInFlight = false
  }
}

async function runImmediateProbe () {
  return Promise.all(MONITORS.map(probeMonitor))
}

function startStatusMonitorTask (client) {
  const intervalMs = config.ALERT_POLL_INTERVAL_SECONDS * 1000

  // Baseline probe 10s after bot ready (silent so restarts never spam)
  const initialTimer = setTimeout(() => {
    runHealthCycle(client, true).catch(err => {
      logger.warn({ err: err.message }, 'Initial status monitor cycle failed')
    })
  }, 10000)
  initialTimer.unref()

  const timer = setInterval(() => {
    runHealthCycle(client, false).catch(err => {
      logger.warn({ err: err.message }, 'Status monitor cycle failed')
    })
  }, intervalMs)
  timer.unref()

  logger.info({ intervalSeconds: config.ALERT_POLL_INTERVAL_SECONDS, monitors: MONITORS.length }, 'Status uptime monitor started')

  return {
    stop () {
      clearTimeout(initialTimer)
      clearInterval(timer)
    }
  }
}

module.exports = {
  startStatusMonitorTask,
  runImmediateProbe,
  buildTestAlertCard
}

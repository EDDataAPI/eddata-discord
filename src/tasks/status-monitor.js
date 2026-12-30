const config = require('../config')
const logger = require('../logger')
const metrics = require('../metrics')
const { getAlertSubscribedGuilds } = require('../db')
const {
  buildHudCard,
  linkButton,
  ACCENT_ED_GREEN,
  ACCENT_ED_ERROR,
  ACCENT_ED_CYAN
} = require('../ui/components-v2')

const FAILURE_THRESHOLD = 2
const PROBE_TIMEOUT_MS = 8000
const EDDN_STALE_MS = 5 * 60 * 1000

const MONITORS = [
  {
    id: 'eddata-api',
    name: 'EDData API',
    probeUrl: `${config.EDDATA_API_INTERNAL_URL}/v2/version`,
    publicUrl: `${config.EDDATA_API_PUBLIC_URL}/v2/version`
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
    publicUrl: config.EDDATA_STATUS_URL,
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
    linkButton('Status Page', config.EDDATA_STATUS_URL),
    linkButton('Live Metrics', config.EDDATA_METRICS_URL),
    linkButton('EDData.app', config.EDDATA_WWW_URL)
  ]
}

function buildDownAlertCard (monitor, reason, detectedAtMs) {
  const ts = Math.floor(detectedAtMs / 1000)
  return buildHudCard({
    title: `🔴 Monitor is DOWN — ${monitor.name}`,
    subtitle: 'EDData Live Uptime Monitor',
    sections: [
      `**Service:** ${monitor.name} (\`${monitor.id}\`)\n` +
      `**Endpoint:** ${monitor.publicUrl}\n` +
      '**Status:** 🔴 `DOWN`\n' +
      `**Reason:** \`${reason}\`\n` +
      `**Detected:** <t:${ts}:F> (<t:${ts}:R>)`
    ],
    footer: 'EDData.app • Automated Service Monitor',
    accentColor: ACCENT_ED_ERROR,
    buttons: alertButtons()
  })
}

function buildUpAlertCard (monitor, downtimeMs, latencyMs, recoveredAtMs) {
  const ts = Math.floor(recoveredAtMs / 1000)
  return buildHudCard({
    title: `🟢 Monitor is UP — ${monitor.name}`,
    subtitle: 'EDData Live Uptime Monitor',
    sections: [
      `**Service:** ${monitor.name} (\`${monitor.id}\`)\n` +
      `**Endpoint:** ${monitor.publicUrl}\n` +
      '**Status:** 🟢 `OPERATIONAL`\n' +
      `**Downtime:** \`${formatDuration(downtimeMs)}\` • **Latency:** \`${latencyMs} ms\`\n` +
      `**Recovered:** <t:${ts}:F> (<t:${ts}:R>)`
    ],
    footer: 'EDData.app • Automated Service Monitor',
    accentColor: ACCENT_ED_GREEN,
    buttons: alertButtons()
  })
}

function buildTestAlertCard (results) {
  const allUp = results.every(r => r.ok)
  const lines = results.map(r => {
    const icon = r.ok ? '🟢' : '🔴'
    const detail = r.ok ? `\`${r.latencyMs} ms\`` : `\`${r.reason}\``
    return `${icon} **${r.monitor.name}** — ${detail}`
  })
  return buildHudCard({
    title: allUp ? '🟢 Status Monitor Test — All Systems Operational' : '🟠 Status Monitor Test — Issues Detected',
    subtitle: `Checking every ${config.ALERT_POLL_INTERVAL_SECONDS}s • Anti-flap threshold: ${FAILURE_THRESHOLD} checks`,
    sections: [
      lines.join('\n'),
      'Automatic **DOWN** and **UP (recovery + downtime duration)** alerts will be posted in this channel.'
    ],
    footer: 'EDData.app • Automated Service Monitor',
    accentColor: allUp ? ACCENT_ED_GREEN : ACCENT_ED_CYAN,
    buttons: alertButtons()
  })
}

async function probeMonitor (monitor) {
  const started = Date.now()
  try {
    const res = await fetch(monitor.probeUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      headers: { 'User-Agent': 'EDData-Discord-Monitor/1.9' }
    })
    const latencyMs = Date.now() - started
    if (!res.ok) {
      return {
        monitor,
        ok: false,
        latencyMs,
        reason: `HTTP ${res.status} ${res.statusText || 'Error'}`.trim()
      }
    }
    if (monitor.checkEddnStream) {
      const body = await res.json().catch(() => null)
      if (body?.eddn?.connected === false) {
        return {
          monitor,
          ok: false,
          latencyMs,
          reason: 'EDDN Stream Disconnected (eddn.connected=false)'
        }
      }
      if (body?.eddn?.lastMessageAt) {
        const ageMs = Date.now() - Date.parse(body.eddn.lastMessageAt)
        if (Number.isFinite(ageMs) && ageMs > EDDN_STALE_MS) {
          return {
            monitor,
            ok: false,
            latencyMs,
            reason: `EDDN Stream Stalled (no message for ${formatDuration(ageMs)})`
          }
        }
      }
    }
    return { monitor, ok: true, latencyMs, reason: null }
  } catch (err) {
    const latencyMs = Date.now() - started
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'
    const reason = isTimeout
      ? `Connection Timeout (>${Math.round(PROBE_TIMEOUT_MS / 1000)}s)`
      : (err?.cause?.code || err?.message || 'Connection Failed')
    return { monitor, ok: false, latencyMs, reason }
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

async function runHealthCycle (client, silentInitial = false) {
  const results = await Promise.all(MONITORS.map(probeMonitor))

  for (const res of results) {
    const { monitor, ok, latencyMs, reason } = res
    metrics.serviceUpGauge.set({ service: monitor.id }, ok ? 1 : 0)

    const prev = monitorStates.get(monitor.id)
    if (!prev) {
      monitorStates.set(monitor.id, {
        status: ok ? 'up' : 'down',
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

    if (ok) {
      const wasDown = prev.status === 'down'
      const downSince = prev.downSince || Date.now()
      prev.status = 'up'
      prev.consecutiveFailures = 0
      prev.downSince = null
      prev.lastError = null

      if (wasDown) {
        const now = Date.now()
        const downtimeMs = Math.max(1000, now - downSince)
        logger.info({ service: monitor.id, downtimeMs, latencyMs }, 'Service recovered — dispatching UP alert')
        const payload = buildUpAlertCard(monitor, downtimeMs, latencyMs, now)
        await broadcastAlert(client, monitor.id, 'up', payload)
      }
    } else {
      prev.consecutiveFailures += 1
      prev.lastError = reason

      if (prev.status === 'up' && prev.consecutiveFailures >= FAILURE_THRESHOLD) {
        const now = Date.now()
        prev.status = 'down'
        prev.downSince = now
        logger.warn({ service: monitor.id, reason }, 'Service confirmed DOWN — dispatching DOWN alert')
        const payload = buildDownAlertCard(monitor, reason, now)
        await broadcastAlert(client, monitor.id, 'down', payload)
      }
    }
  }

  return results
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

const config = require('../config')
const logger = require('../logger')

const TIMEOUT_MS = 10000

function isAuthBridgeConfigured () {
  return Boolean(config.EDDATA_ADMIN_TOKEN && config.EDDATA_AUTH_INTERNAL_URL)
}

async function authRequest (method, path, body = null) {
  if (!isAuthBridgeConfigured()) return null

  const headers = {
    'X-Admin-Token': config.EDDATA_ADMIN_TOKEN,
    Accept: 'application/json'
  }
  const opts = {
    method,
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body)
  }

  const res = await fetch(`${config.EDDATA_AUTH_INTERNAL_URL}${path}`, opts)
  if (res.status === 404) return null
  if (!res.ok) {
    logger.warn({ method, path, status: res.status }, 'Auth bridge request failed')
    return null
  }
  return res.json()
}

async function createFrontierLink (discordUserId) {
  return authRequest('POST', '/internal/discord/link-token', { discordUserId })
}

async function getFrontierProfile (discordUserId) {
  try {
    return await authRequest('GET', `/internal/discord/${encodeURIComponent(discordUserId)}/profile`)
  } catch (err) {
    logger.debug({ err: err.message }, 'Frontier profile lookup failed')
    return null
  }
}

async function getFrontierCarrier (discordUserId) {
  try {
    return await authRequest('GET', `/internal/discord/${encodeURIComponent(discordUserId)}/fleetcarrier`)
  } catch (err) {
    logger.debug({ err: err.message }, 'Frontier carrier lookup failed')
    return null
  }
}

async function unlinkFrontierAccount (discordUserId) {
  return authRequest('DELETE', `/internal/discord/${encodeURIComponent(discordUserId)}`)
}

module.exports = {
  isAuthBridgeConfigured,
  createFrontierLink,
  getFrontierProfile,
  getFrontierCarrier,
  unlinkFrontierAccount
}

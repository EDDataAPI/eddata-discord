const config = require('../config')
const logger = require('../logger')

const REQUEST_TIMEOUT_MS = 8000
let cachedCommodities = []
let commoditiesCachedAt = 0
const COMMODITY_CACHE_TTL_MS = 10 * 60 * 1000

async function apiGet (endpointPath, params = {}) {
  const url = new URL(endpointPath, config.EDDATA_API_INTERNAL_URL)
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      url.searchParams.set(key, String(val))
    }
  }

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (res.status === 404) return null
    if (!res.ok) {
      const err = new Error(`API HTTP ${res.status}`)
      err.isHttpError = true
      throw err
    }
    return await res.json()
  } catch (internalErr) {
    // Only fall back to public API on network/DNS connection errors, never on HTTP 4xx/5xx or timeouts
    if (internalErr?.isHttpError || internalErr?.name === 'TimeoutError' || internalErr?.name === 'AbortError') {
      throw internalErr
    }
    const fallbackUrl = new URL(endpointPath, config.EDDATA_API_PUBLIC_URL)
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        fallbackUrl.searchParams.set(key, String(val))
      }
    }
    logger.debug({ err: internalErr.message, fallbackUrl: fallbackUrl.toString() }, 'Falling back to public API')
    const res = await fetch(fallbackUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Public API HTTP ${res.status}`)
    return await res.json()
  }
}

async function getCommodityList () {
  if (cachedCommodities.length > 0 && Date.now() - commoditiesCachedAt < COMMODITY_CACHE_TTL_MS) {
    return cachedCommodities
  }
  try {
    const data = await apiGet('/v2/commodities')
    if (Array.isArray(data)) {
      cachedCommodities = data
        .map(c => ({
          slug: (c.commodityName || c.name || '').toLowerCase(),
          label: c.commodityName || c.name || ''
        }))
        .filter(c => c.slug.length > 0)
      commoditiesCachedAt = Date.now()
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to refresh commodity autocomplete cache')
  }
  return cachedCommodities
}

async function searchSystems (query) {
  if (!query || query.trim().length < 2) return []
  try {
    const data = await apiGet(`/v2/search/system/name/${encodeURIComponent(query.trim())}`)
    return Array.isArray(data) ? data.slice(0, 20) : []
  } catch {
    return []
  }
}

module.exports = {
  apiGet,
  getCommodityList,
  searchSystems
}

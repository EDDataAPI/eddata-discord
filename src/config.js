const fs = require('fs')
const path = require('path')
const { z } = require('zod')

if (fs.existsSync(path.join(process.cwd(), '.env'))) {
  process.loadEnvFile(path.join(process.cwd(), '.env'))
}

const envSchema = z.object({
  DISCORD_TOKEN: z.string().min(20, 'DISCORD_TOKEN is required'),
  DISCORD_CLIENT_ID: z.string().min(10, 'DISCORD_CLIENT_ID is required'),
  EDDATA_API_INTERNAL_URL: z.string().url().default('http://eddata-api:3001'),
  EDDATA_AUTH_INTERNAL_URL: z.string().url().default('http://eddata-auth:3003'),
  EDDATA_WWW_INTERNAL_URL: z.string().url().default('http://eddata-www:3000'),
  EDDATA_COLLECTOR_INTERNAL_URL: z.string().url().default('http://eddata-collector:3002'),
  EDDATA_ADMIN_TOKEN: z.string().default(''),
  EDDATA_API_PUBLIC_URL: z.string().url().default('https://api.eddata.app'),
  EDDATA_WWW_URL: z.string().url().default('https://eddata.app'),
  EDDATA_STATUS_URL: z.string().url().default('https://status.eddata.app'),
  EDDATA_METRICS_URL: z.string().url().default('https://metrics.eddata.app'),
  EDDATA_DONATE_URL: z.string().url().default('https://donate.goover.dev'),
  ALERT_POLL_INTERVAL_SECONDS: z.coerce.number().int().min(15).max(3600).default(60),
  EDDATA_DISCORD_DATA_DIR: z.string().default(path.join(process.cwd(), 'data')),
  EDDATA_DISCORD_HEALTH_PORT: z.coerce.number().int().min(1).max(65535).default(3004),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info')
})

const parsed = envSchema.safeParse(process.env)
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

module.exports = parsed.data

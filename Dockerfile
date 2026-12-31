# Multi-stage build on Debian 13 (Trixie) with Node.js 26
FROM node:26-trixie-slim AS builder

ENV npm_config_update_notifier=false

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev && \
    npm cache clean --force

# Production stage (no compilers or build tools)
FROM node:26-trixie-slim AS production

RUN apt-get update && \
    apt-get upgrade -y --no-install-recommends && \
    rm -rf /var/lib/apt/lists/* && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
           /usr/local/lib/node_modules/corepack /usr/local/bin/corepack \
           /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg && \
    groupadd -g 1001 -r eddata && \
    useradd -r -u 1001 -g eddata -m -d /home/eddata eddata

WORKDIR /app

COPY --from=builder --chown=eddata:eddata /app/node_modules ./node_modules
COPY --chown=eddata:eddata package*.json ./
COPY --chown=eddata:eddata src ./src
COPY --chown=eddata:eddata assets ./assets

RUN mkdir -p /app/data && chown -R eddata:eddata /app

USER eddata

EXPOSE 3004

LABEL org.opencontainers.image.title="EDData Discord Bot"
LABEL org.opencontainers.image.description="Official Elite Dangerous Discord Bot for EDData.app"
LABEL org.opencontainers.image.vendor="EDDataAPI"
LABEL org.opencontainers.image.source="https://github.com/EDDataAPI/eddata-discord"

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD node -e " \
        const http = require('http'); \
        const req = http.request({ hostname: '127.0.0.1', port: process.env.EDDATA_DISCORD_HEALTH_PORT || 3004, path: '/health', timeout: 5000 }, (res) => { \
            process.exit(res.statusCode === 200 ? 0 : 1); \
        }); \
        req.on('error', () => process.exit(1)); \
        req.on('timeout', () => { req.destroy(); process.exit(1); }); \
        req.end();" || exit 1

CMD ["node", "src/index.js"]

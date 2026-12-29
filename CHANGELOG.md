# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added (1.1.0)
- Added internal Prometheus `/metrics` endpoint (`@prometheus-io/client`, `src/metrics.js`) on port `3004` exposing default Node.js runtime metrics, Discord gateway readiness, WebSocket ping, guild count, and slash command execution counters (`ok`, `error`, `rate_limited`).

### Fixed (1.0.1)
- Added an `uncaughtException` handler in `src/index.js` that logs fatal errors via `pino` and triggers graceful shutdown (`client.destroy()` and SQLite close).

### Added (1.0.0)
- Initial release of `eddata-discord` powered by `discord.js`, `pino`, `better-sqlite3`, `node-cron`, `rate-limiter-flexible`, and `zod` on Node.js 26 / Debian 13 (`node:26-trixie-slim`).
- Added 9 slash commands with live autocomplete and Discord Components V2 HUD cards: `/sell`, `/buy`, `/commodity`, `/system`, `/nearest`, `/carriers`, `/galnet`, `/status`, and `/setup`.
- Added automatic per-guild GalNet News feed (`node-cron`) with deduplication in `bot.db` (SQLite WAL).
- Added internal HTTP `/health` endpoint (port `3004`) for Docker and Uptime Kuma monitoring.

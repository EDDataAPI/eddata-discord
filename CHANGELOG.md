# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security
- Refreshed transitive dependencies in `package-lock.json` (`npm audit` = 0 vulnerabilities).

### Security & Fixed (1.18.0) — Deep Audit Reliability & Permission Hardening
- **Runtime Permission Enforcement (`src/commands/setup.js`):** Added explicit runtime `interaction.inGuild()` + `ManageGuild` permission check inside `execute()`.
- **Allowed Mentions & Ephemeral Error Fix (`src/ui/components-v2.js`, `src/index.js`):** Added `allowed_mentions: { parse: [] }` to `buildHudCard()` to prevent `@everyone`/`@here` injection, matched error-reply ephemerality to the deferred interaction flag (fixing stuck *"thinking..."* errors), wrapped `/health` & `/metrics` HTTP handler in `try/catch` with pathname parsing, and exited with code `1` on `uncaughtException`.
- **Status Monitor & API Client Hardening (`src/tasks/status-monitor.js`, `src/api/eddata-client.js`, `src/ui/charts.js`):** Added `cycleInFlight` re-entrancy lock, tracked `alertedDown` to eliminate phantom UP alerts after restarts, rejected malformed/empty collector health JSON, restricted public-API fallback strictly to network/DNS errors (never HTTP 4xx/5xx or timeouts), and updated the chart banner to `4-CHECK ANTI-FLAP`.

### Changed (1.17.0) — Deploy-Safe Uptime Alert Grace Period
- Raised `FAILURE_THRESHOLD` from `2` to `4` consecutive failed probes in `src/tasks/status-monitor.js` so normal 45–90s Docker Compose redeploys no longer trigger false-positive `DOWN` alerts.
- Added a 3-minute `STARTUP_GRACE_MS` window after bot boot during which probes still update Prometheus metrics/state without broadcasting Discord alerts.

### Security (1.16.1)
- Added `SECURITY.md` and `.github/dependabot.yml` (npm, docker, github-actions).
- Hardened production `Dockerfile` (`apt-get upgrade -y` and stripped unused global `npm`/`corepack`/`yarn` binaries from the runtime stage to eliminate bundled `node-tar`/`glob`/`minimatch` Trivy CVEs).
- Configured `ignore-unfixed: true` on Trivy image scans in `.github/workflows/docker-publish.yml`.

### Changed (1.16.0)
- Redesigned Service Status Monitor test, `DOWN`, and `UP` alert cards (`src/tasks/status-monitor.js`) with generated dark Elite HUD telemetry PNG charts (`renderUptimeChart` & `renderAlertEventChart` in `src/ui/charts.js`), Components V2 `Section` + inline `LinkButton` accessories, live service version badges, and real-time EDDN stream status/timestamp indicators.
- Suppressed noisy `npm notice` update banners during Docker builds via `ENV npm_config_update_notifier=false`.

### Added (1.15.1)
- Enhanced the built-in uptime monitor (`src/tasks/status-monitor.js`) to inspect the collector's `/health` payload and trigger DOWN/recovery alerts when the EDDN stream disconnects (`eddn.connected === false`) or stalls for more than 5 minutes without new messages.

### Added (1.15.0)
- Added **`/colonisation`** slash command to find nearest high-stock non-carrier stations supplying Trailblazers construction materials (`Steel`, `Titanium`, `Aluminium`, `CMM Composite`, `Liquid Oxygen`, etc.).
- Added **`/materials`** slash command to find the nearest Material Trader filtered by category (`Raw`, `Manufactured`, `Encoded`) and matching station economy.
- Added offline Galactic Codex Region lookup (`src/utils/codex-regions.js`) displayed on `/system` responses (16 global slash commands total).

### Added (1.14.0)
- Added all 7 newly supported station services (`Vista Genomics`, `Pioneer Supplies`, `Bartender`, `Engineer`, `Apex Interstellar`, `Frontline Solutions`, `Contacts`) to `/nearest` (17 total choices).
- Enhanced `/system` with live `powerplayUpdatedAt` relative timestamps, contested `powers` array display, and planetary mining ring/hotspot counts from `/v2/system/name/{name}/rings`.
- Enhanced `/sell` & `/buy` to display `powerplayState` alongside `controllingPower` and `/status` to show Node.js runtime version and updated API capabilities.

### Changed (1.13.0) — Node.js 26 Modernization & Cleanup
- Replaced `dotenv` with native Node.js 26 `process.loadEnvFile()` in `src/config.js`.
- Optimized `Dockerfile` to install production dependencies directly (`npm ci --omit=dev`) and run `CMD ["node", "src/index.js"]` for lower RAM usage and direct `SIGTERM` graceful shutdown; bumped `engines.node` to `>=26.0.0`.

### Added (1.12.0)
- Added live Discord autocomplete and human-readable Elite Dangerous display names (`src/ui/shipyard-names.js`) for `/ship` and `/module` commands.

### Added (1.11.0)
- Added `/ship`, `/module`, and `/loop` slash commands powered by `/v2/shipyard/*`, `/v2/outfitting/*`, and `/v2/trade/loops`.
- Added `max_sell_distance` option to `/mining` so Commanders can filter `bestSell` station range independently of ring search radius.

### Added (1.10.0)
- Added `/mining <mineral> [system] [reserve] [ring_type] [min_hotspots] [max_distance]` command querying `/v2/mining/hotspots` with automatic live Frontier CAPI / Profile / Server origin resolution, highlighted `#1` ring section, and live top sell station prices.

### Added (1.9.0)
- Added built-in **Service Status & Uptime Alert Monitor** (`src/tasks/status-monitor.js`) probing **EDData API**, **EDData Web**, **EDData Auth**, and **EDDN Collector** every 60 seconds with anti-flap protection (2 consecutive failures before `DOWN` alert) and automatic `UP` recovery cards showing exact downtime duration and response latency.
- Added `/setup alert-channel [channel]` to configure (or disable) the status alert channel per server, `/setup alert-test` to dispatch a live test card, and `alertChannelId` storage in `bot.db`.
- Added Prometheus metrics `eddata_discord_service_up{service}` and `eddata_discord_alerts_sent_total{service,state}`.

### Added (1.8.0)
- Added Elite Dangerous HUD PNG charts for `/nearest` (`renderNearestChart` distance & supercruise arrival bars) and `/system` (`renderSystemChart` telemetry HUD cards) embedded via Components V2 `MediaGallery`.
- Highlighted the #1 closest station in `/nearest` as its own `Section` (`type: 9`) with a direct `Open System` link button accessory.
- Restored full 68-character Braille Blank inline width padding so every single Discord card (with or without chart) renders at the exact same uniform full width.

### Added (1.7.0)
- Added self-hosted Elite Dangerous HUD PNG chart rendering (`src/ui/charts.js`, `@resvg/resvg-js` + bundled `Jura` HUD font) embedded natively via Discord Components V2 `MediaGallery` (`type: 12`) in `/status`, `/commodity`, `/sell`, and `/buy`.

### Changed (1.6.0)
- Redesigned `/status`, `/system`, and `/carriers` with rich Discord Components V2 `Section` (`type: 9`) blocks paired with right-aligned `LinkButton` accessories (`Uptime Monitor`, `Live Metrics`, `API Docs`, `System Map`), clean per-line stats, and live `metrics.eddata.app` integration.

### Changed (1.5.1)
- Made the current/origin star system prominent at full readable size (`headerInfo`) in `/nearest`, `/sell`, and `/buy` (with live Frontier / Profile / Server source indicator) and added a direct `System` link button in `/nearest`.

### Added (1.5.0)
- Added live **Squadron** section (`name`, `[TAG]`, `rank`, `power`, `members`, `homeSystem`) to `/profile view` via Frontier CAPI.
- Added optional `carrier` callsign setting in `/profile set` (`carrierCallsign` column in `user_profiles`) with automatic EDDN database fallback in `/profile carrier` when Frontier CAPI returns `204 No Content`.

### Added (1.4.0)
- Added Frontier OAuth2 account linking via `eddata-auth`: `/profile link`, `/profile unlink`, `/profile carrier`, and live Frontier CAPI status (CMDR name, live location, docked station, active ship, credits) in `/profile view`.
- Automatically resolved live Frontier CAPI `currentSystem` in `/nearest`, `/sell`, and `/buy` when no explicit `system` parameter is given.

### Added (1.3.0)
- Added per-user Commander profile management (`/profile set`, `/profile view`, `/profile reset`) backed by `user_profiles` in `bot.db` (SQLite WAL).
- Automatically applied personal Commander defaults (`homeSystem`, `defaultPad`, `includeCarriers`) in `/nearest`, `/sell`, and `/buy` (priority: explicit option > personal profile > server default).

### Changed (1.2.2)
- Improved `/galnet` and automated GalNet feed cards to display full uncut articles (up to 3,400 chars), clean spaced paragraphs (`\n\n`), article headline in the card header, and Elite Dangerous lore dates (`17 DEC 3312`) with relative Discord timestamps.

### Fixed (1.2.1)
- Corrected `/commodity` section headings to `(Highest Sell Price)` and `(Lowest Buy Price)` to accurately reflect price-sorted market results.

### Changed (1.2.0)
- Redesigned Discord Components V2 HUD cards (`src/ui/components-v2.js`) with a native `Section` (`type: 9`) + EDData `Thumbnail` (`type: 11`) header, inline Braille width padding (removing the empty gap above buttons), and single-row ActionRow button layout (up to 5 buttons per row).
- Upgraded `/commodity`, `/sell`, and `/buy` layouts with price code pills, pad/carrier badges, relative Discord timestamps (`<t:unix:R>`), and top-3 buy & sell market breakdowns in `/commodity`.

### Fixed (1.2.0)
- Fixed negative profit spreads in `/commodity` rendering as `+-321,186 CR / T`; negative spreads now display a clear mined/rare commodity profile instead.

### Added (1.1.0)
- Added internal Prometheus `/metrics` endpoint (`@prometheus-io/client`, `src/metrics.js`) on port `3004` exposing default Node.js runtime metrics, Discord gateway readiness, WebSocket ping, guild count, and slash command execution counters (`ok`, `error`, `rate_limited`).

### Fixed (1.0.1)
- Added an `uncaughtException` handler in `src/index.js` that logs fatal errors via `pino` and triggers graceful shutdown (`client.destroy()` and SQLite close).

### Added (1.0.0)
- Initial release of `eddata-discord` powered by `discord.js`, `pino`, `better-sqlite3`, `node-cron`, `rate-limiter-flexible`, and `zod` on Node.js 26 / Debian 13 (`node:26-trixie-slim`).
- Added 9 slash commands with live autocomplete and Discord Components V2 HUD cards: `/sell`, `/buy`, `/commodity`, `/system`, `/nearest`, `/carriers`, `/galnet`, `/status`, and `/setup`.
- Added automatic per-guild GalNet News feed (`node-cron`) with deduplication in `bot.db` (SQLite WAL).
- Added internal HTTP `/health` endpoint (port `3004`) for Docker and Uptime Kuma monitoring.

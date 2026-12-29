<div align="center">
  <img src=".github/assets/social-banner.png" alt="EDData Discord Bot Banner" width="100%" />

  # EDData Discord Bot

  **Official Elite Dangerous Discord Bot for [EDData.app](https://eddata.app) — live EDDN trade, systems, stations, Fleet Carriers & GalNet News**

  [![Docker Build](https://github.com/EDDataAPI/eddata-discord/actions/workflows/docker-publish.yml/badge.svg)](https://github.com/EDDataAPI/eddata-discord/actions/workflows/docker-publish.yml)
  [![License](https://img.shields.io/badge/License-AGPLv3-blue.svg)](LICENSE)
  [![Discord](https://img.shields.io/badge/Discord-Join%20Community-5865F2?style=flat-square&logo=discord&logoColor=white)](https://dsc.gg/goover)
  [![Support](https://img.shields.io/badge/Support-donate.goover.dev-ff69b4?logo=ko-fi&logoColor=white)](https://donate.goover.dev)
</div>

---

## Invite the Bot

[**Add EDData Bot to your Discord Server**](https://discord.com/oauth2/authorize?client_id=1587434947831140457&permissions=85056&scope=bot%20applications.commands)

## Slash Commands

| Command | Description |
|---|---|
| `/sell <commodity> [system] [max_distance] [pad] [carriers] [station_type]` | Best nearby or galaxy-wide sell locations (with Powerplay & pad filters) |
| `/buy <commodity> [system] [max_distance] [pad] [carriers] [station_type]` | Best nearby or galaxy-wide buy locations |
| `/commodity <name>` | Live market summary & max profit spread |
| `/system <name>` | Star system coordinates, Powerplay state, stations & Fleet Carriers |
| `/nearest <service> [system] [pad]` | Nearest Material Trader, Tech Broker, Interstellar Factors, Shipyard, Outfitting, etc. |
| `/mining <mineral> [system] [reserve] [ring_type] [min_hotspots]` | Find planetary ring mining hotspots & best live sell stations |
| `/carriers [search] [access]` | Search live Fleet Carriers & docking access |
| `/galnet [count]` | Latest GalNet News articles |
| `/status` | Live EDData platform health & database statistics |
| `/profile` | Manage personal Commander profile, Frontier OAuth2 link & Fleet Carrier |
| `/setup` *(Manage Server)* | Configure server default home system, automatic GalNet News channel & live service UP/DOWN alert channel (`alert-channel`, `alert-test`) |

## Ecosystem

- [EDData Web (`eddata-www`)](https://github.com/EDDataAPI/eddata-www) — <https://eddata.app>
- [EDData API (`eddata-api`)](https://github.com/EDDataAPI/eddata-api) — <https://api.eddata.app/openapi.json>
- [EDData Collector (`eddata-collector`)](https://github.com/EDDataAPI/eddata-collector)
- [EDData Auth (`eddata-auth`)](https://github.com/EDDataAPI/eddata-auth)
- [EDData Docker (`eddata-docker`)](https://github.com/EDDataAPI/eddata-docker)

## Contributors

See [CONTRIBUTORS.md](CONTRIBUTORS.md).

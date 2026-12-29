const { SlashCommandBuilder } = require('discord.js')
const config = require('../config')
const { apiGet } = require('../api/eddata-client')
const { getFrontierProfile } = require('../api/auth-client')
const { getGuildConfig, getUserProfile } = require('../db')
const {
  buildHudCard,
  section,
  linkButton,
  defaultFooterButtons,
  formatNumber,
  formatCredits,
  formatPad,
  ACCENT_ED_ORANGE,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const MINERALS = [
  { name: 'Platinum (Laser / Metallic)', value: 'platinum' },
  { name: 'Monazite (Core / Rocky)', value: 'monazite' },
  { name: 'Musgravite (Core / Rocky)', value: 'musgravite' },
  { name: 'Alexandrite (Core / Rocky & Icy)', value: 'alexandrite' },
  { name: 'Painite (Laser / Metallic)', value: 'painite' },
  { name: 'Low Temperature Diamonds (Icy)', value: 'lowtemperaturediamond' },
  { name: 'Tritium (Carrier Fuel / Icy)', value: 'tritium' },
  { name: 'Void Opals (Core / Icy)', value: 'opal' },
  { name: 'Grandidierite (Core / Icy)', value: 'grandidierite' },
  { name: 'Benitoite (Core / Rocky)', value: 'benitoite' },
  { name: 'Serendibite (Core / Rocky)', value: 'serendibite' },
  { name: 'Rhodplumsite (Core / Metal Rich)', value: 'rhodplumsite' },
  { name: 'Osmium (Laser / Metallic)', value: 'osmium' },
  { name: 'Bromellite (Laser / Icy)', value: 'bromellite' }
]

const MINERAL_LABELS = new Map(MINERALS.map(m => [m.value, m.name.split(' (')[0]]))

const data = new SlashCommandBuilder()
  .setName('mining')
  .setDescription('Find planetary ring mining hotspots & best sell stations')
  .addStringOption(opt =>
    opt.setName('mineral')
      .setDescription('Mineral / hotspot to search for')
      .setRequired(true)
      .addChoices(...MINERALS)
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (defaults to your live Frontier / profile system)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addStringOption(opt =>
    opt.setName('reserve')
      .setDescription('Minimum ring reserve level')
      .addChoices(
        { name: 'Pristine', value: 'Pristine' },
        { name: 'Major', value: 'Major' },
        { name: 'Common', value: 'Common' }
      )
      .setRequired(false)
  )
  .addStringOption(opt =>
    opt.setName('ring_type')
      .setDescription('Filter by planetary ring class')
      .addChoices(
        { name: 'Metallic', value: 'Metallic' },
        { name: 'Metal Rich', value: 'MetalRich' },
        { name: 'Rocky', value: 'Rocky' },
        { name: 'Icy', value: 'Icy' }
      )
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('min_hotspots')
      .setDescription('Minimum hotspots in a single ring (e.g. 2 for doubles, 3 for triples)')
      .setMinValue(1)
      .setMaxValue(10)
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('max_distance')
      .setDescription('Maximum distance in light-years for rings (default: 150 Ly)')
      .setMinValue(10)
      .setMaxValue(2000)
      .setRequired(false)
  )
  .addIntegerOption(opt =>
    opt.setName('max_sell_distance')
      .setDescription('Maximum distance in Ly for top sell stations (0 = galaxy-wide, default = max_distance)')
      .setMinValue(0)
      .setMaxValue(2000)
      .setRequired(false)
  )

async function execute (interaction) {
  const mineral = interaction.options.getString('mineral', true)
  const mineralLabel = MINERAL_LABELS.get(mineral) || mineral.toUpperCase()
  const explicitSystem = interaction.options.getString('system')?.trim()
  const reserve = interaction.options.getString('reserve') || undefined
  const ringType = interaction.options.getString('ring_type') || undefined
  const minHotspots = interaction.options.getInteger('min_hotspots') || 1
  const maxDistance = interaction.options.getInteger('max_distance') || 150
  const maxSellDistance = interaction.options.getInteger('max_sell_distance')

  const userProfile = getUserProfile(interaction.user.id)
  const guildCfg = getGuildConfig(interaction.guildId)
  const frontier = explicitSystem ? null : await getFrontierProfile(interaction.user.id)
  const system = explicitSystem || frontier?.currentSystem || userProfile?.homeSystem || guildCfg?.homeSystem || null

  const originSource = explicitSystem
    ? ''
    : (frontier?.currentSystem ? ' *(Live Frontier)*' : (userProfile?.homeSystem ? ' *(Profile)*' : (guildCfg?.homeSystem ? ' *(Server)*' : '')))

  const params = {
    commodity: mineral,
    minCount: minHotspots,
    limit: 8
  }
  if (system) {
    params.systemName = system
    params.maxDistance = maxDistance
    if (maxSellDistance !== null) params.maxSellDistance = maxSellDistance
  }
  if (reserve) params.reserveLevel = reserve
  if (ringType) params.ringClass = ringType

  const res = await apiGet('/v2/mining/hotspots', params)
  const list = Array.isArray(res?.results) ? res.results : []
  const bestSell = Array.isArray(res?.bestSell) ? res.bestSell.slice(0, 3) : []

  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `⛏️ No ${mineralLabel} Hotspots Found`,
      headerInfo: system ? `📍 **Origin: ${system}**${originSource} • Radius: \`${maxDistance} Ly\`` : '🌌 **Galaxy-Wide Search**',
      sections: [
        'No matching ring hotspots were found for these filters. Try increasing `max_distance`, lowering `min_hotspots`, or clearing `reserve` / `ring_type`.'
      ],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons([
        linkButton('Mining Finder', `${config.EDDATA_WWW_URL}/mining`)
      ])
    }))
  }

  const top = list[0]
  const topDist = Number.isFinite(top.distance) ? `\`${Math.round(top.distance)} Ly\` — ` : ''
  const topArrival = Number.isFinite(top.distanceToArrival) ? ` • ${formatNumber(Math.round(top.distanceToArrival))} Ls` : ''
  const topBadges = [
    `\`×${top.hotspotCount} Hotspots\``,
    top.ringClass ? `\`${top.ringClass}\`` : null,
    top.reserveLevel ? `\`${top.reserveLevel}\`` : null
  ].filter(Boolean).join(' • ')

  const sections = [
    section(
      [
        `**#1 ${topDist}${top.ringName}**`,
        `System: **${top.systemName}**${topArrival}\n${topBadges}`
      ],
      linkButton('Open System', `${config.EDDATA_WWW_URL}/system/${encodeURIComponent(top.systemName)}`)
    )
  ]

  if (list.length > 1) {
    const otherLines = list.slice(1).map((r, i) => {
      const dist = Number.isFinite(r.distance) ? `\`${Math.round(r.distance)} Ly\` — ` : ''
      const arrival = Number.isFinite(r.distanceToArrival) ? ` • ${formatNumber(Math.round(r.distanceToArrival))} Ls` : ''
      const meta = [r.ringClass, r.reserveLevel].filter(Boolean).join(' • ')
      return `**${i + 2}.** ${dist}**${r.ringName}** \`×${r.hotspotCount}\`\n-# ${r.systemName}${meta ? ` • ${meta}` : ''}${arrival}`
    })
    sections.push(otherLines.join('\n'))
  }

  if (bestSell.length > 0) {
    const sellLines = bestSell.map((s, idx) => {
      const dist = Number.isFinite(s.distance) ? ` • \`${Math.round(s.distance)} Ly\`` : ''
      return `**${idx + 1}.** **${formatCredits(s.sellPrice)}** — **${s.stationName}** (${s.systemName}) \`${formatPad(s.maxLandingPadSize)}\`${dist} • Demand \`${formatNumber(s.demand)}\``
    })
    sections.push(`**💰 Best Live Sell Stations (${mineralLabel})**\n${sellLines.join('\n')}`)
  }

  const filterMeta = [
    system ? `Radius: \`${maxDistance} Ly\`` : 'Galaxy-Wide',
    reserve ? `Reserve: \`${reserve}\`` : null,
    ringType ? `Ring: \`${ringType}\`` : null,
    minHotspots > 1 ? `Min: \`×${minHotspots}\`` : null
  ].filter(Boolean).join(' • ')

  return interaction.editReply(buildHudCard({
    title: `⛏️ Mining Hotspots — ${mineralLabel}`,
    headerInfo: system
      ? `📍 **Origin: ${system}**${originSource} • ${filterMeta}`
      : `🌌 **Galaxy-Wide Top Overlaps** • ${filterMeta}`,
    sections,
    accentColor: system ? ACCENT_ED_CYAN : ACCENT_ED_ORANGE,
    buttons: defaultFooterButtons([
      linkButton('Mining Finder', `${config.EDDATA_WWW_URL}/mining?commodity=${encodeURIComponent(mineral)}`)
    ])
  }))
}

module.exports = { data, execute }

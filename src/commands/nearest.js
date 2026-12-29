const { SlashCommandBuilder } = require('discord.js')
const { apiGet } = require('../api/eddata-client')
const { getGuildConfig } = require('../db')
const {
  buildHudCard,
  defaultFooterButtons,
  formatPad,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const SERVICES = [
  { name: 'Material Trader', value: 'material-trader' },
  { name: 'Technology Broker', value: 'technology-broker' },
  { name: 'Interstellar Factors', value: 'interstellar-factors' },
  { name: 'Black Market', value: 'black-market' },
  { name: 'Universal Cartographics', value: 'universal-cartographics' },
  { name: 'Shipyard', value: 'shipyard' },
  { name: 'Outfitting', value: 'outfitting' },
  { name: 'Search & Rescue', value: 'search-and-rescue' },
  { name: 'Refuel', value: 'refuel' },
  { name: 'Repair', value: 'repair' }
]

const data = new SlashCommandBuilder()
  .setName('nearest')
  .setDescription('Find the nearest station offering a specific service')
  .addStringOption(opt =>
    opt.setName('service')
      .setDescription('Station service to search for')
      .setRequired(true)
      .addChoices(...SERVICES)
  )
  .addStringOption(opt =>
    opt.setName('system')
      .setDescription('Reference star system (optional if server home system is set)')
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addIntegerOption(opt =>
    opt.setName('pad')
      .setDescription('Minimum landing pad size')
      .addChoices(
        { name: 'Small (S+)', value: 1 },
        { name: 'Medium (M+)', value: 2 },
        { name: 'Large (L)', value: 3 }
      )
      .setRequired(false)
  )

async function execute (interaction) {
  const service = interaction.options.getString('service', true)
  const guildCfg = getGuildConfig(interaction.guildId)
  const system = interaction.options.getString('system')?.trim() || guildCfg?.homeSystem
  const pad = interaction.options.getInteger('pad') || 1

  if (!system) {
    return interaction.editReply(buildHudCard({
      title: 'Reference System Required',
      sections: ['Please provide a `system` parameter or configure a server default with `/setup home-system`.'],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const results = await apiGet(
    `/v2/system/name/${encodeURIComponent(system)}/nearest/${encodeURIComponent(service)}`,
    { minLandingPadSize: pad }
  )

  const list = Array.isArray(results) ? results.slice(0, 8) : []
  if (list.length === 0) {
    return interaction.editReply(buildHudCard({
      title: `No ${service} Found Near ${system}`,
      sections: [`No stations with **${service}** (Pad \`${formatPad(pad)}+\`) were found near **${system}**.`],
      accentColor: ACCENT_ED_ERROR,
      buttons: defaultFooterButtons()
    }))
  }

  const lines = list.map((s, idx) =>
    `**${idx + 1}. ${s.stationName}** (${s.systemName} • **${s.distance} Ly**)\n` +
    `> ${s.stationType || 'Station'} • Pad \`${formatPad(s.maxLandingPadSize)}\`${s.distanceToArrival ? ` • ${Math.round(s.distanceToArrival).toLocaleString('en-US')} Ls` : ''}`
  )

  const label = SERVICES.find(s => s.value === service)?.name || service
  return interaction.editReply(buildHudCard({
    title: `🧭 Nearest ${label} to ${system}`,
    sections: [lines.join('\n\n')],
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons()
  }))
}

module.exports = { data, execute }

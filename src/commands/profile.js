const { SlashCommandBuilder } = require('discord.js')
const { getUserProfile, upsertUserProfile, resetUserProfile } = require('../db')
const {
  buildHudCard,
  defaultFooterButtons,
  formatPad,
  formatRelativeTime,
  ACCENT_ED_CYAN,
  ACCENT_ED_GREEN,
  ACCENT_ED_ORANGE
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('profile')
  .setDescription('Manage your personal Commander profile (default system, pad size & carrier preference)')
  .addSubcommand(sub =>
    sub.setName('set')
      .setDescription('Save or update your personal EDData defaults')
      .addStringOption(opt =>
        opt.setName('system')
          .setDescription('Your current / home star system (used automatically in /nearest, /sell, /buy)')
          .setRequired(false)
          .setAutocomplete(true)
      )
      .addIntegerOption(opt =>
        opt.setName('pad')
          .setDescription('Your default minimum landing pad size')
          .addChoices(
            { name: 'Small (S+)', value: 1 },
            { name: 'Medium (M+)', value: 2 },
            { name: 'Large (L)', value: 3 }
          )
          .setRequired(false)
      )
      .addBooleanOption(opt =>
        opt.setName('carriers')
          .setDescription('Include Fleet Carriers by default in trade searches?')
          .setRequired(false)
      )
      .addStringOption(opt =>
        opt.setName('cmdr_name')
          .setDescription('Optional Commander display name (e.g. CMDR Jameson)')
          .setMaxLength(48)
          .setRequired(false)
      )
  )
  .addSubcommand(sub =>
    sub.setName('view')
      .setDescription('View your saved Commander profile')
  )
  .addSubcommand(sub =>
    sub.setName('reset')
      .setDescription('Delete your stored Commander profile and preferences')
  )

function renderProfileSummary (profile, fallbackName) {
  if (!profile) {
    return 'No personal profile saved yet.\nUse `/profile set system:<Star System>` to save your current system, pad size, and Fleet Carrier preference.'
  }

  const carrierLabel = profile.includeCarriers === null || profile.includeCarriers === undefined
    ? 'Default (Included)'
    : (profile.includeCarriers ? 'Included' : 'Excluded')

  return [
    `**Commander:** \`${profile.cmdrName || fallbackName}\``,
    `**Home / Current System:** \`${profile.homeSystem || 'Not set'}\``,
    `**Default Landing Pad:** \`${profile.defaultPad ? `${formatPad(profile.defaultPad)}+` : 'Any'}\``,
    `**Fleet Carriers:** \`${carrierLabel}\``,
    profile.updatedAt ? `-# Last updated${formatRelativeTime(profile.updatedAt)}` : null
  ].filter(Boolean).join('\n')
}

async function execute (interaction) {
  const sub = interaction.options.getSubcommand()
  const userId = interaction.user.id
  const fallbackName = interaction.user.globalName || interaction.user.username

  if (sub === 'set') {
    const system = interaction.options.getString('system')?.trim() || null
    const pad = interaction.options.getInteger('pad')
    const carriers = interaction.options.getBoolean('carriers')
    const cmdrName = interaction.options.getString('cmdr_name')?.trim() || null

    if (system === null && pad === null && carriers === null && cmdrName === null) {
      return interaction.editReply(buildHudCard({
        title: '🧑‍🚀 Commander Profile',
        subtitle: 'No changes provided',
        sections: ['Please specify at least one option (`system`, `pad`, `carriers`, or `cmdr_name`).'],
        accentColor: ACCENT_ED_ORANGE,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    upsertUserProfile(userId, {
      cmdrName,
      homeSystem: system,
      defaultPad: pad,
      includeCarriers: carriers
    })

    const updated = getUserProfile(userId)
    return interaction.editReply(buildHudCard({
      title: '🧑‍🚀 Commander Profile Updated',
      subtitle: 'Your personal defaults will now be used in /nearest, /sell & /buy',
      sections: [renderProfileSummary(updated, fallbackName)],
      accentColor: ACCENT_ED_GREEN,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'reset') {
    resetUserProfile(userId)
    return interaction.editReply(buildHudCard({
      title: '🧑‍🚀 Commander Profile Cleared',
      subtitle: 'All stored personal preferences have been deleted',
      sections: ['Your personal profile has been removed from EDData Bot. You can create a new one anytime with `/profile set`.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const profile = getUserProfile(userId)
  return interaction.editReply(buildHudCard({
    title: '🧑‍🚀 Commander Profile',
    subtitle: 'Personal EDData Defaults (only visible to you)',
    sections: [renderProfileSummary(profile, fallbackName)],
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons(),
    ephemeral: true
  }))
}

module.exports = { data, execute }

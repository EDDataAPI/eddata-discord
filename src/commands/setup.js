const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js')
const { getGuildConfig, setGuildConfig, clearGuildField, resetGuildConfig } = require('../db')
const { runImmediateProbe, buildTestAlertCard } = require('../tasks/status-monitor')
const {
  buildHudCard,
  defaultFooterButtons,
  ACCENT_ED_ORANGE,
  ACCENT_ED_CYAN,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('Configure EDData settings for this Discord server (Admin only)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setDMPermission(false)
  .addSubcommand(sub =>
    sub.setName('view')
      .setDescription('Show current EDData configuration for this server')
  )
  .addSubcommand(sub =>
    sub.setName('home-system')
      .setDescription('Set a default reference star system for /sell, /buy & /nearest')
      .addStringOption(opt =>
        opt.setName('system')
          .setDescription('Star system name (leave empty to clear)')
          .setRequired(false)
          .setAutocomplete(true)
      )
  )
  .addSubcommand(sub =>
    sub.setName('galnet-channel')
      .setDescription('Configure automatic GalNet News posts in a text channel')
      .addChannelOption(opt =>
        opt.setName('channel')
          .setDescription('Target text channel (leave empty to disable)')
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
          .setRequired(false)
      )
  )
  .addSubcommand(sub =>
    sub.setName('alert-channel')
      .setDescription('Configure automatic EDData API & service UP/DOWN status alerts')
      .addChannelOption(opt =>
        opt.setName('channel')
          .setDescription('Target status alert channel (leave empty to disable)')
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
          .setRequired(false)
      )
  )
  .addSubcommand(sub =>
    sub.setName('alert-test')
      .setDescription('Send a live test status alert card to the configured alert channel')
  )
  .addSubcommand(sub =>
    sub.setName('reset')
      .setDescription('Reset all EDData settings for this server')
  )

async function execute (interaction) {
  if (!interaction.inGuild() || !interaction.guildId || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return interaction.editReply(buildHudCard({
      title: '🔒 Permission Required',
      sections: ['You need the **Manage Server** permission inside a Discord server to run `/setup`.'],
      accentColor: ACCENT_ED_ERROR,
      ephemeral: true
    }))
  }

  const sub = interaction.options.getSubcommand()
  const guildId = interaction.guildId

  if (sub === 'home-system') {
    const system = interaction.options.getString('system')?.trim()
    if (system) {
      setGuildConfig(guildId, { homeSystem: system })
    } else {
      clearGuildField(guildId, 'homeSystem')
    }
    return interaction.editReply(buildHudCard({
      title: '⚙️ Server Home System Updated',
      sections: [system ? `Default reference system set to **${system}**.` : 'Default reference system cleared.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'galnet-channel') {
    const channel = interaction.options.getChannel('channel')
    if (channel) {
      setGuildConfig(guildId, { galnetChannelId: channel.id })
    } else {
      clearGuildField(guildId, 'galnetChannelId')
    }
    return interaction.editReply(buildHudCard({
      title: '📰 GalNet Auto-Feed Updated',
      sections: [channel ? `New GalNet articles will automatically post in <#${channel.id}>.` : 'Automatic GalNet feed disabled for this server.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'alert-channel') {
    const channel = interaction.options.getChannel('channel')
    if (channel) {
      setGuildConfig(guildId, { alertChannelId: channel.id })
    } else {
      clearGuildField(guildId, 'alertChannelId')
    }
    return interaction.editReply(buildHudCard({
      title: '🚨 Service Alert Channel Updated',
      sections: [
        channel
          ? `Automated **DOWN / UP** status alerts for EDData API, Web, Auth & EDDN Collector will post in <#${channel.id}>.\n\nUse \`/setup alert-test\` to send a live test alert card.`
          : 'Automated service status alerts disabled for this server.'
      ],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'alert-test') {
    const cfg = getGuildConfig(guildId)
    if (!cfg?.alertChannelId) {
      return interaction.editReply(buildHudCard({
        title: '🚨 No Alert Channel Configured',
        sections: ['Please configure an alert channel first using `/setup alert-channel channel:#api-status`.'],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }
    const channel = await interaction.client.channels.fetch(cfg.alertChannelId).catch(() => null)
    if (!channel || !channel.isTextBased()) {
      return interaction.editReply(buildHudCard({
        title: '🚨 Alert Channel Unreachable',
        sections: [`Unable to access <#${cfg.alertChannelId}>. Please verify my channel permissions or re-configure with \`/setup alert-channel\`.`],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }
    const results = await runImmediateProbe()
    await channel.send(buildTestAlertCard(results))
    return interaction.editReply(buildHudCard({
      title: '🚨 Test Alert Dispatched',
      sections: [`Live service status test card sent to <#${cfg.alertChannelId}>.`],
      accentColor: ACCENT_ED_CYAN,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'reset') {
    resetGuildConfig(guildId)
    return interaction.editReply(buildHudCard({
      title: '⚙️ Server Configuration Reset',
      sections: ['All EDData settings for this server have been cleared.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  const cfg = getGuildConfig(guildId)
  return interaction.editReply(buildHudCard({
    title: '⚙️ Current EDData Server Configuration',
    sections: [
      `**Default Home System:** ${cfg?.homeSystem ? `\`${cfg.homeSystem}\`` : '*Not set (galaxy-wide default)*'}\n` +
      `**Auto-GalNet Channel:** ${cfg?.galnetChannelId ? `<#${cfg.galnetChannelId}>` : '*Disabled*'}\n` +
      `**Status Alert Channel:** ${cfg?.alertChannelId ? `<#${cfg.alertChannelId}>` : '*Disabled*'}`
    ],
    accentColor: ACCENT_ED_CYAN,
    buttons: defaultFooterButtons(),
    ephemeral: true
  }))
}

module.exports = { data, execute }

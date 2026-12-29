const { SlashCommandBuilder } = require('discord.js')
const { getUserProfile, upsertUserProfile, resetUserProfile } = require('../db')
const { apiGet } = require('../api/eddata-client')
const {
  isAuthBridgeConfigured,
  createFrontierLink,
  getFrontierProfile,
  getFrontierCarrier,
  unlinkFrontierAccount
} = require('../api/auth-client')
const {
  buildHudCard,
  linkButton,
  defaultFooterButtons,
  formatPad,
  formatCredits,
  formatNumber,
  formatRelativeTime,
  ACCENT_ED_CYAN,
  ACCENT_ED_GREEN,
  ACCENT_ED_ORANGE,
  ACCENT_ED_ERROR
} = require('../ui/components-v2')

const data = new SlashCommandBuilder()
  .setName('profile')
  .setDescription('Link your Frontier account and manage your personal Commander defaults')
  .addSubcommand(sub =>
    sub.setName('link')
      .setDescription('Link your Discord account to Frontier Developments (CAPI) for live location & carrier data')
  )
  .addSubcommand(sub =>
    sub.setName('unlink')
      .setDescription('Unlink your Frontier account from Discord')
  )
  .addSubcommand(sub =>
    sub.setName('view')
      .setDescription('View your live Frontier Commander status and personal preferences')
  )
  .addSubcommand(sub =>
    sub.setName('carrier')
      .setDescription('View live telemetry for your linked Fleet Carrier (Frontier CAPI)')
  )
  .addSubcommand(sub =>
    sub.setName('set')
      .setDescription('Save or update your personal EDData defaults (fallback system, pad size & carriers)')
      .addStringOption(opt =>
        opt.setName('system')
          .setDescription('Fallback star system (used when Frontier CAPI is not linked)')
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
          .setDescription('Optional Commander display name (overridden automatically when Frontier is linked)')
          .setMaxLength(48)
          .setRequired(false)
      )
      .addStringOption(opt =>
        opt.setName('carrier')
          .setDescription('Optional Fleet Carrier callsign (e.g. X1Y-2Z3) for EDDN fallback lookup')
          .setMaxLength(16)
          .setRequired(false)
      )
  )
  .addSubcommand(sub =>
    sub.setName('reset')
      .setDescription('Delete your stored local preferences (and unlink Frontier if connected)')
  )

function renderLocalPrefs (profile) {
  if (!profile) {
    return 'No local preferences saved yet. Use `/profile set` to configure a default pad size, carrier filter, or fallback system.'
  }

  const carrierLabel = profile.includeCarriers === null || profile.includeCarriers === undefined
    ? 'Default (Included)'
    : (profile.includeCarriers ? 'Included' : 'Excluded')

  return [
    `**Fallback System:** \`${profile.homeSystem || 'Not set'}\``,
    `**Default Landing Pad:** \`${profile.defaultPad ? `${formatPad(profile.defaultPad)}+` : 'Any'}\``,
    `**Fleet Carriers:** \`${carrierLabel}\``,
    profile.carrierCallsign ? `**Saved Carrier Callsign:** \`${profile.carrierCallsign}\`` : null,
    profile.updatedAt ? `-# Updated${formatRelativeTime(profile.updatedAt)}` : null
  ].filter(Boolean).join('\n')
}

async function execute (interaction) {
  const sub = interaction.options.getSubcommand()
  const userId = interaction.user.id
  const fallbackName = interaction.user.globalName || interaction.user.username

  if (sub === 'link') {
    if (!isAuthBridgeConfigured()) {
      return interaction.editReply(buildHudCard({
        title: 'Frontier Linking Unavailable',
        subtitle: 'Auth service bridge is not configured',
        sections: ['Frontier account linking is currently disabled on this bot instance.'],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    const linkData = await createFrontierLink(userId)
    if (!linkData?.url) {
      return interaction.editReply(buildHudCard({
        title: 'Failed to Create Link Session',
        subtitle: 'auth.eddata.app did not respond',
        sections: ['Could not generate a Frontier OAuth2 link right now. Please try again in a moment.'],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    return interaction.editReply(buildHudCard({
      title: '🔗 Link Frontier Account',
      subtitle: 'One-time secure OAuth2 link • Valid for 5 minutes • Visible only to you',
      sections: [
        'Click **Link Frontier Account** below to sign in with Frontier Developments (`auth.eddata.app`).',
        'Once linked, `/nearest`, `/sell`, and `/buy` will automatically use your **live Frontier CAPI location**, and `/profile carrier` will display your Fleet Carrier.\n-# Frontier tokens stay securely in `eddata-auth` and are never stored by Discord.'
      ],
      accentColor: ACCENT_ED_CYAN,
      buttons: [
        linkButton('🔗 Link Frontier Account', linkData.url),
        ...defaultFooterButtons()
      ],
      ephemeral: true
    }))
  }

  if (sub === 'unlink') {
    await unlinkFrontierAccount(userId)
    return interaction.editReply(buildHudCard({
      title: '🔓 Frontier Account Unlinked',
      subtitle: 'Discord ↔ Frontier connection removed',
      sections: ['Your Frontier account has been unlinked from Discord. You can reconnect anytime with `/profile link`.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'carrier') {
    const [fcData, localProfile] = await Promise.all([
      getFrontierCarrier(userId),
      Promise.resolve(getUserProfile(userId))
    ])

    if (fcData?.tokenExpired) {
      return interaction.editReply(buildHudCard({
        title: '🚀 Frontier Session Expired',
        subtitle: 'Re-authentication required',
        sections: ['Your Frontier OAuth2 session expired. Run **/profile link** to refresh it.'],
        accentColor: ACCENT_ED_ERROR,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    if (fcData?.hasCarrier && fcData.carrier) {
      const fc = fcData.carrier
      const lines = [
        `**Carrier:** **${fc.name}** (\`${fc.callsign || '?'}\`)`,
        `**Current System:** \`${fc.currentStarSystem || 'Unknown'}\``,
        `**Tritium Fuel:** \`${formatNumber(fc.fuel)} / 1,000 T\` • **Cargo:** \`${formatNumber(fc.cargoCount)} T\``,
        `**Carrier Balance:** \`${formatCredits(fc.balance)}\``,
        `**Docking Access:** \`${fc.dockingAccess || 'Unknown'}\` • **State:** \`${fc.state || 'Normal'}\``
      ].join('\n')

      return interaction.editReply(buildHudCard({
        title: `🚀 ${fc.name} (${fc.callsign || 'FC'})`,
        subtitle: 'Live Fleet Carrier Telemetry • Frontier CAPI',
        sections: [lines],
        accentColor: ACCENT_ED_CYAN,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    // Fallback: look up saved Fleet Carrier callsign in EDData EDDN database
    if (localProfile?.carrierCallsign) {
      const matches = await apiGet(`/v2/search/station/name/${encodeURIComponent(localProfile.carrierCallsign)}`).catch(() => null)
      const eddnFc = Array.isArray(matches)
        ? matches.find(s => s.stationType === 'FleetCarrier' || s.stationName?.toUpperCase() === localProfile.carrierCallsign.toUpperCase())
        : null
      if (eddnFc) {
        const lines = [
          `**Callsign:** \`${eddnFc.stationName}\``,
          `**Current System:** \`${eddnFc.systemName || 'Unknown'}\``,
          `**Docking Access:** \`${eddnFc.carrierDockingAccess || 'Unknown'}\``,
          eddnFc.updatedAt ? `-# Last seen on EDDN${formatRelativeTime(eddnFc.updatedAt)}` : null
        ].filter(Boolean).join('\n')

        return interaction.editReply(buildHudCard({
          title: `🚀 ${eddnFc.stationName}`,
          subtitle: 'Live Fleet Carrier Telemetry • EDDN Database Fallback',
          sections: [lines],
          accentColor: ACCENT_ED_CYAN,
          buttons: defaultFooterButtons(),
          ephemeral: true
        }))
      }
    }

    return interaction.editReply(buildHudCard({
      title: '🚀 No Fleet Carrier Returned by Frontier CAPI',
      subtitle: 'Frontier CAPI returned HTTP 204 No Content',
      sections: [
        'Frontier CAPI did not return a personal Fleet Carrier for your account (this can happen until you open Carrier Management in-game, or for Squadron Carriers).',
        'Tip: Save your carrier callsign with **`/profile set carrier:XXX-YYY`** to look it up automatically from EDData\'s live EDDN database.'
      ],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'set') {
    const system = interaction.options.getString('system')?.trim() || null
    const pad = interaction.options.getInteger('pad')
    const carriers = interaction.options.getBoolean('carriers')
    const cmdrName = interaction.options.getString('cmdr_name')?.trim() || null
    const carrierCallsign = interaction.options.getString('carrier')?.trim().toUpperCase() || null

    if (system === null && pad === null && carriers === null && cmdrName === null && carrierCallsign === null) {
      return interaction.editReply(buildHudCard({
        title: '🧑‍🚀 Commander Profile',
        subtitle: 'No changes provided',
        sections: ['Please specify at least one option (`system`, `pad`, `carriers`, `carrier`, or `cmdr_name`).'],
        accentColor: ACCENT_ED_ORANGE,
        buttons: defaultFooterButtons(),
        ephemeral: true
      }))
    }

    upsertUserProfile(userId, {
      cmdrName,
      homeSystem: system,
      defaultPad: pad,
      includeCarriers: carriers,
      carrierCallsign
    })

    const updated = getUserProfile(userId)
    return interaction.editReply(buildHudCard({
      title: '🧑‍🚀 Commander Preferences Saved',
      subtitle: 'Your defaults will be applied automatically in /nearest, /sell & /buy',
      sections: [renderLocalPrefs(updated)],
      accentColor: ACCENT_ED_GREEN,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  if (sub === 'reset') {
    resetUserProfile(userId)
    await unlinkFrontierAccount(userId).catch(() => {})
    return interaction.editReply(buildHudCard({
      title: '🧑‍🚀 Commander Profile Cleared',
      subtitle: 'All stored preferences & Frontier link removed',
      sections: ['Your personal preferences and any Frontier link have been deleted. You can set them up again anytime with `/profile link` or `/profile set`.'],
      accentColor: ACCENT_ED_ORANGE,
      buttons: defaultFooterButtons(),
      ephemeral: true
    }))
  }

  // Default: /profile view
  const [localProfile, frontier] = await Promise.all([
    Promise.resolve(getUserProfile(userId)),
    getFrontierProfile(userId)
  ])

  const sections = []
  if (frontier?.linked) {
    if (frontier.tokenExpired) {
      sections.push(`### 🔗 Frontier Account (Expired)\n**Commander:** \`${frontier.cmdrName || fallbackName}\`\n⚠️ Session expired — run **/profile link** to reconnect.`)
    } else if (frontier.capiUnavailable) {
      sections.push(`### 🔗 Frontier Account (Connected)\n**Commander:** \`${frontier.cmdrName || fallbackName}\`\nℹ️ Frontier CAPI temporarily unavailable.`)
    } else {
      const shipLabel = frontier.shipName
        ? `${frontier.ship} (*${frontier.shipName}*${frontier.shipIdent ? ` • \`${frontier.shipIdent}\`` : ''})`
        : (frontier.ship || 'Unknown')
      const locLine = frontier.docked && frontier.currentStation
        ? `\`${frontier.currentSystem || 'Unknown'}\` — Docked at **${frontier.currentStation}**`
        : `\`${frontier.currentSystem || 'Unknown'}\` (In Space)`
      sections.push([
        '### 🔗 Frontier Account (Live CAPI)',
        `**Commander:** **CMDR ${frontier.cmdrName}**`,
        `**Live Location:** ${locLine}`,
        `**Active Ship:** ${shipLabel}`,
        frontier.credits !== null ? `**Credits:** \`${formatCredits(frontier.credits)}\`` : null
      ].filter(Boolean).join('\n'))

      if (frontier.squadron?.name) {
        const sq = frontier.squadron
        const sqTitle = sq.tag ? `**${sq.name}** \`[${sq.tag}]\`` : `**${sq.name}**`
        sections.push([
          '### 🛡️ Squadron',
          `${sqTitle}${sq.rank ? ` • Rank: \`${sq.rank}\`` : ''}`,
          sq.powerName ? `**Power:** ${sq.powerName}${sq.memberCount ? ` • **Members:** \`${formatNumber(sq.memberCount)}\`` : ''}` : (sq.memberCount ? `**Members:** \`${formatNumber(sq.memberCount)}\`` : null),
          sq.homeSystem ? `**Home System:** \`${sq.homeSystem}\`` : null
        ].filter(Boolean).join('\n'))
      }
    }
  } else {
    sections.push('### 🔗 Frontier Account (Not Linked)\nRun **`/profile link`** to connect your Frontier account for automatic live location & Fleet Carrier telemetry.')
  }

  sections.push(`### ⚙️ Personal Defaults\n${renderLocalPrefs(localProfile)}`)

  return interaction.editReply(buildHudCard({
    title: `🧑‍🚀 CMDR ${frontier?.cmdrName || localProfile?.cmdrName || fallbackName}`,
    subtitle: 'Commander Profile & Live Frontier Telemetry (only visible to you)',
    sections,
    accentColor: frontier?.linked && !frontier.tokenExpired ? ACCENT_ED_GREEN : ACCENT_ED_CYAN,
    buttons: defaultFooterButtons(),
    ephemeral: true
  }))
}

module.exports = { data, execute }

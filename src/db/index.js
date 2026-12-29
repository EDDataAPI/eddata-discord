const fs = require('fs')
const path = require('path')
const SqliteDatabase = require('better-sqlite3')
const config = require('../config')
const logger = require('../logger')

if (!fs.existsSync(config.EDDATA_DISCORD_DATA_DIR)) {
  fs.mkdirSync(config.EDDATA_DISCORD_DATA_DIR, { recursive: true })
}

const dbPath = path.join(config.EDDATA_DISCORD_DATA_DIR, 'bot.db')
const db = new SqliteDatabase(dbPath)
db.pragma('journal_mode = WAL')
db.pragma('synchronous = NORMAL')
db.pragma('busy_timeout = 5000')
db.pragma('cache_size = -8192')
db.pragma('temp_store = FILE')

db.exec(`
  CREATE TABLE IF NOT EXISTS guilds (
    guildId TEXT PRIMARY KEY,
    homeSystem TEXT,
    galnetChannelId TEXT,
    alertChannelId TEXT,
    updatedAt TEXT
  );
  CREATE TABLE IF NOT EXISTS published_galnet (
    articleId TEXT PRIMARY KEY,
    publishedAt TEXT
  );
  CREATE TABLE IF NOT EXISTS user_profiles (
    userId TEXT PRIMARY KEY,
    cmdrName TEXT,
    homeSystem TEXT,
    defaultPad INTEGER,
    includeCarriers INTEGER,
    carrierCallsign TEXT,
    updatedAt TEXT
  );
`)

// Non-destructive migrations for existing bot.db instances
try {
  db.exec('ALTER TABLE user_profiles ADD COLUMN carrierCallsign TEXT')
} catch {
  // Column already exists
}
try {
  db.exec('ALTER TABLE guilds ADD COLUMN alertChannelId TEXT')
} catch {
  // Column already exists
}

logger.info({ dbPath }, 'Initialized bot SQLite database')

const selectGuildStmt = db.prepare('SELECT * FROM guilds WHERE guildId = ?')
const selectGalnetGuildsStmt = db.prepare('SELECT guildId, galnetChannelId FROM guilds WHERE galnetChannelId IS NOT NULL')
const selectAlertGuildsStmt = db.prepare('SELECT guildId, alertChannelId FROM guilds WHERE alertChannelId IS NOT NULL')
const upsertGuildStmt = db.prepare(`
  INSERT INTO guilds (guildId, homeSystem, galnetChannelId, alertChannelId, updatedAt)
  VALUES (@guildId, @homeSystem, @galnetChannelId, @alertChannelId, @updatedAt)
  ON CONFLICT(guildId) DO UPDATE SET
    homeSystem = COALESCE(@homeSystem, guilds.homeSystem),
    galnetChannelId = COALESCE(@galnetChannelId, guilds.galnetChannelId),
    alertChannelId = COALESCE(@alertChannelId, guilds.alertChannelId),
    updatedAt = @updatedAt
`)
const clearGuildFieldStmts = {
  homeSystem: db.prepare('UPDATE guilds SET homeSystem = NULL, updatedAt = ? WHERE guildId = ?'),
  galnetChannelId: db.prepare('UPDATE guilds SET galnetChannelId = NULL, updatedAt = ? WHERE guildId = ?'),
  alertChannelId: db.prepare('UPDATE guilds SET alertChannelId = NULL, updatedAt = ? WHERE guildId = ?')
}
const deleteGuildStmt = db.prepare('DELETE FROM guilds WHERE guildId = ?')
const isGalnetPublishedStmt = db.prepare('SELECT 1 FROM published_galnet WHERE articleId = ?')
const markGalnetPublishedStmt = db.prepare('INSERT OR IGNORE INTO published_galnet (articleId, publishedAt) VALUES (?, ?)')

const selectUserProfileStmt = db.prepare('SELECT * FROM user_profiles WHERE userId = ?')
const upsertUserProfileStmt = db.prepare(`
  INSERT INTO user_profiles (userId, cmdrName, homeSystem, defaultPad, includeCarriers, carrierCallsign, updatedAt)
  VALUES (@userId, @cmdrName, @homeSystem, @defaultPad, @includeCarriers, @carrierCallsign, @updatedAt)
  ON CONFLICT(userId) DO UPDATE SET
    cmdrName = COALESCE(@cmdrName, user_profiles.cmdrName),
    homeSystem = COALESCE(@homeSystem, user_profiles.homeSystem),
    defaultPad = COALESCE(@defaultPad, user_profiles.defaultPad),
    includeCarriers = COALESCE(@includeCarriers, user_profiles.includeCarriers),
    carrierCallsign = COALESCE(@carrierCallsign, user_profiles.carrierCallsign),
    updatedAt = @updatedAt
`)
const deleteUserProfileStmt = db.prepare('DELETE FROM user_profiles WHERE userId = ?')

function getGuildConfig (guildId) {
  if (!guildId) return null
  return selectGuildStmt.get(guildId) || null
}

function setGuildConfig (guildId, { homeSystem = null, galnetChannelId = null, alertChannelId = null }) {
  upsertGuildStmt.run({
    guildId,
    homeSystem,
    galnetChannelId,
    alertChannelId,
    updatedAt: new Date().toISOString()
  })
}

function clearGuildField (guildId, field) {
  if (clearGuildFieldStmts[field]) {
    clearGuildFieldStmts[field].run(new Date().toISOString(), guildId)
  }
}

function resetGuildConfig (guildId) {
  deleteGuildStmt.run(guildId)
}

function getGalnetSubscribedGuilds () {
  return selectGalnetGuildsStmt.all()
}

function getAlertSubscribedGuilds () {
  return selectAlertGuildsStmt.all()
}

function isGalnetPublished (articleId) {
  return Boolean(isGalnetPublishedStmt.get(articleId))
}

function markGalnetPublished (articleId) {
  markGalnetPublishedStmt.run(articleId, new Date().toISOString())
}

function getUserProfile (userId) {
  if (!userId) return null
  return selectUserProfileStmt.get(userId) || null
}

function upsertUserProfile (userId, {
  cmdrName = null,
  homeSystem = null,
  defaultPad = null,
  includeCarriers = null,
  carrierCallsign = null
}) {
  upsertUserProfileStmt.run({
    userId,
    cmdrName,
    homeSystem,
    defaultPad,
    includeCarriers: includeCarriers === null ? null : (includeCarriers ? 1 : 0),
    carrierCallsign,
    updatedAt: new Date().toISOString()
  })
}

function resetUserProfile (userId) {
  if (!userId) return
  deleteUserProfileStmt.run(userId)
}

function closeDb () {
  try {
    if (db.open) db.close()
  } catch {}
}

module.exports = {
  getGuildConfig,
  setGuildConfig,
  clearGuildField,
  resetGuildConfig,
  getGalnetSubscribedGuilds,
  getAlertSubscribedGuilds,
  isGalnetPublished,
  markGalnetPublished,
  getUserProfile,
  upsertUserProfile,
  resetUserProfile,
  closeDb
}

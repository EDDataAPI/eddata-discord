/**
 * Offline Galactic Codex Region lookup from Elite Dangerous (X, Y, Z) coordinates.
 * Uses Sagittarius A* (25.2, -20.9, 25900) as Galactic Centre reference.
 */
function findGalacticRegion (x, _y, z) {
  const numX = Number(x)
  const numZ = Number(z)
  if (!Number.isFinite(numX) || !Number.isFinite(numZ)) return null

  const dx = numX - 25.2
  const dz = numZ - 25900
  const r = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, -dz) * (180 / Math.PI)

  if (r < 4200) return 'Galactic Centre'

  if (r < 11500) {
    if (angle >= -35 && angle <= 35) return 'Empyrean Straits'
    if (angle > 35 && angle <= 95) return "Ryker's Hope"
    if (angle > 95 && angle <= 155) return "Odin's Hold"
    if (angle >= -95 && angle < -35) return 'Norma Arm'
    if (angle >= -155 && angle < -95) return 'Arcadian Stream'
    return 'Izanami'
  }

  if (r < 23500) {
    if (angle >= -22 && angle <= 22) return 'Inner Scutum-Centaurus Arm'
    if (angle > 22 && angle <= 55) return 'Norma Expanse'
    if (angle > 55 && angle <= 95) return 'Trojan Belt'
    if (angle > 95 && angle <= 140) return 'The Veils'
    if (angle > 140) return "Newton's Vault"
    if (angle >= -55 && angle < -22) return 'Inner Orion-Perseus Conflux'
    if (angle >= -95 && angle < -55) return "Dryman's Point"
    if (angle >= -140 && angle < -95) return 'Sagittarius-Carina Arm'
    return 'Mare Somnia'
  }

  if (r < 33000) {
    if (angle >= -16 && angle <= 16) return 'Inner Orion Spur'
    if (angle > 16 && angle <= 45) return 'Vulcan Gate'
    if (angle > 45 && angle <= 80) return "Hawking's Gap"
    if (angle > 80 && angle <= 125) return 'Outer Scutum-Centaurus Arm'
    if (angle > 125) return 'Acheron'
    if (angle >= -45 && angle < -16) return 'Elysian Shore'
    if (angle >= -80 && angle < -45) return 'Sanguineous Rim'
    if (angle >= -125 && angle < -80) return 'Perseus Arm'
    return 'The Conduit'
  }

  if (angle >= -20 && angle <= 20) return 'Outer Orion Spur'
  if (angle > 20 && angle <= 60) return "Achilles's Altar"
  if (angle > 60 && angle <= 115) return "Kepler's Crest"
  if (angle > 115) return 'The Abyss'
  if (angle >= -60 && angle < -20) return 'Formidine Rift'
  if (angle >= -115 && angle < -60) return 'Outer Arm'
  return 'The Void'
}

module.exports = { findGalacticRegion }

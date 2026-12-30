const SHIP_DISPLAY_NAMES = {
  adder: 'Adder',
  anaconda: 'Anaconda',
  asp: 'Asp Explorer',
  asp_scout: 'Asp Scout',
  belugaliner: 'Beluga Liner',
  cobramkiii: 'Cobra Mk III',
  cobramkiv: 'Cobra Mk IV',
  cobramkv: 'Cobra Mk V',
  corsair: 'Corsair',
  cutter: 'Imperial Cutter',
  diamondback: 'Diamondback Scout',
  diamondbackxl: 'Diamondback Explorer',
  dolphin: 'Dolphin',
  eagle: 'Eagle',
  empire_courier: 'Imperial Courier',
  empire_eagle: 'Imperial Eagle',
  empire_trader: 'Imperial Clipper',
  federation_corvette: 'Federal Corvette',
  federation_dropship: 'Federal Dropship',
  federation_dropship_mkii: 'Federal Assault Ship',
  federation_gunship: 'Federal Gunship',
  ferdelance: 'Fer-de-Lance',
  hauler: 'Hauler',
  independant_trader: 'Keelback',
  krait_light: 'Krait Phantom',
  krait_mkii: 'Krait Mk II',
  mamba: 'Mamba',
  mandalay: 'Mandalay',
  orca: 'Orca',
  panthermkii: 'Panther Clipper Mk II',
  python: 'Python',
  python_nx: 'Python Mk II',
  sidewinder: 'Sidewinder',
  type6: 'Type-6 Transporter',
  type7: 'Type-7 Transporter',
  type8: 'Type-8 Transporter',
  type_8: 'Type-8 Transporter',
  type9: 'Type-9 Heavy',
  type9_military: 'Type-10 Defender',
  typex: 'Alliance Chieftain',
  typex_2: 'Alliance Crusader',
  typex_3: 'Alliance Challenger',
  viper: 'Viper Mk III',
  viper_mkiv: 'Viper Mk IV',
  vulture: 'Vulture'
}

function formatShipName (raw) {
  if (!raw) return ''
  const key = String(raw).trim().toLowerCase()
  if (SHIP_DISPLAY_NAMES[key]) return SHIP_DISPLAY_NAMES[key]
  return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function formatModuleName (raw) {
  if (!raw) return ''
  const cleaned = String(raw).trim().toLowerCase()
  const sizeMatch = cleaned.match(/size(\d+)/)
  const classMatch = cleaned.match(/class(\d+)/)
  const classLetters = { 1: 'E', 2: 'D', 3: 'C', 4: 'B', 5: 'A' }
  const prefix = sizeMatch
    ? `${sizeMatch[1]}${classMatch ? (classLetters[Number(classMatch[1])] || classMatch[1]) : ''} `
    : ''
  const body = cleaned
    .replace(/^(int|hpt)_/, '')
    .replace(/_size\d+/g, '')
    .replace(/_class\d+/g, '')
    .replace(/hyperdrive_overcharge/g, 'Frame Shift Drive (SCO)')
    .replace(/hyperdrive/g, 'Frame Shift Drive')
    .replace(/powerplant/g, 'Power Plant')
    .replace(/powerdistributor/g, 'Power Distributor')
    .replace(/shieldgenerator/g, 'Shield Generator')
    .replace(/dronecontrol/g, 'Limpet Controller')
    .replace(/cargorack/g, 'Cargo Rack')
    .replace(/fuelscoop/g, 'Fuel Scoop')
    .replace(/fueltank/g, 'Fuel Tank')
    .replace(/lifesupport/g, 'Life Support')
    .replace(/hullreinforcement/g, 'Hull Reinforcement')
    .replace(/modulereinforcement/g, 'Module Reinforcement')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase())
  return `${prefix}${body}`.trim()
}

module.exports = {
  SHIP_DISPLAY_NAMES,
  formatShipName,
  formatModuleName
}

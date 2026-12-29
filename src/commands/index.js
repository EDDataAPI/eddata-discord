const sell = require('./sell')
const buy = require('./buy')
const commodity = require('./commodity')
const system = require('./system')
const nearest = require('./nearest')
const carriers = require('./carriers')
const galnet = require('./galnet')
const status = require('./status')
const setup = require('./setup')
const profile = require('./profile')
const mining = require('./mining')
const ship = require('./ship')
const mod = require('./module')
const loop = require('./loop')

const allCommands = [
  sell,
  buy,
  commodity,
  system,
  nearest,
  carriers,
  galnet,
  status,
  setup,
  profile,
  mining,
  ship,
  mod,
  loop
]

const commandMap = new Map(allCommands.map(cmd => [cmd.data.name, cmd]))

module.exports = {
  allCommands,
  commandMap
}

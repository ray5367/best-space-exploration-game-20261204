// KESTREL DEEP — tuning and the Vela Reach system definition.
// All numbers here are the game's own balance: thrust, fuel burn, scan
// times, prices and rewards. Nothing in this file is copied from the kit.

export const CONFIG = {
  worldRadius: 3400, // playable radius around the star, in world units
  shipRadius: 14,
  thrustAccel: 260, // world units / s^2
  turnRate: 3.4, // radians / s
  maxSpeed: 420,
  brakeRate: 320,
  drag: 0.12, // passive velocity damping / s
  fuelCapacity: 100,
  fuelBurnThrust: 2.6, // fuel / s while thrusting
  fuelBurnIdle: 0.12, // fuel / s always (life support)
  hullMax: 100,
  scanRange: 190, // distance from a body's edge to start a survey
  scanTime: 2.0, // seconds of holding E to finish a survey
  relicRange: 150,
  dockRange: 170,
  asteroidDamage: 14,
  asteroidDamageCooldown: 0.9,
  autopilotTurn: 2.6,
  autopilotThrust: 0.8,
  startCredits: 120,
  refuelCostPerUnit: 0.9,
  repairCostPerUnit: 1.4,
  upgradeTankCost: 260,
  upgradeTankBonus: 50,
  upgradeShieldCost: 320,
  upgradeShieldFactor: 0.5, // damage multiplier with shield
  upgradeScannerCost: 240,
  upgradeScannerBonus: 90,
  surveyReward: 90,
  relicReward: 220,
  winScience: 6, // planets to survey
  winRelics: 3, // relics to recover
};

// The six worlds of Vela Reach. Each has its own colour, size, orbit and a
// small pool of survey findings; the world generator picks one finding per
// planet from its pool, seeded, so every run reads a little differently.
export const PLANETS = [
  {
    key: 'cinder', name: 'CINDER', kind: 'Scorched rock',
    color: '#e07840', dark: '#7a3416', radius: 46, orbit: 520, speed: 0.055,
    angle: 0.6, reward: 90,
    findings: [
      'Glass deserts: the whole day side fused to obsidian by solar flares.',
      'A dead volcano field. Basalt columns stand like a ruined colonnade.',
      'Magnetite sands. Compass needles spin here; the survey drone loved it.',
    ],
  },
  {
    key: 'tethys', name: 'TETHYS', kind: 'Ocean world',
    color: '#3fa7e0', dark: '#14507e', radius: 62, orbit: 900, speed: 0.038,
    angle: 2.4, reward: 90,
    findings: [
      'One ocean, no land. Something vast moves under the storm bands.',
      'Plankton blooms glow at night in perfect hexagonal reefs.',
      'The tide never stops: three moons pull the sea in a standing wave.',
    ],
  },
  {
    key: 'verdant', name: 'VERDANT', kind: 'Garden world',
    color: '#58c96b', dark: '#1e6b2e', radius: 70, orbit: 1300, speed: 0.028,
    angle: 4.2, reward: 100,
    findings: [
      'Forests of glass-leaf trees that chime in the wind. Breathable air.',
      'River deltas braid into a perfect spiral. No animal life — yet.',
      'Pollen clouds drift for kilometres. The crew sneezes; the botanist weeps.',
    ],
  },
  {
    key: 'rust', name: 'RUST', kind: 'Desert world',
    color: '#d8a04a', dark: '#7c4d12', radius: 56, orbit: 1720, speed: 0.021,
    angle: 1.1, reward: 100,
    findings: [
      'Dune seas bury a dead riverbed a kilometre wide. Water, once.',
      'A crashed freighter, picked clean, its manifest still in the hold.',
      'Iron-rich dust storms that paint the sky copper at dusk.',
    ],
  },
  {
    key: 'glacies', name: 'GLACIES', kind: 'Ice world',
    color: '#bfe6f2', dark: '#4d7d92', radius: 64, orbit: 2180, speed: 0.016,
    angle: 5.3, reward: 110,
    findings: [
      'Pressure ridges of blue ice, a frozen ocean groaning under its skin.',
      'Cryo-geysers vent on a strict 11-minute clock. Set your watch by them.',
      'A warm vent under the ice. Microbial mats — the first life on the chart.',
    ],
  },
  {
    key: 'umbra', name: 'UMBRA', kind: 'Dark world',
    color: '#8d7fd4', dark: '#3c2f6e', radius: 52, orbit: 2660, speed: 0.012,
    angle: 3.0, reward: 120,
    findings: [
      'Twilight world: one face locked to the star, the other in endless night.',
      'Auroras crawl across the dark side like slow green fire.',
      'A black monolith on the terminator line. It hums at 7 hertz.',
    ],
  },
];

// The three lost relics of the First Survey, adrift in the belt.
export const RELICS = [
  { key: 'beacon', name: 'Survey Beacon 7', blurb: 'Still pinging after 40 years. Its log names a seventh planet that is not on any chart.' },
  { key: 'capsule', name: 'Escape Capsule K-2', blurb: 'Empty, scorched, and locked from the inside. The manifest lists one passenger more than the crew.' },
  { key: 'vault', name: 'The Cartographer Vault', blurb: 'A seed-bank of star charts, sealed in iridium. The First Survey died protecting it.' },
];

export const STATION = {
  name: 'WAYFARER ANCHORAGE', orbit: 900, angle: 2.4 + Math.PI, radius: 34,
};

export const BELT = { inner: 1900, outer: 2050, count: 90 };

/**
 * FFVII-style RPG — deterministic engine (single source of truth).
 *
 * This module is plain ES JavaScript with no dependencies. It is imported
 * directly by the Host half (`index.js`) and inlined verbatim into the
 * browser half (`client.js`) by `build.mjs`, so panel play and Host tools
 * always run identical rules.
 *
 * Determinism contract:
 *  - All randomness flows through a seeded mulberry32 PRNG stored in
 *    `state.rngSeed`. Given the same seed and the same call sequence the
 *    engine produces identical results.
 *  - No wall-clock reads, no I/O, no Math.random.
 *
 * NOTE ON CONTENT: story dialogue here is original prose written in the
 * spirit of the 1997 classic's beats; it is not a reproduction of the
 * original script. Character names, places, and game systems are used as
 * references for a fan-style recreation.
 */

// ---------------------------------------------------------------------------
// Deterministic PRNG
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The engine keeps one live generator per state object. On load the seed is
// restored and the stream restarts from the beginning, so a save file fully
// determines future rolls.
function rng(state) {
  if (!state.__rng || state.__rngSeed !== state.rngSeed) {
    state.__rng = mulberry32(state.rngSeed);
    state.__rngSeed = state.rngSeed;
  }
  return state.__rng;
}

function rf(state, lo, hi) {
  return lo + rng(state)() * (hi - lo);
}

function ri(state, lo, hi) {
  return Math.floor(rf(state, lo, hi + 1));
}

function chance(state, percent) {
  return rng(state)() * 100 < percent;
}

function pick(state, arr) {
  return arr[ri(state, 0, arr.length - 1)];
}

// ---------------------------------------------------------------------------
// Status definitions
// ---------------------------------------------------------------------------

const STATUSES = {
  poison: { label: 'Poison', tickPercent: 0.03, icon: 'PSN' },
  silence: { label: 'Silence', blocks: 'magic', icon: 'SIL' },
  confuse: { label: 'Confuse', icon: 'CNF' },
  blind: { label: 'Blind', accMod: -30, icon: 'BLN' },
  darkness: { label: 'Darkness', icon: 'DRK' },
  dead: { label: 'KO', blocks: 'all', icon: 'KO' },
  stop: { label: 'Stop', blocks: 'atb', icon: 'STP' },
  slow: { label: 'Slow', speedMod: 0.5, icon: 'SLW' },
  haste: { label: 'Haste', speedMod: 1.5, icon: 'HST' },
  regen: { label: 'Regen', tickPercent: 0.03, icon: 'RGN' },
  defendo: { label: 'Defend', icon: 'DEF' },
  cover: { label: 'Covering', icon: 'CVR' },
  basic: { label: 'Basic', icon: 'BSC' },
  mini: { label: 'Mini', icon: 'MIN' },
};

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

const ELEMENTS = ['none', 'fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'poison', 'holy'];

// ---------------------------------------------------------------------------
// Character roster (9 playable characters, FFVII-recreation stats)
// ---------------------------------------------------------------------------

const CHARACTERS = {
  cloud: {
    id: 'cloud', name: 'Cloud Strife', title: '1st Class SOLDIER',
    color: '#6a7fd2', hair: '#e8c860',
    weaponType: 'sword',
    base: { hp: 280, mp: 32, str: 12, def: 6, mag: 8, mdef: 5, dex: 10, lck: 8 },
    growth: { hp: 24, mp: 4, str: 1.4, def: 0.9, mag: 0.7, mdef: 0.6, dex: 1.0, lck: 0.7 },
    limits: [
      { id: 'braver', name: 'Braver', level: 1, kind: 'attack', power: 1.6, hits: 1 },
      { id: 'crossslash', name: 'Cross-Slash', level: 1, kind: 'attack', power: 1.3, hits: 2 },
      { id: 'bladebeam', name: 'Blade Beam', level: 2, kind: 'magic', power: 2.2, element: 'none' },
      { id: 'climbhazzard', name: 'Climhazzard', level: 2, kind: 'attack', power: 2.4, hits: 1 },
      { id: 'meteorain', name: 'Meteorain', level: 3, kind: 'magic', power: 1.4, hits: 6, element: 'none' },
      { id: 'finishingtouch', name: 'Finishing Touch', level: 3, kind: 'attack', power: 3.2, hits: 1 },
      { id: 'omnislash', name: 'Omnislash', level: 4, kind: 'attack', power: 1.1, hits: 15 },
    ],
    bio: 'Former SOLDIER 1st Class turned mercenary, carrying a blade nearly as tall as himself.',
  },
  barret: {
    id: 'barret', name: 'Barret Wallace', title: 'AVALANCHE Leader',
    color: '#7a4a3a', hair: '#2a2a2a',
    weaponType: 'gunarm',
    base: { hp: 320, mp: 24, str: 13, def: 7, mag: 6, mdef: 4, dex: 7, lck: 6 },
    growth: { hp: 30, mp: 3, str: 1.5, def: 1.0, mag: 0.5, mdef: 0.5, dex: 0.7, lck: 0.5 },
    limits: [
      { id: 'bigshot', name: 'Big Shot', level: 1, kind: 'attack', power: 1.7, hits: 1 },
      { id: 'mindblow', name: 'Mindblow', level: 1, kind: 'attack', power: 1.4, hits: 2 },
      { id: 'grenadebomb', name: 'Grenade Bomb', level: 2, kind: 'attack', power: 1.2, hits: 3 },
      { id: 'hammerblow', name: 'Hammerblow', level: 2, kind: 'attack', power: 2.5, hits: 1 },
      { id: 'satellitebeam', name: 'Satellite Beam', level: 3, kind: 'magic', power: 2.4, element: 'none' },
      { id: 'ungarmax', name: 'Ungarmax', level: 3, kind: 'attack', power: 3.0, hits: 1 },
      { id: 'catastrophe', name: 'Catastrophe', level: 4, kind: 'attack', power: 1.0, hits: 8 },
    ],
    bio: 'Leader of the eco-terrorist cell AVALANCHE, fighting Shinra with a gun-arm where his hand used to be.',
  },
  tifa: {
    id: 'tifa', name: 'Tifa Lockhart', title: '7th Heaven Bartender',
    color: '#b04a5a', hair: '#4a2a2a',
    weaponType: 'glove',
    base: { hp: 250, mp: 28, str: 10, def: 5, mag: 9, mdef: 6, dex: 12, lck: 10 },
    growth: { hp: 21, mp: 4, str: 1.2, def: 0.8, mag: 0.8, mdef: 0.7, dex: 1.2, lck: 0.9 },
    // Tifa's limits resolve on a slot reel: each hit rolls a tier multiplier.
    limits: [
      { id: 'beatrush', name: 'Beat Rush', level: 1, kind: 'reel', hits: 5, tiers: [0.6, 0.9, 1.2] },
      { id: 'somersault', name: 'Somersault', level: 1, kind: 'reel', hits: 3, tiers: [0.8, 1.2, 1.6] },
      { id: 'waterkick', name: 'Waterkick', level: 2, kind: 'reel', hits: 4, tiers: [0.9, 1.3, 1.8] },
      { id: 'meteodrive', name: 'Meteodrive', level: 2, kind: 'reel', hits: 6, tiers: [0.7, 1.1, 1.5] },
      { id: 'dolphinblow', name: 'Dolphin Blow', level: 3, kind: 'reel', hits: 5, tiers: [1.0, 1.5, 2.0] },
      { id: 'meteorstrike', name: 'Meteor Strike', level: 3, kind: 'reel', hits: 7, tiers: [0.9, 1.3, 1.8] },
      { id: 'finalheaven', name: 'Final Heaven', level: 4, kind: 'reel', hits: 8, tiers: [1.1, 1.6, 2.2] },
    ],
    bio: 'Childhood friend of Cloud and bartender at 7th Heaven; a martial artist of the Pureblood style.',
  },
  aerith: {
    id: 'aerith', name: 'Aerith Gainsborough', title: 'Flower Girl of the Slums',
    color: '#c05a7a', hair: '#8a4a2a',
    weaponType: 'staff',
    base: { hp: 230, mp: 45, str: 8, def: 4, mag: 13, mdef: 8, dex: 9, lck: 9 },
    growth: { hp: 18, mp: 7, str: 0.8, def: 0.6, mag: 1.3, mdef: 1.0, dex: 0.9, lck: 0.8 },
    limits: [
      { id: 'healingwind', name: 'Healing Wind', level: 1, kind: 'heal', power: 1.0 },
      { id: 'sealevil', name: 'Seal Evil', level: 1, kind: 'status', status: 'silence' },
      { id: 'breaththeearth', name: 'Breath of the Earth', level: 2, kind: 'healall', power: 0.8 },
      { id: 'furybrand', name: 'Fury Brand', level: 2, kind: 'attack', power: 1.8, hits: 1 },
      { id: 'planetprotector', name: 'Planet Protector', level: 3, kind: 'healallplus', power: 1.0 },
      { id: 'pulseoflife', name: 'Pulse of Life', level: 3, kind: 'revive', power: 0.5 },
      { id: 'greatgospel', name: 'Great Gospel', level: 4, kind: 'barrierall', power: 1.0 },
    ],
    bio: 'A flower seller from the Sector 5 slums and the last descendent of the ancient Cetra.',
  },
  redxiii: {
    id: 'redxiii', name: 'Red XIII', title: 'Nanaki',
    color: '#c03a2a', hair: '#c03a2a',
    weaponType: 'headdress',
    base: { hp: 260, mp: 30, str: 11, def: 6, mag: 8, mdef: 6, dex: 13, lck: 11 },
    growth: { hp: 22, mp: 4, str: 1.2, def: 0.8, mag: 0.9, mdef: 0.8, dex: 1.3, lck: 1.0 },
    limits: [
      { id: 'sledfang', name: 'Sled Fang', level: 1, kind: 'attack', power: 1.6, hits: 1 },
      { id: 'lunatichigh', name: 'Lunatic High', level: 1, kind: 'haste' },
      { id: 'bloodfang', name: 'Blood Fang', level: 2, kind: 'attack', power: 2.2, hits: 1 },
      { id: 'stardustray', name: 'Stardust Ray', level: 2, kind: 'magic', power: 2.0, element: 'fire' },
      { id: 'howlingmoon', name: 'Howling Moon', level: 3, kind: 'attack', power: 2.8, hits: 1 },
      { id: 'earthrave', name: 'Earth Rave', level: 3, kind: 'magic', power: 1.8, element: 'earth' },
      { id: 'cosmomemory', name: 'Cosmo Memory', level: 4, kind: 'magicall', power: 1.2, element: 'none' },
    ],
    bio: 'An intelligent beast of the Shinra mansion, last of his kind, carrying an ancient grudge and honor.',
  },
  yuffie: {
    id: 'yuffie', name: 'Yuffie Kisaragi', title: 'Wutai Ninja',
    color: '#5a9a5a', hair: '#6a4a2a',
    weaponType: 'shuriken',
    base: { hp: 240, mp: 26, str: 10, def: 5, mag: 7, mdef: 5, dex: 14, lck: 12 },
    growth: { hp: 20, mp: 3, str: 1.1, def: 0.7, mag: 0.6, mdef: 0.6, dex: 1.5, lck: 1.1 },
    limits: [
      { id: 'greasedlightning', name: 'Greased Lightning', level: 1, kind: 'attack', power: 1.5, hits: 2 },
      { id: 'cleartranquil', name: 'Clear Tranquil', level: 1, kind: 'status', status: 'silence' },
      { id: 'landscaper', name: 'Landscaper', level: 2, kind: 'attack', power: 1.3, hits: 3 },
      { id: 'bloodfest', name: 'Bloodfest', level: 2, kind: 'drain', power: 1.6 },
      { id: 'gauntlet', name: 'Gauntlet', level: 3, kind: 'attack', power: 2.6, hits: 1 },
      { id: 'doomoftheliving', name: 'Doom of the Living', level: 3, kind: 'attack', power: 2.0, hits: 2 },
      { id: 'allcreation', name: 'All Creation', level: 4, kind: 'magicall', power: 1.5, element: 'none' },
    ],
    bio: 'A young ninja from Wutai on a mission to steal every Materia she can carry.',
  },
  caitsith: {
    id: 'caitsith', name: 'Cait Sith', title: "Shinra's Mascot?",
    color: '#d2a24a', hair: '#d2a24a',
    weaponType: 'megaphone',
    base: { hp: 270, mp: 34, str: 9, def: 6, mag: 10, mdef: 7, dex: 8, lck: 14 },
    growth: { hp: 23, mp: 5, str: 0.9, def: 0.8, mag: 1.0, mdef: 0.8, dex: 0.8, lck: 1.3 },
    // Cait Sith's limits are slot-machine based: Dice and Slots variants.
    limits: [
      { id: 'hpshout', name: 'HP Shout', level: 1, kind: 'healall', power: 0.5 },
      { id: 'dice', name: 'Dice', level: 1, kind: 'dice', hits: 3, faces: 6 },
      { id: 'slots', name: 'Slots', level: 2, kind: 'slots', reels: 3 },
      { id: 'megaphonemax', name: 'Megaphone Max', level: 3, kind: 'magicall', power: 1.3, element: 'none' },
    ],
    bio: 'A puppet cat riding a balloon, allegedly working for the enemy — allegiances are complicated.',
  },
  vincent: {
    id: 'vincent', name: 'Vincent Valentine', title: 'Former TURKS',
    color: '#4a3a5a', hair: '#1a1a1a',
    weaponType: 'gun',
    base: { hp: 275, mp: 30, str: 12, def: 6, mag: 9, mdef: 6, dex: 9, lck: 7 },
    growth: { hp: 22, mp: 4, str: 1.3, def: 0.8, mag: 0.9, mdef: 0.7, dex: 0.9, lck: 0.6 },
    limits: [
      { id: 'galianbeast', name: 'Galian Beast', level: 1, kind: 'transform', form: 'beast', power: 1.5 },
      { id: 'deathgigas', name: 'Death Gigas', level: 2, kind: 'transform', form: 'gigas', power: 1.8 },
      { id: 'hellmasker', name: 'Hellmasker', level: 3, kind: 'transform', form: 'hellmasker', power: 1.6 },
      { id: 'chaos', name: 'Chaos', level: 4, kind: 'transform', form: 'chaos', power: 2.4 },
    ],
    bio: 'A brooding ex-TURKS man haunted by the monsters he keeps chained inside himself.',
  },
  cid: {
    id: 'cid', name: 'Cid Highwind', title: 'Rocket Town Pilot',
    color: '#8a6a4a', hair: '#9a9a9a',
    weaponType: 'spear',
    base: { hp: 290, mp: 22, str: 13, def: 7, mag: 5, mdef: 4, dex: 8, lck: 8 },
    growth: { hp: 25, mp: 3, str: 1.4, def: 0.9, mag: 0.4, mdef: 0.4, dex: 0.8, lck: 0.6 },
    limits: [
      { id: 'boostjump', name: 'Boost Jump', level: 1, kind: 'attack', power: 1.6, hits: 1 },
      { id: 'dynamite', name: 'Dynamite', level: 1, kind: 'attack', power: 1.3, hits: 2 },
      { id: 'hyperjump', name: 'Hyper Jump', level: 2, kind: 'attack', power: 2.3, hits: 1 },
      { id: 'dragon', name: 'Dragon', level: 2, kind: 'attack', power: 1.8, hits: 2 },
      { id: 'dragondive', name: 'Dragon Dive', level: 3, kind: 'attack', power: 2.8, hits: 1 },
      { id: 'bigbrawl', name: 'Big Brawl', level: 3, kind: 'attack', power: 1.2, hits: 5 },
      { id: 'highwind', name: 'Highwind', level: 4, kind: 'attack', power: 3.4, hits: 1 },
    ],
    bio: 'A gruff rocket pilot who dreams of space and takes the fight to the sky.',
  },
};

const JOIN_ORDER = ['cloud', 'barret', 'tifa', 'aerith', 'redxiii', 'yuffie', 'caitsith', 'vincent', 'cid'];
// ---------------------------------------------------------------------------
// Equipment: weapons and armor
// ---------------------------------------------------------------------------

// Slot spec: array of slot-groups. A group of two or more entries ('OO',
// 'OOO') is a LINKED pair — materia there share AP and support effects.
// growth applies to AP earned while materia sits in that equipment's slots.
const EQUIPMENT = {
  // --- Cloud: broadswords ---
  busterSword: { id: 'busterSword', name: 'Buster Sword', type: 'weapon', for: 'cloud', atk: 14, slots: [['OO']], growth: 'normal', price: 0 },
  forceStealer: { id: 'forceStealer', name: 'Force Stealer', type: 'weapon', for: 'cloud', atk: 22, slots: [['O', 'O']], growth: 'normal', price: 3200 },
  crystalSword: { id: 'crystalSword', name: 'Crystal Sword', type: 'weapon', for: 'cloud', atk: 28, slots: [['OO']], growth: 'double', price: 6400 },
  onionSword: { id: 'onionSword', name: 'Onion Sword', type: 'weapon', for: 'cloud', atk: 32, slots: [['O', 'O', 'O']], growth: 'none', price: 0, secret: true },
  ultimaWeapon: { id: 'ultimaWeapon', name: 'Ultima Weapon', type: 'weapon', for: 'cloud', atk: 40, slots: [['OOO']], growth: 'triple', price: 0, secret: true },
  // --- Barret: gun-arms ---
  gatlingGun: { id: 'gatlingGun', name: 'Gatling Gun', type: 'weapon', for: 'barret', atk: 13, slots: [['O']], growth: 'normal', price: 0 },
  crystalGun: { id: 'crystalGun', name: 'Crystal Gun', type: 'weapon', for: 'barret', atk: 21, slots: [['OO']], growth: 'normal', price: 3000 },
  missingScore: { id: 'missingScore', name: 'Missing Score', type: 'weapon', for: 'barret', atk: 30, slots: [['O', 'O']], growth: 'double', price: 0, secret: true },
  // --- Tifa: gloves ---
  leatherGlove: { id: 'leatherGlove', name: 'Leather Glove', type: 'weapon', for: 'tifa', atk: 12, slots: [['O']], growth: 'normal', price: 0 },
  mythrilClaw: { id: 'mythrilClaw', name: 'Mythril Claw', type: 'weapon', for: 'tifa', atk: 20, slots: [['OO']], growth: 'normal', price: 2800 },
  premiumHeart: { id: 'premiumHeart', name: 'Premium Heart', type: 'weapon', for: 'tifa', atk: 31, slots: [['O', 'O']], growth: 'triple', price: 0, secret: true },
  // --- Aerith: staves ---
  guardStick: { id: 'guardStick', name: 'Guard Stick', type: 'weapon', for: 'aerith', atk: 10, slots: [['O']], growth: 'normal', price: 0 },
  roseTiarra: { id: 'roseTiarra', name: 'Rose Tiarra', type: 'weapon', for: 'aerith', atk: 18, slots: [['OO']], growth: 'normal', price: 2600 },
  princessGuard: { id: 'princessGuard', name: 'Princess Guard', type: 'weapon', for: 'aerith', atk: 29, slots: [['O', 'O']], growth: 'double', price: 0, secret: true },
  // --- Red XIII: headdresses (claws) ---
  mythrilClip: { id: 'mythrilClip', name: 'Mythril Clip', type: 'weapon', for: 'redxiii', atk: 15, slots: [['O']], growth: 'normal', price: 0 },
  runningFire: { id: 'runningFire', name: 'Running Fire', type: 'weapon', for: 'redxiii', atk: 24, slots: [['OO']], growth: 'normal', price: 3400 },
  limitedMoon: { id: 'limitedMoon', name: 'Limited Moon', type: 'weapon', for: 'redxiii', atk: 33, slots: [['O', 'O']], growth: 'triple', price: 0, secret: true },
  // --- Yuffie: shurikens ---
  fourPointShuriken: { id: 'fourPointShuriken', name: '4-Point Shuriken', type: 'weapon', for: 'yuffie', atk: 11, slots: [['O']], growth: 'normal', price: 0 },
  conformation: { id: 'conformation', name: 'Conformation', type: 'weapon', for: 'yuffie', atk: 30, slots: [['OO']], growth: 'double', price: 0, secret: true },
  // --- Cait Sith: megaphones ---
  yellowMphone: { id: 'yellowMphone', name: 'Yellow M-phone', type: 'weapon', for: 'caitsith', atk: 12, slots: [['O']], growth: 'normal', price: 0 },
  royalGuard: { id: 'royalGuard', name: 'Royal Guard', type: 'weapon', for: 'caitsith', atk: 26, slots: [['OO']], growth: 'normal', price: 4200 },
  // --- Vincent: guns ---
  quicksilver: { id: 'quicksilver', name: 'Quicksilver', type: 'weapon', for: 'vincent', atk: 14, slots: [['O']], growth: 'normal', price: 0 },
  deathPenalty: { id: 'deathPenalty', name: 'Death Penalty', type: 'weapon', for: 'vincent', atk: 30, slots: [['OO']], growth: 'triple', price: 0, secret: true },
  // --- Cid: spears ---
  spear: { id: 'spear', name: 'Spear', type: 'weapon', for: 'cid', atk: 13, slots: [['O']], growth: 'normal', price: 0 },
  venusGospel: { id: 'venusGospel', name: 'Venus Gospel', type: 'weapon', for: 'cid', atk: 28, slots: [['OO']], growth: 'double', price: 0, secret: true },

  // --- Armor (anyone) ---
  clothVest: { id: 'clothVest', name: 'Cloth Vest', type: 'armor', def: 4, mdef: 2, slots: [['O']], growth: 'normal', price: 200 },
  leatherArmor: { id: 'leatherArmor', name: 'Leather Armor', type: 'armor', def: 7, mdef: 3, slots: [['OO']], growth: 'normal', price: 800 },
  mythrilVest: { id: 'mythrilVest', name: 'Mythril Vest', type: 'armor', def: 11, mdef: 5, slots: [['OO']], growth: 'double', price: 2400 },
  powerWrist: { id: 'powerWrist', name: 'Power Wrist', type: 'armor', def: 5, mdef: 3, slots: [['O']], growth: 'normal', price: 600, effect: { str: 2 } },
  guardianBangle: { id: 'guardianBangle', name: 'Guardian Bangle', type: 'armor', def: 8, mdef: 6, slots: [['O']], growth: 'normal', price: 1200, effect: { def: 2 } },
  mittra: { id: 'mittra', name: 'Mittra', type: 'armor', def: 13, mdef: 7, slots: [['OO']], growth: 'double', price: 3600 },
  ribbon: { id: 'ribbon', name: 'Ribbon', type: 'armor', def: 10, mdef: 10, slots: [['O']], growth: 'none', price: 0, secret: true, effect: { resistAll: true } },
};

// Starter weapon per character.
const STARTER_WEAPON = {
  cloud: 'busterSword', barret: 'gatlingGun', tifa: 'leatherGlove', aerith: 'guardStick',
  redxiii: 'mythrilClip', yuffie: 'fourPointShuriken', caitsith: 'yellowMphone',
  vincent: 'quicksilver', cid: 'spear',
};

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

const ITEMS = {
  potion: { id: 'potion', name: 'Potion', price: 50, heal: 80, desc: 'Restores 80 HP to one ally.' },
  potionPlus: { id: 'potionPlus', name: 'Potion Plus', price: 150, heal: 200, desc: 'Restores 200 HP to one ally.' },
  xPotion: { id: 'xPotion', name: 'X-Potion', price: 400, heal: 9999, desc: 'Fully restores one ally\u2019s HP.' },
  ether: { id: 'ether', name: 'Ether', price: 300, mp: 40, desc: 'Restores 40 MP to one ally.' },
  etherPlus: { id: 'etherPlus', name: 'Ether Plus', price: 600, mp: 999, desc: 'Fully restores one ally\u2019s MP.' },
  soft: { id: 'soft', name: 'Soft', price: 120, cure: ['stop'], desc: 'Removes Stop from one ally.' },
  antidote: { id: 'antidote', name: 'Antidote', price: 60, cure: ['poison'], desc: 'Cures Poison for one ally.' },
  eyeDrops: { id: 'eyeDrops', name: 'Eye Drops', price: 60, cure: ['darkness', 'blind'], desc: 'Cures Darkness/Blind.' },
  echoScreen: { id: 'echoScreen', name: 'Echo Screen', price: 80, cure: ['silence'], desc: 'Cures Silence for one ally.' },
  herbalRemedy: { id: 'herbalRemedy', name: 'Herbal Remedy', price: 30, cure: ['poison', 'blind', 'darkness', 'silence'], desc: 'Cures most minor status ailments.' },
  tent: { id: 'tent', name: 'Tent', price: 120, healAll: 120, mpAll: 0, desc: 'Restores 120 HP to all living allies.' },
  hyperTent: { id: 'hyperTent', name: 'Hyper Tent', price: 400, healAll: 500, mpAll: 0, desc: 'Restores 500 HP to all living allies.' },
  phoenixDown: { id: 'phoenixDown', name: 'Phoenix Down', price: 200, revive: 0.25, desc: 'Revives a KO\u2019d ally with 25% HP.' },
  grenade: { id: 'grenade', name: 'Grenade', price: 80, damageAll: 40, desc: 'Throws a grenade: 40 wind-less damage to all foes.' },
  smokeBomb: { id: 'smokeBomb', name: 'Smoke Bomb', price: 50, flee: true, desc: 'Ensures escape from battle.' },
};

// ---------------------------------------------------------------------------
// Materia catalog
// ---------------------------------------------------------------------------
// Categories: magic (green), command (yellow), support (blue),
// independent (purple), summon (red).
// AP thresholds: AP needed to reach level 2..MASTER. Reaching MASTER and
// then earning any further AP spawns a fresh level-1 copy (per design spec).

const MATERIA_AP_CURVE = [0, 100, 300, 700, 1500, 3000, 6000, 10000, 16000, 25000];
const MATERIA_MAX_LEVEL = 9; // index 9 == MASTER

const MATERIA = {
  // --- Magic (green) ---
  fire: { id: 'fire', name: 'Fire', category: 'magic', color: 'green', mp: 8, element: 'fire', power: 1.0, desc: 'Aggressive blast of flame.' },
  ice: { id: 'ice', name: 'Ice', category: 'magic', color: 'green', mp: 8, element: 'ice', power: 1.0, desc: 'Arrow of freezing frost.' },
  lightning: { id: 'lightning', name: 'Lightning', category: 'magic', color: 'green', mp: 10, element: 'lightning', power: 1.1, desc: 'Jolt of raw electricity.' },
  heal: { id: 'heal', name: 'Heal', category: 'magic', color: 'green', mp: 6, healPower: 1.2, desc: 'Restoring magic for one ally.' },
  barrier: { id: 'barrier', name: 'Barrier', category: 'magic', color: 'green', mp: 12, status: 'barrier', desc: 'Raises a ally\u2019s defense for a time.' },
  sleep: { id: 'sleep', name: 'Sleep', category: 'magic', color: 'green', mp: 8, status: 'stop', statusChance: 60, desc: 'Induces Stop on a foe.' },
  // --- Command (yellow) ---
  cut: { id: 'cut', name: 'Cut', category: 'command', color: 'yellow', mp: 0, power: 1.0, hits: 1, desc: 'A physical slash with the equipped weapon.' },
  shoot: { id: 'shoot', name: 'Shoot', category: 'command', color: 'yellow', mp: 0, power: 0.9, hits: 2, ranged: true, desc: 'Fires two shots from range.' },
  steal: { id: 'steal', name: 'Steal', category: 'command', color: 'yellow', mp: 0, desc: 'Attempts to steal an item from a foe.' },
  sense: { id: 'sense', name: 'Sense', category: 'command', color: 'yellow', mp: 0, desc: 'Analyzes a foe\u2019s stats and resistances.' },
  catch: { id: 'catch', name: 'Catch', category: 'command', color: 'yellow', mp: 0, desc: 'Attempts to capture a small creature as a weapon.' },
  coin: { id: 'coin', name: 'Coin', category: 'command', color: 'yellow', mp: 0, desc: 'Throws a coin — damage scales with luck.' },
  // --- Support (blue) ---
  all: { id: 'all', name: 'All', category: 'support', color: 'blue', desc: 'Linked magic and most commands hit all foes.' },
  elemental: { id: 'elemental', name: 'Elemental', category: 'support', color: 'blue', desc: 'Boosts the elemental damage of linked magic by 50%.' },
  addedEffect: { id: 'addedEffect', name: 'Added Effect', category: 'support', color: 'blue', desc: 'Linked attacks gain a chance to inflict a status ailment.' },
  hpAbsorb: { id: 'hpAbsorb', name: 'HP Absorb', category: 'support', color: 'blue', desc: 'Linked attacks absorb 25% of damage dealt as HP.' },
  mpAbsorb: { id: 'mpAbsorb', name: 'MP Absorb', category: 'support', color: 'blue', desc: 'Linked attacks absorb 5% of damage dealt as MP.' },
  // --- Independent (purple) ---
  hpPlus: { id: 'hpPlus', name: 'HP Plus', category: 'independent', color: 'purple', desc: 'Raises max HP by 10% per level. No linking.' },
  mpPlus: { id: 'mpPlus', name: 'MP Plus', category: 'independent', color: 'purple', desc: 'Raises max MP by 10% per level. No linking.' },
  cover: { id: 'cover', name: 'Cover', category: 'independent', color: 'purple', desc: 'Chance to cover a physical blow aimed at an ally.' },
  counterAttack: { id: 'counterAttack', name: 'Counter Attack', category: 'independent', color: 'purple', desc: 'Chance to counter physical attacks. No linking.' },
  // --- Summon (red) ---
  chocoMog: { id: 'chocoMog', name: 'Choco/Mog', category: 'summon', color: 'red', mp: 4, power: 0, heal: 0.5, desc: 'Calls a chocobo to heal the party.' },
  ifrit: { id: 'ifrit', name: 'Ifrit', category: 'summon', color: 'red', mp: 24, element: 'fire', power: 2.2, desc: 'Incinerates all foes with hellfire.' },
  shiva: { id: 'shiva', name: 'Shiva', category: 'summon', color: 'red', mp: 18, element: 'ice', power: 1.9, desc: 'Freezes all foes with an ice crystal.' },
  bahamut: { id: 'bahamut', name: 'Bahamut', category: 'summon', color: 'red', mp: 48, element: 'none', power: 3.4, desc: 'The dragon\u2019s mega flare devastates all foes.' },
  knightsOfTheRound: { id: 'knightsOfTheRound', name: 'Knights of the Round', category: 'summon', color: 'red', mp: 60, element: 'none', power: 1.4, hits: 8, desc: 'Twelve spectral knights blade a single foe.' },
};

const MATERIA_CATEGORY_LABEL = {
  magic: 'Magic Materia', command: 'Command Materia', support: 'Support Materia',
  independent: 'Independent Materia', summon: 'Summon Materia',
};

// Growth multipliers applied to AP earned per battle, per equipment slot.
const GROWTH_RATE = { normal: 1, double: 2, triple: 3, none: 0 };

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------

// Weak/absorb/resist are element multipliers applied to incoming damage.
// `part` defines a destructible sub-part (Guard Scorpion's tail).
const ENEMIES = {
  gobble: {
    id: 'gobble', name: 'Gobbule', color: '#7a9a4a', shape: 'blob',
    stats: { hp: 60, str: 9, def: 3, mag: 4, mdef: 2, dex: 6, lck: 4 },
    rp: 8, gil: 24, ap: 12,
    weak: { fire: 2 }, resist: {}, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Head Butt', kind: 'attack', power: 1.3, weight: 1 },
    ],
  },
  redGiant: {
    id: 'redGiant', name: 'Red Giant', color: '#b04a3a', shape: 'giant',
    stats: { hp: 140, str: 13, def: 6, mag: 5, mdef: 3, dex: 5, lck: 5 },
    rp: 22, gil: 60, ap: 26,
    weak: { ice: 2 }, resist: { fire: 0.5 }, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Flame Breath', kind: 'magic', power: 1.4, element: 'fire', weight: 2 },
    ],
  },
  bug: {
    id: 'bug', name: '~BUG', color: '#5a6a8a', shape: 'bug',
    stats: { hp: 90, str: 11, def: 5, mag: 6, mdef: 4, dex: 12, lck: 8 },
    rp: 14, gil: 40, ap: 18,
    weak: {}, resist: { lightning: 0.5 }, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Bug Attack', kind: 'attack', power: 1.2, status: 'poison', statusChance: 30, weight: 2 },
    ],
  },
  shinraSoldier: {
    id: 'shinraSoldier', name: 'Shinra Soldier', color: '#4a5a6a', shape: 'human',
    stats: { hp: 110, str: 12, def: 6, mag: 5, mdef: 4, dex: 8, lck: 6 },
    rp: 16, gil: 50, ap: 20,
    weak: {}, resist: {}, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Burst', kind: 'attack', power: 1.4, weight: 1 },
    ],
  },
  guardScorpion: {
    id: 'guardScorpion', name: 'Guard Scorpion', color: '#8a8a9a', shape: 'scorpion',
    stats: { hp: 520, str: 15, def: 10, mag: 8, mdef: 6, dex: 7, lck: 6 },
    rp: 60, gil: 300, ap: 80,
    weak: { lightning: 2 }, resist: { fire: 0.5 }, absorb: {},
    // The tail is a destructible part: destroying it cancels the next
    // Tail Laser and stuns the mechanism for one round.
    part: { id: 'tail', name: 'Tail', hp: 180, def: 8 },
    scripted: 'guardScorpion',
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Missile Barrage', kind: 'attack', power: 0.8, hits: 3, weight: 2, condition: 'hpBelow50' },
      { name: 'Tail Laser Charge', kind: 'charge', weight: 0, condition: 'tailIntact' },
      { name: 'Tail Laser', kind: 'magic', power: 3.0, element: 'fire', weight: 0, condition: 'charged' },
    ],
  },
  tseng: {
    id: 'tseng', name: 'Tseng', color: '#2a2a3a', shape: 'human',
    stats: { hp: 300, str: 14, def: 8, mag: 7, mdef: 6, dex: 13, lck: 10 },
    rp: 0, gil: 0, ap: 30,
    weak: {}, resist: {}, absorb: {},
    scripted: 'turksLoss',
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.1, weight: 3 },
      { name: 'Cqc', kind: 'attack', power: 1.5, weight: 1 },
    ],
  },
  reno: {
    id: 'reno', name: 'Reno', color: '#5a4a8a', shape: 'human',
    stats: { hp: 280, str: 13, def: 7, mag: 9, mdef: 5, dex: 11, lck: 8 },
    rp: 0, gil: 0, ap: 30,
    weak: { lightning: 2 }, resist: {}, absorb: {},
    scripted: 'turksLoss',
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 3 },
      { name: 'Bat Spin', kind: 'attack', power: 1.4, status: 'blind', statusChance: 25, weight: 2 },
    ],
  },
  shinraGunner: {
    id: 'shinraGunner', name: 'Sky Gunner', color: '#6a6a5a', shape: 'ship',
    stats: { hp: 200, str: 12, def: 8, mag: 6, mdef: 5, dex: 9, lck: 5 },
    rp: 30, gil: 120, ap: 34,
    weak: {}, resist: {}, absorb: {},
    actions: [
      { name: 'Strafe Run', kind: 'attack', power: 1.1, weight: 3 },
      { name: 'Bomb Drop', kind: 'magic', power: 1.5, element: 'fire', weight: 1 },
    ],
  },
  redXiiiBoss: {
    id: 'redXiiiBoss', name: 'Red XIII', color: '#c03a2a', shape: 'beast',
    stats: { hp: 420, str: 14, def: 8, mag: 10, mdef: 7, dex: 14, lck: 12 },
    rp: 45, gil: 0, ap: 60,
    weak: {}, resist: {}, absorb: {},
    joinAfterWin: 'redxiii',
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.1, weight: 3 },
      { name: 'Sled Fang', kind: 'attack', power: 1.6, weight: 2 },
      { name: 'Fire Breath', kind: 'magic', power: 1.5, element: 'fire', weight: 1 },
    ],
  },
  midgarZolom: {
    id: 'midgarZolom', name: 'Midgar Zolom', color: '#3a5a3a', shape: 'snake',
    stats: { hp: 900, str: 18, def: 12, mag: 10, mdef: 8, dex: 6, lck: 5 },
    rp: 120, gil: 800, ap: 140,
    weak: { ice: 2 }, resist: { fire: 0.25 }, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.2, weight: 3 },
      { name: 'Tail Sweep', kind: 'attack', power: 1.5, weight: 2 },
      { name: 'Beta', kind: 'magic', power: 2.2, element: 'none', weight: 1 },
    ],
  },
  cactuar: {
    id: 'cactuar', name: 'Cactuar', color: '#4a8a4a', shape: 'cactus',
    stats: { hp: 120, str: 10, def: 6, mag: 4, mdef: 4, dex: 18, lck: 16 },
    rp: 25, gil: 100, ap: 30,
    weak: { fire: 2 }, resist: {}, absorb: {},
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.0, weight: 2 },
      { name: '1000 Needles', kind: 'attack', power: 1.8, weight: 1, condition: 'hpBelow30' },
    ],
  },
  jenovaLife: {
    id: 'jenovaLife', name: 'Jenova·LIFE', color: '#8a6aaa', shape: 'jeanova',
    stats: { hp: 4200, str: 20, def: 12, mag: 18, mdef: 14, dex: 8, lck: 6 },
    rp: 500, gil: 0, ap: 300,
    weak: { fire: 2, ice: 2 }, resist: {}, absorb: { poison: -1 },
    phases: 2,
    actions: [
      { name: 'Attack', kind: 'attack', power: 1.2, weight: 3 },
      { name: 'Touch', kind: 'magic', power: 1.6, element: 'none', status: 'stop', statusChance: 20, weight: 2 },
      { name: 'Tentacle Sweep', kind: 'attack', power: 1.4, weight: 2 },
      { name: 'Bad Dress', kind: 'magic', power: 2.0, element: 'none', weight: 1, condition: 'phase2' },
    ],
  },
  sephirothShadow: {
    id: 'sephirothShadow', name: 'Sephiroth (One-Winged)', color: '#c0c0d0', shape: 'sephiroth',
    stats: { hp: 6000, str: 24, def: 14, mag: 20, mdef: 16, dex: 14, lck: 8 },
    rp: 800, gil: 0, ap: 400,
    weak: {}, resist: { ice: 0.5, lightning: 0.5 }, absorb: {},
    actions: [
      { name: 'Masamune', kind: 'attack', power: 1.3, weight: 3 },
      { name: 'Shadow Flare', kind: 'magic', power: 2.4, element: 'none', weight: 2 },
      { name: 'Octaslash', kind: 'attack', power: 0.9, hits: 8, weight: 1 },
      { name: 'Supernova', kind: 'magic', power: 3.0, element: 'fire', weight: 1, condition: 'hpBelow40' },
    ],
  },
};

// ---------------------------------------------------------------------------
// Encounter tables (id -> formation + flavor)
// ---------------------------------------------------------------------------

const ENCOUNTERS = {
  reactorPatrol: { id: 'reactorPatrol', name: 'Reactor Patrol', foes: ['gobble', 'gobble'], bg: 'reactor', intro: 'A maintenance bug skitters out of the shadows!' },
  slumsAmbush: { id: 'slumsAmbush', name: 'Slums Ambush', foes: ['redGiant'], bg: 'slums', intro: 'A red giant blocks the alley!' },
  plateWilds: { id: 'plateWilds', name: 'Plate Wilds', foes: ['bug', 'gobble'], bg: 'wilds', intro: 'Something chitters above the road.' },
  guardScorpionFight: { id: 'guardScorpionFight', name: 'Guard Scorpion', foes: ['guardScorpion'], bg: 'reactor', intro: 'The Guard Scorpion\u2019s tail laser spins up with a whine!', boss: true },
  turksEncounter: { id: 'turksEncounter', name: 'The Turks', foes: ['tseng', 'reno'], bg: 'slums', intro: 'Tseng steps out of the dark. "Hand over the girl, Mr. Strife."', scripted: 'turksLoss' },
  pillarDefense: { id: 'pillarDefense', name: 'Pillar Defense', foes: ['shinraGunner', 'shinraGunner'], bg: 'pillar', intro: 'Shinra gunships circle the falling pillar!' },
  hqEscort: { id: 'hqEscort', name: 'HQ Security', foes: ['shinraSoldier', 'shinraSoldier'], bg: 'hq', intro: 'Security soldiers close the elevator doors behind you.' },
  redXiiiDuel: { id: 'redXiiiDuel', name: 'The Mansion Beast', foes: ['redXiiiBoss'], bg: 'hq', intro: 'A red blur drops from the rafters — the mansion\u2019s guardian attacks!' },
  zolomFight: { id: 'zolomFight', name: 'Midgar Zolom', foes: ['midgarZolom'], bg: 'swamp', intro: 'The swamp water explodes upward — the Midgar Zolom!', boss: true },
  cactuarAlarm: { id: 'cactuarAlarm', name: 'Cactuar Alarm', foes: ['cactuar', 'cactuar'], bg: 'desert', intro: 'A cactuar bristles and fires needles!' },
  jenovaLifeFight: { id: 'jenovaLifeFight', name: 'Jenova·LIFE', foes: ['jenovaLife'], bg: 'city', intro: 'The ground splits — Jenova·LIFE rises from the lifestream!', boss: true },
  sephirothDuel: { id: 'sephirothDuel', name: 'One-Winged Angel', foes: ['sephirothShadow'], bg: 'lifestream', intro: 'Sephiroth descends, masamune gleaming. The final duel begins.', boss: true },
};

// ---------------------------------------------------------------------------
// Story: node graph. Each node is a location with hotspots and events.
// All dialogue below is ORIGINAL prose evoking the 1997 story beats.
// Event kinds: dialogue (queue of lines), battle, join, grant, flag,
// move, heal, summary. Auto-events run on node entry when their flag is unset.
// ---------------------------------------------------------------------------

const D = (speaker, text) => ({ speaker, text });

const STORY_NODES = {
  // ============================ ACT I: MIDGAR ============================
  midgar_sector1: {
    id: 'midgar_sector1', name: 'Midgar — Sector 1 Slums', area: 'slums', disc: 1, act: 'Act I',
    desc: 'Rain-slick alleys beneath the plate. Neon reflections, the hum of mako pipes, and the quiet before a bomb mission.',
    onEnter: 'ev_s1_intro',
    hotspots: [
      { id: 'jessie', kind: 'npc', label: 'Jessie', x: 62, y: 58, event: 'ev_s1_jessie' },
      { id: 'chest1', kind: 'chest', label: 'Crate', x: 20, y: 70, event: 'ev_s1_chest', once: true },
      { id: 'save1', kind: 'save', label: 'Save Point', x: 80, y: 40 },
      { id: 'exit_reactor', kind: 'exit', label: 'Sector 1 Reactor', x: 92, y: 30, to: 'sector1_reactor' },
    ],
  },
  sector1_reactor: {
    id: 'sector1_reactor', name: 'Sector 1 Mako Reactor', area: 'reactor', disc: 1, act: 'Act I',
    desc: 'Cathedral-like machinery drinking the planet\u2019s lifestream. AVALANCHE\u2019s bomb is already ticking somewhere below.',
    onEnter: 'ev_reactor_intro',
    hotspots: [
      { id: 'bomb', kind: 'object', label: 'Planted Bomb', x: 46, y: 62, event: 'ev_reactor_bomb' },
      { id: 'save2', kind: 'save', label: 'Save Point', x: 12, y: 75 },
      { id: 'exit_s7', kind: 'exit', label: 'To Sector 7', x: 92, y: 40, to: 'sector7_slums', requireFlag: 'scorpionDefeated' },
    ],
  },
  sector7_slums: {
    id: 'sector7_slums', name: 'Midgar — Sector 7 Slums', area: 'city', disc: 1, act: 'Act I',
    desc: 'The plate looms overhead like a ceiling of steel. 7th Heaven\u2019s sign buzzes near a noodle stand.',
    onEnter: 'ev_s7_tifa',
    hotspots: [
      { id: 'seventh heaven', kind: 'npc', label: '7th Heaven', x: 50, y: 55, event: 'ev_s7_bar' },
      { id: 'chest2', kind: 'chest', label: 'Duffel Bag', x: 15, y: 72, event: 'ev_s7_chest', once: true },
      { id: 'save3', kind: 'save', label: 'Save Point', x: 85, y: 65 },
      { id: 'exit_s5', kind: 'exit', label: 'Sector 5 Slums', x: 92, y: 30, to: 'sector5_slums', requireFlag: 'metAerithPath' },
    ],
  },
  sector5_slums: {
    id: 'sector5_slums', name: 'Midgar — Sector 5 Slums', area: 'slums', disc: 1, act: 'Act I',
    desc: 'Poverty and flowers growing through cracked concrete. A church bell rings somewhere near the reactor.',
    onEnter: 'ev_s5_turks',
    hotspots: [
      { id: 'church', kind: 'exit', label: 'Sector 5 Church', x: 50, y: 35, to: 'sector5_church', requireFlag: 'fellToChurch' },
      { id: 'save4', kind: 'save', label: 'Save Point', x: 15, y: 70 },
    ],
  },
  sector5_church: {
    id: 'sector5_church', name: 'Sector 5 Church', area: 'church', disc: 1, act: 'Act I',
    desc: 'Sunlight through stained glass, holy water, and a flower girl who knows more than she lets on.',
    onEnter: 'ev_church_aerith',
    hotspots: [
      { id: 'save5', kind: 'save', label: 'Save Point', x: 50, y: 70 },
      { id: 'exit_market', kind: 'exit', label: 'Wall Market', x: 92, y: 45, to: 'wall_market', requireFlag: 'chasedTurks' },
    ],
  },
  wall_market: {
    id: 'wall_market', name: 'Wall Market', area: 'market', disc: 1, act: 'Act I',
    desc: 'A lawless bazaar pressed against the plate\u2019s wall. Don Corneo rules here — and his taste is... specific.',
    onEnter: 'ev_market_intro',
    hotspots: [
      { id: 'broker', kind: 'npc', label: 'Info Broker', x: 35, y: 55, event: 'ev_market_broker' },
      { id: 'costume', kind: 'npc', label: 'Costume Shop', x: 60, y: 60, event: 'ev_market_costume' },
      { id: 'chest3', kind: 'chest', label: 'Lockbox', x: 12, y: 75, event: 'ev_market_chest', once: true },
      { id: 'save6', kind: 'save', label: 'Save Point', x: 85, y: 70 },
      { id: 'exit_pillar', kind: 'exit', label: 'Sector 7 Pillar', x: 92, y: 30, to: 'sector7_pillar', requireFlag: 'corneoAddress' },
    ],
  },
  sector7_pillar: {
    id: 'sector7_pillar', name: 'Sector 7 Pillar', area: 'pillar', disc: 1, act: 'Act I',
    desc: 'The plate\u2019s support column. Today it will fall — and with it, a hundred thousand lives.',
    onEnter: 'ev_pillar_collapse',
    hotspots: [
      { id: 'fight', kind: 'object', label: 'Gunships', x: 55, y: 40, event: 'ev_pillar_battle' },
      { id: 'save7', kind: 'save', label: 'Save Point', x: 15, y: 72 },
      { id: 'exit_hq', kind: 'exit', label: 'To Shinra HQ', x: 92, y: 45, to: 'shinra_hq', requireFlag: 'plateFallen' },
    ],
  },
  shinra_hq: {
    id: 'shinra_hq', name: 'Shinra Headquarters', area: 'hq', disc: 1, act: 'Act I',
    desc: 'The plate\u2019s pinnacle. Presidents argue, Turks scheme, and something called Jenova waits in the basement.',
    onEnter: 'ev_hq_intro',
    hotspots: [
      { id: 'redxiii', kind: 'npc', label: 'Strange Beast', x: 30, y: 50, event: 'ev_hq_redxiii' },
      { id: 'jenova_cell', kind: 'object', label: 'Basement Containment', x: 68, y: 62, event: 'ev_hq_jenova' },
      { id: 'save8', kind: 'save', label: 'Save Point', x: 80, y: 70 },
      { id: 'exit_kalm', kind: 'exit', label: 'Descend to the Wastes', x: 50, y: 85, to: 'kalm_flashback', requireFlag: 'jenovaSeen' },
    ],
  },
  kalm_flashback: {
    id: 'kalm_flashback', name: 'Kalm — Flashback', area: 'ruins', disc: 1, act: 'Act I Finale',
    desc: 'Cloud\u2019s account of Nibelheim — half memory, half fiction. The truth burns hotter than any lie.',
    onEnter: 'ev_kalm_flashback',
    hotspots: [
      { id: 'exit_act2', kind: 'exit', label: 'Begin Act II: Beyond Midgar', x: 50, y: 80, to: 'act2_hub', requireFlag: 'seenSephirothTruth' },
    ],
  },

  // ======================= ACT II: PURSUIT (summary mode) =======================
  act2_hub: {
    id: 'act2_hub', name: 'The World Beyond Midgar', area: 'wilds', disc: 2, act: 'Act II',
    desc: 'Gaia spreads out: deserts, mountains, seas. Shinra hunts you; Sephiroth hunts the planet. The Full script for Act II runs in summary mode — the agent can trigger any milestone below.',
    onEnter: 'ev_act2_hub',
    hotspots: [
      { id: 'to_chocobo', kind: 'exit', label: 'Chocobo Farm', x: 15, y: 40, to: 'chocobo_farm' },
      { id: 'to_junon', kind: 'exit', label: 'Junon', x: 40, y: 65, to: 'junon' },
      { id: 'to_corel', kind: 'exit', label: 'Corel / Gold Saucer', x: 65, y: 40, to: 'corel' },
      { id: 'to_cosmo', kind: 'exit', label: 'Cosmo Canyon', x: 85, y: 60, to: 'cosmo_canyon' },
      { id: 'to_rocket', kind: 'exit', label: 'Rocket Town', x: 50, y: 20, to: 'rocket_town' },
      { id: 'to_wutai', kind: 'exit', label: 'Wutai', x: 25, y: 75, to: 'wutai' },
      { id: 'to_temple', kind: 'exit', label: ' Temple of the Ancients', x: 70, y: 80, to: 'temple_of_ancients' },
      { id: 'save9', kind: 'save', label: 'Save Point', x: 50, y: 50 },
    ],
  },
  chocobo_farm: {
    id: 'chocobo_farm', name: 'Chocobo Farm', area: 'farm', disc: 2, act: 'Act II',
    desc: 'Gold chocobos roost here, and a certain monstrous swamp lies ahead.',
    onEnter: 'ev_chocobo',
    hotspots: [
      { id: 'zolom', kind: 'object', label: 'Midgar Zolom\u2019s Swamp', x: 60, y: 60, event: 'ev_zolom' },
      { id: 'back1', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' },
    ],
  },
  junon: { id: 'junon', name: 'Junon', area: 'port', disc: 2, act: 'Act II', desc: 'Harbor city of military might. The cargo ship to Costa del Sol awaits — and the Turks are watching.', onEnter: 'ev_junon', hotspots: [{ id: 'back2', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  corel: { id: 'corel', name: 'Corel — Gold Saucer', area: 'desert', disc: 2, act: 'Act II', desc: 'Canyon city of outlaws, and the Gold Saucer — fortune, chocobo racing, and a puppet cat with hidden loyalties.', onEnter: 'ev_corel', hotspots: [{ id: 'back3', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  cosmo_canyon: { id: 'cosmo_canyon', name: 'Cosmo Canyon', area: 'canyon', disc: 2, act: 'Act II', desc: 'Bugenhagen\u2019s observatory stares into the stars. The red moon rises; Seto\u2019s shadow lengthens.', onEnter: 'ev_cosmo', hotspots: [{ id: 'back4', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  nibelheim_mansion: { id: 'nibelheim_mansion', name: 'Nibelheim Mansion', area: 'ruins', disc: 2, act: 'Act II', desc: 'The burned village of Cloud\u2019s past. In the mansion\u2019s cellar, a monster in a coffin breathes.', onEnter: 'ev_nibelheim', hotspots: [{ id: 'back5', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  rocket_town: { id: 'rocket_town', name: 'Rocket Town', area: 'rocket', disc: 2, act: 'Act II', desc: 'A launchpad aimed at the stars. Cid Highwind still has a rocket to finish — and a reason to.', onEnter: 'ev_rocket', hotspots: [{ id: 'back6', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  wutai: { id: 'wutai', name: 'Wutai', area: 'wutai', disc: 2, act: 'Act II', desc: 'The ninja homeland, occupied and bitter. A girl with a voracious Materia appetite crosses your path.', onEnter: 'ev_wutai', hotspots: [{ id: 'back7', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  temple_of_ancients: { id: 'temple_of_ancients', name: 'Temple of the Ancients', area: 'temple', disc: 2, act: 'Act II', desc: 'The Cetra\u2019s buried sanctuary. The Black Materia sleeps here — and Sephiroth\u2019s whisper is already inside your head.', onEnter: 'ev_temple', hotspots: [{ id: 'back8', kind: 'exit', label: 'Back to the World', x: 10, y: 80, to: 'act2_hub' }] },
  forgotten_capital: { id: 'forgotten_capital', name: 'The Forgotten Capital', area: 'city', disc: 2, act: 'Act II Finale', desc: 'The City of the Ancients, frozen in snow and silence. Tonight, the planet loses its most faithful daughter.', onEnter: 'ev_forgotten_capital', hotspots: [{ id: 'prayer', kind: 'object', label: 'The Prayer Continues', x: 30, y: 45, event: 'ev_forgotten_capital' }, { id: 'to_act3', kind: 'exit', label: 'Act III — The Descent Begins', x: 50, y: 88, to: 'act3_hub', requireFlag: 'seenAct2Finale' }, { id: 'back9', kind: 'exit', label: 'Return to the World', x: 10, y: 80, to: 'act2_hub' }] },

  // ======================= ACT III: REUNION & ENDGAME =======================
  act3_hub: { id: 'act3_hub', name: 'The Northern Crater', area: 'crater', disc: 3, act: 'Act III', desc: 'Meteor falls; Weapons wake. The party reunites, the Highwind takes to the sky, and the descent into the crater begins.', onEnter: 'ev_act3', hotspots: [{ id: 'huge_materia', kind: 'object', label: 'Huge Materia Hold', x: 22, y: 30, event: 'ev_huge_materia' }, { id: 'to_end', kind: 'exit', label: 'Descend to the Final Battle', x: 50, y: 80, to: 'final_battle', requireFlag: 'hugeMateriaDone' }] },
  final_battle: { id: 'final_battle', name: 'Inside the Northern Crater', area: 'lifestream', disc: 3, act: 'Act III Finale', desc: 'Bizarro·Sephiroth, Safer·Sephiroth, and the thing that wears a silver face. Omnislash decides everything.', onEnter: 'ev_final', hotspots: [{ id: 'rematch', kind: 'object', label: 'Face Sephiroth Again', x: 40, y: 50, event: 'ev_final' }] },
};

// ---------------------------------------------------------------------------
// Story events (dialogue banks and scripted sequences — original prose)
// ---------------------------------------------------------------------------

const STORY_EVENTS = {
  // ---- Act I: Sector 1 ----
  ev_s1_intro: {
    id: 'ev_s1_intro', setFlags: ['metAvalanche'],
    lines: [
      D('Barret', 'Alright, listen up. tonight we hit the Sector 1 Mako Reactor. Biggs and Wedge on the west door, Jessie on the east. Cloud — you\u2019re on point.'),
      D('Cloud', 'Hmph. You\u2019re paying me, so I\u2019ll do the job. Don\u2019t expect conversation.'),
      D('Biggs', 'The plate\u2019s down here, but this reactor is what powers it. We cut the power, we cut Shinra\u2019s purse.'),
      D('Wedge', 'Security\u2019ll come hard and fast. Keep your eyes on the vents.'),
      D('Jessie', 'And Mr. Strife? Try not to look so grumpy. Faces like yours are wasted on this side of the plate.'),
      D('Barret', 'Let\u2019s move. The bomb goes in, the reactor dies, Midgar remembers who AVALANCHE is.'),
    ],
  },
  ev_s1_jessie: {
    id: 'ev_s1_jessie',
    lines: [
      D('Jessie', 'You ever see a reactor from the inside, Cloud? It\u2019s like a cathedral built to worship the planet\u2019s corpse.'),
      D('Jessie', 'I rigged the east gate with an explosive charge. If a Guard Scorpion shows up, aim for the tail — that laser thing is not a toy.'),
    ],
  },
  ev_s1_chest: { id: 'ev_s1_chest', grant: { potion: 2 }, lines: [D('System', 'Found 2 Potions inside the crate.')] },

  // ---- Act I: Sector 1 Reactor ----
  ev_reactor_intro: {
    id: 'ev_reactor_intro',
    lines: [
      D('Cloud', 'The mako here... it\u2019s thick enough to chew. This is what Shinra pulls out of the planet.'),
      D('Barret', 'Save your breath for the fight ahead. Jessie says the place is crawling with security bugs.'),
    ],
  },
  ev_reactor_bomb: {
    id: 'ev_reactor_bomb', setFlags: ['bombPlanted'],
    lines: [
      D('Cloud', 'The bomb is planted. Timer\u2019s running. Something heavy is moving in the dark...'),
      D('Barret', 'Guard Scorpion! Jessie was right — take out that tail before it fires!'),
    ],
    battle: 'guardScorpionFight',
    onWin: { setFlags: ['scorpionDefeated'] },
  },
  ev_reactor_scorpion_win: {
    id: 'ev_reactor_scorpion_win',
    lines: [
      D('Barret', 'The bomb did its work! The reactor\u2019s dying — we have minutes before the plate notices!'),
      D('Cloud', 'Everything\u2019s shaking... the ceiling is coming down!'),
      D('Narrator', 'Above Midgar, a piece of the plate the size of a city begins its long fall toward the slums.'),
    ],
  },

  // ---- Act I: Sector 7 ----
  ev_s7_tifa: {
    id: 'ev_s7_tifa', setFlags: ['metTifa'],
    lines: [
      D('Tifa', 'Cloud...? Is that really you? It\u2019s been years.'),
      D('Cloud', 'Tifa. I... don\u2019t remember half of it. SOLDIER, Nibelheim, things I can\u2019t hold onto.'),
      D('Tifa', 'You came back to Midgar for a reason. Let me guess — you\u2019re working with that mountain of a man now.'),
      D('Barret', 'The kid\u2019s with AVALANCHE, Lockhart. We take down reactors, not small talk.'),
      D('Tifa', 'Then stick close. The Turks are in the city, and they don\u2019t look lost.'),
    ],
  },
  ev_s7_bar: {
    id: 'ev_s7_bar',
    lines: [
      D('Tifa', 'The Sector 5 reactor is next on Shinra\u2019s docket. If AVALANCHE wants to slow them, that\u2019s where you go.'),
      D('Marlene', 'Uncle Barret! You promised you\u2019d be home for dinner!'),
      D('Barret', 'Yeah, yeah, kid. After we save the planet, I promise.'),
    ],
    setFlags: ['metAerithPath'],
  },
  ev_s7_chest: { id: 'ev_s7_chest', grant: { potionPlus: 1, ether: 1 }, lines: [D('System', 'Found a Potion Plus and an Ether in the duffel bag.')] },

  // ---- Act I: Sector 5 / Turks ----
  ev_s5_turks: {
    id: 'ev_s5_turks',
    lines: [
      D('Narrator', 'Deep in the Sector 5 slums, the church bell rings out over the reactor pipes.'),
      D('Tseng', 'Evening. We\u2019re looking for a girl who talks to the planet. You\u2019re in the way.'),
      D('Reno', 'Yo, Strife. Word is you were a SOLDIER. Shame what Sephiroth did to that title.'),
      D('Cloud', '...Whatever you want. Just move.'),
    ],
    battle: 'turksEncounter',
    onLoss: { setFlags: ['fellToChurch'], move: 'sector5_church' },
    // Insurance: if the party somehow wins before the script fires, the
    // church path still opens (Aerith's scene plays on church entry either way).
    onWin: { setFlags: ['fellToChurch'] },
  },

  // ---- Act I: Church / Aerith ----
  ev_church_aerith: {
    id: 'ev_church_aerith', join: 'aerith', setFlags: ['metAerith', 'chasedTurks'],
    lines: [
      D('Aerith', 'Oh! You\u2019re okay! The Turks... they were looking for me. They call me a "wrong number" — like I\u2019m an accident.'),
      D('Aerith', 'I\u2019m not just a flower girl. I can hear the planet. And right now it\u2019s screaming about what\u2019s coming.'),
      D('Tifa', 'If Shinra\u2019s chasing her, she\u2019s worth protecting. Welcome aboard, Aerith.'),
      D('Barret', 'Great. Another set of hands. Try not to slow us down.'),
      D('Aerith', 'The plate above Sector 7... something\u2019s wrong with it. I can feel it. You have to go.'),
    ],
  },

  // ---- Act I: Wall Market ----
  ev_market_intro: {
    id: 'ev_market_intro',
    lines: [
      D('Narrator', 'Wall Market: where the plate\u2019s shadow is longest and Don Corneo\u2019s men collect "taxes" in flesh and Gil.'),
      D('Tifa', 'To get past Corneo\u2019s guards, we need an invitation. And Don Corneo only invites... company.'),
    ],
  },
  ev_market_broker: {
    id: 'ev_market_broker', setFlags: ['corneoAddress'],
    lines: [
      D('Info Broker', 'Don Corneo\u2019s column? Fifty Gil and it\u2019s yours. ...Alright, fine, you look like people who don\u2019t pay twice. The address: the honeybee inn, room 3.'),
      D('Info Broker', 'Bring something pretty, and he\u2019ll talk. Bring nothing, and his goons will do the talking for him.'),
    ],
    cost: { gil: 0 },
  },
  ev_market_costume: {
    id: 'ev_market_costume', grant: { keyItems: ['corneoLetter'] },
    lines: [
      D('Costume Clerk', 'A dress? For Don Corneo? Madam, honey... if you\u2019re going, you\u2019re going to go in the finest thing this market has stitched.'),
      D('Narrator', 'You are outfitted in an outrageous outfit. Tifa privately reserves the right to never speak of this.'),
    ],
  },
  ev_market_chest: { id: 'ev_market_chest', grant: { gil: 300 }, lines: [D('System', 'Found 300 Gil in the lockbox.')] },

  // ---- Act I: Sector 7 Pillar ----
  ev_pillar_collapse: {
    id: 'ev_pillar_collapse',
    lines: [
      D('Narrator', 'The Sector 7 pillar. Above, struts snap like guitar strings. The plate is falling.'),
      D('Aerith', 'I can\u2019t stop it — it\u2019s too heavy, too late. The slums below...'),
      D('Barret', 'Then we make sure nobody\u2019s down there when it lands. MOVE!'),
    ],
  },
  ev_pillar_battle: {
    id: 'ev_pillar_battle',
    lines: [D('Narrator', 'Shinra gunships rake the falling pillar — someone has to keep them off the escape path!')],
    battle: 'pillarDefense',
    onWin: { setFlags: ['plateFallen'], lines: [
      D('Narrator', 'The last gunship peels away. Behind you, the Sector 7 slums vanish under a steel horizon.'),
      D('Tifa', 'The plate... it fell. Hundreds of blocks. Entire streets.'),
      D('Barret', 'And Shinra climbs higher anyway. To the HQ. We\u2019re going up the only way left.'),
    ] },
    // The plate falls no matter what — a defeat must not bar the way to HQ.
    onLoss: { setFlags: ['plateFallen'], lines: [
      D('Narrator', 'The party is dragged clear as the pillar goes — the plate falls regardless. Sector 7 vanishes under a steel horizon. There is only one way now: up.'),
    ] },
  },

  // ---- Act I: Shinra HQ ----
  ev_hq_intro: {
    id: 'ev_hq_intro',
    lines: [
      D('Narrator', 'The executive floor. Rufus Shinra holds court like a emperor on a throne of glass.'),
      D('Rufus', 'So. The bombing brats reach the top floor. Your heroics only prove the plate was expendable.'),
      D('President Shinra', 'Rufus. Enough. These children are a nuisance, not a thesis.'),
      D('Narrator', 'A silver blur moves faster than sight. President Shinra\u2019s body falls before anyone understands what happened.'),
      D('Sephiroth', 'Well. This changes the schedule.'),
      D('Rufus', '...Get them out. Before the cleanup crews arrive. I want the reactor brats DEAD, but not by my hand.'),
    ],
    setFlags: ['presidentDead'],
  },
  ev_hq_redxiii: {
    id: 'ev_hq_redxiii',
    lines: [
      D('Narrator', 'A red-furred beast drops from the rafters, eyes burning with borrowed intelligence.'),
      D('Red XIII', 'You smell of the junkyard and the lifestream. You came for the thing beneath this building.'),
      D('Red XIII', 'I am Nanaki. Last of my kind. If you would see Jenova, you will have to go through me.'),
    ],
    battle: 'redXiiiDuel',
    onWin: { lines: [
      D('Red XIII', '...Your strength is honest. I will walk beside you — not for you, but for the promise I made long ago.'),
      D('Narrator', 'Red XIII joins the party.'),
    ], join: 'redxiii' },
  },
  ev_hq_jenova: {
    id: 'ev_hq_jenova', setFlags: ['jenovaSeen'],
    lines: [
      D('Narrator', 'In the basement, suspended in mako: a thing that was once called Jenova. A being of destruction, worn like a skin.'),
      D('Aerith', 'That\u2019s what Sephiroth is trying to contact. That\u2019s what he IS, in a way — a puppet of its call.'),
      D('Cloud', 'Sephiroth... he burned Nibelheim. He called me "fool". I remember now — I remember the light.'),
    ],
  },

  // ---- Act I finale: Kalm flashback ----
  ev_kalm_flashback: {
    id: 'ev_kalm_flashback', setFlags: ['seenSephirothTruth'],
    lines: [
      D('Cloud', 'Five years ago. Nibelheim. I was afoot soldier, not a SOLDIER — I never made it past the rank. Sephiroth was the hero. I was... the guy carrying his messages.'),
      D('Cloud', 'The reactor exploded. The village burned. And Sephiroth... in the basement... he found Jenova. He said he was the planet\u2019s final gift. He said HE was going to become a god.'),
      D('Tifa', 'Cloud. Your story... it doesn\u2019t add up. You were never in SOLDIER. We both know that.'),
      D('Cloud', 'I know. I... stitched myself together out of pieces that weren\u2019t mine. Mako memories. Sephiroth\u2019s words. My own failure.'),
      D('Barret', 'Planet\u2019s in trouble, and its worst son just got a promotion. Meteor or no meteor — we finish this where it started.'),
      D('Narrator', 'END OF ACT I — MIDGAR. Act II opens with the pursuit across Gaia. (Act II content runs in summary mode; ask the Narrative Director agent for milestone details.)'),
    ],
  },

  // ---- Act II summaries (original condensation) ----
  ev_act2_hub: { id: 'ev_act2_hub', lines: [D('Narrator', 'Beyond the plate: Chocobo Farm and the Midgar Zolom swamp, the Mythril Mine, Junon and the cargo ship, Costa del Sol, Corel and the Gold Saucer, Gongaga, Cosmo Canyon, Nibelheim Mansion, Rocket Town, and occupied Wutai. Visit a location, or ask the agent to trigger its milestone.')] },
  ev_chocobo: { id: 'ev_chocobo', lines: [D('Chocobo Keeper', 'Gold chocobos, bless their feathers. Just don\u2019t go near the swamp — the Midgar Zolom down there considers everything else lunch.')] },
  ev_zolom: { id: 'ev_zolom', lines: [D('Narrator', 'The swamp water erupts — scales the size of doors!')], battle: 'zolomFight', onWin: { grant: { gil: 800 }, lines: [D('System', 'The Midgar Zolom sinks beneath the murk. +800 Gil.')] } },
  ev_junon: { id: 'ev_junon', setFlags: ['seenJunon'], lines: [D('Narrator', 'Junon\u2019s harbor: troop ships, Turks in the customs office, and a cargo vessel bound for Costa del Sol. A certain blond hero stands at the rail, watching the sea.')] },
  ev_corel: { id: 'ev_corel', lines: [D('Narrator', 'The Gold Saucer shines under the desert stars. A puppet cat named Cait Sith offers fortune-telling... and information. (Ask the agent to recruit Cait Sith here.)')] },
  ev_cosmo: { id: 'ev_cosmo', lines: [D('Bugenhagen', 'The stars are the ancestors, and the lifestream is the river they all return to. When the planet calls for its ancient ones, it calls us home.')] },
  ev_nibelheim: { id: 'ev_nibelheim', lines: [D('Narrator', 'In the mansion cellar, behind a sealed door: a man who traded his humanity for power, and the monsters he keeps as payment. (Ask the agent to recruit Vincent Valentine here.)')] },
  ev_rocket: { id: 'ev_rocket', lines: [D('Cid', 'I was going to the stars. Then the planet handed me a fight instead. Fine. But I\u2019m taking the Highwind with me.')] },
  ev_wutai: { id: 'ev_wutai', lines: [D('Yuffie', 'Wutai\u2019s occupied, the materia\u2019s scattered, and I\u2019m the one girl ninja who\u2019s going to get it all back. You\u2019re coming — I need someone to carry the loot.')] },
  ev_temple: { id: 'ev_temple', setFlags: ['blackMateriaPath'], lines: [D('Sephiroth', 'You followed me across the world, Cloud. Now take this — the Black Materia. Call me, and I will come. Or don\u2019t. The planet\u2019s choice to make now.')] },
  ev_forgotten_capital: {
    id: 'ev_forgotten_capital', lines: [
      D('Narrator', 'The Forgotten Capital. Snow falls silently on the only person who ever heard the planet answer.'),
      D('Aerith', 'It\u2019s okay. I\u2019m... I\u2019m not scared. The planet needs me more than it needs me to be scared.'),
      D('Narrator', 'Sephiroth comes for the Black Materia\u2019s key. What he takes from the party cannot be undone.'),
    ],
    battle: 'jenovaLifeFight',
    onWin: { setFlags: ['seenAct2Finale'], lines: [D('Narrator', 'Jenova·LIFE dissolves into the lifestream. But the grief in the room is heavier than any victory.')] },
    onLoss: { setFlags: ['seenAct2Finale'], lines: [D('Narrator', 'The light goes out of the chamber, but not out of her will. The story continues — it always does.')] },
  },

  // ---- Act III summaries ----
  ev_act3: { id: 'ev_act3', lines: [D('Narrator', 'Meteor falls on Midgar\u2019s grave. The Weapons wake beneath the planet\u2019s skin. Tifa and Barret escape Junon\u2019s execution; the Highwind takes to the sky; Cloud lies catatonic in Mideel while the Lifestream mends what it can. The Huge Materia campaign — Fort Condor, Corel, the Underwater Reactor, Rocket Town — ends with Shinra\u2019s house of cards collapsing. (Milestones: ask the agent.)')] },
  ev_huge_materia: {
    id: 'ev_huge_materia', setFlags: ['hugeMateriaDone'],
    lines: [
      D('Cid', 'Every shard of Shinra\u2019s broken promise, loaded and sealed. The Huge Materia campaign ends where it started — in the sky.'),
      D('Tifa', 'Whatever is down there, we face it together. That\u2019s the promise.'),
      D('System', 'The party is ready for the descent. The final road lies open.'),
    ],
  },
  ev_final: { id: 'ev_final', lines: [D('Sephiroth', 'So. The planet\u2019s last defense. Show me what you\u2019ve stitched together, Cloud Strife.')], battle: 'sephirothDuel', onWin: { lines: [D('Narrator', 'Omnislash decides it. The silver wing folds; the lifestream carries them home. The planet exhales. END — a recreation, with love, of a 1997 classic.')] } },
};

// ---------------------------------------------------------------------------
// Lore canon database (original short entries for query_lore_canon)
// ---------------------------------------------------------------------------

const LORE = [
  { id: 'mako', title: 'Mako', keywords: ['mako', 'reactor', 'energy'], text: 'Mako is the solidified lifestream of the planet — Shinra\u2019s fuel, sold by the barrel. Mako Reactors drill into the planet\u2019s skin and drink it; Midgar\u2019s plate hides the wells.' },
  { id: 'lifestream', title: 'Lifestream', keywords: ['lifestream', 'soul', 'river'], text: 'The lifestream is the planet\u2019s memory and spirit: every living thing returns to it when it dies. Cetra like Aerith can hear its voice; Sephiroth wants to rewrite it.' },
  { id: 'shinra', title: 'Shinra Electric Power Company', keywords: ['shinra', 'company', 'president'], text: 'The company that owns Midgar\u2019s plate, its energy, and (officially) its security. President Shinra rules from the top of the HQ; his successor Rufus is colder and brighter.' },
  { id: 'avalanche', title: 'AVALANCHE', keywords: ['avalanche', 'eco', 'terrorist'], text: 'An eco-terrorist cell named for the avalanches of the old war: Barret Wallace, Biggs, Wedge, Jessie — and, for pay, Cloud Strife. They blow up reactors and call it terrorism because peace had no other name.' },
  { id: 'soldier', title: 'SOLDIER', keywords: ['soldier', 'elite', 'sephiroth'], text: 'Shinra\u2019s elite combat branch, injected with mako and monster cells. Second Class troops wear black; First Class officers wear it better. Sephiroth, the hero of Nibelheim, is its legend and its nightmare.' },
  { id: 'turks', title: 'The Turks', keywords: ['turks', 'tseng', 'reno', 'spy'], text: 'Shinra\u2019s covert operations division: Tseng the stoic leader, Reno the electric bat, Elena the lance, and Rude the silent wall. They collect artifacts, girls who hear the planet, and leverage.' },
  { id: 'sephiroth', title: 'Sephiroth', keywords: ['sephiroth', 'one-winged', 'masamune'], text: 'Once the greatest SOLDIER alive; then Jenova\u2019s call rewrote his lineage and he burned Nibelheim to prove it. He seeks the Black Materia to summon Meteor — planeticide as a homecoming.' },
  { id: 'jenova', title: 'Jenova', keywords: ['jenova', 'alien', 'reunion'], text: 'A being of destruction recovered from a meteor 2,000 years ago, called "the thing that came from the sky." Its cells mend bodies and unmake minds; the Reunion believes it is their mother.' },
  { id: 'aerithlore', title: 'Aerith & the Cetra', keywords: ['aerith', 'cetra', 'ancient', 'flower'], text: 'The Cetra were the ancients who spoke with the planet. Aerith, raised in the Sector 5 slums by a dying Cetra woman, is the last of them — and the planet\u2019s clearest voice.' },
  { id: 'materia', title: 'Materia', keywords: ['materia', 'magic', 'orbs'], text: 'Materia are mako solidified into orbs: magic, command, support, independent, and summon types. They level by absorbing AP in battle; linked orbs share what they learn, and support orbs change their neighbors\u2019 behavior.' },
  { id: 'limits', title: 'Limit Breaks', keywords: ['limit', 'break', 'gauge'], text: 'When a fighter is hurt, their Limit gauge fills; at full gauge a signature technique unlocks. Usage and victories raise the Limit level, opening stronger tiers — Cloud\u2019s ceiling is Omnislash.' },
  { id: 'atb', title: 'Active Time Battle', keywords: ['atb', 'battle', 'gauge', 'turn'], text: 'Combat runs on live ATB gauges filled by each combatant\u2019s Dexterity; Haste speeds the fill, Slow halves it, Stop freezes it. Commands resolve the moment a gauge tops out.' },
  { id: 'goldSaucer', title: 'Gold Saucer', keywords: ['gold', 'saucer', 'chocobo', 'race'], text: 'The desert amusement arcology: chocobo racing, battle square, and fortune. Cait Sith, the house cat puppet, works for someone — the question is who.' },
  { id: 'weapons', title: 'Weapons', keywords: ['weapon', 'crater', 'ancient', 'guardian'], text: 'The planet\u2019s immune system: colossal guardians buried in the Northern Crater that wake when the planet is threatened. Shinra tries to weaponize one; the planet would rather use them all.' },
  { id: 'highwind', title: 'The Highwind', keywords: ['highwind', 'airship', 'cid', 'rocket'], text: 'Cid Highwind\u2019s rebuilt Shinra airship, assembled from captured hardware and stubbornness. It carries the party over a world that is running out of time.' },
  { id: 'cloudlore', title: 'Cloud Strife', keywords: ['cloud', 'soldier', 'buster', 'memory'], text: 'A former SOLDIER 1st Class — or a man who believes he was, stitched together from mako-fogged memories and a hero\u2019s lies. His Buster Sword is nearly as tall as he is; his past is heavier.' },
  { id: 'tifaLore', title: 'Tifa Lockhart', keywords: ['tifa', '7th', 'heaven', 'martial'], text: 'Tifa grew up in the Sector 7 slums, trained in the Pureblood martial art, and poured drinks at 7th Heaven while the plate decided everyone\u2019s future. She remembers Cloud as he was.' },
  { id: 'barretLore', title: 'Barret Wallace', keywords: ['barret', 'gun', 'arm', 'dyne'], text: 'Barret lost his arm to Shinra\u2019s progress and his friend Dyne to the same engine. He replaced the arm with a gun and the grief with a mission: blow up the plate, one reactor at a time.' },
  { id: 'midgar', title: 'Midgar & the Plate', keywords: ['midgar', 'plate', 'sector', 'city'], text: 'Midgar is a city on a plate — a continent-sized lid held up by pillars, covering the mako wells and the people who live in the plate\u2019s shadow. Sectors are numbered; hope is not.' },
  { id: 'redXiiiLore', title: 'Red XIII / Nanaki', keywords: ['red', 'nanaki', 'mansion', 'beast'], text: 'Nanaki is the last of his people, raised in the Shinra mansion under the eye of its old master\u2019s son. He carries a 500-year-old promise and a burning desire to be more than a beast.' },
];

// ---------------------------------------------------------------------------
// Shop inventory (by area key)
// ---------------------------------------------------------------------------

const SHOPS = {
  slums: ['potion', 'antidote', 'eyeDrops', 'herbalRemedy'],
  city: ['potion', 'potionPlus', 'antidote', 'tent', 'phoenixDown'],
  church: ['potion', 'ether', 'echoScreen'],
  market: ['potionPlus', 'xPotion', 'tent', 'hyperTent', 'phoenixDown', 'etherPlus', 'grenade'],
  wilds: ['potion', 'tent', 'smokeBomb'],
};

// ---------------------------------------------------------------------------
// Engine logic: state, stats, field, dialogue
// ---------------------------------------------------------------------------

let UID = 1;
function nextUid() { return UID++; }

function charStats(charId, level) {
  const c = CHARACTERS[charId];
  const s = {};
  for (const k of Object.keys(c.base)) {
    const gain = c.growth[k] * (level - 1);
    s[k] = k === 'hp' || k === 'mp' ? Math.round(c.base[k] + gain) : Math.round(c.base[k] + gain);
  }
  return s;
}

function expToNext(level) {
  return Math.round(14 * Math.pow(level, 1.75));
}

function makeCharState(charId, level = 1) {
  const c = CHARACTERS[charId];
  const s = charStats(charId, level);
  const weapon = STARTER_WEAPON[charId];
  return {
    id: charId, level, exp: 0,
    hp: s.hp, mp: s.mp,
    weapon, armor: null,
    slots: { weapon: newSlots(weapon), armor: [] },
    limitGauge: 0,
    row: 'front',
    statuses: {},
  };
}

function newSlots(equipId) {
  const eq = EQUIPMENT[equipId];
  if (!eq) return [];
  const out = [];
  for (const group of eq.slots) for (const _ of group) out.push(null);
  return out;
}

function createGame(seed) {
  const state = {
    v: 1,
    mode: 'field',
    rngSeed: (seed === undefined ? 0x19970907 : seed) >>> 0,
    nodeId: 'midgar_sector1',
    party: ['cloud', 'barret'],
    roster: {},
    gil: 500,
    inventory: { potion: 3 },
    materiaOwned: [],
    keyItems: [],
    flags: {},
    affection: { cloud: 0, barret: 0, tifa: 0, aerith: 0, redxiii: 0, yuffie: 0, caitsith: 0, vincent: 0, cid: 0 },
    settings: { atbMode: 'wait', battleSpeed: 1, window: { r: 30, g: 80, b: 200 } },
    battle: null,
    pendingOnWin: null,
    counters: { battlesWon: 0, kills: 0, limitUses: {}, steps: 0 },
    dialogueHistory: [],
    startedAt: 0,
  };
  for (const id of JOIN_ORDER) state.roster[id] = null;
  state.roster.cloud = makeCharState('cloud');
  state.roster.barret = makeCharState('barret');
  state.ownedEquip = { cloud: ['busterSword'], barret: ['gatlingGun'] };
  // Starter materia: Fire and Cut, per recreation design.
  state.materiaOwned.push({ uid: nextUid(), id: 'fire', level: 1, ap: 0 });
  state.materiaOwned.push({ uid: nextUid(), id: 'cut', level: 1, ap: 0 });
  equipMateriaById(state, 'cloud', 'weapon', 0, state.materiaOwned[0].uid);
  equipMateriaById(state, 'cloud', 'weapon', 1, state.materiaOwned[1].uid);
  return state;
}

function joinCharacter(state, charId) {
  if (state.roster[charId]) return false;
  state.roster[charId] = makeCharState(charId);
  if (!state.ownedEquip) state.ownedEquip = {};
  state.ownedEquip[charId] = [STARTER_WEAPON[charId]];
  if (state.party.length < 3) state.party.push(charId);
  return true;
}

function grantItem(state, itemId, count = 1) {
  if (ITEMS[itemId]) state.inventory[itemId] = (state.inventory[itemId] || 0) + count;
}

function grantMateria(state, materiaId, level = 1) {
  if (!MATERIA[materiaId]) return null;
  const inst = { uid: nextUid(), id: materiaId, level, ap: 0 };
  state.materiaOwned.push(inst);
  return inst;
}

function currentNode(state) {
  return STORY_NODES[state.nodeId] || STORY_NODES.midgar_sector1;
}

function chapterOf(state) {
  const node = currentNode(state);
  return { disc: node.disc, act: node.act };
}

function canEnter(state, hotspot) {
  if (!hotspot.requireFlag) return true;
  return !!state.flags[hotspot.requireFlag];
}

// Run a story event: applies flags/join/grant/cost/move, returns result with
// dialogue lines, notices, and side effects for the client to animate.
function runEvent(state, eventId) {
  const ev = STORY_EVENTS[eventId];
  if (!ev) return { ok: false, error: `unknown event ${eventId}` };
  const result = { ok: true, eventId, dialogue: [], notices: [], battle: null, move: null };
  if (ev.setFlags) for (const f of ev.setFlags) state.flags[f] = true;
  if (ev.join) {
    if (joinCharacter(state, ev.join)) {
      result.notices.push(`${CHARACTERS[ev.join].name} joins the party.`);
      state.affection[ev.join] = (state.affection[ev.join] || 0) + 1;
    }
  }
  if (ev.grant) {
    if (ev.grant.gil) state.gil += ev.grant.gil;
    for (const [itemId, count] of Object.entries(ev.grant)) {
      if (ITEMS[itemId]) grantItem(state, itemId, count);
    }
    if (ev.grant.keyItems) for (const k of ev.grant.keyItems) if (!state.keyItems.includes(k)) state.keyItems.push(k);
    if (ev.grant.materia) for (const m of ev.grant.materia) grantMateria(state, m);
  }
  if (ev.cost && ev.cost.gil) state.gil = Math.max(0, state.gil - ev.cost.gil);
  if (ev.lines) result.dialogue.push(...ev.lines.map((l) => ({ ...l })));
  if (ev.battle) {
    result.battle = startBattle(state, ev.battle);
    const enc = ENCOUNTERS[ev.battle];
    const scripted = !!(enc && enc.scripted === 'turksLoss');
    if (scripted || ev.onWin || ev.onLoss) state.pendingOnWin = { eventId, kind: scripted ? 'loss' : 'win' };
  }
  if (ev.move && !ev.battle) {
    state.nodeId = ev.move;
    result.move = ev.move;
    // Run the destination's entry event so its flags/joins/dialogue apply.
    const enter = enterNode(state, ev.move);
    if (enter && enter.ok) {
      if (enter.dialogue) result.dialogue.push(...enter.dialogue);
      if (enter.notices) result.notices.push(...enter.notices);
    }
  }
  state.dialogueHistory.push(...result.dialogue);
  if (state.dialogueHistory.length > 200) state.dialogueHistory = state.dialogueHistory.slice(-200);
  return result;
}

// Enter a node: run its onEnter auto-event once.
function enterNode(state, nodeId) {
  const node = STORY_NODES[nodeId];
  if (!node) return { ok: false, error: `unknown node ${nodeId}` };
  state.nodeId = nodeId;
  const result = { ok: true, nodeId, dialogue: [], notices: [], battle: null };
  if (node.onEnter && !state.flags[`seen_${node.onEnter}`]) {
    state.flags[`seen_${node.onEnter}`] = true;
    const r = runEvent(state, node.onEnter);
    if (r.ok) {
      result.dialogue.push(...r.dialogue);
      result.notices.push(...r.notices);
      result.battle = r.battle;
    }
  }
  return result;
}

// Field interaction dispatcher used by the panel.
function fieldAction(state, args) {
  const node = currentNode(state);
  const action = args.action;
  if (action === 'move') {
    const target = STORY_NODES[args.nodeId];
    if (!target) return { ok: false, error: 'unknown destination' };
    const hs = { requireFlag: args.requireFlag };
    if (args.requireFlag && !state.flags[args.requireFlag]) {
      return { ok: false, error: 'The way is not open yet.' };
    }
    const r = enterNode(state, args.nodeId);
    state.counters.steps++;
    return r;
  }
  if (action === 'interact') {
    const hs = (node.hotspots || []).find((h) => h.id === args.hotspotId);
    if (!hs) return { ok: false, error: 'nothing happens' };
    if (hs.once && state.flags[`chest_${hs.id}`]) return { ok: false, error: 'The chest is empty.' };
    if (hs.kind === 'save') {
      return { ok: true, save: true, dialogue: [D('System', 'Mako light gathers around you. Progress is recorded.')] };
    }
    if (hs.kind === 'exit') {
      if (hs.requireFlag && !state.flags[hs.requireFlag]) return { ok: false, error: 'That way is barred — for now.' };
      const r = enterNode(state, hs.to);
      return r;
    }
    if (hs.event) {
      if (hs.once) state.flags[`chest_${hs.id}`] = true;
      return runEvent(state, hs.event);
    }
    return { ok: false, error: 'nothing happens' };
  }
  if (action === 'rest') {
    // Inn rest: full heal for Gil.
    const cost = 50 * state.party.length;
    if (state.gil < cost) return { ok: false, error: `Not enough Gil (need ${cost}).` };
    state.gil -= cost;
    for (const id of state.party) {
      const cs = state.roster[id];
      const s = charStats(id, cs.level);
      cs.hp = s.hp; cs.mp = s.mp; cs.statuses = {};
    }
    return { ok: true, dialogue: [D('System', `You rest at an inn (-${cost} Gil). The party is fully restored.`)] };
  }
  if (action === 'shop') {
    const area = node.area;
    const stock = SHOPS[area] || SHOPS.city;
    return { ok: true, shop: stock.map((id) => ({ id, name: ITEMS[id].name, price: ITEMS[id].price, desc: ITEMS[id].desc })) };
  }
  if (action === 'shop_equipment') {
    const charId = args.characterId;
    const list = Object.values(EQUIPMENT).filter((e) => !e.secret && e.price > 0 && (e.type === 'armor' || e.for === charId));
    return { ok: true, shop: list.map((e) => ({ id: e.id, name: e.name, price: e.price, type: e.type, atk: e.atk, def: e.def, mdef: e.mdef, slots: e.slots })) };
  }
  if (action === 'buy') {
    const eq = EQUIPMENT[args.itemId];
    if (eq) {
      const charId = args.characterId || state.party[0];
      if (!state.ownedEquip) state.ownedEquip = {};
      if (!state.ownedEquip[charId]) state.ownedEquip[charId] = [];
      if (state.ownedEquip[charId].includes(args.itemId)) return { ok: false, error: 'Already owned.' };
      if (state.gil < eq.price) return { ok: false, error: 'Not enough Gil.' };
      state.gil -= eq.price;
      state.ownedEquip[charId].push(args.itemId);
      return { ok: true, notices: [`Bought ${eq.name} for ${CHARACTERS[charId].name}.`] };
    }
    const item = ITEMS[args.itemId];
    if (!item) return { ok: false, error: 'unknown item' };
    if (state.gil < item.price) return { ok: false, error: 'Not enough Gil.' };
    state.gil -= item.price;
    grantItem(state, args.itemId, args.count || 1);
    return { ok: true, notices: [`Bought ${item.name}.`] };
  }
  if (action === 'equip') {
    const cs = state.roster[args.characterId];
    if (!cs) return { ok: false, error: 'no such character' };
    const eq = EQUIPMENT[args.equipId];
    if (!eq) return { ok: false, error: 'unknown equipment' };
    if (!state.ownedEquip || !(state.ownedEquip[args.characterId] || []).includes(args.equipId)) {
      return { ok: false, error: 'Not owned.' };
    }
    if (eq.type === 'weapon') {
      if (eq.for && eq.for !== args.characterId) return { ok: false, error: 'Only that character can wield it.' };
      cs.weapon = args.equipId;
      cs.slots.weapon = newSlots(args.equipId);
    } else {
      cs.armor = args.equipId;
      cs.slots.armor = newSlots(args.equipId);
    }
    return { ok: true, notices: [`Equipped ${eq.name}.`] };
  }
  if (action === 'order') {
    const party = args.party;
    if (!Array.isArray(party) || party.length !== state.party.length) return { ok: false, error: 'invalid party order' };
    const set = new Set(state.party);
    for (const id of party) if (!set.has(id)) return { ok: false, error: 'unknown member' };
    state.party = party.slice();
    return { ok: true, notices: ['Party order changed.'] };
  }
  if (action === 'use_item') {
    const item = ITEMS[args.itemId];
    if (!item || !(state.inventory[args.itemId] > 0)) return { ok: false, error: 'no such item' };
    const target = state.roster[args.targetId];
    if (!target) return { ok: false, error: 'no such target' };
    state.inventory[args.itemId]--;
    if (state.inventory[args.itemId] <= 0) delete state.inventory[args.itemId];
    const msgs = [];
    if (item.heal) {
      const s = charStats(args.targetId, target.level);
      target.hp = Math.min(s.hp, target.hp + item.heal);
      msgs.push(`${CHARACTERS[args.targetId].name} recovers.`);
    }
    if (item.mp) {
      const s = charStats(args.targetId, target.level);
      target.mp = Math.min(s.mp, target.mp + item.mp);
      msgs.push(`${CHARACTERS[args.targetId].name} restores MP.`);
    }
    if (item.cure) {
      for (const st of item.cure) delete target.statuses[st];
      msgs.push(`${CHARACTERS[args.targetId].name} is cured.`);
    }
    if (item.revive && target.hp <= 0) {
      const s = charStats(args.targetId, target.level);
      target.hp = Math.round(s.hp * item.revive);
      msgs.push(`${CHARACTERS[args.targetId].name} is revived!`);
    }
    if (item.healAll) {
      for (const id of state.party) {
        const t = state.roster[id];
        const s = charStats(id, t.level);
        t.hp = Math.min(s.hp, t.hp + item.healAll);
      }
      msgs.push('The whole party recovers.');
    }
    return { ok: true, notices: msgs.length ? msgs : [`Used ${item.name}.`] };
  }
  return { ok: false, error: `unknown field action ${action}` };
}

// ---------------------------------------------------------------------------
// Battle engine: ATB gauges, damage formulas, commands, enemy AI
// ---------------------------------------------------------------------------

// ATB tuning: gauge runs 0..100. Fill rate per second scales with Dexterity.
function atbRate(combatant, state) {
  if (hasStatus(combatant, 'stop')) return 0;
  let rate = 12 + statOf(combatant, state, 'dex') * 1.2;
  if (hasStatus(combatant, 'haste')) rate *= 1.5;
  if (hasStatus(combatant, 'slow')) rate *= 0.5;
  return rate;
}

function hasStatus(combatant, id) {
  return !!(combatant.statuses && combatant.statuses[id]);
}

// Unified stat lookup: party members read from roster+equipment, foes from def.
function statOf(combatant, state, key) {
  if (combatant.side === 'party') {
    const cs = state.roster[combatant.charId];
    const base = charStats(combatant.charId, cs.level);
    let v = base[key];
    // Equipment bonuses (armor effects + HP/MP plus materia handled elsewhere).
    const eq = EQUIPMENT[cs.armor];
    if (eq && eq.effect && eq.effect[key]) v += eq.effect[key];
    return v;
  }
  const def = ENEMIES[combatant.defId];
  return def.stats[key] || 0;
}

function maxHpOf(combatant, state) {
  let v = statOf(combatant, state, 'hp');
  if (combatant.side === 'party') {
    const plus = materiaBonus(state, combatant.charId, 'hpPlus');
    v = Math.round(v * (1 + 0.1 * plus));
  }
  return v;
}

function maxMpOf(combatant, state) {
  let v = statOf(combatant, state, 'mp');
  if (combatant.side === 'party') {
    const plus = materiaBonus(state, combatant.charId, 'mpPlus');
    v = Math.round(v * (1 + 0.1 * plus));
  }
  return v;
}

function attackPowerOf(combatant, state) {
  if (combatant.side === 'party') {
    const cs = state.roster[combatant.charId];
    const wep = EQUIPMENT[cs.weapon];
    return statOf(combatant, state, 'str') + (wep ? wep.atk : 0);
  }
  return statOf(combatant, state, 'str');
}

// Elemental multiplier for an element against a foe definition.
function elementMod(def, element) {
  if (!element || element === 'none') return 1;
  if (def.absorb && def.absorb[element]) return -1; // negative => heals foe
  if (def.weak && def.weak[element]) return def.weak[element];
  if (def.resist && def.resist[element]) return def.resist[element];
  return 1;
}

function variance(state) {
  return rf(state, 0.9, 1.1);
}

// Core physical damage formula (row placement, defense, crit, weakness).
function physicalDamage(state, attacker, defender, power = 1) {
  const atk = attackPowerOf(attacker, state) * power;
  const defStat = statOf(defender, state, 'def') * (hasStatus(defender, 'defendo') ? 1.5 : 1);
  let dmg = atk - defStat * 0.5;
  dmg *= variance(state);
  // Row: attacking from the back row halves physical damage dealt; a back-row
  // defender takes 75% (recreation adjustment so row placement always matters).
  if (attacker.side === 'party' && attacker.row === 'back') dmg *= 0.5;
  if (defender.side === 'party' && defender.row === 'back') dmg *= 0.75;
  // Critical hit: luck-based, doubles damage.
  const critRate = statOf(attacker, state, 'lck');
  const crit = chance(state, critRate);
  if (crit) dmg *= 2;
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

// Core magic damage / heal formula.
function magicPower(state, caster, target, spell) {
  const mag = statOf(caster, state, 'mag');
  const base = mag * (spell.power || 1) * (1 + (caster.side === 'party' ? state.roster[caster.charId].level * 0.05 : 0));
  if (spell.healPower) {
    return { heal: Math.round(base * spell.healPower * variance(state)) };
  }
  const mdef = statOf(target, state, 'mdef');
  let dmg = base * (1 - mdef / (mdef + 60));
  dmg *= variance(state);
  const em = elementMod(ENEMIES[target.defId] || { weak: {}, resist: {}, absorb: {} }, spell.element);
  if (em < 0) return { absorb: true, amount: Math.round(Math.abs(dmg)) };
  dmg *= em;
  return { dmg: Math.max(1, Math.round(dmg)), weak: em > 1, resist: em < 1 };
}

function startBattle(state, encounterId) {
  const enc = ENCOUNTERS[encounterId];
  if (!enc) return { ok: false, error: `unknown encounter ${encounterId}` };
  const party = state.party.map((charId, i) => {
    const cs = state.roster[charId];
    return {
      side: 'party', slot: i, charId,
      hp: cs.hp, mp: cs.mp,
      atb: rf(state, 10, 40),
      statuses: { ...cs.statuses },
      row: cs.row,
      defending: false,
      ready: false,
    };
  });
  const foes = enc.foes.map((defId, i) => {
    const def = ENEMIES[defId];
    return {
      side: 'foe', slot: i, defId,
      hp: def.stats.hp, maxHp: def.stats.hp,
      atb: rf(state, 5, 30),
      statuses: {},
      part: def.part ? { ...def.part, hp: def.part.hp, maxHp: def.part.hp } : null,
      charged: false,
      phase: 1,
      ready: false,
      dead: false,
    };
  });
  state.battle = {
    encounterId, bg: enc.bg || 'wilds', intro: enc.intro || '',
    round: 1, party, foes,
    awaitingSlot: null,
    events: [],
    result: null,
    scriptedLoss: !!(enc.scripted === 'turksLoss'),
    lossTimer: 0,
    fleeing: false,
  };
  state.mode = 'battle';
  return { ok: true, encounterId, intro: enc.intro, foes: foes.map((f) => ({ slot: f.slot, defId: f.defId, name: ENEMIES[f.defId].name, hp: f.hp, maxHp: f.maxHp })) };
}

function aliveFoes(battle) {
  return battle.foes.filter((f) => f.hp > 0 && !f.dead);
}
function aliveParty(battle) {
  return battle.party.filter((p) => p.hp > 0);
}

function pushEvent(battle, ev) {
  battle.events.push(ev);
  if (battle.events.length > 60) battle.events.splice(0, battle.events.length - 60);
}

// Apply damage to a foe, handling parts, absorb, weakness notice, death.
function damageFoe(state, battle, foe, dmg, opts = {}) {
  if (foe.hp <= 0) return 0;
  // Guard Scorpion tail: damage can be redirected to the tail part.
  if (foe.part && foe.part.hp > 0 && opts.hitPart === 'tail') {
    foe.part.hp -= dmg;
    pushEvent(battle, { type: 'damage', target: `foe${foe.slot}`, part: 'tail', amount: dmg, crit: !!opts.crit });
    if (foe.part.hp <= 0) {
      foe.part.hp = 0;
      foe.charged = false;
      pushEvent(battle, { type: 'notice', text: `${ENEMIES[foe.defId].name}'s tail is destroyed — the laser sputters and dies!` });
      // Stun: skip its next action by draining its gauge.
      foe.atb = 0;
      state.counters.kills++;
    }
    return dmg;
  }
  foe.hp = Math.max(0, foe.hp - dmg);
  pushEvent(battle, { type: 'damage', target: `foe${foe.slot}`, amount: dmg, crit: !!opts.crit, weak: !!opts.weak, resist: !!opts.resist });
  if (foe.hp <= 0) {
    foe.dead = true;
    state.counters.kills++;
    pushEvent(battle, { type: 'defeat', target: `foe${foe.slot}`, name: ENEMIES[foe.defId].name });
  }
  return dmg;
}

function damagePartyMember(state, battle, member, dmg, opts = {}) {
  if (member.hp <= 0) return 0;
  // Cover: independent 'cover' materia chance to take the blow instead.
  if (!opts.noCover && member.side === 'party') {
    const coverLvl = materiaBonus(state, member.charId, 'cover');
    if (coverLvl > 0 && chance(state, 20 * coverLvl)) {
      const ally = aliveParty(battle).find((p) => p.slot !== member.slot && p.hp > 0);
      if (ally) {
        pushEvent(battle, { type: 'cover', from: `party${member.slot}`, to: `party${ally.slot}` });
        return damagePartyMember(state, battle, ally, dmg, { ...opts, noCover: true });
      }
    }
  }
  if (hasStatus(member, 'defendo')) dmg = Math.max(1, Math.round(dmg * 0.5));
  member.hp = Math.max(0, member.hp - dmg);
  pushEvent(battle, { type: 'damage', target: `party${member.slot}`, amount: dmg, crit: !!opts.crit });
  // Limit gauge: fills proportional to HP lost relative to Max HP.
  const maxHp = maxHpOf(member, state);
  const gain = Math.min(25, Math.round((dmg / maxHp) * 100 * 0.8) + 1);
  member.limitGauge = Math.min(100, (member.limitGauge || 0) + gain);
  // Counter Attack: independent materia chance to strike back.
  if (opts.physical) {
    const counterLvl = materiaBonus(state, member.charId, 'counterAttack');
    if (counterLvl > 0 && member.hp > 0 && chance(state, 15 * counterLvl)) {
      pushEvent(battle, { type: 'notice', text: `${CHARACTERS[member.charId].name} counters!` });
      const src = battle.foes.find((f) => f.slot === opts.sourceSlot);
      if (src && src.hp > 0) {
        const fakeAttacker = { side: 'party', charId: member.charId, row: member.row };
        const r = physicalDamage(state, fakeAttacker, src, 1);
        damageFoe(state, battle, src, r.dmg, { crit: r.crit });
      }
    }
  }
  if (member.hp <= 0) {
    member.statuses = { ...member.statuses, dead: 1 };
    pushEvent(battle, { type: 'ko', target: `party${member.slot}`, name: CHARACTERS[member.charId].name });
  }
  return dmg;
}

// Enemy AI: pick a weighted action, honoring conditions and the scorpion script.
function enemyAct(state, battle, foe) {
  const def = ENEMIES[foe.defId];
  // Guard Scorpion special script.
  if (def.scripted === 'guardScorpion') {
    if (foe.charged) {
      foe.charged = false;
      const target = pick(state, aliveParty(battle));
      if (target) {
        pushEvent(battle, { type: 'action', actor: `foe${foe.slot}`, name: 'Tail Laser', text: `${def.name} fires the tail laser!` });
        const fake = { side: 'foe', defId: foe.defId };
        const base = statOf(fake, state, 'mag') * 3;
        const dmg = Math.max(1, Math.round(base * variance(state) * (hasStatus(target, 'defendo') ? 0.35 : 1)));
        damagePartyMember(state, battle, target, dmg, {});
      }
      return;
    }
    const tailAlive = foe.part && foe.part.hp > 0;
    const candidates = def.actions.filter((a) => {
      if (a.condition === 'tailIntact') return tailAlive && foe.hp > foe.maxHp * 0.35;
      if (a.condition === 'hpBelow50') return foe.hp < foe.maxHp * 0.5;
      return a.weight > 0;
    });
    // Sometimes charge the laser instead of attacking.
    if (tailAlive && foe.hp > foe.maxHp * 0.35 && chance(state, 35)) {
      foe.charged = true;
      pushEvent(battle, { type: 'action', actor: `foe${foe.slot}`, name: 'Tail Laser Charge', text: `${def.name} whines — the tail laser is charging! Strike the tail or Defend!` });
      return;
    }
    const action = weightedPick(state, candidates);
    executeFoeAction(state, battle, foe, action);
    return;
  }
  const candidates = def.actions.filter((a) => {
    if (!a.condition) return true;
    if (a.condition === 'hpBelow50') return foe.hp < foe.maxHp * 0.5;
    if (a.condition === 'hpBelow30') return foe.hp < foe.maxHp * 0.3;
    if (a.condition === 'hpBelow40') return foe.hp < foe.maxHp * 0.4;
    if (a.condition === 'phase2') return foe.phase >= 2;
    return true;
  });
  executeFoeAction(state, battle, foe, weightedPick(state, candidates));
}

function weightedPick(state, actions) {
  const total = actions.reduce((s, a) => s + (a.weight || 1), 0);
  let roll = rng(state)() * total;
  for (const a of actions) {
    roll -= (a.weight || 1);
    if (roll <= 0) return a;
  }
  return actions[actions.length - 1];
}

function executeFoeAction(state, battle, foe, action) {
  const def = ENEMIES[foe.defId];
  pushEvent(battle, { type: 'action', actor: `foe${foe.slot}`, name: action.name, text: `${def.name} uses ${action.name}!` });
  const targets = aliveParty(battle);
  if (!targets.length) return;
  const target = pick(state, targets);
  if (action.kind === 'attack') {
    const hits = action.hits || 1;
    for (let i = 0; i < hits; i++) {
      if (target.hp <= 0) break;
      const r = physicalDamage(state, { side: 'foe', defId: foe.defId }, target, action.power);
      damagePartyMember(state, battle, target, r.dmg, { physical: true, crit: r.crit, sourceSlot: foe.slot });
      if (action.status && chance(state, action.statusChance || 30)) {
        target.statuses = { ...target.statuses, [action.status]: 1 };
        pushEvent(battle, { type: 'status', target: `party${target.slot}`, status: action.status });
      }
    }
  } else if (action.kind === 'magic') {
    const fake = { side: 'foe', defId: foe.defId };
    const r = magicPower(state, fake, target, { power: action.power, element: action.element });
    if (r.dmg) damagePartyMember(state, battle, target, r.dmg, {});
    if (action.status && chance(state, action.statusChance || 25)) {
      target.statuses = { ...target.statuses, [action.status]: 1 };
      pushEvent(battle, { type: 'status', target: `party${target.slot}`, status: action.status });
    }
  }
}

// Phase transitions for multi-phase bosses.
function checkPhases(state, battle) {
  for (const foe of battle.foes) {
    const def = ENEMIES[foe.defId];
    if (def.phases >= 2 && foe.phase === 1 && foe.hp > 0 && foe.hp < foe.maxHp * 0.5) {
      foe.phase = 2;
      pushEvent(battle, { type: 'notice', text: `${def.name} convulses — it changes!` });
    }
  }
}

// ---------------------------------------------------------------------------
// Materia: equipping, linking, AP growth
// ---------------------------------------------------------------------------

function equippedMateria(state, charId) {
  const cs = state.roster[charId];
  if (!cs) return [];
  const out = [];
  for (const where of ['weapon', 'armor']) {
    const slots = cs.slots[where] || [];
    slots.forEach((uid, i) => {
      if (uid) {
        const inst = state.materiaOwned.find((m) => m.uid === uid);
        if (inst) out.push({ where, slot: i, inst });
      }
    });
  }
  return out;
}

function slotGroupOf(state, charId, where, slot) {
  // Effective link groups: equipment-declared groups plus player toggles.
  const cs = state.roster[charId];
  const eq = EQUIPMENT[where === 'weapon' ? cs.weapon : cs.armor];
  if (!eq) return [slot];
  const groups = eq.slots.map((g) => g.slice());
  const toggles = (state.linkToggles && state.linkToggles[charId] && state.linkToggles[charId][where]) || {};
  // Player can link two adjacent unlinked slots when the gear allows it.
  for (const key of Object.keys(toggles)) {
    if (!toggles[key]) continue;
    const [a, b] = key.split('-').map(Number);
    const gi = groups.findIndex((g) => g.includes(a));
    const gj = groups.findIndex((g) => g.includes(b));
    if (gi >= 0 && gj >= 0 && gi !== gj) {
      groups[gi] = groups[gi].concat(groups[gj]);
      groups.splice(gj, 1);
    }
  }
  for (const g of groups) if (g.includes(slot)) return g;
  return [slot];
}

function equipMateriaById(state, charId, where, slot, uid) {
  const cs = state.roster[charId];
  if (!cs) return { ok: false, error: 'no such character' };
  const inst = state.materiaOwned.find((m) => m.uid === uid);
  if (!inst) return { ok: false, error: 'no such materia' };
  const def = MATERIA[inst.id];
  if (!def) return { ok: false, error: 'unknown materia' };
  if (def.category === 'independent' && where === 'weapon' && slot === 1) {
    // Independent materia cannot be linked; allow only single slots.
  }
  // Unequip whatever was there.
  const prev = cs.slots[where][slot];
  if (prev) { /* it returns to inventory automatically (owned list) */ }
  cs.slots[where][slot] = uid;
  return { ok: true };
}

function unequipMateria(state, charId, where, slot) {
  const cs = state.roster[charId];
  if (!cs) return { ok: false, error: 'no such character' };
  cs.slots[where][slot] = null;
  return { ok: true };
}

function toggleLink(state, charId, where, a, b) {
  if (!state.linkToggles) state.linkToggles = {};
  if (!state.linkToggles[charId]) state.linkToggles[charId] = {};
  if (!state.linkToggles[charId][where]) state.linkToggles[charId][where] = {};
  const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
  state.linkToggles[charId][where][key] = !state.linkToggles[charId][where][key];
  return { ok: true, linked: !!state.linkToggles[charId][where][key] };
}

// Sum levels of an independent/support materia equipped anywhere on a char.
function materiaBonus(state, charId, materiaId) {
  let lvl = 0;
  for (const { inst } of equippedMateria(state, charId)) {
    if (inst.id === materiaId) lvl = Math.max(lvl, inst.level);
  }
  return lvl;
}

// Support neighbors of the active materia within its link group.
function supportOf(state, charId, where, slot, materiaId) {
  const group = slotGroupOf(state, charId, where, slot).filter((s) => s !== slot);
  const out = [];
  const cs = state.roster[charId];
  for (const s of group) {
    const uid = cs.slots[where][s];
    if (!uid) continue;
    const inst = state.materiaOwned.find((m) => m.uid === uid);
    if (inst && MATERIA[inst.id] && MATERIA[inst.id].category === 'support') out.push(inst);
  }
  return out;
}

function addApToMateria(state, inst, amount) {
  if (inst.level >= MATERIA_MAX_LEVEL) return { leveled: false, spawned: false };
  inst.ap += amount;
  let leveled = false;
  while (inst.level < MATERIA_MAX_LEVEL && inst.ap >= MATERIA_AP_CURVE[inst.level]) {
    inst.level++;
    leveled = true;
  }
  let spawned = false;
  if (inst.level >= MATERIA_MAX_LEVEL) {
    // MASTER reached: any surplus AP spawns a fresh level-1 copy.
    spawned = true;
    const copy = { uid: nextUid(), id: inst.id, level: 1, ap: 0 };
    state.materiaOwned.push(copy);
  }
  return { leveled, spawned };
}

// Distribute battle AP to every equipped materia of living party members.
function distributeAp(state, apTotal) {
  const notices = [];
  for (const charId of state.party) {
    const cs = state.roster[charId];
    if (!cs || cs.hp <= 0) continue;
    for (const { where, slot, inst } of equippedMateria(state, charId)) {
      const eqId = where === 'weapon' ? cs.weapon : cs.armor;
      const eq = EQUIPMENT[eqId];
      const rate = GROWTH_RATE[eq ? eq.growth : 'normal'] ?? 1;
      let amount = Math.round(apTotal * rate);
      // Linked group bonus: +25% when the materia sits in a multi-slot group.
      const group = slotGroupOf(state, charId, where, slot);
      if (group.length > 1) amount = Math.round(amount * 1.25);
      if (amount <= 0) continue;
      const before = inst.level;
      const r = addApToMateria(state, inst, amount);
      if (r.leveled) notices.push(`${MATERIA[inst.id].name} grew to Lv.${inst.level}${inst.level >= MATERIA_MAX_LEVEL ? ' — MASTER!' : ''}`);
      if (r.spawned) notices.push(`A fresh Lv.1 ${MATERIA[inst.id].name} crystallized from the mastered orb.`);
    }
  }
  return notices;
}

// ---------------------------------------------------------------------------
// Limit Breaks
// ---------------------------------------------------------------------------

function limitLevelOf(state, charId) {
  const st = state.counters.limitUses[charId] || { uses: 0, kills: 0 };
  return Math.min(4, 1 + Math.floor(st.uses / 12) + Math.floor(st.kills / 20));
}

function availableLimits(state, charId) {
  const lvl = limitLevelOf(state, charId);
  return CHARACTERS[charId].limits.filter((l) => l.level <= lvl);
}

// Resolve a limit break; returns events pushed into the battle.
function resolveLimit(state, battle, member, limit) {
  const charId = member.charId;
  const name = CHARACTERS[charId].name;
  member.limitGauge = 0;
  const st = state.counters.limitUses[charId] || { uses: 0, kills: 0 };
  st.uses++;
  state.counters.limitUses[charId] = st;
  pushEvent(battle, { type: 'limit', actor: `party${member.slot}`, name: limit.name, text: `${name} unleashes ${limit.name}!` });
  const targets = () => aliveFoes(battle);
  const physical = (power, hits, label) => {
    for (let i = 0; i < hits; i++) {
      const ts = targets();
      if (!ts.length) break;
      const t = pick(state, ts);
      const r = physicalDamage(state, member, t, power);
      damageFoe(state, battle, t, r.dmg, { crit: r.crit });
      pushEvent(battle, { type: 'notice', text: `${label} hit ${ENEMIES[t.defId].name} for ${r.dmg}!` });
    }
  };
  switch (limit.kind) {
    case 'attack':
      physical(limit.power, limit.hits || 1, limit.name);
      break;
    case 'magic': {
      const spell = { power: limit.power, element: limit.element || 'none' };
      for (const t of targets()) {
        const r = magicPower(state, member, t, spell);
        if (r.dmg) damageFoe(state, battle, t, r.dmg, { weak: r.weak });
      }
      break;
    }
    case 'magicall': {
      const spell = { power: limit.power, element: limit.element || 'none' };
      for (const t of targets()) {
        const r = magicPower(state, member, t, spell);
        if (r.dmg) damageFoe(state, battle, t, r.dmg, { weak: r.weak });
      }
      break;
    }
    case 'reel': {
      // Tifa: each hit rolls a tier multiplier from the reel.
      for (let i = 0; i < limit.hits; i++) {
        const ts = targets();
        if (!ts.length) break;
        const t = pick(state, ts);
        const tier = limit.tiers[ri(state, 0, limit.tiers.length - 1)];
        const r = physicalDamage(state, member, t, tier);
        damageFoe(state, battle, t, r.dmg, { crit: r.crit });
        pushEvent(battle, { type: 'notice', text: `The reel stops on ${tier.toFixed(1)}x — ${r.dmg} damage!` });
      }
      break;
    }
    case 'dice': {
      for (let i = 0; i < limit.hits; i++) {
        const face = ri(state, 1, limit.faces);
        const ts = targets();
        if (!ts.length) break;
        const t = pick(state, ts);
        const dmg = Math.round(face * 8 + statOf(member, state, 'lck'));
        damageFoe(state, battle, t, dmg, {});
        pushEvent(battle, { type: 'notice', text: `Dice roll ${face}! ${dmg} damage.` });
      }
      break;
    }
    case 'slots': {
      const symbols = ['7', 'BAR', 'CHOCO', '×'];
      const rolls = [];
      for (let i = 0; i < limit.reels; i++) rolls.push(pick(state, symbols));
      const sev = rolls.filter((s) => s === rolls[0]).length;
      const mult = sev === limit.reels ? 6 : sev === 2 ? 2.5 : 0.8;
      for (const t of targets()) {
        const dmg = Math.round((statOf(member, state, 'mag') + 20) * mult);
        damageFoe(state, battle, t, dmg, {});
      }
      pushEvent(battle, { type: 'notice', text: `Slots: ${rolls.join(' ')} — ${mult}x!` });
      break;
    }
    case 'heal': {
      const heal = Math.round(statOf(member, state, 'mag') * 3 * limit.power);
      member.hp = Math.min(maxHpOf(member, state), member.hp + heal);
      pushEvent(battle, { type: 'heal', target: `party${member.slot}`, amount: heal });
      break;
    }
    case 'healall': {
      for (const p of aliveParty(battle)) {
        const heal = Math.round(statOf(member, state, 'mag') * 2 * limit.power);
        p.hp = Math.min(maxHpOf(p, state), p.hp + heal);
        pushEvent(battle, { type: 'heal', target: `party${p.slot}`, amount: heal });
      }
      break;
    }
    case 'healallplus': {
      for (const p of battle.party) {
        if (p.hp <= 0) { p.hp = Math.round(maxHpOf(p, state) * limit.power); p.statuses = {}; pushEvent(battle, { type: 'revive', target: `party${p.slot}` }); }
        else { p.hp = maxHpOf(p, state); pushEvent(battle, { type: 'heal', target: `party${p.slot}`, amount: p.hp }); }
      }
      break;
    }
    case 'revive': {
      const down = battle.party.find((p) => p.hp <= 0);
      if (down) {
        down.hp = Math.round(maxHpOf(down, state) * (limit.power || 0.5));
        down.statuses = {};
        pushEvent(battle, { type: 'revive', target: `party${down.slot}` });
      }
      break;
    }
    case 'barrierall': {
      for (const p of aliveParty(battle)) { p.statuses = { ...p.statuses, defendo: 3 }; pushEvent(battle, { type: 'status', target: `party${p.slot}`, status: 'defendo' }); }
      break;
    }
    case 'status': {
      const ts = targets();
      if (ts.length) {
        const t = ts[0];
        t.statuses = { ...t.statuses, [limit.status]: 1 };
        pushEvent(battle, { type: 'status', target: `foe${t.slot}`, status: limit.status });
      }
      break;
    }
    case 'haste': {
      for (const p of aliveParty(battle)) { p.statuses = { ...p.statuses, haste: 5 }; pushEvent(battle, { type: 'status', target: `party${p.slot}`, status: 'haste' }); }
      break;
    }
    case 'drain': {
      const ts = targets();
      if (ts.length) {
        const t = ts[0];
        const r = physicalDamage(state, member, t, limit.power);
        damageFoe(state, battle, t, r.dmg, {});
        member.hp = Math.min(maxHpOf(member, state), member.hp + Math.round(r.dmg * 0.5));
        pushEvent(battle, { type: 'heal', target: `party${member.slot}`, amount: Math.round(r.dmg * 0.5) });
      }
      break;
    }
    case 'transform': {
      // Vincent: temporary power surge — next attacks boosted via status.
      member.statuses = { ...member.statuses, basic: 3 };
      const ts = targets();
      for (const t of ts) {
        const dmg = Math.round(statOf(member, state, 'str') * limit.power * variance(state));
        damageFoe(state, battle, t, dmg, {});
      }
      pushEvent(battle, { type: 'notice', text: `${name} transforms — ${limit.form}!` });
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Command resolution (party input)
// ---------------------------------------------------------------------------

function findMateriaForCommand(state, charId, commandId) {
  for (const { where, slot, inst } of equippedMateria(state, charId)) {
    if (inst.id === commandId) return { where, slot, inst };
  }
  return null;
}

function commandList(state, charId) {
  const cs = state.roster[charId];
  const out = [{ id: 'attack', label: 'Attack', kind: 'attack' }];
  for (const { inst } of equippedMateria(state, charId)) {
    const def = MATERIA[inst.id];
    if (def.category === 'magic') out.push({ id: inst.id, label: def.name, kind: 'magic', mp: def.mp, level: inst.level });
    else if (def.category === 'command') out.push({ id: inst.id, label: def.name, kind: 'command', level: inst.level });
    else if (def.category === 'summon') out.push({ id: inst.id, label: def.name, kind: 'summon', mp: def.mp, level: inst.level });
  }
  const limits = availableLimits(state, charId).filter((l) => l.level <= limitLevelOf(state, charId));
  if (limits.length) out.push({ id: '__limit', label: 'Limit', kind: 'limit', options: limits.map((l) => l.id) });
  out.push({ id: 'item', label: 'Item', kind: 'item' });
  out.push({ id: 'defend', label: 'Defend', kind: 'defend' });
  out.push({ id: 'row', label: 'Row', kind: 'row' });
  return out;
}

function submitCommand(state, args) {
  const battle = state.battle;
  if (!battle || battle.result) return { ok: false, error: 'no active battle' };
  const slot = args.slot;
  const member = battle.party.find((p) => p.slot === slot);
  if (!member || member.hp <= 0) return { ok: false, error: 'invalid actor' };
  if (!member.ready && battle.awaitingSlot !== slot) return { ok: false, error: 'that character is not ready yet' };
  const cmd = args.command;
  const params = args.params || {};
  const events = [];
  const charId = member.charId;
  const name = CHARACTERS[charId].name;

  const finishTurn = () => {
    member.ready = false;
    member.atb = 0;
    member.defending = false;
    if (battle.awaitingSlot === slot) battle.awaitingSlot = null;
    // Write back live hp/mp/row to the roster.
    const cs = state.roster[charId];
    cs.hp = member.hp; cs.mp = member.mp; cs.row = member.row;
    cs.statuses = { ...member.statuses };
  };

  if (cmd === 'attack') {
    const ts = aliveFoes(battle);
    if (!ts.length) return { ok: false, error: 'no foes left' };
    const t = ts.find((f) => f.slot === params.target) || ts[0];
    pushEvent(battle, { type: 'action', actor: `party${slot}`, name: 'Attack', text: `${name} attacks ${ENEMIES[t.defId].name}!` });
    const r = physicalDamage(state, member, t, 1);
    const dealt = damageFoe(state, battle, t, r.dmg, { crit: r.crit });
    // Support: hpAbsorb / mpAbsorb on linked attack materia.
    const cut = findMateriaForCommand(state, charId, 'cut') || { where: 'weapon', slot: 0 };
    const sup = supportOf(state, charId, cut.where, cut.slot, 'cut');
    if (sup.some((s) => s.id === 'hpAbsorb')) {
      const heal = Math.round(dealt * 0.25);
      member.hp = Math.min(maxHpOf(member, state), member.hp + heal);
      pushEvent(battle, { type: 'heal', target: `party${slot}`, amount: heal });
    }
    if (sup.some((s) => s.id === 'addedEffect') && chance(state, 30)) {
      t.statuses = { ...t.statuses, poison: 1 };
      pushEvent(battle, { type: 'status', target: `foe${t.slot}`, status: 'poison' });
    }
    // All support: hit every foe.
    if (sup.some((s) => s.id === 'all')) {
      for (const other of aliveFoes(battle).filter((f) => f.slot !== t.slot)) {
        const r2 = physicalDamage(state, member, other, 0.7);
        damageFoe(state, battle, other, r2.dmg, {});
      }
    }
  } else if (cmd === 'defend') {
    member.statuses = { ...member.statuses, defendo: 2 };
    pushEvent(battle, { type: 'action', actor: `party${slot}`, name: 'Defend', text: `${name} takes a defensive stance.` });
  } else if (cmd === 'row') {
    member.row = member.row === 'front' ? 'back' : 'front';
    pushEvent(battle, { type: 'row', target: `party${slot}`, row: member.row });
  } else if (cmd === 'flee') {
    const enc = ENCOUNTERS[battle.encounterId];
    if (enc.boss) return { ok: false, error: 'You cannot flee a boss!' };
    if (enc.scripted === 'turksLoss') return { ok: false, error: 'There is no escape from this fight!' };
    const rate = 40 + statOf(member, state, 'dex') * 2;
    if (params.smokeBomb && state.inventory.smokeBomb > 0) {
      state.inventory.smokeBomb--;
      battle.result = 'flee';
      pushEvent(battle, { type: 'notice', text: 'Smoke bomb! The party escapes!' });
    } else if (chance(state, rate)) {
      battle.result = 'flee';
      pushEvent(battle, { type: 'notice', text: 'The party breaks away!' });
    } else {
      pushEvent(battle, { type: 'notice', text: 'Couldn\u2019t escape!' });
    }
  } else if (cmd === 'item') {
    const itemId = params.itemId;
    const item = ITEMS[itemId];
    if (!item || !(state.inventory[itemId] > 0)) return { ok: false, error: 'no such item' };
    state.inventory[itemId]--;
    if (state.inventory[itemId] <= 0) delete state.inventory[itemId];
    pushEvent(battle, { type: 'action', actor: `party${slot}`, name: item.name, text: `${name} uses ${item.name}!` });
    if (item.heal) {
      const t = battle.party.find((p) => p.slot === params.target) || member;
      t.hp = Math.min(maxHpOf(t, state), t.hp + item.heal);
      pushEvent(battle, { type: 'heal', target: `party${t.slot}`, amount: item.heal });
    }
    if (item.mp) {
      const t = battle.party.find((p) => p.slot === params.target) || member;
      t.mp = Math.min(maxMpOf(t, state), t.mp + item.mp);
      pushEvent(battle, { type: 'notice', text: `${CHARACTERS[t.charId].name} recovers ${item.mp} MP.` });
    }
    if (item.healAll) {
      for (const p of aliveParty(battle)) { p.hp = Math.min(maxHpOf(p, state), p.hp + item.healAll); pushEvent(battle, { type: 'heal', target: `party${p.slot}`, amount: item.healAll }); }
    }
    if (item.revive) {
      const t = battle.party.find((p) => p.hp <= 0);
      if (t) { t.hp = Math.round(maxHpOf(t, state) * item.revive); t.statuses = {}; pushEvent(battle, { type: 'revive', target: `party${t.slot}` }); }
    }
    if (item.cure) {
      const t = battle.party.find((p) => p.slot === params.target) || member;
      for (const s of item.cure) delete t.statuses[s];
      pushEvent(battle, { type: 'notice', text: `${CHARACTERS[t.charId].name} is cured.` });
    }
    if (item.damageAll) {
      for (const f of aliveFoes(battle)) damageFoe(state, battle, f, item.damageAll, {});
    }
    if (item.flee) {
      const enc = ENCOUNTERS[battle.encounterId];
      if (enc && enc.scripted === 'turksLoss') return { ok: false, error: 'There is no escape from this fight!' };
      battle.result = 'flee'; pushEvent(battle, { type: 'notice', text: 'The party escapes!' });
    }
  } else if (cmd === '__limit') {
    const limitId = params.limitId;
    const limit = availableLimits(state, charId).find((l) => l.id === limitId);
    if (!limit) return { ok: false, error: 'limit not available' };
    if (member.limitGauge < 100) return { ok: false, error: 'Limit gauge not full' };
    resolveLimit(state, battle, member, limit);
  } else {
    // Materia-driven commands: magic / command / summon.
    const found = findMateriaForCommand(state, charId, cmd);
    if (!found) return { ok: false, error: 'materia not equipped' };
    const def = MATERIA[cmd];
    const inst = found.inst;
    if (def.category === 'magic') {
      if (hasStatus(member, 'silence')) return { ok: false, error: 'Silenced!' };
      const cost = Math.max(0, def.mp - (inst.level - 1));
      if (member.mp < cost) return { ok: false, error: 'Not enough MP' };
      member.mp -= cost;
      pushEvent(battle, { type: 'action', actor: `party${slot}`, name: def.name, text: `${name} cast ${def.name}!` });
      const sup = supportOf(state, charId, found.where, found.slot, cmd);
      const elemental = sup.some((s) => s.id === 'elemental');
      const all = sup.some((s) => s.id === 'all');
      const targets = all ? aliveFoes(battle) : [aliveFoes(battle).find((f) => f.slot === params.target) || aliveFoes(battle)[0]].filter(Boolean);
      for (const t of targets) {
        if (!t) continue;
        if (def.healPower) {
          const r = magicPower(state, member, t, def);
          t.hp = Math.min(maxHpOf(t, state), t.hp + r.heal);
          pushEvent(battle, { type: 'heal', target: `party${t.slot}`, amount: r.heal });
        } else if (def.status) {
          if (chance(state, def.statusChance || 50)) {
            t.statuses = { ...t.statuses, [def.status]: 1 };
            pushEvent(battle, { type: 'status', target: `foe${t.slot}`, status: def.status });
          }
        } else {
          const spell = { ...def, element: def.element };
          const r = magicPower(state, member, t, spell);
          if (r.absorb) {
            t.hp = Math.min(t.maxHp, t.hp + r.amount);
            pushEvent(battle, { type: 'notice', text: `${ENEMIES[t.defId].name} absorbs the element!` });
          } else {
            let dmg = r.dmg;
            if (elemental && spell.element && spell.element !== 'none') dmg = Math.round(dmg * 1.5);
            damageFoe(state, battle, t, dmg, { weak: r.weak, resist: r.resist });
          }
        }
      }
    } else if (def.category === 'summon') {
      if (hasStatus(member, 'silence')) return { ok: false, error: 'Silenced!' };
      const cost = Math.max(0, def.mp - (inst.level - 1) * 2);
      if (member.mp < cost) return { ok: false, error: 'Not enough MP' };
      member.mp -= cost;
      pushEvent(battle, { type: 'summon', actor: `party${slot}`, name: def.name, text: `${name} summons ${def.name}!` });
      if (def.heal) {
        for (const p of aliveParty(battle)) {
          const heal = Math.round(statOf(member, state, 'mag') * 2 * def.heal);
          p.hp = Math.min(maxHpOf(p, state), p.hp + heal);
          pushEvent(battle, { type: 'heal', target: `party${p.slot}`, amount: heal });
        }
      } else {
        const hits = def.hits || 1;
        for (let i = 0; i < hits; i++) {
          const ts = aliveFoes(battle);
          if (!ts.length) break;
          const t = hits > 1 ? pick(state, ts) : (ts.find((f) => f.slot === params.target) || ts[0]);
          const r = magicPower(state, member, t, def);
          damageFoe(state, battle, t, r.dmg, { weak: r.weak });
        }
      }
    } else if (def.category === 'command') {
      resolveCommandMateria(state, battle, member, found, cmd, params, pushEvent);
    }
  }

  checkPhases(state, battle);
  const end = checkBattleEnd(state, battle);
  // finishBattle already wrote live values back to the roster on end.
  if (!end) finishTurn();
  return { ok: true, events: battle.events.splice(0), battle: serializeBattle(state, battle), ended: !!end };
}

function resolveCommandMateria(state, battle, member, found, cmd, params, push) {
  const charId = member.charId;
  const name = CHARACTERS[charId].name;
  const inst = found.inst;
  const def = MATERIA[cmd];
  const sup = supportOf(state, charId, found.where, found.slot, cmd);
  const all = sup.some((s) => s.id === 'all');
  if (cmd === 'cut' || cmd === 'shoot') {
    const hits = (def.hits || 1) * (all ? 1 : 1);
    const ts = all ? aliveFoes(battle) : [aliveFoes(battle).find((f) => f.slot === params.target) || aliveFoes(battle)[0]].filter(Boolean);
    for (const t of ts) {
      for (let i = 0; i < hits; i++) {
        if (t.hp <= 0) break;
        const r = physicalDamage(state, member, t, def.power * (0.9 + inst.level * 0.05));
        damageFoe(state, battle, t, r.dmg, { crit: r.crit });
      }
    }
    push(battle, { type: 'action', actor: `party${member.slot}`, name: def.name, text: `${name} uses ${def.name}!` });
  } else if (cmd === 'steal') {
    const ts = aliveFoes(battle);
    const t = ts.find((f) => f.slot === params.target) || ts[0];
    if (t && chance(state, 30 + statOf(member, state, 'lck'))) {
      const stealTable = { guardScorpion: 'potion', midgarZolom: 'xPotion', jenovaLife: 'etherPlus' };
      const itemId = stealTable[t.defId] || 'potion';
      grantItem(state, itemId, 1);
      push(battle, { type: 'notice', text: `${name} stole a ${ITEMS[itemId].name} from ${ENEMIES[t.defId].name}!` });
    } else {
      push(battle, { type: 'notice', text: 'Steal failed!' });
    }
  } else if (cmd === 'sense') {
    const ts = aliveFoes(battle);
    const t = ts.find((f) => f.slot === params.target) || ts[0];
    if (t) {
      const def2 = ENEMIES[t.defId];
      push(battle, { type: 'sense', target: `foe${t.slot}`, data: { name: def2.name, hp: t.hp, maxHp: t.maxHp, weak: Object.keys(def2.weak || {}), resist: Object.keys(def2.resist || {}) } });
    }
  } else if (cmd === 'catch') {
    push(battle, { type: 'notice', text: `${name} tries to catch a creature... nothing small enough nearby.` });
  } else if (cmd === 'coin') {
    const ts = aliveFoes(battle);
    const t = ts.find((f) => f.slot === params.target) || ts[0];
    if (t) {
      const dmg = Math.round(statOf(member, state, 'lck') * 3 * variance(state));
      damageFoe(state, battle, t, dmg, {});
      push(battle, { type: 'action', actor: `party${member.slot}`, name: 'Coin', text: `${name} throws a coin!` });
    }
  }
}

// ---------------------------------------------------------------------------
// Battle tick loop (fixed-step, client-driven)
// ---------------------------------------------------------------------------

function tickBattle(state, dtMs) {
  const battle = state.battle;
  if (!battle || battle.result) return { ok: false, error: 'no active battle' };
  // Wait mode: the clock fully stops while a command window is open.
  // Recommended mode: only the awaiting actor pauses; others keep filling.
  if (battle.awaitingSlot !== null) {
    if (state.settings.atbMode === 'wait') {
      return { ok: true, paused: true, events: [], battle: serializeBattle(state, battle) };
    }
    if (state.settings.atbMode === 'recommended') {
      // Fill everyone except the awaiting actor, then proceed.
      const dt = Math.min(500, Math.max(0, dtMs)) / 1000 * (state.settings.battleSpeed || 1);
      for (const c of [...battle.party.filter((p) => p.hp > 0 && p.slot !== battle.awaitingSlot), ...battle.foes.filter((f) => f.hp > 0 && !f.dead)]) {
        if (c.ready) continue;
        c.atb = Math.min(100, c.atb + atbRate(c, state) * dt);
        if (c.atb >= 100 && c.side === 'foe') {
          enemyAct(state, battle, c);
          c.ready = false;
          c.atb = 0;
        }
      }
      const end = checkBattleEnd(state, battle);
      if (end) return { ok: true, events: battle.events.splice(0), result: end, battle: serializeBattle(state, battle) };
      return { ok: true, events: battle.events.splice(0), battle: serializeBattle(state, battle) };
    }
  }
  const dt = Math.min(500, Math.max(0, dtMs)) / 1000 * (state.settings.battleSpeed || 1);
  const events = [];
  battle.events = [];

  // Status ticks: poison/regen damage once per simulated second.
  battle._tickAccum = (battle._tickAccum || 0) + dt;
  while (battle._tickAccum >= 1) {
    battle._tickAccum -= 1;
    for (const p of battle.party) {
      if (p.hp <= 0) continue;
      if (hasStatus(p, 'poison')) {
        const d = Math.max(1, Math.round(maxHpOf(p, state) * 0.03));
        p.hp = Math.max(0, p.hp - d);
        pushEvent(battle, { type: 'dot', target: `party${p.slot}`, amount: d, status: 'poison' });
        if (p.hp <= 0) { p.statuses = { ...p.statuses, dead: 1 }; pushEvent(battle, { type: 'ko', target: `party${p.slot}`, name: CHARACTERS[p.charId].name }); }
      }
      if (hasStatus(p, 'regen')) {
        const h = Math.max(1, Math.round(maxHpOf(p, state) * 0.03));
        p.hp = Math.min(maxHpOf(p, state), p.hp + h);
        pushEvent(battle, { type: 'heal', target: `party${p.slot}`, amount: h });
      }
      // Decrement timed statuses.
      for (const k of Object.keys(p.statuses)) {
        if (k === 'dead') continue;
        p.statuses[k]--;
        if (p.statuses[k] <= 0) delete p.statuses[k];
      }
    }
    for (const f of battle.foes) {
      if (f.hp <= 0) continue;
      for (const k of Object.keys(f.statuses)) {
        f.statuses[k]--;
        if (f.statuses[k] <= 0) delete f.statuses[k];
      }
      if (hasStatus(f, 'poison')) {
        const d = Math.max(1, Math.round(f.maxHp * 0.02));
        f.hp = Math.max(0, f.hp - d);
        pushEvent(battle, { type: 'dot', target: `foe${f.slot}`, amount: d, status: 'poison' });
        if (f.hp <= 0) { f.dead = true; state.counters.kills++; pushEvent(battle, { type: 'defeat', target: `foe${f.slot}`, name: ENEMIES[f.defId].name }); }
      }
    }
  }

  // ATB fill.
  const all = [...battle.party.filter((p) => p.hp > 0), ...battle.foes.filter((f) => f.hp > 0 && !f.dead)];
  for (const c of all) {
    if (c.ready) continue;
    c.atb = Math.min(100, c.atb + atbRate(c, state) * dt);
    if (c.atb >= 100) {
      c.ready = true;
      if (c.side === 'party') {
        if (state.settings.atbMode === 'wait') battle.awaitingSlot = c.slot;
      } else {
        enemyAct(state, battle, c);
        c.ready = false;
        c.atb = 0;
      }
    }
  }

  // Scripted loss battle (Turks): after a few seconds the party is overwhelmed.
  if (battle.scriptedLoss && !battle.result) {
    battle.lossTimer += dt;
    const lowest = battle.party.reduce((m, p) => Math.min(m, p.hp / maxHpOf(p, state)), 1);
    if (battle.lossTimer > 6 || lowest < 0.35) {
      for (const p of battle.party) { p.hp = 1; p.statuses = { ...p.statuses, dead: 0 }; }
      battle.result = 'loss';
      pushEvent(battle, { type: 'notice', text: 'The world goes black...' });
    }
  }

  const end = checkBattleEnd(state, battle);
  if (end) {
    // Rewards and post-battle events are included in the result.
    return { ok: true, events: battle.events.splice(0), result: end, battle: serializeBattle(state, battle) };
  }
  return { ok: true, events: battle.events.splice(0), battle: serializeBattle(state, battle) };
}

function checkBattleEnd(state, battle) {
  if (battle.result === 'loss') return finishBattle(state, battle, 'loss');
  if (battle.result === 'flee') return finishBattle(state, battle, 'flee');
  if (aliveFoes(battle).length === 0) return finishBattle(state, battle, 'win');
  if (aliveParty(battle).length === 0) return finishBattle(state, battle, 'loss');
  return null;
}

function finishBattle(state, battle, outcome) {
  battle.result = outcome;
  const result = { outcome, rewards: null, dialogue: [], notices: [] };
  if (outcome === 'win') {
    state.counters.battlesWon++;
    let rp = 0, gil = 0, ap = 0;
    for (const f of battle.foes) {
      const def = ENEMIES[f.defId];
      rp += def.rp; gil += def.gil; ap += def.ap;
    }
    const living = battle.party.filter((p) => p.hp > 0);
    const share = living.length ? Math.ceil(rp / living.length) : rp;
    const levelUps = [];
    for (const p of living) {
      const cs = state.roster[p.charId];
      cs.exp += share;
      // Limit kill credit.
      const st = state.counters.limitUses[p.charId] || { uses: 0, kills: 0 };
      st.kills += Math.ceil(battle.foes.length / living.length);
      state.counters.limitUses[p.charId] = st;
      while (cs.exp >= expToNext(cs.level) && cs.level < 60) {
        cs.exp -= expToNext(cs.level);
        cs.level++;
        const s = charStats(p.charId, cs.level);
        cs.hp = s.hp; cs.mp = s.mp;
        levelUps.push(`${CHARACTERS[p.charId].name} reached Lv.${cs.level}!`);
      }
    }
    state.gil += gil;
    const apNotices = distributeAp(state, ap);
    result.rewards = { rp: share, gil, ap, levelUps, apNotices };
    result.notices.push(`Victory! +${share} EXP each, +${gil} Gil, +${ap} AP.`);
    // Join-after-win (Red XIII duel).
    for (const f of battle.foes) {
      const def = ENEMIES[f.defId];
      if (def.joinAfterWin && !state.roster[def.joinAfterWin]) {
        joinCharacter(state, def.joinAfterWin);
        result.notices.push(`${CHARACTERS[def.joinAfterWin].name} joins the party!`);
      }
    }
  }
  // Scripted post-events for story battles — keyed on the actual outcome,
  // so a story loss applies onLoss even when the event also defines onWin.
  let storyHandled = false;
  let storyMove = null;
  if ((outcome === 'win' || outcome === 'loss') && state.pendingOnWin) {
    const { eventId } = state.pendingOnWin;
    state.pendingOnWin = null;
    const ev = STORY_EVENTS[eventId];
    if (ev && outcome === 'win' && ev.onWin) {
      storyHandled = true;
      const ow = ev.onWin;
      if (ow.setFlags) for (const fl of ow.setFlags) state.flags[fl] = true;
      if (ow.join) joinCharacter(state, ow.join);
      if (ow.grant) {
        if (ow.grant.gil) state.gil += ow.grant.gil;
        for (const [itemId, count] of Object.entries(ow.grant)) if (ITEMS[itemId]) grantItem(state, itemId, count);
      }
      if (ow.lines) result.dialogue.push(...ow.lines.map((l) => ({ ...l })));
    }
    if (ev && outcome === 'loss' && ev.onLoss) {
      storyHandled = true;
      const ol = ev.onLoss;
      if (ol.setFlags) for (const fl of ol.setFlags) state.flags[fl] = true;
      if (ol.move) { storyMove = ol.move; result.move = ol.move; }
      // Wake up at the church with 1 HP, per the story beat.
      for (const id of state.party) { const cs = state.roster[id]; cs.hp = 1; cs.statuses = {}; }
    }
  }
  if (outcome === 'loss' && !storyHandled) {
    // Generic defeat: revive at 1 HP, lose a little Gil, return to node.
    for (const id of state.party) { const cs = state.roster[id]; cs.hp = 1; cs.statuses = {}; }
    const lost = Math.min(state.gil, 50);
    state.gil -= lost;
    result.notices.push(`The party was defeated... (-${lost} Gil)`);
  } else if (outcome === 'flee') {
    state.pendingOnWin = null; // A fled story battle leaves no pending handler.
    result.notices.push('Escaped from battle.');
  }
  // Write live battle hp/mp back to roster for survivors.
  for (const p of battle.party) {
    const cs = state.roster[p.charId];
    if (cs) { cs.hp = Math.max(1, p.hp); cs.mp = p.mp; cs.row = p.row; cs.statuses = {}; }
  }
  state.mode = 'field';
  state.battle = null;
  if (storyMove) {
    // Story moves run the destination's entry event (flags, joins, dialogue)
    // — after battle cleanup so a destination battle is not wiped.
    const enter = enterNode(state, storyMove);
    if (enter && enter.ok) {
      if (enter.dialogue) result.dialogue.push(...enter.dialogue);
      if (enter.notices) result.notices.push(...enter.notices);
    }
  }
  return result;
}

function serializeBattle(state, battle) {
  if (!battle) return null;
  return {
    encounterId: battle.encounterId,
    bg: battle.bg,
    intro: battle.intro,
    round: battle.round,
    result: battle.result,
    awaitingSlot: battle.awaitingSlot,
    party: battle.party.map((p) => ({
      slot: p.slot, charId: p.charId, name: CHARACTERS[p.charId].name,
      hp: p.hp, maxHp: maxHpOf(p, state), mp: p.mp, maxMp: maxMpOf(p, state),
      atb: Math.round(p.atb), ready: p.ready, row: p.row,
      limitGauge: p.limitGauge || 0,
      statuses: Object.keys(p.statuses),
    })),
    foes: battle.foes.map((f) => {
      const def = ENEMIES[f.defId];
      return {
        slot: f.slot, defId: f.defId, name: def.name, color: def.color, shape: def.shape,
        hp: f.hp, maxHp: f.maxHp, atb: Math.round(f.atb), ready: f.ready, dead: f.dead,
        part: f.part ? { hp: f.part.hp, maxHp: f.part.maxHp } : null,
        charged: f.charged, phase: f.phase,
        statuses: Object.keys(f.statuses),
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

function serialize(state) {
  const { __rng, __rngSeed, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}

function deserialize(json) {
  const state = JSON.parse(JSON.stringify(json));
  state.__rng = null;
  state.__rngSeed = state.rngSeed;
  return state;
}

// ---------------------------------------------------------------------------
// Narrative Director: ask (lore + state-aware answers)
// ---------------------------------------------------------------------------

function ask(state, text) {
  const q = String(text || '').toLowerCase();
  const node = currentNode(state);
  const hits = [];
  for (const entry of LORE) {
    let score = 0;
    for (const kw of entry.keywords) if (q.includes(kw)) score += 2;
    if (q.includes(entry.title.toLowerCase())) score += 3;
    if (score > 0) hits.push({ entry, score });
  }
  hits.sort((a, b) => b.score - a.score);
  const parts = [];
  if (hits.length) {
    for (const h of hits.slice(0, 2)) parts.push(h.entry.text);
  } else {
    parts.push(`You are in ${node.name} (${node.act}). ${node.desc}`);
    if (node.hotspots && node.hotspots.length) {
      parts.push(`Things of interest here: ${node.hotspots.map((h) => h.label).join(', ')}.`);
    }
  }
  // State-aware color.
  const ch = chapterOf(state);
  parts.push(`[Campaign: Disc ${ch.disc} — ${ch.act}; party: ${state.party.map((p) => CHARACTERS[p].name).join(', ')}; Gil: ${state.gil}]`);
  return { ok: true, text: parts.join('\n\n'), sources: hits.slice(0, 2).map((h) => h.entry.id) };
}

// ---------------------------------------------------------------------------
// GM actions (Narrative Harness tool surface)
// ---------------------------------------------------------------------------

function gmAction(state, action, params = {}) {
  switch (action) {
    case 'grant_item': {
      if (!ITEMS[params.itemId]) return { ok: false, error: 'unknown item' };
      grantItem(state, params.itemId, params.count || 1);
      return { ok: true, notices: [`Granted ${params.count || 1}x ${ITEMS[params.itemId].name}.`] };
    }
    case 'remove_item': {
      if (!(state.inventory[params.itemId] > 0)) return { ok: false, error: 'not in inventory' };
      state.inventory[params.itemId] -= params.count || 1;
      if (state.inventory[params.itemId] <= 0) delete state.inventory[params.itemId];
      return { ok: true, notices: ['Removed.'] };
    }
    case 'grant_materia': {
      const inst = grantMateria(state, params.materiaId, params.level || 1);
      if (!inst) return { ok: false, error: 'unknown materia' };
      return { ok: true, notices: [`Granted ${MATERIA[params.materiaId].name} (Lv.${inst.level}).`] };
    }
    case 'modify_affection': {
      const id = params.characterId;
      if (!(id in state.affection)) return { ok: false, error: 'unknown character' };
      state.affection[id] = Math.max(-10, Math.min(10, (state.affection[id] || 0) + (params.delta || 0)));
      return { ok: true, notices: [`Affection with ${CHARACTERS[id].name} is now ${state.affection[id]}.`] };
    }
    case 'join_character': {
      if (!CHARACTERS[params.characterId]) return { ok: false, error: 'unknown character' };
      const joined = joinCharacter(state, params.characterId);
      return { ok: true, notices: [joined ? `${CHARACTERS[params.characterId].name} joins.` : 'Already in the party.'] };
    }
    case 'set_flag': {
      state.flags[params.flag] = params.value === undefined ? true : params.value;
      return { ok: true, notices: [`Flag ${params.flag} set.`] };
    }
    case 'add_gil': {
      state.gil = Math.max(0, state.gil + (params.amount || 0));
      return { ok: true, notices: [`Gil is now ${state.gil}.`] };
    }
    case 'heal_party': {
      for (const id of state.party) {
        const cs = state.roster[id];
        const s = charStats(id, cs.level);
        cs.hp = s.hp; cs.mp = s.mp; cs.statuses = {};
      }
      return { ok: true, notices: ['The party is fully restored.'] };
    }
    case 'rest_at_inn': {
      return fieldAction(state, { action: 'rest' });
    }
    case 'travel': {
      return fieldAction(state, { action: 'move', nodeId: params.nodeId });
    }
    case 'start_battle': {
      const r = startBattle(state, params.encounterId);
      return r.ok ? { ok: true, notices: [`Battle started: ${ENCOUNTERS[params.encounterId].name}`], battle: serializeBattle(state, state.battle) } : r;
    }
    case 'advance_story': {
      const node = currentNode(state);
      if (node.onEnter && !state.flags[`seen_${node.onEnter}`]) {
        state.flags[`seen_${node.onEnter}`] = true;
        const r = runEvent(state, node.onEnter);
        return { ok: true, dialogue: r.dialogue, notices: r.notices };
      }
      return { ok: false, error: 'no pending story event at this node' };
    }
    default:
      return { ok: false, error: `unknown gm action ${action}` };
  }
}

// ---------------------------------------------------------------------------
// RPC dispatch — the single entry point used by Host routes, tools, and the
// generated client bundle alike.
// ---------------------------------------------------------------------------

function rpc(state, method, args = {}) {
  try {
    switch (method) {
      case 'new_game': {
        const s = createGame(args.seed);
        return { ok: true, state: serialize(s), result: enterNode(s, s.nodeId) };
      }
      case 'load': {
        return { ok: true, state: serialize(state) };
      }
      case 'snapshot': {
        return { ok: true, state: serialize(state), node: currentNode(state), chapter: chapterOf(state), battle: state.battle ? serializeBattle(state, state.battle) : null };
      }
      case 'catalog': {
        return {
          ok: true,
          characters: CHARACTERS, equipment: EQUIPMENT, items: ITEMS,
          materia: MATERIA, enemies: ENEMIES, encounters: ENCOUNTERS,
          nodes: Object.values(STORY_NODES).map((n) => ({ id: n.id, name: n.name, area: n.area, disc: n.disc, act: n.act, desc: n.desc })),
          lore: LORE.map((l) => ({ id: l.id, title: l.title })),
          shops: SHOPS, joinOrder: JOIN_ORDER, starterWeapon: STARTER_WEAPON,
        };
      }
      case 'field': {
        const r = fieldAction(state, args);
        return { ...r, state: serialize(state), battle: state.battle ? serializeBattle(state, state.battle) : null };
      }
      case 'battle_tick': {
        const r = tickBattle(state, args.dt || 120);
        return { ...r, state: serialize(state) };
      }
      case 'battle_command': {
        const r = submitCommand(state, args);
        return { ...r, state: serialize(state) };
      }
      case 'battle_menu': {
        if (!state.battle) return { ok: false, error: 'no battle' };
        const slot = args.slot;
        const member = state.battle.party.find((p) => p.slot === slot);
        if (!member) return { ok: false, error: 'no such slot' };
        return { ok: true, commands: commandList(state, member.charId), charId: member.charId };
      }
      case 'materia': {
        const r = gmMateriaAction(state, args);
        return { ...r, state: serialize(state) };
      }
      case 'ask': {
        return ask(state, args.text);
      }
      case 'gm': {
        const r = gmAction(state, args.action, args.params || {});
        return { ...r, state: serialize(state) };
      }
      case 'config': {
        Object.assign(state.settings, args.patch || {});
        if (args.patch && args.patch.window) state.settings.window = { ...state.settings.window, ...args.patch.window };
        return { ok: true, state: serialize(state) };
      }
      default:
        return { ok: false, error: `unknown method ${method}` };
    }
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

function gmMateriaAction(state, args) {
  const op = args.op;
  if (op === 'equip') return equipMateriaById(state, args.characterId, args.where, args.slot, args.uid);
  if (op === 'unequip') return unequipMateria(state, args.characterId, args.where, args.slot);
  if (op === 'link') return toggleLink(state, args.characterId, args.where, args.a, args.b);
  if (op === 'list') {
    return { ok: true, equipped: equippedMateria(state, args.characterId), owned: state.materiaOwned };
  }
  return { ok: false, error: `unknown materia op ${op}` };
}

// Exported surface.
export default {
  CHARACTERS, JOIN_ORDER, EQUIPMENT, STARTER_WEAPON, ITEMS, MATERIA, MATERIA_AP_CURVE,
  MATERIA_MAX_LEVEL, MATERIA_CATEGORY_LABEL, GROWTH_RATE, ENEMIES, ENCOUNTERS,
  STORY_NODES, STORY_EVENTS, LORE, SHOPS, STATUSES, ELEMENTS,
  createGame, serialize, deserialize, rpc, fieldAction, gmAction, ask,
  charStats, expToNext, limitLevelOf, availableLimits, equippedMateria,
  currentNode, chapterOf,
};

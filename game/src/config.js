// config.js — every number and name in Cinderfall Tactics: terrain, unit classes,
// special skills and the three campaign maps. Pure data; no logic lives here.

export const COLS = 12;
export const ROWS = 9;

// Terrain kinds, keyed by the single letters used in the map rows below.
// cost: movement points to enter (Infinity = impassable).
// def: damage soaked by a defender standing here. eva: hit chance subtracted.
// high: a ranged attacker standing here gains +1 range and +2 damage.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, def: 0, eva: 0 },
  'F': { name: 'Thornwood', cost: 2, def: 2, eva: 15 },
  'H': { name: 'Cinder Hill', cost: 2, def: 1, eva: 5, high: true },
  'R': { name: 'Old Ruins', cost: 1, def: 3, eva: 10 },
  'E': { name: 'Ember Vent', cost: 1, def: 0, eva: 0, ember: true },
  '~': { name: 'Blackwater', cost: Infinity, def: 0, eva: 0 },
  '#': { name: 'Basalt Wall', cost: Infinity, def: 0, eva: 0 },
};

// Unit classes. range is [min, max] in Manhattan tiles. skill names the special
// ability implemented in combat.js / main.js; cd is its cooldown in own turns.
export const CLASSES = {
  knight: { name: 'Knight', title: 'Ser Branna', hp: 34, atk: 11, def: 6, move: 4, range: [1, 1], hit: 90, crit: 5,
    skill: 'Bulwark', skillCd: 3, blurb: 'Armoured anchor. Bulwark: +3 DEF to self and adjacent allies for a turn.' },
  archer: { name: 'Archer', title: 'Wren', hp: 22, atk: 10, def: 2, move: 5, range: [2, 3], hit: 88, crit: 15,
    skill: 'Volley', skillCd: 3, blurb: 'Longbow. Volley rains arrows on a tile and its neighbours (range 2-4).' },
  mage: { name: 'Embermage', title: 'Odo', hp: 20, atk: 13, def: 1, move: 4, range: [1, 2], hit: 85, crit: 10,
    skill: 'Ember Nova', skillCd: 3, blurb: 'Glass cannon. Ember Nova blasts a cross-shaped area (range 1-3).' },
  cleric: { name: 'Cleric', title: 'Sister Vale', hp: 24, atk: 7, def: 3, move: 5, range: [1, 2], hit: 90, crit: 0,
    skill: 'Mend', skillCd: 2, blurb: 'Healer. Mend restores 14 HP to an ally within 3 tiles.' },
  rogue: { name: 'Rogue', title: 'Pell', hp: 24, atk: 10, def: 3, move: 6, range: [1, 1], hit: 95, crit: 25,
    skill: 'Shadowstep', skillCd: 3, blurb: 'Flanker: +4 damage with an ally beside the target. Shadowstep teleports up to 4 tiles, then may still strike.' },
  husk: { name: 'Ash Husk', title: 'Ash Husk', hp: 20, atk: 9, def: 2, move: 4, range: [1, 1], hit: 85, crit: 5,
    skill: null, blurb: 'A shambling remnant of the old garrison.' },
  spitter: { name: 'Cinder Spitter', title: 'Cinder Spitter', hp: 17, atk: 8, def: 1, move: 4, range: [2, 3], hit: 85, crit: 5,
    skill: null, poison: true, blurb: 'Its spit burns: poisoned units lose 3 HP at the start of their phase.' },
  brute: { name: 'Basalt Brute', title: 'Basalt Brute', hp: 40, atk: 14, def: 5, move: 3, range: [1, 1], hit: 80, crit: 5,
    skill: null, blurb: 'Slow, huge, and very hard to move. Kite it or focus it down.' },
  wraith: { name: 'Thorn Wraith', title: 'Thorn Wraith', hp: 18, atk: 11, def: 2, move: 6, range: [1, 1], hit: 90, crit: 20,
    skill: null, ghost: true, blurb: 'Drifts through thornwood and hills as if they were plain ash.' },
  warlord: { name: 'The Ashen Warlord', title: 'The Ashen Warlord', hp: 52, atk: 15, def: 6, move: 4, range: [1, 2], hit: 90, crit: 10,
    skill: null, aura: true, boss: true, blurb: 'His banner stiffens nearby husks (+2 ATK). Bring him down to end the war.' },
};

export const PLAYER_SQUAD = ['knight', 'archer', 'mage', 'cleric', 'rogue'];

// Three maps, each one a battle that ends: rout the enemy (map 3: fell the
// Warlord). Player spawns are listed in PLAYER_SQUAD order. `wave` reinforcements
// arrive at the start of that enemy phase.
export const MAPS = [
  {
    name: 'I. Cinder Ford',
    objective: 'Rout the husks holding the ford',
    intro: 'The river road is held by things that used to be soldiers. Take it back.',
    rows: [
      '....FF......',
      '..F....~~.H.',
      '.....F.~~...',
      '.R......~~F.',
      '....HH..~~..',
      '.F....E.~~..',
      '.....F..~~.R',
      '..H.....~~..',
      '....FF...~~.',
    ],
    playerSpawns: [[1, 4], [0, 3], [0, 5], [1, 6], [2, 2]],
    enemies: [
      ['husk', 7, 3], ['husk', 10, 5], ['spitter', 10, 4],
      ['husk', 7, 6], ['wraith', 10, 1], ['brute', 10, 7],
    ],
    wave: null,
  },
  {
    name: 'II. Thornwood Ambush',
    objective: 'Survive the ambush — rout them all',
    intro: 'The thornwood is not empty. It never was. Watch the tree line on turn 4.',
    rows: [
      'FF..F....FF.',
      'F..R...F...F',
      '..FF..HH..F.',
      '.F....##....',
      '....E.##.F..',
      '..F......F..',
      '.R..FF....R.',
      '...F....FF..',
      'FF....H...FF',
    ],
    playerSpawns: [[5, 8], [4, 8], [6, 8], [5, 7], [7, 8]],
    enemies: [
      ['wraith', 1, 1], ['wraith', 10, 1], ['spitter', 5, 0],
      ['husk', 2, 4], ['husk', 9, 4], ['brute', 6, 2], ['spitter', 10, 6],
    ],
    wave: { turn: 4, units: [['wraith', 0, 4], ['husk', 11, 4], ['spitter', 0, 0]] },
  },
  {
    name: 'III. The Ashen Throne',
    objective: 'Defeat the Ashen Warlord',
    intro: 'He sits the throne he burned a kingdom for. End it here.',
    rows: [
      '...#....#...',
      '..F..RR..F..',
      '....R..R....',
      '.H...EE...H.',
      '....E..E....',
      '.F........F.',
      '...HH..HH...',
      '..R......R..',
      '............',
    ],
    playerSpawns: [[5, 8], [4, 8], [6, 8], [5, 7], [7, 7]],
    enemies: [
      ['warlord', 5, 1], ['brute', 4, 2], ['brute', 7, 2],
      ['spitter', 2, 1], ['spitter', 9, 1], ['wraith', 1, 4], ['wraith', 10, 4],
    ],
    wave: null,
  },
];

// Tideglass Banner — game data: terrain, 8 hero classes, 18 abilities,
// 8 enemy kinds, 12 draft boons and 7 campaign missions.
// The twist: every kill feeds the flood gauge; every third kill the water
// rises one elevation band and drowns the low ground for both sides.

export const COLS = 12, ROWS = 9;

// Terrain: cost = movement points to enter, elev = flood band (water level
// above elev drowns the tile), cover = defence bonus, block = impassable.
export const TERRAIN = {
  '.': { name: 'Plain',       cost: 1, elev: 1, cover: 0, color: '#8fce62', edge: '#79b954' },
  ',': { name: 'Low marsh',   cost: 2, elev: 0, cover: 0, color: '#c2d97a', edge: '#a9c25e' },
  'f': { name: 'Pinewood',    cost: 2, elev: 1, cover: 2, color: '#5da653', edge: '#4c8c44' },
  'h': { name: 'High ground', cost: 2, elev: 2, cover: 1, color: '#e3c878', edge: '#c9ab55' },
  '#': { name: 'Ruin wall',   cost: 99, elev: 3, cover: 0, block: true, color: '#9a93a8', edge: '#7c7590' },
  '~': { name: 'Deep water',  cost: 99, elev: -1, cover: 0, block: true, water: true, color: '#2e9fd8', edge: '#1f86bd' },
  's': { name: 'Tide shrine', cost: 1, elev: 2, cover: 1, shrine: true, color: '#f2e3b3', edge: '#d9c078' },
  'b': { name: 'Tide bell',   cost: 1, elev: 1, cover: 0, bell: true, color: '#d8c690', edge: '#bda55f' },
  'x': { name: 'Boat landing',cost: 1, elev: 1, cover: 0, exit: true, color: '#c99a63', edge: '#a97e4d' },
};

// 8 hero classes. range [min,max]; abilities reference ABILITIES below.
export const CLASSES = {
  knight:    { name: 'Banner Knight', hp: 30, atk: 9,  def: 4, move: 4, range: [1, 1], speed: 6,  color: '#e8b13c', dark: '#9c7414', glyph: 'K', weapon: 'sword',
               desc: 'Armoured anchor. Cleave crowds, rally the line.', abilities: ['cleave', 'rally', 'surge'] },
  archer:    { name: 'Tide Archer',   hp: 20, atk: 8,  def: 1, move: 5, range: [2, 3], speed: 8,  color: '#3fae6a', dark: '#256b40', glyph: 'A', weapon: 'bow',
               desc: 'Long shots from high ground. Pierces lines.', abilities: ['pierce', 'volley'] },
  glassmage: { name: 'Glassmage',     hp: 18, atk: 11, def: 0, move: 4, range: [1, 2], speed: 7,  color: '#7a5fd0', dark: '#4c3890', glyph: 'G', weapon: 'orb',
               desc: 'Shatters armour and raises glass walls.', abilities: ['shatter', 'glasswall'] },
  cleric:    { name: 'Reef Cleric',   hp: 22, atk: 6,  def: 2, move: 4, range: [1, 2], speed: 5,  color: '#f2f0e4', dark: '#b8b294', glyph: 'C', weapon: 'staff',
               desc: 'Mends wounds, wards allies, calls the tide.', abilities: ['mend', 'aegis', 'tidecall'] },
  rogue:     { name: 'Dune Rogue',    hp: 21, atk: 8,  def: 2, move: 6, range: [1, 1], speed: 10, color: '#d95f43', dark: '#94381f', glyph: 'R', weapon: 'dagger',
               desc: 'Shadowsteps behind lines. Venom and crits.', abilities: ['shadowstep', 'venom'] },
  storm:     { name: 'Stormcaller',   hp: 19, atk: 9,  def: 1, move: 4, range: [1, 3], speed: 7,  color: '#3c8fd9', dark: '#225e94', glyph: 'S', weapon: 'rod',
               desc: 'Chain lightning and gale-force pushes.', abilities: ['chain', 'gale'] },
  bulwark:   { name: 'Bulwark',       hp: 36, atk: 7,  def: 6, move: 3, range: [1, 1], speed: 4,  color: '#8a6f4d', dark: '#5c4830', glyph: 'B', weapon: 'shield',
               desc: 'A walking wall. Slams foes into the flood.', abilities: ['slam', 'holdline'] },
  alchemist: { name: 'Pyre Alchemist',hp: 20, atk: 8,  def: 1, move: 5, range: [1, 2], speed: 8,  color: '#e07b2a', dark: '#9c5212', glyph: 'P', weapon: 'flask',
               desc: 'Firebombs that burn, frost that freezes.', abilities: ['firebomb', 'frost'] },
};

// 18 named abilities. kind drives engine resolution; cd = cooldown turns.
export const ABILITIES = {
  cleave:     { name: 'Cleave',        cd: 2, kind: 'aoe-adjacent', power: 0.8, desc: 'Hit every adjacent enemy for 80% ATK.' },
  rally:      { name: 'Rally Banner',  cd: 3, kind: 'buff-ally',    desc: 'Adjacent allies +3 ATK for 2 turns.' },
  surge:      { name: 'Banner Surge',  cd: 4, kind: 'extra-action', range: [1, 2], target: 'ally', desc: 'An ally may move and act again.' },
  pierce:     { name: 'Piercing Shot', cd: 2, kind: 'line',         power: 1.0, range: [2, 4], desc: 'Arrow passes through the target to the tile behind.' },
  volley:     { name: 'Rain Volley',   cd: 3, kind: 'aoe-target',   power: 0.7, range: [2, 4], radius: 1, desc: 'Arrows fall on a 3x3 area for 70% ATK.' },
  shatter:    { name: 'Shatter',       cd: 2, kind: 'strike',       power: 1.2, range: [1, 2], pierceDef: true, desc: '120% ATK, ignores DEF and cover.' },
  glasswall:  { name: 'Glass Wall',    cd: 3, kind: 'wall',         range: [1, 3], target: 'tile', desc: 'Raise a glass wall on an empty tile for 3 turns.' },
  mend:       { name: 'Mend',          cd: 1, kind: 'heal',         power: 12, range: [0, 3], target: 'ally', desc: 'Heal an ally for 12 HP.' },
  aegis:      { name: 'Aegis',         cd: 3, kind: 'shield-ally',  range: [0, 3], target: 'ally', desc: 'Ally gains a 10 HP shield.' },
  tidecall:   { name: 'Tidecall',      cd: 4, kind: 'tide',         desc: 'Hold the flood back: gauge -2 kills (min 0).' },
  shadowstep: { name: 'Shadowstep',    cd: 3, kind: 'teleport',     range: [1, 4], target: 'tile', desc: 'Blink to a tile, then still act.' },
  venom:      { name: 'Venom Strike',  cd: 2, kind: 'strike',       power: 0.9, range: [1, 1], status: 'poison', desc: '90% ATK and poison (3 dmg/turn, 3 turns).' },
  chain:      { name: 'Chain Lightning', cd: 3, kind: 'chain',      power: 0.9, range: [1, 3], desc: 'Lightning arcs to up to 3 nearby enemies.' },
  gale:       { name: 'Gale Push',     cd: 2, kind: 'push',         power: 0.5, range: [1, 3], push: 2, desc: '50% ATK and shove the target 2 tiles. Into flood?' },
  slam:       { name: 'Shield Slam',   cd: 2, kind: 'push',         power: 0.8, range: [1, 1], push: 2, desc: '80% ATK and slam the target back 2 tiles.' },
  holdline:   { name: 'Hold the Line', cd: 3, kind: 'guard',        desc: '+5 DEF and taunt: enemies prefer attacking you.' },
  firebomb:   { name: 'Firebomb',      cd: 2, kind: 'aoe-target',   power: 0.8, range: [1, 3], radius: 1, status: 'burn', desc: '3x3 blast, 80% ATK, sets foes burning.' },
  frost:      { name: 'Frost Flask',   cd: 3, kind: 'strike',       power: 0.6, range: [1, 3], status: 'freeze', desc: '60% ATK and freeze: target loses its next move.' },
};

// 8 enemy kinds, each with a distinct battlefield job for the AI.
export const ENEMIES = {
  thrall:   { name: 'Drowned Thrall', hp: 16, atk: 7,  def: 1, move: 4, range: [1, 1], speed: 5, color: '#4d7a8a', dark: '#2c4a56', glyph: 't', desc: 'Shambles at the nearest hero.' },
  saltarcher:{ name: 'Salt Archer',   hp: 14, atk: 7,  def: 0, move: 4, range: [2, 3], speed: 7, color: '#7a9a5b', dark: '#4c6338', glyph: 'a', desc: 'Kites at range, loves high ground.' },
  brute:    { name: 'Mire Brute',     hp: 34, atk: 11, def: 3, move: 3, range: [1, 1], speed: 3, color: '#6b5a8a', dark: '#443a5c', glyph: 'm', knockback: true, desc: 'Knocks heroes back on every hit.' },
  hexeel:   { name: 'Hex Eel',        hp: 15, atk: 8,  def: 0, move: 5, range: [1, 2], speed: 9, color: '#b04d8a', dark: '#74305a', glyph: 'e', status: 'poison', desc: 'Poisonous bite, slips through marsh.' },
  shellback:{ name: 'Shellback',      hp: 28, atk: 8,  def: 6, move: 3, range: [1, 1], speed: 2, color: '#5b7a4d', dark: '#3a5230', glyph: 's', desc: 'Armoured. Shatter it or drown it.' },
  harpy:    { name: 'Gale Harpy',     hp: 15, atk: 8,  def: 1, move: 6, range: [1, 1], speed: 11, color: '#c9a13c', dark: '#8a6c1e', glyph: 'h', fly: true, desc: 'Flies over walls, water and flood.' },
  priest:   { name: 'Tide Priest',    hp: 16, atk: 6,  def: 1, move: 4, range: [1, 2], speed: 6, color: '#d8d2c0', dark: '#96907c', glyph: 'p', healer: true, desc: 'Heals the most wounded enemy.' },
  warden:   { name: 'THE FLOODWARDEN',hp: 78, atk: 13, def: 4, move: 3, range: [1, 2], speed: 6, color: '#1f6f8a', dark: '#123f52', glyph: 'W', boss: true,
              desc: 'Boss. Summons thralls at 2/3 HP, surges the flood at 1/3.' },
};

// 12 draft boons: pick 1 of 3 between campaign missions (and in Endless).
export const BOONS = [
  { id: 'swift',    name: 'Swift Boots',     desc: 'All heroes +1 move.' },
  { id: 'hearts',   name: 'Tide Hearts',     desc: 'All heroes +6 max HP, heal 6.' },
  { id: 'keen',     name: 'Keen Glass',      desc: '+12% critical chance.' },
  { id: 'waders',   name: 'Marsh Waders',    desc: 'Heroes take no flood damage.' },
  { id: 'leech',    name: 'Banner Leech',    desc: 'Killer heals 4 HP on a kill.' },
  { id: 'longbow',  name: 'Long Glass',      desc: 'Ranged heroes +1 max range.' },
  { id: 'plating',  name: 'Reef Plating',    desc: 'All heroes +1 DEF.' },
  { id: 'edge',     name: 'Honed Edge',     desc: 'All heroes +1 ATK.' },
  { id: 'second',   name: 'Second Wind',     desc: 'Once per mission, a fallen hero revives at 8 HP.' },
  { id: 'tidewise', name: 'Tidewise',        desc: 'Flood needs 4 kills per rise instead of 3.' },
  { id: 'medic',    name: 'Field Medic',     desc: 'Heroes heal 2 HP at each turn start.' },
  { id: 'greedy',   name: 'Spoils of War',   desc: '+50% XP from every kill.' },
];

// 7 campaign missions. Map legend in TERRAIN; heroes spawn at `heroes`,
// enemies are [kind, x, y]. objective kinds: rout/defend/escape/rescue/
// capture/survive/boss.
export const MISSIONS = [
  { id: 'shore', name: '1 · Rout the Shore', objective: 'rout', turns: 0,
    brief: 'Drowned things crawl from the surf. Rout them all — but every kill feeds the flood gauge. Watch the low marsh.',
    map: [
      '....ff....,,',
      '.hh..ff...,,',
      '.hh....#....',
      '....,,..f...',
      '..f.,,,,..f.',
      '....,,...##.',
      '.ff....,,...',
      '....hh..,,..',
      '....hh....,,',
    ],
    heroes: ['knight', 'archer', 'cleric', 'rogue'],
    spawn: [[1, 4], [0, 3], [0, 5], [1, 6]],
    enemies: [['thrall', 9, 3], ['thrall', 10, 5], ['saltarcher', 11, 2], ['thrall', 9, 6], ['hexeel', 10, 4]] },
  { id: 'shrine', name: '2 · Hold the Shrine', objective: 'defend', turns: 6,
    brief: 'Keep the tide shrine standing for 6 turns. Standing on it mends 4 HP. The flood will take the marsh first — let it take them.',
    map: [
      ',,,,....ff..',
      ',,....hh....',
      '....h.ss.h..',
      '.ff...ss...f',
      '....,,..,,..',
      '.f..,,,,....',
      '....,,..##..',
      '..hh....,,..',
      ',,,,..ff,,,,',
    ],
    heroes: ['knight', 'bulwark', 'archer', 'cleric', 'storm'],
    spawn: [[5, 3], [6, 4], [4, 2], [7, 2], [5, 5]],
    enemies: [['thrall', 0, 4], ['thrall', 11, 4], ['saltarcher', 1, 1], ['harpy', 10, 0], ['brute', 11, 7], ['thrall', 0, 7], ['hexeel', 6, 8]] },
  { id: 'boats', name: '3 · Escape to the Boats', objective: 'escape', turns: 10,
    brief: 'Get every hero to a boat landing (east edge) within 10 turns. Kills raise the flood behind you — run, or fight uphill.',
    map: [
      '....##....xx',
      '.ff.##.ff.xx',
      '....,,....xx',
      '.hh.,,,.##..',
      '....,,..##..',
      '..f.,,,.....',
      '....##..ff..',
      '.ff.##......',
      '....,,....,,',
    ],
    heroes: ['rogue', 'archer', 'knight', 'alchemist', 'cleric'],
    spawn: [[0, 4], [0, 3], [1, 4], [0, 5], [1, 5]],
    enemies: [['thrall', 6, 4], ['saltarcher', 8, 1], ['harpy', 7, 7], ['brute', 9, 4], ['hexeel', 5, 2], ['thrall', 8, 6]] },
  { id: 'rescue', name: '4 · Rescue the Falconer', objective: 'rescue', turns: 0,
    brief: 'A falconer is trapped on the far isle (marked !). Reach her, then rout the pack. She fights beside you once freed.',
    map: [
      '....~~~~....',
      '.ff.~~~~.hh.',
      '....~~......',
      '.hh.~~..##..',
      '........#...',
      '..f.~~......',
      '....~~~~.ff.',
      '.ff.~~~~....',
      '....,,......',
    ],
    heroes: ['knight', 'archer', 'storm', 'bulwark', 'cleric'],
    spawn: [[1, 4], [0, 3], [0, 5], [2, 4], [1, 6]],
    captive: { x: 10, y: 4, classId: 'archer', name: 'Falconer Wren' },
    enemies: [['thrall', 8, 3], ['thrall', 9, 5], ['saltarcher', 11, 1], ['priest', 10, 7], ['shellback', 8, 4], ['harpy', 6, 0], ['hexeel', 7, 6]] },
  { id: 'bells', name: '5 · Ring the Tide Bells', objective: 'capture', turns: 0,
    brief: 'Stand on all 3 tide bells to claim them. Each bell rung holds the flood back by one kill. Priests keep the pack alive — kill them first.',
    map: [
      '..b...ff....',
      '.hh....##.f.',
      '....,,......',
      '.f..,,,,..b.',
      '....,,......',
      '..##....hh..',
      '....,,..hh..',
      '.ff....,,...',
      '....b...,,..',
    ],
    heroes: ['rogue', 'knight', 'glassmage', 'archer', 'cleric', 'storm'],
    spawn: [[0, 4], [1, 4], [0, 3], [1, 5], [0, 5], [1, 3]],
    enemies: [['priest', 10, 4], ['thrall', 8, 3], ['thrall', 9, 6], ['brute', 10, 2], ['saltarcher', 11, 5], ['harpy', 7, 0], ['hexeel', 8, 7], ['shellback', 10, 7]] },
  { id: 'rising', name: '6 · Survive the Rising', objective: 'survive', turns: 8,
    brief: 'The flood is already at the marsh. Survive 8 turns on the high ground while waves climb after you. Knock them back into the water.',
    map: [
      ',,,,hhhh,,,,',
      ',,,.hhhh.,,,',
      ',,..hssh....',
      '....hssh....',
      ',,,,....,,,,',
      ',,,......,,,',
      ',,....ff..,,',
      ',...........',
      ',,,,,,,,,,,,',
    ],
    heroes: ['bulwark', 'knight', 'archer', 'cleric', 'alchemist', 'storm'],
    spawn: [[5, 3], [6, 3], [5, 1], [6, 1], [4, 2], [7, 2]],
    enemies: [['thrall', 0, 8], ['thrall', 11, 8], ['hexeel', 5, 8], ['harpy', 0, 0], ['brute', 11, 4], ['saltarcher', 6, 8]],
    waves: { 3: [['thrall', 0, 6], ['thrall', 11, 6], ['hexeel', 3, 8]], 5: [['brute', 0, 4], ['harpy', 11, 0], ['priest', 6, 8]], 7: [['shellback', 5, 8], ['thrall', 2, 8], ['thrall', 9, 8]] } },
  { id: 'warden', name: '7 · The Floodwarden', objective: 'boss', turns: 0,
    brief: 'The Floodwarden raises the sea with every death — including its own servants. Kill the boss before the board drowns. High ground is life.',
    map: [
      'hh....,,..hh',
      'hh..ff....hh',
      '....,,..ff..',
      '.f..,,,,....',
      '....,ss,....',
      '....,,,,..f.',
      '..ff....,,..',
      'hh....ff..hh',
      'hh..,,....hh',
    ],
    heroes: ['knight', 'archer', 'glassmage', 'cleric', 'rogue', 'storm', 'bulwark', 'alchemist'],
    spawn: [[1, 3], [0, 2], [0, 6], [1, 5], [2, 4], [0, 4], [1, 4], [2, 6]],
    enemies: [['warden', 10, 4], ['priest', 11, 3], ['thrall', 9, 2], ['thrall', 9, 6], ['harpy', 10, 0], ['shellback', 9, 4], ['saltarcher', 11, 6]] },
];

export const HERO_NAMES = {
  knight: 'Ser Brine', archer: 'Wren', glassmage: 'Vess', cleric: 'Mother Lume',
  rogue: 'Pell', storm: 'Ivo', bulwark: 'Halla', alchemist: 'Cinder',
};

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', enemyHp: 0.8, enemyAtk: 0.8 },
  { id: 'standard', name: 'Standard', enemyHp: 1, enemyAtk: 1 },
  { id: 'dread', name: 'Dread Tide', enemyHp: 1.25, enemyAtk: 1.2 },
];

// Tideglass Banner — battle engine: grid, movement BFS, forecast combat,
// the rising flood, enemy AI and mission objectives. Pure logic; main.js
// drives animation and input, render.js draws the state this file mutates.

import { COLS, ROWS, TERRAIN, CLASSES, ENEMIES, ABILITIES, BOONS, MISSIONS, HERO_NAMES } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(side, kind, x, y, opts = {}) {
  const base = side === 'hero' ? CLASSES[kind] : ENEMIES[kind];
  const u = {
    id: nextId++, side, kind, x, y, px: x, py: y, animPath: null, lunge: 0, flash: 0,
    name: opts.name || (side === 'hero' ? HERO_NAMES[kind] : base.name),
    className: base.name, glyph: base.glyph, color: base.color, dark: base.dark,
    hp: base.hp, maxHp: base.hp, atk: base.atk, def: base.def, move: base.move,
    range: [...base.range], speed: base.speed, level: opts.level || 1, xp: opts.xp || 0,
    moved: false, acted: false, alive: true, escaped: false, captive: !!opts.captive,
    cds: {}, status: { poison: 0, burn: 0, freeze: 0, shield: 0, buffAtk: 0, buffTurns: 0, guard: 0 },
    fly: !!base.fly, boss: !!base.boss, healer: !!base.healer, knockback: !!base.knockback,
    poisonBite: base.status === 'poison', wound: !!opts.wound, soggy: false,
    bossPhase: 0, turnsAlive: 0,
  };
  if (opts.hpScale) { u.maxHp = Math.round(u.maxHp * opts.hpScale); u.hp = u.maxHp; }
  if (opts.atkScale) u.atk = Math.max(1, Math.round(u.atk * opts.atkScale));
  if (u.level > 1) { u.maxHp += (u.level - 1) * 3; u.hp = u.maxHp; u.atk += u.level - 1; }
  if (u.wound) { u.hp = Math.ceil(u.maxHp * 0.6); u.move = Math.max(2, u.move - 1); }
  return u;
}

export function createBattle({ mission, mode = 'campaign', difficulty, boons = [], heroLevels = {}, seed = 7, wave = 0 }) {
  const rng = makeRng(seed);
  const G = {
    mode, mission, difficulty, rng, seed, wave,
    grid: mission.map.map((r) => r.split('')),
    units: [], walls: [], turn: 1, phase: 'player', result: null, resultReason: '',
    floodLevel: mission.floodStart || 0, floodGauge: 0,
    killsPerRise: boons.includes('tidewise') ? 4 : 3,
    boons: [...boons], bells: new Set(), captiveFreed: !mission.captive,
    shrineHp: 3, secondWindUsed: false, log: [], floaters: [], particles: [],
    shake: 0, banner: null, stats: { kills: 0, heroKills: 0, dmg: 0, healed: 0, falls: 0 },
    endlessScore: 0,
  };
  mission.heroes.forEach((classId, i) => {
    const [x, y] = mission.spawn[i];
    const saved = heroLevels[classId] || {};
    const u = makeUnit('hero', classId, x, y, { level: saved.level || 1, xp: saved.xp || 0, wound: saved.wound });
    applyBoonsToHero(G, u);
    G.units.push(u);
  });
  for (const [kind, x, y] of mission.enemies) {
    G.units.push(makeUnit('enemy', kind, x, y, { hpScale: difficulty.enemyHp, atkScale: difficulty.enemyAtk }));
  }
  if (mission.captive) {
    const c = mission.captive;
    const u = makeUnit('hero', c.classId, c.x, c.y, { name: c.name, captive: true });
    applyBoonsToHero(G, u);
    G.units.push(u);
  }
  log(G, `${mission.name} — ${objectiveText(G)}`);
  return G;
}

function applyBoonsToHero(G, u) {
  const b = G.boons;
  if (b.includes('swift')) u.move += 1;
  if (b.includes('hearts')) { u.maxHp += 6; u.hp += 6; }
  if (b.includes('plating')) u.def += 1;
  if (b.includes('edge')) u.atk += 1;
  if (b.includes('longbow') && u.range[1] >= 2) u.range[1] += 1;
}

export function objectiveText(G) {
  const m = G.mission;
  switch (m.objective) {
    case 'rout': return 'Rout every enemy.';
    case 'defend': return `Hold the shrine ${m.turns} turns (integrity ${G.shrineHp}).`;
    case 'escape': return `All heroes to the boats by turn ${m.turns}.`;
    case 'rescue': return G.captiveFreed ? 'Rout the pack.' : 'Reach the captive (!), then rout the pack.';
    case 'capture': return `Claim the 3 tide bells (${G.bells.size}/3).`;
    case 'survive': return `Survive ${m.turns} turns.`;
    case 'boss': return 'Slay THE FLOODWARDEN before the board drowns.';
    default: return '';
  }
}

export function log(G, text) { G.log.unshift(text); if (G.log.length > 40) G.log.pop(); }
export const terrainAt = (G, x, y) => TERRAIN[G.grid[y][x]];
export const elevAt = (G, x, y) => terrainAt(G, x, y).elev;
export const isFlooded = (G, x, y) => {
  const t = terrainAt(G, x, y);
  return !t.block && t.elev < G.floodLevel;
};
// Tiles that drown on the NEXT rise — drawn as a pulsing telegraph.
export const willDrown = (G, x, y) => {
  const t = terrainAt(G, x, y);
  return !t.block && t.elev === G.floodLevel && G.floodLevel < 3;
};
export const unitAt = (G, x, y) => G.units.find((u) => u.alive && !u.escaped && u.x === x && u.y === y) || null;
export const wallAt = (G, x, y) => G.walls.find((w) => w.x === x && w.y === y) || null;
export const heroes = (G) => G.units.filter((u) => u.side === 'hero' && u.alive && !u.escaped && !u.captive);
export const enemies = (G) => G.units.filter((u) => u.side === 'enemy' && u.alive);

function enterCost(G, u, x, y) {
  const t = terrainAt(G, x, y);
  if (t.block || wallAt(G, x, y)) return Infinity;
  if (u.fly) return 1;
  let c = t.cost;
  if (isFlooded(G, x, y)) c += 2; // wading
  if (u.kind === 'hexeel' && t.elev === 0) c = 1; // eels love marsh
  return c;
}

// Dijkstra movement range with terrain costs. Allies may be passed through,
// enemies block. Returns Map key -> {x, y, cost, prev}.
export function reachable(G, u) {
  const budget = u.move - (u.soggy ? 2 : 0) - (u.status.freeze > 0 ? 99 : 0);
  const seen = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > seen.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny)) continue;
      const occ = unitAt(G, nx, ny);
      if (occ && occ.side !== u.side) continue;
      if (occ && occ.captive) continue;
      const step = enterCost(G, u, nx, ny);
      if (!isFinite(step)) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!seen.has(k) || cost < seen.get(k).cost) {
        seen.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an occupied tile (except own start).
  for (const [k, v] of [...seen]) {
    const occ = unitAt(G, v.x, v.y);
    if (occ && occ !== u) seen.delete(k);
  }
  return seen;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) { const n = reach.get(k); if (!n) return null; path.unshift([n.x, n.y]); k = n.prev; }
  return path;
}

// Line of sight for ranged attacks: ruin walls and glass walls block.
export function hasLos(G, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    if (terrainAt(G, x, y).block && !terrainAt(G, x, y).water) return false;
    if (wallAt(G, x, y)) return false;
  }
  return true;
}

export function inRangeBand(u, target, range = u.range) {
  const d = Math.abs(u.x - target.x) + Math.abs(u.y - target.y);
  return d >= range[0] && d <= range[1];
}

// Tiles a unit could attack from where it stands (for the range overlay).
export function attackTiles(G, u, range = u.range) {
  const out = new Set();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    if (d >= range[0] && d <= range[1] && hasLos(G, u, { x, y })) out.add(key(x, y));
  }
  return out;
}

// Damage forecast shown before confirming: the heart of criterion 3.
export function forecast(G, attacker, defender, ability = null) {
  const power = ability?.power ?? 1;
  const heightBonus = elevAt(G, attacker.x, attacker.y) > elevAt(G, defender.x, defender.y) ? 1 : 0;
  const cover = ability?.pierceDef ? 0 : terrainAt(G, defender.x, defender.y).cover;
  const def = ability?.pierceDef ? 0 : defender.def + cover + (defender.status.guard > 0 ? 5 : 0);
  const atk = attacker.atk + (attacker.status.buffTurns > 0 ? attacker.status.buffAtk : 0);
  const dmg = Math.max(1, Math.round(atk * power) + heightBonus - def);
  let hit = 88 + heightBonus * 8 - cover * 7;
  if (defender.kind === 'rogue' || defender.kind === 'harpy') hit -= 10;
  if (isFlooded(G, defender.x, defender.y) && !defender.fly) hit += 8; // wading targets are easy
  hit = Math.max(35, Math.min(100, hit));
  let crit = 10 + (attacker.kind === 'rogue' ? 15 : 0);
  if (attacker.side === 'hero' && G.boons.includes('keen')) crit += 12;
  let counter = null;
  if (defender.alive && !defender.captive && inRangeBand(defender, attacker) && hasLos(G, defender, attacker)) {
    const cDef = attacker.def + terrainAt(G, attacker.x, attacker.y).cover;
    counter = { dmg: Math.max(1, Math.round(defender.atk * 0.7) - cDef), hit: 82 };
  }
  return { dmg, hit, crit, counter, heightBonus, cover };
}

export function floater(G, x, y, text, color = '#fff', big = false) {
  G.floaters.push({ x, y, text, color, big, t: 0, life: big ? 1.5 : 1.1 });
}
export function burst(G, x, y, color, n = 14, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = G.rng() * Math.PI * 2, s = (0.4 + G.rng() * 0.6) * speed;
    G.particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, t: 0, life: 0.5 + G.rng() * 0.5, color, size: 2 + G.rng() * 3 });
  }
}

// Every death feeds the flood. Every third kill, the water rises a band.
export function feedFlood(G, dead) {
  G.stats.kills++;
  G.floodGauge++;
  if (G.floodGauge >= G.killsPerRise && G.floodLevel < 3) {
    G.floodGauge = 0;
    G.floodLevel++;
    G.banner = { text: `THE FLOOD RISES — level ${G.floodLevel}`, sub: G.floodLevel >= 3 ? 'Only shrines and high ground remain dry!' : 'Low ground drowns. Climb!', t: 0, color: '#7fd4ff' };
    log(G, `The flood rises to level ${G.floodLevel}!`);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
      if (isFlooded(G, x, y) && G.rng() < 0.25) burst(G, x, y, '#bfe9ff', 3, 1.2);
    return 'flood';
  }
  return null;
}

export function applyDamage(G, target, amount, source = null, opts = {}) {
  if (!target.alive || amount <= 0) return { died: false, dealt: 0 };
  let left = amount;
  if (target.status.shield > 0 && !opts.trueDamage) {
    const absorbed = Math.min(target.status.shield, left);
    target.status.shield -= absorbed; left -= absorbed;
    if (absorbed) floater(G, target.x, target.y, `shield -${absorbed}`, '#9fd8ff');
  }
  target.hp -= left;
  target.flash = 0.25;
  if (source?.side === 'hero') G.stats.dmg += left;
  burst(G, target.x, target.y, opts.color || '#ffd166', opts.big ? 22 : 10);
  if (target.hp > 0) return { died: false, dealt: left };
  target.hp = 0;
  // Second Wind boon: one hero refuses to fall.
  if (target.side === 'hero' && G.boons.includes('second') && !G.secondWindUsed && !target.captive) {
    G.secondWindUsed = true;
    target.hp = 8;
    floater(G, target.x, target.y, 'SECOND WIND!', '#ffe27a', true);
    log(G, `${target.name} refuses to fall (Second Wind)!`);
    return { died: false, dealt: left };
  }
  target.alive = false;
  if (target.side === 'hero') G.stats.falls++;
  floater(G, target.x, target.y, target.side === 'hero' ? `${target.name} DOWN` : 'SLAIN', target.side === 'hero' ? '#ff8a7a' : '#ffe27a', true);
  burst(G, target.x, target.y, target.color, 26, 3);
  log(G, `${target.name} (${target.className}) falls.`);
  if (source?.side === 'hero' && target.side === 'enemy') {
    G.stats.heroKills++;
    gainXp(G, source, Math.round((10 + target.maxHp / 4) * (G.boons.includes('greedy') ? 1.5 : 1)));
    if (G.boons.includes('leech')) healUnit(G, source, 4, true);
  }
  if (target.boss) log(G, 'THE FLOODWARDEN breaks apart into foam!');
  const ev = feedFlood(G, target);
  return { died: true, dealt: left, floodRose: ev === 'flood' };
}

export function healUnit(G, target, amount, quiet = false) {
  if (!target.alive) return 0;
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (healed > 0) {
    G.stats.healed += healed;
    if (!quiet) floater(G, target.x, target.y, `+${healed} HP`, '#8affa1');
    burst(G, target.x, target.y, '#8affa1', 8, 1.4);
  }
  return healed;
}

export function gainXp(G, u, amount) {
  if (u.side !== 'hero') return;
  u.xp += amount;
  while (u.xp >= 30) {
    u.xp -= 30; u.level++;
    u.maxHp += 3; u.atk += 1; u.hp = Math.min(u.maxHp, u.hp + 6);
    floater(G, u.x, u.y, `LEVEL ${u.level}!`, '#ffe27a', true);
    log(G, `${u.name} reaches level ${u.level} (+1 ATK, +3 HP).`);
  }
}

// One strike with hit/crit rolls. Returns a summary for sound/animation.
export function strike(G, attacker, defender, ability = null) {
  const f = forecast(G, attacker, defender, ability);
  attacker.lunge = 0.22; attacker.lungeTx = defender.x; attacker.lungeTy = defender.y;
  if (G.rng() * 100 >= f.hit) {
    floater(G, defender.x, defender.y, 'MISS', '#cfd8dc');
    log(G, `${attacker.name} misses ${defender.name} (${f.hit}% hit).`);
    return { hit: false, crit: false, died: false, forecast: f };
  }
  const crit = G.rng() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  floater(G, defender.x, defender.y, crit ? `CRIT ${dmg}` : `${dmg}`, crit ? '#ffdf5e' : '#ffffff', crit);
  log(G, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (crit)' : ''}.`);
  const res = applyDamage(G, defender, dmg, attacker, { big: crit });
  if (ability?.status && defender.alive) applyStatus(G, defender, ability.status);
  if (attacker.poisonBite && defender.alive) applyStatus(G, defender, 'poison');
  if (attacker.knockback && defender.alive) pushUnit(G, defender, attacker, 1);
  return { hit: true, crit, died: res.died, floodRose: res.floodRose, forecast: f };
}

export function applyStatus(G, u, status) {
  if (status === 'poison') { u.status.poison = 3; floater(G, u.x, u.y, 'POISONED', '#c39bff'); }
  if (status === 'burn') { u.status.burn = 2; floater(G, u.x, u.y, 'BURNING', '#ffab5e'); }
  if (status === 'freeze') { u.status.freeze = 1; floater(G, u.x, u.y, 'FROZEN', '#aee6ff'); }
}

// Shove a unit away from a source. Into flood = splash damage; into a wall
// = collision damage. This is how you weaponise the rising water.
export function pushUnit(G, u, from, tiles) {
  const dx = Math.sign(u.x - from.x), dy = Math.sign(u.y - from.y);
  if (!dx && !dy) return;
  const stepX = Math.abs(u.x - from.x) >= Math.abs(u.y - from.y) ? dx : 0;
  const stepY = stepX ? 0 : dy;
  for (let i = 0; i < tiles; i++) {
    const nx = u.x + stepX, ny = u.y + stepY;
    if (!inGrid(nx, ny) || terrainAt(G, nx, ny).block || wallAt(G, nx, ny) || unitAt(G, nx, ny)) {
      floater(G, u.x, u.y, 'SLAM +3', '#ffd166');
      applyDamage(G, u, 3, from, { color: '#ffd166' });
      return;
    }
    u.x = nx; u.y = ny;
  }
  if (isFlooded(G, u.x, u.y) && !u.fly) {
    floater(G, u.x, u.y, 'INTO THE FLOOD +4', '#7fd4ff', true);
    burst(G, u.x, u.y, '#7fd4ff', 18, 2.4);
    log(G, `${u.name} is shoved into the flood!`);
    applyDamage(G, u, 4, from, { color: '#7fd4ff' });
  }
}

// ---- Abilities -----------------------------------------------------------
// target: a unit, or {x, y} for tile abilities. Returns {ok, sound} hints.
export function useAbility(G, u, abilityId, target = null) {
  const ab = ABILITIES[abilityId];
  if (!ab || (u.cds[abilityId] || 0) > 0) return { ok: false };
  u.cds[abilityId] = ab.cd;
  const foes = enemies(G), friends = heroes(G);
  switch (ab.kind) {
    case 'strike': case 'push': {
      const r = strike(G, u, target, ab);
      if (ab.kind === 'push' && target.alive && r.hit) pushUnit(G, target, u, ab.push);
      return { ok: true, sound: r.hit ? 'hit' : 'miss' };
    }
    case 'aoe-adjacent': {
      let any = false;
      for (const e of foes) if (dist(u, e) === 1) { strike(G, u, e, ab); any = true; }
      log(G, `${u.name} cleaves the ring around them.`);
      return { ok: true, sound: any ? 'swing' : 'swing' };
    }
    case 'aoe-target': {
      burst(G, target.x, target.y, abilityId === 'firebomb' ? '#ff9a3c' : '#cfe8ff', 30, 3.2);
      if (abilityId === 'firebomb') G.shake = Math.max(G.shake, 0.35);
      for (const e of [...foes]) {
        if (Math.abs(e.x - target.x) <= ab.radius && Math.abs(e.y - target.y) <= ab.radius) {
          const f = forecast(G, u, e, ab);
          floater(G, e.x, e.y, `${f.dmg}`, '#ffd166');
          applyDamage(G, e, f.dmg, u, { color: '#ff9a3c' });
          if (ab.status && e.alive) applyStatus(G, e, ab.status);
        }
      }
      log(G, `${u.name} uses ${ab.name}.`);
      return { ok: true, sound: abilityId === 'firebomb' ? 'boom' : 'swing' };
    }
    case 'line': {
      const r = strike(G, u, target, ab);
      const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
      const behind = unitAt(G, target.x + dx, target.y + dy);
      if (behind && behind.side === 'enemy') {
        floater(G, behind.x, behind.y, 'PIERCED', '#ffe27a');
        applyDamage(G, behind, Math.max(1, Math.round(u.atk * 0.7) - behind.def), u);
      }
      return { ok: true, sound: r.hit ? 'hit' : 'miss' };
    }
    case 'chain': {
      let current = target; const hitSet = new Set();
      for (let hop = 0; hop < 3 && current; hop++) {
        hitSet.add(current.id);
        const dmg = Math.max(1, Math.round(u.atk * ab.power * (1 - hop * 0.25)) - current.def);
        floater(G, current.x, current.y, hop ? `ARC ${dmg}` : `${dmg}`, '#aee6ff', hop === 0);
        burst(G, current.x, current.y, '#aee6ff', 12, 2.4);
        applyDamage(G, current, dmg, u, { color: '#aee6ff' });
        current = foes.filter((e) => e.alive && !hitSet.has(e.id) && dist(e, current) <= 2)
          .sort((a, b) => dist(a, current) - dist(b, current))[0] || null;
      }
      log(G, `${u.name}'s lightning chains across the pack.`);
      return { ok: true, sound: 'zap' };
    }
    case 'heal': {
      healUnit(G, target, ab.power);
      log(G, `${u.name} mends ${target.name} (+${ab.power}).`);
      return { ok: true, sound: 'heal' };
    }
    case 'shield-ally': {
      target.status.shield += 10;
      floater(G, target.x, target.y, 'AEGIS +10', '#9fd8ff', true);
      log(G, `${u.name} wards ${target.name}.`);
      return { ok: true, sound: 'shield' };
    }
    case 'buff-ally': {
      for (const f of friends) if (dist(u, f) <= 1) { f.status.buffAtk = 3; f.status.buffTurns = 2; floater(G, f.x, f.y, '+3 ATK', '#ffe27a'); }
      log(G, `${u.name} raises the banner: nearby allies +3 ATK.`);
      return { ok: true, sound: 'shield' };
    }
    case 'extra-action': {
      target.moved = false; target.acted = false;
      floater(G, target.x, target.y, 'SURGE!', '#ffe27a', true);
      log(G, `${target.name} surges back into action.`);
      return { ok: true, sound: 'turn' };
    }
    case 'wall': {
      G.walls.push({ x: target.x, y: target.y, turns: 3 });
      burst(G, target.x, target.y, '#cfe8ff', 16, 1.8);
      log(G, `${u.name} raises a glass wall.`);
      return { ok: true, sound: 'shield' };
    }
    case 'teleport': {
      burst(G, u.x, u.y, u.color, 14, 1.8);
      u.x = target.x; u.y = target.y; u.px = u.x; u.py = u.y;
      burst(G, u.x, u.y, u.color, 14, 1.8);
      log(G, `${u.name} shadowsteps across the field.`);
      return { ok: true, sound: 'zap', keepAction: true };
    }
    case 'guard': {
      u.status.guard = 2;
      floater(G, u.x, u.y, 'HOLDING THE LINE', '#ffe27a', true);
      log(G, `${u.name} holds the line (+5 DEF, taunt).`);
      return { ok: true, sound: 'shield' };
    }
    case 'tide': {
      G.floodGauge = Math.max(0, G.floodGauge - 2);
      floater(G, u.x, u.y, 'TIDE HELD BACK', '#7fd4ff', true);
      log(G, `${u.name} calls the tide back. Flood gauge ${G.floodGauge}/${G.killsPerRise}.`);
      return { ok: true, sound: 'flood' };
    }
    default: return { ok: false };
  }
}

// ---- Phase flow ----------------------------------------------------------
// Start-of-phase upkeep for one side: status ticks, flood drowning, shrine.
export function phaseUpkeep(G, side) {
  for (const u of G.units.filter((x) => x.alive && x.side === side && !x.escaped)) {
    u.soggy = false;
    if (u.status.poison > 0) { u.status.poison--; floater(G, u.x, u.y, 'POISON -3', '#c39bff'); applyDamage(G, u, 3, null, { trueDamage: true, color: '#c39bff' }); }
    if (u.alive && u.status.burn > 0) { u.status.burn--; floater(G, u.x, u.y, 'BURN -3', '#ffab5e'); applyDamage(G, u, 3, null, { trueDamage: true, color: '#ffab5e' }); }
    if (!u.alive) continue;
    if (isFlooded(G, u.x, u.y) && !u.fly) {
      u.soggy = true;
      if (side === 'hero' && G.boons.includes('waders')) {
        floater(G, u.x, u.y, 'WADERS: DRY', '#7fd4ff');
      } else {
        floater(G, u.x, u.y, 'DROWNING -4', '#7fd4ff', true);
        burst(G, u.x, u.y, '#7fd4ff', 14, 2);
        log(G, `${u.name} is drowning in the flood (-4 HP, slowed).`);
        applyDamage(G, u, 4, null, { trueDamage: true, color: '#7fd4ff' });
      }
    }
    if (u.alive && terrainAt(G, u.x, u.y).shrine && side === 'hero') healUnit(G, u, 4);
    if (u.alive && side === 'hero' && G.boons.includes('medic')) healUnit(G, u, 2, true);
    for (const k of Object.keys(u.cds)) if (u.cds[k] > 0) u.cds[k]--;
    if (u.status.buffTurns > 0) u.status.buffTurns--;
    if (u.status.guard > 0) u.status.guard--;
    if (u.status.freeze > 0) { /* freeze consumed by movement budget this phase */ }
  }
}

export function startPlayerPhase(G) {
  G.phase = 'player';
  for (const u of heroes(G)) { u.moved = false; u.acted = false; }
  phaseUpkeep(G, 'hero');
  for (const u of heroes(G)) if (u.status.freeze > 0) u.status.freeze--;
  G.banner = { text: `TURN ${G.turn} — YOUR MOVE`, sub: objectiveText(G), t: 0, color: '#ffe27a' };
  return checkObjective(G);
}

export function endPlayerPhase(G) {
  // Bells claimed by heroes standing on them; captive freed by adjacency.
  claimBellsAndRescue(G);
  const early = checkObjective(G);
  if (early) return early;
  G.phase = 'enemy';
  G.banner = { text: 'ENEMY PHASE', sub: 'The drowned advance…', t: 0, color: '#ff9a8a' };
  phaseUpkeep(G, 'enemy');
  for (const u of enemies(G)) { u.moved = false; u.acted = false; u.turnsAlive++; }
  return checkObjective(G);
}

export function finishEnemyPhase(G) {
  for (const u of enemies(G)) if (u.status.freeze > 0) u.status.freeze--;
  // Defend: an enemy camped on the shrine cracks its integrity.
  if (G.mission.objective === 'defend') {
    const onShrine = enemies(G).some((e) => terrainAt(G, e.x, e.y).shrine);
    if (onShrine) {
      G.shrineHp--;
      G.banner = { text: 'THE SHRINE CRACKS!', sub: `Integrity ${Math.max(0, G.shrineHp)} — drive them off it!`, t: 0, color: '#ff8a7a' };
      log(G, `An enemy holds the shrine: integrity ${G.shrineHp}.`);
    }
  }
  G.walls = G.walls.filter((w) => --w.turns > 0);
  G.turn++;
  // Scripted reinforcement waves.
  const wave = G.mission.waves?.[G.turn];
  if (wave) {
    for (const [kind, x, y] of wave) {
      if (!unitAt(G, x, y)) G.units.push(makeUnit('enemy', kind, x, y, { hpScale: G.difficulty.enemyHp, atkScale: G.difficulty.enemyAtk }));
    }
    G.banner = { text: 'REINFORCEMENTS CLIMB FROM THE FLOOD', sub: 'Hold the high ground!', t: 0, color: '#ff9a8a' };
    log(G, 'Enemy reinforcements arrive.');
  }
  if (G.mode === 'endless' && enemies(G).length === 0) spawnEndlessWave(G);
  return startPlayerPhase(G);
}

export function claimBellsAndRescue(G) {
  for (const u of heroes(G)) {
    const t = terrainAt(G, u.x, u.y);
    if (t.bell && !G.bells.has(key(u.x, u.y))) {
      G.bells.add(key(u.x, u.y));
      G.floodGauge = Math.max(0, G.floodGauge - 1);
      floater(G, u.x, u.y, `BELL RUNG ${G.bells.size}/3`, '#ffe27a', true);
      log(G, `${u.name} rings a tide bell (${G.bells.size}/3). The flood hesitates.`);
      return 'bell';
    }
  }
  if (!G.captiveFreed) {
    const cap = G.units.find((u) => u.captive && u.alive);
    if (cap && heroes(G).some((h) => dist(h, cap) <= 1)) {
      cap.captive = false;
      G.captiveFreed = true;
      floater(G, cap.x, cap.y, `${cap.name} JOINS!`, '#8affa1', true);
      log(G, `${cap.name} is freed and joins the banner!`);
      return 'rescue';
    }
  }
  return null;
}

export function checkObjective(G) {
  if (G.result) return G.result;
  const hs = heroes(G), es = enemies(G);
  const m = G.mission;
  const win = (reason) => { G.result = 'victory'; G.resultReason = reason; G.phase = 'over'; return 'victory'; };
  const lose = (reason) => { G.result = 'defeat'; G.resultReason = reason; G.phase = 'over'; return 'defeat'; };
  if (hs.length === 0 && G.mode !== 'endless') return lose('Every hero has fallen beneath the tide.');
  if (G.mode === 'endless') {
    if (hs.length === 0) return lose(`The banner falls on wave ${G.wave}. Score ${G.endlessScore}.`);
    return null;
  }
  switch (m.objective) {
    case 'rout': if (es.length === 0) return win('The shore is quiet. Every enemy routed.'); break;
    case 'boss': if (!es.some((e) => e.boss)) return win('The Floodwarden dissolves. The sea gives back the land.'); break;
    case 'defend':
      if (G.shrineHp <= 0) return lose('The shrine shattered under the drowned.');
      if (G.turn > m.turns) return win(`The shrine still stands after ${m.turns} turns.`);
      break;
    case 'survive': if (G.turn > m.turns) return win(`You outlasted the rising for ${m.turns} turns.`); break;
    case 'escape': {
      if (hs.length && hs.every((h) => terrainAt(G, h.x, h.y).exit)) return win('Every hero aboard. The boats pull away from the drowned shore.');
      if (G.turn > m.turns) return lose('The boats left without you. The flood keeps the rest.');
      break;
    }
    case 'rescue': if (G.captiveFreed && es.length === 0) return win('Rescued, and the pack routed. Two banners fly tonight.'); break;
    case 'capture': if (G.bells.size >= 3) return win('Three bells ring over still water. The flood turns back.'); break;
  }
  return null;
}

// ---- Enemy AI ------------------------------------------------------------
// One enemy's whole turn: choose a tile + target by expected value, with
// flood avoidance, cover/height preference and target selection (finish
// wounded heroes, respect taunts, priests heal first).
export function enemyAct(G, e) {
  if (!e.alive || G.result) return null;
  const hs = heroes(G);
  if (!hs.length) return null;
  // Boss phase triggers.
  if (e.boss) {
    const frac = e.hp / e.maxHp;
    if (frac <= 0.66 && e.bossPhase < 1) {
      e.bossPhase = 1;
      for (const [x, y] of [[e.x - 1, e.y], [e.x + 1, e.y], [e.x, e.y - 1]]) {
        if (inGrid(x, y) && !unitAt(G, x, y) && !terrainAt(G, x, y).block)
          G.units.push(makeUnit('enemy', 'thrall', x, y, { hpScale: G.difficulty.enemyHp, atkScale: G.difficulty.enemyAtk }));
      }
      G.banner = { text: 'THE FLOODWARDEN CALLS THE DROWNED', sub: 'Thralls rise around the boss!', t: 0, color: '#7fd4ff' };
      G.shake = Math.max(G.shake, 0.5);
      log(G, 'The Floodwarden summons drowned thralls!');
      return { sound: 'flood' };
    }
    if (frac <= 0.34 && e.bossPhase < 2) {
      e.bossPhase = 2;
      e.atk += 3;
      G.floodGauge = G.killsPerRise - 1; // next death raises the sea
      G.banner = { text: 'FLOOD SURGE — THE WARDEN RAGES', sub: '+3 ATK. One more death raises the flood!', t: 0, color: '#ff8a7a' };
      G.shake = Math.max(G.shake, 0.6);
      log(G, 'The Floodwarden rages: +3 ATK, flood on a knife edge.');
      return { sound: 'flood' };
    }
    if (e.turnsAlive > 0 && e.turnsAlive % 3 === 0) {
      const near = hs.filter((h) => dist(h, e) <= 2);
      if (near.length >= 2) {
        G.shake = Math.max(G.shake, 0.55);
        floater(G, e.x, e.y, 'TIDAL SLAM!', '#7fd4ff', true);
        for (const h of near) { floater(G, h.x, h.y, 'SLAM 8', '#7fd4ff'); applyDamage(G, h, 8, e, { color: '#7fd4ff', big: true }); }
        log(G, 'The Floodwarden slams the tide down on the front line.');
        e.acted = true;
        return { sound: 'boom' };
      }
    }
  }
  // Priests mend the most wounded ally in reach before anything else.
  if (e.healer) {
    const wounded = enemies(G).filter((a) => a !== e && a.hp < a.maxHp * 0.65).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const reach = reachable(G, e);
      let best = null;
      for (const tile of reach.values()) {
        const d = Math.abs(tile.x - wounded.x) + Math.abs(tile.y - wounded.y);
        if (d <= 3 && (!best || tile.cost < best.cost)) best = tile;
      }
      if (best) {
        moveUnitTo(G, e, best.x, best.y, reach);
        healUnit(G, wounded, 10);
        log(G, `${e.name} mends ${wounded.name} (+10).`);
        e.acted = true;
        return { sound: 'heal' };
      }
    }
  }
  const reach = reachable(G, e);
  let best = null;
  for (const tile of reach.values()) {
    const probe = { ...e, x: tile.x, y: tile.y };
    let score = -tile.cost * 0.15;
    const t = terrainAt(G, tile.x, tile.y);
    score += t.cover * 1.6 + (t.elev === 2 ? 2 : 0);
    if (isFlooded(G, tile.x, tile.y) && !e.fly) score -= 60;
    if (willDrown(G, tile.x, tile.y) && !e.fly) score -= 9;
    const nearest = Math.min(...hs.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    score -= nearest * 0.7;
    let target = null, targetScore = -Infinity;
    for (const h of hs) {
      if (!inRangeBand(probe, h) || !hasLos(G, probe, h)) continue;
      const f = forecast(G, probe, h);
      let s = f.dmg * (f.hit / 100) * 2;
      if (f.dmg >= h.hp) s += 30;                    // finish wounded heroes
      s += (1 - h.hp / h.maxHp) * 8;
      if (h.status.guard > 0) s += 14;               // taunt respected
      if (h.kind === 'cleric') s += 4;               // hunt the healer
      if (s > targetScore) { targetScore = s; target = h; }
    }
    if (target) score += 40 + targetScore;
    if (!best || score > best.score) best = { tile, target, score };
  }
  if (!best) return null;
  moveUnitTo(G, e, best.tile.x, best.tile.y, reach);
  let sound = 'move';
  if (best.target && best.target.alive && inRangeBand(e, best.target) && hasLos(G, e, best.target)) {
    const r = strike(G, e, best.target);
    sound = r.hit ? (r.crit ? 'crit' : 'hit') : 'miss';
    if (r.floodRose) sound = 'flood';
    // Hero counterattack.
    const h = best.target;
    if (h.alive && e.alive && inRangeBand(h, e) && hasLos(G, h, e) && G.rng() < 0.85) {
      const f = forecast(G, h, e);
      const dmg = Math.max(1, Math.round(f.dmg * 0.7));
      floater(G, e.x, e.y, `counter ${dmg}`, '#ffe27a');
      applyDamage(G, e, dmg, h);
    }
  }
  e.moved = true; e.acted = true;
  return { sound };
}

export function moveUnitTo(G, u, x, y, reach = null) {
  reach = reach || reachable(G, u);
  if (!reach.has(key(x, y))) return null; // unreachable: never teleport
  const path = pathTo(reach, x, y);
  u.animPath = path && path.length > 1 ? path.slice(1) : null;
  u.x = x; u.y = y; u.moved = true;
  claimBellsAndRescue(G);
  return path;
}

// Player basic attack + counterattack, shared by input and tests.
export function playerAttack(G, hero, target) {
  const r = strike(G, hero, target);
  hero.acted = true;
  let countered = false;
  if (target.alive && hero.alive && inRangeBand(target, hero) && hasLos(G, target, hero)) {
    const f = forecast(G, target, hero);
    if (G.rng() * 100 < f.counter.hit) {
      floater(G, hero.x, hero.y, `counter ${f.counter.dmg}`, '#ffab5e');
      applyDamage(G, hero, f.counter.dmg, target);
      countered = true;
    } else floater(G, hero.x, hero.y, 'counter misses', '#cfd8dc');
  }
  return { ...r, countered };
}

// ---- Modes: draft, daily seed, endless -----------------------------------
export function draftChoices(G, owned) {
  const pool = BOONS.filter((b) => !owned.includes(b.id));
  const picks = [];
  const rng = G?.rng || Math.random;
  while (picks.length < 3 && pool.length) {
    picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return picks;
}

export function dailyMission(dateSeed) {
  const rng = makeRng(dateSeed);
  const chars = ['.', '.', '.', '.', ',', 'f', 'f', 'h', '#', '~'];
  const map = [];
  for (let y = 0; y < ROWS; y++) {
    let row = '';
    for (let x = 0; x < COLS; x++) {
      if (x < 2) row += '.';
      else if (x > 9) row += rng() < 0.3 ? 'h' : '.';
      else row += chars[Math.floor(rng() * chars.length)];
    }
    map.push(row);
  }
  const kinds = ['thrall', 'saltarcher', 'brute', 'hexeel', 'shellback', 'harpy', 'priest'];
  const foes = [];
  let guard = 0;
  while (foes.length < 8 && guard++ < 200) {
    const x = 7 + Math.floor(rng() * 5), y = Math.floor(rng() * ROWS);
    if (TERRAIN[map[y][x]].block || foes.some((f) => f[1] === x && f[2] === y)) continue;
    foes.push([kinds[Math.floor(rng() * kinds.length)], x, y]);
  }
  return {
    id: 'daily', name: 'Daily Seed — ' + new Date(dateSeed).toISOString().slice(0, 10),
    objective: 'rout', turns: 0, map,
    brief: 'A seeded shore, the same for everyone today. Rout 8 foes before the flood takes the low ground.',
    heroes: ['knight', 'archer', 'cleric', 'rogue', 'storm', 'bulwark'],
    spawn: [[0, 4], [0, 3], [0, 5], [1, 4], [1, 3], [1, 5]],
    enemies: foes,
  };
}

export function endlessMission() {
  return {
    id: 'endless', name: 'Endless — Hold the Banner', objective: 'rout', turns: 0,
    brief: 'Waves climb from the flood. Draft a boon every wave you clear. How long does the banner stand?',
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
    heroes: ['knight', 'archer', 'cleric', 'rogue', 'storm', 'bulwark'],
    spawn: [[5, 3], [5, 1], [6, 1], [4, 2], [7, 2], [6, 3]],
    enemies: [],
  };
}

export function spawnEndlessWave(G) {
  G.wave++;
  G.endlessScore += G.wave * 100 + G.stats.heroKills * 25;
  const kinds = ['thrall', 'thrall', 'hexeel', 'saltarcher', 'harpy', 'brute', 'shellback', 'priest'];
  const count = 4 + G.wave;
  const rng = G.rng;
  let placed = 0, guard = 0;
  while (placed < count && guard++ < 300) {
    const edge = Math.floor(rng() * 3);
    const x = edge === 0 ? 0 : edge === 1 ? COLS - 1 : Math.floor(rng() * COLS);
    const y = edge === 2 ? ROWS - 1 : Math.floor(rng() * ROWS);
    if (terrainAt(G, x, y).block || unitAt(G, x, y)) continue;
    const kind = G.wave % 4 === 0 && placed === 0 ? 'warden' : kinds[Math.floor(rng() * kinds.length)];
    const u = makeUnit('enemy', kind, x, y, {
      hpScale: G.difficulty.enemyHp * (1 + G.wave * 0.08),
      atkScale: G.difficulty.enemyAtk * (1 + G.wave * 0.04),
    });
    if (kind === 'warden') { u.maxHp = Math.round(u.maxHp * 0.55); u.hp = u.maxHp; u.name = 'Floodwarden Whelp'; }
    G.units.push(u);
    burst(G, x, y, '#7fd4ff', 12, 1.8);
    placed++;
  }
  G.banner = { text: `WAVE ${G.wave}`, sub: `${count} foes climb from the flood. Score ${G.endlessScore}.`, t: 0, color: '#ff9a8a' };
  log(G, `Endless wave ${G.wave}: ${count} foes.`);
  return G.wave;
}

export { MISSIONS, BOONS };

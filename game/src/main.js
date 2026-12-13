// Tideglass Banner — app shell: screens, input, animation loop, enemy-phase
// sequencing, campaign progression and localStorage save. Engine does the
// rules (engine.js), render.js draws, data.js holds the content.

import { COLS, ROWS, CLASSES, ABILITIES, MISSIONS, DIFFICULTIES, BOONS } from './data.js';
import * as E from './engine.js';
import { drawScene, W, H, TILE, BX, BY } from './render.js';
import { sfx, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);

function loadSave() {
  try {
    const raw = localStorage.getItem('tideglass-banner-save');
    if (raw) return { unlocked: 0, boons: [], heroes: {}, bestEndless: 0, ...JSON.parse(raw) };
  } catch { /* private mode */ }
  return { unlocked: 0, boons: [], heroes: {}, bestEndless: 0 };
}
function storeSave() {
  if (SHOT) return;
  try { localStorage.setItem('tideglass-banner-save', JSON.stringify(app.save)); } catch { /* ignore */ }
}

const app = {
  screen: 'menu', G: null, menuG: null, buttons: [], mouse: { x: -99, y: -99 },
  ui: {}, save: loadSave(), difficulty: DIFFICULTIES[1], mode: 'campaign', modeLabel: 'Campaign',
  missionIndex: 0, pendingMission: null, draftChoices: [], draftSub: '', draftNext: null,
  showHelp: false, paused: false, muted: false, animating: false,
  enemyQueue: [], nextEnemyAt: 0, ledgerAt: 0, nextMissionIndex: null, runBoons: [],
};
setMuted(app.muted);

function announce(s) { if (statusEl) statusEl.textContent = s; }

// Menu backdrop: the boss shore, staged mid-battle with flood telegraphs.
function stageMenuBackdrop() {
  const G = E.createBattle({ mission: MISSIONS[6], difficulty: app.difficulty, seed: 11 });
  G.floodLevel = 1; G.floodGauge = 2; G.turn = 4;
  const spots = [[3, 3], [2, 2], [2, 6], [3, 5], [4, 4], [1, 4], [3, 4], [4, 6]];
  E.heroes(G).forEach((u, i) => { u.x = spots[i][0]; u.y = spots[i][1]; u.px = u.x; u.py = u.y; });
  app.menuG = G;
}
stageMenuBackdrop();

function startBattle(mission, mode) {
  const boons = mode === 'campaign' ? app.save.boons : mode === 'endless' ? app.runBoons : [];
  const seed = mode === 'daily' ? dailySeed() : (Date.now() % 100000) + SEED;
  app.G = E.createBattle({
    mission, mode, difficulty: app.difficulty, boons,
    heroLevels: mode === 'campaign' ? app.save.heroes : {}, seed,
  });
  if (mode === 'endless') { app.G.wave = 0; E.spawnEndlessWave(app.G); }
  app.screen = 'battle';
  app.ui = {};
  app.enemyQueue = [];
  app.G.banner = { text: mission.name.toUpperCase(), sub: E.objectiveText(app.G), t: 0, color: '#ffe27a' };
  selectHero(E.heroes(app.G)[0]);
  announce(`${mission.name}. ${E.objectiveText(app.G)}`);
  sfx.turn();
}
function dailySeed() {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function refreshOverlays() {
  const G = app.G, ui = app.ui, sel = ui.selected;
  ui.reach = null; ui.attackSet = null; ui.pathPreview = null;
  if (!sel || sel.side !== 'hero' || G.phase !== 'player' || app.animating) return;
  if (ui.mode === 'ability' && ui.abilityId) {
    ui.attackSet = abilityTargets(sel, ui.abilityId);
  } else {
    if (!sel.moved) ui.reach = E.reachable(G, sel);
    if (!sel.acted) ui.attackSet = E.attackTiles(G, sel);
  }
}
function abilityTargets(u, abilityId) {
  const ab = ABILITIES[abilityId], G = app.G, out = new Set();
  const range = ab.range || u.range;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    if (d < range[0] || d > range[1]) continue;
    const occ = E.unitAt(G, x, y);
    if (ab.target === 'ally') { if (occ?.side === 'hero' && !occ.captive) out.add(E.key(x, y)); }
    else if (ab.target === 'tile') {
      if (!occ && !E.terrainAt(G, x, y).block && !E.wallAt(G, x, y)) out.add(E.key(x, y));
    } else if (ab.kind === 'aoe-target') { if (E.hasLos(G, u, { x, y })) out.add(E.key(x, y)); }
    else if (occ?.side === 'enemy' && E.hasLos(G, u, { x, y })) out.add(E.key(x, y));
  }
  return out;
}
function selectHero(u) {
  app.ui.selected = u || null;
  app.ui.mode = 'move'; app.ui.abilityId = null; app.ui.forecast = null; app.ui.forecastTarget = null;
  refreshOverlays();
}
function nextHero() {
  const hs = E.heroes(app.G).filter((h) => !(h.acted && h.moved));
  if (!hs.length) { selectHero(null); return; }
  const cur = app.ui.selected;
  const idx = hs.indexOf(cur);
  selectHero(hs[(idx + 1) % hs.length]);
  sfx.select();
}

function afterAction(sound) {
  const G = app.G;
  if (sound && sfx[sound]) sfx[sound]();
  if (G.banner && G.banner.t === 0 && sound !== 'flood') { /* banner already set by engine */ }
  if (E.checkObjective(G)) { queueLedger(); return; }
  if (G.mode === 'endless' && E.enemies(G).length === 0 && G.phase === 'player') { openEndlessDraft(); return; }
  refreshOverlays();
}
function queueLedger() {
  app.ledgerAt = performance.now() + 1400;
  const G = app.G;
  if (G.result === 'victory') sfx.victory(); else sfx.defeat();
  if (G.mode === 'campaign' && G.result === 'victory') {
    app.save.unlocked = Math.max(app.save.unlocked, Math.min(MISSIONS.length - 1, app.missionIndex + 1));
    app.nextMissionIndex = app.missionIndex + 1 < MISSIONS.length ? app.missionIndex + 1 : null;
    for (const u of G.units.filter((x) => x.side === 'hero')) {
      app.save.heroes[u.kind] = { level: u.level, xp: u.xp, wound: !u.alive };
    }
    storeSave();
  } else app.nextMissionIndex = null;
  if (G.mode === 'endless') {
    app.save.bestEndless = Math.max(app.save.bestEndless, G.endlessScore);
    storeSave();
  }
  announce(G.result === 'victory' ? 'Victory. ' + G.resultReason : 'Defeat. ' + G.resultReason);
}
function openEndlessDraft() {
  app.draftChoices = E.draftChoices(app.G, app.runBoons);
  app.draftSub = `Wave ${app.G.wave} cleared — draft a boon, then the flood sends more.`;
  app.draftNext = () => {
    app.screen = 'battle';
    E.spawnEndlessWave(app.G);
    for (const h of E.heroes(app.G)) { h.moved = false; h.acted = false; }
    app.G.phase = 'player'; app.G.turn++;
    selectHero(E.heroes(app.G)[0]);
  };
  app.screen = 'draft';
  sfx.draft();
}

function doEndTurn() {
  const G = app.G;
  if (G.phase !== 'player' || app.animating) return;
  app.ui.undo = null; app.ui.forecast = null; app.ui.forecastTarget = null;
  const early = E.endPlayerPhase(G);
  sfx.enemyTurn();
  if (early || G.result) { queueLedger(); return; }
  app.enemyQueue = [...E.enemies(G)].sort((a, b) => b.speed - a.speed);
  app.nextEnemyAt = performance.now() + 900;
  app.animating = true;
  refreshOverlays();
}
function stepEnemyPhase(now) {
  const G = app.G;
  if (!app.enemyQueue.length) {
    app.animating = false;
    if (G.mode === 'endless' && E.enemies(G).length === 0) { openEndlessDraft(); return; }
    const r = E.finishEnemyPhase(G);
    if (r || G.result) { queueLedger(); return; }
    sfx.turn();
    selectHero(E.heroes(G).find((h) => !(h.acted && h.moved)) || E.heroes(G)[0]);
    return;
  }
  if (now < app.nextEnemyAt) return;
  const e = app.enemyQueue.shift();
  const res = E.enemyAct(G, e);
  if (res?.sound && sfx[res.sound]) sfx[res.sound]();
  if (E.checkObjective(G)) { app.enemyQueue = []; app.animating = false; queueLedger(); return; }
  app.nextEnemyAt = now + 780;
}

// ---- Input ---------------------------------------------------------------
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
}
function tileAtPos(p) {
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  return E.inGrid(x, y) ? { x, y } : null;
}

canvas.addEventListener('mousemove', (ev) => {
  app.mouse = canvasPos(ev);
  const G = app.G, ui = app.ui;
  if (app.screen !== 'battle' || !G) return;
  const t = tileAtPos(app.mouse);
  ui.hover = t;
  ui.hoverUnit = t ? E.unitAt(G, t.x, t.y) : null;
  ui.pathPreview = null; ui.aoePreview = null;
  if (t && ui.reach?.has(E.key(t.x, t.y)) && ui.selected && !ui.selected.moved) {
    ui.pathPreview = E.pathTo(ui.reach, t.x, t.y);
  }
  // Forecast while hovering a targetable enemy (attack or ability).
  ui.forecast = null; ui.forecastTarget = null;
  const sel = ui.selected;
  if (t && sel && sel.side === 'hero' && !sel.acted && G.phase === 'player' && !app.animating) {
    const occ = E.unitAt(G, t.x, t.y);
    if (ui.mode === 'ability' && ui.abilityId) {
      const ab = ABILITIES[ui.abilityId];
      if (ab.kind === 'aoe-target' && ui.attackSet?.has(E.key(t.x, t.y))) {
        ui.aoePreview = [];
        for (let dy = -ab.radius; dy <= ab.radius; dy++) for (let dx = -ab.radius; dx <= ab.radius; dx++)
          if (E.inGrid(t.x + dx, t.y + dy)) ui.aoePreview.push([t.x + dx, t.y + dy]);
      }
      if (occ?.side === 'enemy' && ui.attackSet?.has(E.key(t.x, t.y)) && ab.power) {
        ui.forecast = E.forecast(G, sel, occ, ab);
        ui.forecastTarget = occ;
      }
    } else if (occ?.side === 'enemy' && ui.attackSet?.has(E.key(t.x, t.y))) {
      ui.forecast = E.forecast(G, sel, occ);
      ui.forecastTarget = occ;
    }
  }
});
canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (app.screen === 'battle') { app.ui.mode = 'move'; app.ui.abilityId = null; refreshOverlays(); }
});
canvas.addEventListener('click', (ev) => {
  const p = canvasPos(ev);
  app.mouse = p;
  const btn = [...app.buttons].reverse().find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  if (app.screen !== 'battle' || app.showHelp || app.paused) return;
  const t = tileAtPos(p);
  if (t) handleTileClick(t);
});

function handleTileClick(t) {
  const G = app.G, ui = app.ui;
  if (!G || G.phase !== 'player' || app.animating || G.result) return;
  const occ = E.unitAt(G, t.x, t.y);
  const sel = ui.selected;
  // Ability targeting first.
  if (sel && ui.mode === 'ability' && ui.abilityId && ui.attackSet?.has(E.key(t.x, t.y))) {
    const ab = ABILITIES[ui.abilityId];
    const target = ab.target === 'tile' || ab.kind === 'aoe-target' ? t : occ;
    const res = E.useAbility(G, sel, ui.abilityId, target);
    if (res.ok) {
      if (!res.keepAction) sel.acted = true;
      else sel.moved = true;
      ui.mode = 'move'; ui.abilityId = null; ui.undo = null;
      afterAction(res.sound);
      if (sel.acted && sel.moved) nextHero();
    }
    return;
  }
  // Attack an enemy in range.
  if (sel && !sel.acted && occ?.side === 'enemy' && ui.attackSet?.has(E.key(t.x, t.y))) {
    const r = E.playerAttack(G, sel, occ);
    ui.undo = null;
    afterAction(r.floodRose ? 'flood' : r.hit ? (r.crit ? 'crit' : 'hit') : 'miss');
    if (sel.acted && sel.moved) nextHero(); else refreshOverlays();
    return;
  }
  // Move to a blue tile.
  if (sel && !sel.moved && ui.reach?.has(E.key(t.x, t.y)) && !(t.x === sel.x && t.y === sel.y)) {
    ui.undo = { unit: sel, x: sel.x, y: sel.y };
    E.moveUnitTo(G, sel, t.x, t.y, ui.reach);
    sfx.move();
    const ev = E.claimBellsAndRescue(G);
    if (ev === 'bell') sfx.bell();
    if (ev === 'rescue') sfx.draft();
    if (E.checkObjective(G)) { queueLedger(); return; }
    refreshOverlays();
    return;
  }
  // Select a hero (or inspect an enemy).
  if (occ?.side === 'hero' && !occ.captive) { selectHero(occ); sfx.select(); return; }
  if (occ) { ui.hoverUnit = occ; return; }
  selectHero(null);
}

function handleButton(id) {
  const G = app.G, ui = app.ui;
  if (id === 'ui:help') { app.showHelp = true; return; }
  if (id === 'ui:closehelp') { app.showHelp = false; return; }
  if (id === 'ui:mute') { app.muted = !app.muted; setMuted(app.muted); return; }
  if (id === 'ui:pause') { app.paused = true; return; }
  if (id === 'pause:resume') { app.paused = false; return; }
  if (id === 'pause:restart') { app.paused = false; startBattle(G.mission, app.mode); return; }
  if (id === 'pause:menu' || id === 'ledger:menu') { app.paused = false; app.screen = 'menu'; stageMenuBackdrop(); return; }
  if (id.startsWith('diff:')) { app.difficulty = DIFFICULTIES.find((d) => d.id === id.slice(5)); sfx.select(); return; }
  if (id.startsWith('mission:')) {
    app.missionIndex = Number(id.slice(8)); app.mode = 'campaign'; app.modeLabel = 'Campaign';
    app.pendingMission = MISSIONS[app.missionIndex]; app.screen = 'briefing'; sfx.select(); return;
  }
  if (id === 'mode:campaign') {
    app.missionIndex = Math.min(app.save.unlocked, MISSIONS.length - 1);
    app.mode = 'campaign'; app.modeLabel = 'Campaign';
    app.pendingMission = MISSIONS[app.missionIndex]; app.screen = 'briefing'; return;
  }
  if (id === 'mode:skirmish') {
    app.mode = 'skirmish'; app.modeLabel = 'Skirmish';
    app.skirmishIndex = ((app.skirmishIndex ?? -1) + 1) % MISSIONS.length;
    const base = MISSIONS[app.skirmishIndex];
    app.pendingMission = { ...base, heroes: Object.keys(CLASSES), spawn: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 4], [1, 5]] };
    app.screen = 'briefing'; return;
  }
  if (id === 'mode:daily') {
    app.mode = 'daily'; app.modeLabel = 'Daily Seed';
    app.pendingMission = E.dailyMission(dailySeed()); app.screen = 'briefing'; return;
  }
  if (id === 'mode:endless') {
    app.mode = 'endless'; app.modeLabel = 'Endless'; app.runBoons = [];
    app.pendingMission = E.endlessMission(); app.screen = 'briefing'; return;
  }
  if (id === 'brief:begin') { startBattle(app.pendingMission, app.mode); return; }
  if (id === 'brief:back') { app.screen = 'menu'; return; }
  if (id.startsWith('boon:')) {
    const boonId = id.slice(5);
    if (app.mode === 'endless') app.runBoons.push(boonId);
    else { app.save.boons.push(boonId); storeSave(); }
    sfx.draft();
    const next = app.draftNext; app.draftNext = null;
    if (next) next();
    return;
  }
  if (id === 'ledger:next') {
    app.draftChoices = E.draftChoices(G, app.save.boons);
    app.draftSub = `${G.mission.name} cleared — draft 1 of 3 boons for the road ahead.`;
    app.draftNext = () => {
      app.missionIndex = app.nextMissionIndex;
      app.pendingMission = MISSIONS[app.missionIndex];
      app.screen = 'briefing';
    };
    app.screen = 'draft'; sfx.draft(); return;
  }
  if (id === 'ledger:retry') { startBattle(G.mission, app.mode); return; }
  // Battle actions.
  if (!G || G.phase !== 'player' || app.animating) return;
  const sel = ui.selected;
  if (id === 'act:endturn') { doEndTurn(); return; }
  if (!sel) return;
  if (id === 'act:attack') { ui.mode = 'attack'; ui.abilityId = null; refreshOverlays(); sfx.select(); return; }
  if (id === 'act:wait') { sel.acted = true; sel.moved = true; ui.undo = null; nextHero(); return; }
  if (id === 'act:undo' && ui.undo) {
    const { unit, x, y } = ui.undo;
    unit.x = x; unit.y = y; unit.px = x; unit.py = y; unit.moved = false; unit.animPath = null;
    ui.undo = null; sfx.select(); refreshOverlays(); return;
  }
  if (id.startsWith('ability:')) {
    const aid = id.slice(8), ab = ABILITIES[aid];
    if (['aoe-adjacent', 'buff-ally', 'guard', 'tide'].includes(ab.kind)) {
      const res = E.useAbility(G, sel, aid, null);
      if (res.ok) { sel.acted = true; ui.undo = null; afterAction(res.sound); if (sel.moved) nextHero(); }
      return;
    }
    ui.mode = 'ability'; ui.abilityId = aid; refreshOverlays(); sfx.select();
  }
}

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { app.showHelp = !app.showHelp; return; }
  if (k === 'm') { app.muted = !app.muted; setMuted(app.muted); return; }
  if (app.screen === 'draft' && ['1', '2', '3'].includes(k)) {
    const b = app.draftChoices[Number(k) - 1];
    if (b) handleButton('boon:' + b.id);
    return;
  }
  if (app.screen !== 'battle') return;
  if (k === 'p' || k === 'escape') { app.paused = !app.paused; return; }
  if (app.paused || app.showHelp) return;
  if (k === 'enter' || k === ' ') { ev.preventDefault(); doEndTurn(); }
  else if (k === 'tab') { ev.preventDefault(); nextHero(); }
  else if (k === 'u') handleButton('act:undo');
  else if (['1', '2', '3'].includes(k) && app.ui.selected) {
    const aid = CLASSES[app.ui.selected.kind].abilities[Number(k) - 1];
    if (aid) handleButton('ability:' + aid);
  }
});

// ---- Animation loop --------------------------------------------------------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const G = app.G;
  if (!app.paused && G) {
    for (const u of G.units) {
      if (u.flash > 0) u.flash -= dt;
      if (u.lunge > 0) u.lunge -= dt;
      if (u.animPath?.length) {
        const [tx, ty] = u.animPath[0];
        const dx = tx - u.px, dy = ty - u.py, d = Math.hypot(dx, dy), step = dt * 6.5;
        if (d <= step) { u.px = tx; u.py = ty; u.animPath.shift(); }
        else { u.px += (dx / d) * step; u.py += (dy / d) * step; }
      } else { u.px += (u.x - u.px) * Math.min(1, dt * 14); u.py += (u.y - u.py) * Math.min(1, dt * 14); }
    }
    for (const f of G.floaters) f.t += dt;
    G.floaters = G.floaters.filter((f) => f.t < f.life);
    for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt; }
    G.particles = G.particles.filter((p) => p.t < p.life);
    if (G.banner) G.banner.t += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 1.6);
    if (app.animating && app.screen === 'battle') stepEnemyPhase(now);
    if (app.ledgerAt && now >= app.ledgerAt) { app.ledgerAt = 0; app.screen = 'ledger'; }
  }
  app.buttons = [];
  drawScene(app, ctx, now / 1000);
  requestAnimationFrame(frame);
}

// ---- Screenshot staging (?shot=battle|forecast|draft|boss) ----------------
// Real renders of the game's own scenes, posed mid-action for the dossier.
function place(u, x, y, hp) { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; }
function stageShot(name) {
  app.save = { unlocked: 6, boons: ['swift', 'keen'], heroes: {}, bestEndless: 2400 };
  if (name === 'draft') {
    app.mode = 'campaign';
    app.G = E.createBattle({ mission: MISSIONS[4], difficulty: app.difficulty, seed: SEED });
    app.draftChoices = BOONS.filter((b) => ['waders', 'leech', 'second'].includes(b.id));
    app.draftSub = '5 · Ring the Tide Bells cleared — draft 1 of 3 boons for the road ahead.';
    app.screen = 'draft';
    return;
  }
  if (name === 'boss') {
    app.mode = 'campaign'; app.missionIndex = 6;
    startBattle(MISSIONS[6], 'campaign');
    const G = app.G;
    G.floodLevel = 2; G.floodGauge = 2; G.turn = 6;
    const hs = E.heroes(G);
    const spots = [[4, 4], [1, 1], [3, 6], [5, 4], [6, 3], [2, 7], [6, 5], [4, 6]];
    hs.forEach((u, i) => place(u, spots[i][0], spots[i][1], Math.ceil(u.maxHp * (0.55 + (i % 3) * 0.18))));
    const warden = E.enemies(G).find((e) => e.boss);
    place(warden, 8, 4, 34); warden.bossPhase = 1;
    E.enemies(G).filter((e) => !e.boss).forEach((e, i) => place(e, [9, 10, 9, 10, 8, 11][i], [2, 3, 6, 6, 7, 5][i]));
    hs[5].status.shield = 10; hs[0].status.buffAtk = 3; hs[0].status.buffTurns = 2;
    G.banner = { text: 'THE FLOOD RISES — level 2', sub: 'Only high ground and shrines stay dry. Slay the Warden!', t: 0.6, color: '#7fd4ff' };
    E.floater(G, 8, 4, 'CRIT 14', '#ffdf5e', true);
    E.floater(G, 6, 5, 'INTO THE FLOOD +4', '#7fd4ff', true);
    E.burst(G, 8, 4, '#7fd4ff', 22, 2.6);
    selectHero(hs[5]);
    E.log(G, 'Ivo chains lightning across the pack.');
    E.log(G, 'The Floodwarden summons drowned thralls!');
    return;
  }
  if (name === 'forecast') {
    app.mode = 'campaign'; app.missionIndex = 3;
    startBattle(MISSIONS[3], 'campaign');
    const G = app.G;
    G.floodLevel = 1; G.floodGauge = 1; G.turn = 3;
    const hs = E.heroes(G);
    const spots = [[5, 4], [4, 2], [5, 6], [6, 4], [4, 5]];
    hs.forEach((u, i) => place(u, spots[i][0], spots[i][1]));
    const archer = hs[1];
    const priest = E.enemies(G).find((e) => e.kind === 'priest');
    place(priest, 7, 2, 7); // forecast reads LETHAL
    E.enemies(G).filter((e) => e !== priest).forEach((e, i) => place(e, [8, 9, 10, 8, 7, 9][i], [3, 5, 1, 4, 0, 7][i]));
    G.banner = null;
    selectHero(archer);
    app.ui.forecast = E.forecast(G, archer, priest, ABILITIES.pierce);
    app.ui.forecastTarget = priest;
    app.ui.hover = { x: priest.x, y: priest.y };
    E.floater(G, 6, 4, 'HOLDING THE LINE', '#ffe27a', true);
    E.log(G, 'Halla holds the line (+5 DEF, taunt).');
    E.log(G, 'The flood rises to level 1!');
    return;
  }
  // battle (cover): mission 5, bells, mid-action with flood + highlights.
  app.mode = 'campaign'; app.missionIndex = 4;
  startBattle(MISSIONS[4], 'campaign');
  const G = app.G;
  G.floodLevel = 1; G.floodGauge = 2; G.turn = 4;
  G.bells.add(E.key(2, 0));
  const hs = E.heroes(G);
  const spots = [[4, 3], [5, 4], [4, 5], [3, 2], [5, 6], [6, 5]];
  hs.forEach((u, i) => place(u, spots[i][0], spots[i][1], Math.ceil(u.maxHp * (0.65 + (i % 3) * 0.15))));
  E.enemies(G).forEach((e, i) => place(e, [8, 7, 8, 9, 10, 8, 7, 10][i], [4, 3, 6, 2, 5, 0, 7, 7][i],
    Math.ceil(e.maxHp * (0.5 + (i % 3) * 0.2))));
  hs[1].status.buffAtk = 3; hs[1].status.buffTurns = 2;
  E.enemies(G)[1].status.poison = 2;
  E.enemies(G)[3].status.burn = 1;
  G.banner = null;
  selectHero(hs[1]); // Banner Knight selected: move + attack overlays visible
  E.floater(G, 7, 3, 'CRIT 13', '#ffdf5e', true);
  E.floater(G, 2, 1, 'BELL RUNG 1/3', '#ffe27a', true);
  E.burst(G, 7, 3, '#ffd166', 20, 2.6);
  E.log(G, 'Ser Brine crits Drowned Thrall for 13.');
  E.log(G, 'Pell rings a tide bell (1/3). The flood hesitates.');
}

if (SHOT) {
  stageShot(SHOT);
  if (app.G) for (const f of app.G.floaters) f.t = -0.9;
}
requestAnimationFrame(frame);

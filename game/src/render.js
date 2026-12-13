// Tideglass Banner — canvas renderer: board, terrain, unit silhouettes,
// flood telegraphs, initiative bar, forecast panel and every screen.
// Immediate-mode UI: drawing registers clickable buttons into app.buttons.

import { COLS, ROWS, TERRAIN, CLASSES, ENEMIES, ABILITIES, MISSIONS, DIFFICULTIES } from './data.js';
import { terrainAt, isFlooded, willDrown, unitAt, key, objectiveText, heroes, enemies } from './engine.js';

export const W = 1280, H = 720, TILE = 64, BX = 20, BY = 104;
export const tileCenter = (x, y) => [BX + x * TILE + TILE / 2, BY + y * TILE + TILE / 2];

const INK = '#17303a', CREAM = '#fff6e0', PANEL = '#14424f', PANEL2 = '#1b5566', GOLD = '#ffc93c';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, { size = 16, color = CREAM, align = 'left', bold = true, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${bold ? '700' : '400'} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.restore();
}
function wrap(ctx, s, x, y, maxW, size, color, lh = size * 1.35, align = 'left') {
  ctx.font = `400 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(ctx, line, x, yy, { size, color, bold: false, align }); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, { size, color, bold: false, align });
  return yy + lh;
}
export function button(app, ctx, x, y, w, h, id, label, { color = PANEL2, textColor = CREAM, size = 16, disabled = false, sub = null } = {}) {
  const hover = !disabled && app.mouse.x >= x && app.mouse.x < x + w && app.mouse.y >= y && app.mouse.y < y + h;
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = disabled ? '#3a4a4f' : hover ? '#2a7d94' : color;
  ctx.fill();
  ctx.strokeStyle = hover ? GOLD : 'rgba(255,246,224,0.35)'; ctx.lineWidth = hover ? 2.5 : 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 - (sub ? 9 : 0), { size, color: disabled ? '#8aa0a6' : textColor, align: 'center' });
  if (sub) text(ctx, sub, x + w / 2, y + h / 2 + 13, { size: 12, color: '#bfe3ec', align: 'center', bold: false });
  ctx.restore();
  if (!disabled) app.buttons.push({ x, y, w, h, id });
  return hover;
}
// Deterministic per-tile decoration hash (no RNG state to desync shots).
const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };

function drawTerrain(ctx, G, x, y, time) {
  const ch = G.grid[y][x], t = TERRAIN[ch];
  const px = BX + x * TILE, py = BY + y * TILE;
  ctx.fillStyle = (x + y) % 2 ? t.color : t.edge;
  ctx.globalAlpha = (x + y) % 2 ? 1 : 0.55;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(23,48,58,0.18)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === '.' || ch === ',') {
    ctx.strokeStyle = ch === ',' ? '#8aa84e' : '#6db34e'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + hash(x, y, i) * 44, gy = py + 14 + hash(x, y, i + 9) * 40;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 9); ctx.stroke();
    }
    if (ch === ',') { // marsh reeds + puddle: this drowns first
      ctx.fillStyle = 'rgba(80,180,220,0.35)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 12, 20, 7, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7a9a3e';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 12, cy + 14); ctx.lineTo(cx + i * 12 + 2, cy - 8); ctx.stroke(); }
    }
  } else if (ch === 'f') {
    for (const [ox, oy, s] of [[-14, 8, 1], [12, 4, 0.85], [0, -12, 1.1]]) {
      ctx.fillStyle = '#2e6b34';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 22 * s); ctx.lineTo(cx + ox - 13 * s, cy + oy + 10 * s); ctx.lineTo(cx + ox + 13 * s, cy + oy + 10 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3f8a46';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 22 * s); ctx.lineTo(cx + ox - 8 * s, cy + oy + 2 * s); ctx.lineTo(cx + ox + 8 * s, cy + oy + 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4a2a'; ctx.fillRect(cx + ox - 2.5, cy + oy + 9 * s, 5, 8);
    }
    text(ctx, '+2 cover', cx, py + TILE - 8, { size: 10, color: 'rgba(255,246,224,0.85)', align: 'center' });
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(150,115,40,0.65)'; ctx.lineWidth = 2.5;
    for (const r of [24, 16, 8]) { ctx.beginPath(); ctx.ellipse(cx, cy + 6, r, r * 0.55, 0, Math.PI, 0); ctx.stroke(); }
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.moveTo(cx, cy - 20); ctx.lineTo(cx - 7, cy - 8); ctx.lineTo(cx + 7, cy - 8); ctx.closePath(); ctx.fill();
    text(ctx, 'HIGH +1', cx, py + TILE - 8, { size: 10, color: '#7a5c14', align: 'center' });
  } else if (ch === '#') {
    ctx.fillStyle = '#8d86a0'; rr(ctx, px + 5, py + 8, TILE - 10, TILE - 14, 4); ctx.fill();
    ctx.fillStyle = '#a49db8'; rr(ctx, px + 5, py + 8, TILE - 10, 14, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(60,54,80,0.6)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 5, py + 8 + i * 12); ctx.lineTo(px + TILE - 5, py + 8 + i * 12); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(px + 22, py + 8); ctx.lineTo(px + 18, py + 34); ctx.lineTo(px + 26, py + 52); ctx.stroke();
  } else if (ch === '~') {
    drawWater(ctx, px, py, time, 1);
  } else if (ch === 's') {
    ctx.fillStyle = '#fff8dd'; ctx.beginPath(); ctx.arc(cx, cy - 4, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy - 4, 17, 0, 7); ctx.stroke();
    ctx.fillStyle = '#c9a13c';
    for (const ox of [-20, 20]) ctx.fillRect(cx + ox - 3, cy - 22, 6, 36);
    text(ctx, 'SHRINE', cx, py + TILE - 8, { size: 10, color: '#7a5c14', align: 'center' });
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    ctx.strokeStyle = `rgba(255,201,60,${0.35 + pulse * 0.4})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 22 + pulse * 4, 0, 7); ctx.stroke();
  } else if (ch === 'b') {
    const claimed = G.bells.has(key(x, y));
    ctx.fillStyle = claimed ? GOLD : '#8a7a4a';
    ctx.beginPath(); ctx.moveTo(cx, cy - 20); ctx.quadraticCurveTo(cx + 15, cy - 6, cx + 13, cy + 10); ctx.lineTo(cx - 13, cy + 10); ctx.quadraticCurveTo(cx - 15, cy - 6, cx, cy - 20); ctx.fill();
    ctx.fillStyle = claimed ? '#fff3cf' : '#6b5c34'; ctx.beginPath(); ctx.arc(cx, cy + 14, 5, 0, 7); ctx.fill();
    text(ctx, claimed ? 'BELL ✓' : 'BELL', cx, py + TILE - 8, { size: 10, color: '#6b5514', align: 'center' });
  } else if (ch === 'x') {
    ctx.fillStyle = '#a97e4d';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4, py + 8 + i * 14, TILE - 8, 10);
    ctx.fillStyle = '#7a5a34'; ctx.beginPath(); ctx.moveTo(cx + 16, cy - 22); ctx.lineTo(cx + 16, cy + 12); ctx.lineTo(cx - 4, cy + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.moveTo(cx + 14, cy - 20); ctx.lineTo(cx + 14, cy + 8); ctx.lineTo(cx - 12, cy + 8); ctx.closePath(); ctx.fill();
    text(ctx, 'BOAT', cx, py + TILE - 8, { size: 10, color: '#5c4020', align: 'center' });
  }
  // Flood water over drowned tiles + telegraph for the next band.
  if (isFlooded(G, x, y)) drawWater(ctx, px, py, time, 0.82);
  else if (willDrown(G, x, y) && G.floodGauge > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.fillStyle = `rgba(255,140,40,${0.10 + pulse * 0.08})`; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = `rgba(224,106,0,${0.75 + pulse * 0.25})`;
    ctx.beginPath(); ctx.moveTo(px + TILE, py); ctx.lineTo(px + TILE - 17, py); ctx.lineTo(px + TILE, py + 17); ctx.closePath(); ctx.fill();
    text(ctx, '!', px + TILE - 6, py + 7, { size: 11, color: '#fff', align: 'center' });
  }
}

function drawWater(ctx, px, py, time, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#3db3e8'); grad.addColorStop(1, '#1777b8');
  ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 18 + Math.sin(time * 2.2 + px * 0.05 + i) * 2.5;
    ctx.beginPath();
    for (let wx = 0; wx <= TILE; wx += 8) {
      const yy = wy + Math.sin((wx + time * 60 + i * 30) * 0.16) * 2.2;
      wx === 0 ? ctx.moveTo(px + wx, yy) : ctx.lineTo(px + wx, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Distinct silhouettes per class/kind: heroes get a banner pennant and a
// bright shield-body; enemies are jagged drowned shapes with horns/fins.
export function drawUnit(ctx, u, time, { selected = false, dimmed = false, scale = 1 } = {}) {
  const [cx0, cy0] = tileCenter(u.px, u.py);
  let cx = cx0, cy = cy0 + Math.sin(time * 2.6 + u.id * 1.7) * 1.6;
  if (u.lunge > 0) {
    const [tx, ty] = tileCenter(u.lungeTx ?? u.x, u.lungeTy ?? u.y);
    const k = Math.sin((0.22 - u.lunge) / 0.22 * Math.PI) * 0.34;
    cx += (tx - cx0) * k; cy += (ty - cy0) * k;
  }
  const s = (u.boss ? 1.38 : 1) * scale;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  if (dimmed) ctx.globalAlpha = 0.45;
  // Shadow + selection / side ring.
  ctx.fillStyle = 'rgba(10,30,40,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = selected ? GOLD : u.side === 'hero' ? 'rgba(255,201,60,0.85)' : 'rgba(255,90,70,0.8)';
  ctx.lineWidth = selected ? 3.5 : 2;
  ctx.beginPath(); ctx.ellipse(0, 24, selected ? 25 : 22, 8.5, 0, 0, 7); ctx.stroke();
  const flash = u.flash > 0;
  const body = flash ? '#ffffff' : u.color, dark = flash ? '#ffd9d9' : u.dark;
  if (u.side === 'hero') {
    // Banner pole + pennant.
    ctx.strokeStyle = '#5c4830'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-17, 22); ctx.lineTo(-17, -30); ctx.stroke();
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.moveTo(-17, -30); ctx.lineTo(2, -24 + Math.sin(time * 6 + u.id) * 2); ctx.lineTo(-17, -17); ctx.closePath(); ctx.fill();
    // Shield body.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.quadraticCurveTo(17, -18, 16, -2); ctx.quadraticCurveTo(15, 16, 0, 24);
    ctx.quadraticCurveTo(-15, 16, -16, -2); ctx.quadraticCurveTo(-17, -18, 0, -22); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(17, -18, 16, -2); ctx.lineTo(-16, -2); ctx.quadraticCurveTo(-17, -18, 0, -22); ctx.fill();
    // Face.
    ctx.fillStyle = '#ffe0bd'; ctx.beginPath(); ctx.arc(0, -12, 8, 0, 7); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-3, -12, 1.4, 0, 7); ctx.arc(3, -12, 1.4, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, -9, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    drawWeapon(ctx, u, body, dark, time);
  } else {
    // Drowned jagged body.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    for (const [ox, oy] of [[13, -14], [10, -4], [18, 4], [11, 12], [14, 23], [4, 18], [0, 25], [-5, 18], [-14, 23], [-11, 12], [-18, 4], [-10, -4], [-13, -14]]) ctx.lineTo(ox, oy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
    // Horns / fins.
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-9, -18); ctx.quadraticCurveTo(-20, -30, -13, -34); ctx.quadraticCurveTo(-6, -27, -4, -19); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, -18); ctx.quadraticCurveTo(20, -30, 13, -34); ctx.quadraticCurveTo(6, -27, 4, -19); ctx.closePath(); ctx.fill();
    if (u.fly) { // harpy wings
      const flap = Math.sin(time * 9 + u.id) * 7;
      ctx.fillStyle = 'rgba(255,240,200,0.9)';
      ctx.beginPath(); ctx.moveTo(-12, -8); ctx.quadraticCurveTo(-34, -22 - flap, -30, 2); ctx.quadraticCurveTo(-20, -2, -12, 4); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, -8); ctx.quadraticCurveTo(34, -22 - flap, 30, 2); ctx.quadraticCurveTo(20, -2, 12, 4); ctx.closePath(); ctx.fill();
    }
    if (u.kind === 'shellback') { // shell dome
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 2, 17, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 2;
      for (const ox of [-10, 0, 10]) { ctx.beginPath(); ctx.moveTo(ox, -14); ctx.lineTo(ox, 2); ctx.stroke(); }
    }
    // Glowing eyes.
    ctx.fillStyle = u.boss ? '#7fd4ff' : '#ffd166';
    ctx.beginPath(); ctx.arc(-4.5, -11, 2.4, 0, 7); ctx.arc(4.5, -11, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(10,25,35,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(5, -3); ctx.stroke();
    for (const ox of [-3.5, 0, 3.5]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ox - 1.4, -3); ctx.lineTo(ox + 1.4, -3); ctx.lineTo(ox, 1.5); ctx.closePath(); ctx.fill(); }
    if (u.boss) { // crown of coral
      ctx.fillStyle = '#ff8a7a';
      for (const ox of [-11, -4, 3, 10]) { ctx.beginPath(); ctx.moveTo(ox - 3, -26); ctx.lineTo(ox, -40 - Math.abs(ox)); ctx.lineTo(ox + 3, -26); ctx.closePath(); ctx.fill(); }
    }
  }
  ctx.restore();
  // Glyph badge + HP bar + status pips (unscaled, above the tile).
  const bw = 46 * s, bx = cx - bw / 2, by = cy - 44 * s;
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'rgba(10,30,40,0.78)'; rr(ctx, bx, by, bw, 11, 5); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5ee06e' : frac > 0.25 ? '#ffc93c' : '#ff5a47';
  if (frac > 0) { rr(ctx, bx + 1.5, by + 1.5, (bw - 3) * frac, 8, 4); ctx.fill(); }
  if (u.status.shield > 0) { ctx.fillStyle = '#9fd8ff'; rr(ctx, bx + 1.5, by - 5, Math.min(bw - 3, u.status.shield * 2.2), 4, 2); ctx.fill(); }
  text(ctx, `${u.hp}`, cx, by + 5.5, { size: 10, color: '#fff', align: 'center' });
  ctx.fillStyle = u.side === 'hero' ? GOLD : '#ff7a63';
  ctx.beginPath(); ctx.arc(bx - 2, by + 5, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(10,30,40,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, u.glyph, bx - 2, by + 5.5, { size: 11, color: INK, align: 'center' });
  const pips = [];
  if (u.status.poison > 0) pips.push(['☠', '#c39bff']);
  if (u.status.burn > 0) pips.push(['♨', '#ffab5e']);
  if (u.status.freeze > 0) pips.push(['❄', '#aee6ff']);
  if (u.status.guard > 0) pips.push(['⛨', '#ffe27a']);
  if (u.soggy) pips.push(['≈', '#7fd4ff']);
  pips.forEach(([g, c], i) => text(ctx, g, bx + bw + 8 + i * 14, by + 5, { size: 13, color: c, align: 'center' }));
  if (u.captive) {
    ctx.save(); ctx.font = '800 30px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,30,40,0.9)'; ctx.strokeText('!', cx + 24, cy - 34);
    ctx.fillStyle = '#ffdf5e'; ctx.fillText('!', cx + 24, cy - 34); ctx.restore();
  }
  ctx.restore();
}

function drawWeapon(ctx, u, body, dark, time) {
  const w = CLASSES[u.kind]?.weapon;
  ctx.save();
  ctx.translate(15, 2); ctx.rotate(0.5 + Math.sin(time * 2.6 + u.id) * 0.06);
  if (w === 'sword' || w === 'dagger') {
    ctx.fillStyle = '#e8eef2'; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(3.5, -4); ctx.lineTo(-3.5, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6c1e'; ctx.fillRect(-6, -4, 12, 3.5); ctx.fillRect(-1.8, 0, 3.6, 9);
  } else if (w === 'bow') {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-4, -4, 15, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(1.5, -18); ctx.lineTo(1.5, 10); ctx.stroke();
  } else if (w === 'orb' || w === 'rod' || w === 'staff') {
    ctx.strokeStyle = '#5c4830'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -16); ctx.stroke();
    const glow = 0.6 + 0.4 * Math.sin(time * 4 + u.id);
    ctx.fillStyle = body; ctx.globalAlpha = glow;
    ctx.beginPath(); ctx.arc(0, -20, 6.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -20, 6.5, 0, 7); ctx.stroke();
  } else if (w === 'shield') {
    ctx.fillStyle = dark; rr(ctx, -4, -16, 17, 30, 6); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; rr(ctx, -4, -16, 17, 30, 6); ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(4.5, -1, 4, 0, 7); ctx.fill();
  } else if (w === 'flask') {
    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.arc(0, 2, 8, 0, 7); ctx.fill();
    ctx.fillRect(-2.5, -12, 5, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-3, -1, 2.6, 0, 7); ctx.fill();
  }
  ctx.restore();
}

export function drawBoard(app, ctx, time) {
  const G = app.G, ui = app.ui;
  // Board frame.
  ctx.fillStyle = '#0e3542'; rr(ctx, BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(ctx, G, x, y, time);
  // Movement / attack overlays.
  if (ui.reach && G.phase === 'player') {
    for (const t of ui.reach.values()) {
      if (t.cost === 0) continue;
      const px = BX + t.x * TILE, py = BY + t.y * TILE;
      ctx.fillStyle = 'rgba(64,200,255,0.40)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,230,255,0.9)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (ui.attackSet && G.phase === 'player') {
    for (const k of ui.attackSet) {
      const [x, y] = k.split(',').map(Number);
      const px = BX + x * TILE, py = BY + y * TILE;
      const hasFoe = unitAt(G, x, y)?.side === 'enemy';
      ctx.fillStyle = hasFoe ? 'rgba(255,60,40,0.55)' : 'rgba(255,90,70,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,90,0.95)'; ctx.lineWidth = hasFoe ? 2.6 : 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (ui.aoePreview) {
    for (const [x, y] of ui.aoePreview) {
      ctx.fillStyle = 'rgba(255,170,40,0.4)';
      ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Path preview dots.
  if (ui.pathPreview?.length > 1) {
    ctx.fillStyle = '#fff';
    for (const [x, y] of ui.pathPreview.slice(1)) {
      const [cx, cy] = tileCenter(x, y);
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#1777b8'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // Hover tile.
  if (ui.hover && G.phase === 'player') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BX + ui.hover.x * TILE + 2, BY + ui.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  // Units sorted by row for overlap sanity.
  const sorted = [...G.units].filter((u) => u.alive && !u.escaped).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    drawUnit(ctx, u, time, {
      selected: ui.selected === u,
      dimmed: u.side === 'hero' && u.acted && u.moved && G.phase === 'player',
    });
  }
  // Target reticle on forecast target.
  if (ui.forecastTarget?.alive) {
    const [cx, cy] = tileCenter(ui.forecastTarget.px, ui.forecastTarget.py);
    const r = 30 + Math.sin(time * 6) * 3;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
    for (const a of [0.4, 1.97, 3.54, 5.11]) { ctx.beginPath(); ctx.arc(cx, cy, r, a, a + 0.75); ctx.stroke(); }
    ctx.strokeStyle = '#ffdf5e'; ctx.lineWidth = 3.5;
    for (const a of [0.4, 1.97, 3.54, 5.11]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, a, a + 0.75); ctx.stroke();
    }
  }
  // Particles + floaters.
  for (const p of G.particles) {
    const [cx, cy] = [BX + p.x * TILE, BY + p.y * TILE];
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx, cy, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    const [cx, cy] = tileCenter(f.x, f.y);
    const rise = f.t * 44, alpha = Math.max(0, 1 - (f.t / f.life) ** 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${f.big ? 25 : 19}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(10,30,40,0.85)';
    ctx.strokeText(f.text, cx, cy - 52 - rise);
    ctx.fillStyle = f.color; ctx.fillText(f.text, cx, cy - 52 - rise);
    ctx.restore();
  }
}

// ---- Battle chrome: top bar, right panel, banner -------------------------
function drawTopBar(app, ctx, time) {
  const G = app.G;
  ctx.fillStyle = PANEL; rr(ctx, 12, 10, W - 24, 82, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,60,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'TIDEGLASS BANNER', 30, 32, { size: 25, color: GOLD });
  text(ctx, G.mission.name, 30, 62, { size: 16, color: CREAM });
  // Phase pill + turn.
  const phaseLabel = G.phase === 'player' ? 'YOUR PHASE' : G.phase === 'enemy' ? 'ENEMY PHASE' : 'BATTLE OVER';
  ctx.fillStyle = G.phase === 'player' ? '#2e9e5b' : '#c0453a';
  rr(ctx, 330, 22, 168, 34, 17); ctx.fill();
  text(ctx, phaseLabel, 414, 39, { size: 16, align: 'center' });
  text(ctx, `Turn ${G.turn}${G.mission.turns ? ' / ' + G.mission.turns : ''}`, 414, 72, { size: 15, color: '#bfe3ec', align: 'center' });
  // Objective.
  text(ctx, 'OBJECTIVE', 530, 30, { size: 12, color: '#8fd0e0' });
  wrap(ctx, objectiveText(G), 530, 52, 330, 16, CREAM, 20);
  // Flood meter: the twist, always visible.
  const fx = 900;
  text(ctx, `FLOOD LEVEL ${G.floodLevel}`, fx, 30, { size: 17, color: '#7fd4ff' });
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < G.floodLevel ? '#2e9fd8' : 'rgba(127,212,255,0.22)';
    rr(ctx, fx + i * 52, 44, 46, 15, 6); ctx.fill();
    text(ctx, ['marsh', 'plain', 'high'][i], fx + i * 52 + 23, 72, { size: 11, color: '#8fd0e0', align: 'center' });
  }
  text(ctx, G.floodLevel >= 3 ? 'The sea has it all' : `next rise: ${G.killsPerRise - G.floodGauge} kill${G.killsPerRise - G.floodGauge === 1 ? '' : 's'}`,
    fx + 170, 30, { size: 15, color: '#ffb27a' });
  for (let i = 0; i < G.killsPerRise; i++) {
    ctx.fillStyle = i < G.floodGauge ? '#ffb27a' : 'rgba(255,178,122,0.25)';
    ctx.beginPath(); ctx.arc(fx + 178 + i * 22, 52, 8, 0, 7); ctx.fill();
    text(ctx, '☠', fx + 178 + i * 22, 52.5, { size: 11, color: INK, align: 'center' });
  }
  text(ctx, 'kills raise the flood', fx + 170, 72, { size: 12, color: '#8fd0e0', bold: false });
}

function drawInitiative(app, ctx, x, y, w) {
  const G = app.G;
  text(ctx, 'TURN ORDER', x, y, { size: 13, color: '#8fd0e0' });
  const order = [...G.units].filter((u) => u.alive && !u.escaped)
    .sort((a, b) => (a.side === b.side ? b.speed - a.speed : a.side === 'hero' ? -1 : 1));
  const cell = Math.min(34, (w - 4) / Math.max(1, order.length));
  order.forEach((u, i) => {
    const cx = x + i * cell + cell / 2, cy = y + 26;
    const done = u.side === 'hero' ? (u.acted && u.moved) : u.acted;
    ctx.fillStyle = u.color; ctx.globalAlpha = done ? 0.35 : 1;
    ctx.beginPath(); ctx.arc(cx, cy, cell / 2 - 2, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = app.ui.selected === u ? GOLD : u.side === 'hero' ? '#ffe27a' : '#ff7a63';
    ctx.lineWidth = app.ui.selected === u ? 3 : 1.6; ctx.stroke();
    text(ctx, u.glyph, cx, cy + 0.5, { size: 13, color: INK, align: 'center' });
    if (u.captive) text(ctx, '!', cx, cy - cell / 2 - 4, { size: 13, color: '#ffdf5e', align: 'center' });
  });
  text(ctx, G.phase === 'player' ? 'heroes act in any order →' : 'enemies act by speed →', x, y + 52, { size: 12, color: '#8fd0e0', bold: false });
}

function drawUnitCard(app, ctx, x, y, w, u) {
  ctx.fillStyle = PANEL2; rr(ctx, x, y, w, 108, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,224,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 30, y + 30, 21, 0, 7); ctx.fill();
  ctx.strokeStyle = u.dark; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, u.glyph, x + 30, y + 31, { size: 20, color: INK, align: 'center' });
  text(ctx, u.name, x + 60, y + 22, { size: 19, color: CREAM });
  text(ctx, `${u.className}${u.side === 'hero' ? ' · Lv ' + u.level : ''}${u.captive ? ' · CAPTIVE' : ''}`, x + 60, y + 44, { size: 13, color: '#bfe3ec', bold: false });
  // HP bar.
  ctx.fillStyle = 'rgba(10,30,40,0.7)'; rr(ctx, x + 14, y + 60, w - 28, 16, 7); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5ee06e' : frac > 0.25 ? '#ffc93c' : '#ff5a47';
  if (frac) { rr(ctx, x + 16, y + 62, (w - 32) * frac, 12, 6); ctx.fill(); }
  text(ctx, `HP ${u.hp}/${u.maxHp}${u.status.shield ? '  +' + u.status.shield + ' shield' : ''}`, x + w / 2, y + 68, { size: 12.5, align: 'center' });
  const stats = `ATK ${u.atk}${u.status.buffTurns ? '+' + u.status.buffAtk : ''}   DEF ${u.def}   MOVE ${u.move}   RNG ${u.range[0]}–${u.range[1]}   SPD ${u.speed}`;
  text(ctx, stats, x + 14, y + 92, { size: 14.5, color: '#ffe9b0' });
  const st = [];
  if (u.status.poison) st.push(`poison ${u.status.poison}`);
  if (u.status.burn) st.push(`burn ${u.status.burn}`);
  if (u.status.freeze) st.push('FROZEN');
  if (u.status.guard) st.push('guarding');
  if (u.soggy) st.push('soggy −2 move');
  if (st.length) text(ctx, st.join(' · '), x + w - 14, y + 22, { size: 12.5, color: '#ffb27a', align: 'right' });
}

function drawForecast(app, ctx, x, y, w) {
  const f = app.ui.forecast, atk = app.ui.selected, def = app.ui.forecastTarget;
  if (!f || !atk || !def) return;
  ctx.fillStyle = '#5c2e1e'; rr(ctx, x, y, w, 96, 12); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '⚔ FORECAST', x + 14, y + 18, { size: 14, color: GOLD });
  text(ctx, `${atk.name} → ${def.name}`, x + w - 14, y + 18, { size: 13.5, color: CREAM, align: 'right' });
  text(ctx, `${f.dmg} dmg`, x + 14, y + 46, { size: 24, color: '#fff' });
  text(ctx, `${f.hit}% hit · ${f.crit}% crit${f.heightBonus ? ' · high ground +1' : ''}${f.cover ? ` · cover −${f.cover}` : ''}`,
    x + 118, y + 46, { size: 14.5, color: '#ffd9b0', bold: false });
  if (f.dmg >= def.hp) text(ctx, 'LETHAL — feeds the flood ☠', x + 14, y + 74, { size: 14, color: '#7fd4ff' });
  else if (f.counter) text(ctx, `counter: ${f.counter.dmg} dmg (${f.counter.hit}%)`, x + 14, y + 74, { size: 14, color: '#ffab5e' });
  else text(ctx, 'no counterattack', x + 14, y + 74, { size: 14, color: '#bfe3ec', bold: false });
  text(ctx, 'click to strike · right-click cancels', x + w - 14, y + 74, { size: 12, color: '#d8c9b8', align: 'right', bold: false });
}

function drawRightPanel(app, ctx, time) {
  const G = app.G, ui = app.ui;
  const x = 808, w = W - x - 14;
  ctx.fillStyle = PANEL; rr(ctx, x - 6, BY - 8, w + 12, ROWS * TILE + 16, 14); ctx.fill();
  drawInitiative(app, ctx, x + 6, BY + 8, w - 12);
  let y = BY + 84;
  const u = ui.selected || ui.hoverUnit;
  if (u) { drawUnitCard(app, ctx, x + 6, y, w - 12, u); y += 118; }
  else {
    ctx.fillStyle = PANEL2; rr(ctx, x + 6, y, w - 12, 108, 12); ctx.fill();
    wrap(ctx, 'Click a hero to move and act. Blue tiles = movement, red = attack range. Every kill raises the flood — finish fights uphill.',
      x + 20, y + 26, w - 40, 15, CREAM, 21);
    y += 118;
  }
  if (ui.forecast) { drawForecast(app, ctx, x + 6, y, w - 12); y += 106; }
  // Action buttons for the selected hero.
  const sel = ui.selected;
  if (sel && sel.side === 'hero' && G.phase === 'player' && !app.animating) {
    const bw = (w - 24) / 2;
    button(app, ctx, x + 6, y, bw, 42, 'act:attack', '⚔ Attack',
      { disabled: sel.acted, color: ui.mode === 'attack' ? '#c0453a' : PANEL2, size: 16 });
    button(app, ctx, x + 18 + bw, y, bw, 42, 'act:wait', 'Wait (end unit)', { disabled: sel.acted && sel.moved, size: 15 });
    y += 50;
    const abilities = CLASSES[sel.kind].abilities;
    abilities.forEach((aid, i) => {
      const ab = ABILITIES[aid], cd = sel.cds[aid] || 0;
      const bx = x + 6 + (i % 2) * (bw + 12), by = y + Math.floor(i / 2) * 50;
      button(app, ctx, bx, by, bw, 42, 'ability:' + aid,
        cd ? `${ab.name} (${cd})` : `✦ ${ab.name}`,
        { disabled: sel.acted || cd > 0, color: ui.abilityId === aid ? '#7a5fd0' : '#274b5e', size: 14.5 });
    });
    y += Math.ceil(abilities.length / 2) * 50 + 2;
    if (ui.abilityId) {
      const ab = ABILITIES[ui.abilityId];
      ctx.fillStyle = 'rgba(122,95,208,0.25)'; rr(ctx, x + 6, y, w - 12, 44, 10); ctx.fill();
      wrap(ctx, `${ab.name}: ${ab.desc} Click a highlighted target.`, x + 16, y + 15, w - 32, 13.5, CREAM, 18);
      y += 52;
    }
    if (ui.undo) {
      button(app, ctx, x + 6, y, w - 12, 38, 'act:undo', '↩ Undo move (U)', { color: '#274b5e', size: 15 });
      y += 46;
    }
  }
  // Combat log.
  const logY = BY + ROWS * TILE - 118;
  text(ctx, 'BATTLE LOG', x + 6, logY, { size: 12, color: '#8fd0e0' });
  G.log.slice(0, 4).forEach((line, i) => {
    wrap(ctx, line, x + 6, logY + 18 + i * 17, w - 12, 12.5, i === 0 ? CREAM : '#9fc4cf', 15);
  });
  // End turn + utility row.
  button(app, ctx, x + 6, BY + ROWS * TILE - 44, w - 12, 44, 'act:endturn',
    G.phase === 'player' ? 'END TURN  ⏎' : 'Enemy phase…',
    { disabled: G.phase !== 'player' || app.animating, color: '#2e9e5b', size: 19 });
}

function drawBanner(app, ctx) {
  const b = app.G?.banner;
  if (!b || b.t > 2.6) return;
  const a = b.t < 0.25 ? b.t / 0.25 : b.t > 2.1 ? Math.max(0, (2.6 - b.t) / 0.5) : 1;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(10,34,44,0.88)'; rr(ctx, W / 2 - 360, 150, 720, 86, 16); ctx.fill();
  ctx.strokeStyle = b.color; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, b.text, W / 2, 182, { size: 30, color: b.color, align: 'center' });
  if (b.sub) text(ctx, b.sub, W / 2, 214, { size: 16, color: CREAM, align: 'center', bold: false });
  ctx.restore();
}

export function drawBattle(app, ctx, time) {
  ctx.fillStyle = '#0a2e3a'; ctx.fillRect(0, 0, W, H);
  drawTopBar(app, ctx, time);
  drawBoard(app, ctx, time);
  drawRightPanel(app, ctx, time);
  text(ctx, 'Click hero → blue tile moves · red tile attacks · 1-3 abilities · U undo · Tab next hero · H help · P pause · M mute',
    BX + 4, H - 18, { size: 13.5, color: '#8fd0e0', bold: false });
  button(app, ctx, W - 252, H - 34, 72, 28, 'ui:help', 'Help', { size: 13 });
  button(app, ctx, W - 172, H - 34, 72, 28, 'ui:pause', 'Pause', { size: 13 });
  button(app, ctx, W - 92, H - 34, 78, 28, 'ui:mute', app.muted ? 'Unmute' : 'Mute', { size: 13 });
  drawBanner(app, ctx);
}

// ---- Screens: menu, briefing, draft, ledger, overlays --------------------
function backdrop(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0e4a5e'); grad.addColorStop(0.55, '#12708a'); grad.addColorStop(1, '#0a3547');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(127,212,255,0.35)'; ctx.lineWidth = 3;
  for (let row = 0; row < 5; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = 560 + row * 34 + Math.sin(x * 0.012 + time * 1.6 + row * 1.3) * 7;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export function drawMenu(app, ctx, time) {
  backdrop(ctx, time);
  text(ctx, 'TIDEGLASS BANNER', 44, 62, { size: 54, color: GOLD });
  text(ctx, 'Every kill raises the flood — and drowns the low ground.', 46, 104, { size: 21, color: CREAM });
  wrap(ctx, '8 hero classes · 18 abilities · 8 enemy kinds · 7 campaign missions · 4 modes · height & cover terrain · damage forecast & undo · 12 draft boons · a flood-clock boss',
    46, 136, 600, 16.5, '#bfe3ec', 23);
  // Mode cards.
  const modes = [
    ['mode:campaign', '⚑ CAMPAIGN', '7 missions, draft boons, XP & wounds'],
    ['mode:skirmish', '⚔ SKIRMISH', 'Any map, any difficulty, full roster'],
    ['mode:daily', '☀ DAILY SEED', 'One seeded shore for everyone today'],
    ['mode:endless', '≈ ENDLESS', 'Waves from the flood. Draft every wave'],
  ];
  modes.forEach(([id, label, sub], i) => {
    button(app, ctx, 44, 196 + i * 74, 430, 62, id, label, { sub, size: 21, color: '#14424f' });
  });
  // Difficulty.
  text(ctx, 'DIFFICULTY', 44, 512, { size: 13, color: '#8fd0e0' });
  DIFFICULTIES.forEach((d, i) => {
    button(app, ctx, 44 + i * 148, 532, 138, 42, 'diff:' + d.id, d.name,
      { size: 15, color: app.difficulty.id === d.id ? '#2e9e5b' : '#14424f' });
  });
  // Campaign mission nodes.
  text(ctx, 'CAMPAIGN MAP', 44, 606, { size: 13, color: '#8fd0e0' });
  MISSIONS.forEach((m, i) => {
    const x = 44 + i * 64, unlocked = i <= app.save.unlocked, done = i < app.save.unlocked;
    button(app, ctx, x, 626, 56, 52, 'mission:' + i, done ? '✓' : unlocked ? String(i + 1) : '🔒',
      { size: 20, disabled: !unlocked, color: done ? '#2e9e5b' : '#14424f' });
  });
  const boonLine = app.save.boons.length ? `Boons drafted: ${app.save.boons.length}/12 · heroes keep XP & wounds between missions` : 'Draft a boon after every campaign victory.';
  text(ctx, boonLine, 44, 700, { size: 13.5, color: '#bfe3ec', bold: false });
  // Live board preview (the boss shore) on the right.
  if (app.menuG) {
    ctx.save();
    ctx.translate(545, 36); ctx.scale(0.8, 0.8);
    const keepG = app.G, keepUi = app.ui;
    app.G = app.menuG; app.ui = { selected: null, hover: null };
    drawBoard(app, ctx, time);
    app.G = keepG; app.ui = keepUi;
    ctx.restore();
    text(ctx, 'Mission 7 — the Floodwarden shore. Amber corners drown on the next rise.', 560, 618, { size: 14, color: '#bfe3ec', bold: false });
  }
  button(app, ctx, W - 150, 24, 120, 40, 'ui:help', 'How to play', { size: 15 });
  button(app, ctx, W - 150, 72, 120, 40, 'ui:mute', app.muted ? 'Unmute' : 'Mute', { size: 15 });
  if (app.save.bestEndless) text(ctx, `Best endless score: ${app.save.bestEndless}`, W - 30, 132, { size: 14, color: GOLD, align: 'right' });
}

export function drawBriefing(app, ctx, time) {
  backdrop(ctx, time);
  const m = app.pendingMission;
  ctx.fillStyle = 'rgba(10,40,52,0.92)'; rr(ctx, 190, 70, 900, 580, 20); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, m.name.toUpperCase(), W / 2, 122, { size: 36, color: GOLD, align: 'center' });
  text(ctx, `${app.modeLabel} · ${app.difficulty.name}`, W / 2, 158, { size: 16, color: '#8fd0e0', align: 'center' });
  wrap(ctx, m.brief, 300, 200, 680, 19, CREAM, 27, 'center');
  // Roster vs enemies.
  text(ctx, 'YOUR BANNER', 320, 330, { size: 15, color: '#ffe27a' });
  m.heroes.forEach((cid, i) => {
    const c = CLASSES[cid], saved = app.save.heroes[cid];
    const x = 320, y = 360 + i * 34;
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(x + 12, y, 12, 0, 7); ctx.fill();
    text(ctx, c.glyph, x + 12, y + 0.5, { size: 13, color: INK, align: 'center' });
    text(ctx, `${c.name}${saved?.level > 1 ? ' Lv' + saved.level : ''}${saved?.wound ? ' (wounded)' : ''}`, x + 34, y, { size: 16 });
    text(ctx, `HP ${c.hp} ATK ${c.atk} MOV ${c.move} RNG ${c.range[0]}–${c.range[1]}`, x + 250, y, { size: 13, color: '#bfe3ec', bold: false });
  });
  text(ctx, 'THE DROWNED', 760, 330, { size: 15, color: '#ff9a8a' });
  const counts = {};
  for (const [kind] of m.enemies) counts[kind] = (counts[kind] || 0) + 1;
  Object.entries(counts).forEach(([kind, n], i) => {
    const e = ENEMIES[kind], x = 760, y = 360 + i * 34;
    ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(x + 12, y, 12, 0, 7); ctx.fill();
    text(ctx, e.glyph, x + 12, y + 0.5, { size: 13, color: INK, align: 'center' });
    text(ctx, `${e.name}${n > 1 ? ' ×' + n : ''}`, x + 34, y, { size: 16 });
  });
  if (app.save.boons.length) {
    text(ctx, `Active boons: ${app.save.boons.length} (drafted earlier in the campaign)`, W / 2, 596, { size: 14, color: '#8fd0e0', align: 'center', bold: false });
  }
  button(app, ctx, W / 2 - 300, 612, 280, 56, 'brief:begin', '⚑ BEGIN BATTLE', { size: 21, color: '#2e9e5b' });
  button(app, ctx, W / 2 + 20, 612, 280, 56, 'brief:back', 'Back', { size: 19 });
}

export function drawDraft(app, ctx, time) {
  backdrop(ctx, time);
  text(ctx, 'DRAFT A BOON', W / 2, 96, { size: 44, color: GOLD, align: 'center' });
  text(ctx, app.draftSub || 'Choose 1 of 3 — it stays with the banner.', W / 2, 140, { size: 18, color: CREAM, align: 'center', bold: false });
  app.draftChoices.forEach((b, i) => {
    const x = 190 + i * 310, y = 200, w = 280, h = 320;
    const hover = app.mouse.x >= x && app.mouse.x < x + w && app.mouse.y >= y && app.mouse.y < y + h;
    ctx.fillStyle = hover ? '#1f6a80' : 'rgba(16,58,72,0.95)';
    rr(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = hover ? GOLD : 'rgba(255,201,60,0.45)'; ctx.lineWidth = hover ? 3.5 : 2; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x + w / 2, y + 74, 38, 0, 7); ctx.fill();
    text(ctx, '✦', x + w / 2, y + 76, { size: 40, color: INK, align: 'center' });
    wrap(ctx, b.name, x + w / 2, y + 146, w - 40, 25, CREAM, 30, 'center');
    wrap(ctx, b.desc, x + w / 2, y + 206, w - 48, 17, '#bfe3ec', 24, 'center');
    text(ctx, `press ${i + 1}`, x + w / 2, y + h - 30, { size: 13, color: '#8fd0e0', align: 'center', bold: false });
    app.buttons.push({ x, y, w, h, id: 'boon:' + b.id });
  });
  text(ctx, `Boons owned: ${app.save.boons.length}/12`, W / 2, 580, { size: 15, color: '#bfe3ec', align: 'center', bold: false });
}

export function drawLedger(app, ctx, time) {
  const G = app.G, win = G.result === 'victory';
  backdrop(ctx, time);
  ctx.fillStyle = 'rgba(10,40,52,0.94)'; rr(ctx, 290, 60, 700, 600, 20); ctx.fill();
  ctx.strokeStyle = win ? GOLD : '#ff7a63'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, win ? '⚑ VICTORY' : '≈ THE TIDE TAKES ALL', W / 2, 118, { size: 42, color: win ? GOLD : '#ff9a8a', align: 'center' });
  wrap(ctx, G.resultReason, W / 2, 162, 600, 18, CREAM, 25, 'center');
  const rows = [
    ['Mission', G.mission.name], ['Turns', G.turn], ['Flood level reached', G.floodLevel],
    ['Enemies slain', G.stats.heroKills], ['Damage dealt', G.stats.dmg],
    ['Healing done', G.stats.healed], ['Heroes fallen', G.stats.falls],
  ];
  if (G.mode === 'endless') rows.push(['Waves survived', G.wave], ['Endless score', G.endlessScore]);
  rows.forEach(([k, v], i) => {
    const y = 226 + i * 36;
    text(ctx, k, 430, y, { size: 17, color: '#bfe3ec', bold: false });
    text(ctx, String(v), 850, y, { size: 18, color: CREAM, align: 'right' });
  });
  const hy = 226 + rows.length * 36 + 16;
  text(ctx, 'THE BANNER', 430, hy, { size: 14, color: '#ffe27a' });
  G.units.filter((u) => u.side === 'hero').forEach((u, i) => {
    const x = 430 + (i % 4) * 150, y = hy + 36 + Math.floor(i / 4) * 40;
    ctx.fillStyle = u.color; ctx.globalAlpha = u.alive ? 1 : 0.35;
    ctx.beginPath(); ctx.arc(x + 12, y, 12, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    text(ctx, u.glyph, x + 12, y + 0.5, { size: 13, color: INK, align: 'center' });
    text(ctx, u.alive ? `${u.name.split(' ')[0]} Lv${u.level}` : `${u.name.split(' ')[0]} down`, x + 30, y, { size: 14.5 });
  });
  const by = 580;
  if (win && app.nextMissionIndex != null) {
    button(app, ctx, W / 2 - 310, by, 300, 54, 'ledger:next', 'Draft boon → next mission', { size: 18, color: '#2e9e5b' });
  } else if (win && G.mode === 'campaign') {
    button(app, ctx, W / 2 - 310, by, 300, 54, 'ledger:menu', 'Campaign complete ⚑', { size: 18, color: '#2e9e5b' });
  } else {
    button(app, ctx, W / 2 - 310, by, 300, 54, 'ledger:retry', 'Retry mission', { size: 18, color: '#2e9e5b' });
  }
  button(app, ctx, W / 2 + 10, by, 300, 54, 'ledger:menu', 'Main menu', { size: 18 });
}

export function drawHelp(app, ctx) {
  ctx.fillStyle = 'rgba(6,26,34,0.88)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#103c4a'; rr(ctx, 240, 46, 800, 628, 20); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO PLAY — TIDEGLASS BANNER', W / 2, 92, { size: 28, color: GOLD, align: 'center' });
  const lines = [
    ['The twist', 'Every kill fills the flood gauge. Every 3rd kill the water rises one elevation band: marsh drowns first, then plain and pinewood, then everything but high ground and shrines. Orange dashes = drowns next. Standing in flood: −4 HP and slowed at phase start.'],
    ['Your phase', 'Click a hero: blue tiles are movement (terrain costs apply), red tiles are attack range. Move, then attack or use an ability — in any order, any hero. U undoes a move before acting. Tab cycles heroes. Enter ends the turn.'],
    ['Forecast', 'Hover an enemy in range to see damage, hit %, crit % and the counterattack before you commit. High ground: +1 dmg, +8 hit. Pinewood: +2 cover. Wading targets are easier to hit.'],
    ['Abilities', '18 named abilities across 8 classes: cleave, piercing shot, chain lightning, gale push (shove foes into the flood!), glass walls, shadowstep, mend, aegis, tidecall… Buttons or keys 1–3. Cooldowns tick each turn.'],
    ['Enemy AI', 'Thralls swarm, archers kite to high ground, brutes knock you back, harpies fly over flood, priests heal their pack, and everything flees rising water. The Floodwarden summons at 2/3 HP and surges the flood at 1/3.'],
    ['Campaign', '7 missions: rout, defend the shrine, escape to the boats, rescue, ring 3 tide bells, survive the rising, slay the boss. Draft 1 of 3 boons after each victory. Heroes gain XP and levels; the fallen return wounded.'],
    ['Modes', 'Skirmish (any map), Daily Seed (same shore for everyone today), Endless (waves + a boon draft each wave). Progress saves in your browser.'],
  ];
  let y = 138;
  for (const [head, body] of lines) {
    text(ctx, head, 290, y, { size: 17, color: '#ffe27a' });
    y = wrap(ctx, body, 470, y, 520, 14.5, CREAM, 20) + 12;
  }
  button(app, ctx, W / 2 - 110, 612, 220, 44, 'ui:closehelp', 'Close (H)', { size: 16, color: '#2e9e5b' });
}

export function drawPause(app, ctx) {
  ctx.fillStyle = 'rgba(6,26,34,0.78)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 250, { size: 48, color: GOLD, align: 'center' });
  button(app, ctx, W / 2 - 140, 310, 280, 52, 'pause:resume', 'Resume (P)', { size: 18, color: '#2e9e5b' });
  button(app, ctx, W / 2 - 140, 376, 280, 52, 'pause:restart', 'Restart mission', { size: 18 });
  button(app, ctx, W / 2 - 140, 442, 280, 52, 'pause:menu', 'Abandon to menu', { size: 18 });
}

export function drawScene(app, ctx, time) {
  ctx.save();
  if (app.G?.shake > 0) {
    const s = app.G.shake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (app.screen === 'menu') drawMenu(app, ctx, time);
  else if (app.screen === 'briefing') drawBriefing(app, ctx, time);
  else if (app.screen === 'draft') drawDraft(app, ctx, time);
  else if (app.screen === 'ledger') drawLedger(app, ctx, time);
  else drawBattle(app, ctx, time);
  ctx.restore();
  if (app.showHelp) drawHelp(app, ctx);
  else if (app.paused && app.screen === 'battle') drawPause(app, ctx);
}

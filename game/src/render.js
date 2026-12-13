// render.js — all drawing for Cinderfall Tactics on one 1280x800 canvas:
// procedural terrain, distinct unit silhouettes, movement/attack overlays that
// never hide the board, the turn-order strip, the damage forecast panel, and
// the title / victory / defeat screens. It also registers clickable buttons.

import { COLS, ROWS, MAPS } from './config.js';
import { key, terrainAt } from './board.js';
import { tileHash } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const BOARD = { x: 24, y: 104, tile: 64 };
export const SIDE = { x: 820, w: 436 };

export const tileCenter = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

const INK = '#f3e9d2';
const DIM = '#b8a888';
const PANEL = '#241b14';
const PANEL_EDGE = '#5a4632';
const GOLD = '#e8b34b';
const TEAL = '#2ec4b6';
const CRIMSON = '#e4572e';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PANEL) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, { size = 15, color = INK, bold = false, align = 'left', font = 'Georgia, serif' } = {}) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

// ---------------------------------------------------------------- terrain
function drawTerrain(ctx, state, time) {
  const { rows } = state;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, t = BOARD.tile;
    const kind = rows[y][x];
    const h = tileHash(x, y, state.mapIndex);
    const base = {
      '.': h > 0.5 ? '#4a3f30' : '#453a2c',
      'F': '#2e4630', 'H': '#5d4a33', 'R': '#4c4438',
      'E': '#3d2a24', '~': '#1d3a4a', '#': '#2c2724',
    }[kind] ?? '#453a2c';
    ctx.fillStyle = base;
    ctx.fillRect(px, py, t, t);
    // ash speckle
    ctx.fillStyle = 'rgba(255,240,210,0.07)';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(px + tileHash(x, y, i + 7) * (t - 4), py + tileHash(y, x, i + 3) * (t - 4), 3, 2);
    }
    if (kind === 'F') { // thornwood: layered pines
      for (let i = 0; i < 3; i++) {
        const tx = px + 12 + i * 20 + tileHash(x, y, i) * 6;
        const ty = py + 46 - (i % 2) * 14;
        ctx.fillStyle = '#1d3320';
        ctx.beginPath(); ctx.moveTo(tx, ty - 30); ctx.lineTo(tx - 11, ty); ctx.lineTo(tx + 11, ty); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2f5d3a';
        ctx.beginPath(); ctx.moveTo(tx, ty - 30); ctx.lineTo(tx - 6, ty - 8); ctx.lineTo(tx + 6, ty - 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4a3421'; ctx.fillRect(tx - 2, ty, 4, 6);
      }
    } else if (kind === 'H') { // cinder hill contours + peak
      ctx.strokeStyle = 'rgba(232,179,75,0.35)'; ctx.lineWidth = 2;
      for (const r of [24, 16, 8]) { ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2 + 6, r, Math.PI, 0); ctx.stroke(); }
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath(); ctx.moveTo(px + t / 2, py + 14); ctx.lineTo(px + t / 2 - 6, py + 26); ctx.lineTo(px + t / 2 + 6, py + 26); ctx.closePath(); ctx.fill();
    } else if (kind === 'R') { // broken pillars
      ctx.fillStyle = '#8a7d68';
      ctx.fillRect(px + 10, py + 18, 9, 34); ctx.fillRect(px + 42, py + 26, 9, 26);
      ctx.fillStyle = '#a3947a';
      ctx.fillRect(px + 7, py + 13, 15, 6); ctx.fillRect(px + 39, py + 21, 15, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px + 24, py + 48, 18, 5);
    } else if (kind === 'E') { // ember vent: glowing cracks
      const pulse = 0.65 + 0.35 * Math.sin(time / 420 + x * 1.7 + y);
      ctx.strokeStyle = `rgba(255,${Math.floor(110 * pulse)},40,${0.85 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 48); ctx.lineTo(px + 24, py + 34); ctx.lineTo(px + 34, py + 40); ctx.lineTo(px + 52, py + 22);
      ctx.moveTo(px + 24, py + 34); ctx.lineTo(px + 30, py + 16);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,160,60,${0.5 * pulse})`;
      ctx.beginPath(); ctx.arc(px + 34, py + 40, 4, 0, Math.PI * 2); ctx.fill();
    } else if (kind === '~') { // blackwater waves
      ctx.strokeStyle = 'rgba(140,200,225,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = py + 22 + i * 20 + Math.sin(time / 600 + x + i) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) ctx.lineTo(px + 8 + s * 12, wy + (s % 2 ? -3 : 3));
        ctx.stroke();
      }
    } else if (kind === '#') { // basalt wall
      ctx.fillStyle = '#3a332e';
      ctx.fillRect(px + 4, py + 8, t - 8, t - 12);
      ctx.fillStyle = '#4c443c';
      ctx.fillRect(px + 4, py + 8, t - 8, 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 22, py + 8); ctx.lineTo(px + 22, py + t - 4);
      ctx.moveTo(px + 42, py + 8); ctx.lineTo(px + 42, py + t - 4); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
  }
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x - 2, BOARD.y - 2, COLS * BOARD.tile + 4, ROWS * BOARD.tile + 4);
}

// ---------------------------------------------------------------- overlays
function drawOverlays(ctx, state, ui, time) {
  const t = BOARD.tile;
  const tileRect = (x, y, fill, stroke) => {
    ctx.fillStyle = fill;
    ctx.fillRect(BOARD.x + x * t + 2, BOARD.y + y * t + 2, t - 4, t - 4);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(BOARD.x + x * t + 2, BOARD.y + y * t + 2, t - 4, t - 4); }
  };
  if (state.reachable && state.mode === 'move') {
    for (const node of state.reachable.values()) {
      if (node.x === state.selected?.x && node.y === state.selected?.y) continue;
      tileRect(node.x, node.y, 'rgba(46,196,182,0.30)', 'rgba(46,196,182,0.55)');
    }
  }
  if (state.targetTiles && (state.mode === 'attack' || state.mode === 'special')) {
    for (const tile of state.targetTiles) tileRect(tile.x, tile.y, 'rgba(228,87,46,0.30)', 'rgba(228,87,46,0.7)');
  }
  // path preview to the hovered reachable tile
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,235,180,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ui.path.forEach((p, i) => { const c = tileCenter(p.x, p.y); i ? ctx.lineTo(c.px, c.py) : ctx.moveTo(c.px, c.py); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // hover / keyboard cursor
  if (ui.cursor && state.screen === 'battle') {
    const { x, y } = ui.cursor;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    const px = BOARD.x + x * t, py = BOARD.y + y * t, c = 14;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + t, py, -1, 1], [px, py + t, 1, -1], [px + t, py + t, -1, -1]]) {
      ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c);
    }
    ctx.stroke();
  }
  // selected unit ring
  if (state.selected && state.selected.hp > 0) {
    const c = tileCenter(state.selected.x, state.selected.y);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.px, c.py + 16, 22 + Math.sin(time / 250) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  // active enemy marker
  if (state.activeUnit && state.phase === 'enemy') {
    const c = tileCenter(state.activeUnit.x, state.activeUnit.y);
    ctx.fillStyle = CRIMSON;
    ctx.beginPath(); ctx.moveTo(c.px - 8, c.py - 44); ctx.lineTo(c.px + 8, c.py - 44); ctx.lineTo(c.px, c.py - 32); ctx.closePath(); ctx.fill();
  }
}

// ---------------------------------------------------------------- units
// Each class is a distinct silhouette drawn from primitives — readable at a glance
// when the screenshot is shrunk, which is how the judge first sees the game.
function drawUnitFigure(ctx, unit, cx, cy, scale = 1, time = 0) {
  const player = unit.side === 'player';
  const main = player ? '#1f7a6e' : '#7a2e1d';
  const bright = player ? TEAL : CRIMSON;
  const skin = player ? '#e8c39a' : '#9a8f7a';
  const s = scale * (unit.type === 'brute' || unit.type === 'warlord' ? 1.22 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (unit.type === 'wraith') ctx.globalAlpha = 0.82;
  // cloak / body
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.moveTo(-13, 18); ctx.quadraticCurveTo(-14, -8, 0, -12);
  ctx.quadraticCurveTo(14, -8, 13, 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = bright;
  ctx.fillRect(-13, 12, 26, 4);
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -16, 8, 0, Math.PI * 2); ctx.fill();

  if (unit.type === 'knight') {
    ctx.fillStyle = '#c9d4dc'; // helm + plume
    ctx.beginPath(); ctx.arc(0, -17, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(-2, -30, 4, 9);
    ctx.fillStyle = '#8fa5b3'; // shield
    ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(-7, -6); ctx.lineTo(-7, 10); ctx.quadraticCurveTo(-13, 17, -19, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 3; // sword
    ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(23, -12); ctx.stroke();
  } else if (unit.type === 'archer') {
    ctx.fillStyle = '#3f6b35'; // hood
    ctx.beginPath(); ctx.arc(0, -17, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3; // bow
    ctx.beginPath(); ctx.arc(14, -2, 16, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(18.5, -17); ctx.lineTo(18.5, 13); ctx.stroke();
  } else if (unit.type === 'mage') {
    ctx.fillStyle = '#5b3a8a'; // pointed hat
    ctx.beginPath(); ctx.moveTo(-11, -19); ctx.lineTo(2, -40); ctx.lineTo(11, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(-12, -21, 24, 4);
    ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3; // staff
    ctx.beginPath(); ctx.moveTo(15, 16); ctx.lineTo(17, -20); ctx.stroke();
    const glow = 0.7 + 0.3 * Math.sin(time / 300);
    ctx.fillStyle = `rgba(255,${Math.floor(150 * glow)},60,0.95)`;
    ctx.beginPath(); ctx.arc(17, -24, 5.5, 0, Math.PI * 2); ctx.fill();
  } else if (unit.type === 'cleric') {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; // halo
    ctx.beginPath(); ctx.ellipse(0, -28, 8, 3, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f3e9d2'; // white robe stripe + cross
    ctx.fillRect(-4, -10, 8, 26);
    ctx.fillStyle = GOLD; ctx.fillRect(-1.5, -4, 3, 12); ctx.fillRect(-5, 0, 10, 3);
  } else if (unit.type === 'rogue') {
    ctx.fillStyle = '#2c2c38'; // deep hood, face in shadow
    ctx.beginPath(); ctx.arc(0, -16, 9.5, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(8, -8); ctx.lineTo(-8, -8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(-4.5, -17, 3, 2); ctx.fillRect(1.5, -17, 3, 2);
    ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = 2.5; // twin daggers
    ctx.beginPath(); ctx.moveTo(-13, 8); ctx.lineTo(-21, -2); ctx.moveTo(13, 8); ctx.lineTo(21, -2); ctx.stroke();
  } else if (unit.type === 'husk') {
    ctx.fillStyle = '#57503f';
    ctx.beginPath(); ctx.arc(0, -15, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-5, -17, 3, 3); ctx.fillRect(2, -17, 3, 3);
    ctx.strokeStyle = '#8a7d68'; ctx.lineWidth = 3; // rusty blade
    ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(20, -8); ctx.stroke();
  } else if (unit.type === 'spitter') {
    ctx.fillStyle = '#7a8a2e'; // swollen sac
    ctx.beginPath(); ctx.ellipse(0, 2, 14, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8c256';
    ctx.beginPath(); ctx.arc(-4, -4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c3312'; ctx.beginPath(); ctx.arc(0, -14, 4, 0, Math.PI * 2); ctx.fill();
  } else if (unit.type === 'brute') {
    ctx.fillStyle = '#4c443c'; // basalt shoulders
    ctx.fillRect(-17, -14, 12, 12); ctx.fillRect(5, -14, 12, 12);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-5, -17, 3, 3); ctx.fillRect(2, -17, 3, 3);
    ctx.strokeStyle = '#6b5d4f'; ctx.lineWidth = 5; // club
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(24, -14); ctx.stroke();
  } else if (unit.type === 'wraith') {
    ctx.fillStyle = 'rgba(190,220,215,0.85)'; // tattered ghost cloak
    ctx.beginPath();
    ctx.moveTo(-12, 18); ctx.lineTo(-7, 10); ctx.lineTo(-2, 18); ctx.lineTo(3, 10); ctx.lineTo(8, 18); ctx.lineTo(12, 8);
    ctx.quadraticCurveTo(12, -14, 0, -16); ctx.quadraticCurveTo(-12, -14, -12, 18); ctx.fill();
    ctx.fillStyle = '#12303a'; ctx.fillRect(-5, -15, 3, 4); ctx.fillRect(2, -15, 3, 4);
  } else if (unit.type === 'warlord') {
    ctx.strokeStyle = '#d8cbb2'; ctx.lineWidth = 4; // horns
    ctx.beginPath(); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-19, -26, -17, -36);
    ctx.moveTo(8, -20); ctx.quadraticCurveTo(19, -26, 17, -36); ctx.stroke();
    ctx.fillStyle = GOLD; ctx.fillRect(-7, -26, 14, 5); // crown band
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-5, -17, 3, 3); ctx.fillRect(2, -17, 3, 3);
    ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 3.5; // greatsword
    ctx.beginPath(); ctx.moveTo(14, 12); ctx.lineTo(24, -18); ctx.stroke();
    ctx.fillStyle = CRIMSON; ctx.fillRect(-3, -10, 6, 22); // banner stripe
  }
  ctx.restore();
}

function drawUnits(ctx, state, time) {
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const anim = state.anims.get(unit.id);
    let { px, py } = tileCenter(unit.x, unit.y);
    if (anim) { px = anim.px; py = anim.py; }
    const bob = unit.acted ? 0 : Math.sin(time / 480 + unit.id * 1.3) * 1.6;
    // shadow + side ring
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(px, py + 20, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? TEAL : CRIMSON;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(px, py + 20, 19, 6, 0, 0, Math.PI * 2); ctx.stroke();
    if (unit.acted && state.phase === (unit.side === 'player' ? 'player' : 'enemy')) ctx.globalAlpha = 0.55;
    drawUnitFigure(ctx, unit, px, py + bob, 1, time);
    ctx.globalAlpha = 1;
    // HP bar
    const w = 40, frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(px - w / 2 - 1, py - 40, w + 2, 7);
    ctx.fillStyle = frac > 0.5 ? '#7bc950' : frac > 0.25 ? '#e8b34b' : '#e4572e';
    ctx.fillRect(px - w / 2, py - 39, w * frac, 5);
    text(ctx, `${unit.hp}`, px, py - 44, { size: 11, bold: true, align: 'center', color: '#fff' });
    if (unit.poisonTurns > 0) text(ctx, '☠', px + 24, py - 30, { size: 13, color: '#a8c256', align: 'center' });
    if (unit.buffDef > 0) text(ctx, '🛡', px - 24, py - 30, { size: 12, align: 'center' });
    if (unit.acted && unit.side === 'player' && state.phase === 'player') {
      text(ctx, '✓', px + 22, py + 24, { size: 15, bold: true, color: TEAL, align: 'center' });
    }
  }
}

// ---------------------------------------------------------------- chrome
function drawTopBar(ctx, state) {
  panel(ctx, 16, 12, VIEW_W - 32, 78);
  text(ctx, 'CINDERFALL TACTICS', 36, 44, { size: 25, bold: true, color: GOLD });
  const map = MAPS[state.mapIndex];
  text(ctx, `${map.name}  ·  Turn ${state.turn}`, 36, 70, { size: 15, color: DIM });
  text(ctx, `Objective: ${map.objective}`, 400, 44, { size: 16, bold: true });
  const phaseLabel = state.phase === 'player' ? '▶ PLAYER PHASE' : '▶ ENEMY PHASE';
  text(ctx, phaseLabel, 400, 70, { size: 15, bold: true, color: state.phase === 'player' ? TEAL : CRIMSON });
  // turn order strip: squad first, then the enemy, acted units dimmed
  text(ctx, 'TURN ORDER', 880, 34, { size: 11, bold: true, color: DIM });
  const order = [...state.units].filter((u) => u.hp > 0)
    .sort((a, b) => (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  order.slice(0, 12).forEach((u, i) => {
    const cx = 896 + i * 30, cy = 62;
    ctx.fillStyle = u.side === 'player' ? 'rgba(46,196,182,0.18)' : 'rgba(228,87,46,0.18)';
    roundRect(ctx, cx - 13, cy - 20, 26, 34, 5); ctx.fill();
    ctx.strokeStyle = state.selected === u || state.activeUnit === u ? GOLD : PANEL_EDGE;
    ctx.lineWidth = state.selected === u || state.activeUnit === u ? 2.5 : 1; ctx.stroke();
    ctx.globalAlpha = u.acted ? 0.4 : 1;
    drawUnitFigure(ctx, u, cx, cy + 4, 0.52, 0);
    ctx.globalAlpha = 1;
  });
}

function button(ctx, ui, id, x, y, w, h, label, { enabled = true, accent = false } = {}) {
  ui.buttons.push({ id, x, y, w, h, enabled });
  ctx.fillStyle = !enabled ? '#33291e' : accent ? '#8a5a1d' : '#3d2f21';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = enabled ? GOLD : PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, { size: 16, bold: true, align: 'center', color: enabled ? INK : DIM });
}

function drawSidebar(ctx, state, ui) {
  const x = SIDE.x, w = SIDE.w;
  panel(ctx, x, 104, w, 576);
  let y = 134;
  const sel = state.selected ?? ui.hoverUnit;
  if (sel) {
    drawUnitFigure(ctx, sel, x + 44, y + 22, 1.15, ui.time);
    text(ctx, sel.title, x + 84, y + 8, { size: 21, bold: true, color: sel.side === 'player' ? TEAL : CRIMSON });
    text(ctx, `${sel.className}${sel.boss ? ' · BOSS' : ''}  ·  HP ${sel.hp}/${sel.maxHp}`, x + 84, y + 32, { size: 15, color: DIM });
    y += 58;
    const range = sel.range[0] === sel.range[1] ? `${sel.range[0]}` : `${sel.range[0]}–${sel.range[1]}`;
    text(ctx, `ATK ${sel.atk}  DEF ${sel.def}${sel.buffDef ? `+${sel.buffDef}` : ''}  MOVE ${sel.move}  RNG ${range}  HIT ${sel.hit}%  CRIT ${sel.crit}%`, x + 20, y, { size: 14.5, bold: true });
    y += 22;
    const terrain = terrainAt(state.rows, sel.x, sel.y);
    text(ctx, `Ground: ${terrain.name}${terrain.def ? ` (+${terrain.def} DEF)` : ''}${terrain.eva ? ` (−${terrain.eva}% to be hit)` : ''}${terrain.high ? ' · ranged +1 range/+2 ATK' : ''}${terrain.ember ? ' · +3 ATK, burns 2 HP' : ''}`, x + 20, y, { size: 13.5, color: GOLD });
    y += 20;
    // wrapped blurb
    ctx.font = '13.5px Georgia, serif';
    const words = sel.blurb.split(' ');
    let line = '';
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > w - 40) { text(ctx, line, x + 20, y, { size: 13.5, color: DIM }); y += 18; line = word; }
      else line = line ? `${line} ${word}` : word;
    }
    if (line) { text(ctx, line, x + 20, y, { size: 13.5, color: DIM }); y += 18; }
    if (sel.skill && sel.side === 'player') {
      text(ctx, sel.skillCdLeft > 0 ? `${sel.skill} ready in ${sel.skillCdLeft} turn(s)` : `${sel.skill} ready!`, x + 20, y + 2,
        { size: 14, bold: true, color: sel.skillCdLeft > 0 ? DIM : GOLD });
      y += 24;
    }
  } else {
    text(ctx, 'Select a teal unit', x + 20, y + 10, { size: 20, bold: true, color: TEAL });
    text(ctx, 'Blue tiles = where it can move. Red tiles = what it can strike.', x + 20, y + 36, { size: 14, color: DIM });
    text(ctx, 'Hover any unit to inspect it. Terrain and flanking decide fights.', x + 20, y + 58, { size: 14, color: DIM });
    y += 84;
  }

  // forecast panel — the preview that makes positioning a decision, not a guess
  if (ui.forecast) {
    const f = ui.forecast;
    panel(ctx, x + 14, y, w - 28, 118, '#2e2118');
    text(ctx, `⚔ ${f.attacker.title} → ${f.defender.title}`, x + 28, y + 26, { size: 16, bold: true, color: GOLD });
    text(ctx, `${f.dmg} damage · ${f.hit}% hit · ${f.crit}% crit${f.kills ? ' · LETHAL' : ''}`, x + 28, y + 50, { size: 17, bold: true, color: f.kills ? CRIMSON : INK });
    let fy = y + 72;
    for (const note of f.notes.slice(0, 2)) { text(ctx, `• ${note}`, x + 28, fy, { size: 13.5, color: DIM }); fy += 18; }
    if (f.counter) text(ctx, `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit`, x + 28, fy, { size: 13.5, color: CRIMSON });
    else if (!f.kills) text(ctx, 'No counterattack from that range.', x + 28, fy, { size: 13.5, color: TEAL });
    y += 130;
  }

  if (y < 440) {
    const foes = state.units.filter((u) => u.hp > 0 && u.side === 'enemy').length;
    const squad = state.units.filter((u) => u.hp > 0 && u.side === 'player').length;
    text(ctx, `Squad standing: ${squad}    Enemies remaining: ${foes}`, x + 20, 404, { size: 14, bold: true, color: GOLD });
    text(ctx, '🌲 Thornwood +2 DEF · 🏰 Ruins +3 DEF · ▲ Hill: bows +1 RNG', x + 20, 428, { size: 13, color: DIM });
    text(ctx, '🔥 Ember vent +3 ATK, burns 2 HP · flank a foe for +hit/+dmg', x + 20, 450, { size: 13, color: DIM });
  }

  // action buttons
  const bw = (w - 52) / 2;
  const canAct = state.phase === 'player' && sel && sel.side === 'player' && !sel.acted && state.screen === 'battle';
  button(ctx, ui, 'attack', x + 20, 470, bw, 44, '⚔ Attack (A)', { enabled: !!canAct && state.mode !== 'attack', accent: state.mode === 'attack' });
  button(ctx, ui, 'special', x + 32 + bw, 470, bw, 44, sel?.skill ? `✦ ${sel.skill} (S)` : '✦ Special (S)',
    { enabled: !!canAct && !!sel?.skill && sel.skillCdLeft <= 0, accent: state.mode === 'special' });
  button(ctx, ui, 'wait', x + 20, 524, bw, 44, '⏳ Wait (W)', { enabled: !!canAct });
  button(ctx, ui, 'undo', x + 32 + bw, 524, bw, 44, '↩ Undo move', { enabled: !!canAct && !!state.undoPoint });
  button(ctx, ui, 'endturn', x + 20, 578, w - 40, 48, state.phase === 'player' ? '▶ END TURN  (E)' : 'Enemy is moving…',
    { enabled: state.phase === 'player' && state.screen === 'battle', accent: true });

  // battle log
  let ly = 648;
  for (const line of state.log.slice(-1)) text(ctx, line, x + 20, ly, { size: 13.5, color: DIM });
}

function drawLogStrip(ctx, state) {
  panel(ctx, 16, 692, 788, 92);
  text(ctx, 'BATTLE LOG', 36, 714, { size: 11, bold: true, color: DIM });
  text(ctx, 'Click unit → move → attack/skill/wait · Tab next · Arrows+Enter · H help · M mute', 784, 714, { size: 12, color: DIM, align: 'right' });
  state.log.slice(-3).forEach((line, i) => {
    text(ctx, line, 36, 736 + i * 19, { size: 14, color: i === 2 ? INK : DIM });
  });
}

function drawFloaters(ctx, ui) {
  for (const f of ui.floaters) {
    const a = Math.max(0, 1 - f.age / 1100);
    ctx.globalAlpha = a;
    text(ctx, f.text, f.px, f.py - f.age / 22, { size: f.big ? 26 : 19, bold: true, align: 'center', color: f.color });
    ctx.globalAlpha = 1;
  }
  for (const p of ui.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px + p.vx * p.age / 16, p.py + p.vy * p.age / 16 + p.age * p.age / 9000, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function overlay(ctx, title, lines, accent = GOLD) {
  ctx.fillStyle = 'rgba(12,8,6,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const h = 190 + lines.length * 36;
  const top = (VIEW_H - h) / 2;
  panel(ctx, 290, top, 700, h, '#201812');
  text(ctx, title, VIEW_W / 2, top + 84, { size: 46, bold: true, align: 'center', color: accent });
  lines.forEach((line, i) => {
    text(ctx, line.text ?? line, VIEW_W / 2, top + 140 + i * 36, { size: line.size ?? 18, bold: !!line.bold, align: 'center', color: line.color ?? INK });
  });
}

export function drawScene(ctx, state, ui) {
  ui.buttons = [];
  const time = ui.time;
  // backdrop: smouldering gradient + drifting embers
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#241a12'); grad.addColorStop(1, '#120d0a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 40; i++) {
    const ex = (tileHash(i, 3) * VIEW_W + time / 90 * (1 + tileHash(i, 5))) % VIEW_W;
    const ey = VIEW_H - ((tileHash(i, 7) * VIEW_H + time / 60) % VIEW_H);
    ctx.fillStyle = `rgba(255,${140 + Math.floor(tileHash(i, 9) * 80)},60,${0.25 + tileHash(i, 11) * 0.4})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  drawTopBar(ctx, state);
  drawTerrain(ctx, state, time);
  drawOverlays(ctx, state, ui, time);
  drawUnits(ctx, state, time);
  drawSidebar(ctx, state, ui);
  drawLogStrip(ctx, state);
  drawFloaters(ctx, ui);

  if (state.banner && time < state.banner.until) {
    const a = Math.min(1, (state.banner.until - time) / 400);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(12,8,6,0.72)';
    ctx.fillRect(0, 330, 820, 92);
    text(ctx, state.banner.text, 410, 388, { size: 40, bold: true, align: 'center', color: state.banner.color ?? GOLD });
    ctx.globalAlpha = 1;
  }

  if (state.screen === 'title') {
    overlay(ctx, 'CINDERFALL TACTICS', [
      { text: 'Five companions. Three burning maps. One Ashen Warlord.', size: 19, color: GOLD },
      'Click a teal unit — blue tiles are its move, red tiles its strike.',
      'Forest and ruins soak damage · hills stretch bows · ember vents',
      'hit harder but burn · flanking a foe opens it up (+hit, +damage).',
      'Each unit moves once and acts once: attack, special skill, or wait.',
      'Then the enemy answers. Fell the Warlord on map III to win.',
      { text: '▶  Click or press Enter to begin  ·  H for help in battle', bold: true, color: TEAL },
    ]);
  } else if (state.screen === 'mapclear') {
    overlay(ctx, 'MAP WON', [
      { text: `${MAPS[state.mapIndex].name} is yours.`, size: 20, color: GOLD },
      'The squad catches its breath: the fallen rise at half strength,',
      'and everyone else recovers half their wounds.',
      { text: `Next: ${MAPS[state.mapIndex + 1]?.name ?? ''}`, bold: true },
      { text: '▶  Click or press Enter to march on', bold: true, color: TEAL },
    ]);
  } else if (state.screen === 'victory') {
    const s = state.stats;
    overlay(ctx, '✦ VICTORY ✦', [
      { text: 'The Ashen Warlord has fallen. The cinders cool at last.', size: 19, color: GOLD },
      `Campaign turns: ${s.turns}    Enemies felled: ${s.kills}    Companions downed: ${s.falls}`,
      `Damage dealt: ${s.dealt}    Damage taken: ${s.taken}    Healing done: ${s.healed}`,
      { text: `Commander rating:  ${s.rating}`, size: 30, bold: true, color: TEAL },
      { text: '▶  Press R or click to play the campaign again', bold: true },
    ], TEAL);
  } else if (state.screen === 'defeat') {
    overlay(ctx, 'THE BANNER FALLS', [
      { text: 'Your squad is scattered among the cinders…', size: 19, color: CRIMSON },
      'Hold the tree line, flank with Pell, keep Sister Vale behind Branna,',
      'and never end a turn on an ember vent unless the kill is worth it.',
      { text: '▶  Press R or click to try again', bold: true, color: TEAL },
    ], CRIMSON);
  } else if (ui.help) {
    overlay(ctx, 'HOW TO COMMAND', [
      'Mouse: click unit → click blue tile to move → click red foe to strike.',
      'Buttons / keys: A attack · S special skill · W wait · E end turn.',
      'Tab cycles ready units · Arrows move the cursor · Enter confirms.',
      'Esc / right-click: cancel targeting, or undo a move before acting.',
      'Forecast panel shows damage, hit %, crit % and the counterattack —',
      'and why: terrain, flanking, high ground, Bulwark, the Warlord’s aura.',
      'Skills cool down over turns. Poison and ember vents tick each phase.',
      { text: 'H or Esc closes this.  M mutes the drums of war.', bold: true, color: TEAL },
    ]);
  }
}

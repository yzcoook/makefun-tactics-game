// main.js — game state and turn flow for Cinderfall Tactics: selecting units,
// moving, attacking with a forecast, special skills, the animated enemy phase,
// map transitions, campaign victory/defeat, and keyboard + mouse input.
// Board maths lives in board.js, combat in combat.js, enemy plans in ai.js,
// drawing in render.js, sound in audio.js.

import { CLASSES, MAPS, PLAYER_SQUAD } from './config.js';
import { attackTiles, inRange, key, manhattan, pathTo, reachableTiles, tilesWithin, unitAt } from './board.js';
import { areaTargets, forecast, resolveStrike } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { ensureAudio, isMuted, setMuted, sfx } from './audio.js';
import { BOARD, VIEW_H, VIEW_W, drawScene, tileCenter } from './render.js';
import { makeRng } from './rng.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || (Date.now() % 2147483647));

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let nextId = 1;
export function makeUnit(type, side, x, y) {
  const c = CLASSES[type];
  return {
    id: nextId++, type, side, x, y,
    title: c.title, className: c.name, blurb: c.blurb,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, hit: c.hit, crit: c.crit,
    skill: c.skill, skillCd: c.skillCd, skillCdLeft: 0,
    poison: !!c.poison, ghost: !!c.ghost, aura: !!c.aura, boss: !!c.boss,
    acted: false, moved: false, undo: null, buffDef: 0, poisonTurns: 0,
  };
}

const state = {
  screen: 'title', mapIndex: 0, rows: MAPS[0].rows, units: [],
  turn: 1, phase: 'player', selected: null, activeUnit: null,
  mode: 'idle', reachable: null, targetTiles: null, undoPoint: null,
  log: [], banner: null, anims: new Map(), busy: false,
  stats: { turns: 0, kills: 0, falls: 0, dealt: 0, taken: 0, healed: 0, rating: '' },
};
const ui = { buttons: [], cursor: { x: 1, y: 4 }, hoverUnit: null, forecast: null, path: null, floaters: [], particles: [], help: false, time: 0 };

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}
function banner(text, color) {
  state.banner = { text, color, until: performance.now() + 1400 };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (side) => state.units.filter((u) => u.hp > 0 && u.side === side);

function loadMap(index, { keepSquad = null } = {}) {
  const map = MAPS[index];
  state.mapIndex = index;
  state.rows = map.rows;
  state.turn = 1;
  state.waveSpawned = false;
  state.phase = 'player';
  state.selected = null; state.activeUnit = null;
  state.mode = 'idle'; state.reachable = null; state.targetTiles = null; state.undoPoint = null;
  const squad = PLAYER_SQUAD.map((type, i) => {
    const [x, y] = map.playerSpawns[i];
    const unit = makeUnit(type, 'player', x, y);
    const before = keepSquad?.find((u) => u.type === type);
    if (before) unit.hp = before.hp > 0
      ? Math.min(unit.maxHp, before.hp + Math.ceil(unit.maxHp / 2))
      : Math.ceil(unit.maxHp / 2);
    return unit;
  });
  const enemies = map.enemies.map(([type, x, y]) => makeUnit(type, 'enemy', x, y));
  state.units = [...squad, ...enemies];
  log(`${map.name} — ${map.intro}`);
  log(`Objective: ${map.objective}. Your move, commander.`);
}

function startCampaign() {
  nextId = 1;
  state.stats = { turns: 0, kills: 0, falls: 0, dealt: 0, taken: 0, healed: 0, rating: '' };
  loadMap(0);
  state.screen = 'battle';
  banner('PLAYER PHASE', '#2ec4b6');
  sfx.phase();
  selectUnit(alive('player')[0]);
}

// ---------------------------------------------------------------- selection
function selectUnit(unit) {
  state.selected = unit;
  state.undoPoint = unit?.undo ?? null;
  ui.forecast = null;
  if (!unit || unit.side !== 'player' || unit.acted || state.phase !== 'player') {
    state.mode = 'idle'; state.reachable = null; state.targetTiles = null;
    return;
  }
  if (!unit.moved) {
    state.mode = 'move';
    state.reachable = reachableTiles(state.rows, unit, state.units);
    state.targetTiles = null;
  } else {
    enterActMode(unit);
  }
  sfx.select();
}

function enterActMode(unit) {
  state.mode = 'act';
  state.reachable = null;
  state.targetTiles = attackTiles(state.rows, unit, unit.x, unit.y);
}

function finishUnit(unit) {
  unit.acted = true;
  unit.undo = null;
  state.undoPoint = null;
  const next = alive('player').find((u) => !u.acted);
  if (next && state.screen === 'battle' && state.phase === 'player') selectUnit(next);
  else { state.mode = 'idle'; state.reachable = null; state.targetTiles = null; ui.forecast = null; }
}

// ---------------------------------------------------------------- effects
function floater(unit, text, color, big = false) {
  const c = tileCenter(unit.x, unit.y);
  ui.floaters.push({ text, color, big, px: c.px, py: c.py - 46, age: 0 });
}
function burst(unit, color, n = 16) {
  const c = tileCenter(unit.x, unit.y);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 0.6 + rng() * 2.2;
    ui.particles.push({ px: c.px, py: c.py - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.4, r: 2 + rng() * 3, color, age: 0, life: 520 + rng() * 420 });
  }
}

async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      state.anims.set(unit.id, { px: from.px + (to.px - from.px) * s / steps, py: from.py + (to.py - from.py) * s / steps });
      await sleep(16);
    }
  }
  state.anims.delete(unit.id);
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
}

function strikeSound(attacker) {
  if (attacker.type === 'archer' || attacker.type === 'spitter') sfx.bow();
  else if (attacker.type === 'mage') sfx.magic();
  else sfx.sword();
}

// One basic attack, plus the defender's counterattack when it survives in range.
async function doAttack(attacker, defender) {
  strikeSound(attacker);
  const report = resolveStrike(state.rows, state.units, attacker, defender, rng);
  await sleep(180);
  if (report.result === 'miss') {
    floater(defender, 'MISS', '#b8a888');
    log(`${attacker.title} strikes at ${defender.title} — missed (${report.hit}% to hit).`);
    sfx.miss();
  } else {
    floater(defender, `${report.result === 'crit' ? 'CRIT ' : ''}−${report.dealt}`, report.result === 'crit' ? '#ffd97a' : '#ff8a5c', report.result === 'crit');
    burst(defender, attacker.side === 'player' ? '#ffd97a' : '#e4572e');
    log(`${attacker.title} hits ${defender.title} for ${report.dealt}${report.result === 'crit' ? ' (critical!)' : ''}. ${defender.title} ${Math.max(0, defender.hp)}/${defender.maxHp} HP.`);
    if (attacker.side === 'player') state.stats.dealt += report.dealt; else state.stats.taken += report.dealt;
    sfx.hurt();
    if (attacker.poison && defender.hp > 0) log(`${defender.title} is poisoned!`);
  }
  if (defender.hp <= 0) { await onDeath(defender, attacker); return; }
  if (inRange(state.rows, defender, defender.x, defender.y, attacker.x, attacker.y)) {
    await sleep(260);
    strikeSound(defender);
    const counter = resolveStrike(state.rows, state.units, defender, attacker, rng);
    await sleep(160);
    if (counter.result === 'miss') {
      floater(attacker, 'MISS', '#b8a888');
      log(`${defender.title} counters — missed.`);
      sfx.miss();
    } else {
      floater(attacker, `−${counter.dealt}`, '#ff8a5c');
      burst(attacker, '#e4572e', 10);
      log(`${defender.title} counters ${attacker.title} for ${counter.dealt}.`);
      if (defender.side === 'player') state.stats.dealt += counter.dealt; else state.stats.taken += counter.dealt;
      sfx.hurt();
    }
    if (attacker.hp <= 0) await onDeath(attacker, defender);
  }
}

async function onDeath(unit, killer) {
  floater(unit, 'FALLEN', '#e4572e', true);
  burst(unit, unit.side === 'player' ? '#2ec4b6' : '#ffb347', 26);
  sfx.death();
  log(`${unit.title} has fallen${killer ? ` to ${killer.title}` : ''}!`);
  if (unit.side === 'enemy') state.stats.kills++; else state.stats.falls++;
  if (state.selected === unit) state.selected = null;
  await sleep(320);
  checkBattleEnd();
}

function checkBattleEnd() {
  if (state.screen !== 'battle') return true;
  const bossDown = state.units.some((u) => u.boss && u.hp <= 0);
  if (alive('player').length === 0) {
    state.screen = 'defeat'; sfx.defeat(); banner('DEFEAT', '#e4572e');
    return true;
  }
  if (alive('enemy').length === 0 || (state.mapIndex === 2 && bossDown)) {
    if (state.mapIndex >= MAPS.length - 1) {
      const s = state.stats;
      const score = s.kills * 10 - s.turns * 2 - s.falls * 25 + Math.max(0, 60 - s.taken);
      s.rating = score >= 150 ? 'S — Legend of the Cinderfall' : score >= 110 ? 'A — Master tactician'
        : score >= 75 ? 'B — Seasoned commander' : score >= 40 ? 'C — Bloodied but standing' : 'D — The cinders remember';
      state.screen = 'victory'; sfx.victory();
    } else {
      state.screen = 'mapclear'; sfx.victory();
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- skills
async function doSpecial(unit, tx, ty) {
  unit.skillCdLeft = unit.skillCd;
  if (unit.type === 'knight') { // Bulwark
    sfx.shield();
    const allies = alive('player').filter((u) => manhattan(u.x, u.y, unit.x, unit.y) <= 1);
    for (const ally of allies) { ally.buffDef = 3; floater(ally, '🛡 +3 DEF', '#ffd97a'); }
    log(`${unit.title} raises the Bulwark — ${allies.length} companion(s) gain +3 DEF.`);
    await sleep(300);
  } else if (unit.type === 'cleric') { // Mend
    const target = unitAt(state.units, tx, ty);
    sfx.heal();
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed;
    target.poisonTurns = 0;
    state.stats.healed += healed;
    floater(target, `+${healed} HP`, '#7bc950', true);
    burst(target, '#a8e063', 18);
    log(`${unit.title} mends ${target.title} for ${healed} HP and cleanses poison.`);
    await sleep(320);
  } else if (unit.type === 'archer' || unit.type === 'mage') { // Volley / Ember Nova
    if (unit.type === 'archer') sfx.bow(); else sfx.magic();
    const targets = areaTargets(state.units, unit, tx, ty, 'cross');
    burst({ x: tx, y: ty }, unit.type === 'mage' ? '#ff8a3c' : '#ffd97a', 30);
    log(`${unit.title} unleashes ${unit.skill}!`);
    await sleep(240);
    for (const target of targets) {
      const f = forecast(state.rows, state.units, unit, target);
      const dmg = Math.max(1, Math.round(f.dmg * (unit.type === 'archer' ? 0.75 : 1)));
      if (rng() * 100 < f.hit + 10) {
        target.hp = Math.max(0, target.hp - dmg);
        state.stats.dealt += dmg;
        floater(target, `−${dmg}`, '#ffb347', true);
        log(`${unit.skill} hits ${target.title} for ${dmg}.`);
        if (target.hp <= 0) await onDeath(target, unit);
      } else {
        floater(target, 'MISS', '#b8a888');
        log(`${target.title} dodges the ${unit.skill}!`);
      }
    }
    if (!targets.length) log('…but it catches no one. Aim at a foe next time.');
    await sleep(220);
  } else if (unit.type === 'rogue') { // Shadowstep: teleport, may still strike
    sfx.teleport();
    burst(unit, '#9a7bff', 20);
    unit.x = tx; unit.y = ty;
    burst(unit, '#9a7bff', 20);
    log(`${unit.title} shadowsteps across the field — and may still strike!`);
    enterActMode(unit);
    return; // does not finish the unit
  }
  finishUnit(unit);
  checkBattleEnd();
}

function specialTiles(unit) {
  if (unit.type === 'cleric') {
    return alive('player').filter((u) => manhattan(u.x, u.y, unit.x, unit.y) <= 3 && u.hp < u.maxHp)
      .map((u) => ({ x: u.x, y: u.y }));
  }
  if (unit.type === 'rogue') return tilesWithin(state.rows, state.units, unit.x, unit.y, 4);
  const [lo, hi] = unit.type === 'archer' ? [2, 4] : [1, 3];
  const tiles = [];
  for (const enemy of alive('enemy')) {
    const d = manhattan(unit.x, unit.y, enemy.x, enemy.y);
    if (d >= lo && d <= hi) tiles.push({ x: enemy.x, y: enemy.y });
  }
  return tiles;
}

// ---------------------------------------------------------------- phases
function tickStatuses(side) {
  for (const unit of alive(side)) {
    if (unit.poisonTurns > 0) {
      unit.poisonTurns--;
      unit.hp = Math.max(0, unit.hp - 3);
      floater(unit, '☠ −3', '#a8c256');
      log(`Poison burns ${unit.title} for 3 HP.`);
      if (unit.hp <= 0) { onDeath(unit, null); }
    }
    const terrain = state.rows[unit.y][unit.x];
    if (terrain === 'E' && unit.hp > 0) {
      unit.hp = Math.max(0, unit.hp - 2);
      floater(unit, '🔥 −2', '#ff8a3c');
      log(`The ember vent scorches ${unit.title} for 2 HP.`);
      if (unit.hp <= 0) { onDeath(unit, null); }
    }
  }
}

async function endPlayerTurn() {
  if (state.phase !== 'player' || state.busy || state.screen !== 'battle') return;
  state.busy = true;
  state.selected = null; state.mode = 'idle'; state.reachable = null; state.targetTiles = null;
  ui.forecast = null;
  state.phase = 'enemy';
  banner('ENEMY PHASE', '#e4572e');
  sfx.enemyPhase();
  log('— Enemy phase —');
  await sleep(750);
  tickStatuses('enemy');
  if (checkBattleEnd()) { state.busy = false; return; }

  const map = MAPS[state.mapIndex];
  if (map.wave && map.wave.turn === state.turn && !state.waveSpawned) {
    state.waveSpawned = true;
    for (const [type, x, y] of map.wave.units) {
      if (!unitAt(state.units, x, y)) state.units.push(makeUnit(type, 'enemy', x, y));
    }
    banner('AMBUSH!', '#e4572e');
    log('More shapes burst from the thornwood — reinforcements!');
    await sleep(800);
  }

  for (const enemy of alive('enemy')) {
    if (state.screen !== 'battle') break;
    if (enemy.hp <= 0) continue;
    state.activeUnit = enemy;
    const plan = planEnemyTurn(state.rows, state.units, enemy);
    if (plan.moveTo.x !== enemy.x || plan.moveTo.y !== enemy.y) {
      const reach = reachableTiles(state.rows, enemy, state.units);
      const node = reach.get(key(plan.moveTo.x, plan.moveTo.y));
      if (node) await animateMove(enemy, pathTo(node));
    }
    enemy.acted = true;
    if (plan.target && plan.target.hp > 0 && inRange(state.rows, enemy, enemy.x, enemy.y, plan.target.x, plan.target.y)) {
      await doAttack(enemy, plan.target);
      await sleep(220);
    }
    if (checkBattleEnd()) break;
  }
  state.activeUnit = null;
  state.busy = false;
  if (state.screen !== 'battle') return;

  // New player phase.
  state.turn++;
  state.stats.turns++;
  state.phase = 'player';
  for (const unit of state.units) {
    unit.acted = false; unit.moved = false; unit.undo = null;
    if (unit.side === 'player') {
      unit.buffDef = 0;
      if (unit.skillCdLeft > 0) unit.skillCdLeft--;
    }
  }
  banner(`PLAYER PHASE — TURN ${state.turn}`, '#2ec4b6');
  sfx.phase();
  log(`— Turn ${state.turn}: your move —`);
  tickStatuses('player');
  if (checkBattleEnd()) return;
  const first = alive('player').find((u) => !u.acted);
  if (first) selectUnit(first);
}

// ---------------------------------------------------------------- input
async function handleTileClick(x, y) {
  if (state.screen !== 'battle' || state.phase !== 'player' || state.busy) return;
  const clicked = unitAt(state.units, x, y);
  const sel = state.selected;

  if (sel && sel.side === 'player' && !sel.acted) {
    if (state.mode === 'move' && state.reachable?.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      state.busy = true;
      const node = state.reachable.get(key(x, y));
      sel.undo = { x: sel.x, y: sel.y };
      state.undoPoint = sel.undo;
      await animateMove(sel, pathTo(node));
      sel.moved = true;
      state.busy = false;
      enterActMode(sel);
      log(`${sel.title} moves. Attack, use ${sel.skill ?? 'a skill'}, or wait.`);
      return;
    }
    if ((state.mode === 'act' || state.mode === 'attack') && clicked?.side === 'enemy'
      && inRange(state.rows, sel, sel.x, sel.y, x, y)) {
      state.busy = true;
      await doAttack(sel, clicked);
      state.busy = false;
      if (sel.hp > 0) finishUnit(sel);
      checkBattleEnd();
      return;
    }
    if (state.mode === 'special' && state.targetTiles?.some((t) => t.x === x && t.y === y)) {
      state.busy = true;
      await doSpecial(sel, x, y);
      state.busy = false;
      return;
    }
  }
  if (clicked?.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
  if (clicked) { ui.hoverUnit = clicked; sfx.select(); return; }
  if (sel && state.mode === 'move' && x === sel.x && y === sel.y) { sel.moved = true; enterActMode(sel); }
}

async function handleButton(id) {
  const sel = state.selected;
  ensureAudio();
  if (id === 'endturn') { endPlayerTurn(); return; }
  if (!sel || sel.side !== 'player' || sel.acted || state.busy) { sfx.denied(); return; }
  if (id === 'attack') {
    if (!sel.moved) { sel.moved = true; }
    state.mode = 'attack';
    state.reachable = null;
    state.targetTiles = attackTiles(state.rows, sel, sel.x, sel.y);
    log(`${sel.title}: choose a foe in the red tiles.`);
  } else if (id === 'special') {
    if (!sel.skill || sel.skillCdLeft > 0) { sfx.denied(); return; }
    if (sel.type === 'knight') {
      if (!sel.moved) sel.moved = true;
      state.busy = true;
      await doSpecial(sel, sel.x, sel.y);
      state.busy = false;
      return;
    }
    if (!sel.moved) sel.moved = true;
    state.mode = 'special';
    state.reachable = null;
    state.targetTiles = specialTiles(sel);
    log(state.targetTiles.length
      ? `${sel.title}: choose a target for ${sel.skill}.`
      : `${sel.skill} has no valid target from here.`);
    if (!state.targetTiles.length) sfx.denied();
  } else if (id === 'wait') {
    log(`${sel.title} holds position.`);
    finishUnit(sel);
  } else if (id === 'undo') {
    if (sel.undo) {
      sel.x = sel.undo.x; sel.y = sel.undo.y;
      sel.undo = null; sel.moved = false;
      state.undoPoint = null;
      selectUnit(sel);
      log(`${sel.title} steps back.`);
    } else sfx.denied();
  }
}

function updateHover(x, y) {
  ui.cursor = { x, y };
  ui.hoverUnit = unitAt(state.units, x, y);
  ui.path = null;
  ui.forecast = null;
  const sel = state.selected;
  if (!sel || sel.side !== 'player' || state.phase !== 'player') return;
  if (state.mode === 'move' && state.reachable?.has(key(x, y))) {
    ui.path = pathTo(state.reachable.get(key(x, y)));
  }
  const target = ui.hoverUnit;
  if (target?.side === 'enemy' && !sel.acted) {
    // Forecast from where the strike would actually be launched: here if in
    // range, otherwise the best reachable tile that brings the foe in range.
    let from = null;
    if (inRange(state.rows, sel, sel.x, sel.y, target.x, target.y)) from = { x: sel.x, y: sel.y };
    else if (state.mode === 'move' && state.reachable) {
      let bestDmg = -1;
      for (const node of state.reachable.values()) {
        if (!inRange(state.rows, sel, node.x, node.y, target.x, target.y)) continue;
        const f = forecast(state.rows, state.units, sel, target, node.x, node.y);
        if (f.dmg * f.hit > bestDmg) { bestDmg = f.dmg * f.hit; from = node; }
      }
    }
    if (from) {
      const f = forecast(state.rows, state.units, sel, target, from.x, from.y);
      const counter = !f.kills && inRange(state.rows, target, target.x, target.y, from.x, from.y)
        ? forecast(state.rows, state.units, target, sel, target.x, target.y) : null;
      ui.forecast = { ...f, attacker: sel, defender: target, counter };
      if (from.x !== sel.x || from.y !== sel.y) ui.path = pathTo(from);
    }
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * VIEW_W / rect.width,
    py: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}
function tileAt(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < 12 && y < 9 ? { x, y } : null;
}

canvas.addEventListener('pointermove', (event) => {
  const { px, py } = canvasPos(event);
  const tile = tileAt(px, py);
  if (tile) updateHover(tile.x, tile.y);
});
canvas.addEventListener('pointerdown', async (event) => {
  ensureAudio();
  const { px, py } = canvasPos(event);
  if (event.button === 2) { // right-click cancels / undoes
    if (ui.help) { ui.help = false; return; }
    const sel = state.selected;
    if (sel && (state.mode === 'attack' || state.mode === 'special')) enterActMode(sel);
    else if (sel?.undo && !sel.acted) handleButton('undo');
    return;
  }
  if (state.screen === 'title') { startCampaign(); return; }
  if (state.screen === 'mapclear') {
    const squad = state.units.filter((u) => u.side === 'player');
    state.waveSpawned = false;
    loadMap(state.mapIndex + 1, { keepSquad: squad });
    state.screen = 'battle';
    banner('PLAYER PHASE', '#2ec4b6');
    selectUnit(alive('player')[0]);
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') { startCampaign(); return; }
  if (ui.help) { ui.help = false; return; }
  const btn = ui.buttons.find((b) => b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  const tile = tileAt(px, py);
  if (tile) { updateHover(tile.x, tile.y); handleTileClick(tile.x, tile.y); }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (event) => {
  ensureAudio();
  const k = event.key.toLowerCase();
  if (state.screen === 'title' && (k === 'enter' || k === ' ')) { startCampaign(); return; }
  if ((state.screen === 'victory' || state.screen === 'defeat') && (k === 'r' || k === 'enter')) { startCampaign(); return; }
  if (state.screen === 'mapclear' && k === 'enter') { canvas.dispatchEvent(new PointerEvent('pointerdown')); return; }
  if (k === 'h') { ui.help = !ui.help; return; }
  if (k === 'm') { setMuted(!isMuted()); log(isMuted() ? 'Sound muted.' : 'Sound on.'); return; }
  if (state.screen !== 'battle') return;
  if (k === 'escape') {
    if (ui.help) ui.help = false;
    else if (state.selected && (state.mode === 'attack' || state.mode === 'special')) enterActMode(state.selected);
    else if (state.selected?.undo) handleButton('undo');
    return;
  }
  if (k === 'tab') {
    event.preventDefault();
    const ready = alive('player').filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.indexOf(state.selected);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
    return;
  }
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k]) {
    event.preventDefault();
    const [dx, dy] = arrows[k];
    updateHover(
      Math.max(0, Math.min(11, ui.cursor.x + dx)),
      Math.max(0, Math.min(8, ui.cursor.y + dy)),
    );
    return;
  }
  if (k === 'enter') { handleTileClick(ui.cursor.x, ui.cursor.y); return; }
  if (k === 'a') handleButton('attack');
  else if (k === 's') handleButton('special');
  else if (k === 'w') handleButton('wait');
  else if (k === 'e') endPlayerTurn();
  else if (k === 'r' && state.phase === 'player' && !state.busy) startCampaign();
});

// ---------------------------------------------------------------- boot / loop
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  canvas.style.position = 'fixed';
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW_W * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW_H * scale) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

loadMap(0);
const shot = params.get('shot');
if (shot) {
  applyShot(shot, { state, ui, loadMap, makeUnit, selectUnit, enterActMode, updateHover, log, alive });
} else {
  state.screen = 'title';
  selectUnit(alive('player')[0]);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  ui.time = now;
  for (const f of ui.floaters) f.age += dt;
  ui.floaters = ui.floaters.filter((f) => f.age < 1150);
  for (const p of ui.particles) p.age += dt;
  ui.particles = ui.particles.filter((p) => p.age < p.life);
  drawScene(ctx, state, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

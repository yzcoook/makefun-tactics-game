// board.js — pure grid logic: terrain lookup, Dijkstra movement ranges with
// terrain costs, path reconstruction and attack-range tiles. No DOM, no state;
// main.js and ai.js both plan with these, and the node self-test imports them.

import { COLS, ROWS, TERRAIN } from './config.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const key = (x, y) => `${x},${y}`;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(rows, x, y) {
  return TERRAIN[rows[y][x]] ?? TERRAIN['.'];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) ?? null;
}

// Movement cost for `unit` to enter a tile. Wraiths drift: every passable tile
// costs them 1. Occupied tiles: allies may be passed through but not stopped on;
// enemies block entirely (that is what makes a front line a front line).
function enterCost(rows, unit, x, y, units) {
  const t = terrainAt(rows, x, y);
  if (!Number.isFinite(t.cost)) return Infinity;
  const occ = unitAt(units, x, y);
  if (occ && occ !== unit && occ.side !== unit.side) return Infinity;
  return unit.ghost ? 1 : t.cost;
}

// Dijkstra from the unit's tile. Returns a Map key -> {x, y, cost, prev} of every
// tile the unit can END its move on within its movement points.
export function reachableTiles(rows, unit, units) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = enterCost(rows, unit, nx, ny, units);
      if (!Number.isFinite(step)) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  // Cannot stop on a tile another living unit occupies (own start tile excepted).
  for (const [k, node] of [...best]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// The tile-by-tile path to a reachable node, start tile first.
export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.prev) path.push({ x: n.x, y: n.y });
  return path.reverse();
}

// Effective attack range from a tile: standing on a hill stretches a ranged
// weapon by one tile (melee stays melee).
export function rangeFrom(rows, unit, x, y) {
  const [lo, hi] = unit.range;
  const bonus = terrainAt(rows, x, y).high && hi > 1 ? 1 : 0;
  return [lo, hi + bonus];
}

export function inRange(rows, unit, fromX, fromY, tx, ty) {
  const [lo, hi] = rangeFrom(rows, unit, fromX, fromY);
  const d = manhattan(fromX, fromY, tx, ty);
  return d >= lo && d <= hi;
}

// Every tile a unit could strike from a given tile (for the red overlay).
export function attackTiles(rows, unit, fromX, fromY) {
  const [lo, hi] = rangeFrom(rows, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(fromX, fromY, x, y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Tiles within `dist` Manhattan steps that are passable and unoccupied
// (Shadowstep destinations, Mend targets are filtered by the caller).
export function tilesWithin(rows, units, cx, cy, dist, { passableOnly = true } = {}) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (manhattan(cx, cy, x, y) > dist) continue;
    if (passableOnly && !Number.isFinite(terrainAt(rows, x, y).cost)) continue;
    if (unitAt(units, x, y)) continue;
    tiles.push({ x, y });
  }
  return tiles;
}

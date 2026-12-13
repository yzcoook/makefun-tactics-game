// ai.js — the enemy commander. For each enemy unit it weighs every tile it can
// reach against every target it could strike from there, scoring expected damage,
// kills, focus on wounded or soft targets, good ground, and how exposed the tile
// leaves it. If nothing is in reach it advances on the nearest foe, preferring
// cover. Deterministic given the board, so its plans are testable.

import { inRange, manhattan, reachableTiles, terrainAt } from './board.js';
import { forecast } from './combat.js';

function exposure(rows, units, enemy, x, y) {
  // How much pain the player squad could answer with next phase, roughly:
  // each living player whose move+range covers the tile counts their ATK.
  let threat = 0;
  for (const p of units) {
    if (p.hp <= 0 || p.side !== 'player') continue;
    if (manhattan(p.x, p.y, x, y) <= p.move + p.range[1]) threat += p.atk;
  }
  return threat;
}

export function planEnemyTurn(rows, units, enemy) {
  const players = units.filter((u) => u.hp > 0 && u.side === 'player');
  if (!players.length) return { moveTo: { x: enemy.x, y: enemy.y }, target: null };
  const reach = reachableTiles(rows, enemy, units);

  let best = null;
  for (const node of reach.values()) {
    const ground = terrainAt(rows, node.x, node.y);
    const cover = ground.def * 1.5 + ground.eva * 0.05;
    for (const target of players) {
      if (!inRange(rows, enemy, node.x, node.y, target.x, target.y)) continue;
      const f = forecast(rows, units, enemy, target, node.x, node.y);
      const expected = f.dmg * (f.hit / 100);
      let score = expected * 3 + cover;
      if (f.kills) score += 40;                       // finish them
      if (target.hp <= target.maxHp * 0.4) score += 8; // focus the wounded
      if (target.type === 'cleric' || target.type === 'mage') score += 5; // soft, dangerous
      // A counterattack that would kill us is a bad trade unless we kill first.
      if (!f.kills && inRange(rows, target, target.x, target.y, node.x, node.y)) {
        const counter = forecast(rows, units, target, enemy, target.x, target.y);
        score -= counter.dmg * (counter.hit / 100) * 1.6;
        if (counter.dmg >= enemy.hp) score -= 25;
      }
      score -= exposure(rows, units, enemy, node.x, node.y) * 0.12;
      score -= node.cost * 0.1; // prefer not to wander
      if (!best || score > best.score) best = { score, moveTo: { x: node.x, y: node.y }, target };
    }
  }
  if (best) return best;

  // Nothing in reach: advance toward the nearest player, favouring cover and
  // keeping ranged units from walking into melee they cannot answer.
  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...players.map((p) => manhattan(node.x, node.y, p.x, p.y)));
    const ground = terrainAt(rows, node.x, node.y);
    let score = -nearest * 4 + ground.def * 1.5 + ground.eva * 0.05 - node.cost * 0.1;
    if (enemy.range[0] > 1 && nearest === 1) score -= 12; // archers dislike hugs
    if (enemy.boss) score -= Math.max(0, 6 - nearest) * 0; // the Warlord comes to you
    if (!advance || score > advance.score) advance = { score, moveTo: { x: node.x, y: node.y }, target: null };
  }
  return advance ?? { moveTo: { x: enemy.x, y: enemy.y }, target: null };
}

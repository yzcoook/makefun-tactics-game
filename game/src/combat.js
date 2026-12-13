// combat.js — pure combat maths: damage forecasts the player reads before
// committing, flanking, terrain and aura modifiers, and resolving a strike.
// The forecast and the resolution share one formula, so the preview never lies
// (only the hit and crit dice are unknown, and both odds are shown).

import { manhattan, terrainAt } from './board.js';

// Is an ally of `attacker` (other than the attacker) standing beside `defender`?
export function isFlanked(units, attacker, defender) {
  return units.some((u) => u.hp > 0 && u !== attacker && u.side === attacker.side
    && manhattan(u.x, u.y, defender.x, defender.y) === 1);
}

// The Warlord's banner: enemy units within 2 tiles of a living aura unit hit harder.
export function auraBonus(units, unit) {
  if (unit.side !== 'enemy' || unit.aura) return 0;
  return units.some((u) => u.hp > 0 && u.aura && manhattan(u.x, u.y, unit.x, unit.y) <= 2) ? 2 : 0;
}

// Forecast one strike from (fromX, fromY) — the attacker's tile after moving.
// Returns { dmg, hit, crit, kills, notes[] } where notes explain every modifier,
// so a miss or a shrug of damage always has a visible reason.
export function forecast(rows, units, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const notes = [];
  let atk = attacker.atk + auraBonus(units, attacker);
  if (auraBonus(units, attacker)) notes.push('Warlord aura +2 ATK');
  const atkTerrain = terrainAt(rows, fromX, fromY);
  if (atkTerrain.high && attacker.range[1] > 1) { atk += 2; notes.push('High ground +2 ATK'); }
  if (atkTerrain.ember) { atk += 3; notes.push('Ember vent +3 ATK (burns 2 HP/turn)'); }
  const flank = isFlanked(units, attacker, defender);
  if (flank) {
    const bonus = attacker.type === 'rogue' ? 4 : 2;
    atk += bonus;
    notes.push(attacker.type === 'rogue' ? `Flanked! Rogue +${bonus} ATK` : `Flanked +${bonus} ATK`);
  }
  const defTerrain = terrainAt(rows, defender.x, defender.y);
  let def = defender.def + defTerrain.def + (defender.buffDef || 0);
  if (defTerrain.def) notes.push(`${defTerrain.name} +${defTerrain.def} DEF`);
  if (defender.buffDef) notes.push(`Bulwark +${defender.buffDef} DEF`);
  const dmg = Math.max(1, atk - def);
  let hit = attacker.hit - defTerrain.eva - (flank ? 0 : 0) + (flank ? 10 : 0);
  if (defTerrain.eva) notes.push(`${defTerrain.name} −${defTerrain.eva}% to hit`);
  if (flank) notes.push('Flanked +10% to hit');
  hit = Math.max(5, Math.min(100, hit));
  return { dmg, hit, crit: attacker.crit, kills: dmg >= defender.hp, notes };
}

// Resolve a strike with the supplied rng. Mutates defender.hp; returns a report
// the caller turns into floaters, sound and log lines.
export function resolveStrike(rows, units, attacker, defender, rng, fromX = attacker.x, fromY = attacker.y) {
  const f = forecast(rows, units, attacker, defender, fromX, fromY);
  if (rng() * 100 >= f.hit) return { ...f, result: 'miss', dealt: 0 };
  const crit = rng() * 100 < f.crit;
  const dealt = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  defender.hp = Math.max(0, defender.hp - dealt);
  if (attacker.poison && defender.hp > 0) defender.poisonTurns = 2;
  return { ...f, result: crit ? 'crit' : 'hit', dealt, killed: defender.hp <= 0 };
}

// Area skills share this: every enemy of `caster` on the target tile or beside it.
export function areaTargets(units, caster, tx, ty, shape = 'cross') {
  return units.filter((u) => {
    if (u.hp <= 0 || u.side === caster.side) return false;
    const d = manhattan(u.x, u.y, tx, ty);
    return shape === 'cross' ? d <= 1 : d === 0;
  });
}

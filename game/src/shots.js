// shots.js — deterministic screenshot scenes (?shot=cover|battle|boss|victory).
// Each one puts the real game into a genuine mid-battle state — same units, same
// overlays, same forecast maths — so the screenshots in screenshots/ are honest
// renders of the game a player gets, framed at its most readable moments.

function place(state, type, x, y, hp) {
  const unit = state.units.find((u) => u.type === type && u.hp > 0 && !u._placed);
  if (!unit) return null;
  unit._placed = true;
  unit.x = x; unit.y = y;
  if (hp) unit.hp = hp;
  return unit;
}

function clearPlaced(state) {
  for (const u of state.units) delete u._placed;
}

export function applyShot(name, api) {
  const { state, ui, loadMap, selectUnit, updateHover, log } = api;
  state.banner = null;
  state.screen = 'battle';

  if (name === 'cover') {
    // Map I, turn 3: Wren the archer holds the cinder hill, move range shown,
    // forecast open on the husk she is about to drop.
    loadMap(0);
    state.turn = 3;
    clearPlaced(state);
    place(state, 'knight', 4, 5, 27);
    const archer = place(state, 'archer', 5, 4, 22);
    place(state, 'mage', 3, 6, 18);
    place(state, 'cleric', 3, 4, 24);
    place(state, 'rogue', 6, 6, 19);
    place(state, 'husk', 7, 3, 13);
    place(state, 'husk', 7, 5, 20);
    place(state, 'spitter', 10, 4, 17);
    place(state, 'husk', 6, 2, 9);
    place(state, 'wraith', 10, 2, 18);
    place(state, 'brute', 10, 6, 34);
    const knight = state.units.find((u) => u.type === 'knight');
    knight.acted = true;
    log('Ser Branna holds the ford. The husks press in from the blackwater.');
    log('Wren has the high ground — her bow reaches a tile farther.');
    selectUnit(archer);
    updateHover(7, 3);
  } else if (name === 'battle') {
    // Map II ambush: Odo lines up an Ember Nova on the clustered husks while
    // Pell, poisoned, waits for Sister Vale. Skill targeting tiles shown.
    loadMap(1);
    state.turn = 4;
    clearPlaced(state);
    place(state, 'knight', 5, 5, 24);
    place(state, 'archer', 4, 7, 15);
    const mage = place(state, 'mage', 5, 6, 20);
    place(state, 'cleric', 6, 7, 21);
    const rogue = place(state, 'rogue', 7, 5, 12);
    rogue.poisonTurns = 1;
    place(state, 'wraith', 3, 4, 11);
    place(state, 'wraith', 8, 3, 18);
    place(state, 'spitter', 5, 2, 17);
    place(state, 'husk', 5, 4, 14);
    place(state, 'husk', 6, 4, 20);
    place(state, 'brute', 6, 3, 31);
    place(state, 'spitter', 9, 5, 9);
    state.units.find((u) => u.type === 'knight').acted = true;
    state.units.find((u) => u.type === 'knight').buffDef = 3;
    log('Ambush! Shapes burst from the thornwood on every side.');
    log('Odo gathers the embers — Ember Nova will catch the whole cluster.');
    selectUnit(mage);
    state.mode = 'special';
    state.reachable = null;
    state.targetTiles = state.units
      .filter((u) => u.side === 'enemy' && u.hp > 0 && Math.abs(u.x - mage.x) + Math.abs(u.y - mage.y) <= 3)
      .map((u) => ({ x: u.x, y: u.y }));
    updateHover(5, 4);
    ui.floaters.push({ text: '☠ −3', color: '#a8c256', big: false, px: 24 + 7 * 64 + 32, py: 104 + 5 * 64 - 20, age: 150 });
  } else if (name === 'boss') {
    // Map III: the squad closes on the Ashen Warlord between his brutes.
    // Ser Branna's move range is up and the forecast prices the charge.
    loadMap(2);
    state.turn = 5;
    clearPlaced(state);
    const knight = place(state, 'knight', 5, 4, 26);
    place(state, 'archer', 3, 6, 18);
    place(state, 'mage', 6, 6, 14);
    place(state, 'cleric', 5, 7, 24);
    place(state, 'rogue', 6, 1, 17); // Pell flanks the Warlord from the ruins
    place(state, 'warlord', 5, 1, 38);
    place(state, 'brute', 4, 2, 29);
    place(state, 'brute', 7, 2, 40);
    place(state, 'spitter', 2, 1, 12);
    place(state, 'spitter', 9, 1, 17);
    place(state, 'wraith', 2, 4, 10);
    place(state, 'wraith', 9, 4, 18);
    log('The Ashen Warlord rises from his throne. His banner stiffens the husks.');
    log('Fell him, and the war ends — whatever the brutes think about it.');
    selectUnit(knight);
    updateHover(5, 1);
  } else if (name === 'victory') {
    loadMap(2);
    state.turn = 7;
    clearPlaced(state);
    place(state, 'knight', 5, 3, 19);
    place(state, 'archer', 3, 5, 16);
    place(state, 'mage', 6, 5, 11);
    place(state, 'cleric', 5, 6, 22);
    place(state, 'rogue', 6, 2, 9);
    for (const u of state.units) if (u.side === 'enemy') u.hp = 0;
    state.stats = { turns: 17, kills: 19, falls: 1, dealt: 312, taken: 148, healed: 56, rating: 'A — Master tactician' };
    log('The Warlord falls. Silence, then birdsong, over the cooling cinders.');
    state.screen = 'victory';
    state.selected = null;
    state.mode = 'idle';
  } else {
    state.screen = 'title';
  }
  state.banner = null;
}

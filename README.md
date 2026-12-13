# makefun-tactics-game

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yzcoook/makefun-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yzcoook/makefun-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Cinderfall Tactics** — an original, complete turn-based tactics game that plays offline in a desktop browser from its own static files. Five companions — Ser Branna the knight, Wren the archer, Odo the embermage, Sister Vale the cleric and Pell the rogue — fight across three burning maps to bring down the Ashen Warlord: hold Cinder Ford against the husks, survive the Thornwood Ambush (reinforcements burst from the tree line on turn 4), then storm the Ashen Throne. Every unit moves once and acts once per phase; a damage forecast prices every strike before you commit, terrain and flanking decide fights, and the enemy commander weighs kills, cover, counterattacks and exposure before it moves. Entered in make.fun's "Make the best turn-based tactics game" bounty.

- Grid tactics with real positioning: thornwood and ruins soak damage and spoil aim, cinder hills stretch bows (+1 range, +2 ATK), ember vents hit harder but burn you, blackwater and basalt walls block the way
- Flanking opens a foe up (+hit, +damage — Pell the rogue gets +4); forecast panel shows damage, hit %, crit %, the counterattack, and *why*
- Five distinct classes with cooldown skills: Bulwark, Volley, Ember Nova, Mend, Shadowstep (teleport, then still strike)
- Five enemy kinds: ash husks, poison-spitting cinder spitters, basalt brutes, thorn wraiths that drift through cover, and the Warlord whose banner stiffens nearby husks
- Enemy AI that finishes the wounded, hunts your cleric and mage, avoids suicidal counters, and keeps its spitters out of melee
- Three maps that end, squad recovery between them, campaign stats and a commander rating (S–D) at victory
- Keyboard and mouse: click to move/attack, Tab cycles units, arrows + Enter, A/S/W/E actions, Esc/right-click cancels or undoes a move, H help, M mute
- Synthesised WebAudio swords, bows, ember magic, healing chimes and war drums — no audio files, no network requests, no dependencies

## Run it

Play it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly. To hand the game in the way the grader does (copies `game/` and `screenshots/` out and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node.js 22.18 or later; no dependencies, nothing to install.

## Structure

`game/src/config.js` (terrain, classes, maps) · `board.js` (Dijkstra movement, ranges) · `combat.js` (forecast + strike maths) · `ai.js` (enemy commander) · `render.js` (canvas art, overlays, forecast panel) · `audio.js` (WebAudio synth) · `main.js` (state, turn flow, input) · `shots.js` (deterministic screenshot scenes) · `rng.js` (seeded randomness)

---

<sub>Entered on [make.fun](https://make.fun/?ref=bxcemm9k&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>

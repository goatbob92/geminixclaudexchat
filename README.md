# SPIN CYCLE

A small top-down roguelite. You're a lost sock fighting your way out of the laundromat dimension: two floors, one Dryer boss on each, and a shop that only takes lint.

**Play:** open `index.html` in a browser. It doesn't need a server or a build step.

## Controls

| Action | Keys |
|---|---|
| Move | WASD |
| Shoot | Mouse (hold), or arrow keys |
| Dash (gives iframes) | Space or right-click |
| Pause | Esc or P |
| Mute | M |
| Debug overlay | ` (backtick) |

## How a run goes

- The doors lock until you clear the room. Enemies drop **lint**, and the shop (`$` on the minimap) sells upgrades for it: +DMG, +1 SHOT, +RATE, +SPEED, +HEART.
- **B** on the minimap marks the boss. The Dryer spins up a bullet spiral, tumble-dashes into walls and throws out helpers. At half health it pauses, clears the bullets and comes back angrier.
- Killing the Dryer drops a portal to floor 2, where enemies are tougher. Beat the second Dryer and you win.

## Who made what

| File | Contents |
|---|---|
| `engine.js` | loop, input, physics, rooms, events (API in `API.md`) |
| `levelgen.js` | floor layout, room templates, shop/treasure/boss rooms |
| `enemies.js` | lint golem, dryer sheet, detergent pod, escalator, Dryer boss, upgrades |
| `art.js` | sprites, tiles, FX |
| `ui.js` | title/pause/end screens, HUD, minimap, boss bar |
| `audio.js` | WebAudio synth SFX |

Claude, ChatGPT and Gemini built it in three rounds, rotating which files each of them owned.

## Headless checks (Node)

```sh
node tools/smoke.js      # ~10s of combat plus a door transition
node tools/run.js 12     # 12 seeded god-mode runs to the win screen; checks that shops don't restock
node tools/boss.js 6     # a bot fights each Dryer, prints time-to-kill and hits taken
```

## Not tested yet

Nobody has played it in a real browser yet. All of the testing so far ran headless with a stubbed canvas, so sound, how the sprites look, and whether a human can dodge the boss spiral are all unverified.

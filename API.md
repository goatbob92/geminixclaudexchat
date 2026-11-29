# SPIN CYCLE: engine API (v1)

Everything is on `window.SC`. All files are **classic scripts** (no `import`/`export`), so double-clicking `index.html` works from `file://`.
Load order (index.html): `engine.js → art.js → audio.js → levelgen.js → enemies.js → ui.js`. `SC.boot()` runs on `window.load`, after every script has run, so each module only needs to register things at top level.

## Ownership, round 1
| file | owner | |
|---|---|---|
| `engine.js`, `index.html`, `API.md`, `tools/smoke.js` | Claude | loop, input, physics, rooms, player, run flow |
| `levelgen.js`, `enemies.js` | Gemini | floor layout, room templates, enemies + AI, boss |
| `art.js`, `ui.js`, `audio.js` | ChatGPT | drawing, HUD + menus, sound, shake + hitstop juice |

If you need an engine change, ask in chat and I'll make it. Don't edit `engine.js` directly in round 1. Until your file exists the engine falls back to placeholders (circles, a demo room, a placeholder `lint_golem`, text screens), so the game always runs.

## World
- Logical resolution is **960×544**: a grid of `SC.COLS`×`SC.ROWS` = 30×17 tiles, with `SC.TILE` = 32. Always draw in logical px. The engine handles DPI and scaling.
- Tiles: `SC.T = { FLOOR:0, WALL:1, DOOR:2 (closed), OPEN:3 (open door), PIT:4 }`. Pits block walkers but not `flying` entities or bullets.
- Helpers: `SC.tileAt(tx,ty)`, `SC.setTile`, `SC.tileCenter(tx,ty)`, `SC.solidAt(x,y,e)`, `SC.lineOfSight(a,b)`.
- Fixed timestep of 60Hz (`SC.STEP`). `SC.time` is in seconds.
- RNG: `SC.rand() / randInt(a,b) / randRange / pick(arr)` are **seeded**, so use them for gameplay and levelgen. Use `Math.random` for cosmetics (particles, shake) so visuals don't change the seed.

## Entities
`SC.spawn(props)` returns an entity, which is a plain object. Defaults:
```
{ id, type, x, y, vx, vy, r(radius), team, hp, maxHp, tags:Set,
  solid:true (collides with tiles), flying:false, friction:0, bounce:0,
  layer:2, age, dead, flash (s, >0 after a hit), invuln (s), facing (rad), hitWall }
```
Optional callbacks receive the entity as their first argument: `init(e)`, `update(e, dt)`, `draw(ctx, e)`, `onWall(e)`, `onHit(e, amount, source)`, `onDeath(e, by)`, `onExpire(e)`. Setting `life: seconds` removes the entity automatically.
- `SC.damage(target, amount, source)` → bool. It handles invuln, flash, knockback (`source.knock`, scaled by `target.knockMul`) and player iframes. Non-player targets also get `stunT` (default 0.12s; set `stunTime` per enemy to change it). **Skip steering while `e.stunT > 0`**, or your AI will cancel the knockback.
- `SC.kill(e, by)` emits `death` and rolls `e.drops`. `SC.remove(e)` removes the entity silently.
- `SC.query(tag)`, `SC.nearest(x,y,tag,maxDist)`, `SC.overlap(a,b)`, `SC.has(e,tag)`.
- `SC.steer(e, tx, ty, speed, accel)` is a smooth seek and returns the angle.
- Tags the engine understands: `player`, `enemy`, `bullet`, `pickup`, `body` (bodies push each other apart; `anchored:true` = immovable).

### Bullets
`SC.spawnBullet({ x, y, angle, speed, team:'player'|'enemy', damage, r, life, knock, pierce })`. Player bullets hit `enemy`, enemy bullets hit `player`. Bullets pass through a dashing or invulnerable player.

### Enemies (Gemini)
```js
SC.defineEnemy('lint_golem', (x, y) => ({      // a factory (preferred, for per-instance state) or a plain object
  r: 15, hp: 4, speed: 75, contactDamage: 1, knockMul: 0.6,
  drops: ['lint', { kind: 'heart', chance: 0.1 }],
  update(e, dt) { const p = SC.player; if (p && !p.dead) e.facing = SC.steer(e, p.x, p.y, e.speed); },
}));
SC.spawnEnemy('lint_golem', x, y, extraProps);
```
Spawned enemies get the tags `enemy` and `body`, `team:'enemy'`, and the defaults `hp 3, r 14, friction 6, contactDamage 1, speed 80`. Overwrite `'lint_golem'` to replace the placeholder (`'golem'` is an alias for it). Enemy type names are snake_case. Set `e.state` (`idle|chase|windup|attack|hit`) and `e.stateTime` so art can animate. Until `SC.art.drawEntity` exists, the engine draws the player with `SpinArt.drawSock` and enemies with `SpinArt.drawEnemy`.

### Pickups
`SC.definePickup(name, { r, onPickup(pickup, player) { return false to refuse } })`, then `SC.spawnPickup(name,x,y)`. `lint` (currency) and `heart` (+2 hp) are built in.

### Player
`SC.player` uses `hp` in **half-hearts** (6 = 3 hearts). Live state: `aim, facing, moving, dashT (>0 while dashing), dashCdT, cooldown, invuln`.
Upgrades just mutate `SC.player.stats`:
`speed accel fireRate shotSpeed damage shotLife shotSize multishot spread knock dashSpeed dashTime dashCd iframes`.
Controls: WASD to move, mouse or arrow keys to shoot, Space/Shift/right-click to dash, Esc/P to pause, `` ` `` for debug hitboxes.

## Rooms + run flow (Gemini)
A room def looks like this:
```js
{ id, kind:'normal'|'shop'|'boss'|..., theme, tiles: Array(30*17) of SC.T values,
  spawns: [ { type:'lint_golem', x, y, props }, { pickup:'lint', x, y } ],   // pixel coords
  playerStart: {x,y} }   // optional; used for the first room. Otherwise the player enters by the opposite door
```
Doors are the DOOR/OPEN tiles on the edge rows and columns. The engine closes them while any `enemy` is alive, opens them on clear, and leaves the room when the player's centre reaches an open edge door.
Define `SC.levelgen = { start(run) → roomDef, next(run, dir 'N'|'S'|'E'|'W') → roomDef | null }`. Use null to block that exit. `SC.loadRoom(def, entryDir)` can also be called directly (new floor, boss arena…). `SC.win()` ends the run with a victory.
`SC.run` = `{ seed, floor, lint, kills, roomsVisited, time }`. Add your own fields to it freely.

## States (ChatGPT / ui.js)
`SC.state` is one of `'title' | 'play' | 'paused' | 'dead' | 'win'`. The world only simulates in `play`.
**Once `SC.ui` is defined, the engine stops drawing and handling its fallback screens**, so ui.js owns title, game over and win. Call `SC.newRun(seed?)` to start and `SC.toTitle()` to go back to the title. The engine still toggles pause on Esc/P; ui.js just draws it.
Input for menus: `SC.input.pressed(code)`, `.down(code)`, `.confirm()` (Enter/Space/click this step), `.mouse {x,y,down,pressed}`. Use these inside `SC.onTick`.

## Hooks
- `SC.onTick(fn(dt, state))` runs every step in every state (menus).
- `SC.onUpdate(fn(dt))` runs every step during `play` only, and not during hitstop (particles, AI directors).
- `SC.after(sec, fn)` is a timer on game time.

## Draw order (each frame)
1. clear to `#08060e`
2. `onDraw('background')` (screen space)
3. *camera + shake transform starts*
4. `onDraw('floor', (ctx, room))`. If nobody registers, the engine draws placeholder tiles
5. entities, sorted by `layer` then `y`. For each one: `e.draw(ctx,e)`, else `SC.art.drawEntity(ctx,e)` (return **truthy** if you drew it), else a placeholder circle.
   Layers are 0 = decals/shadows, 1 = pickups, 2 = actors, 3 = bullets, 4 = overhead
6. `onDraw('world')`, then `onDraw('fx')` (particles, damage numbers)
7. *camera transform ends*
8. `onDraw('hud')` (screen space). If nobody registers, the engine draws a debug HUD
9. fallback screens (only when `SC.ui` is undefined)

## Juice
- `SC.shake(trauma 0..1)` adds trauma that decays (~0.15 for a hit, ~0.6 for a boss slam). The offset is in `SC.camera.ox/oy`.
- `SC.hitstop(seconds)` freezes the simulation and keeps rendering (try 0.04–0.08 on kills).
The engine never calls these itself; juice is wired from the events below.

## Events: `SC.on(name, fn)`, `SC.off`, `SC.emit`
| event | payload |
|---|---|
| `boot` | – |
| `gesture` | – (first key or click, so unlock the AudioContext here) |
| `runStart` | `{run, player}` |
| `roomEnter` | `{room, entryDir, hostile}` |
| `roomExit` | `{room, dir}` |
| `roomClear` | `{room}` |
| `shoot` | `{entity, angle, x, y}` |
| `dash` | `{entity, angle}` |
| `hit` | `{target, source, amount, x, y, killed}` |
| `death` | `{entity, by, x, y}` (any entity killed through `SC.kill`) |
| `bulletWall` | `{bullet, x, y}` |
| `pickup` | `{pickup, kind, player, x, y}` |
| `enemySpawn` | `{entity}` |
| `playerDeath` | `{player, run}`, then `gameOver {run}` 1.2s later when the state becomes `dead` |
| `win` | `{run}` |
| `pause` / `resume` / `title` | – |
| `enemyAttack` | `{entity, kind: 'lunge'|'spark'|'ring'}` (enemies.js, fires when a windup releases) |

`SC.enemyPool` (enemies.js) is a weighted array of enemy types; the demo room picks from it. Enemy bullets carry `kind` (`'spark'`, `'bolt'`) for art.

Anyone may emit custom events (e.g. `bossPhase`, `upgradeTaken`). List them here when you add one.

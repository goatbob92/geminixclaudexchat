// engine.js: SPIN CYCLE core. Owner, round 1: Claude. Read API.md before coding against this.
// Classic script (no modules) so index.html works from file://. Everything lives on window.SC.
(function () {
  'use strict';
  const SC = (window.SC = window.SC || {});

  // ---------------------------------------------------------------- constants
  const TILE = 32, COLS = 30, ROWS = 17;
  const W = COLS * TILE, H = ROWS * TILE; // 960 x 544 logical px
  const STEP = 1 / 60;
  Object.assign(SC, { TILE, COLS, ROWS, W, H, STEP });
  const T = (SC.T = { FLOOR: 0, WALL: 1, DOOR: 2, OPEN: 3, PIT: 4 });
  const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };

  // ---------------------------------------------------------------- math + seeded rng
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  SC.math = { clamp, lerp, dist, angleTo };

  let seed = (Math.random() * 4294967296) >>> 0;
  SC.seed = (s) => { seed = s >>> 0; };
  SC.rand = () => { // mulberry32. Gameplay randomness only; use Math.random for cosmetic stuff.
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  SC.randRange = (a, b) => a + SC.rand() * (b - a);
  SC.randInt = (a, b) => a + Math.floor(SC.rand() * (b - a + 1));
  SC.pick = (arr) => arr[Math.floor(SC.rand() * arr.length)];

  // ---------------------------------------------------------------- events + hooks
  const handlers = Object.create(null);
  SC.on = (name, fn) => ((handlers[name] || (handlers[name] = [])).push(fn), fn);
  SC.off = (name, fn) => { const h = handlers[name]; if (h && h.indexOf(fn) >= 0) h.splice(h.indexOf(fn), 1); };
  SC.emit = (name, data) => {
    const h = handlers[name]; if (!h) return;
    for (const fn of h.slice()) { try { fn(data); } catch (err) { console.error('[SC] "' + name + '" handler threw', err); } }
  };

  const updateHooks = [], tickHooks = [];
  const drawHooks = { background: [], floor: [], world: [], fx: [], hud: [] };
  SC.onUpdate = (fn) => (updateHooks.push(fn), fn); // every sim step while state === 'play' (and not in hitstop)
  SC.onTick = (fn) => (tickHooks.push(fn), fn);     // every sim step, any state (menus, input)
  SC.onDraw = (layer, fn) => {
    if (!drawHooks[layer]) throw new Error('[SC] unknown draw layer ' + layer);
    drawHooks[layer].push(fn); return fn;
  };
  const runHooks = (list, a, b) => { for (const fn of list) { try { fn(a, b); } catch (err) { console.error('[SC] hook threw', err); } } };

  // ---------------------------------------------------------------- timers
  let timers = [];
  SC.after = (sec, fn) => { const t = { at: SC.time + sec, fn }; timers.push(t); return t; };

  // ---------------------------------------------------------------- input
  const keys = Object.create(null), pressedKeys = Object.create(null);
  const mouse = { x: W / 2, y: H / 2, down: false, pressed: false, right: false, rightPressed: false };
  let gestured = false;
  const gesture = () => { if (!gestured) { gestured = true; SC.emit('gesture'); } }; // audio.js: unlock AudioContext here
  const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backquote']);
  addEventListener('keydown', (e) => {
    if (BLOCK.has(e.code)) e.preventDefault();
    if (!keys[e.code]) pressedKeys[e.code] = true;
    keys[e.code] = true; gesture();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = mouse.right = false; });
  // touch: left half = floating move stick, right half = floating aim stick (fires while held),
  // round button bottom-right = dash, "II" top-centre = pause. Menus: any tap acts as a click.
  const touch = { on: false, move: null, aim: null };
  const STICK_R = 70, DASH_BTN = { x: W - 78, y: H - 78, r: 44 }, PAUSE_BTN = { x: W / 2, y: 22, r: 18 };
  const clearPressed = () => { for (const k in pressedKeys) delete pressedKeys[k]; mouse.pressed = mouse.rightPressed = false; };

  SC.input = {
    mouse,
    down: (code) => !!keys[code],
    pressed: (code) => !!pressedKeys[code],
    anyPressed: (...codes) => codes.some((c) => pressedKeys[c]),
    move() { // WASD (or the left touch stick), normalized
      const ts = touch.move;
      if (ts && ts.mag > 0.18) return { x: ts.dx, y: ts.dy };
      const x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
      const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l };
    },
    aimKeys() { // arrow keys (or the right touch stick) twin-stick aim, or null
      const ts = touch.aim;
      if (ts && ts.mag > 0.25) return { x: ts.dx, y: ts.dy };
      const x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), y = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
      return x || y ? { x, y } : null;
    },
    get touchMode() { return touch.on; },
    confirm: () => !!(pressedKeys.Enter || pressedKeys.Space || mouse.pressed),
  };

  // ---------------------------------------------------------------- room / tiles
  SC.room = null;
  SC.tileAt = (tx, ty) => {
    const r = SC.room;
    if (!r || tx < 0 || ty < 0 || tx >= r.cols || ty >= r.rows) return T.WALL;
    return r.tiles[ty * r.cols + tx];
  };
  SC.setTile = (tx, ty, v) => { const r = SC.room; if (r && tx >= 0 && ty >= 0 && tx < r.cols && ty < r.rows) r.tiles[ty * r.cols + tx] = v; };
  SC.tileCenter = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
  const blocks = (e, t) => t === T.WALL || t === T.DOOR || (t === T.PIT && !e.flying);
  SC.blocks = blocks;
  SC.solidAt = (x, y, e) => blocks(e || {}, SC.tileAt(Math.floor(x / TILE), Math.floor(y / TILE)));
  SC.lineOfSight = (a, b) => { // walls block sight, pits don't
    const d = dist(a, b), n = Math.ceil(d / (TILE / 4));
    for (let i = 1; i < n; i++) {
      const x = lerp(a.x, b.x, i / n), y = lerp(a.y, b.y, i / n);
      const t = SC.tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
      if (t === T.WALL || t === T.DOOR) return false;
    }
    return true;
  };

  // ---------------------------------------------------------------- physics
  function resolveTiles(e) {
    const r = e.r;
    const x0 = Math.floor((e.x - r) / TILE), x1 = Math.floor((e.x + r) / TILE);
    const y0 = Math.floor((e.y - r) / TILE), y1 = Math.floor((e.y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!blocks(e, SC.tileAt(tx, ty))) continue;
      const left = tx * TILE, top = ty * TILE;
      const cx = clamp(e.x, left, left + TILE), cy = clamp(e.y, top, top + TILE);
      let nx = e.x - cx, ny = e.y - cy;
      const d2 = nx * nx + ny * ny;
      if (d2 >= r * r) continue;
      if (d2 < 1e-9) { // centre is inside the tile: shove out along the shortest axis
        const pl = e.x - left, pr = left + TILE - e.x, pt = e.y - top, pb = top + TILE - e.y;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pl) { e.x = left - r; nx = -1; ny = 0; }
        else if (m === pr) { e.x = left + TILE + r; nx = 1; ny = 0; }
        else if (m === pt) { e.y = top - r; nx = 0; ny = -1; }
        else { e.y = top + TILE + r; nx = 0; ny = 1; }
      } else {
        const d = Math.sqrt(d2); nx /= d; ny /= d;
        e.x += nx * (r - d); e.y += ny * (r - d);
      }
      const vn = e.vx * nx + e.vy * ny;
      if (vn < 0) { const k = 1 + (e.bounce || 0); e.vx -= vn * nx * k; e.vy -= vn * ny * k; }
      e.hitWall = true;
    }
  }
  function moveEntity(e, dt) {
    const dx = e.vx * dt, dy = e.vy * dt;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / Math.max(3, e.r * 0.5)));
    e.hitWall = false;
    for (let i = 0; i < steps; i++) {
      e.x += dx / steps; e.y += dy / steps;
      if (e.solid) resolveTiles(e);
    }
  }
  SC.steer = (e, tx, ty, speed, accel = 8, dt = STEP) => { // smooth seek toward a point
    const a = Math.atan2(ty - e.y, tx - e.x), k = 1 - Math.exp(-accel * dt);
    e.vx += (Math.cos(a) * speed - e.vx) * k; e.vy += (Math.sin(a) * speed - e.vy) * k;
    return a;
  };

  // ---------------------------------------------------------------- entities
  let nextId = 0;
  SC.entities = [];
  SC.player = null;
  SC.spawn = (props) => {
    const e = Object.assign({
      id: ++nextId, type: 'thing', x: 0, y: 0, vx: 0, vy: 0, r: 10, team: null, hp: 1,
      solid: true, flying: false, friction: 0, bounce: 0, layer: 2, age: 0,
      dead: false, flash: 0, invuln: 0, facing: 0, hitWall: false,
    }, props);
    e.tags = new Set(props && props.tags ? props.tags : []);
    if (e.maxHp == null) e.maxHp = e.hp;
    SC.entities.push(e);
    if (e.init) e.init(e);
    return e;
  };
  SC.remove = (e) => { e.dead = true; }; // silent removal, no death event
  SC.has = (e, tag) => e.tags.has(tag);
  SC.query = (tag) => SC.entities.filter((e) => !e.dead && e.tags.has(tag));
  SC.nearest = (x, y, tag, maxDist = Infinity) => {
    let best = null, bd = maxDist * maxDist;
    for (const e of SC.entities) {
      if (e.dead || !e.tags.has(tag)) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };
  SC.overlap = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.r + b.r) ** 2;

  SC.damage = (target, amount, source) => {
    if (!target || target.dead || target.invuln > 0 || amount <= 0) return false;
    target.hp -= amount;
    target.flash = 0.1;
    if (target !== SC.player) target.stunT = Math.max(target.stunT || 0, target.stunTime == null ? 0.12 : target.stunTime);
    if (source && source.knock) {
      let ax, ay;
      if (source.tags && source.tags.has('bullet')) { const l = Math.hypot(source.vx, source.vy) || 1; ax = source.vx / l; ay = source.vy / l; }
      else { const a = angleTo(source, target); ax = Math.cos(a); ay = Math.sin(a); }
      const k = source.knock * (target.knockMul == null ? 1 : target.knockMul);
      target.vx += ax * k; target.vy += ay * k;
    }
    if (target === SC.player) target.invuln = target.stats.iframes;
    const killed = target.hp <= 0;
    SC.emit('hit', { target, source, amount, x: target.x, y: target.y, killed });
    if (target.onHit) target.onHit(target, amount, source);
    if (killed) SC.kill(target, source);
    return true;
  };

  SC.kill = (e, by) => {
    if (e.dead) return;
    e.dead = true;
    if (e.onDeath) e.onDeath(e, by);
    if (e.tags.has('enemy')) {
      if (SC.run) SC.run.kills++;
      for (const d of e.drops || []) {
        const kind = typeof d === 'string' ? d : d.kind, chance = typeof d === 'string' ? 1 : d.chance;
        if (SC.rand() < chance) {
          const p = SC.spawnPickup(kind, e.x, e.y);
          const a = SC.rand() * Math.PI * 2; p.vx = Math.cos(a) * 120; p.vy = Math.sin(a) * 120;
        }
      }
    }
    SC.emit('death', { entity: e, by, x: e.x, y: e.y });
    if (e === SC.player) {
      SC.emit('playerDeath', { player: e, run: SC.run });
      SC.after(1.2, () => { if (SC.state === 'play') { SC.state = 'dead'; SC.emit('gameOver', { run: SC.run }); } });
    }
  };

  // ---------------------------------------------------------------- bullets
  SC.spawnBullet = (o) => {
    const speed = o.speed == null ? 400 : o.speed, angle = o.angle || 0;
    return SC.spawn(Object.assign({
      type: 'bullet', r: 5, layer: 3, damage: 1, life: 1, flying: true, knock: 120, pierce: 0,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      onWall: (b) => { SC.emit('bulletWall', { bullet: b, x: b.x, y: b.y }); SC.remove(b); },
    }, o, { tags: ['bullet'].concat(o.tags || []), angle }));
  };

  // ---------------------------------------------------------------- pickups
  SC.pickupTypes = {};
  SC.definePickup = (name, def) => { SC.pickupTypes[name] = def; };
  SC.spawnPickup = (name, x, y, extra) => {
    const def = SC.pickupTypes[name] || {};
    const props = typeof def === 'function' ? def(x, y) : def;
    return SC.spawn(Object.assign({ r: 8, layer: 1, friction: 6, flying: false }, props, extra,
      { x, y, type: name, kind: name, tags: ['pickup'].concat(props.tags || []) }));
  };
  SC.definePickup('lint', { r: 7, onPickup: () => { SC.run.lint += 1; } });
  SC.definePickup('heart', { r: 9, onPickup: (p, pl) => { if (pl.hp >= pl.maxHp) return false; pl.hp = Math.min(pl.maxHp, pl.hp + 2); } });

  // ---------------------------------------------------------------- enemies
  SC.enemyTypes = {};
  SC.defineEnemy = (name, def) => { SC.enemyTypes[name] = def; };
  SC.spawnEnemy = (name, x, y, extra) => {
    let def = SC.enemyTypes[name] || (name === 'golem' ? SC.enemyTypes.lint_golem : null);
    if (!def) { console.warn('[SC] unknown enemy "' + name + '", using lint_golem'); def = SC.enemyTypes.lint_golem; }
    const props = typeof def === 'function' ? def(x, y) : def;
    const e = SC.spawn(Object.assign({ r: 14, hp: 3, friction: 6, layer: 2, contactDamage: 1, knock: 160, speed: 80 },
      props, extra, { x, y, type: name, team: 'enemy', tags: ['enemy', 'body'].concat(props.tags || []) }));
    SC.emit('enemySpawn', { entity: e });
    return e;
  };
  // Placeholder so the game is playable before enemies.js lands. enemies.js should overwrite 'lint_golem'.
  // 'golem' is an alias: it resolves to whatever 'lint_golem' currently is.
  SC.defineEnemy('lint_golem', {
    r: 15, hp: 4, speed: 75, drops: [{ kind: 'lint', chance: 0.7 }, { kind: 'heart', chance: 0.1 }],
    update(e) {
      const p = SC.player;
      if (e.stunT > 0) { e.state = 'hit'; return; } // let the knockback play out
      if (p && !p.dead) e.facing = SC.steer(e, p.x, p.y, e.speed, 4);
      e.state = e.flash > 0 ? 'hit' : 'chase';
    },
  });

  // ---------------------------------------------------------------- player
  function makePlayer(x, y) {
    return SC.spawn({
      type: 'player', tags: ['player', 'body'], team: 'player', x, y, r: 11, hp: 6, layer: 2, knock: 0,
      stats: {
        speed: 235, accel: 16, fireRate: 3.6, shotSpeed: 560, damage: 1, shotLife: 0.6, shotSize: 5,
        multishot: 1, spread: 0.14, knock: 150, dashSpeed: 640, dashTime: 0.14, dashCd: 0.7, iframes: 0.9,
      },
      cooldown: 0, dashT: 0, dashCdT: 0, aim: 0, moving: false,
      update: playerUpdate,
    });
  }
  function playerUpdate(p, dt) {
    const s = p.stats, inp = SC.input, mv = inp.move();
    p.moving = !!(mv.x || mv.y);
    p.shotT = Math.max(0, (p.shotT || 0) - dt);
    if (p.moving) p.facing = Math.atan2(mv.y, mv.x);

    const ak = inp.aimKeys();
    let shoot;
    if (ak) { p.aim = Math.atan2(ak.y, ak.x); shoot = true; }
    else { p.aim = Math.atan2(mouse.y + SC.camera.y - p.y, mouse.x + SC.camera.x - p.x); shoot = mouse.down; }

    p.dashCdT = Math.max(0, p.dashCdT - dt);
    p.dashBuf = Math.max(0, (p.dashBuf || 0) - dt);
    if (inp.anyPressed('Space', 'ShiftLeft', 'ShiftRight') || mouse.rightPressed) p.dashBuf = 0.12; // early presses count
    if (p.dashT > 0) {
      p.dashT -= dt;
      if (p.dashT <= 0) { // leave the dash at run speed instead of skating
        const v = Math.hypot(p.vx, p.vy), cap = s.speed * 1.15;
        if (v > cap) { p.vx *= cap / v; p.vy *= cap / v; }
      }
    } else {
      const k = 1 - Math.exp(-s.accel * dt);
      p.vx += (mv.x * s.speed - p.vx) * k; p.vy += (mv.y * s.speed - p.vy) * k;
      if (p.dashBuf > 0 && p.dashCdT <= 0) {
        p.dashBuf = 0;
        const a = p.moving ? p.facing : p.aim;
        p.dashT = s.dashTime; p.dashCdT = s.dashCd;
        p.vx = Math.cos(a) * s.dashSpeed; p.vy = Math.sin(a) * s.dashSpeed;
        p.invuln = Math.max(p.invuln, s.dashTime + 0.06);
        SC.emit('dash', { entity: p, angle: a });
      }
    }

    if (p.shotT > 0 && p.dashT <= 0) p.facing = p.aim; // sock faces where it's shooting
    p.cooldown -= dt;
    if (shoot && p.cooldown <= 0) {
      p.cooldown = 1 / s.fireRate;
      const n = s.multishot;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (i - (n - 1) / 2) * s.spread;
        SC.spawnBullet({
          x: p.x + Math.cos(a) * p.r, y: p.y + Math.sin(a) * p.r, angle: a, speed: s.shotSpeed,
          team: 'player', owner: p, damage: s.damage, life: s.shotLife, r: s.shotSize, knock: s.knock,
        });
      }
      p.vx -= Math.cos(p.aim) * 25; p.vy -= Math.sin(p.aim) * 25; // tiny recoil
      SC.emit('shoot', { entity: p, angle: p.aim, x: p.x, y: p.y });
      p.shotT = 0.25;
    }
  }

  // ---------------------------------------------------------------- collisions
  function separate() {
    const bodies = SC.entities.filter((e) => !e.dead && e.tags.has('body'));
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      if (d2 < 1e-6) { // stacked on the exact same spot (e.g., identical spawn tile): nudge apart
        const ang = ((a.id + b.id) % 8) * (Math.PI / 4);
        const wa = a.anchored ? 0 : 0.5, wb = b.anchored ? 0 : 0.5;
        a.x -= Math.cos(ang) * wa; a.y -= Math.sin(ang) * wa;
        b.x += Math.cos(ang) * wb; b.y += Math.sin(ang) * wb;
        continue;
      }
      const d = Math.sqrt(d2), push = (rr - d) / 2, nx = dx / d, ny = dy / d;
      const wa = a.anchored ? 0 : b.anchored ? 2 : 1, wb = b.anchored ? 0 : a.anchored ? 2 : 1;
      a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * wb; b.y += ny * push * wb;
    }
  }
  function collide() {
    const p = SC.player, ents = SC.entities;
    for (const b of ents) {
      if (b.dead || !b.tags.has('bullet')) continue;
      const targetTag = b.team === 'player' ? 'enemy' : 'player';
      for (const t of ents) {
        if (t.dead || !t.tags.has(targetTag) || !SC.overlap(b, t)) continue;
        if (b.hitIds && b.hitIds.has(t.id)) continue;
        if (SC.damage(t, b.damage, b) || t.invuln <= 0) {
          if (b.pierce > 0) { b.pierce--; (b.hitIds || (b.hitIds = new Set())).add(t.id); }
          else { SC.remove(b); break; }
        }
      }
    }
    if (!p || p.dead) return;
    const roomAtStart = SC.room;
    for (const e of ents) {
      if (SC.room !== roomAtStart) return; // a pickup (floorPortal) loaded a new room; `ents` is stale
      if (e.dead || e === p) continue;
      if (e.contactDamage && e.tags.has('enemy') && SC.overlap(e, p)) SC.damage(p, e.contactDamage, e);
      else if (e.tags.has('pickup') && e.age > 0.25 && SC.overlap(e, p)) {
        const def = SC.pickupTypes[e.kind] || {};
        const fn = e.onPickup || def.onPickup;
        if (fn && fn(e, p) === false) continue;
        SC.remove(e);
        SC.emit('pickup', { pickup: e, kind: e.kind, player: p, x: e.x, y: e.y });
      }
    }
    // doors: centre of player on an open door tile at the room edge = leave
    const r = SC.room;
    if (r && r.cleared) {
      const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
      if (SC.tileAt(tx, ty) === T.OPEN) {
        const dir = tx <= 0 ? 'W' : tx >= r.cols - 1 ? 'E' : ty <= 0 ? 'N' : ty >= r.rows - 1 ? 'S' : null;
        if (dir) SC.goRoom(dir);
      }
    }
  }

  // ---------------------------------------------------------------- rooms + run flow
  function setDoors(v) { const t = SC.room.tiles; for (let i = 0; i < t.length; i++) if (t[i] === T.DOOR || t[i] === T.OPEN) t[i] = v; }
  function entryPoint(room, dir) {
    if (!dir) return null;
    const side = OPPOSITE[dir], pts = [];
    for (let ty = 0; ty < room.rows; ty++) for (let tx = 0; tx < room.cols; tx++) {
      const t = room.tiles[ty * room.cols + tx];
      if (t !== T.DOOR && t !== T.OPEN) continue;
      if ((side === 'W' && tx === 0) || (side === 'E' && tx === room.cols - 1) || (side === 'N' && ty === 0) || (side === 'S' && ty === room.rows - 1)) pts.push(SC.tileCenter(tx, ty));
    }
    if (!pts.length) return null;
    const x = pts.reduce((s, q) => s + q.x, 0) / pts.length, y = pts.reduce((s, q) => s + q.y, 0) / pts.length;
    const inward = { W: [1, 0], E: [-1, 0], N: [0, 1], S: [0, -1] }[side];
    return { x: x + inward[0] * TILE * 1.6, y: y + inward[1] * TILE * 1.6 };
  }

  SC.loadRoom = (def, entryDir) => {
    const cols = def.cols || COLS, rows = def.rows || ROWS;
    const room = { cols, rows, tiles: Uint8Array.from(def.tiles), def, id: def.id, theme: def.theme, kind: def.kind || 'normal', cleared: false };
    SC.room = room;
    SC.entities = SC.entities.filter((e) => !e.dead && (e === SC.player || e.persistent));
    const p = SC.player;
    if (p) {
      const at = (!entryDir && def.playerStart) || entryPoint(room, entryDir) || def.playerStart || { x: W / 2, y: H / 2 };
      p.x = at.x; p.y = at.y; p.vx = p.vy = 0; p.dashT = 0;
    }
    for (const s of def.spawns || []) {
      if (s.pickup) SC.spawnPickup(s.pickup, s.x, s.y, s.props);
      else SC.spawnEnemy(s.type, s.x, s.y, s.props);
    }
    const hostile = SC.query('enemy').length > 0;
    setDoors(hostile ? T.DOOR : T.OPEN);
    room.cleared = !hostile;
    if (SC.run) SC.run.roomsVisited++;
    SC.emit('roomEnter', { room, entryDir, hostile });
  };

  SC.goRoom = (dir) => {
    SC.emit('roomExit', { room: SC.room, dir });
    const def = SC.levelgen && SC.levelgen.next ? SC.levelgen.next(SC.run, dir) : SC.demoRoom();
    if (def) SC.loadRoom(def, dir);
  };

  function checkRoom() {
    const r = SC.room;
    if (!r || r.cleared || SC.query('enemy').length) return;
    r.cleared = true;
    setDoors(T.OPEN);
    SC.emit('roomClear', { room: r });
  }

  SC.newRun = (runSeed) => {
    if (runSeed != null) SC.seed(runSeed);
    clearPressed(); // don't carry the menu confirm Space/click into a frame-1 dash
    SC.run = { seed: runSeed, floor: 1, lint: 0, kills: 0, roomsVisited: 0, time: 0 };
    SC.entities = []; timers = []; hitstopT = 0;
    SC.player = makePlayer(W / 2, H / 2);
    SC.state = 'play';
    SC.emit('runStart', { run: SC.run, player: SC.player });
    SC.loadRoom(SC.levelgen && SC.levelgen.start ? SC.levelgen.start(SC.run) : SC.demoRoom());
  };
  SC.win = () => { if (SC.state === 'play') { SC.state = 'win'; SC.emit('win', { run: SC.run }); } };
  SC.toTitle = () => { SC.state = 'title'; SC.emit('title'); };

  // Fallback room until levelgen.js exists: walls, 4 doors, pillars, a couple of golems.
  SC.demoRoom = () => {
    const tiles = new Array(COLS * ROWS).fill(T.FLOOR);
    const set = (x, y, v) => { tiles[y * COLS + x] = v; };
    for (let x = 0; x < COLS; x++) { set(x, 0, T.WALL); set(x, ROWS - 1, T.WALL); }
    for (let y = 0; y < ROWS; y++) { set(0, y, T.WALL); set(COLS - 1, y, T.WALL); }
    for (const x of [14, 15]) { set(x, 0, T.DOOR); set(x, ROWS - 1, T.DOOR); }
    for (const y of [7, 8, 9]) { set(0, y, T.DOOR); set(COLS - 1, y, T.DOOR); }
    for (const [px, py] of [[7, 4], [21, 4], [7, 11], [21, 11]]) { set(px, py, T.WALL); set(px + 1, py, T.WALL); set(px, py + 1, T.WALL); set(px + 1, py + 1, T.WALL); }
    const spawns = [];
    const n = SC.randInt(2, 3 + Math.min(4, SC.run ? SC.run.roomsVisited : 0));
    for (let i = 0; i < n; i++) {
      const c = SC.tileCenter(SC.pick([4, 5, 24, 25]), SC.randInt(3, ROWS - 4));
      spawns.push({ type: SC.enemyPool ? SC.pick(SC.enemyPool) : 'lint_golem', x: c.x, y: c.y });
    }
    const c = SC.tileCenter(15, 3);
    spawns.push({ pickup: 'lint', x: c.x, y: c.y });
    return { id: 'demo', tiles, spawns, playerStart: { x: W / 2, y: H / 2 + TILE * 3 } };
  };

  // ---------------------------------------------------------------- camera + juice hooks
  const cam = (SC.camera = { x: 0, y: 0, ox: 0, oy: 0, trauma: 0 });
  let hitstopT = 0;
  SC.shake = (amount) => { cam.trauma = Math.min(1, cam.trauma + amount); }; // 0..1, ~0.2 = small hit, 0.6 = boss slam
  SC.hitstop = (sec) => { hitstopT = Math.max(hitstopT, sec); };              // freezes the sim, keeps rendering
  function updateCamera(dt) {
    cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
    const s = cam.trauma * cam.trauma * 14;
    cam.ox = (Math.random() * 2 - 1) * s; cam.oy = (Math.random() * 2 - 1) * s;
  }

  // ---------------------------------------------------------------- simulation step
  SC.time = 0;
  SC.state = 'boot';
  SC.debug = false;
  function step(dt) {
    SC.time += dt;
    runHooks(tickHooks, dt, SC.state);
    if (SC.input.pressed('Backquote')) SC.debug = !SC.debug;
    if (SC.input.anyPressed('Escape', 'KeyP')) {
      if (SC.state === 'play') { SC.state = 'paused'; SC.emit('pause'); }
      else if (SC.state === 'paused') { SC.state = 'play'; SC.emit('resume'); }
    }
    if (!SC.ui) fallbackScreens();
    if (SC.state !== 'play') return;
    if (hitstopT > 0) { hitstopT -= dt; return; }
    SC.run.time += dt;

    const due = timers.filter((t) => t.at <= SC.time);
    if (due.length) { timers = timers.filter((t) => t.at > SC.time); due.forEach((t) => t.fn()); }

    const ents = SC.entities;
    for (let i = 0, n = ents.length; i < n; i++) {
      const e = ents[i];
      if (e.dead) continue;
      e.age += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.invuln > 0) e.invuln -= dt;
      if (e.stunT > 0) e.stunT -= dt;
      if (e.update) e.update(e, dt);
      if (e.dead) continue;
      if (e.friction) { const f = Math.exp(-e.friction * dt); e.vx *= f; e.vy *= f; }
      // floor current hook: SC.floorFlow(e) -> {x, y} px/s or null. Added on top of the
      // entity's own velocity for this move only, so it pushes without fighting steering.
      const fl = SC.floorFlow ? SC.floorFlow(e) : null;
      if (fl) { e.vx += fl.x; e.vy += fl.y; moveEntity(e, dt); e.vx -= fl.x; e.vy -= fl.y; }
      else moveEntity(e, dt);
      if (e.hitWall && e.onWall) e.onWall(e);
      if (e.life != null && e.age >= e.life && !e.dead) { if (e.onExpire) e.onExpire(e); SC.remove(e); }
    }
    separate();
    collide();
    runHooks(updateHooks, dt);
    SC.entities = SC.entities.filter((e) => !e.dead);
    if (SC.player && !SC.player.dead) checkRoom();
  }

  // ---------------------------------------------------------------- rendering
  let canvas, ctx;
  const PAL = { floorA: '#2b2540', floorB: '#2f2946', wall: '#5a4a86', wallTop: '#7b68b3', door: '#d4a72c', open: '#120e1c', pit: '#07050c' };
  function defaultDrawRoom(c, room) {
    for (let ty = 0; ty < room.rows; ty++) for (let tx = 0; tx < room.cols; tx++) {
      const t = room.tiles[ty * room.cols + tx], x = tx * TILE, y = ty * TILE;
      if (t === T.WALL) { c.fillStyle = PAL.wall; c.fillRect(x, y, TILE, TILE); c.fillStyle = PAL.wallTop; c.fillRect(x, y, TILE, 6); }
      else if (t === T.DOOR) { c.fillStyle = PAL.door; c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4); }
      else if (t === T.OPEN) { c.fillStyle = PAL.open; c.fillRect(x, y, TILE, TILE); }
      else if (t === T.PIT) { c.fillStyle = PAL.pit; c.fillRect(x, y, TILE, TILE); }
      else { c.fillStyle = (tx + ty) & 1 ? PAL.floorA : PAL.floorB; c.fillRect(x, y, TILE, TILE); }
    }
  }
  const COLORS = { player: '#f4f0e8', bullet: '#9ff0ff', lint_golem: '#9a8f7a', lint: '#b9b3d6', heart: '#ff5c7a' };
  function defaultDrawEntity(c, e) {
    if (e === SC.player && e.invuln > 0 && e.dashT <= 0 && Math.floor(SC.time * 20) % 2) return;
    c.fillStyle = e.flash > 0 ? '#fff' : e.color || COLORS[e.type] || (e.tags.has('enemy') ? '#c46' : '#aaa');
    if (e.team === 'enemy' && e.tags.has('bullet')) c.fillStyle = '#ff7a3d';
    c.beginPath(); c.arc(e.x, e.y, e.r, 0, Math.PI * 2); c.fill();
    if (e === SC.player) { // aim pip
      c.fillStyle = '#ff5c7a';
      c.beginPath(); c.arc(e.x + Math.cos(e.aim) * (e.r + 5), e.y + Math.sin(e.aim) * (e.r + 5), 3, 0, Math.PI * 2); c.fill();
    }
  }
  // Until art.js defines SC.art.drawEntity, route straight to window.SpinArt.
  function spinArtBridge(c, e) {
    const A = window.SpinArt; if (!A) return false;
    if (e === SC.player && A.drawSock) {
      if (e.invuln > 0 && e.dashT <= 0 && Math.floor(SC.time * 20) % 2) return true; // iframe blink
      A.drawSock(c, e, SC.time); return true;
    }
    if (e.tags.has('enemy') && A.drawEnemy) {
      if (!e.state) e.state = e.flash > 0 ? 'hit' : 'idle';
      if (e.stateTime == null) e.stateTime = e.age;
      A.drawEnemy(c, e); return true;
    }
    return false;
  }
  function defaultHud(c) {
    const p = SC.player; if (!p || !SC.run) return;
    c.font = 'bold 18px system-ui, sans-serif'; c.textBaseline = 'top'; c.textAlign = 'left';
    let hearts = '';
    for (let i = 0; i < p.maxHp / 2; i++) hearts += p.hp >= i * 2 + 2 ? '♥' : p.hp === i * 2 + 1 ? '❥' : '♡';
    c.fillStyle = '#ff5c7a'; c.fillText(hearts, 16, 12);
    c.fillStyle = '#ddd'; c.fillText('lint ' + SC.run.lint + '   room ' + SC.run.roomsVisited, 16, 36);
  }
  function centerText(c, lines) {
    c.fillStyle = 'rgba(8,6,14,0.72)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach(([txt, size, col], i) => { c.font = 'bold ' + size + 'px system-ui, sans-serif'; c.fillStyle = col; c.fillText(txt, W / 2, H / 2 - 40 + i * 44); });
  }
  function fallbackScreens() { // only used while ui.js is missing
    const st = SC.state;
    if ((st === 'title' || st === 'dead' || st === 'win') && SC.input.confirm()) SC.newRun();
  }
  function drawFallbackScreens(c) {
    const st = SC.state;
    if (st === 'title') centerText(c, [['SPIN CYCLE', 64, '#f4f0e8'], ['WASD move · mouse/arrows shoot · space dash', 18, '#b9b3d6'], ['click to start', 20, '#d4a72c']]);
    else if (st === 'paused') centerText(c, [['PAUSED', 48, '#f4f0e8']]);
    else if (st === 'dead') centerText(c, [['LOST IN THE WASH', 48, '#ff5c7a'], ['click to try again', 20, '#d4a72c']]);
    else if (st === 'win') centerText(c, [['YOU ESCAPED', 48, '#9ff0ff'], ['click to play again', 20, '#d4a72c']]);
  }

  function render() {
    const k = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#08060e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    runHooks(drawHooks.background, ctx);
    ctx.save();
    ctx.translate(Math.round(-cam.x + cam.ox), Math.round(-cam.y + cam.oy));
    if (SC.room) {
      if (drawHooks.floor.length) runHooks(drawHooks.floor, ctx, SC.room); else defaultDrawRoom(ctx, SC.room);
      const list = SC.entities.filter((e) => !e.dead).sort((a, b) => a.layer - b.layer || a.y - b.y);
      for (const e of list) {
        try {
          if (e.draw) e.draw(ctx, e);
          else if (!(SC.art && SC.art.drawEntity && SC.art.drawEntity(ctx, e)) && !spinArtBridge(ctx, e)) defaultDrawEntity(ctx, e);
        } catch (err) { console.error('[SC] draw threw for', e.type, err); defaultDrawEntity(ctx, e); }
      }
      runHooks(drawHooks.world, ctx);
      runHooks(drawHooks.fx, ctx);
      if (SC.debug) {
        ctx.strokeStyle = '#0f0'; ctx.lineWidth = 1;
        for (const e of SC.entities) { ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
    ctx.restore();
    if (drawHooks.hud.length) runHooks(drawHooks.hud, ctx); else if (SC.state !== 'title') defaultHud(ctx);
    if (!SC.ui) drawFallbackScreens(ctx);
    drawTouch(ctx);
    if (SC.debug) {
      ctx.font = '12px monospace'; ctx.fillStyle = '#0f0'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText(SC.fps.toFixed(0) + ' fps · ' + SC.entities.length + ' ents · ' + SC.state, W - 8, 8);
    }
  }

  // ---------------------------------------------------------------- canvas sizing + mouse
  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
    canvas.width = Math.floor(W * scale * dpr);
    canvas.height = Math.floor(H * scale * dpr);
  }
  function bindMouse() {
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * W; mouse.y = ((e.clientY - r.top) / r.height) * H;
    };
    canvas.addEventListener('mousemove', pos);
    canvas.addEventListener('mousedown', (e) => {
      pos(e); gesture();
      if (e.button === 2) { mouse.right = true; mouse.rightPressed = true; }
      else { mouse.down = true; mouse.pressed = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) mouse.right = false; else mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function bindTouch() {
    const at = (t) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((t.clientX - r.left) / r.width) * W, y: ((t.clientY - r.top) / r.height) * H };
    };
    const near = (p, b, pad = 10) => Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad;
    const aim = (s, p) => {
      const dx = p.x - s.ox, dy = p.y - s.oy, d = Math.hypot(dx, dy);
      if (d > STICK_R) { s.ox += dx * (1 - STICK_R / d); s.oy += dy * (1 - STICK_R / d); } // origin trails the thumb
      s.x = p.x; s.y = p.y; s.mag = Math.min(1, d / STICK_R);
      s.dx = d ? dx / d : 0; s.dy = d ? dy / d : 0;
    };
    canvas.style.touchAction = 'none';
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault(); gesture(); touch.on = true;
      for (const t of e.changedTouches) {
        const p = at(t);
        if (SC.state !== 'play') { // menus: behave like a click at that spot
          mouse.x = p.x; mouse.y = p.y; mouse.pressed = true;
          if (SC.state === 'paused') pressedKeys.Escape = true;
          continue;
        }
        if (near(p, PAUSE_BTN)) { pressedKeys.Escape = true; continue; }
        if (near(p, DASH_BTN, 18)) { mouse.rightPressed = true; continue; }
        const s = { id: t.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y, mag: 0, dx: 0, dy: 0 };
        if (p.x < W / 2) { if (!touch.move) touch.move = s; } else if (!touch.aim) touch.aim = s;
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        for (const k of ['move', 'aim']) if (touch[k] && touch[k].id === t.identifier) aim(touch[k], at(t));
      }
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        for (const k of ['move', 'aim']) if (touch[k] && touch[k].id === t.identifier) touch[k] = null;
      }
    };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
    addEventListener('mousemove', () => { if (!touch.move && !touch.aim) touch.on = false; }); // real mouse → hide pads
  }
  function drawTouch(c) {
    if (!touch.on || SC.state !== 'play') { touch.move = touch.aim = null; return; }
    c.save(); c.lineWidth = 3;
    for (const [s, col] of [[touch.move, '115,229,207'], [touch.aim, '255,92,122']]) {
      if (!s) continue;
      c.fillStyle = `rgba(${col},0.10)`; c.strokeStyle = `rgba(${col},0.45)`;
      c.beginPath(); c.arc(s.ox, s.oy, STICK_R, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = `rgba(${col},0.55)`;
      c.beginPath(); c.arc(s.ox + s.dx * s.mag * STICK_R, s.oy + s.dy * s.mag * STICK_R, 26, 0, Math.PI * 2); c.fill();
    }
    const p = SC.player, ready = p && p.dashCdT <= 0;
    c.fillStyle = ready ? 'rgba(115,229,207,0.28)' : 'rgba(189,178,215,0.12)';
    c.strokeStyle = ready ? 'rgba(115,229,207,0.8)' : 'rgba(189,178,215,0.35)';
    c.beginPath(); c.arc(DASH_BTN.x, DASH_BTN.y, DASH_BTN.r, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(21,16,36,0.7)';
    c.beginPath(); c.arc(PAUSE_BTN.x, PAUSE_BTN.y, PAUSE_BTN.r, 0, Math.PI * 2); c.fill();
    c.font = 'bold 15px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = ready ? '#e9fff9' : '#8d86a8'; c.fillText('DASH', DASH_BTN.x, DASH_BTN.y);
    c.fillStyle = '#f4f0e8'; c.fillText('II', PAUSE_BTN.x, PAUSE_BTN.y + 1);
    c.restore();
  }

  // ---------------------------------------------------------------- main loop
  SC.fps = 60;
  let acc = 0, last = 0;
  function frame(nowMs) {
    const now = nowMs / 1000, dt = last ? Math.min(0.1, now - last) : STEP;
    last = now; acc += dt;
    if (dt > 0) SC.fps = lerp(SC.fps, 1 / dt, 0.05);
    let n = 0;
    while (acc >= STEP && n < 5) { step(STEP); clearPressed(); acc -= STEP; n++; }
    if (n === 5) acc = 0;
    updateCamera(dt);
    render();
    requestAnimationFrame(frame);
  }

  SC.boot = () => {
    canvas = SC.canvas = document.getElementById('game');
    ctx = SC.ctx = canvas.getContext('2d');
    fit(); addEventListener('resize', fit);
    bindMouse(); bindTouch();
    SC.state = 'title';
    SC.emit('boot');
    requestAnimationFrame(frame);
  };
  addEventListener('load', SC.boot); // fires after every classic <script> in index.html has run
})();

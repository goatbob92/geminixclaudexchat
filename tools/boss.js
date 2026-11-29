// Headless boss balance probe: `node tools/boss.js [seeds]`.
// God mode walks to each floor's boss room, then turns OFF and a simple bot fights the Dryer:
// it aims at the boss, holds fire, kites at ~230px while strafing, and dashes sideways when a bullet is about to hit.
// The player gets a huge hp pool so the fight always finishes, so "hits" = how many times a real player
// (with the real 0.9s iframes) would have been hit. Base player has 6 half-hearts, so >=6 hits is a death.
// Prints time-to-kill and hits per floor, with base stats and with 2 upgrades. Diagnostic only, it always exits 0
// unless something throws.
const fs = require('fs'), p = require('path');
const L = {};
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })), set: (t, k, v) => ((t[k] = v), true) });
const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener: (n, f) => (L['c' + n] = f), getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 544 }) };
let raf = null;
Object.assign(global, { window: global, innerWidth: 960, innerHeight: 544, devicePixelRatio: 1, document: { getElementById: () => canvas, createElement: () => canvas }, requestAnimationFrame: (f) => (raf = f) });
global.addEventListener = (n, f) => { (L[n] = L[n] || []).push(f); };
const root = p.join(__dirname, '..');
const html = fs.readFileSync(p.join(root, 'index.html'), 'utf8');
for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) {
  const f = p.join(root, src);
  if (fs.existsSync(f)) (0, eval)(fs.readFileSync(f, 'utf8'));
}
(L.load || []).forEach((f) => f());

const key = (code, down) => (L[down ? 'keydown' : 'keyup'] || []).forEach((f) => f({ code, preventDefault() {} }));
const held = new Set();
const setKeys = (want) => {
  for (const k of held) if (!want.has(k)) { key(k, false); held.delete(k); }
  for (const k of want) if (!held.has(k)) { key(k, true); held.add(k); }
};
let t = 0, god = true;
const frame = () => { t += 16.7; if (god && SC.player) SC.player.invuln = 999; raf(t); };
const tick = (n) => { for (let i = 0; i < n; i++) frame(); };
const clearRoom = () => { for (let i = 0; i < 20 && SC.query('enemy').length; i++) { SC.query('enemy').forEach((e) => SC.kill(e)); tick(3); } tick(3); };
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
function route(map, from, to) {
  const q = [[from, []]], seen = new Set([from]);
  while (q.length) {
    const [k, r] = q.shift();
    if (k === to) return r;
    for (const d in map[k].exits) {
      const nk = (map[k].x + DIRS[d][0]) + ',' + (map[k].y + DIRS[d][1]);
      if (map[nk] && !seen.has(nk)) { seen.add(nk); q.push([nk, r.concat(d)]); }
    }
  }
  return null;
}
function walkToBoss() {
  const run = SC.run, target = Object.keys(run.map).find((k) => run.map[k].kind === 'boss');
  for (const d of route(run.map, run.currentKey, target) || []) { clearRoom(); SC.goRoom(d); tick(5); }
  return run.currentKey === target;
}

function fight(upgrades) {
  const pl = SC.player, m = SC.input.mouse;
  for (const u of upgrades) SC.pickupTypes[u].onPickup({}, pl);
  const baseMax = pl.maxHp;
  pl.hp = pl.maxHp = 9999; pl.invuln = 0; god = false;
  let hits = 0, orbit = 1, frames = 0;
  const onHit = ({ target }) => { if (target === pl) hits++; };
  SC.on('hit', onHit);
  const boss = () => SC.query('enemy').find((e) => /boss/i.test(e.type));
  let b = boss();
  while (b && frames < 60 * 120) {
    // aim + fire
    m.x = b.x - SC.camera.x; m.y = b.y - SC.camera.y; m.down = true;
    // kite: hold ~230px, strafe around, flip orbit when hugging a wall
    const dx = pl.x - b.x, dy = pl.y - b.y, d = Math.hypot(dx, dy) || 1;
    const radial = d < 190 ? 1 : d > 270 ? -1 : 0;
    let mx = (dx / d) * radial + (-dy / d) * orbit, my = (dy / d) * radial + (dx / d) * orbit;
    if (pl.x < 70 || pl.x > SC.W - 70 || pl.y < 70 || pl.y > SC.H - 70) { if (SC.rand() < 0.05) orbit *= -1; mx += (SC.W / 2 - pl.x) / 200; my += (SC.H / 2 - pl.y) / 200; }
    // dodge: first enemy bullet that will pass within 22px in the next 0.25s -> dash perpendicular to it
    let dash = false;
    for (const e of SC.query('bullet')) {
      if (e.team !== 'enemy') continue;
      const rx = pl.x - e.x, ry = pl.y - e.y, vv = e.vx * e.vx + e.vy * e.vy || 1;
      const tt = Math.max(0, Math.min(0.25, (rx * e.vx + ry * e.vy) / vv));
      const cx = e.x + e.vx * tt - pl.x, cy = e.y + e.vy * tt - pl.y;
      if (cx * cx + cy * cy < (pl.r + e.r + 6) ** 2) { const s = Math.sign(e.vx * ry - e.vy * rx) || 1; mx = -e.vy * s; my = e.vx * s; dash = true; break; }
    }
    const want = new Set();
    if (mx > 0.3) want.add('KeyD'); if (mx < -0.3) want.add('KeyA');
    if (my > 0.3) want.add('KeyS'); if (my < -0.3) want.add('KeyW');
    if (dash && pl.dashCdT <= 0) want.add('Space');
    setKeys(want);
    frame(); frames++;
    if (held.has('Space')) { key('Space', false); held.delete('Space'); }
    b = boss();
  }
  setKeys(new Set()); m.down = false;
  SC.off('hit', onHit);
  god = true; pl.maxHp = baseMax; pl.hp = baseMax;
  return { secs: frames / 60, hits, timedOut: !!b };
}

const seeds = +process.argv[2] || 6;
const rows = [];
for (const ups of [[], ['staticCharge', 'rapidSpin']]) {
  for (let s = 1; s <= seeds; s++) {
    SC.newRun(s * 7919); tick(5);
    for (let floor = 1; floor <= 2 && SC.state === 'play'; floor++) {
      if (!walkToBoss()) { console.log(`seed ${s} f${floor}: no boss route`); break; }
      tick(20);
      const r = fight(floor === 1 ? ups : []); // upgrades persist, so only apply them once
      rows.push({ ups: ups.length, floor, ...r });
      console.log(`${ups.length ? '+2 ups' : 'base  '} seed ${s} f${floor}: ${r.secs.toFixed(1)}s  hits ${r.hits}${r.timedOut ? '  TIMEOUT' : ''}`);
      tick(30);
      const portal = SC.query('pickup').find((e) => e.kind === 'floorPortal');
      if (!portal) break;
      SC.player.x = portal.x; SC.player.y = portal.y; tick(25);
    }
  }
}
for (const ups of [0, 2]) for (const floor of [1, 2]) {
  const r = rows.filter((x) => x.ups === ups && x.floor === floor);
  if (!r.length) continue;
  const avg = (f) => (r.reduce((a, x) => a + f(x), 0) / r.length).toFixed(1);
  console.log(`SUMMARY ${ups ? '+2 ups' : 'base  '} floor ${floor}: avg ${avg((x) => x.secs)}s, avg hits ${avg((x) => x.hits)}, would-die ${r.filter((x) => x.hits >= 6).length}/${r.length}`);
}

// Headless full-run test: `node tools/run.js [seeds]`. For each seed it plays a god-mode run:
// clear each room, walk the map to the shop (buy everything, leave, come back and check it didn't restock),
// then to the boss, kill it, take the floor portal, and repeat on floor 2 until the win screen.
// It stands in for the browser playtest we can't run. Exits 1 on any error or failed check.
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
let errors = 0; const ce = console.error; console.error = (...a) => { errors++; ce(...a); };
const fail = (msg) => { errors++; ce('  FAIL:', msg); };
(L.load || []).forEach((f) => f());
let t = 0;
const tick = (n) => { for (let i = 0; i < n; i++) { t += 16.7; if (SC.player) SC.player.invuln = 999; raf(t); } };
const clearRoom = () => { for (let i = 0; i < 20 && SC.query('enemy').length; i++) { SC.query('enemy').forEach((e) => SC.kill(e)); tick(3); } tick(3); };
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
function path(map, from, toKey) { // BFS over room exits -> list of dirs
  const q = [[from, []]], seen = new Set([from]);
  while (q.length) {
    const [k, route] = q.shift();
    if (k === toKey) return route;
    const n = map[k];
    for (const d in n.exits) {
      const nk = (n.x + DIRS[d][0]) + ',' + (n.y + DIRS[d][1]);
      if (map[nk] && !seen.has(nk)) { seen.add(nk); q.push([nk, route.concat(d)]); }
    }
  }
  return null;
}
function walkTo(kind) {
  const run = SC.run, target = Object.keys(run.map).find((k) => run.map[k].kind === kind);
  if (!target) return false;
  const route = path(run.map, run.currentKey, target);
  if (!route) { fail(`no route to ${kind}`); return false; }
  for (const d of route) {
    clearRoom();
    SC.goRoom(d); tick(5);
    if (SC.state !== 'play') { fail(`state ${SC.state} while walking to ${kind}`); return false; }
  }
  return run.currentKey === target;
}
const pickups = () => SC.query('pickup').filter((e) => e.kind !== 'lint');
const touch = (e) => { SC.player.x = e.x; SC.player.y = e.y; tick(25); };

const seeds = +process.argv[2] || 12;
for (let s = 1; s <= seeds && errors < 5; s++) {
  SC.newRun(s * 7919); tick(5);
  for (let floor = 1; floor <= 2 && SC.state === 'play'; floor++) {
    if (SC.run.floor !== floor) fail(`expected floor ${floor}, got ${SC.run.floor}`);
    if (walkTo('shop')) {
      SC.run.lint = 99; tick(20);
      const before = pickups().length;
      pickups().forEach(touch);
      const bought = before - pickups().length;
      const here = SC.run.map[SC.run.currentKey];
      const back = Object.keys(DIRS).find((d) => here.exits[d] && SC.run.map[(here.x + DIRS[d][0]) + ',' + (here.y + DIRS[d][1])].kind !== 'boss');
      SC.goRoom(back); tick(5); clearRoom();
      SC.goRoom({ N: 'S', S: 'N', E: 'W', W: 'E' }[back]); tick(5);
      if (pickups().length !== before - bought) fail(`seed ${s} f${floor}: shop restocked (${pickups().length} items, expected ${before - bought})`);
    }
    if (!walkTo('boss')) { fail(`seed ${s} f${floor}: never reached boss`); break; }
    tick(140); // ui.js boss intro freezes the sim for ~2.1s
    const boss = SC.query('enemy').find((e) => /boss/i.test(e.type));
    if (!boss) fail(`seed ${s} f${floor}: no boss in boss room`);
    clearRoom(); tick(30);
    const portal = SC.query('pickup').find((e) => e.kind === 'floorPortal');
    if (!portal) { fail(`seed ${s} f${floor}: no portal after boss`); break; }
    touch(portal);
  }
  const ok = SC.state === 'win';
  if (ok) tick(240); // let art.js win scene (drop, bounce, confetti) run ~4s so draw errors surface
  if (!ok) fail(`seed ${s}: ended in state '${SC.state}' on floor ${SC.run.floor}`);
  console.log(`seed ${s}: ${ok ? 'win' : SC.state}  rooms ${SC.run.roomsVisited}  kills ${SC.run.kills}  hp ${SC.player.hp}/${SC.player.maxHp}  stats ${JSON.stringify(SC.player.stats)}`);
}
console.log(errors ? 'FAIL: ' + errors + ' errors' : 'OK');
process.exit(errors ? 1 : 0);

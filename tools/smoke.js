// Headless smoke test: `node tools/smoke.js`. Stubs the DOM, loads every game script, plays ~10s.
// Catches runtime errors before they reach the browser. Anyone can extend it.
const fs = require('fs'), p = require('path');
const L = {};
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })), set: (t, k, v) => ((t[k] = v), true) });
const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener: (n, f) => (L['c' + n] = f), getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 544 }) };
let raf = null;
Object.assign(global, { window: global, innerWidth: 960, innerHeight: 544, devicePixelRatio: 1, document: { getElementById: () => canvas, createElement: () => canvas }, requestAnimationFrame: (f) => (raf = f) });
global.addEventListener = (n, f) => { (L[n] = L[n] || []).push(f); };
const fire = (n, e) => (L[n] || []).forEach((f) => f(e));
const root = p.join(__dirname, '..');
const html = fs.readFileSync(p.join(root, 'index.html'), 'utf8');
for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) {
  const f = p.join(root, src);
  if (fs.existsSync(f)) { (0, eval)(fs.readFileSync(f, 'utf8')); console.log('loaded', src); } else console.log('missing', src);
}
let errors = 0; const ce = console.error; console.error = (...a) => { errors++; ce(...a); };
fire('load'); let t = 0; const tick = (n) => { for (let i = 0; i < n; i++) { t += 16.7; raf(t); } };
tick(5); if (SC.state === 'title') SC.newRun(1234); tick(5);
L.cmousedown({ button: 0, clientX: 800, clientY: 270 });
fire('keydown', { code: 'KeyD', preventDefault() {} }); tick(600);
console.log('after 10s:', SC.state, 'hp', SC.player.hp, 'kills', SC.run.kills, 'cleared', SC.room.cleared);
SC.player.invuln = 999; SC.query('enemy').forEach((e) => SC.kill(e)); tick(2);
SC.player.x = 940; SC.player.y = 8.5 * 32; tick(5);
console.log('walked east -> rooms visited', SC.run.roomsVisited, 'player x', SC.player.x | 0);
console.log(errors ? 'FAIL: ' + errors + ' errors' : 'OK');
process.exit(errors ? 1 : 0);

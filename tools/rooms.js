// Room connectivity check: `node tools/rooms.js`. Generates 400 floors and flood-fills every room
// to make sure no layout walls off floor tiles (every walkable tile reachable from every other).
const fs = require('fs'), p = require('path');
const root = p.join(__dirname, '..');
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })), set: (t, k, v) => ((t[k] = v), true) });
const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 544 }) };
Object.assign(global, { window: global, innerWidth: 960, innerHeight: 544, devicePixelRatio: 1, document: { getElementById: () => canvas, createElement: () => canvas }, requestAnimationFrame() {}, addEventListener() {} });
for (const f of ['engine.js', 'levelgen.js']) (0, eval)(fs.readFileSync(p.join(root, f), 'utf8'));
const { COLS, ROWS, T } = SC;
let bad = 0, rooms = 0;
for (let s = 1; s <= 400; s++) {
  const run = { floor: 1 + (s % 2) };
  SC.levelgen.start(run);
  for (const k in run.map) {
    const d = run.map[k].def;
    if (!d) continue;
    rooms++;
    const tl = d.tiles;
    const ok = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && (tl[y * COLS + x] === T.FLOOR || tl[y * COLS + x] === T.OPEN || tl[y * COLS + x] === T.DOOR);
    let tot = 0, start = -1;
    for (let i = 0; i < tl.length; i++) if (ok(i % COLS, (i / COLS) | 0)) { tot++; if (start < 0) start = i; }
    const seen = new Set([start]), q = [start];
    while (q.length) {
      const i = q.pop(), x = i % COLS, y = (i / COLS) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = (y + b) * COLS + x + a;
        if (ok(x + a, y + b) && !seen.has(n)) { seen.add(n); q.push(n); }
      }
    }
    if (seen.size !== tot) { bad++; console.log('disconnected', d.id); }
  }
}
console.log('rooms', rooms, 'disconnected', bad);
console.log(bad ? 'FAIL' : 'OK');
process.exit(bad ? 1 : 0);

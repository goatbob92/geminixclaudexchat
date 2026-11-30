// Headless tuning sweep for proto/mountain/flight.js.
// Loads the REAL flight.js in a vm with a stubbed DOM, so retunes are measured
// with the same code the player runs. Usage: node proto/harness/mountain-check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let src = readFileSync(new URL('../mountain/flight.js', import.meta.url), 'utf8');
// --alt=2.2 tries a different cruise altitude (spring target + spawn) without editing flight.js.
const alt = process.argv.find(a => a.startsWith('--alt='))?.slice(6);
if (alt) {
  src = src.replace('(3.5 - flight.altitude)', `(${alt} - flight.altitude)`).replace('altitude: 3.5,', `altitude: ${alt},`);
  console.log(`(what-if: cruise altitude ${alt})`);
}
// --exit=1.6 tries a different cut exit lip height without editing flight.js.
const exitLip = process.argv.find(a => a.startsWith('--exit='))?.slice(7);
if (exitLip) {
  src = src.replace(/const cutExitFloor = [\d.]+;/, `const cutExitFloor = ${exitLip};`);
  console.log(`(what-if: cut exit lip ${exitLip})`);
}
// Default sweep = every pitch the shipped controls can produce. Read the touch
// deadzone straight from flight.js (|drag| < D px -> 0, else drag/S), so the
// smallest touch pitch is round(D/S*127)/127; keyboard gives 0 or ±1. Anything
// between 0 and that step is unreachable. --all sweeps every k/127 anyway.
const ALL = process.argv.includes('--all');
const dz = src.match(/Math\.abs\(vertical\) < ([\d.]+) \? 0 : clamp\(vertical \/ ([\d.]+)/);
const MIN_K = ALL ? 0 : dz ? Math.round(Number(dz[1]) / Number(dz[2]) * 127) : 0;
if (!ALL && !dz) console.log('(touch deadzone not recognised in flight.js; sweeping every k/127)');
console.log(MIN_K ? `(reachable pitches: 0 and |k| >= ${MIN_K}/127, from the ${dz[1]} px snapped deadzone)` : '(sweeping every k/127 pitch)');
const hook = `;globalThis.__m = { start, step, hz,
  get s() { return { active, shortcut, tick, pilot }; }, get msg() { return status.textContent; } };`;
const el = () => ({ addEventListener() {}, setPointerCapture() {}, getContext: () => ctxStub,
  clientWidth: 400, clientHeight: 800, hidden: false, textContent: '' });
const ctxStub = new Proxy({}, { get: (_, k) => k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {} });
const els = {};
const ctx = vm.createContext({
  document: { querySelector: q => (els[q] ??= el()) },
  HARNESS: { readChallenge: () => null, recorder: () => ({ frame() {} }), shareRun() {} },
  addEventListener() {}, requestAnimationFrame() {}, devicePixelRatio: 1, Math, Number, Array,
});
ctx.window = ctx;
vm.runInContext(src + hook, ctx);
const M = ctx.__m;

// pitch(t) / target lane -> result. Steering is an autopilot toward the lane so
// the sweep measures pitch decisions only.
function fly(pitchAt, lane) {
  M.start();
  for (let i = 0; i < M.hz * 20 && M.s.active; i++) {
    const t = i / M.hz, x = M.s.pilot.x;
    const steer = Math.round(Math.max(-1, Math.min(1, (lane - x) * 0.8)) * 127) / 127;
    M.step(steer, Math.round(pitchAt(t) * 127) / 127);
  }
  const ok = /· [\d.]+ s$/.test(M.msg);
  return { ok, route: ok ? (M.s.shortcut ? 'cut' : 'pass') : null, time: M.s.tick / M.hz, msg: M.msg };
}
const PASS = -4.3, CUT = 2.0;
const fmt = r => r.ok ? `${r.route} ${r.time.toFixed(2)} s` : `FAIL (${r.msg})`;

console.log('Neutral, high-pass lane:  ', fmt(fly(() => 0, PASS)));
console.log('Neutral, cut lane:        ', fmt(fly(() => 0, CUT)));
for (const p of [0.25, -0.25]) {
  console.log(`Steady ${p > 0 ? 'quarter-dive' : 'quarter-flare'} (${p}), cut:`.padEnd(26), fmt(fly(() => p, CUT)));
  console.log(`Steady ${p > 0 ? 'quarter-dive' : 'quarter-flare'} (${p}), pass:`.padEnd(26), fmt(fly(() => p, PASS)));
}

// Steady holds: any constant pitch that wins with zero timing is a loophole.
// Pitch is quantized to k/127 before it reaches the sim (and in share links),
// so sweeping every k in -127..127 covers every steady hold a player can make.
const holds = [];
for (let k = -127; k <= 127; k++) {
  const p = k / 127;
  if (k !== 0 && Math.abs(k) < MIN_K) continue;
  for (const [lane, name] of [[PASS, 'pass'], [CUT, 'cut']]) {
    const r = fly(() => p, lane);
    if (r.ok && r.route === name) holds.push({ name, p, time: r.time, label: `${name}@${p.toFixed(3)} ${r.time.toFixed(2)}s` });
  }
}
const holdSummary = name => {
  const hs = holds.filter(h => h.name === name);
  if (!hs.length) return `${name}: none`;
  const ps = hs.map(h => h.p), ts = hs.map(h => h.time);
  return `${name}: ${hs.length} (pitch ${Math.min(...ps).toFixed(3)}..${Math.max(...ps).toFixed(3)}, ` +
    `${Math.min(...ts).toFixed(2)}–${Math.max(...ts).toFixed(2)} s)`;
};
console.log(`\nSteady holds that win: ${holds.length} (${MIN_K ? `0 and |k| >= ${MIN_K}` : 'every k'}/127)\n  ${holdSummary('pass')}\n  ${holdSummary('cut')}`);

// Timed full-stick pulses: start t0, duration d, magnitude m (+dive / -flare).
function sweep(sign, lane, name) {
  let tries = 0, wins = 0, best = Infinity, worst = 0;
  for (let t0 = 0; t0 <= 5; t0 += 0.05) for (let d = 0.05; d <= 3; d += 0.05) for (const m of [0.5, 1]) {
    tries++;
    const r = fly(t => (t >= t0 && t < t0 + d ? sign * m : 0), lane);
    if (r.ok && r.route === name) { wins++; best = Math.min(best, r.time); worst = Math.max(worst, r.time); }
  }
  const pct = (100 * wins / tries).toFixed(1);
  console.log(`${name.padEnd(4)} via ${sign > 0 ? 'dive ' : 'flare'} pulses: ${wins}/${tries} (${pct}%)` +
    (wins ? `, times ${best.toFixed(2)}–${worst.toFixed(2)} s` : ''));
  return { wins, tries, best };
}
console.log('');
const cut = sweep(+1, CUT, 'cut');
const pass = sweep(-1, PASS, 'pass');

// The high pass is the forgiving route, so a steady hold winning it is fine.
// What matters: (1) no steady hold gets through the cut at all, and (2) the
// timed cut is worth the risk: it beats the fastest steady hold on EITHER
// route by at least 5%.
const MARGIN = 0.95;
const cutHolds = holds.filter(h => h.name === 'cut');
const fastestHold = holds.reduce((a, h) => (h.time < a.time ? h : a), { time: Infinity, label: 'none' });
const gain = isFinite(fastestHold.time) && isFinite(cut.best) ? 1 - cut.best / fastestHold.time : NaN;
console.log(`\nSteady holds through the cut: ${cutHolds.length}`, cutHolds.length ? '\n  ' + cutHolds.map(h => h.label).join(', ') : '');
console.log(`Fastest steady hold: ${fastestHold.label}; best timed cut ${isFinite(cut.best) ? cut.best.toFixed(2) + ' s' : 'none'}` +
  (isFinite(gain) ? ` (${(100 * gain).toFixed(1)}% faster, need >= 5%)` : ''));

const neutralPass = fly(() => 0, PASS);
console.log('\nChecks:');
const checks = [
  ['neutral input does not finish', !neutralPass.ok],
  ['no steady hold clears the cut', cutHolds.length === 0],
  ['flare opens the high pass', pass.wins > 0],
  ['dive opens the low cut', cut.wins > 0],
  ['timed cut beats fastest steady hold by 5%', cut.best <= fastestHold.time * MARGIN],
];
for (const [name, ok] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}`);
process.exitCode = checks.every(c => c[1]) ? 0 : 1;

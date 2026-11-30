// node proto/harness/test.js
const H = require('./harness.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

// 1. replay round-trip on a realistic 60 s one-thumb run
const inputs = []; let v = 0;
for (let i = 0; i < 3600; i++) { if (i % 40 === 0) v = Math.round((Math.sin(i * 0.013) * 0.8) * 4) / 4; inputs.push(v); }
const code = H.encodeRun({ seed: 20261129, hz: 60, inputs, meta: 'alex|41.27s' });
const back = H.decodeRun('#r=' + code);
ok(back.seed === 20261129 && back.hz === 60 && back.meta === 'alex|41.27s', 'header round-trips');
ok(back.inputs.length === 3600 && back.inputs.every((x, i) => Math.abs(x - inputs[i]) <= 1 / 127), 'inputs round-trip (int8)');
ok(code.length < 2000, `60 s run fits in a link: ${code.length} chars`);

// 2. feel check: smooth camera passes, DROP-style shake fails
const smooth = [], shaky = [];
for (let i = 0; i < 300; i++) {
  const t = i * 16.67, x = Math.sin(i * 0.02) * 2;
  smooth.push({ t, cam: [x, 3, i * 0.5] });
  shaky.push({ t, cam: [x + (Math.random() - 0.5) * 0.15, 3 + (Math.random() - 0.5) * 0.15, i * 0.5] });
}
const a = H.jitterReport(smooth), b = H.jitterReport(shaky);
ok(a.pass, `smooth camera passes (jitter ${a.jitter.toFixed(4)})`);
ok(!b.pass, `shaky camera fails: ${b.reasons.join('; ')}`);
ok(H.jitterReport(shaky, { intentionalShake: [[0, 1e9]] }).jitter === 0, 'intentional shake window is excluded');

// 3. challenge links
const link = H.challengeLink({ seed: 7, inputs, meta: 'x' }, 'https://example.com/proto/mountain/');
const got = H.readChallenge(link.slice(link.indexOf('#')));
ok(got && got.seed === 7 && got.inputs.length === 3600, `challenge link round-trips (${link.length} chars)`);
ok(H.readChallenge('') === null && H.readChallenge('#r=garbage!!') === null && H.readChallenge('#foo') === null, 'bad/missing links return null, never throw');

// 4. multi-axis runs (Mountain: [steer, pitch] per tick)
const two = inputs.map((s, i) => [s, i > 1800 && i < 2100 ? -0.75 : (i % 300 < 120 ? 0.5 : 0)]);
const code2 = H.encodeRun({ seed: 99, hz: 60, inputs: two, meta: 'm' });
const back2 = H.decodeRun(code2);
ok(back2.inputs.length === 3600 && back2.inputs.every((t, i) => t.length === 2 && Math.abs(t[0] - two[i][0]) <= 1 / 127 && Math.abs(t[1] - two[i][1]) <= 1 / 127), `[steer, pitch] round-trips (${code2.length} chars)`);
ok(Array.isArray(H.decodeRun(code).inputs) && typeof H.decodeRun(code).inputs[0] === 'number', 'scalar runs still decode as numbers');
const big = [0, 1, -1, 1, -0.75, 0.5]; // jumps > 127 steps broke the old delta format
ok(H.decodeRun(H.encodeRun({ inputs: big })).inputs.every((x, i) => Math.abs(x - big[i]) <= 1 / 127), 'full-range jumps survive (v1 wrap bug fixed)');
ok(H.readChallenge('#r=' + code2.slice(0, code2.length - 6)) === null, 'truncated v2 link returns null');

// 5. uneven real frame times (12-22 ms, ~1% dropped frames)
let seedR = 12345; const rnd = () => ((seedR = (seedR * 1103515245 + 12345) >>> 0) / 4294967296);
function jitteredRun(interpolate) {
  const out = []; let t = 0, acc = 0, ticks = 0; const STEP = 1000 / 60, SPEED = 0.5; // units per tick
  for (let i = 0; i < 600; i++) {
    const dt = rnd() < 0.01 ? 34 : 12 + rnd() * 10; t += dt; acc += dt;
    while (acc >= STEP) { acc -= STEP; ticks++; }
    const z = (ticks + (interpolate ? acc / STEP : 0)) * SPEED;
    out.push({ t, cam: [Math.sin(t * 0.0012) * 2, 3, z] });
  }
  return out;
}
const ji = H.jitterReport(jitteredRun(true)), jr = H.jitterReport(jitteredRun(false));
ok(ji.pass, `interpolated camera passes on an uneven clock (jitter ${ji.jitter.toFixed(4)}${ji.pass ? '' : '; ' + ji.reasons.join('; ')})`);
ok(!jr.pass, `fixed-tick camera without interpolation fails on an uneven clock (jitter ${jr.jitter.toFixed(4)})`);

// Eased 0.65 s quarter-orbit at radius 13 (Bridge's View switch): smooth but curved,
// so a straight-line fit used to call it jitter. Must pass on an uneven clock.
{
  const f = []; let t = 0, s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 600; i++) {
    t += 12 + 10 * rnd(); let yaw = 0;
    for (const st of [2, 6]) { const u = Math.min(1, Math.max(0, (t / 1000 - st) / 0.65)); yaw += (Math.PI / 2) * u * u * (3 - 2 * u); }
    f.push({ t, cam: [13 * Math.sin(yaw), 4, 13 * Math.cos(yaw)], input: 0, pos: [0, 0, 0] });
  }
  const r = H.jitterReport(f);
  ok(r.pass, `eased orbit pan passes on an uneven clock (jitter ${r.jitter.toFixed(4)}${r.pass ? '' : '; ' + r.reasons.join('; ')})`);
}

process.exit(fail ? 1 : 0);

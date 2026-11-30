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

process.exit(fail ? 1 : 0);

// node drop/test-analysis.js — analyzes the two demo songs as real audio and checks
// tempo, beat grid and drop times against the arrangement we wrote them with.
const DROP = require('./analysis.js');
(async () => {
  let fail = 0;
  for (const d of DROP.demos) {
    const t0 = Date.now();
    const pcm = DROP.renderDemo(d.id, 44100);
    const tRender = Date.now() - t0;
    const map = await DROP.analyzeSamples(pcm, 44100, { title: d.title });
    const spb = 60 / d.bpm, bar = 4 * spb;
    const bpmErr = Math.abs(map.bpm - d.bpm) / d.bpm;
    // beat grid: every true beat should have a tracked beat within 50 ms
    let hit = 0, n = 0;
    for (let t = 0; t < map.duration - 1; t += spb, n++) if (map.beats.some(b => Math.abs(b - t) < 0.05)) hit++;
    const dropErr = d.expect.drops.map(b => {
      const want = b * bar; const got = map.drops.reduce((a, x) => Math.abs(x - want) < Math.abs(a - want) ? x : a, Infinity);
      return Math.abs(got - want);
    });
    const ok = bpmErr < 0.02 && hit / n > 0.9 && map.drops.length === d.expect.drops.length && dropErr.every(e => e < 0.1);
    if (!ok) fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${d.id}: bpm ${map.bpm} (want ${d.bpm}), beats ${hit}/${n}, drops ${map.drops.map(x => x.toFixed(2))} (want ${d.expect.drops.map(b => (b * bar).toFixed(2))}), ` +
      `onsets ${map.onsets.length}, fp ${map.fingerprint}, render ${tRender}ms, analyze ${map.stats.analyzeMs}ms`);
    console.log('   sections:', map.sections.map(s => `${s.type}@${s.start.toFixed(1)}`).join(' '));
  }
  // fingerprint must be stable across renders
  const a = await DROP.analyzeSamples(DROP.renderDemo('neon'), 44100), b = await DROP.analyzeSamples(DROP.renderDemo('neon'), 44100);
  if (a.fingerprint !== b.fingerprint) { fail++; console.log('FAIL fingerprint unstable'); }
  process.exit(fail ? 1 : 0);
})();

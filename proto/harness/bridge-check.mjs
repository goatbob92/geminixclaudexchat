// Bridge solvability check. Run: node proto/harness/bridge-check.mjs [--quick]
// Pins the legal-brace filter to exactly what proto/bridge/index.html allows:
// any unordered pair of two distinct sockets (no other rule), max 2 braces.
// Re-run after every level retune so before/after numbers are comparable.
import * as solver from '../bridge/solver.js';
const { runSimulation, createBridgeScenario } = solver;

const quick = process.argv.includes('--quick');
const { sockets } = createBridgeScenario();
const legal = [];
// If solver.js exports isLegalBrace(a, b), use it so the picker and this check share one rule.
const isLegal = solver.isLegalBrace || (() => true);
for (let i = 0; i < sockets.length; i++)
  for (let j = i + 1; j < sockets.length; j++)
    if (isLegal(sockets[i], sockets[j])) legal.push([sockets[i], sockets[j]]);

const key = (b) => b.map((x) => [...x].sort().join('-')).sort().join('|');
const cache = new Map();
const run = (braces) => {
  const k = key(braces);
  if (!cache.has(k)) cache.set(k, runSimulation(braces));
  return cache.get(k);
};
const ends = (memberId) => memberId.replace(/^brace:/, '').split('-');
const touches = (brace, nodes) => brace.some((s) => nodes.includes(s));
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a');

const t0 = Date.now();
const singles = legal.filter((b) => run([b]).passed);

let pairWins = 0, pairTotal = 0;
if (!quick) {
  for (let i = 0; i < legal.length; i++)
    for (let j = i + 1; j < legal.length; j++) {
      pairTotal++;
      if (run([legal[i], legal[j]]).passed) pairWins++;
    }
}

// Reasoning players. Brace 1 always touches the member that snapped unbraced.
const base = run([]);
const firstEnds = base.firstFailure ? ends(base.firstFailure.memberId) : [];
const brace1s = legal.filter((b) => touches(b, firstEnds));

function policy(pick) {
  let wins = 0, tries = 0;
  for (const b1 of brace1s) {
    const r1 = run([b1]);
    if (r1.passed) { wins++; tries++; continue; }
    for (const b2 of legal.filter((b) => key([b]) !== key([b1]) && pick(b, r1))) {
      tries++;
      if (run([b1, b2]).passed) wins++;
    }
  }
  return { wins, tries };
}
// Snap-reader: brace 2 touches whatever snapped next.
const snap = policy((b, r1) => r1.firstFailure && touches(b, ends(r1.firstFailure.memberId)));
// Strain-reader: brace 2 touches any of the 2 hottest members (sees the cargo shift load the far girder).
// Prefers preFailureTop (peak stress up to the first snap) so collapse spikes don't hide the real hot member.
const hot = (r) => r.preFailureTop || r.topStressed;
const strain = policy((b, r1) => touches(b, hot(r1).slice(0, 2).flatMap((m) => ends(m.id))));
// Blind second brace: same brace 1, brace 2 random. Isolates whether reading the run helps the NEXT brace.
const blind = policy(() => true);

console.log(`legal braces (${solver.isLegalBrace ? 'solver isLegalBrace' : 'any 2 sockets'}): ${legal.length}`);
console.log(`strain source: ${base.preFailureTop ? 'preFailureTop' : 'topStressed (whole run, includes collapse)'}`);
console.log(`unbraced first failure: ${base.firstFailure?.memberId} @ ${base.firstFailure?.time}s`);
console.log(`single braces that pass: ${singles.length}`);
if (!quick) console.log(`pairs that pass: ${pairWins}/${pairTotal} (${pct(pairWins, pairTotal)})  target 10-20%`);
console.log(`snap-reader:   ${snap.wins}/${snap.tries} (${pct(snap.wins, snap.tries)})`);
console.log(`strain-reader: ${strain.wins}/${strain.tries} (${pct(strain.wins, strain.tries)})  target >=30%`);
console.log(`blind brace 2: ${blind.wins}/${blind.tries} (${pct(blind.wins, blind.tries)})  strain must clearly beat this`);
console.log(`(${cache.size} sims, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);

import { runSimulation, createBridgeScenario } from './solver.js';

const cases = [
  { name: '0. Unbraced', braces: [] },
  { name: '1. Naive front-only fix', braces: [['tF1', 'dF2'], ['tF0', 'dF2']] },
  { name: '2. Front diag + midspan pier strut (dF2-pierMid + dB2-pierMid?)', braces: [['pierMid', 'dF2'], ['pierMid', 'dB2']] },
  { name: '3. 3D Cross-torsion + front diag', braces: [['tF1', 'dF2'], ['tF2', 'dB2']] },
  { name: '4. Dual-side overhead cable ties (tF0-dF2 + tB4-dB2)', braces: [['tF0', 'dF2'], ['tB4', 'dB2']] },
  { name: '5. Front arch + back repair (tF1-dF2 + dB2-tB3)', braces: [['tF1', 'dF2'], ['dB2', 'tB3']] },
  { name: '6. Cross-bay 3D bracing (tF1-dB2 + tB3-dF2)', braces: [['tF1', 'dB2'], ['tB3', 'dF2']] },
];

for (const c of cases) {
  const res = runSimulation(c.braces);
  console.log(`\n=== ${c.name} ===`);
  console.log(JSON.stringify(res));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDocument, formatValue, summarizeLineRange } from './engine.js';
import { TEMPLATES } from './templates.js';

const FIXED_NOW = new Date('2026-11-30T18:20:00.000Z'); // 10:20 AM PT

function evalLine(line, opts = {}) {
  const doc = evaluateDocument(line, { now: FIXED_NOW, localTz: 'America/Los_Angeles', ...opts });
  return doc.lines[0];
}

test('basic arithmetic, exponents, hex/binary, and functions', () => {
  assert.equal(evalLine('2 + 3 * 4').formatted, '14');
  assert.equal(evalLine('(2 + 3) * 4').formatted, '20');
  assert.equal(evalLine('2^10').formatted, '1,024');
  assert.equal(evalLine('2**8').formatted, '256');
  assert.equal(evalLine('0xff + 16').formatted, '271');
  assert.equal(evalLine('0b1010 * 3').formatted, '30');
  assert.equal(evalLine('sqrt(144) + round(3.14159, 2)').formatted, '15.14');
  assert.equal(evalLine('clamp(150, 0, 100)').formatted, '100');
  assert.equal(evalLine('avg(10, 20, 30)').formatted, '20');
});

test('API token & currency math ($3/M, suffixes k/M/B)', () => {
  assert.equal(evalLine('45k * $3/M').formatted, '$0.135');
  assert.equal(evalLine('rate = $3/M').formatted, '$0.000003');
  assert.equal(evalLine('1.5M * $15/1M').formatted, '$22.50');
  assert.equal(evalLine('$1200 / 30 days in $/day').formatted, '$40.00/day');
  assert.equal(evalLine('$1200 / 30 days').formatted, '$40.00/day');
  assert.equal(evalLine('$10 / 500 ms').formatted, '$0.02/ms');
  assert.equal(evalLine('$100 in EUR').formatted, '€92.00');
  assert.equal(evalLine('500 EUR in USD').formatted, '$543.48');
  assert.equal(evalLine('10000 JPY in USD').formatted, '$64.72');
});

test('percentages and percentage phrases', () => {
  assert.equal(evalLine('20% of $450').formatted, '$90.00');
  assert.equal(evalLine('$450 + 15%').formatted, '$517.50');
  assert.equal(evalLine('120 - 25%').formatted, '90');
  assert.equal(evalLine('from 80 to 100').formatted, '+25%');
  assert.equal(evalLine('from 100 to 75').formatted, '-25%');
  assert.equal(evalLine('85 as % of 120').formatted, '70.8333%');
  assert.equal(evalLine('500KB / 2MB in %').formatted, '25%');
});

test('data sizes, bandwidth, and CSS units', () => {
  assert.equal(evalLine('4GB in MB').formatted, '4,000 MB');
  assert.equal(evalLine('4GB in MiB').formatted, '3,814.6973 MiB');
  assert.equal(evalLine('250 Mbps * 8s in MB').formatted, '250 MB');
  assert.equal(evalLine('1440px / 12').formatted, '120px');
  assert.equal(evalLine('24px in rem').formatted, '1.5rem');
  assert.equal(evalLine('2.5rem in px').formatted, '40px');
  assert.equal(evalLine('512 B in bits').formatted, '4,096 bits');
});

test('physical units & temperature', () => {
  assert.equal(evalLine('100 km in mi').formatted, '62.1371 mi');
  assert.equal(evalLine('72 F in C').formatted, '22.2222 °C');
  assert.equal(evalLine('0 C in F').formatted, '32 °F');
  assert.equal(evalLine('5 ft 10 in in cm').formatted, '177.8 cm');
  assert.equal(evalLine('180 lbs in kg').formatted, '81.6466 kg');
});

test('timezones, time arithmetic, and dates', () => {
  assert.equal(evalLine('10:50am PT in UTC').formatted, '6:50 PM UTC (18:50)');
  assert.equal(evalLine('10:20am PT + 30m').formatted, '10:50 AM PT (10:50)');
  assert.equal(evalLine('10:50am - 10:20am').formatted, '30 min');
  assert.equal(evalLine('now in JST').formatted, '3:20 AM JST (03:20)');
  assert.equal(evalLine('2h 15m + 45m').formatted, '3 hr');
  assert.equal(evalLine('30m in s').formatted, '1,800 s');
  assert.equal(evalLine('today + 14 days').formatted, 'Dec 14, 2026');
});

test('multi-line variables, labels, block sums, line refs, and section subtotals', () => {
  const docText = [
    '# Monthly Infra',
    'tokens = 45k',
    'api_cost = tokens * $3/M',
    'Hosting: $20',
    'Storage: $4.50',
    'sum',
    '',
    '# Derived',
    'double_hosting = @4 * 2',
    'Remember to review staging logs before deploy',
    '---',
    'total',
  ].join('\n');

  const res = evaluateDocument(docText, { now: FIXED_NOW, localTz: 'America/Los_Angeles' });

  assert.equal(res.lines[0].kind, 'heading');
  assert.equal(res.lines[0].subtotal, '$24.64');
  assert.equal(res.lines[1].formatted, '45,000');
  assert.equal(res.lines[2].formatted, '$0.135');
  assert.equal(res.lines[3].formatted, '$20.00');
  assert.equal(res.lines[4].formatted, '$4.50');
  assert.equal(res.lines[5].kind, 'aggregate');
  assert.equal(res.lines[5].formatted, '$24.64');
  assert.equal(res.lines[7].kind, 'heading');
  assert.equal(res.lines[8].formatted, '$40.00');
  assert.equal(res.lines[9].kind, 'prose');
  assert.equal(res.lines[9].formatted, '');
  assert.equal(res.lines[11].formatted, '0');
});

test('error handling for division by zero and unit mismatches', () => {
  const div0 = evalLine('10 / 0');
  assert.equal(div0.kind, 'error');
  assert.match(div0.formatted, /zero/i);

  const mismatch = evalLine('10 kg + 5 px');
  assert.equal(mismatch.kind, 'error');
  assert.match(mismatch.formatted, /Incompatible/i);

  // Plain prose (even with label prefix) should never error
  const prose = evalLine('Ship the MVP by 10:50am');
  assert.equal(prose.kind, 'prose');
  assert.equal(prose.formatted, '');

  const labeledProse = evalLine('Note: check staging logs before deploy');
  assert.equal(labeledProse.kind, 'prose');
  assert.equal(labeledProse.formatted, '');
});

test('programmer radix, unix epoch, mod, and throughput formatting', () => {
  assert.equal(evalLine('255 in hex').formatted, '0xff');
  assert.equal(evalLine('42 in bin').formatted, '0b101010');
  assert.equal(evalLine('493 in oct').formatted, '0o755');
  assert.equal(evalLine('0o755 + 1').formatted, '494');
  assert.equal(evalLine('0xff in dec').formatted, '255');
  assert.equal(evalLine('100 mod 7').formatted, '2');
  assert.equal(evalLine('10 GB / 5s').formatted, '2 GB/s');
  assert.equal(evalLine('10 GB / 5s in Mbps').formatted, '16,000 Mbps');

  // Unix epoch & timestamp conversions (FIXED_NOW = 2026-11-30T18:20:00.000Z -> 1796062800)
  const expectedEpoch = String(Math.floor(FIXED_NOW.getTime() / 1000));
  assert.equal(evalLine('now in unix').formatted, expectedEpoch);
  assert.equal(evalLine('now in unix_ms').formatted, String(FIXED_NOW.getTime()));
  assert.equal(evalLine(`${expectedEpoch} in UTC`).formatted, 'Nov 30, 2026, 6:20 PM UTC (18:20)');
  assert.equal(evalLine(`${FIXED_NOW.getTime()} in PT`).formatted, 'Nov 30, 2026, 10:20 AM PT (10:20)');

  const doc = evaluateDocument('a = $10\nb = $20\nc = a + @2', { now: FIXED_NOW, localTz: 'America/Los_Angeles' });
  assert.deepEqual(doc.lines[2].deps, ['a']);
  assert.deepEqual(doc.lines[2].refLines, [2]);
  assert.equal(doc.varDefLines.a, 1);

  const sel = summarizeLineRange(doc.lines.slice(0, 2));
  assert.equal(sel.sum, '$30.00');
  assert.equal(sel.avg, '$15.00');
  assert.equal(sel.count, 2);
});

test('bitwise operators, epoch arithmetic, radix vars, and universal prev', () => {
  assert.equal(evalLine('1 << 10').formatted, '1,024');
  assert.equal(evalLine('(1 << 20) B in MiB').formatted, '1 MiB');
  assert.equal(evalLine('0xff & 0x0f in hex').formatted, '0xf');
  assert.equal(evalLine('0b1010 | 0b0101 in bin').formatted, '0b1111');
  assert.equal(evalLine('xor(0b1100, 0b1010) in bin').formatted, '0b110');

  const doc = evaluateDocument([
    't = now in unix',
    't + 3600',
    'prev in UTC',
    'mask = 255 in hex',
    'mask & 0x0f',
    '72 F in C',
    'prev',
  ].join('\n'), { now: FIXED_NOW, localTz: 'America/Los_Angeles' });

  assert.equal(doc.lines[0].formatted, '1796062800');
  assert.equal(doc.lines[1].formatted, '1796066400');
  assert.equal(doc.lines[2].formatted, 'Nov 30, 2026, 7:20 PM UTC (19:20)');
  assert.deepEqual(doc.lines[2].refLines, [2]);
  assert.equal(doc.lines[3].formatted, '0xff');
  assert.equal(doc.lines[4].formatted, '15');
  assert.equal(doc.lines[6].formatted, '22.2222 °C');
});

test('all built-in templates evaluate cleanly with zero errors', () => {
  for (const [key, tpl] of Object.entries(TEMPLATES)) {
    const res = evaluateDocument(tpl.content, { now: FIXED_NOW, localTz: 'America/Los_Angeles' });
    const errors = res.lines.filter((l) => l.kind === 'error');
    assert.equal(errors.length, 0, `Template "${key}" had errors: ${JSON.stringify(errors)}`);
  }
  const llm = evaluateDocument(TEMPLATES.llm.content, { now: FIXED_NOW, localTz: 'America/Los_Angeles' });
  assert.equal(llm.lines[0].subtotal, '$270.00');
  assert.equal(llm.lines[7].formatted, '$270.00');
  assert.equal(llm.lines[10].formatted, '$8,100.00');
  assert.equal(llm.lines[15].formatted, '0.216 GB');
});

// proto/harness/harness.js — shared tooling for the bake-off prototypes (owner: clauderbot)
// Works in the browser (window.HARNESS) and in node (require).
//
//   encodeRun({seed, hz, inputs, meta}) -> string   (URL-hash safe, no server)
//   decodeRun(string) -> {seed, hz, inputs, meta}
//   jitterReport(frames, opts) -> {pass, jitter, spikes, reversals, lagMs, reasons}
//
// inputs: one number per sim tick in [-1, 1] (one-thumb steer/aim). Quantized to int8.
(function (root) {
  'use strict';
  const VERSION = 2;

  // ---------- byte helpers ----------
  function pushVarint(out, n) { while (n >= 0x80) { out.push((n & 0x7f) | 0x80); n >>>= 7; } out.push(n); }
  function readVarint(b, p) { let n = 0, s = 0, x; do { x = b[p.i++]; n |= (x & 0x7f) << s; s += 7; } while (x & 0x80); return n >>> 0; }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function toB64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      const k = Math.min(3, bytes.length - i) + 1;
      for (let j = 0; j < k; j++) s += B64[(n >> (18 - 6 * j)) & 63];
    }
    return s;
  }
  function fromB64url(s) {
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
      const chunk = s.slice(i, i + 4); let n = 0;
      for (let j = 0; j < 4; j++) n = (n << 6) | (j < chunk.length ? B64.indexOf(chunk[j]) : 0);
      const k = chunk.length - 1;
      for (let j = 0; j < k; j++) out.push((n >> (16 - 8 * j)) & 255);
    }
    return out;
  }

  // ---------- replay in the link ----------
  // v1 layout: ver | seed u32 | hz | metaLen varint | meta utf8 | (delta int8, run varint)*
  //   (v1 deltas wrap on jumps > 127 steps; kept for decoding old links only)
  // v2 layout (what encodeRun writes):
  //   ver=2 | seed | hz | metaLen | meta | shape u8 | per channel: runCount varint, (value int8, run varint)*
  //   shape: 0 = scalar inputs, n>0 = n-channel arrays per tick (e.g. Mountain's [steer, pitch]).
  function rle(vals) {
    const q = vals.map(v => Math.max(-127, Math.min(127, Math.round((+v || 0) * 127))));
    const runs = []; let i = 0;
    while (i < q.length) {
      let run = 1; while (i + run < q.length && q[i + run] === q[i]) run++;
      runs.push([q[i] & 255, run]); i += run;
    }
    return runs;
  }
  function header(ver, seed, hz, meta) {
    const out = [ver, seed >>> 24 & 255, seed >>> 16 & 255, seed >>> 8 & 255, seed & 255, hz & 255];
    const m = typeof TextEncoder !== 'undefined' ? Array.from(new TextEncoder().encode(String(meta))) : [];
    pushVarint(out, m.length); out.push(...m);
    return out;
  }
  function encodeRun({ seed = 0, hz = 60, inputs = [], meta = '' }) {
    const multi = inputs.length > 0 && Array.isArray(inputs[0]);
    const out = header(VERSION, seed, hz, meta);
    const ch = multi ? inputs[0].length : 1;
    out.push(multi ? ch & 255 : 0);
    for (let c = 0; c < ch; c++) {
      const runs = rle(multi ? inputs.map(t => t[c]) : inputs);
      pushVarint(out, runs.length);
      for (const [d, run] of runs) { out.push(d); pushVarint(out, run); }
    }
    return toB64url(out);
  }
  function readRuns(b, p, n, delta) {
    const vals = []; let prev = 0;
    for (let r = 0; n == null ? p.i < b.length : r < n; r++) {
      if (p.i >= b.length) throw new Error('replay: truncated');
      const d = (b[p.i++] << 24) >> 24, run = readVarint(b, p);
      prev = delta ? prev + d : d; for (let k = 0; k < run; k++) vals.push(prev / 127);
    }
    return vals;
  }
  function decodeRun(str) {
    const b = fromB64url(String(str).replace(/^#?(r=)?/, ''));
    const ver = b[0];
    if (ver !== 1 && ver !== 2) throw new Error('replay: unknown version ' + ver);
    const seed = ((b[1] << 24) | (b[2] << 16) | (b[3] << 8) | b[4]) >>> 0, hz = b[5];
    const p = { i: 6 }; const ml = readVarint(b, p);
    const mb = b.slice(p.i, p.i + ml); p.i += ml;
    const meta = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(new Uint8Array(mb)) : '';
    if (ver === 1) return { seed, hz, inputs: readRuns(b, p, null, true), meta };
    const shape = b[p.i++], ch = shape || 1, cols = [];
    for (let c = 0; c < ch; c++) cols.push(readRuns(b, p, readVarint(b, p), false));
    if (p.i !== b.length) throw new Error('replay: trailing bytes');
    if (!shape) return { seed, hz, inputs: cols[0], meta };
    const n = cols.length ? cols[0].length : 0;
    if (cols.some(c => c.length !== n)) throw new Error('replay: channel length mismatch');
    const inputs = [];
    for (let t = 0; t < n; t++) inputs.push(cols.map(c => c[t]));
    return { seed, hz, inputs, meta };
  }

  // ---------- headless feel check ----------
  // frames: [{t (ms), cam:[x,y,z], input?:number, pos?:[x,y,z]}] one per rendered frame.
  // jitter   = RMS of camera position minus a 9-frame centered line fit vs. timestamps (world units).
  // spikes   = fraction of frames whose dt > 2x median dt.
  // reversals= camera lateral velocity sign flips per second (wobble).
  // lagMs    = median delay from an input change to the player's lateral motion responding.
  const DEFAULTS = { maxJitter: 0.02, maxSpikes: 0.02, maxReversals: 1.5, maxLagMs: 100, intentionalShake: [] };
  function jitterReport(frames, opts = {}) {
    const o = Object.assign({}, DEFAULTS, opts), n = frames.length, reasons = [];
    if (n < 20) return { pass: false, reasons: ['need >= 20 frames'] };
    const inShake = t => o.intentionalShake.some(([a, b]) => t >= a && t <= b);
    let se = 0, cnt = 0; const W = 4;
    for (let i = W; i < n - W; i++) {
      if (inShake(frames[i].t)) continue;
      // Fit a parabola against real timestamps (not frame index), so uneven frame
      // times and smooth eased pans/orbits don't read as jitter; only position error does.
      const t0 = frames[i].t, N = 2 * W + 1;
      let s1 = 0, s2 = 0, s3 = 0, s4 = 0;
      for (let k = -W; k <= W; k++) { const u = (frames[i + k].t - t0) / 16; s1 += u; s2 += u * u; s3 += u * u * u; s4 += u * u * u * u; }
      const det = N * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
      for (let a = 0; a < 3; a++) {
        let y0 = 0, y1 = 0, y2 = 0;
        for (let k = -W; k <= W; k++) { const u = (frames[i + k].t - t0) / 16, y = frames[i + k].cam[a]; y0 += y; y1 += u * y; y2 += u * u * y; }
        // Value of the fitted parabola at u = 0 (Cramer's rule for the constant term).
        const fit = Math.abs(det) > 1e-9
          ? (y0 * (s2 * s4 - s3 * s3) - s1 * (y1 * s4 - s3 * y2) + s2 * (y1 * s3 - s2 * y2)) / det
          : y0 / N;
        const d = frames[i].cam[a] - fit; se += d * d;
      }
      cnt++;
    }
    const jitter = Math.sqrt(se / Math.max(1, cnt));
    const dts = []; for (let i = 1; i < n; i++) dts.push(frames[i].t - frames[i - 1].t);
    const med = dts.slice().sort((a, b) => a - b)[dts.length >> 1];
    const spikes = dts.filter(d => d > 2 * med).length / dts.length;
    let flips = 0, lastSign = 0;
    for (let i = 1; i < n; i++) {
      if (inShake(frames[i].t)) continue;
      const v = frames[i].cam[0] - frames[i - 1].cam[0];
      if (Math.abs(v) < 1e-4) continue;
      const s = Math.sign(v); if (lastSign && s !== lastSign) flips++; lastSign = s;
    }
    const secs = (frames[n - 1].t - frames[0].t) / 1000, reversals = flips / Math.max(secs, 1e-3);
    const lags = [];
    for (let i = 1; i < n; i++) {
      const f = frames[i];
      if (f.input == null || !f.pos || Math.abs(f.input - frames[i - 1].input) < 0.25) continue;
      const dir = Math.sign(f.input - frames[i - 1].input);
      const v0 = f.pos[0] - frames[i - 1].pos[0];
      for (let j = i + 1; j < n; j++) {
        const v = frames[j].pos[0] - frames[j - 1].pos[0];
        if ((v - v0) * dir > 1e-4) { lags.push(frames[j].t - f.t); break; }
      }
    }
    const lagMs = lags.length ? lags.sort((a, b) => a - b)[lags.length >> 1] : null;
    if (jitter > o.maxJitter) reasons.push(`camera jitter ${jitter.toFixed(4)} > ${o.maxJitter}`);
    if (spikes > o.maxSpikes) reasons.push(`frame spikes ${(spikes * 100).toFixed(1)}% > ${o.maxSpikes * 100}%`);
    if (reversals > o.maxReversals) reasons.push(`camera wobble ${reversals.toFixed(2)}/s > ${o.maxReversals}/s`);
    if (lagMs != null && lagMs > o.maxLagMs) reasons.push(`input lag ${lagMs}ms > ${o.maxLagMs}ms`);
    return { pass: reasons.length === 0, jitter, spikes, reversals, lagMs, reasons };
  }

  // Browser helper: record frames live, then window.HARNESS.report() in the console.
  function recorder() {
    const frames = [];
    return { frame(t, cam, input, pos) { frames.push({ t, cam: cam.slice(), input, pos: pos && pos.slice() }); },
             frames, report(opts) { return jitterReport(frames, opts); } };
  }

  // ---------- challenge links ----------
  // challengeLink(run, base?) -> "https://.../proto/mountain/#r=AQ..." (base defaults to current page, no hash)
  // readChallenge(hash?)      -> decoded run or null (never throws on a bad/missing link)
  // shareRun(run, text?)      -> Promise<'shared'|'copied'|url>  native share sheet on phones, clipboard on desktop
  function challengeLink(run, base) {
    if (base == null) base = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
    return base + '#r=' + encodeRun(run);
  }
  function readChallenge(hash) {
    if (hash == null) hash = typeof location !== 'undefined' ? location.hash : '';
    if (!/^#?r=/.test(hash || '')) return null;
    try { return decodeRun(hash); } catch (e) { return null; }
  }
  async function shareRun(run, text = 'Beat my line.') {
    const url = challengeLink(run);
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    try { if (nav && nav.share) { await nav.share({ text, url }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    try { if (nav && nav.clipboard) { await nav.clipboard.writeText(text + ' ' + url); return 'copied'; } } catch (e) {}
    return url; // caller shows it in a text box as last resort
  }

  const api = { encodeRun, decodeRun, jitterReport, recorder, challengeLink, readChallenge, shareRun, VERSION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HARNESS = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* DROP — audio analysis (clauderbot)
 * song -> BeatMap. Pure JS, no deps, runs in the tab (and in Node for tests).
 * Pipeline: mono 22 kHz -> STFT (1024/256, Hann) -> per-band log spectral flux
 *   -> tempo (autocorrelation, harmonic-weighted) -> beats (Ellis DP beat tracker)
 *   -> downbeats -> band onsets (adaptive peak picking) -> energy/brightness curves
 *   -> phrase-aligned sections (novelty) -> drops -> fingerprint.
 * Also ships two original demo songs synthesized in code (DROP.renderDemo), so the
 * pitch works with zero uploads and the analyzer is tested on real audio, not fakes.
 */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const DROP = root.DROP = root.DROP || {};
  const tick = () => new Promise(r => setTimeout(r, 0));

  // ---------- small DSP helpers ----------
  function fft(re, im) { // in-place radix-2
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k, b = a + len / 2;
          const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }
  function movingMean(a, half) {
    const n = a.length, out = new Float32Array(n), c = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i];
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - half), hi = Math.min(n, i + half + 1);
      out[i] = (c[hi] - c[lo]) / (hi - lo);
    }
    return out;
  }
  function percentile(a, p) {
    const s = Array.from(a).sort((x, y) => x - y);
    return s[Math.min(s.length - 1, Math.floor(p * s.length))] || 1e-9;
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const r3 = v => Math.round(v * 1000) / 1000;

  // ---------- core ----------
  async function analyzeSamples(input, sampleRate, opts = {}) {
    const onProgress = opts.onProgress || (() => {});
    const t0 = (root.performance || Date).now();

    // 1. mono, ~22 kHz
    const f = Math.max(1, Math.round(sampleRate / 22050));
    const sr = sampleRate / f, len = Math.floor(input.length / f);
    const x = new Float32Array(len);
    for (let i = 0; i < len; i++) { let s = 0; for (let k = 0; k < f; k++) s += input[i * f + k]; x[i] = s / f; }
    const duration = len / sr;

    // 2. STFT features
    const N = 1024, H = 256, fr = sr / H;
    const F = Math.max(1, Math.floor((len - N) / H) + 1);
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const hz = sr / N, bin = h => Math.max(1, Math.min(N / 2 - 1, Math.round(h / hz)));
    const bands = { kick: [bin(30), bin(95)], snare: [bin(1200), bin(4500)], hat: [bin(6500), bin(10500)] };
    const flux = { all: new Float32Array(F), kick: new Float32Array(F), snare: new Float32Array(F), hat: new Float32Array(F) };
    const low = new Float32Array(F), rms = new Float32Array(F), cent = new Float32Array(F);
    const re = new Float32Array(N), im = new Float32Array(N);
    let prev = new Float32Array(N / 2), cur = new Float32Array(N / 2);
    for (let t = 0; t < F; t++) {
      const o = t * H; let e = 0;
      for (let i = 0; i < N; i++) { const v = x[o + i]; e += v * v; re[i] = v * win[i]; im[i] = 0; }
      rms[t] = Math.sqrt(e / N);
      fft(re, im);
      let num = 0, den = 0, lo = 0;
      for (let k = 1; k < N / 2; k++) {
        const m = Math.hypot(re[k], im[k]);
        cur[k] = Math.log1p(100 * m);
        num += k * hz * m; den += m;
        if (k <= bands.kick[1]) lo += m;
      }
      cent[t] = den > 1e-6 ? num / den : 0; low[t] = lo;
      if (t > 0) for (const name in bands) {
        const [a, b] = bands[name]; let s = 0;
        for (let k = a; k <= b; k++) { const d = cur[k] - prev[k]; if (d > 0) s += d; }
        flux[name][t] = s / (b - a + 1);
      }
      if (t > 0) { let s = 0; for (let k = 1; k < N / 2; k++) { const d = cur[k] - prev[k]; if (d > 0) s += d; } flux.all[t] = s; }
      const sw = prev; prev = cur; cur = sw;
      if ((t & 2047) === 0) { onProgress(0.1 + 0.6 * t / F); await tick(); }
    }
    const frameTime = t => (t * H + N / 2) / sr;

    // 3. onset strength envelope (high-passed, unit std)
    // broadband flux + extra weight on the kick band: kicks sit on the beat far more often
    // than bass/open hats do, which keeps the tracker from locking onto off-beats
    const hp = a => { const m = movingMean(a, Math.round(fr * 0.5)), o = new Float32Array(F); let s2 = 0;
      for (let t = 0; t < F; t++) { o[t] = Math.max(0, a[t] - m[t]); s2 += o[t] * o[t]; }
      const sd = Math.sqrt(s2 / F) || 1; for (let t = 0; t < F; t++) o[t] /= sd; return o; };
    const envAll = hp(flux.all), envKick = hp(flux.kick), env = new Float32Array(F);
    for (let t = 0; t < F; t++) env[t] = (envAll[t] + 1.5 * envKick[t]) / 2.5;

    // 4. tempo: autocorrelation with a perceptual prior around 120 BPM
    const ac = lag => { let s = 0; for (let t = lag; t < F; t++) s += envAll[t] * envAll[t - lag]; return s / (F - lag); };
    const minLag = Math.floor(fr * 60 / 190), maxLag = Math.ceil(fr * 60 / 70);
    const acv = new Float32Array(maxLag * 2 + 2);
    for (let l = 1; l < acv.length; l++) acv[l] = ac(l);
    let best = minLag, bestS = -1;
    const score = l => { const bpm = 60 * fr / l, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.8, 2));
      return w * (acv[l] + 0.5 * acv[Math.min(acv.length - 1, 2 * l)] + 0.25 * acv[Math.round(l / 2)]); };
    for (let l = minLag; l <= maxLag; l++) { const s = score(l); if (s > bestS) { bestS = s; best = l; } }
    // parabolic refinement on the raw autocorrelation
    const a0 = acv[best - 1], a1 = acv[best], a2 = acv[best + 1], den = a0 - 2 * a1 + a2;
    const lag = best + (den < 0 ? 0.5 * (a0 - a2) / den : 0);
    let bpm = 60 * fr / lag;
    // fine tempo: comb-filter search ±4% in 0.05 BPM steps on the interpolated envelope.
    // integer lags are ~1.5% apart at 128 BPM, which is enough to drift half a beat per phrase.
    { const at = u => { const i = Math.floor(u), f2 = u - i; return i + 1 < F ? envAll[i] * (1 - f2) + envAll[i + 1] * f2 : 0; };
      let bb = bpm, bsc = -1;
      for (let cand = bpm * 0.96; cand <= bpm * 1.04; cand += 0.05) {
        const per = 60 * fr / cand;
        for (let ph = 0; ph < per; ph += 1) {
          let sc = 0; for (let u = ph; u < F - 1; u += per) sc += at(u);
          if (sc > bsc) { bsc = sc; bb = cand; }
        }
      }
      bpm = bb; }
    onProgress(0.75); await tick();

    // 5. beat tracking: dynamic programming (Ellis 2007)
    const P = 60 * fr / bpm, tight = 400;
    const dp = new Float32Array(F), back = new Int32Array(F).fill(-1);
    for (let t = 0; t < F; t++) {
      let bv = 0, bi = -1;
      for (let p = t - Math.round(2 * P); p <= t - Math.round(P / 2); p++) {
        if (p < 0) continue;
        const lr = Math.log((t - p) / P), v = dp[p] - tight * lr * lr;
        if (bi < 0 || v > bv) { bv = v; bi = p; }
      }
      dp[t] = env[t] + (bi >= 0 ? Math.max(0, bv) : 0); back[t] = bv > 0 ? bi : -1;
    }
    let end = F - 1, ev = -Infinity;
    for (let t = Math.max(0, F - Math.round(P)); t < F; t++) if (dp[t] > ev) { ev = dp[t]; end = t; }
    const beatFrames = [];
    for (let t = end; t >= 0; t = back[t]) beatFrames.push(t);
    beatFrames.reverse();
    // extend grid backwards into a quiet intro
    while (beatFrames.length && beatFrames[0] - P > -0.25 * P) beatFrames.unshift(Math.max(0, Math.round(beatFrames[0] - P)));
    const beats = beatFrames.map(frameTime);

    // 6. per-band onsets (adaptive threshold + local max + min gap)
    const onsets = [];
    const gap = { kick: 0.09, snare: 0.09, hat: 0.06 };
    for (const name of ['kick', 'snare', 'hat']) {
      const v = flux[name], norm = percentile(v, 0.985) || 1, mm = movingMean(v, Math.round(fr * 0.15));
      let last = -1;
      for (let t = 3; t < F - 3; t++) {
        const s = v[t];
        if (s < v[t - 1] || s < v[t - 2] || s < v[t - 3] || s < v[t + 1] || s < v[t + 2] || s < v[t + 3]) continue;
        if (s < mm[t] * 1.5 + 0.12 * norm) continue;
        const tt = frameTime(t);
        if (last >= 0 && tt - last < gap[name]) continue;
        last = tt; onsets.push({ t: r3(tt), band: name, strength: r3(clamp01(s / norm)) });
      }
    }
    onsets.sort((a, b) => a.t - b.t);
    onProgress(0.85); await tick();

    // 7. curves at 20 Hz
    const RATE = 20, nC = Math.ceil(duration * RATE);
    const eRaw = new Float32Array(nC), bRaw = new Float32Array(nC), cnt = new Float32Array(nC);
    for (let t = 0; t < F; t++) { const i = Math.min(nC - 1, Math.floor(frameTime(t) * RATE)); eRaw[i] += rms[t]; bRaw[i] += cent[t] * rms[t]; cnt[i] += rms[t] > 0 ? 1 : 0; }
    for (let i = 0; i < nC; i++) { const c = cnt[i] || 1; bRaw[i] = eRaw[i] > 1e-9 ? bRaw[i] / eRaw[i] : 0; eRaw[i] /= c; }
    const eNorm = percentile(eRaw, 0.95) || 1;
    const energy = [], bright = [];
    let es = 0, bs = 0;
    for (let i = 0; i < nC; i++) {
      es += (Math.pow(clamp01(eRaw[i] / eNorm), 0.8) - es) * 0.35; energy.push(r3(es));
      const b = bRaw[i] > 0 ? clamp01(Math.log2(bRaw[i] / 250) / Math.log2(6000 / 250)) : bs;
      bs += (b - bs) * 0.25; bright.push(r3(bs));
    }
    const eRawN = Array.from(eRaw, v => clamp01(v / eNorm)); // unsmoothed, for timing decisions
    const curveAt = (arr, t) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(t * RATE)))];
    const meanCurve = (arr, a, b) => { let s = 0, n = 0; for (let i = Math.max(0, Math.floor(a * RATE)); i < Math.min(arr.length, Math.ceil(b * RATE)); i++) { s += arr[i]; n++; } return n ? s / n : 0; };

    // 8. downbeats: phase where energy changes and kicks land
    const kickAt = new Float32Array(beats.length);
    for (const o of onsets) if (o.band === 'kick') {
      let bi = 0, bd = 1e9; // nearest beat (linear is fine, onsets are sorted)
      for (let i = Math.max(0, Math.floor((o.t - beats[0]) / (60 / bpm)) - 2); i < beats.length; i++) {
        const d = Math.abs(beats[i] - o.t); if (d < bd) { bd = d; bi = i; } else if (beats[i] > o.t) break;
      }
      if (bd < 0.07) kickAt[bi] += o.strength;
    }
    const spb = 60 / bpm;
    let phase = 0, phaseS = -Infinity;
    for (let p = 0; p < 4; p++) {
      let s = 0;
      for (let i = p; i < beats.length; i += 4) {
        const j = meanCurve(eRawN, beats[i], beats[i] + spb) - meanCurve(eRawN, beats[i] - spb, beats[i]);
        s += 4 * j * j;
        s += 0.15 * kickAt[i];
      }
      if (s > phaseS) { phaseS = s; phase = p; }
    }
    const downbeats = []; for (let i = phase; i < beats.length; i += 4) downbeats.push(beats[i]);
    if (!downbeats.length || downbeats[0] - 4 * spb > -0.05) { /* fine */ }

    // 9. sections: novelty between 4-bar phrases, boundaries on 4-bar grid
    const bars = downbeats.map((t, i) => {
      const e1 = i + 1 < downbeats.length ? downbeats[i + 1] : Math.min(duration, t + 4 * spb);
      let k = 0; for (let b = phase + 4 * i; b < phase + 4 * i + 4 && b < beats.length; b++) k += kickAt[b];
      return { t, end: e1, e: meanCurve(energy, t, e1), b: meanCurve(bright, t, e1), k: Math.min(1, k / 3) };
    });
    const nb = bars.length, feat = i => bars[i] ? [bars[i].e, bars[i].k * 0.6, bars[i].b * 0.4] : [0, 0, 0];
    const nov = new Float32Array(nb + 1);
    for (let i = 2; i < nb - 1; i++) {
      const A = [0, 0, 0], B = [0, 0, 0]; let na = 0, nbb = 0;
      for (let j = Math.max(0, i - 4); j < i; j++) { feat(j).forEach((v, q) => A[q] += v); na++; }
      for (let j = i; j < Math.min(nb, i + 4); j++) { feat(j).forEach((v, q) => B[q] += v); nbb++; }
      nov[i] = Math.hypot(A[0] / na - B[0] / nbb, A[1] / na - B[1] / nbb, A[2] / na - B[2] / nbb);
    }
    const cands = [];
    for (let i = 2; i < nb - 1; i++) cands.push(i);
    // prefer phrase grid (every 4 bars from the first downbeat), but allow off-grid strong peaks
    let g0 = 0, gS = -1;
    for (let g = 0; g < 4; g++) { let s = 0; for (let i = g; i < nb; i += 4) s += nov[i]; if (s > gS) { gS = s; g0 = g; } }
    const gridBonus = i => ((i - g0) % 4 === 0 ? 1 : 0.55);
    cands.sort((a, b) => nov[b] * gridBonus(b) - nov[a] * gridBonus(a));
    const cuts = [];
    for (const i of cands) {
      if (nov[i] * gridBonus(i) < 0.12) break;
      if (cuts.every(c => Math.abs(c - i) >= 4)) cuts.push(i);
    }
    cuts.sort((a, b) => a - b);
    const edges = [0, ...cuts.map(i => bars[i].t), duration];
    let secs = [];
    for (let i = 0; i < edges.length - 1; i++) {
      if (edges[i + 1] - edges[i] < 1) continue;
      secs.push({ start: r3(edges[i]), end: r3(edges[i + 1]), energy: r3(meanCurve(energy, edges[i], edges[i + 1])) });
    }
    const maxE = Math.max(...secs.map(s => s.energy), 1e-6);
    secs.forEach(s => s.level = s.energy / maxE);
    secs.forEach((s, i) => {
      const p = secs[i - 1], n = secs[i + 1];
      if (s.level >= 0.8 && (!p || p.level < s.level - 0.12 || p.type === 'drop')) s.type = 'drop';
      else if (i === 0 && s.level < 0.8) s.type = 'intro';
      else if (!n && s.level < 0.7) s.type = 'outro';
      else if (s.level < 0.6) s.type = 'break';
      else s.type = 'groove';
    });
    secs.forEach((s, i) => { const n = secs[i + 1]; if (n && n.type === 'drop' && s.type !== 'drop' && i > 0 && s.level >= 0.35) s.type = 'build'; });
    if (secs.length > 1 && secs[0].type !== 'drop' && secs[1].type === 'drop' && secs[0].level >= 0.5) secs[0].type = 'build';
    // merge neighbours of the same type
    const merged = [];
    for (const s of secs) {
      const m = merged[merged.length - 1];
      if (m && m.type === s.type) { m.energy = r3((m.energy * (m.end - m.start) + s.energy * (s.end - s.start)) / (s.end - m.start)); m.end = s.end; }
      else merged.push({ start: s.start, end: s.end, type: s.type, energy: s.energy });
    }

    // 10. drops: snap each drop section start to the beat with the biggest energy jump
    const drops = [];
    for (const s of merged) if (s.type === 'drop' && s.start > 0.5) {
      let bt = s.start, bj = -Infinity;
      for (const b of downbeats) {
        if (Math.abs(b - s.start) > 4.4 * spb) continue;
        const j = meanCurve(eRawN, b, b + spb) - meanCurve(eRawN, b - spb, b);
        if (j > bj) { bj = j; bt = b; }
      }
      const delta = bt - s.start; s.start = r3(bt);
      const i = merged.indexOf(s); if (i > 0) merged[i - 1].end = r3(bt);
      drops.push(r3(bt));
      void delta;
    }

    // 11. fingerprint: tempo + coarse energy/brightness contour, FNV-1a
    const fnv = (str, seed) => { let h = seed >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
    let sig = 'b' + Math.round(bpm) + 'd' + Math.round(duration / 4);
    for (let i = 0; i < 32; i++) { const t = (i + 0.5) * duration / 32; sig += Math.round(curveAt(energy, t) * 3) + '' + Math.round(curveAt(bright, t) * 3); }
    const h1 = fnv(sig, 2166136261), h2 = fnv(sig, 0x9747b28c);
    const hex = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'));
    const fingerprint = hex.slice(0, 4) + '-' + hex.slice(4, 8) + '-' + hex.slice(8, 12);

    onProgress(1);
    return {
      version: 1,
      duration: r3(duration),
      bpm: Math.round(bpm * 10) / 10,
      beats: beats.map(r3),
      downbeats: downbeats.map(r3),
      onsets,
      energy: { rate: RATE, values: energy },
      bright: { rate: RATE, values: bright },
      sections: merged,
      drops,
      fingerprint,
      title: opts.title || 'untitled',
      stats: { analyzeMs: Math.round((root.performance || Date).now() - t0), frames: F, onsets: onsets.length },
    };
  }

  // ---------- browser entry ----------
  let ctx = null;
  const audioCtx = () => ctx || (ctx = new (root.AudioContext || root.webkitAudioContext)());
  DROP.audioContext = audioCtx;

  DROP.analyze = async function (src, opts = {}) {
    const onProgress = opts.onProgress || (() => {});
    let buffer = src, title = opts.title;
    if (!(root.AudioBuffer && src instanceof root.AudioBuffer)) {
      if (root.File && src instanceof root.File) { title = title || src.name.replace(/\.[^.]+$/, ''); src = await src.arrayBuffer(); }
      onProgress(0.02);
      buffer = await audioCtx().decodeAudioData(src.slice ? src.slice(0) : src);
    }
    onProgress(0.08);
    const n = buffer.length, mono = new Float32Array(n);
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buffer.numberOfChannels; }
    const map = await analyzeSamples(mono, buffer.sampleRate, { onProgress, title });
    map.audioBuffer = buffer;
    return map;
  };
  DROP.analyzeSamples = analyzeSamples;

  // ---------- demo songs (original, synthesized in code) ----------
  function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296) * 2 - 1; }
  const midi = m => 440 * Math.pow(2, (m - 69) / 12);

  function renderDemo(id, sr = 44100) {
    const S = DEMOS[id]; if (!S) throw new Error('unknown demo ' + id);
    const spb = 60 / S.bpm, bar = 4 * spb, total = S.bars * bar + 1.5;
    const out = new Float32Array(Math.ceil(total * sr)), noise = rng(S.seed);
    const add = (t0, dur, fn) => { const a = Math.floor(t0 * sr), n = Math.min(out.length - a, Math.floor(dur * sr)); for (let i = 0; i < n; i++) out[a + i] += fn(i / sr); };
    const V = {
      kick(t, g = 1) { let ph = 0; add(t, 0.4, tt => { ph += 2 * Math.PI * (44 + 110 * Math.exp(-tt * 28)) / sr; return g * 0.95 * Math.sin(ph) * Math.exp(-tt * 7) + (tt < 0.004 ? g * 0.3 * noise() : 0); }); },
      snare(t, g = 1) { let p = 0; add(t, 0.25, tt => { const n = noise(), h = n - p; p = n; return g * (0.55 * h * Math.exp(-tt * 16) + 0.35 * Math.sin(2 * Math.PI * 190 * tt) * Math.exp(-tt * 30)); }); },
      hat(t, g = 1, open = false) { let p = 0, q = 0; add(t, open ? 0.22 : 0.06, tt => { const n = noise(), h = n - p; p = n; const hh = h - q; q = h; return g * 0.22 * hh * Math.exp(-tt * (open ? 14 : 70)); }); },
      bass(t, dur, m, g = 1, cut = 0.08) { const f = midi(m); let y = 0; add(t, dur, tt => { const saw = 2 * ((tt * f) % 1) - 1; y += cut * (saw - y); const env = Math.min(1, tt / 0.005) * Math.min(1, (dur - tt) / 0.03); return g * 0.5 * y * env; }); },
      lead(t, dur, m, g = 1) { const f = midi(m); let y = 0; add(t, dur, tt => { const s = ((tt * f) % 1 < 0.5 ? 1 : -1) * 0.5 + (2 * ((tt * f * 1.006) % 1) - 1) * 0.5; y += 0.25 * (s - y); return g * 0.16 * y * Math.min(1, tt / 0.004) * Math.exp(-tt * 3) * Math.min(1, (dur - tt) / 0.02); }); },
      pad(t, dur, notes, g = 1) { const fs = notes.map(midi); add(t, dur, tt => { let s = 0; for (const f of fs) s += Math.sin(2 * Math.PI * f * tt) + 0.3 * Math.sin(2 * Math.PI * f * 1.003 * tt); return g * 0.05 * s * Math.min(1, tt / 0.4) * Math.min(1, (dur - tt) / 0.4); }); },
      riser(t, dur, g = 1) { let y = 0; add(t, dur, tt => { const k = tt / dur, c = 0.02 + 0.5 * k * k; y += c * (noise() - y); return g * 0.35 * y * k * k; }); },
      crash(t, g = 1) { let p = 0; add(t, 1.6, tt => { const n = noise(), h = n - p; p = n; return g * 0.3 * h * Math.exp(-tt * 2.5); }); },
    };
    S.arrange(V, { spb, bar });
    let peak = 1e-9; for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * 1.2); peak = Math.max(peak, Math.abs(out[i])); }
    for (let i = 0; i < out.length; i++) out[i] *= 0.9 / peak;
    return out;
  }

  const DEMOS = {
    // 128 BPM four-on-the-floor. intro 8 | build 8 | DROP 8 | break 4 | DROP 8
    neon: {
      title: 'Neon Rinse', bpm: 128, bars: 36, seed: 7,
      expect: { drops: [16, 28] }, // in bars
      arrange(V, { spb, bar }) {
        const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
        const roots = [45, 41, 48, 43];
        for (let b = 0; b < 36; b++) {
          const t = b * bar, ch = prog[b % 4], r = roots[b % 4];
          const intro = b < 8, build = b >= 8 && b < 16, drop = (b >= 16 && b < 24) || b >= 28, brk = b >= 24 && b < 28;
          V.pad(t, bar, ch, drop ? 0.6 : 1);
          for (let s = 0; s < 8; s++) V.hat(t + s * spb / 2, intro ? 0.35 : brk ? 0.25 : s % 2 ? 0.9 : 0.5, drop && s % 2 === 1);
          if (build) { for (let q = 0; q < 4; q++) V.kick(t + q * spb, 0.55); V.lead(t, spb * 0.5, ch[2] + 12, 0.6); }
          if (build && b >= 14) for (let s = 0; s < (b === 15 ? 16 : 8); s++) V.snare(t + s * bar / (b === 15 ? 16 : 8), 0.25 + 0.5 * s / 16);
          if (b === 12 || b === 26) V.riser(t, (b === 12 ? 4 : 2) * bar);
          if (drop) {
            if (b === 16 || b === 28) V.crash(t);
            for (let q = 0; q < 4; q++) { V.kick(t + q * spb, 1); V.bass(t + q * spb + spb / 2, spb / 2 - 0.01, r, 1, 0.12); }
            V.snare(t + spb, 0.9); V.snare(t + 3 * spb, 0.9);
            for (let s = 0; s < 8; s++) V.lead(t + s * spb / 2, spb / 2 - 0.01, ch[s % 3] + 12 + (s > 5 ? 12 : 0), 1);
          }
          if (brk) V.lead(t, bar * 0.9, ch[0] + 12, 0.5);
        }
      },
    },
    // 100 BPM breakbeat. intro 4 | groove 8 | break 4 | DROP 8
    tide: {
      title: 'Undertow', bpm: 100, bars: 24, seed: 11,
      expect: { drops: [16] },
      arrange(V, { spb, bar }) {
        const prog = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]];
        const roots = [38, 34, 31, 33];
        for (let b = 0; b < 24; b++) {
          const t = b * bar, ch = prog[b % 4], r = roots[b % 4];
          const intro = b < 4, groove = b >= 4 && b < 12, brk = b >= 12 && b < 16, drop = b >= 16;
          V.pad(t, bar, ch, brk ? 1.3 : 0.8);
          if (!brk) for (let s = 0; s < 8; s++) V.hat(t + s * spb / 2 + (s % 2 ? 0.03 : 0), intro ? 0.3 : 0.7);
          if (groove || drop) {
            const g = drop ? 1 : 0.7;
            V.kick(t, g); V.kick(t + 1.5 * spb, g * 0.8); V.kick(t + 2.75 * spb, g * 0.7);
            V.snare(t + spb, g); V.snare(t + 3 * spb, g);
            V.bass(t, 1.4 * spb, r, g, 0.06); V.bass(t + 1.5 * spb, spb, r + 7, g, 0.06); V.bass(t + 2.75 * spb, 1.2 * spb, r + 12, g, 0.06);
          }
          if (brk) { V.lead(t, bar * 0.45, ch[2] + 12, 0.7); V.lead(t + bar / 2, bar * 0.45, ch[1] + 12, 0.7); if (b === 14) V.riser(t, 2 * bar); }
          if (drop) {
            if (b === 16) V.crash(t);
            for (let s = 0; s < 16; s++) V.hat(t + s * spb / 4, 0.4);
            for (let s = 0; s < 6; s++) V.lead(t + s * bar / 6, bar / 6 - 0.01, ch[s % 3] + 24, 1);
          }
        }
      },
    },
  };

  DROP.demos = Object.keys(DEMOS).map(id => ({ id, title: DEMOS[id].title, bpm: DEMOS[id].bpm, expect: DEMOS[id].expect }));
  DROP.renderDemo = renderDemo;
  // browser: returns an AudioBuffer ready for DROP.analyze and for playback
  DROP.loadDemo = function (id) {
    const ac = audioCtx(), data = renderDemo(id, ac.sampleRate);
    const buf = ac.createBuffer(2, data.length, ac.sampleRate);
    buf.copyToChannel(data, 0); buf.copyToChannel(data, 1);
    return buf;
  };
  DROP.analyzeDemo = async (id, opts = {}) => DROP.analyze(DROP.loadDemo(id), { ...opts, title: DEMOS[id].title });

  // ---------- fake map so game.js never has to wait on analysis ----------
  DROP.demoMap = function (bpm = 120, seconds = 90) {
    const spb = 60 / bpm, beats = [], downbeats = [], onsets = [];
    for (let i = 0, t = 0.5; t < seconds; i++, t += spb) {
      beats.push(r3(t)); if (i % 4 === 0) downbeats.push(r3(t));
      onsets.push({ t: r3(t), band: i % 2 ? 'snare' : 'kick', strength: i % 4 === 0 ? 1 : 0.7 });
      onsets.push({ t: r3(t + spb / 2), band: 'hat', strength: 0.4 });
    }
    const bar = 4 * spb, cut = [0, 8, 16, 24, 28, 36].map(b => r3(0.5 + b * bar)).filter(t => t < seconds);
    const types = ['intro', 'build', 'drop', 'break', 'drop'];
    const sections = cut.map((s, i) => ({ start: s, end: cut[i + 1] || seconds, type: types[i] || 'outro', energy: [0.3, 0.55, 1, 0.35, 1][i] || 0.3 }));
    sections[0].start = 0;
    const lvl = t => (sections.find(s => t >= s.start && t < s.end) || { energy: 0.3 }).energy;
    const energy = [], bright = [];
    for (let i = 0; i < seconds * 20; i++) { const t = i / 20; energy.push(r3(lvl(t))); bright.push(r3(0.5 + 0.35 * Math.sin(t * 0.7) * Math.sin(t * 0.23))); }
    return { version: 1, duration: seconds, bpm, beats, downbeats, onsets, energy: { rate: 20, values: energy }, bright: { rate: 20, values: bright },
      sections, drops: sections.filter((s, i) => s.type === 'drop' && i > 0).map(s => s.start), fingerprint: 'demo-' + bpm + '-' + seconds, title: 'demo map' };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DROP;
})();

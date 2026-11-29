// audio.js: SPIN CYCLE Web Audio synth cues. Round 2: Gemini. Round 3: Claude (master bus, mute, noise, boss stings, heartbeat).
(() => {
  const SC = window.SC;
  let audio, master, noiseBuf;
  let lastWallTime = -1;
  let heartT = 0;
  let muted = false;
  try { muted = window.localStorage && localStorage.getItem("spin.muted") === "1"; } catch (_) {}

  SC.audio = { get muted() { return muted; } };

  SC.on("gesture", () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audio) {
      audio = new AudioContext();
      // Everything goes through one gain + compressor, so stacked hits don't clip and mute is one knob.
      const comp = audio.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6;
      master = audio.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(comp); comp.connect(audio.destination);
      noiseBuf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    audio.resume().catch(() => {});
  });

  const live = () => audio && audio.state === "running" && !muted;

  function tone(from, to, duration, type = "triangle", volume = 0.07, delay = 0) {
    if (!live()) return;
    const start = audio.currentTime + delay;
    const end = start + duration;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, from), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), end);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(end);
  }

  // Filtered noise burst: the "crunch" layer under hits, dashes and boss moments.
  function noise(duration, volume = 0.05, freqFrom = 2400, freqTo = 400, delay = 0, q = 0.8) {
    if (!live()) return;
    const start = audio.currentTime + delay;
    const end = start + duration;
    const src = audio.createBufferSource();
    src.buffer = noiseBuf;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqFrom, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), end);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(start, Math.random() * 0.5);
    src.stop(end);
  }

  // M toggles mute in any state; ui.js shows the icon.
  SC.onTick(() => {
    if (!SC.input.pressed("KeyM")) return;
    muted = !muted;
    try { localStorage.setItem("spin.muted", muted ? "1" : "0"); } catch (_) {}
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.02);
  });

  // Low-hp heartbeat: one half-heart left = fast, one full heart = slow.
  SC.onUpdate((dt) => {
    const p = SC.player;
    if (!p || p.hp > 2 || p.hp <= 0) { heartT = 0; return; }
    heartT -= dt;
    if (heartT > 0) return;
    heartT = p.hp <= 1 ? 0.62 : 0.95;
    tone(78, 52, 0.11, "sine", 0.09);
    tone(70, 48, 0.12, "sine", 0.065, 0.16);
  });

  SC.on("shoot", () => tone(420, 180, 0.075, "triangle", 0.04));

  SC.on("dash", () => {
    tone(150, 440, 0.16, "triangle", 0.06);
    noise(0.14, 0.035, 900, 3200, 0, 1.4);
    SC.shake(0.12);
  });

  SC.on("hit", ({ target, killed }) => {
    const playerHit = target === SC.player;
    tone(playerHit ? 125 : 195, 55, killed ? 0.21 : 0.11, "square", 0.035);
    noise(killed ? 0.16 : 0.07, playerHit ? 0.09 : killed ? 0.07 : 0.035, playerHit ? 1200 : 3000, 300);
    if (playerHit) tone(330, 110, 0.18, "sawtooth", 0.03);
    SC.shake(playerHit ? 0.46 : killed ? 0.32 : 0.15);
    if (killed || playerHit) SC.hitstop(killed ? 0.065 : 0.04);
  });

  SC.on("bulletWall", () => {
    if (SC.time - lastWallTime < 0.05) return;
    lastWallTime = SC.time;
    tone(140, 75, 0.045, "triangle", 0.018);
  });

  SC.on("enemyAttack", ({ kind }) => {
    if (kind === "lunge" || kind === "charge") {
      tone(115, 230, 0.14, "sawtooth", 0.03);
    } else if (kind === "spark" || kind === "soap") {
      tone(620, 310, 0.08, "sine", 0.03);
    } else if (kind === "spin") {
      tone(90, 260, 0.5, "sawtooth", 0.025);
      noise(0.5, 0.03, 300, 1800, 0, 3);
    } else if (kind === "tumble") {
      noise(0.3, 0.06, 200, 90, 0, 1);
      tone(70, 45, 0.3, "square", 0.04);
    } else {
      tone(250, 90, 0.15, "square", 0.032);
    }
  });

  SC.on("pickup", ({ kind }) => {
    if (kind === "floorPortal") {
      [440, 554, 659, 880].forEach((p, i) => tone(p, p * 1.04, 0.16, "triangle", 0.055, i * 0.06));
      noise(0.6, 0.03, 400, 4000, 0, 2);
      return;
    }
    tone(590, 700, 0.09, "sine", 0.06);
    tone(kind === "heart" || kind === "shopHeart" ? 1047 : 880, 950, 0.13, "sine", 0.065, 0.06);
  });

  SC.on("upgradeTaken", () => {
    [523, 659, 784].forEach((p, i) => tone(p, p * 1.02, 0.14, "triangle", 0.06, i * 0.065));
    SC.shake(0.14);
  });

  // Boss entrance (ui.js freezes the sim and shows the title card): drum spin-up rumble, then a slam on the card.
  SC.on("bossIntro", ({ slamAt = 0.75 } = {}) => {
    tone(45, 140, slamAt, "sawtooth", 0.035);
    noise(slamAt, 0.05, 150, 1400, 0, 2.5);
    [0, 0.16, 0.3, 0.42, 0.52, 0.6, 0.66].forEach((d) => {
      if (d < slamAt) tone(70, 44, 0.12, "sine", 0.07, d);
    });
    noise(0.6, 0.14, 2200, 70, slamAt, 0.6);
    tone(58, 30, 0.9, "square", 0.08, slamAt);
    tone(98, 92, 1.1, "sawtooth", 0.035, slamAt + 0.05);
    [196, 207].forEach((p) => tone(p, p * 0.98, 1.0, "sawtooth", 0.018, slamAt + 0.05));
  });

  // Phase 2 sting: impact, falling growl, then a dissonant riser over the long windup.
  SC.on("bossPhase", () => {
    noise(0.5, 0.12, 1800, 90, 0, 0.7);
    tone(55, 32, 0.6, "square", 0.06);
    tone(160, 380, 0.28, "sawtooth", 0.05, 0.05);
    [220, 233, 311].forEach((p) => tone(p * 0.5, p, 1.0, "sawtooth", 0.022, 0.12));
    SC.hitstop(0.05);
  });

  SC.on("roomClear", ({ room }) => {
    if (room && room.kind !== "normal" && room.kind !== "boss") return;
    if (room && room.kind === "boss") {
      noise(0.7, 0.07, 3000, 120, 0, 0.6);
      [392, 494, 587, 784].forEach((p, i) => tone(p, p, 0.3, "triangle", 0.06, 0.15 + i * 0.1));
      return;
    }
    [392, 494, 587].forEach((pitch, i) => tone(pitch, pitch, 0.19, "triangle", 0.06, i * 0.075));
  });

  SC.on("playerDeath", () => {
    [260, 175, 95].forEach((p, i) => tone(p, p * 0.85, 0.22, "sawtooth", 0.045, i * 0.11));
    noise(0.8, 0.05, 1500, 100, 0.1);
  });

  SC.on("win", () => {
    [523, 659, 784, 1047].forEach((p, i) => tone(p, p, 0.22, "triangle", 0.065, i * 0.09));
    [523, 659, 784].forEach((p) => tone(p, p, 1.2, "sine", 0.03, 0.45));
  });
})();

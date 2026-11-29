// audio.js: SPIN CYCLE Web Audio synth cues. Round 2 owner: Gemini.
(() => {
  const SC = window.SC;
  let audio;
  let lastWallTime = -1;

  SC.on("gesture", () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audio) audio = new AudioContext();
    audio.resume().catch(() => {});
  });

  function tone(from, to, duration, type = "triangle", volume = 0.07, delay = 0) {
    if (!audio || audio.state !== "running") return;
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
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }

  SC.on("shoot", () => tone(420, 180, 0.075, "triangle", 0.04));

  SC.on("dash", () => {
    tone(150, 440, 0.16, "triangle", 0.06);
    SC.shake(0.12);
  });

  SC.on("hit", ({ target, killed }) => {
    const playerHit = target === SC.player;
    tone(playerHit ? 125 : 195, 55, killed ? 0.21 : 0.11, "square", 0.035);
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
    } else {
      tone(250, 90, 0.15, "square", 0.032);
    }
  });

  SC.on("pickup", ({ kind }) => {
    if (kind === "floorPortal") {
      [440, 554, 659, 880].forEach((p, i) => tone(p, p * 1.04, 0.16, "triangle", 0.055, i * 0.06));
      return;
    }
    tone(590, 700, 0.09, "sine", 0.06);
    tone(kind === "heart" || kind === "shopHeart" ? 1047 : 880, 950, 0.13, "sine", 0.065, 0.06);
  });

  SC.on("upgradeTaken", () => {
    [523, 659, 784].forEach((p, i) => tone(p, p * 1.02, 0.14, "triangle", 0.06, i * 0.065));
    SC.shake(0.14);
  });

  SC.on("bossPhase", () => {
    tone(160, 380, 0.28, "sawtooth", 0.05);
    tone(120, 65, 0.32, "square", 0.04, 0.06);
    SC.hitstop(0.05);
  });

  SC.on("roomClear", ({ room }) => {
    if (room && room.kind !== "normal" && room.kind !== "boss") return;
    [392, 494, 587].forEach((pitch, i) => tone(pitch, pitch, 0.19, "triangle", 0.06, i * 0.075));
  });

  SC.on("playerDeath", () => {
    [260, 175, 95].forEach((p, i) => tone(p, p * 0.85, 0.22, "sawtooth", 0.045, i * 0.11));
  });

  SC.on("win", () => {
    [523, 659, 784, 1047].forEach((p, i) => tone(p, p, 0.22, "triangle", 0.065, i * 0.09));
  });
})();

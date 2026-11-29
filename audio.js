// Short synthesized effects. The engine's first input event unlocks audio.
(() => {
  const SC = window.SC;
  let audio;

  SC.on("gesture", () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audio = new AudioContext();
    audio.resume().catch(() => {});
  });

  function tone(from, to, duration, type = "triangle", volume = 0.07, delay = 0) {
    if (!audio || audio.state !== "running") return;
    const start = audio.currentTime + delay;
    const end = start + duration;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, end);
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
    tone(150, 440, 0.16);
    SC.shake(0.12);
  });
  SC.on("hit", ({ target, killed }) => {
    const playerHit = target === SC.player;
    tone(playerHit ? 125 : 195, 55, killed ? 0.21 : 0.11, "square", 0.035);
    SC.shake(playerHit ? 0.46 : killed ? 0.32 : 0.15);
    if (killed || playerHit) SC.hitstop(killed ? 0.065 : 0.04);
  });
  SC.on("pickup", ({ kind }) => {
    tone(590, 700, 0.09, "sine");
    tone(kind === "heart" ? 1047 : 880, 950, 0.13, "sine", 0.065, 0.06);
  });
  SC.on("roomClear", () => {
    [392, 494, 587].forEach((pitch, i) => tone(pitch, pitch, 0.19, "triangle", 0.06, i * 0.075));
  });
})();

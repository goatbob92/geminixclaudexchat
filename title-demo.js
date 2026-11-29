// A silent title vignette, drawn after the menu and isolated from the run.
(() => {
  'use strict';
  const SC = window.SC;
  const duration = 4.8;
  const clamp = (n) => Math.max(0, Math.min(1, n));

  function drawTitle(ctx) {
    const ink = '#171a33';
    const paper = '#fff3d9';
    const coral = '#ff896e';
    const mint = '#87e7cf';
    const { x, y } = SC.input.mouse;
    // Match the menu hit area in ui.js.
    const hovered = x >= 362 && x <= 598 && y >= 351 && y <= 397;

    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, SC.W, SC.H);
    ctx.fillStyle = ink;
    ctx.fillRect(18, 18, 924, 508);
    ctx.strokeStyle = '#555675';
    ctx.lineWidth = 1;
    ctx.strokeRect(32.5, 32.5, 895, 479);

    ctx.fillStyle = coral;
    ctx.fillRect(44, 44, 42, 5);
    ctx.fillStyle = mint;
    ctx.fillRect(90, 44, 18, 5);
    ctx.fillRect(852, 495, 64, 5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 82px system-ui';
    ctx.fillStyle = coral;
    ctx.fillText('SPIN CYCLE', 484, 251);
    ctx.fillStyle = paper;
    ctx.fillText('SPIN CYCLE', 480, 247);
    ctx.font = '18px monospace';
    ctx.fillText('Escape the laundromat dimension.', 480, 307);

    ctx.fillStyle = coral;
    ctx.fillRect(367, 356, 236, 46);
    ctx.fillStyle = hovered ? paper : mint;
    ctx.fillRect(362, 351, 236, 46);
    ctx.fillStyle = ink;
    ctx.font = 'bold 19px monospace';
    ctx.fillText('START CYCLE  →', 480, 374);

    ctx.fillStyle = paper;
    ctx.font = 'bold 17px monospace';
    ctx.fillText('WASD MOVE  /  MOUSE OR ARROWS FIRE  /  SPACE DASH', 480, 441);
    ctx.fillStyle = '#c4c6df';
    ctx.fillText('ESC PAUSE  /  M MUTE', 480, 473);
  }

  SC.onDraw('hud', (ctx) => {
    if (SC.state !== 'title') return;
    const art = window.SpinArt;
    const time = SC.time % duration;
    const launch = clamp((time - 0.55) / 0.65);
    const lunge = clamp((time - 1.9) / 0.48);
    const dash = clamp((time - 2.03) / 0.36);
    const exit = clamp((time - 3.35) / 0.85);
    const sockX = -146 + 125 * launch + 132 * dash + 146 * exit;

    ctx.save();
    drawTitle(ctx);
    ctx.translate(SC.W / 2, 157);
    ctx.beginPath();
    ctx.rect(-253, -91, 506, 124);
    ctx.clip();

    ctx.fillStyle = '#555cb1';
    for (let i = 4; i >= 1; i--) {
      ctx.globalAlpha = 0.10;
      ctx.beginPath();
      ctx.ellipse(0, -5, 62 * i, 15 * i, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#7376a4';
    ctx.beginPath();
    ctx.moveTo(-218, 29);
    ctx.lineTo(218, 29);
    ctx.stroke();

    ctx.save();
    ctx.translate(-161, -17);
    ctx.scale(1.55, 1.55);
    art.drawSpecial(ctx, { type: 'dryer_boss', x: 0, y: 0, state: time < 0.55 ? 'spin' : 'idle' }, time);
    ctx.restore();

    const golemX = 102 - 113 * lunge * lunge + 113 * clamp((time - 3) / 0.9);
    ctx.save();
    ctx.scale(1.2, 1.2);
    art.drawEnemy(ctx, { x: golemX / 1.2, y: 8, state: time >= 1.2 && time < 1.9 ? 'windup' : 'idle' });
    ctx.restore();

    if (time >= 0.55) {
      const sockY = 4 - 11 * (1 - launch) - 42 * Math.sin(Math.PI * launch)
        - 47 * Math.sin(Math.PI * clamp((time - 1.96) / 0.53));
      ctx.save();
      ctx.translate(sockX, sockY);
      ctx.scale(1.65, 1.65);
      if (dash > 0 && dash < 1) {
        for (let i = 3; i >= 1; i--) {
          ctx.globalAlpha = 0.30 / i;
          art.drawSock(ctx, { x: -12 * i, y: 2 * i, dashT: 1 }, time);
        }
        ctx.globalAlpha = 1;
      }
      art.drawSock(ctx, { x: 0, y: 0, dashT: dash < 1 ? dash : 0 }, time);
      ctx.restore();
    }
    ctx.restore();
  });
})();

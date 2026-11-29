// A silent title vignette, drawn after the menu and isolated from the run.
(() => {
  'use strict';
  const SC = window.SC;
  const duration = 4.8;
  const clamp = (n) => Math.max(0, Math.min(1, n));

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
    ctx.translate(SC.W / 2, 156);
    ctx.fillStyle = '#171028';
    ctx.fillRect(-260, -96, 520, 132);
    ctx.beginPath();
    ctx.rect(-253, -91, 506, 124);
    ctx.clip();

    ctx.fillStyle = '#37264d';
    for (let i = 4; i >= 1; i--) {
      ctx.globalAlpha = 0.10;
      ctx.beginPath();
      ctx.ellipse(0, -5, 62 * i, 15 * i, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#514063';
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

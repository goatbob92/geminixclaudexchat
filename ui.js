// Menus and HUD use logical canvas coordinates.
(() => {
  const SC = window.SC;
  const cream = "#faf1d7";
  const mint = "#73e5cf";
  const muted = "#bdb2d7";
  const button = { x: 362, y: 351, w: 236, h: 46 };
  let clearedUntil = 0;
  SC.ui = {};

  SC.on("roomEnter", () => { clearedUntil = 0; });
  SC.on("roomClear", () => { clearedUntil = SC.time + 1.25; });

  function overButton() {
    const { x, y } = SC.input.mouse;
    return x >= button.x && x <= button.x + button.w &&
      y >= button.y && y <= button.y + button.h;
  }

  SC.onTick((dt, state) => {
    if (state !== "title" && state !== "dead" && state !== "win") return;
    if (SC.input.pressed("Enter") || SC.input.pressed("Space") ||
        (SC.input.mouse.pressed && overButton())) SC.newRun();
  });

  function label(ctx, value, x, y, font, color, align = "center") {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function hud(ctx) {
    const { player, run } = SC;
    ctx.fillStyle = "#151024ed";
    ctx.fillRect(36, 35, 190, 63);
    label(ctx, "HEALTH", 48, 51, "bold 10px monospace", muted, "left");
    label(ctx, "DASH", 214, 51, "bold 10px monospace", muted, "right");
    const segments = Math.ceil(player.maxHp);
    const step = Math.min(11, 84 / Math.max(1, segments));
    for (let i = 0; i < segments; i++) {
      ctx.fillStyle = i < player.hp ? "#f386a8" : "#443453";
      ctx.fillRect(48 + i * step + Math.floor(i / 2) * 2, 67, Math.max(1, step - 2), 12);
    }
    const charge = Math.max(0, Math.min(1, 1 - player.dashCdT / player.stats.dashCd));
    ctx.fillStyle = "#443453";
    ctx.fillRect(155, 67, 59, 12);
    ctx.fillStyle = mint;
    ctx.fillRect(155, 67, 59 * charge, 12);

    ctx.fillStyle = "#151024ed";
    ctx.fillRect(714, 35, 210, 40);
    label(ctx, `FLOOR ${run.floor}  /  LINT ${run.lint}`, 819, 55, "bold 14px monospace", cream);
    if (SC.time < clearedUntil) {
      label(ctx, "DOORS OPEN", SC.W / 2, 66, "bold 16px monospace", mint);
    }
  }

  function menu(ctx, state) {
    const title = state === "title";
    ctx.fillStyle = title ? "#171028" : "#100b1ce8";
    ctx.fillRect(0, 0, SC.W, SC.H);
    ctx.strokeStyle = "#453358";
    ctx.lineWidth = 2;
    ctx.strokeRect(58, 48, 844, 448);
    ctx.save();
    ctx.translate(SC.W / 2, 153);
    ctx.scale(2.6, 2.6);
    window.SpinArt.drawSock(ctx, { x: 0, y: 0 }, SC.time);
    ctx.restore();
    label(ctx, title ? "SPIN CYCLE" : state === "win" ? "SOCK FOUND" : "CYCLE ENDED",
      SC.W / 2, 239, "900 72px system-ui", cream);
    label(ctx, title ? "Escape the laundromat dimension." :
      `FLOOR ${SC.run.floor}   /   LINT ${SC.run.lint}   /   KILLS ${SC.run.kills}`,
      SC.W / 2, 297, "16px monospace", muted);
    ctx.fillStyle = overButton() ? cream : mint;
    ctx.fillRect(button.x, button.y, button.w, button.h);
    label(ctx, title ? "START CYCLE" : "RUN IT BACK", SC.W / 2, 374, "bold 16px monospace", "#171028");
    label(ctx, "WASD MOVE   ·   MOUSE / ARROWS FIRE   ·   SPACE DASH   ·   ESC PAUSE",
      SC.W / 2, 441, "13px monospace", muted);
  }

  SC.onDraw("hud", (ctx) => {
    ctx.save();
    const { state } = SC;
    if (state === "title" || state === "dead" || state === "win") menu(ctx, state);
    else if (SC.player) {
      hud(ctx);
      if (state === "paused") {
        ctx.fillStyle = "#100b1cd9";
        ctx.fillRect(0, 0, SC.W, SC.H);
        label(ctx, "PAUSED", SC.W / 2, 240, "900 64px system-ui", cream);
        label(ctx, "ESC / P TO RESUME", SC.W / 2, 303, "16px monospace", mint);
      }
    }
    ctx.restore();
  });
})();

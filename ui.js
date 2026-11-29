// ui.js: SPIN CYCLE HUD, minimap, event banners, and menus. Round 2: Gemini. Round 3: Claude.
(() => {
  const SC = window.SC;
  const cream = "#faf1d7";
  const mint = "#73e5cf";
  const coral = "#ff5c7a";
  const gold = "#ffd166";
  const muted = "#bdb2d7";
  const button = { x: 362, y: 351, w: 236, h: 46 };

  let visited = new Set();
  let lastFloor = 0;
  let banner = { text: "", color: mint, until: 0 };

  SC.ui = {};

  function showBanner(text, color = mint, duration = 1.6) {
    banner = { text, color, until: SC.time + duration };
  }

  SC.on("runStart", () => {
    visited = new Set();
    lastFloor = SC.run ? SC.run.floor : 1;
    banner.until = 0;
  });

  SC.on("roomEnter", ({ room, hostile }) => {
    if (SC.run && SC.run.floor !== lastFloor) {
      visited = new Set();
      lastFloor = SC.run.floor;
    }
    const key = SC.run && (SC.run.currentKey || (SC.run.pos && `${SC.run.pos.x},${SC.run.pos.y}`));
    if (key) visited.add(key);
    if (!room) return;
    if (room.kind === "shop") showBanner("LAUNDROMAT SHOP", gold, 1.8);
    else if (room.kind === "treasure") showBanner("LOST & FOUND", mint, 1.8);
    else if (room.kind === "boss" && hostile) startBossIntro();
    else banner.until = 0;
  });

  // Boss entrance: the sim freezes (hitstop keeps rendering), letterbox bars slide in,
  // the title card slams down with a white flash, then everything clears and the fight starts.
  const INTRO = 2.1, SLAM = 0.75;
  let intro = null;
  function startBossIntro() {
    banner.until = 0;
    intro = { t: 0, floor: SC.run ? SC.run.floor : 1 };
    if (SC.hitstop) SC.hitstop(INTRO);
    SC.emit("bossIntro", { floor: intro.floor, slamAt: SLAM, length: INTRO });
  }
  SC.on("runStart", () => { intro = null; });
  // Count intro time only while playing, so pausing mid-intro keeps it in sync with the hitstop.
  SC.onTick((dt, state) => { if (intro && state === "play") intro.t += dt; });

  function drawBossIntro(ctx) {
    if (!intro) return;
    const t = intro.t;
    if (t >= INTRO) { intro = null; return; }
    const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
    const fadeOut = t > INTRO - 0.35 ? (INTRO - t) / 0.35 : 1;

    // Darken the room, with a pulsing glow where the drum sits.
    ctx.fillStyle = `rgba(10,6,20,${(0.62 * ease(t / 0.4) * fadeOut).toFixed(3)})`;
    ctx.fillRect(0, 0, SC.W, SC.H);

    // Letterbox bars.
    const bar = 70 * ease(t / 0.35) * fadeOut;
    ctx.fillStyle = "#07040e";
    ctx.fillRect(0, 0, SC.W, bar);
    ctx.fillRect(0, SC.H - bar, SC.W, bar);

    if (t < SLAM) {
      // Before the slam: a growing "spin" ring at the center, like the drum winding up.
      const k = t / SLAM;
      ctx.save();
      ctx.translate(SC.W / 2, SC.H / 2);
      ctx.rotate(t * 14 * k);
      ctx.strokeStyle = `rgba(255,156,66,${(0.25 + 0.6 * k).toFixed(3)})`;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 30 + 60 * k, i * 2.09, i * 2.09 + 1.2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // The slam: card scales down from 2.4x to 1x over 0.14s, white flash fades over 0.25s.
    const s = t - SLAM;
    const scale = 1 + 1.4 * Math.max(0, 1 - s / 0.14);
    const flash = Math.max(0, 1 - s / 0.25);
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,241,215,${(0.55 * flash).toFixed(3)})`;
      ctx.fillRect(0, 0, SC.W, SC.H);
    }
    const jx = flash > 0 ? (Math.random() * 2 - 1) * 8 * flash : 0;
    const jy = flash > 0 ? (Math.random() * 2 - 1) * 8 * flash : 0;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fadeOut);
    ctx.translate(SC.W / 2 + jx, SC.H / 2 - 10 + jy);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#151024f2";
    ctx.fillRect(-250, -58, 500, 116);
    ctx.fillStyle = coral;
    ctx.fillRect(-250, -58, 500, 4);
    ctx.fillRect(-250, 54, 500, 4);
    label(ctx, intro.floor >= 2 ? "THE DRYER, AGAIN" : "THE DRYER", 0, -12, "900 54px system-ui", cream);
    label(ctx, intro.floor >= 2 ? "EXTRA HOT  ·  NO LINT TRAP" : "FINAL SPIN  ·  TUMBLE DRY HIGH",
      0, 34, "bold 14px monospace", gold);
    ctx.restore();
  }

  SC.on("roomClear", ({ room }) => {
    if (room && room.kind === "normal") showBanner("DOORS OPEN", mint, 1.25);
  });

  SC.on("upgradeTaken", ({ label }) => {
    showBanner(`UPGRADE: ${label}`, gold, 1.9);
  });

  SC.on("bossPhase", ({ phase }) => {
    showBanner(`HIGH HEAT — PHASE ${phase}!`, coral, 2.0);
  });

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

  function formatTime(sec = 0) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, "0")}`;
  }

  function roundPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function drawTagCard(ctx, x, y, w, h, r = 10, border = "#433262", bg = "#110c20e8", stitch = true) {
    roundPath(ctx, x, y + 2, w, h, r);
    ctx.fillStyle = "rgba(6,4,12,0.55)";
    ctx.fill();
    roundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = border;
    ctx.stroke();
    if (stitch) {
      roundPath(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3));
      if (ctx.setLineDash) ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(189,178,215,0.16)";
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    }
  }

  function drawMinimap(ctx, run) {
    if (!run || !run.map || !run.pos) return;
    const box = { x: 816, y: 42, w: 128, h: 72 };
    drawTagCard(ctx, box.x, box.y, box.w, box.h, 10, "#3b2c57", "#110c20d4", false);

    const cellW = 15, cellH = 10, gap = 5;
    const stepX = cellW + gap, stepY = cellH + gap;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    const visible = new Set(visited);
    for (const key of visited) {
      const n = run.map[key];
      if (!n || !n.exits) continue;
      if (n.exits.N) visible.add(`${n.x},${n.y - 1}`);
      if (n.exits.S) visible.add(`${n.x},${n.y + 1}`);
      if (n.exits.E) visible.add(`${n.x + 1},${n.y}`);
      if (n.exits.W) visible.add(`${n.x - 1},${n.y}`);
    }

    // Draw subtle hallway connectors between visible adjacent rooms.
    ctx.fillStyle = "#4b3b6a";
    for (const key of visible) {
      const n = run.map[key];
      if (!n || !n.exits) continue;
      const dx = n.x - run.pos.x, dy = n.y - run.pos.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) continue;
      const rx = Math.round(cx + dx * stepX);
      const ry = Math.round(cy + dy * stepY);
      if (n.exits.E && visible.has(`${n.x + 1},${n.y}`)) {
        ctx.fillRect(rx + cellW / 2, ry - 1, gap, 2);
      }
      if (n.exits.S && visible.has(`${n.x},${n.y + 1}`)) {
        ctx.fillRect(rx - 1, ry + cellH / 2, 2, gap);
      }
    }

    for (const key of visible) {
      const n = run.map[key];
      if (!n) continue;
      const dx = n.x - run.pos.x;
      const dy = n.y - run.pos.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) continue;
      const rx = Math.round(cx + dx * stepX - cellW / 2);
      const ry = Math.round(cy + dy * stepY - cellH / 2);
      const isCurr = dx === 0 && dy === 0;
      const seen = visited.has(key) || n.cleared;

      roundPath(ctx, rx, ry, cellW, cellH, 2.5);
      ctx.fillStyle = isCurr ? "#3c2f60" : seen ? "#261d40" : "#181229";
      ctx.fill();
      ctx.strokeStyle = isCurr ? mint : seen ? "#6d5994" : "#3a2e52";
      ctx.lineWidth = isCurr ? 1.5 : 1;
      ctx.stroke();

      if (n.kind === "boss") label(ctx, "B", rx + cellW / 2, ry + cellH / 2 + 0.5, "bold 8px monospace", coral);
      else if (n.kind === "shop") label(ctx, "$", rx + cellW / 2, ry + cellH / 2 + 0.5, "bold 8px monospace", gold);
      else if (n.kind === "treasure") label(ctx, "+", rx + cellW / 2, ry + cellH / 2 + 0.5, "bold 9px monospace", mint);
      else if (isCurr) {
        ctx.fillStyle = cream;
        ctx.fillRect(rx + cellW / 2 - 2, ry + cellH / 2 - 2, 4, 4);
      }
    }
  }

  function drawBossBar(ctx) {
    if (!SC.query) return;
    const boss = SC.query("enemy").find((e) => !e.dead && (e.type === "dryer_boss" || e.type === "dryerBoss"));
    if (!boss) return;
    const w = 340, h = 11;
    const x = (SC.W - w) / 2, y = SC.H - 28;
    const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    const p2 = boss.phase === 2;
    drawTagCard(ctx, x - 14, y - 22, w + 28, h + 30, 10, p2 ? "#9e3b56" : "#4b3869", "#110c20eb", false);
    label(ctx, p2 ? "THE DRYER — HIGH HEAT" : "THE DRYER", SC.W / 2, y - 10, "bold 10px monospace", p2 ? coral : cream);
    roundPath(ctx, x, y, w, h, 5.5);
    ctx.fillStyle = "#2b1e40";
    ctx.fill();
    if (ratio > 0) {
      const fillW = Math.max(8, (w - 4) * ratio);
      roundPath(ctx, x + 2, y + 2, fillW, h - 4, 4);
      ctx.fillStyle = p2 ? coral : "#ff9c42";
      ctx.fill();
      ctx.fillStyle = "rgba(255,245,225,0.28)";
      ctx.fillRect(x + 4, y + 3, Math.max(0, fillW - 4), 2);
    }
  }

  function hud(ctx) {
    const { player, run } = SC;
    // Top-left stitched status tag: HP + Dash charge, compact enough to stay clear of the floor.
    drawTagCard(ctx, 16, 5, 240, 42, 10);
    const lowHp = player.hp <= 2;
    const pulse = lowHp ? 0.55 + 0.45 * Math.sin(SC.time * 9) : 1;
    label(ctx, "HP", 28, 17, "bold 9px monospace", lowHp ? coral : muted, "left");
    const charge = Math.max(0, Math.min(1, 1 - player.dashCdT / Math.max(0.01, player.stats.dashCd)));
    label(ctx, charge >= 1 ? "DASH READY" : "DASH", 244, 17, "bold 9px monospace", charge >= 1 ? mint : muted, "right");

    const segments = Math.ceil(player.maxHp);
    const step = Math.min(11, 108 / Math.max(1, segments));
    for (let i = 0; i < segments; i++) {
      const hx = 28 + i * step + Math.floor(i / 2) * 3;
      const hw = Math.max(2, step - 2);
      const filled = i < player.hp;
      roundPath(ctx, hx, 26, hw, 12, 2.5);
      ctx.fillStyle = filled ? (lowHp ? `rgba(255,92,122,${pulse.toFixed(2)})` : coral) : "#2f2245";
      ctx.fill();
      if (filled) {
        ctx.fillStyle = "rgba(255,241,215,0.35)";
        ctx.fillRect(hx + 1, 27, Math.max(1, hw - 2), 2);
      }
    }

    roundPath(ctx, 168, 27, 76, 10, 5);
    ctx.fillStyle = "#2f2245";
    ctx.fill();
    if (charge > 0) {
      const cw = Math.max(6, 76 * charge);
      roundPath(ctx, 168, 27, cw, 10, 5);
      ctx.fillStyle = charge >= 1 ? mint : "#4ea59a";
      ctx.fill();
      if (charge >= 1) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(172, 29, cw - 8, 2);
      }
    }

    // Top-right floor + lint pill.
    drawTagCard(ctx, 744, 5, 200, 32, 10);
    label(ctx, `FLOOR ${run.floor}`, 758, 21, "bold 11px monospace", muted, "left");
    ctx.beginPath();
    ctx.arc(854, 21, 5, 0, Math.PI * 2);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(852.5, 19.5, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = cream;
    ctx.fill();
    label(ctx, `LINT ${run.lint}`, 930, 21, "bold 12px monospace", cream, "right");

    drawMinimap(ctx, run);
    drawBossBar(ctx);

    if (SC.time < banner.until && banner.text) {
      drawTagCard(ctx, SC.W / 2 - 146, 48, 292, 32, 12, banner.color, "#110c20ea", true);
      label(ctx, banner.text, SC.W / 2, 64, "bold 13px monospace", banner.color);
    }
  }

  // Laundromat floor: big low-contrast checker tiles drifting slowly, like the room is on spin.
  function menuBackdrop(ctx, title) {
    ctx.fillStyle = title ? "#171028" : "#100b1ce8";
    ctx.fillRect(0, 0, SC.W, SC.H);
    const s = 48, off = (SC.time * 9) % (s * 2);
    ctx.fillStyle = title ? "#1d1433" : "#1d143366";
    for (let y = -s * 2; y < SC.H + s; y += s) {
      for (let x = -s * 2; x < SC.W + s; x += s) {
        if (((x + y) / s) % 2 === 0) ctx.fillRect(x + off, y + off, s, s);
      }
    }
    const g = ctx.createRadialGradient(SC.W / 2, SC.H / 2, 120, SC.W / 2, SC.H / 2, SC.W * 0.6);
    if (g && g.addColorStop) {
      g.addColorStop(0, "rgba(16,11,28,0)");
      g.addColorStop(1, "rgba(8,6,14,0.85)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SC.W, SC.H);
    }
  }

  // The frame is a sock seam: rounded corners, dashed stitching that slowly crawls.
  function stitchedFrame(ctx) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(58, 48, 844, 448, 26); else ctx.rect(58, 48, 844, 448);
    ctx.strokeStyle = "#2e2343";
    ctx.lineWidth = 8;
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -SC.time * 12;
    ctx.strokeStyle = "#5d4a7c";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);
  }

  // Wordmark: each letter tumbles a little on its own phase, with a misprinted
  // coral/mint offset behind it, like a cheap laundromat sticker.
  function wordmark(ctx, text, y) {
    ctx.font = "900 72px system-ui";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const widths = [...text].map((ch) => (ctx.measureText(ch).width || 40) - 1);
    let x = SC.W / 2 - widths.reduce((a, b) => a + b, 0) / 2;
    [...text].forEach((ch, i) => {
      const w = widths[i];
      const t = SC.time * 2.2 + i * 0.55;
      ctx.save();
      ctx.translate(x + w / 2, y + Math.sin(t) * 3);
      ctx.rotate(Math.sin(t * 0.8) * 0.045);
      ctx.fillStyle = coral; ctx.fillText(ch, 5, 5);
      ctx.fillStyle = mint; ctx.fillText(ch, -3, 2);
      ctx.fillStyle = cream; ctx.fillText(ch, 0, 0);
      ctx.restore();
      x += w;
    });
  }

  // Chunky pill button that sits on a dark base and pushes down when hovered.
  function pillButton(ctx, text) {
    const hover = overButton();
    const lift = hover ? 2 : 6;
    const { x, y, w, h } = button;
    const pill = (dy) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y + dy, w, h, h / 2); else ctx.rect(x, y + dy, w, h);
    };
    pill(6); ctx.fillStyle = "#0b0814"; ctx.fill();
    pill(6 - lift); ctx.fillStyle = hover ? cream : mint; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#0b0814"; ctx.stroke();
    label(ctx, "▶  " + text, SC.W / 2, y + h / 2 + 6 - lift, "bold 16px monospace", "#171028");
  }

  function menu(ctx, state) {
    const title = state === "title";
    menuBackdrop(ctx, title);
    stitchedFrame(ctx);
    if (title && SC.drawTitleDemo) {
      SC.drawTitleDemo(ctx);
    } else {
      ctx.save();
      ctx.translate(SC.W / 2, 153);
      ctx.scale(2.6, 2.6);
      if (window.SpinArt && window.SpinArt.drawSock) {
        window.SpinArt.drawSock(ctx, { x: 0, y: 0 }, SC.time);
      }
      ctx.restore();
    }
    wordmark(ctx, title ? "SPIN CYCLE" : state === "win" ? "SOCK FOUND" : "CYCLE ENDED", 239);
    label(ctx, title ? "Escape the laundromat dimension." :
      `FLOOR ${SC.run.floor}   /   LINT ${SC.run.lint}   /   KILLS ${SC.run.kills}   /   TIME ${formatTime(SC.run.time)}`,
      SC.W / 2, 297, "16px monospace", muted);
    pillButton(ctx, title ? "START CYCLE" : "RUN IT BACK");
    label(ctx, "WASD MOVE   ·   MOUSE / ARROWS FIRE   ·   SPACE DASH   ·   ESC PAUSE   ·   M MUTE",
      SC.W / 2, 430, "13px monospace", muted);
    if (title) {
      label(ctx, "READ THE TELLS:  AMBER EYES = LUNGE   ·   GLOW = SPARKS   ·   TREAD STOPS = CHARGE",
        SC.W / 2, 458, "11px monospace", "#8f83ab");
      label(ctx, "Clear rooms to open doors. Spend lint at the $ shop. The Dryer waits behind the B.",
        SC.W / 2, 476, "11px monospace", "#8f83ab");
    } else if (state === "dead") {
      label(ctx, "TIP: " + tips[tipIdx], SC.W / 2, 466, "12px monospace", gold);
    }
  }

  const tips = [
    "Dashing makes you briefly invulnerable. Dash through bullets, not away.",
    "Enemies freeze for a beat when you hit them. Keep firing.",
    "The Dryer glows before every pattern. Move on the glow, not the bullets.",
    "Shops don't restock. Pick the upgrade over the heart when you're healthy.",
    "Escalators turn onto your row or column. Don't stand in line.",
  ];
  let tipIdx = 0;
  SC.on("gameOver", () => { tipIdx = Math.floor(Math.random() * tips.length); });

  // Low hp: a pulsing red edge so you notice before the last hit, not after.
  function lowHpVignette(ctx) {
    const p = SC.player;
    if (!p || p.hp > 2 || p.hp <= 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(SC.time * (p.hp <= 1 ? 9 : 5.5));
    const a = (p.hp <= 1 ? 0.34 : 0.2) * (0.55 + 0.45 * pulse);
    const g = ctx.createRadialGradient(SC.W / 2, SC.H / 2, SC.H * 0.35, SC.W / 2, SC.H / 2, SC.W * 0.62);
    if (!g || !g.addColorStop) return; // headless stub canvas
    g.addColorStop(0, "rgba(255,92,122,0)");
    g.addColorStop(1, `rgba(255,92,122,${a.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SC.W, SC.H);
  }

  function muteIcon(ctx) {
    if (!SC.audio || !SC.audio.muted) return;
    label(ctx, "MUTED (M)", SC.W - 36, SC.H - 20, "bold 10px monospace", muted, "right");
  }

  SC.onDraw("hud", (ctx) => {
    ctx.save();
    const { state } = SC;
    if (state === "title" || state === "dead" || state === "win") menu(ctx, state);
    else if (SC.player) {
      lowHpVignette(ctx);
      hud(ctx);
      drawBossIntro(ctx);
      if (state === "paused") {
        ctx.fillStyle = "#100b1cd9";
        ctx.fillRect(0, 0, SC.W, SC.H);
        label(ctx, "PAUSED", SC.W / 2, 212, "900 64px system-ui", cream);
        label(ctx, "ESC / P TO RESUME", SC.W / 2, 268, "16px monospace", mint);
        const s = SC.player.stats;
        label(ctx,
          `DMG ${s.damage}   ·   SHOTS ${s.multishot}   ·   RATE ${s.fireRate.toFixed(1)}/s   ·   SPD ${Math.round(s.speed)}`,
          SC.W / 2, 314, "14px monospace", muted);
        label(ctx,
          `ROOMS ${SC.run.roomsVisited}   ·   KILLS ${SC.run.kills}   ·   TIME ${formatTime(SC.run.time)}`,
          SC.W / 2, 342, "13px monospace", muted);
      }
    }
    muteIcon(ctx);
    ctx.restore();
  });
})();

// art.js: SPIN CYCLE sprites, laundromat tiles, bullets, pickups, and FX particles. Round 2 owner: Gemini.
(() => {
  'use strict';
  const SC = window.SC;
  const { T, TILE } = SC;
  const ink = '#16142b';

  function shape(ctx, color, points) {
    ctx.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }

  function oval(ctx, color, x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function tileHash(tx, ty, seed) {
    let h = (tx * 374761393 + ty * 668265263 + seed * 1442695041) | 0;
    h = ((h ^ (h >> 13)) * 1274126177) | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }

  function idSeed(id) {
    let s = 0;
    const str = String(id || '');
    for (let i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) | 0;
    return s;
  }

  // ---------------------------------------------------------------- Sprites (Round 1 base + polish)
  function drawSock(ctx, player, time = 0) {
    ctx.save();
    ctx.translate(player.x, player.y);
    oval(ctx, '#17132c66', 0, 11, 13, 4);
    const dashing = (player.dashT || 0) > 0;
    ctx.save();
    ctx.scale(Math.cos(player.facing ?? 0) < 0 ? -1 : 1, 1);
    ctx.translate(0, dashing ? -1 : Math.sin(time * 8) * 1.2);
    if (dashing) ctx.scale(1.15, 0.88);
    ctx.strokeStyle = dashing ? '#a9fff0' : ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    shape(ctx, '#faf1d7', [
      [-8, -14], [4, -14], [4, -2], [12, 0], [14, 5],
      [10, 10], [-3, 10], [-8, 6],
    ]);
    ctx.fillStyle = '#34c7be';
    ctx.fillRect(-7, -11, 10, 4);
    oval(ctx, '#ef769a', 9, 5, 4, 3);
    oval(ctx, ink, 0, -3, 1.2, 1.7);
    ctx.restore();

    if (player.aim != null) {
      const dist = (player.r || 11) + 8;
      const ax = Math.cos(player.aim) * dist;
      const ay = Math.sin(player.aim) * dist;
      ctx.fillStyle = '#9ff0ff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemy(ctx, entity) {
    ctx.save();
    ctx.translate(entity.x, entity.y);
    oval(ctx, '#17132c66', 0, 16, 21, 6);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    const windingUp = entity.state === 'windup';
    const body = entity.flash > 0 || entity.state === 'hit' ? '#fff2de' : '#a194c8';
    shape(ctx, body, [
      [-22, 9], [-25, 1], [-19, -4], [-17, -11], [-10, -12],
      [-6, -18], [2, -15], [9, -18], [14, -12], [19, -10],
      [20, -4], [25, 0], [22, 10], [15, 15], [6, 13],
      [-1, 17], [-9, 13], [-17, 15],
    ]);
    oval(ctx, ink, 0, -2, 12, 7);
    const eyes = windingUp ? '#ffb25d' : '#a9fff0';
    oval(ctx, eyes, -5, -2, 2, windingUp ? 3 : 2);
    oval(ctx, eyes, 5, -2, 2, windingUp ? 3 : 2);
    ctx.strokeStyle = '#6a578c';
    ctx.beginPath();
    ctx.moveTo(-16, 3);
    ctx.quadraticCurveTo(-20, 4, -17, 8);
    ctx.moveTo(14, -9);
    ctx.quadraticCurveTo(18, -7, 16, -4);
    ctx.stroke();
    ctx.restore();
  }

  function drawDryerSheet(ctx, entity, time) {
    ctx.save();
    ctx.translate(entity.x, entity.y);
    oval(ctx, '#17132c66', 0, 15, 13, 4);
    ctx.translate(0, -3 + Math.sin(time * 10 + (entity.phase ?? 0)) * 3);
    ctx.scale(Math.cos(entity.facing ?? 0) < 0 ? -1 : 1, 1);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    const flutter = Math.sin(time * 15) * 4;
    const charging = entity.state === 'windup';
    const fabric = entity.flash > 0 || entity.state === 'hit' ? '#fffaf1' : '#e1e7ff';
    shape(ctx, fabric, [
      [-17, -6], [-6, -13], [10, -10], [17, -2], [12, 8],
      [4, 6], [-3, 11], [-11, 6 + flutter], [-16, 9 + flutter],
    ]);
    oval(ctx, ink, 7, -2, 8, 5);
    const glow = charging ? '#ffce63' : '#67e6dc';
    oval(ctx, glow, 5, -2, 1.5, 2);
    oval(ctx, glow, 11, -2, 1.5, 2);
    if (charging) {
      shape(ctx, glow, [[15, -16], [20, -16], [18, -11], [22, -11], [15, -5], [17, -11], [13, -11]]);
    }
    ctx.restore();
  }

  function drawEscalator(ctx, entity, time) {
    ctx.save();
    ctx.translate(entity.x, entity.y);
    oval(ctx, '#17132c66', 0, 16, 20, 5);
    const charging = entity.state === 'windup';
    const attacking = entity.state === 'attack';
    const heading = charging || attacking ? entity.chargeAngle : entity.facing;
    ctx.rotate(heading ?? 0);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    const casing = entity.flash > 0 || entity.state === 'hit' ? '#fff2de' : '#e57f59';
    shape(ctx, casing, [[-19, -12], [13, -12], [19, -7], [19, 7], [13, 12], [-19, 12]]);
    ctx.fillStyle = ink;
    ctx.fillRect(-15, -7, 29, 14);
    ctx.fillStyle = '#666481';
    const speed = attacking ? 42 : entity.state === 'chase' ? 15 : 0;
    const offset = (time * speed) % 5;
    for (let x = -14; x < 11; x += 5) ctx.fillRect(x + offset, -6, 1, 12);
    const lamp = charging ? '#fff08b' : '#ffb76b';
    oval(ctx, lamp, 13, -9, 2.5, 1.5);
    oval(ctx, lamp, 13, 9, 2.5, 1.5);
    ctx.restore();
  }

  function drawPod(ctx, entity, time) {
    const charging = entity.state === 'windup';
    oval(ctx, '#17132c66', 0, 13, 17, 5);
    ctx.rotate(Math.sin(time * 7) * 0.14);
    shape(ctx, entity.flash > 0 ? '#ffffff' : '#cfecfa', [
      [-17, -9], [-5, -16], [11, -14], [17, -6], [16, 8],
      [7, 14], [-11, 13], [-17, 5],
    ]);
    oval(ctx, '#7664d2', -6, -1, 8, 10);
    oval(ctx, charging ? '#ffcc69' : '#32cbb4', 6, 1, 8, 9);
    oval(ctx, ink, -4, -1, 2, 3);
    oval(ctx, ink, 5, -1, 2, 3);
    if (charging) {
      oval(ctx, '#fff3b0', -10, -15, 3, 3);
      oval(ctx, '#fff3b0', 9, -18, 4, 4);
    }
  }

  function drawDryer(ctx, entity, time) {
    const enraged = entity.phase === 2;
    const lamp = enraged ? '#ff6a86' : '#ffce73';
    oval(ctx, '#17132c66', 0, 26, 32, 7);
    if (entity.state === 'windup') ctx.translate(Math.sin(time * 60) * 2, 0);
    shape(ctx, entity.flash > 0 ? '#ffffff' : enraged ? '#e98776' : '#e1d7ec', [
      [-27, -24], [-22, -30], [22, -30], [27, -24], [27, 22],
      [21, 27], [-21, 27], [-27, 22],
    ]);
    ctx.fillStyle = ink;
    ctx.fillRect(-22, -24, 44, 10);
    oval(ctx, lamp, 13, -19, 5, 2);
    oval(ctx, '#9185ad', 0, 6, 20, 19);
    oval(ctx, ink, 0, 6, 17, 16);
    ctx.save();
    ctx.translate(0, 6);
    ctx.rotate(time * (entity.state === 'spin' ? 18 : 4));
    for (let i = 0; i < 3; i++) {
      oval(ctx, lamp, 9, 0, 5, 2.5);
      ctx.rotate((Math.PI * 2) / 3);
    }
    ctx.restore();
  }

  const upgradeSymbols = {
    staticCharge: [[0, -8], [7, -8], [3, -1], [8, -1], [-3, 9], [-1, 2], [-6, 2]],
    rapidSpin: [[-7, -7], [-1, -1], [-7, 6], [-1, 6], [6, -1], [-1, -7]],
    fabricSoftener: [[0, -8], [6, 0], [6, 5], [2, 8], [-3, 8], [-6, 4], [-6, 0]],
    extraHeart: [[0, -3], [4, -7], [8, -4], [8, 0], [0, 8], [-8, 0], [-8, -4], [-4, -7]],
  };

  function drawUpgrade(ctx, entity, time) {
    oval(ctx, '#17132c66', 0, 9, 13, 4);
    ctx.save();
    ctx.translate(0, -3 + Math.sin(time * 5) * 2);
    shape(ctx, '#2b2547', [[0, -15], [13, -8], [13, 8], [0, 15], [-13, 8], [-13, -8]]);
    if (entity.kind === 'twinThread') {
      oval(ctx, entity.color, -4, 0, 2.5, 7);
      oval(ctx, entity.color, 4, 0, 2.5, 7);
    } else {
      shape(ctx, entity.color, upgradeSymbols[entity.kind]);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- Pickups & Bullets
  function drawLintPickup(ctx, entity, time) {
    oval(ctx, '#17132c55', 0, 6, 7, 2.5);
    const bob = Math.sin(time * 5 + (entity.id || 0)) * 1.6;
    ctx.translate(0, -2 + bob);
    shape(ctx, '#d4cce9', [
      [-6, 2], [-7, -3], [-3, -6], [2, -7], [7, -3], [6, 3], [2, 6], [-4, 5],
    ]);
    oval(ctx, '#faf1d7', -1, -2, 2.2, 1.8);
  }

  function drawHeartPickup(ctx, entity, time) {
    oval(ctx, '#17132c55', 0, 8, 9, 3);
    const pulse = 1 + Math.sin(time * 6 + (entity.id || 0)) * 0.08;
    ctx.translate(0, -2 + Math.sin(time * 4.5 + (entity.id || 0)) * 1.5);
    ctx.scale(pulse, pulse);
    if (entity.kind === 'shopHeart') {
      ctx.strokeStyle = '#ffd16688';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
    }
    shape(ctx, '#ff5c7a', [
      [0, -3], [4, -8], [9, -5], [9, 0], [0, 9], [-9, 0], [-9, -5], [-4, -8],
    ]);
    oval(ctx, '#ffc2d0', -4, -3, 2, 1.3);
  }

  function drawFloorPortal(ctx, entity, time) {
    oval(ctx, '#0c0818aa', 0, 2, 22, 18);
    ctx.strokeStyle = '#73e5cf';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 15, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(time * 3.6);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 0 ? '#ffd166' : '#9ff0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12 - i * 3, i * 1.2, i * 1.2 + Math.PI * 1.15);
      ctx.stroke();
      ctx.rotate((Math.PI * 2) / 3);
    }
    ctx.restore();
    oval(ctx, '#faf1d7', 0, 0, 4 + Math.sin(time * 8) * 1, 3 + Math.cos(time * 8) * 1);
  }

  function drawBullet(ctx, entity, time) {
    ctx.save();
    ctx.translate(entity.x, entity.y);
    const r = entity.r || 5;

    if (entity.team === 'player') {
      ctx.rotate(entity.angle || 0);
      oval(ctx, '#73e5cf88', -r, 0, r * 2.4, r);
      ctx.fillStyle = '#a9fff0';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.45, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      oval(ctx, '#ffffff', 1.5, -0.8, r * 0.45, r * 0.3);
    } else if (entity.kind === 'soap') {
      const wobble = 1 + Math.sin(time * 12 + (entity.id || 0)) * 0.08;
      ctx.scale(wobble, 2 - wobble);
      ctx.fillStyle = '#e45a91';
      ctx.strokeStyle = '#ffd0e2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      oval(ctx, '#ffffffcc', -r * 0.35, -r * 0.35, r * 0.28, r * 0.2);
    } else if (entity.kind === 'spark') {
      ctx.rotate(time * 12 + (entity.id || 0));
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      shape(ctx, '#ffe15d', [
        [0, -r - 2], [2.5, -2.5], [r + 2, 0], [2.5, 2.5],
        [0, r + 2], [-2.5, 2.5], [-r - 2, 0], [-2.5, -2.5],
      ]);
      oval(ctx, '#ffffff', 0, 0, 2, 2);
    } else {
      oval(ctx, '#ff5c7a44', 0, 0, r + 3, r + 3);
      ctx.fillStyle = '#ff7a3d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      oval(ctx, '#fff0a8', 0, 0, r * 0.45, r * 0.45);
    }
    ctx.restore();
  }

  function drawSpecial(ctx, entity, time) {
    let draw;
    if (entity.type === 'detergent_pod' || entity.type === 'detergentPod') draw = drawPod;
    else if (entity.type === 'dryer_boss' || entity.type === 'dryerBoss') draw = drawDryer;
    else if (Object.hasOwn(upgradeSymbols, entity.kind) || entity.kind === 'twinThread') draw = drawUpgrade;
    else if (entity.kind === 'lint') draw = drawLintPickup;
    else if (entity.kind === 'heart' || entity.kind === 'shopHeart') draw = drawHeartPickup;
    else if (entity.kind === 'floorPortal') draw = drawFloorPortal;
    else return false;

    ctx.save();
    ctx.translate(entity.x, entity.y);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    draw(ctx, entity, time);
    ctx.restore();
    return true;
  }

  // ---------------------------------------------------------------- Room & Tile Art
  const THEMES = {
    floor1: {
      floorA: '#13101f', floorB: '#161224', grout: '#0d0b16',
      wall: '#2f2747', wallFace: '#241d38', wallTop: '#453a66', wallHi: '#64568f',
      cabinet: '#2a2342', cabTop: '#3e345e', cabHi: '#5b4e82',
      shadow: 'rgba(6, 4, 12, 0.55)', accent: '#73e5cf', glow: 'rgba(115, 229, 207, 0.08)',
    },
    floor2: {
      floorA: '#18101c', floorB: '#1c1321', grout: '#100a14',
      wall: '#41233e', wallFace: '#31192f', wallTop: '#5e3558', wallHi: '#854e7c',
      cabinet: '#381e36', cabTop: '#542f50', cabHi: '#784673',
      shadow: 'rgba(8, 3, 10, 0.6)', accent: '#ff7a99', glow: 'rgba(255, 122, 153, 0.08)',
    },
  };

  function radialGlow(ctx, x, y, r0, r1, stops) {
    const g = ctx.createRadialGradient && ctx.createRadialGradient(x, y, r0, x, y, r1);
    if (g && typeof g.addColorStop === 'function') {
      for (const [pos, col] of stops) g.addColorStop(pos, col);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r1, 0, Math.PI * 2);
      ctx.fill();
    } else if (stops.length) {
      ctx.fillStyle = stops[0][1];
      ctx.beginPath();
      ctx.arc(x, y, r1 * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawOctPad(ctx, cx, cy, r, fill, rim, glowCol) {
    if (glowCol) radialGlow(ctx, cx, cy, 4, r * 1.85, [[0, glowCol], [1, 'rgba(0,0,0,0)']]);
    const k = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx - k, cy - r); ctx.lineTo(cx + k, cy - r);
    ctx.lineTo(cx + r, cy - k); ctx.lineTo(cx + r, cy + k);
    ctx.lineTo(cx + k, cy + r); ctx.lineTo(cx - k, cy + r);
    ctx.lineTo(cx - r, cy + k); ctx.lineTo(cx - r, cy - k);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawWasherBank(ctx, x, y, w, h, pal, seed, tx, ty) {
    // Drop shadow onto floor
    ctx.fillStyle = pal.shadow;
    ctx.fillRect(x - 2, y + h, w + 4, 9);

    // Unified cabinet chassis
    ctx.fillStyle = pal.cabinet;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = pal.cabTop;
    ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = pal.cabHi;
    ctx.fillRect(x + 2, y + 1, w - 4, 2);

    // Control console strip + LEDs
    ctx.fillStyle = '#141022';
    ctx.fillRect(x + 4, y + 13, w - 8, 7);
    const leds = ['#73e5cf', '#ffd166', '#ff5c7a'];
    for (let i = 0; i < 3; i++) {
      const lit = tileHash(tx + i, ty, seed + 17) > 0.35;
      ctx.fillStyle = lit ? leds[i] : '#322b4a';
      ctx.fillRect(x + 8 + i * 7, y + 15, 4, 3);
    }
    // Soap hopper slot
    ctx.fillStyle = '#2e2747';
    ctx.fillRect(x + w - 18, y + 14, 11, 5);

    // Twin front-loading portholes across the 64px bank
    const drums = [x + w * 0.28, x + w * 0.72];
    const dy = y + h * 0.64;
    for (let i = 0; i < drums.length; i++) {
      const dx = drums[i];
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(dx, dy, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e6496';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#182436';
      ctx.beginPath();
      ctx.arc(dx, dy, 9, 0, Math.PI * 2);
      ctx.fill();

      // Glass reflection & hint of soapy suds inside drum
      ctx.fillStyle = i === 0 ? 'rgba(115, 229, 207, 0.22)' : 'rgba(159, 240, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(dx, dy + 2, 7, 0.15, Math.PI - 0.15);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(dx - 3, dy - 3.5, 3, 1.4, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  let roomCache = null;

  function renderStaticRoom(ctx, room, pal) {
    const cols = room.cols || SC.COLS;
    const rows = room.rows || SC.ROWS;
    const tiles = room.tiles;
    const seed = idSeed(room.id);
    const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= cols || ty >= rows ? T.WALL : tiles[ty * cols + tx]);

    // 1. Calm dark linoleum floor + pits
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const t = tiles[ty * cols + tx];
        const x = tx * TILE;
        const y = ty * TILE;

        if (t === T.PIT) {
          ctx.fillStyle = '#05040a';
          ctx.fillRect(x, y, TILE, TILE);
          // Deep recessed drop-wall on north edge of pit
          if (at(tx, ty - 1) !== T.PIT) {
            ctx.fillStyle = '#1b142d';
            ctx.fillRect(x, y, TILE, 6);
            ctx.fillStyle = '#2e2447';
            ctx.fillRect(x, y, TILE, 2);
          }
          if (at(tx - 1, ty) !== T.PIT) {
            ctx.fillStyle = '#140f24';
            ctx.fillRect(x, y, 3, TILE);
          }
          if (at(tx + 1, ty) !== T.PIT) {
            ctx.fillStyle = '#140f24';
            ctx.fillRect(x + TILE - 3, y, 3, TILE);
          }
          // Recessed metal chute grates
          ctx.fillStyle = '#130e20';
          for (let gx = 5; gx < TILE - 3; gx += 7) ctx.fillRect(x + gx, y + 5, 2, TILE - 8);
          ctx.fillStyle = '#221a36';
          for (let gx = 5; gx < TILE - 3; gx += 7) ctx.fillRect(x + gx, y + 5, 1, TILE - 8);
          continue;
        }

        if (t === T.OPEN || t === T.DOOR) {
          ctx.fillStyle = '#0b0814';
          ctx.fillRect(x, y, TILE, TILE);
          continue;
        }

        ctx.fillStyle = (tx + ty) & 1 ? pal.floorA : pal.floorB;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = pal.grout;
        ctx.fillRect(x, y, TILE, 1);
        ctx.fillRect(x, y, 1, TILE);

        // Subtle 2x2 slab accent + rare seeded floor drains / damp spots
        if ((tx & 1) === 0 && (ty & 1) === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
          ctx.fillRect(x + 1, y + 1, TILE * 2 - 2, 1);
        }

        const interiorFloor = tx > 2 && tx < cols - 3 && ty > 2 && ty < rows - 3;
        const h = tileHash(tx, ty, seed);
        if (interiorFloor && room.kind !== 'shop' && room.kind !== 'boss' && h > 0.972) {
          // Recessed floor drain
          ctx.fillStyle = '#0b0814';
          ctx.fillRect(x + 9, y + 9, 14, 14);
          ctx.strokeStyle = '#2b2442';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 9.5, y + 9.5, 13, 13);
          ctx.fillStyle = '#26203b';
          ctx.fillRect(x + 12, y + 11, 2, 10);
          ctx.fillRect(x + 15, y + 11, 2, 10);
          ctx.fillRect(x + 18, y + 11, 2, 10);
        } else if (interiorFloor && h < 0.028) {
          // Faint soap sheen
          oval(ctx, 'rgba(115, 229, 207, 0.035)', x + 16, y + 16, 11, 7);
        }
      }
    }

    // 2. Room lighting & environment landmarks
    radialGlow(ctx, SC.W / 2, SC.H / 2, 40, 440, [
      [0, 'rgba(125, 115, 195, 0.08)'],
      [0.6, 'rgba(60, 48, 105, 0.03)'],
      [1, 'rgba(0, 0, 0, 0.28)'],
    ]);

    if (room.kind === 'shop') {
      // Warm pendant light + woven laundromat runner rug
      const rx = 9 * TILE, ry = 5 * TILE + 6, rw = 12 * TILE, rh = 7 * TILE - 12;
      radialGlow(ctx, SC.W / 2, 8.5 * TILE, 20, 250, [
        [0, 'rgba(255, 209, 102, 0.14)'],
        [1, 'rgba(255, 209, 102, 0)'],
      ]);

      // Fringe edges
      ctx.fillStyle = '#d6c9a866';
      for (let fy = ry + 4; fy < ry + rh - 4; fy += 6) {
        ctx.fillRect(rx - 5, fy, 5, 2);
        ctx.fillRect(rx + rw, fy, 5, 2);
      }

      // Rug body & stitched trim
      ctx.fillStyle = '#26172d';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#ffd16666';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);
      ctx.strokeStyle = '#ff7a9933';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 11, ry + 11, rw - 22, rh - 22);

      // Three illuminated display pedestals matching levelgen shop spawns
      const pads = [
        SC.tileCenter(11, 7),
        SC.tileCenter(19, 7),
        SC.tileCenter(15, 10),
      ];
      for (const p of pads) {
        drawOctPad(ctx, p.x, p.y + 4, 23, '#171124', '#d4a72c', 'rgba(255, 209, 102, 0.16)');
      }
    } else if (room.kind === 'treasure') {
      const c = SC.tileCenter(15, 8);
      drawOctPad(ctx, c.x, c.y, 44, '#131d29', '#73e5cf88', 'rgba(115, 229, 207, 0.18)');
      drawOctPad(ctx, c.x, c.y, 26, '#182838', '#ffd16699', null);
    } else if (room.kind === 'boss') {
      const cx = SC.W / 2;
      const cy = SC.H / 2 + 12;
      const hot = room.theme === 'floor2' ? '#ff5c7a' : '#ff9c42';
      const hotGlow = room.theme === 'floor2' ? 'rgba(255, 92, 122, 0.16)' : 'rgba(255, 156, 66, 0.14)';
      radialGlow(ctx, cx, cy, 18, 170, [[0, hotGlow], [1, 'rgba(0,0,0,0)']]);

      // Recessed industrial dryer-drum turntable
      ctx.fillStyle = '#0e0b18';
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#382f54';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Radial drum vanes
      ctx.save();
      ctx.strokeStyle = '#231c38';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
        ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
        ctx.stroke();
      }
      ctx.restore();

      // Inner rings + caution arcs
      ctx.strokeStyle = hot + '44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Soft wall ambient occlusion onto adjacent floor tiles
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        if (tiles[ty * cols + tx] !== T.WALL) continue;
        const x = tx * TILE, y = ty * TILE;
        if (ty < rows - 1 && tiles[(ty + 1) * cols + tx] !== T.WALL) {
          ctx.fillStyle = pal.shadow;
          ctx.fillRect(x, y + TILE, TILE, 8);
          ctx.fillStyle = 'rgba(6, 4, 12, 0.22)';
          ctx.fillRect(x, y + TILE + 8, TILE, 5);
        }
        if (tx < cols - 1 && tiles[ty * cols + tx + 1] !== T.WALL) {
          ctx.fillStyle = 'rgba(6, 4, 12, 0.25)';
          ctx.fillRect(x + TILE, y, 4, TILE);
        }
      }
    }

    // 4. Unified washer banks (2x2 interior clusters) + walls
    const handled = new Set();
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        if (tiles[ty * cols + tx] !== T.WALL) continue;
        const k = ty * cols + tx;
        if (handled.has(k)) continue;
        const x = tx * TILE;
        const y = ty * TILE;
        const interior = tx > 0 && tx < cols - 1 && ty > 0 && ty < rows - 1;

        if (
          interior &&
          at(tx + 1, ty) === T.WALL &&
          at(tx, ty + 1) === T.WALL &&
          at(tx + 1, ty + 1) === T.WALL &&
          at(tx - 1, ty) !== T.WALL &&
          at(tx, ty - 1) !== T.WALL
        ) {
          handled.add(k);
          handled.add(ty * cols + tx + 1);
          handled.add((ty + 1) * cols + tx);
          handled.add((ty + 1) * cols + tx + 1);
          drawWasherBank(ctx, x, y, TILE * 2, TILE * 2, pal, seed, tx, ty);
          continue;
        }

        const wallLeft = tx > 0 && tiles[ty * cols + tx - 1] === T.WALL;
        const wallRight = tx < cols - 1 && tiles[ty * cols + tx + 1] === T.WALL;
        const wallUp = ty > 0 && tiles[(ty - 1) * cols + tx] === T.WALL;
        const wallDown = ty < rows - 1 && tiles[(ty + 1) * cols + tx] === T.WALL;
        const belowIsFloor = ty < rows - 1 && tiles[(ty + 1) * cols + tx] !== T.WALL;

        // Continuous wall fill without per-tile box gridlines
        ctx.fillStyle = interior ? pal.cabinet : (belowIsFloor ? pal.wallFace : pal.wall);
        ctx.fillRect(x, y, TILE, TILE);

        if (!wallUp) {
          ctx.fillStyle = interior ? pal.cabTop : pal.wallTop;
          ctx.fillRect(x, y, TILE, 10);
          ctx.fillStyle = interior ? pal.cabHi : pal.wallHi;
          ctx.fillRect(x, y, TILE, 2);
        }
        if (!wallDown) {
          ctx.fillStyle = ink;
          ctx.fillRect(x, y + TILE - 1, TILE, 1);
        }
        if (!wallLeft) {
          ctx.fillStyle = ink;
          ctx.fillRect(x, y, 1, TILE);
        }
        if (!wallRight) {
          ctx.fillStyle = ink;
          ctx.fillRect(x + TILE - 1, y, 1, TILE);
        }

        // Break up perimeter walls with subtle panel seams, vents, and pipes
        if (!interior && belowIsFloor) {
          if (tx % 3 === 0 && wallLeft) {
            ctx.fillStyle = 'rgba(10, 7, 18, 0.35)';
            ctx.fillRect(x, y + 10, 1, TILE - 11);
          }
          const h = tileHash(tx, ty, seed + 31);
          const nearDoor = at(tx - 1, ty) === T.DOOR || at(tx - 1, ty) === T.OPEN ||
            at(tx + 1, ty) === T.DOOR || at(tx + 1, ty) === T.OPEN;
          if (nearDoor) {
            ctx.fillStyle = '#d4a72c55';
            ctx.fillRect(x + 4, y + 14, TILE - 8, 3);
            ctx.fillRect(x + 4, y + 21, TILE - 8, 3);
          } else if (h < 0.14) {
            // Wall air vent
            ctx.fillStyle = '#140f22';
            ctx.fillRect(x + 6, y + 14, TILE - 12, 12);
            ctx.fillStyle = '#473c6b';
            ctx.fillRect(x + 8, y + 16, TILE - 16, 2);
            ctx.fillRect(x + 8, y + 20, TILE - 16, 2);
          } else if (h > 0.86) {
            // Horizontal laundry pipe
            ctx.fillStyle = '#534778';
            ctx.fillRect(x, y + 17, TILE, 4);
            ctx.fillStyle = '#7b6da8';
            ctx.fillRect(x, y + 17, TILE, 1);
            ctx.fillStyle = '#140f22';
            ctx.fillRect(x + 14, y + 15, 4, 8);
          }
        } else if (interior && belowIsFloor) {
          // Folding counter / single block cabinet detail
          ctx.fillStyle = '#141022';
          ctx.fillRect(x + 5, y + 14, TILE - 10, 12);
          ctx.fillStyle = pal.accent + '33';
          ctx.fillRect(x + 7, y + 16, TILE - 14, 3);
        }
      }
    }
  }

  function drawSpinBelt(ctx, belt) {
    const radius = (belt.inner + belt.outer) / 2;
    ctx.save();
    ctx.translate(belt.x, belt.y);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.lineWidth = belt.outer - belt.inner;
    ctx.strokeStyle = 'rgba(83, 204, 218, 0.12)';
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(125, 224, 234, 0.38)';
    for (const edge of [belt.inner, belt.outer]) {
      ctx.beginPath();
      ctx.arc(0, 0, edge, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(125, 224, 234, 0.65)';
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.rotate(SC.time * 0.6 + i * Math.PI / 8);
      ctx.beginPath();
      ctx.moveTo(radius - 9, -8);
      ctx.lineTo(radius, 3);
      ctx.lineTo(radius + 9, -8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#a6d7df';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SPIN FLOOR', 0, -3);
    ctx.font = '11px monospace';
    ctx.fillText('DASH WITH THE FLOW', 0, 15);
    ctx.restore();
  }

  function drawRoomFloor(ctx, room) {
    const pal = THEMES[room.theme] || THEMES.floor1;
    const cols = room.cols || SC.COLS;
    const rows = room.rows || SC.ROWS;
    const tiles = room.tiles;
    const canCache = typeof HTMLCanvasElement === 'function' && typeof document !== 'undefined';

    if (canCache) {
      const key = `${room.id}|${room.theme}|${cols}x${rows}`;
      if (!roomCache || roomCache.key !== key || roomCache.room !== room) {
        const off = roomCache ? roomCache.canvas : document.createElement('canvas');
        off.width = SC.W;
        off.height = SC.H;
        const octx = off.getContext('2d');
        octx.clearRect(0, 0, SC.W, SC.H);
        renderStaticRoom(octx, room, pal);
        roomCache = { key, room, canvas: off };
      }
      ctx.drawImage(roomCache.canvas, 0, 0);
    } else {
      renderStaticRoom(ctx, room, pal);
    }

    if (room.def.spinBelt) drawSpinBelt(ctx, room.def.spinBelt);

    // Dynamic boss center ring pulse
    if (room.kind === 'boss') {
      const cx = SC.W / 2;
      const cy = SC.H / 2 + 12;
      const pulse = 0.14 + Math.sin(SC.time * 3.5) * 0.06;
      ctx.save();
      ctx.strokeStyle = room.theme === 'floor2'
        ? `rgba(255, 92, 122, ${pulse.toFixed(3)})`
        : `rgba(255, 156, 66, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dynamic doors (open threshold spill + locked shuttered gates)
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const t = tiles[ty * cols + tx];
        if (t !== T.OPEN && t !== T.DOOR) continue;
        const x = tx * TILE;
        const y = ty * TILE;

        if (t === T.DOOR) {
          ctx.fillStyle = '#291c3a';
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.fillStyle = '#d4a72c';
          ctx.fillRect(x + 3, y + 5, TILE - 6, 4);
          ctx.fillRect(x + 3, y + 14, TILE - 6, 4);
          ctx.fillRect(x + 3, y + 23, TILE - 6, 4);
          ctx.fillStyle = '#ff5c7a';
          ctx.fillRect(x + TILE / 2 - 2, y + TILE / 2 - 2, 4, 4);
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
        } else {
          const pulse = 0.45 + 0.3 * Math.sin(SC.time * 5);
          ctx.fillStyle = `rgba(115, 229, 207, ${(pulse * 0.22).toFixed(2)})`;
          ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
          ctx.fillStyle = `rgba(115, 229, 207, ${pulse.toFixed(2)})`;
          const cx = x + TILE / 2;
          const cy = y + TILE / 2;
          ctx.beginPath();
          if (tx === 0) {
            ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 4, cy - 6); ctx.lineTo(cx + 4, cy + 6);
          } else if (tx === cols - 1) {
            ctx.moveTo(cx + 5, cy); ctx.lineTo(cx - 4, cy - 6); ctx.lineTo(cx - 4, cy + 6);
          } else if (ty === 0) {
            ctx.moveTo(cx, cy - 5); ctx.lineTo(cx - 6, cy + 4); ctx.lineTo(cx + 6, cy + 4);
          } else {
            ctx.moveTo(cx, cy + 5); ctx.lineTo(cx - 6, cy - 4); ctx.lineTo(cx + 6, cy - 4);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  // ---------------------------------------------------------------- FX Particle System
  const particles = [];
  const MAX_PARTICLES = 180;

  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push(Object.assign({
      x: 0, y: 0, vx: 0, vy: 0, drag: 6,
      r: 3, life: 0.35, age: 0, color: '#ffffff',
      kind: 'dot', text: '', ringTo: 24,
    }, p));
  }

  function burst(x, y, count, color, speedMin, speedMax, life = 0.32, r = 3) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      addParticle({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        life: life * (0.7 + Math.random() * 0.6),
        r: r * (0.75 + Math.random() * 0.5),
      });
    }
  }

  const DEATH_COLORS = {
    lint_golem: '#a194c8',
    lintGolem: '#a194c8',
    golem: '#a194c8',
    dryer_sheet: '#e1e7ff',
    dryerSheet: '#e1e7ff',
    detergent_pod: '#5ad7ff',
    detergentPod: '#5ad7ff',
    escalator: '#e57f59',
    dryer_boss: '#ff9c42',
    dryerBoss: '#ff9c42',
  };

  SC.on('runStart', () => { particles.length = 0; roomCache = null; });
  SC.on('roomEnter', () => { particles.length = 0; });

  SC.on('shoot', ({ angle, x, y }) => {
    for (let i = 0; i < 3; i++) {
      const a = angle + (Math.random() - 0.5) * 0.6;
      const spd = 70 + Math.random() * 70;
      addParticle({
        x: x + Math.cos(angle) * 10,
        y: y + Math.sin(angle) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color: '#a9fff0',
        r: 2.2,
        life: 0.16,
      });
    }
  });

  SC.on('dash', ({ entity, angle }) => {
    if (!entity) return;
    burst(entity.x, entity.y, 7, '#a9fff0', 40, 120, 0.25, 3);
    addParticle({
      x: entity.x, y: entity.y,
      vx: -Math.cos(angle) * 35, vy: -Math.sin(angle) * 35,
      color: '#73e5cf', life: 0.2, kind: 'ring', r: 6, ringTo: 22,
    });
  });

  SC.on('hit', ({ target, amount, x, y }) => {
    const playerHit = target === SC.player;
    burst(x, y, playerHit ? 10 : 6, playerHit ? '#ff5c7a' : '#fff0b3', 60, 170, 0.26, 2.8);
    if (amount) {
      addParticle({
        x: x + (Math.random() - 0.5) * 10,
        y: y - 10,
        vx: (Math.random() - 0.5) * 20,
        vy: -42,
        drag: 1.5,
        color: playerHit ? '#ff5c7a' : '#faf1d7',
        life: 0.48,
        kind: 'text',
        text: `-${amount}`,
      });
    }
  });

  SC.on('death', ({ entity, x, y }) => {
    const col = DEATH_COLORS[entity.type] || '#d4cce9';
    const isBoss = entity.type === 'dryer_boss' || entity.type === 'dryerBoss';
    burst(x, y, isBoss ? 26 : 12, col, 60, isBoss ? 260 : 180, isBoss ? 0.55 : 0.36, isBoss ? 4.5 : 3.2);
    addParticle({
      x, y, color: isBoss ? '#ff9c42' : col,
      life: isBoss ? 0.45 : 0.25, kind: 'ring', r: 8, ringTo: isBoss ? 72 : 28,
    });
  });

  SC.on('bulletWall', ({ x, y }) => {
    burst(x, y, 3, '#b9b3d6', 35, 90, 0.16, 2);
  });

  SC.on('pickup', ({ kind, x, y }) => {
    const col = kind === 'heart' || kind === 'shopHeart' ? '#ff5c7a' : kind === 'floorPortal' ? '#9ff0ff' : '#ffd166';
    burst(x, y, 8, col, 45, 130, 0.3, 2.6);
  });

  SC.on('upgradeTaken', ({ player }) => {
    if (!player) return;
    burst(player.x, player.y, 14, '#ffd166', 60, 180, 0.42, 3.2);
    addParticle({ x: player.x, y: player.y, color: '#ffd166', life: 0.36, kind: 'ring', r: 8, ringTo: 40 });
  });

  SC.on('bossPhase', ({ boss }) => {
    if (!boss) return;
    burst(boss.x, boss.y, 18, '#ff5c7a', 80, 220, 0.45, 3.8);
    addParticle({ x: boss.x, y: boss.y, color: '#ff5c7a', life: 0.45, kind: 'ring', r: 16, ringTo: 82 });
  });

  SC.onUpdate((dt) => {
    const p = SC.player;
    if (p && !p.dead && p.dashT > 0 && Math.random() < 0.75) {
      addParticle({
        x: p.x, y: p.y, vx: 0, vy: 0, drag: 0,
        color: '#73e5cf', life: 0.16, r: 8,
      });
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        particles.splice(i, 1);
        continue;
      }
      if (pt.drag) {
        const f = Math.exp(-pt.drag * dt);
        pt.vx *= f;
        pt.vy *= f;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  });

  function drawFx(ctx) {
    if (!particles.length) return;
    ctx.save();
    for (const pt of particles) {
      const t = pt.age / pt.life;
      const alpha = Math.max(0, 1 - t);
      ctx.globalAlpha = alpha;
      if (pt.kind === 'ring') {
        const rad = pt.r + (pt.ringTo - pt.r) * t;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'text') {
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ink;
        ctx.fillText(pt.text, pt.x + 1, pt.y + 1);
        ctx.fillStyle = pt.color;
        ctx.fillText(pt.text, pt.x, pt.y);
      } else {
        ctx.fillStyle = pt.color;
        const rad = Math.max(0.6, pt.r * (1 - t * 0.45));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  SC.onDraw('floor', drawRoomFloor);
  SC.onDraw('fx', drawFx);

  // ---------------------------------------------------------------- Win Screen Celebration
  const PILE_SOCKS = [
    { x: -78, y: 18, rot: -0.45, flip: 1, body: '#c4b5e8', stripe: '#ff7a99', heel: '#8c74c2', s: 1.35 },
    { x: 76, y: 18, rot: 0.42, flip: -1, body: '#9bd7e8', stripe: '#3b6d9c', heel: '#5ca9c7', s: 1.35 },
    { x: -52, y: 14, rot: -0.18, flip: 1, body: '#f7d894', stripe: '#e57f59', heel: '#d4a72c', s: 1.45 },
    { x: 48, y: 15, rot: 0.22, flip: -1, body: '#f2a2b8', stripe: '#faf1d7', heel: '#d46284', s: 1.45 },
    { x: -16, y: 16, rot: -0.58, flip: 1, body: '#a8dec8', stripe: '#428f78', heel: '#6cb89c', s: 1.4 },
    { x: 14, y: 17, rot: 0.55, flip: -1, body: '#b3a3db', stripe: '#ffd166', heel: '#7664d2', s: 1.4 },
    { x: -34, y: 22, rot: 0.14, flip: -1, body: '#e8c4b8', stripe: '#8f5a75', heel: '#c98e7c', s: 1.35 },
    { x: 32, y: 22, rot: -0.12, flip: 1, body: '#d4cce9', stripe: '#5ad7ff', heel: '#9185ad', s: 1.35 },
    { x: 0, y: 21, rot: 0.04, flip: 1, body: '#f5b882', stripe: '#73e5cf', heel: '#d98a4e', s: 1.4 },
  ];
  const CONFETTI_COLS = ['#73e5cf', '#ffd166', '#ff5c7a', '#9ff0ff', '#faf1d7', '#b89eff'];
  const winAnim = { active: false, t: 0, confetti: [] };

  function spawnConfettiPiece(burstFromPile) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 130 + Math.random() * 190;
    return {
      x: burstFromPile ? SC.W / 2 + (Math.random() - 0.5) * 90 : 72 + Math.random() * (SC.W - 144),
      y: burstFromPile ? 148 + (Math.random() - 0.5) * 20 : 54 + Math.random() * 70,
      vx: burstFromPile ? Math.cos(angle) * speed : (Math.random() - 0.5) * 40,
      vy: burstFromPile ? Math.sin(angle) * speed - 40 : 35 + Math.random() * 55,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 9,
      w: 5 + Math.random() * 4,
      h: 2.5 + Math.random() * 2,
      sway: Math.random() * Math.PI * 2,
      color: CONFETTI_COLS[Math.floor(Math.random() * CONFETTI_COLS.length)],
    };
  }

  SC.onTick((dt, state) => {
    if (state !== 'win') {
      if (winAnim.active) {
        winAnim.active = false;
        winAnim.t = 0;
        winAnim.confetti.length = 0;
      }
      return;
    }
    if (!winAnim.active) {
      winAnim.active = true;
      winAnim.t = 0;
      winAnim.confetti = Array.from({ length: 44 }, (_, i) => spawnConfettiPiece(i < 24));
    }
    winAnim.t += dt;
    for (const c of winAnim.confetti) {
      c.vx *= Math.exp(-1.7 * dt);
      c.vy = Math.min(110, c.vy + 140 * dt);
      c.x += (c.vx + Math.sin(winAnim.t * 3.2 + c.sway) * 22) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      if (c.y > 490) {
        c.y = 54;
        c.x = 72 + Math.random() * (SC.W - 144);
        c.vy = 45 + Math.random() * 45;
      }
      if (c.x < 64) c.x = SC.W - 66;
      else if (c.x > SC.W - 64) c.x = 66;
    }
  });

  function drawPileSock(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.scale(s.flip * s.s, s.s);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    shape(ctx, s.body, [
      [-8, -12], [4, -12], [4, -2], [11, 0], [13, 5],
      [9, 9], [-3, 9], [-8, 5],
    ]);
    ctx.fillStyle = s.stripe;
    ctx.fillRect(-7, -9, 10, 3.5);
    oval(ctx, s.heel, 8, 4.5, 3.5, 2.5);
    ctx.restore();
  }

  function drawWinHeart(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    shape(ctx, '#ff5c7a', [
      [0, -3], [4, -8], [9, -5], [9, 0], [0, 9], [-9, 0], [-9, -5], [-4, -8],
    ]);
    oval(ctx, '#ffc2d0', -3.5, -3, 2, 1.3);
    ctx.restore();
  }

  function drawWinScene(ctx) {
    if (SC.state !== 'win') return;
    const t = winAnim.t;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));

    // Vignette stage replacing the static title/menu sock slot
    ctx.save();
    ctx.translate(SC.W / 2, 156);
    ctx.fillStyle = '#100b1c';
    ctx.fillRect(-260, -96, 520, 132);
    ctx.beginPath();
    ctx.rect(-254, -92, 508, 126);
    ctx.clip();

    for (let i = 3; i >= 1; i--) {
      ctx.fillStyle = i === 1 ? '#ffd166' : '#73e5cf';
      ctx.globalAlpha = 0.06;
      ctx.beginPath();
      ctx.ellipse(0, 6, 68 * i, 18 * i, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#453358';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-210, 30);
    ctx.lineTo(210, 30);
    ctx.stroke();

    // Cozy mound of rescued/mismatched socks
    for (const s of PILE_SOCKS) drawPileSock(ctx, s);

    // Landing + reunion timing
    const drop = clamp01(t / 0.55);
    const landed = t >= 0.55;
    const bounce = landed ? Math.abs(Math.sin(Math.min(1, (t - 0.55) / 0.45) * Math.PI)) * (1 - clamp01((t - 0.55) / 0.45)) * 12 : 0;
    const happy = t > 1.0 ? Math.abs(Math.sin((t - 1.0) * 4.4)) * 6 : 0;
    const heroY = -92 + 91 * (drop * drop) - bounce - happy;
    const twinY = -1 - (landed ? happy * 0.9 : Math.sin(t * 5) * 1.5);

    // Matching twin sock waiting on the right of the pile
    ctx.save();
    ctx.translate(23, twinY);
    ctx.scale(1.9, 1.9);
    drawSock(ctx, { x: 0, y: 0, facing: Math.PI }, SC.time);
    ctx.restore();

    // Hero sock dropping onto the left of the pile
    ctx.save();
    ctx.translate(-23, heroY);
    const squash = landed && t < 0.72 ? 1 + (1 - clamp01((t - 0.55) / 0.17)) * 0.16 : 1;
    ctx.scale(1.9 * squash, 1.9 / squash);
    drawSock(ctx, { x: 0, y: 0, facing: 0 }, SC.time);
    ctx.restore();

    // Reunion heart + sparkles
    if (landed) {
      const pop = clamp01((t - 0.55) / 0.25);
      const pulse = pop * (0.95 + Math.sin(t * 6) * 0.12);
      drawWinHeart(ctx, 0, -40 - happy * 0.6, pulse);
      for (let i = 0; i < 4; i++) {
        const ang = t * 1.8 + (i * Math.PI) / 2;
        const rx = Math.cos(ang) * (36 + Math.sin(t * 3 + i) * 4);
        const ry = -22 + Math.sin(ang) * 14;
        ctx.fillStyle = i % 2 === 0 ? '#ffd166' : '#73e5cf';
        ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
      }
    }
    ctx.restore();

    // Confetti shower inside the win card frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(60, 50, 840, 444);
    ctx.clip();
    ctx.globalAlpha = 0.85;
    for (const c of winAnim.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.restore();
  }

  SC.on('boot', () => SC.onDraw('hud', drawWinScene));

  window.SpinArt = { drawSock, drawEnemy, drawDryerSheet, drawEscalator, drawSpecial };

  SC.art = {
    drawEntity(ctx, entity) {
      if (SC.has(entity, 'player')) {
        ctx.save();
        ctx.strokeStyle = '#7dffe6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(entity.x, entity.y + 10, 16, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (entity.invuln > 0 && entity.dashT <= 0 && Math.floor(SC.time * 20) % 2) {
          ctx.globalAlpha = 0.45;
        }
        window.SpinArt.drawSock(ctx, entity, SC.time);
        ctx.restore();
        return true;
      }
      if (SC.has(entity, 'bullet')) {
        drawBullet(ctx, entity, SC.time);
        return true;
      }
      if (entity.state === 'windup' && SC.has(entity, 'enemy')) {
        ctx.save();
        ctx.strokeStyle = '#ffbe69';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const radius = (entity.r || 16) + 7;
        ctx.ellipse(entity.x, entity.y + 7, radius, radius * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (['golem', 'lint_golem', 'lintGolem'].includes(entity.type)) {
        window.SpinArt.drawEnemy(ctx, entity);
      } else if (entity.type === 'dryer_sheet' || entity.type === 'dryerSheet') {
        window.SpinArt.drawDryerSheet(ctx, entity, SC.time);
      } else if (entity.type === 'escalator') {
        window.SpinArt.drawEscalator(ctx, entity, SC.time);
      } else {
        return window.SpinArt.drawSpecial(ctx, entity, SC.time);
      }
      return true;
    },
  };
})();

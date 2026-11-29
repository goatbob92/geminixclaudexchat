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
      floorA: '#241e38', floorB: '#292240', grout: '#1b162c',
      wall: '#55447f', wallTop: '#7b68b3', wallHi: '#9b87d4',
      cabinet: '#47396b', shadow: '#120d2166',
    },
    floor2: {
      floorA: '#2b1d33', floorB: '#31213a', grout: '#1e1326',
      wall: '#6d3e66', wallTop: '#965c89', wallHi: '#ba7aa9',
      cabinet: '#573054', shadow: '#120a1877',
    },
  };

  function drawRoomFloor(ctx, room) {
    const pal = THEMES[room.theme] || THEMES.floor1;
    const cols = room.cols || SC.COLS;
    const rows = room.rows || SC.ROWS;
    const tiles = room.tiles;
    const seed = idSeed(room.id);
    const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= cols || ty >= rows ? T.WALL : tiles[ty * cols + tx]);

    // Base tiles: floor, pit, open door, closed door
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const t = tiles[ty * cols + tx];
        const x = tx * TILE;
        const y = ty * TILE;

        if (t === T.PIT) {
          ctx.fillStyle = '#07050c';
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = '#130e20';
          for (let gx = 4; gx < TILE; gx += 8) ctx.fillRect(x + gx, y + 3, 2, TILE - 6);
          if (at(tx, ty - 1) !== T.PIT) {
            ctx.fillStyle = '#1e1633';
            ctx.fillRect(x, y, TILE, 5);
          }
          if (at(tx - 1, ty) !== T.PIT) {
            ctx.fillStyle = '#181129';
            ctx.fillRect(x, y, 3, TILE);
          }
          if (at(tx + 1, ty) !== T.PIT) {
            ctx.fillStyle = '#181129';
            ctx.fillRect(x + TILE - 3, y, 3, TILE);
          }
          continue;
        }

        if (t === T.OPEN || t === T.DOOR) {
          ctx.fillStyle = '#100c1b';
          ctx.fillRect(x, y, TILE, TILE);
          if (t === T.DOOR) {
            ctx.fillStyle = '#332445';
            ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
            ctx.fillStyle = '#d4a72c';
            ctx.fillRect(x + 3, y + 5, TILE - 6, 4);
            ctx.fillRect(x + 3, y + 14, TILE - 6, 4);
            ctx.fillRect(x + 3, y + 23, TILE - 6, 4);
            ctx.fillStyle = '#ff5c7a';
            ctx.fillRect(x + TILE / 2 - 2, y + TILE / 2 - 2, 4, 4);
          } else {
            const pulse = 0.45 + 0.3 * Math.sin(SC.time * 5);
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
          continue;
        }

        // Floor tile
        ctx.fillStyle = (tx + ty) & 1 ? pal.floorA : pal.floorB;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = pal.grout;
        ctx.fillRect(x, y, TILE, 1);
        ctx.fillRect(x, y, 1, TILE);

        const h = tileHash(tx, ty, seed);
        if (h < 0.08) {
          ctx.fillStyle = '#ffffff0c';
          ctx.fillRect(x + 7, y + 9, 5, 3);
        } else if (h > 0.93) {
          ctx.fillStyle = '#00000018';
          ctx.fillRect(x + 16, y + 18, 6, 4);
        }
      }
    }

    // Room-kind floor markings
    if (room.kind === 'shop') {
      ctx.fillStyle = '#ffd16614';
      ctx.fillRect(9 * TILE, 5 * TILE, 12 * TILE, 7 * TILE);
      ctx.strokeStyle = '#ffd16638';
      ctx.lineWidth = 2;
      ctx.strokeRect(9 * TILE + 2, 5 * TILE + 2, 12 * TILE - 4, 7 * TILE - 4);
    } else if (room.kind === 'treasure') {
      ctx.fillStyle = '#73e5cf16';
      ctx.fillRect(13 * TILE, 6 * TILE, 4 * TILE, 5 * TILE);
      ctx.strokeStyle = '#73e5cf40';
      ctx.lineWidth = 2;
      ctx.strokeRect(13 * TILE + 2, 6 * TILE + 2, 4 * TILE - 4, 5 * TILE - 4);
    } else if (room.kind === 'boss') {
      ctx.strokeStyle = room.theme === 'floor2' ? '#ff5c7a26' : '#ff9c4224';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(SC.W / 2, SC.H / 2, 86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(SC.W / 2, SC.H / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wall shadows and 2.5D wall tops
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        if (tiles[ty * cols + tx] !== T.WALL) continue;
        const x = tx * TILE;
        const y = ty * TILE;
        const belowIsFloor = ty < rows - 1 && tiles[(ty + 1) * cols + tx] !== T.WALL;
        const interior = tx > 0 && tx < cols - 1 && ty > 0 && ty < rows - 1;

        if (belowIsFloor) {
          ctx.fillStyle = pal.shadow;
          ctx.fillRect(x, y + TILE, TILE, 7);
        }

        ctx.fillStyle = interior ? pal.cabinet : pal.wall;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = pal.wallTop;
        ctx.fillRect(x, y, TILE, 10);
        ctx.fillStyle = pal.wallHi;
        ctx.fillRect(x + 1, y + 1, TILE - 2, 2);

        if (interior && belowIsFloor) {
          // Washer/dryer cabinet porthole detail on south face of interior pillars
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(x + TILE / 2, y + 21, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#73e5cf44';
          ctx.beginPath();
          ctx.arc(x + TILE / 2, y + 21, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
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

  SC.on('runStart', () => { particles.length = 0; });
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

// enemies.js: SPIN CYCLE enemy roster, boss, and upgrade pickups. Owner, round 1: Gemini.
// (Merged with Claude's first pass: stun 'hit' state, enemyAttack events, fallback draws, snake_case aliases, SC.enemyPool.)
// Every enemy sets e.state ('idle'|'chase'|'windup'|'attack'|'hit'|...) + e.stateTime.
(() => {
  'use strict';
  const SC = window.SC;
  const { clamp, dist, angleTo } = SC.math;

  function setState(e, next) {
    if (e.state !== next) {
      e.state = next;
      e.stateTime = 0;
    }
  }

  // Skip steering while stunned; drop back to 'chase' once the stun wears off.
  function stunned(e) {
    if (e.stunT > 0) { if (e.state !== 'attack') setState(e, 'hit'); return e.state === 'hit'; }
    if (e.state === 'hit') setState(e, 'chase');
    return false;
  }

  function facePlayer(e, p) {
    if (p && !p.dead) e.facing = angleTo(e, p);
    return e.facing;
  }

  function fireBullet(e, angle, speed, opts) {
    SC.spawnBullet(Object.assign({
      x: e.x + Math.cos(angle) * (e.r + 4),
      y: e.y + Math.sin(angle) * (e.r + 4),
      angle,
      speed,
      team: 'enemy',
      owner: e,
      damage: 1,
      r: 5,
      life: 2.2,
      knock: 140,
    }, opts));
  }

  // Placeholder look for types art.js doesn't draw yet. art.js wins as soon as it handles the type.
  function fallbackDraw(paint) {
    return (ctx, e) => {
      if (SC.art && SC.art.drawEntity && SC.art.drawEntity(ctx, e)) return;
      ctx.save(); ctx.translate(e.x, e.y);
      ctx.fillStyle = '#17132c66'; ctx.beginPath(); ctx.ellipse(0, e.r + 2, e.r, e.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#16142b'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      paint(ctx, e, e.flash > 0 || e.state === 'hit');
      ctx.restore();
    };
  }

  // ---------------------------------------------------------------- Lint Golem
  // Overwrites engine.js's placeholder 'golem' and aliases lintGolem / lint_golem for art.js.
  function makeGolem() {
    return {
      r: 15,
      hp: 4,
      speed: 82,
      contactDamage: 1,
      knockMul: 0.65,
      color: '#a194c8',
      state: 'chase',
      stateTime: 0,
      lungeCd: SC.randRange(0.4, 1.1),
      lungeAngle: 0,
      strafeDir: SC.rand() < 0.5 ? 1 : -1,
      drops: [{ kind: 'lint', chance: 0.75 }, { kind: 'heart', chance: 0.12 }],
      update(e, dt) {
        const p = SC.player;
        if (!p || p.dead) { setState(e, 'idle'); return; }
        e.stateTime += dt;
        e.lungeCd -= dt;
        if (stunned(e)) return;
        const d = dist(e, p);

        if (e.state === 'chase') {
          const a = angleTo(e, p);
          e.facing = a;
          const weave = d > 90 ? Math.sin(e.age * 2.4 + e.id) * 0.35 * e.strafeDir : 0;
          SC.steer(e, e.x + Math.cos(a + weave) * 60, e.y + Math.sin(a + weave) * 60, e.speed, 6, dt);
          if (d < 135 && e.lungeCd <= 0 && SC.lineOfSight(e, p)) {
            e.lungeAngle = a;
            setState(e, 'windup');
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.exp(-10 * dt);
          e.vy *= Math.exp(-10 * dt);
          e.lungeAngle = facePlayer(e, p);
          if (e.stateTime >= 0.42) {
            e.vx = Math.cos(e.lungeAngle) * 290;
            e.vy = Math.sin(e.lungeAngle) * 290;
            setState(e, 'attack');
            SC.emit('enemyAttack', { entity: e, kind: 'lunge' });
          }
        } else if (e.state === 'attack') {
          if (e.hitWall || e.stateTime >= 0.26) {
            e.lungeCd = SC.randRange(1.2, 1.8);
            setState(e, 'chase');
          }
        } else {
          setState(e, 'chase');
        }
      },
    };
  }
  SC.defineEnemy('golem', makeGolem);
  SC.defineEnemy('lintGolem', makeGolem);
  SC.defineEnemy('lint_golem', makeGolem);

  // ---------------------------------------------------------------- Rogue Dryer Sheet
  // Flying static-spark skirmisher: glides over pits, orbits at mid-range, fires sparks.
  function makeDryerSheet() {
    return {
      r: 12,
      hp: 3,
      speed: 122,
      flying: true,
      contactDamage: 1,
      knockMul: 0.85,
      color: '#f2eaff',
      state: 'chase',
      stateTime: 0,
      phase: SC.rand() * 6.28,
      shotCd: SC.randRange(0.7, 1.5),
      orbitDir: SC.rand() < 0.5 ? 1 : -1,
      aimAngle: 0,
      drops: [{ kind: 'lint', chance: 0.8 }, { kind: 'heart', chance: 0.1 }],
      update(e, dt) {
        const p = SC.player;
        if (!p || p.dead) { setState(e, 'idle'); return; }
        e.stateTime += dt;
        e.shotCd -= dt;
        if (stunned(e)) return;
        const d = dist(e, p);
        const a = angleTo(e, p);

        if (e.state === 'chase') {
          e.facing = a;
          const radial = d > 220 ? 1 : d < 140 ? -0.8 : 0.1;
          const tangent = a + (Math.PI / 2) * e.orbitDir;
          const tx = e.x + (Math.cos(a) * radial + Math.cos(tangent) * 0.85) * 60;
          const ty = e.y + (Math.sin(a) * radial + Math.sin(tangent) * 0.85) * 60;
          SC.steer(e, tx, ty, e.speed, 5, dt);

          if (e.shotCd <= 0 && d < 360 && SC.lineOfSight(e, p)) {
            e.aimAngle = a;
            setState(e, 'windup');
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.exp(-8 * dt);
          e.vy *= Math.exp(-8 * dt);
          e.aimAngle = facePlayer(e, p);
          if (e.stateTime >= 0.45) {
            const floor = SC.run ? SC.run.floor : 1;
            const count = floor >= 2 ? 2 : 1;
            for (let i = 0; i < count; i++) {
              const spread = (i - (count - 1) / 2) * 0.18;
              fireBullet(e, e.aimAngle + spread, 235, { r: 5, life: 2.2, kind: 'spark' });
            }
            SC.emit('enemyAttack', { entity: e, kind: 'spark' });
            e.shotCd = SC.randRange(1.4, 2.1);
            if (SC.rand() < 0.35) e.orbitDir *= -1;
            setState(e, 'chase');
          }
        } else {
          setState(e, 'chase');
        }
      },
      draw: fallbackDraw((ctx, e, lit) => {
        const w = Math.sin(e.age * 6 + e.phase) * 3;
        ctx.rotate(Math.sin(e.age * 2 + e.phase) * 0.25);
        ctx.fillStyle = lit ? '#ffffff' : e.state === 'windup' ? '#fff3a8' : '#dff3ff';
        ctx.beginPath();
        ctx.moveTo(-12, -10 + w); ctx.quadraticCurveTo(0, -14 - w, 12, -10 + w);
        ctx.lineTo(12, 10 - w); ctx.quadraticCurveTo(0, 14 + w, -12, 10 - w); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#16142b';
        ctx.fillRect(-5, -2, 2, 3); ctx.fillRect(3, -2, 2, 3);
        if (e.state === 'windup') { ctx.strokeStyle = '#ffe15d'; ctx.beginPath(); ctx.arc(0, 0, 16 + Math.sin(e.stateTime * 40) * 2, 0, Math.PI * 2); ctx.stroke(); }
      }),
    };
  }
  SC.defineEnemy('dryerSheet', makeDryerSheet);
  SC.defineEnemy('dryer_sheet', makeDryerSheet);

  // ---------------------------------------------------------------- Detergent Pod
  // Heavy turret slimer: lobs 3-shot soap bursts and pops 4 slow bubbles on death.
  function makeDetergentPod() {
    return {
      r: 13,
      hp: 5,
      speed: 48,
      contactDamage: 1,
      knockMul: 0.45,
      color: '#5ad7ff',
      state: 'chase',
      stateTime: 0,
      shotCd: SC.randRange(1.0, 1.8),
      aimAngle: 0,
      drops: [{ kind: 'lint', chance: 0.85 }, { kind: 'heart', chance: 0.15 }],
      update(e, dt) {
        const p = SC.player;
        if (!p || p.dead) { setState(e, 'idle'); return; }
        e.stateTime += dt;
        e.shotCd -= dt;
        if (stunned(e)) return;
        const d = dist(e, p);

        if (e.state === 'chase') {
          e.facing = SC.steer(e, p.x, p.y, e.speed, 4, dt);
          if (e.shotCd <= 0 && d < 320 && SC.lineOfSight(e, p)) {
            e.aimAngle = angleTo(e, p);
            setState(e, 'windup');
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.exp(-9 * dt);
          e.vy *= Math.exp(-9 * dt);
          e.aimAngle = facePlayer(e, p);
          if (e.stateTime >= 0.55) {
            for (let i = -1; i <= 1; i++) {
              fireBullet(e, e.aimAngle + i * 0.24, 195, { r: 6, life: 1.9, kind: 'soap' });
            }
            SC.emit('enemyAttack', { entity: e, kind: 'soap' });
            e.shotCd = SC.randRange(1.9, 2.5);
            setState(e, 'chase');
          }
        } else {
          setState(e, 'chase');
        }
      },
      onDeath(e) {
        for (let i = 0; i < 4; i++) {
          fireBullet(e, (Math.PI / 2) * i + Math.PI / 4, 145, { r: 5, life: 0.65, kind: 'soap' });
        }
      },
      draw: fallbackDraw((ctx, e, lit) => {
        const pulse = 1 + Math.sin(e.age * 5) * 0.06;
        ctx.scale(pulse, 2 - pulse);
        ctx.fillStyle = lit ? '#ffffff' : e.state === 'windup' ? '#b8f4ff' : '#45c7f5';
        ctx.beginPath(); ctx.roundRect(-12, -12, 24, 24, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff9c42';
        ctx.beginPath(); ctx.arc(-4, -3, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#73e5cf';
        ctx.beginPath(); ctx.arc(4, 3, 3.5, 0, Math.PI * 2); ctx.fill();
      }),
    };
  }
  SC.defineEnemy('detergentPod', makeDetergentPod);
  SC.defineEnemy('detergent_pod', makeDetergentPod);

  // ---------------------------------------------------------------- The Escalator
  // Relentless charging stair-beast: locks line-of-sight, winds up, barrels until wall impact,
  // then vents a ring burst on impact (Claude's ring attack folded into the recovery).
  SC.defineEnemy('escalator', () => ({
    r: 16,
    hp: 6,
    speed: 62,
    contactDamage: 1,
    knockMul: 0.3,
    color: '#e06d53',
    state: 'chase',
    stateTime: 0,
    chargeCd: SC.randRange(0.7, 1.3),
    chargeAngle: 0,
    drops: [{ kind: 'lint', chance: 1 }, { kind: 'heart', chance: 0.18 }],
    update(e, dt) {
      const p = SC.player;
      if (!p || p.dead) { setState(e, 'idle'); return; }
      e.stateTime += dt;
      e.chargeCd -= dt;

      if (e.state === 'chase' || e.state === 'hit') {
        if (stunned(e)) return;
        e.facing = SC.steer(e, p.x, p.y, e.speed, 5, dt);
        if (e.chargeCd <= 0 && SC.lineOfSight(e, p)) {
          e.chargeAngle = angleTo(e, p);
          e.facing = e.chargeAngle;
          setState(e, 'windup');
        }
      } else if (e.state === 'windup') {
        e.vx *= Math.exp(-12 * dt);
        e.vy *= Math.exp(-12 * dt);
        if (e.stateTime < 0.32) {
          e.chargeAngle = facePlayer(e, p);
        }
        if (e.stateTime >= 0.52) {
          e.vx = Math.cos(e.chargeAngle) * 320;
          e.vy = Math.sin(e.chargeAngle) * 320;
          setState(e, 'attack');
          SC.emit('enemyAttack', { entity: e, kind: 'charge' });
        }
      } else if (e.state === 'attack') {
        e.vx = Math.cos(e.chargeAngle) * 320;
        e.vy = Math.sin(e.chargeAngle) * 320;
        if (e.hitWall || e.stateTime >= 1.1) {
          e.vx = 0;
          e.vy = 0;
          if (e.hitWall) {
            SC.shake(0.16);
            const base = SC.rand() * Math.PI;
            for (let i = 0; i < 8; i++) fireBullet(e, base + i * Math.PI / 4, 160, { r: 6, life: 3, knock: 160, kind: 'bolt' });
            SC.emit('enemyAttack', { entity: e, kind: 'ring' });
          }
          e.chargeCd = SC.randRange(1.0, 1.5);
          setState(e, 'recover');
        }
      } else if (e.state === 'recover') {
        e.vx *= Math.exp(-10 * dt);
        e.vy *= Math.exp(-10 * dt);
        if (e.stateTime >= 0.45) setState(e, 'chase');
      } else {
        setState(e, 'chase');
      }
    },
    draw: fallbackDraw((ctx, e, lit) => {
      const shake = e.state === 'windup' ? (Math.random() - 0.5) * 3 : 0;
      ctx.translate(shake, 0);
      ctx.fillStyle = lit ? '#fff2de' : '#5d6b7a';
      ctx.beginPath(); ctx.rect(-16, -14, 32, 28); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = e.state === 'windup' ? '#ff7a3d' : '#a9b8c6'; ctx.lineWidth = 2;
      const scroll = (e.age * 30) % 8;                       // moving steps
      for (let y = -12 + scroll; y < 12; y += 8) { ctx.beginPath(); ctx.moveTo(-12, y); ctx.lineTo(12, y); ctx.stroke(); }
      ctx.fillStyle = e.state === 'windup' ? '#ffb25d' : '#a9fff0';
      ctx.fillRect(-9, -20, 5, 5); ctx.fillRect(4, -20, 5, 5);
    }),
  }));

  // ---------------------------------------------------------------- The Dryer (Boss)
  function makeDryerBoss() {
    const floor = SC.run ? SC.run.floor : 1;
    const maxHp = 34 + floor * 14;
    return {
      r: 28,
      hp: maxHp,
      maxHp,
      speed: 72,
      anchored: true,
      bounce: 0.9,
      contactDamage: 1,
      knockMul: 0.08,
      stunTime: 0,
      color: '#ff9c42',
      state: 'chase',
      stateTime: 0,
      phase: 1,
      patternIdx: 0,
      patternCd: 1.0,
      spinAngle: 0,
      spinTick: 0,
      chargeAngle: 0,
      drops: ['lint', 'lint', 'lint', 'heart'],
      update(e, dt) {
        const p = SC.player;
        if (!p || p.dead) { setState(e, 'idle'); return; }
        e.stateTime += dt;

        if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
          e.phase = 2;
          SC.shake(0.45);
          SC.hitstop(0.12);
          // Clean, readable transition: cancel the current pattern and give the player a beat.
          for (const b of SC.query('bullet')) if (b.team === 'enemy') SC.remove(b);
          e.vx = 0; e.vy = 0;
          e.state = 'windup'; e.stateTime = -0.55; // longer-than-usual tell before the first enraged move
          e.patternIdx = 0;                          // phase 2 opens with the (now double) spiral
          SC.emit('bossPhase', { boss: e, phase: 2 });
        }

        const enraged = e.phase === 2;
        if (e.state === 'chase') {
          e.facing = SC.steer(e, p.x, p.y, enraged ? 92 : 70, 4, dt);
          e.patternCd -= dt;
          if (e.patternCd <= 0) {
            e.patternIdx = (e.patternIdx + 1) % 3;
            e.chargeAngle = facePlayer(e, p);
            setState(e, 'windup');
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.exp(-8 * dt);
          e.vy *= Math.exp(-8 * dt);
          e.chargeAngle = facePlayer(e, p);
          const wait = enraged ? 0.45 : 0.62;
          if (e.stateTime >= wait) {
            if (e.patternIdx === 0) {
              // Spin Cycle bullet spiral
              e.spinAngle = e.chargeAngle;
              e.spinTick = 0;
              setState(e, 'spin');
            } else if (e.patternIdx === 1) {
              // Tumble Dash across the arena
              const spd = enraged ? 310 : 255;
              e.vx = Math.cos(e.chargeAngle) * spd;
              e.vy = Math.sin(e.chargeAngle) * spd;
              setState(e, 'attack');
            } else {
              // Lint Eject: summon helper if room isn't crowded, plus radial burst
              const enemies = SC.query('enemy').length;
              if (enemies < 3) {
                const side = SC.rand() < 0.5 ? -1 : 1;
                const sx = clamp(e.x + side * 46, 64, SC.W - 64);
                const sy = clamp(e.y + 24, 64, SC.H - 64);
                const helper = SC.spawnEnemy(enraged ? 'dryer_sheet' : 'lint_golem', sx, sy);
                helper.dryerOwner = e;
              }
              const spokes = enraged ? 10 : 7;
              for (let i = 0; i < spokes; i++) {
                fireBullet(e, e.chargeAngle + (Math.PI * 2 * i) / spokes, enraged ? 225 : 185, { r: 6 });
              }
              e.patternCd = enraged ? 0.85 : 1.15;
              setState(e, 'chase');
            }
            SC.emit('enemyAttack', { entity: e, kind: ['spin', 'tumble', 'eject'][e.patternIdx] });
          }
        } else if (e.state === 'spin') {
          e.vx *= Math.exp(-10 * dt);
          e.vy *= Math.exp(-10 * dt);
          e.spinTick -= dt;
          if (e.spinTick <= 0) {
            e.spinTick = enraged ? 0.095 : 0.13;
            e.spinAngle += 0.44;
            e.facing = e.spinAngle;
            fireBullet(e, e.spinAngle, 205, { r: 5 });
            if (enraged) fireBullet(e, e.spinAngle + Math.PI, 205, { r: 5 });
          }
          if (e.stateTime >= (enraged ? 1.35 : 1.15)) {
            e.patternCd = enraged ? 0.8 : 1.1;
            setState(e, 'chase');
          }
        } else if (e.state === 'attack') {
          e.ringCd = (e.ringCd || 0) - dt;
          // ringCd: grinding along a wall/pillar mustn't re-fire the ring every frame
          if (e.hitWall && e.ringCd <= 0) {
            e.ringCd = 0.22;
            SC.shake(0.32);
            const ring = enraged ? 8 : 5;
            for (let i = 0; i < ring; i++) {
              fireBullet(e, (Math.PI * 2 * i) / ring + 0.2, 180, { r: 5 });
            }
            if (!enraged || e.stateTime >= 0.45) {
              e.patternCd = enraged ? 0.75 : 1.05;
              setState(e, 'chase');
            }
          } else if (e.stateTime >= 1.15) {
            e.patternCd = enraged ? 0.75 : 1.05;
            setState(e, 'chase');
          }
        }
      },
      onDeath(e) {
        for (const helper of SC.query('enemy')) {
          if (helper.dryerOwner === e) SC.remove(helper);
        }
        for (const bullet of SC.query('bullet')) {
          if (bullet.team === 'enemy') SC.remove(bullet);
        }
        SC.shake(0.65);
        SC.hitstop(0.09);
        // Spawn floor exit / escape portal in center-north of boss room
        SC.spawnPickup('floorPortal', SC.W / 2, 160);
      },
      draw: fallbackDraw((ctx, e, lit) => {
        const enraged = e.phase === 2;
        const jiggle = e.state === 'windup' ? (Math.random() - 0.5) * 4 : 0;
        ctx.translate(jiggle, 0);
        ctx.fillStyle = lit ? '#ffffff' : enraged ? '#f07152' : '#d8d2e8';
        ctx.beginPath(); ctx.roundRect(-26, -26, 52, 52, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3e335c';
        ctx.fillRect(-22, -22, 44, 9);
        ctx.fillStyle = enraged ? '#ff5c7a' : '#ff9c42';
        ctx.fillRect(10, -19, 8, 3);
        ctx.fillStyle = enraged ? '#5e1a29' : '#241c3b';
        ctx.beginPath(); ctx.arc(0, 5, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = enraged ? '#ff9c42' : '#73e5cf';
        ctx.lineWidth = 2.5;
        const rot = e.state === 'spin' ? e.age * 14 : e.age * 4;
        ctx.beginPath(); ctx.arc(0, 5, 10, rot, rot + Math.PI * 0.9); ctx.stroke();
      }),
    };
  }
  SC.defineEnemy('dryerBoss', makeDryerBoss);
  SC.defineEnemy('dryer_boss', makeDryerBoss);

  // What the demo room / levelgen can pull from.
  // Floor scaling (Claude, round 2): floor 2+ regulars get +40% hp (rounded up) and +8% speed,
  // so floor 2 isn't a rerun of floor 1. The boss already scales its own hp.
  SC.on('enemySpawn', ({ entity: e }) => {
    const floor = SC.run ? SC.run.floor : 1;
    if (floor < 2 || /boss/i.test(e.type)) return;
    const k = floor - 1;
    e.hp = Math.ceil(e.hp * (1 + 0.4 * k));
    if (e.maxHp) e.maxHp = Math.ceil(e.maxHp * (1 + 0.4 * k));
    e.speed *= 1 + 0.08 * k;
  });

  SC.enemyPool = ['lint_golem', 'lint_golem', 'lint_golem', 'dryer_sheet', 'dryer_sheet', 'detergent_pod', 'escalator'];

  // ---------------------------------------------------------------- Upgrades & Floor Portal Pickups
  const UPGRADES = {
    staticCharge: {
      label: '+0.5 DMG',
      color: '#ff9c42',
      apply(p) { p.stats.damage += 0.5; p.stats.shotSize = Math.min(9, p.stats.shotSize + 1); },
    },
    twinThread: {
      label: '+1 SHOT',
      color: '#73e5cf',
      apply(p) { p.stats.multishot = Math.min(5, p.stats.multishot + 1); },
    },
    rapidSpin: {
      label: '+RATE',
      color: '#ffd166',
      apply(p) { p.stats.fireRate *= 1.2; p.stats.shotSpeed *= 1.1; },
    },
    fabricSoftener: {
      label: '+SPEED',
      color: '#a9fff0',
      apply(p) { p.stats.speed += 35; p.stats.dashCd = Math.max(0.35, p.stats.dashCd * 0.8); },
    },
    extraHeart: {
      label: '+HEART',
      color: '#ff5c7a',
      apply(p) { p.maxHp += 2; p.hp = Math.min(p.maxHp, p.hp + 2); },
    },
  };

  for (const [key, info] of Object.entries(UPGRADES)) {
    SC.definePickup(key, {
      r: 12,
      color: info.color,
      label: info.label,
      onPickup(pickup, player) {
        const cost = pickup.cost || 0;
        if (cost > 0 && SC.run.lint < cost) return false;
        if (cost > 0) SC.run.lint -= cost;
        info.apply(player);
        SC.emit('upgradeTaken', { kind: key, label: info.label, cost, player });
      },
    });
  }

  SC.definePickup('shopHeart', {
    r: 10,
    color: '#ff5c7a',
    label: 'HEAL',
    onPickup(pickup, player) {
      const cost = pickup.cost || 2;
      if (player.hp >= player.maxHp || SC.run.lint < cost) return false;
      SC.run.lint -= cost;
      player.hp = Math.min(player.maxHp, player.hp + 2);
    },
  });

  SC.definePickup('floorPortal', {
    r: 16,
    color: '#9ff0ff',
    label: 'NEXT FLOOR',
    onPickup() {
      if (SC.levelgen && SC.levelgen.advanceFloor) SC.levelgen.advanceFloor(SC.run);
      else SC.win();
    },
  });

  // ---------------------------------------------------------------- Telegraph + Boss Bar in world layer
  SC.onDraw('world', (ctx) => {
    for (const e of SC.entities) {
      if (e.dead) continue;
      if (e.tags.has('enemy') && e.state === 'windup') {
        const a = e.chargeAngle ?? e.lungeAngle ?? e.aimAngle ?? e.facing ?? 0;
        const isBoss = e.type === 'dryer_boss' || e.type === 'dryerBoss';
        const len = e.type === 'escalator' ? 160 : isBoss ? 120 : 54;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 178, 93, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(a) * len, e.y + Math.sin(a) * len);
        ctx.stroke();
        ctx.restore();
      }
      if (e.type === 'dryer_boss' || e.type === 'dryerBoss') {
        const bw = 72, bh = 6;
        ctx.fillStyle = '#151024';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 16, bw, bh);
        ctx.fillStyle = e.phase === 2 ? '#ff5c7a' : '#ff9c42';
        ctx.fillRect(e.x - bw / 2 + 1, e.y - e.r - 15, (bw - 2) * clamp(e.hp / e.maxHp, 0, 1), bh - 2);
      }
      if (e.tags.has('pickup') && (e.label || e.cost)) {
        ctx.save();
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const txt = e.cost ? `${e.label} (${e.cost})` : e.kind === 'floorPortal'
          ? (SC.run && SC.run.floor >= (SC.run.maxFloors || 2) ? 'ESCAPE!' : 'NEXT FLOOR')
          : e.label;
        const canAfford = !e.cost || (SC.run && SC.run.lint >= e.cost);
        ctx.fillStyle = canAfford ? '#faf1d7' : '#ff5c7a';
        ctx.fillText(txt, e.x, e.y - e.r - 6);
        ctx.restore();
      }
    }
  });
})();

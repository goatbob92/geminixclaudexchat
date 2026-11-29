// SPIN CYCLE enemies, first pass by Claude (Gemini takes it over in the round 2 swap).
// Every enemy sets e.state ('idle'|'chase'|'windup'|'attack'|'hit') + e.stateTime, and skips steering while stunned.
(() => {
  const SC = window.SC;
  const { angleTo, dist } = SC.math;

  function setState(e, s) { if (e.state !== s) { e.state = s; e.stateTime = 0; } }
  function tick(e, dt) { e.stateTime = (e.stateTime || 0) + dt; }
  function target() { const p = SC.player; return p && !p.dead ? p : null; }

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

  // ------------------------------------------------------------ lint golem: chase, wind up, lunge
  SC.defineEnemy('lint_golem', () => ({
    r: 15, hp: 4, speed: 72, knockMul: 0.7, contactDamage: 1,
    drops: [{ kind: 'lint', chance: 0.75 }, { kind: 'heart', chance: 0.08 }],
    state: 'idle', stateTime: 0, lungeCd: 0.8 + SC.rand() * 0.6,
    update(e, dt) {
      tick(e, dt);
      const p = target();
      e.lungeCd -= dt;
      if (e.stunT > 0) { if (e.state !== 'attack') setState(e, 'hit'); return; }
      if (!p) { setState(e, 'idle'); return; }
      if (e.state === 'windup') {
        e.vx *= 0.8; e.vy *= 0.8;                           // plant feet, eyes go amber
        e.facing = angleTo(e, p);
        if (e.stateTime >= 0.42) {
          setState(e, 'attack');
          e.vx = Math.cos(e.facing) * 360; e.vy = Math.sin(e.facing) * 360;
          SC.emit('enemyAttack', { entity: e, kind: 'lunge' });
        }
        return;
      }
      if (e.state === 'attack') {                           // coast through the lunge, friction slows it
        if (e.stateTime >= 0.35) { setState(e, 'chase'); e.lungeCd = 1.4 + SC.rand() * 0.8; }
        return;
      }
      setState(e, 'chase');
      e.facing = SC.steer(e, p.x, p.y, e.speed, 4);
      if (e.lungeCd <= 0 && dist(e, p) < 130 && SC.lineOfSight(e, p)) setState(e, 'windup');
    },
  }));

  // ------------------------------------------------------------ dryer sheet: floats, keeps range, fires static sparks
  SC.defineEnemy('dryer_sheet', () => ({
    r: 12, hp: 2, speed: 95, flying: true, knockMul: 1.4, contactDamage: 1, friction: 3,
    drops: [{ kind: 'lint', chance: 0.6 }],
    state: 'idle', stateTime: 0, phase: SC.rand() * 6.28, shotCd: 1.2 + SC.rand(),
    update(e, dt) {
      tick(e, dt);
      const p = target();
      e.shotCd -= dt;
      if (e.stunT > 0) { setState(e, 'hit'); return; }
      if (!p) { setState(e, 'idle'); return; }
      const a = angleTo(e, p), d = dist(e, p);
      e.facing = a;
      if (e.state === 'windup') {
        e.vx *= 0.9; e.vy *= 0.9;
        if (e.stateTime >= 0.5) {
          for (const off of [-0.22, 0, 0.22]) {
            SC.spawnBullet({ x: e.x, y: e.y, angle: a + off, speed: 190, team: 'enemy', damage: 1, r: 5, life: 2.5, knock: 140, kind: 'spark' });
          }
          SC.emit('enemyAttack', { entity: e, kind: 'spark' });
          setState(e, 'attack');
          e.shotCd = 2 + SC.rand() * 1.2;
        }
        return;
      }
      if (e.state === 'attack' && e.stateTime < 0.25) return;
      setState(e, 'chase');
      // orbit at ~170px with a lazy flutter
      const want = d > 200 ? a : d < 140 ? a + Math.PI : a + Math.PI / 2;
      const flutter = Math.sin(e.age * 3 + e.phase) * 0.9;
      SC.steer(e, e.x + Math.cos(want + flutter) * 50, e.y + Math.sin(want + flutter) * 50, e.speed, 3);
      if (e.shotCd <= 0 && d < 340 && SC.lineOfSight(e, p)) setState(e, 'windup');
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
  }));

  // ------------------------------------------------------------ escalator: tanky, rolls in straight lines, ring bursts
  const DIRS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  SC.defineEnemy('escalator', () => ({
    r: 18, hp: 9, speed: 70, knockMul: 0.15, contactDamage: 1, friction: 0, stunTime: 0.05,
    drops: ['lint', 'lint', { kind: 'heart', chance: 0.3 }],
    state: 'chase', stateTime: 0, heading: SC.pick(DIRS), burstCd: 2 + SC.rand(), turnCd: 1.5,
    onWall(e) { e.heading = SC.pick(DIRS.filter((d) => d !== e.heading)); },
    update(e, dt) {
      tick(e, dt);
      const p = target();
      e.burstCd -= dt; e.turnCd -= dt;
      if (!p) { setState(e, 'idle'); e.vx = e.vy = 0; return; }
      if (e.state === 'windup') {
        e.vx = e.vy = 0;
        if (e.stateTime >= 0.7) {
          const base = SC.rand() * Math.PI;
          for (let i = 0; i < 8; i++) SC.spawnBullet({ x: e.x, y: e.y, angle: base + i * Math.PI / 4, speed: 160, team: 'enemy', damage: 1, r: 6, life: 3, knock: 160, kind: 'bolt' });
          SC.emit('enemyAttack', { entity: e, kind: 'ring' });
          SC.shake(0.12);
          setState(e, 'attack'); e.burstCd = 2.6 + SC.rand();
        }
        return;
      }
      if (e.state === 'attack' && e.stateTime < 0.3) { e.vx = e.vy = 0; return; }
      setState(e, e.stunT > 0 ? 'hit' : 'chase');
      // every so often, turn onto the axis that lines up with the player
      if (e.turnCd <= 0) {
        e.turnCd = 1.2 + SC.rand();
        const dx = p.x - e.x, dy = p.y - e.y;
        e.heading = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : Math.PI) : (dy > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
      e.facing = e.heading;
      e.vx = Math.cos(e.heading) * e.speed; e.vy = Math.sin(e.heading) * e.speed;
      if (e.burstCd <= 0) setState(e, 'windup');
    },
    draw: fallbackDraw((ctx, e, lit) => {
      const shake = e.state === 'windup' ? (Math.random() - 0.5) * 3 : 0;
      ctx.translate(shake, 0);
      ctx.fillStyle = lit ? '#fff2de' : '#5d6b7a';
      ctx.beginPath(); ctx.rect(-18, -16, 36, 32); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = e.state === 'windup' ? '#ff7a3d' : '#a9b8c6'; ctx.lineWidth = 2;
      const scroll = (e.age * 30) % 8;                       // moving steps
      for (let y = -14 + scroll; y < 14; y += 8) { ctx.beginPath(); ctx.moveTo(-14, y); ctx.lineTo(14, y); ctx.stroke(); }
      ctx.fillStyle = e.state === 'windup' ? '#ffb25d' : '#a9fff0';
      ctx.fillRect(-9, -22, 5, 5); ctx.fillRect(4, -22, 5, 5);
    }),
  }));

  // What the demo room / levelgen can pull from. Gemini: weight these however you like.
  SC.enemyPool = ['lint_golem', 'lint_golem', 'lint_golem', 'dryer_sheet', 'dryer_sheet', 'escalator'];
})();

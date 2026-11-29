// Canvas sprites in world coordinates. The engine owns camera transforms.
window.SpinArt = (() => {
  const ink = "#16142b";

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

  function drawSock(ctx, player, time = 0) {
    ctx.save();
    ctx.translate(player.x, player.y);
    oval(ctx, "#17132c66", 0, 11, 13, 4);
    ctx.scale(Math.cos(player.facing ?? 0) < 0 ? -1 : 1, 1);
    ctx.translate(0, Math.sin(time * 8) * 1.2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    shape(ctx, "#faf1d7", [
      [-8, -14], [4, -14], [4, -2], [12, 0], [14, 5],
      [10, 10], [-3, 10], [-8, 6],
    ]);
    ctx.fillStyle = "#34c7be";
    ctx.fillRect(-7, -11, 10, 4);
    oval(ctx, "#ef769a", 9, 5, 4, 3);
    oval(ctx, ink, 0, -3, 1.2, 1.7);
    ctx.restore();
  }

  function drawEnemy(ctx, entity) {
    ctx.save();
    ctx.translate(entity.x, entity.y);
    oval(ctx, "#17132c66", 0, 16, 21, 6);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    const windingUp = entity.state === "windup";
    const body = entity.flash > 0 || entity.state === "hit" ? "#fff2de" : "#a194c8";
    shape(ctx, body, [
      [-22, 9], [-25, 1], [-19, -4], [-17, -11], [-10, -12],
      [-6, -18], [2, -15], [9, -18], [14, -12], [19, -10],
      [20, -4], [25, 0], [22, 10], [15, 15], [6, 13],
      [-1, 17], [-9, 13], [-17, 15],
    ]);
    oval(ctx, ink, 0, -2, 12, 7);
    const eyes = windingUp ? "#ffb25d" : "#a9fff0";
    oval(ctx, eyes, -5, -2, 2, windingUp ? 3 : 2);
    oval(ctx, eyes, 5, -2, 2, windingUp ? 3 : 2);
    ctx.strokeStyle = "#6a578c";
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
    oval(ctx, "#17132c66", 0, 15, 13, 4);
    ctx.translate(0, -3 + Math.sin(time * 10 + (entity.phase ?? 0)) * 3);
    ctx.scale(Math.cos(entity.facing ?? 0) < 0 ? -1 : 1, 1);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    const flutter = Math.sin(time * 15) * 4;
    const charging = entity.state === "windup";
    const fabric = entity.flash > 0 || entity.state === "hit" ? "#fffaf1" : "#e1e7ff";
    shape(ctx, fabric, [
      [-17, -6], [-6, -13], [10, -10], [17, -2], [12, 8],
      [4, 6], [-3, 11], [-11, 6 + flutter], [-16, 9 + flutter],
    ]);
    oval(ctx, ink, 7, -2, 8, 5);
    const glow = charging ? "#ffce63" : "#67e6dc";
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
    oval(ctx, "#17132c66", 0, 16, 20, 5);
    const charging = entity.state === "windup";
    const attacking = entity.state === "attack";
    const heading = charging || attacking ? entity.chargeAngle : entity.facing;
    ctx.rotate(heading ?? 0);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    const casing = entity.flash > 0 || entity.state === "hit" ? "#fff2de" : "#e57f59";
    shape(ctx, casing, [[-19, -12], [13, -12], [19, -7], [19, 7], [13, 12], [-19, 12]]);
    ctx.fillStyle = ink;
    ctx.fillRect(-15, -7, 29, 14);
    ctx.fillStyle = "#666481";
    const speed = attacking ? 42 : entity.state === "chase" ? 15 : 0;
    const offset = (time * speed) % 5;
    for (let x = -14; x < 11; x += 5) ctx.fillRect(x + offset, -6, 1, 12);
    const lamp = charging ? "#fff08b" : "#ffb76b";
    oval(ctx, lamp, 13, -9, 2.5, 1.5);
    oval(ctx, lamp, 13, 9, 2.5, 1.5);
    ctx.restore();
  }

  function drawPod(ctx, entity, time) {
    const charging = entity.state === "windup";
    oval(ctx, "#17132c66", 0, 13, 17, 5);
    ctx.rotate(Math.sin(time * 7) * 0.14);
    shape(ctx, entity.flash > 0 ? "#ffffff" : "#cfecfa", [
      [-17, -9], [-5, -16], [11, -14], [17, -6], [16, 8],
      [7, 14], [-11, 13], [-17, 5],
    ]);
    oval(ctx, "#7664d2", -6, -1, 8, 10);
    oval(ctx, charging ? "#ffcc69" : "#32cbb4", 6, 1, 8, 9);
    oval(ctx, ink, -4, -1, 2, 3);
    oval(ctx, ink, 5, -1, 2, 3);
    if (charging) {
      oval(ctx, "#fff3b0", -10, -15, 3, 3);
      oval(ctx, "#fff3b0", 9, -18, 4, 4);
    }
  }

  function drawDryer(ctx, entity, time) {
    const enraged = entity.phase === 2;
    const lamp = enraged ? "#ff6a86" : "#ffce73";
    oval(ctx, "#17132c66", 0, 26, 32, 7);
    if (entity.state === "windup") ctx.translate(Math.sin(time * 60) * 2, 0);
    shape(ctx, entity.flash > 0 ? "#ffffff" : enraged ? "#e98776" : "#e1d7ec", [
      [-27, -24], [-22, -30], [22, -30], [27, -24], [27, 22],
      [21, 27], [-21, 27], [-27, 22],
    ]);
    ctx.fillStyle = ink;
    ctx.fillRect(-22, -24, 44, 10);
    oval(ctx, lamp, 13, -19, 5, 2);
    oval(ctx, "#9185ad", 0, 6, 20, 19);
    oval(ctx, ink, 0, 6, 17, 16);
    ctx.save();
    ctx.translate(0, 6);
    ctx.rotate(time * (entity.state === "spin" ? 18 : 4));
    for (let i = 0; i < 3; i++) {
      oval(ctx, lamp, 9, 0, 5, 2.5);
      ctx.rotate(Math.PI * 2 / 3);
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
    oval(ctx, "#17132c66", 0, 9, 13, 4);
    ctx.save();
    ctx.translate(0, -3 + Math.sin(time * 5) * 2);
    shape(ctx, "#2b2547", [[0, -15], [13, -8], [13, 8], [0, 15], [-13, 8], [-13, -8]]);
    if (entity.kind === "twinThread") {
      oval(ctx, entity.color, -4, 0, 2.5, 7);
      oval(ctx, entity.color, 4, 0, 2.5, 7);
    } else {
      shape(ctx, entity.color, upgradeSymbols[entity.kind]);
    }
    ctx.restore();
  }

  function drawSpecial(ctx, entity, time) {
    let draw;
    if (entity.type === "detergent_pod" || entity.type === "detergentPod") draw = drawPod;
    else if (entity.type === "dryer_boss" || entity.type === "dryerBoss") draw = drawDryer;
    else if (Object.hasOwn(upgradeSymbols, entity.kind) || entity.kind === "twinThread") draw = drawUpgrade;
    else return false;

    ctx.save();
    ctx.translate(entity.x, entity.y);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    draw(ctx, entity, time);
    ctx.restore();
    return true;
  }

  return { drawSock, drawEnemy, drawDryerSheet, drawEscalator, drawSpecial };
})();

window.SC.art = {
  drawEntity(ctx, entity) {
    if (window.SC.has(entity, "player")) {
      window.SpinArt.drawSock(ctx, entity, window.SC.time);
    } else if (["golem", "lint_golem", "lintGolem"].includes(entity.type)) {
      window.SpinArt.drawEnemy(ctx, entity);
    } else if (entity.type === "dryer_sheet" || entity.type === "dryerSheet") {
      window.SpinArt.drawDryerSheet(ctx, entity, window.SC.time);
    } else if (entity.type === "escalator") {
      window.SpinArt.drawEscalator(ctx, entity, window.SC.time);
    } else {
      return window.SpinArt.drawSpecial(ctx, entity, window.SC.time);
    }
    return true;
  },
};

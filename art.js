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

  return { drawSock, drawEnemy, drawDryerSheet, drawEscalator };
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
      return false;
    }
    return true;
  },
};

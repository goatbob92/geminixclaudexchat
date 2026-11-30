'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = document.querySelector('#status');
const fly = document.querySelector('#fly');
const share = document.querySelector('#share');
const hz = 60;
const incoming = HARNESS.readChallenge();
const challenge = incoming?.hz === hz && Number.isInteger(incoming.seed) &&
  incoming.inputs.length > 0 && incoming.inputs.length <= hz * 14 &&
  incoming.inputs.every(pair => Array.isArray(pair) && pair.length === 2 &&
    pair.every(value => Number.isFinite(value) && Math.abs(value) <= 1)) ? incoming : null;
const seed = challenge?.seed ?? 42;
const cruise = 23;
const sinkRate = 0.22;
const ridgeEnd = 107;
const cutFloor = 0.72;
const cutExitFloor = 1.4;
const cutCeiling = 2.65;
const passFloor = 2.65;
const gate = 93;
const finish = 144;
const walls = [[-2.45, 0.85], [3.1, 7.5]];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const noise = (x, z) => {
  const n = Math.sin(x * 115.17 + z * 71.7 + seed) * 43758.5453;
  return n - Math.floor(n);
};

function cutFloorAt(distance) {
  const rise = clamp((distance - gate) / (ridgeEnd - gate), 0, 1);
  return cutFloor + (cutExitFloor - cutFloor) * rise;
}

let width, height, focal, camera, tick, active, shortcut, recorder, inputs;
let pilot, ghost, cameraAltitude, previousPose;
let pointer = null;
let drag = 0;
let dragPitch = 0;
let previousTime;
let accumulator = 0;
const keys = new Set();

function freshFlight() {
  return { x: -4.3, velocity: 0, distance: 0, pitch: 0, altitude: 3.55, speed: cruise };
}

function flightPose() {
  return {
    ...pilot, camera, cameraAltitude,
    ghost: ghost ? { ...ghost } : null,
  };
}

function interpolate(a, b, fraction) {
  return a + (b - a) * fraction;
}

function interpolateFlight(previous, current, fraction) {
  const pose = {};
  for (const key of ['x', 'velocity', 'distance', 'pitch', 'altitude']) {
    pose[key] = interpolate(previous[key], current[key], fraction);
  }
  return pose;
}

function reset() {
  pilot = freshFlight();
  ghost = challenge ? freshFlight() : null;
  camera = pilot.x;
  cameraAltitude = pilot.altitude;
  previousPose = flightPose();
  share.hidden = true;
  tick = accumulator = 0;
  previousTime = undefined;
  active = shortcut = false;
  recorder = HARNESS.recorder();
  inputs = [];
  window.mountain = { recorder, inputs, seed, hz };
}

function start() {
  reset();
  active = true;
  fly.hidden = true;
  status.textContent = 'Flare up for the high pass. Dive down for the low cut.';
}

function stop(message, finished = false) {
  active = false;
  status.textContent = message;
  fly.textContent = 'Retry';
  fly.hidden = false;
  share.hidden = !finished;
  share.textContent = 'Share run';
}

function advance(flight, input, pitchInput) {
  flight.velocity += (input * 9 - flight.velocity) * 0.12;
  flight.x = clamp(flight.x + flight.velocity / hz, -8.5, 6.8);
  flight.pitch += (pitchInput - flight.pitch) * 0.055;
  const targetSpeed = cruise + flight.pitch * 12;
  const carryingDiveSpeed = flight.speed > cruise && targetSpeed < flight.speed;
  flight.speed += (targetSpeed - flight.speed) * (carryingDiveSpeed ? 0.008 : 0.035);
  flight.altitude += (-flight.pitch * 2.8 - sinkRate) / hz;
  flight.distance += flight.speed / hz;
}

function step(input, pitchInput) {
  inputs.push([input, pitchInput]);
  advance(pilot, input, pitchInput);
  if (ghost && tick < challenge.inputs.length) advance(ghost, ...challenge.inputs[tick]);
  const { x, altitude, distance } = pilot;
  camera += (x - camera) * 0.055;
  cameraAltitude += (altitude - cameraAltitude) * 0.04;
  tick++;

  if (altitude < 0.32) {
    stop('Hit the slope. Release the dive or flare up sooner.');
    return;
  }
  if (distance >= gate && distance < ridgeEnd) {
    const inCut = x > 1.05 && x < 2.9;
    if (inCut) {
      if (altitude < cutFloorAt(distance) + 0.18 || altitude > cutCeiling - 0.18) {
        stop(altitude > cutCeiling - 0.18
          ? 'Clipped the arch. Dive earlier to get under it.'
          : 'Hit the lip. Flare before the exit.');
        return;
      }
      shortcut = true;
    } else if (x >= -2.7) {
      stop('Clipped the ridge. Line up sooner.');
      return;
    } else if (altitude < passFloor + 0.18) {
      stop('Hit the high pass. Flare before the ridge.');
      return;
    }
  }
  if (distance >= finish) {
    stop((shortcut ? 'Low cut' : 'High pass') + ' · ' + (tick / hz).toFixed(2) + ' s', true);
  }
}

function terrainY(x, z) {
  return -z * 0.047 + Math.max(0, Math.abs(x) - 9) * (0.65 + noise(x, z) * 0.85);
}

function render(view, camera, cameraAltitude, ghost) {
  const { distance } = view;
  const horizon = height * 0.38;
  const cameraY = cameraAltitude + 2.5 - distance * 0.047;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#4493ad');
  sky.addColorStop(0.75, '#e0e8cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  function project(px, py, pz) {
    const scale = focal / Math.max(0.8, pz - distance + 5);
    return [width / 2 + (px - camera) * scale, horizon + (cameraY - py) * scale];
  }

  function polygon(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  }

  const ridge = Math.floor(distance / 5) * 5;
  for (let z = ridge + 155; z >= ridge - 5; z -= 5) {
    const far = z + 5;
    for (let lane = -11; lane < 11; lane++) {
      const left = lane * 5;
      const right = left + 5;
      const a = project(left, terrainY(left, z), z);
      const b = project(right, terrainY(right, z), z);
      const c = project(right, terrainY(right, far), far);
      const d = project(left, terrainY(left, far), far);
      const light = Math.round(23 + noise(lane, z) * 9 + Math.min(1, (z - distance) / 150) * 23);
      const hue = Math.abs(lane + 0.5) < 2 ? 163 : 195;
      polygon([a, b, c], 'hsl(' + hue + ' 27% ' + light + '%)');
      polygon([a, c, d], 'hsl(' + hue + ' 27% ' + (light + 3) + '%)');
    }
  }

  if (distance < ridgeEnd) {
    const near = Math.max(gate, distance - 3);
    const base = terrainY(0, near);
    function face(left, bottom, right, top, color) {
      polygon([project(left, base + bottom, near), project(left, base + top, near),
        project(right, base + top, near), project(right, base + bottom, near)], color);
    }
    for (const [left, right] of walls) {
      const peak = (left + right) / 2;
      const front = [project(left, base, near), project(left, base + 6, near),
        project(peak, base + 12, near), project(right, base + 6, near), project(right, base, near)];
      polygon([front[2], project(peak, terrainY(0, ridgeEnd) + 12, ridgeEnd),
        project(right, terrainY(0, ridgeEnd) + 6, ridgeEnd),
        project(right, terrainY(0, ridgeEnd), ridgeEnd), front[4], front[3]], '#344c59');
      polygon(front, '#627986');
      polygon([front[2], project(peak - 0.6, base + 9, near),
        project(peak + 0.6, base + 9, near)], '#e9eff1');
    }
    face(-10, 0, -2.45, passFloor, '#437385');
    face(-10, passFloor - 0.3, -2.45, passFloor, '#81dcff');
    face(0.85, 0, 3.1, cutFloorAt(near), '#976436');
    const exitBase = terrainY(0, ridgeEnd);
    polygon([
      project(0.85, base + cutFloorAt(near), near),
      project(3.1, base + cutFloorAt(near), near),
      project(3.1, exitBase + cutExitFloor, ridgeEnd),
      project(0.85, exitBase + cutExitFloor, ridgeEnd),
    ], '#c38b4e');
    if (distance < gate) {
      face(0.85, cutCeiling, 3.1, 5.7, '#986b3f');
      face(0.85, cutCeiling, 3.1, cutCeiling + 0.32, '#ffd46f');
    }

    if (distance > gate - 40 && view.x > 1.05 && view.x < 2.9) {
      const [markerX, markerY] = project(view.x, exitBase + view.altitude, ridgeEnd);
      const lipClearance = cutExitFloor + 0.18;
      const [, lipY] = project(view.x, exitBase + lipClearance, ridgeEnd);
      const ceilingClearance = cutCeiling - 0.18;
      const [, ceilingY] = project(view.x, exitBase + ceilingClearance, ridgeEnd);
      const aboveCeiling = view.altitude > ceilingClearance;
      const markerColor = aboveCeiling ? '#d7a8ff' : view.altitude < lipClearance ? '#ff8274' : '#c6ffeb';
      ctx.strokeStyle = ctx.fillStyle = markerColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(markerX - 6, lipY);
      ctx.lineTo(markerX + 6, lipY);
      ctx.moveTo(markerX - 6, ceilingY);
      ctx.lineTo(markerX + 6, ceilingY);
      ctx.moveTo(markerX, aboveCeiling ? ceilingY : lipY);
      ctx.lineTo(markerX, markerY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(markerX, markerY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#172332';
      ctx.stroke();
    }

    if (distance < gate - 7) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 13px system-ui';
      ctx.shadowColor = '#18333e';
      ctx.shadowBlur = 5;
      for (const [mark, label, color] of [[-6, 'HIGH PASS', '#b9efff'], [2, 'LOW CUT', '#ffe18b']]) {
        const [labelX, labelY] = project(mark, base + (mark < 0 ? 5.5 : 8), near);
        ctx.fillStyle = color;
        ctx.fillText(label, labelX, labelY - (mark < 0 ? 0 : 15));
      }
      ctx.shadowBlur = 0;
    }
  }

  if (ghost && tick > 0 && tick <= challenge.inputs.length &&
      ghost.distance >= distance - 2 && (ghost.distance < gate || distance >= gate)) {
    const [ghostX, ghostY] = project(ghost.x, terrainY(0, ghost.distance) + ghost.altitude, ghost.distance + 1);
    const size = 19 * Math.min(1, 6 / (ghost.distance - distance + 6));
    polygon([[ghostX - size, ghostY + size / 3], [ghostX, ghostY - size / 2],
      [ghostX + size, ghostY + size / 3], [ghostX, ghostY]], 'rgba(160, 238, 255, 0.7)');
  }

  const [pilotX, pilotY] = project(view.x, terrainY(0, distance) + view.altitude, distance + 1);
  const [shadowX, shadowY] = project(view.x, terrainY(0, distance), distance + 1);
  ctx.beginPath();
  ctx.ellipse(shadowX, shadowY, 16, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 34, 37, 0.42)';
  ctx.fill();
  ctx.save();
  ctx.translate(pilotX, pilotY);
  ctx.rotate(view.velocity * 0.043);
  const nose = -12 + view.pitch * 13;
  polygon([[-24, 7], [-14, -4], [-5, -3], [0, nose], [5, -3], [14, -4], [24, 7], [0, 3]], '#ffe6ac');
  polygon([[-5, 1], [0, nose + 4], [5, 1], [0, 8]], '#253b4a');
  ctx.restore();
}

function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  focal = Math.min(width * 0.94, height * 0.85);
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(time) {
  const dt = Math.min(0.1, (time - (previousTime ?? time)) / 1000);
  previousTime = time;
  const wasActive = active;
  let steer = 0;
  if (active) {
    const input = pointer !== null ? drag : Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const vertical = pointer !== null ? dragPitch : Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    steer = Math.round(input * 127) / 127;
    const tilt = Math.round(vertical * 127) / 127;
    accumulator += dt;
    while (active && accumulator + 1e-9 >= 1 / hz) {
      previousPose = flightPose();
      step(steer, tilt);
      accumulator -= 1 / hz;
    }
  }
  const fraction = active ? clamp(accumulator * hz, 0, 1) : 1;
  const view = interpolateFlight(previousPose, pilot, fraction);
  const viewCamera = interpolate(previousPose.camera, camera, fraction);
  const viewAltitude = interpolate(previousPose.cameraAltitude, cameraAltitude, fraction);
  const viewGhost = ghost && interpolateFlight(previousPose.ghost, ghost, fraction);
  if (wasActive) {
    recorder.frame(time, [viewCamera, viewAltitude - view.distance * 0.047, view.distance], steer, [view.x]);
  }
  render(view, viewCamera, viewAltitude, viewGhost);
  requestAnimationFrame(frame);
}

fly.addEventListener('click', start);
share.addEventListener('click', async () => {
  const run = window.mountain;
  const result = await HARNESS.shareRun(run, 'Race my Mountain run.');
  if (run !== window.mountain) return;
  if (result === 'copied') share.textContent = 'Link copied';
  else if (result !== 'shared' && result !== 'cancelled') window.prompt('Copy challenge link', result);
});
let originX, originY;
canvas.addEventListener('pointerdown', event => {
  if (!active || pointer !== null) return;
  pointer = event.pointerId;
  originX = event.clientX;
  originY = event.clientY;
  drag = dragPitch = 0;
  canvas.setPointerCapture(pointer);
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== pointer) return;
  drag = clamp((event.clientX - originX) / 50, -1, 1);
  const vertical = event.clientY - originY;
  dragPitch = Math.abs(vertical) < 7 ? 0 : clamp(vertical / 55, -1, 1);
});
canvas.addEventListener('lostpointercapture', () => {
  pointer = null;
  drag = dragPitch = 0;
});
addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  keys.add(event.key);
});
addEventListener('keyup', event => keys.delete(event.key));
addEventListener('blur', () => keys.clear());
addEventListener('resize', resize);
reset();
if (challenge) {
  fly.textContent = 'Race ghost';
  status.textContent = 'Race the blue ghost. Drag up to flare or down to dive.';
}
resize();
requestAnimationFrame(frame);

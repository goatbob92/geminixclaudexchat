'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = document.querySelector('#status');
const fly = document.querySelector('#fly');
const seed = 42;
const hz = 60;
const cruise = 23;
const ridgeEnd = 107;
const cutFloor = 0.72;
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

let width, height, focal, x, velocity, camera, tick, active, shortcut, recorder, inputs;
let distance, altitude, speed, pitch, cameraAltitude;
let pointer = null;
let drag = 0;
let dragPitch = 0;
let previousTime;
let accumulator = 0;
const keys = new Set();

function reset() {
  x = -4.3;
  velocity = 0;
  camera = x;
  distance = pitch = 0;
  altitude = cameraAltitude = 3.5;
  speed = cruise;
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

function stop(message) {
  active = false;
  status.textContent = message;
  fly.textContent = 'Retry';
  fly.hidden = false;
}

function step(input, pitchInput) {
  inputs.push([input, pitchInput]);
  velocity += (input * 9 - velocity) * 0.12;
  x = clamp(x + velocity / hz, -8.5, 6.8);
  pitch += (pitchInput - pitch) * 0.055;
  speed += (cruise + pitch * 12 - speed) * 0.035;
  altitude += (-pitch * 2.8 + (3.5 - altitude) * 0.24) / hz;
  camera += (x - camera) * 0.055;
  cameraAltitude += (altitude - cameraAltitude) * 0.04;
  distance += speed / hz;
  tick++;

  if (altitude < 0.32) {
    stop('Hit the slope. Release the dive or flare up sooner.');
    return;
  }
  if (distance >= gate && distance < ridgeEnd) {
    const inCut = x > 1.05 && x < 2.9;
    if (inCut) {
      if (altitude < cutFloor + 0.18 || altitude > cutCeiling - 0.18) {
        stop(altitude > cutCeiling - 0.18
          ? 'Clipped the arch. Dive earlier to get under it.'
          : 'Hit the lip. Ease out of the dive sooner.');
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
    stop((shortcut ? 'Low cut' : 'High pass') + ' · ' + (tick / hz).toFixed(2) + ' s');
  }
}

function terrainY(x, z) {
  return -z * 0.047 + Math.max(0, Math.abs(x) - 9) * (0.65 + noise(x, z) * 0.85);
}

function render(distance) {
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
    face(0.85, 0, 3.1, cutFloor, '#976436');
    face(0.85, cutCeiling, 3.1, 5.7, '#986b3f');
    face(0.85, cutCeiling, 3.1, cutCeiling + 0.32, '#ffd46f');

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

  const [pilotX, pilotY] = project(x, terrainY(0, distance) + altitude, distance + 1);
  ctx.save();
  ctx.translate(pilotX, pilotY);
  ctx.rotate(velocity * 0.043);
  polygon([[-24, 7], [-14, -4], [-5, -3], [0, -12], [5, -3], [14, -4], [24, 7], [0, 3]], '#ffe6ac');
  polygon([[-5, 1], [0, -8], [5, 1], [0, 8]], '#253b4a');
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
  if (active) {
    const input = pointer !== null ? drag : Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const vertical = pointer !== null ? dragPitch : Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    const steer = Math.round(input * 127) / 127;
    const tilt = Math.round(vertical * 127) / 127;
    accumulator += dt;
    while (active && accumulator + 1e-9 >= 1 / hz) {
      step(steer, tilt);
      accumulator -= 1 / hz;
    }
    recorder.frame(time, [camera, cameraAltitude - distance * 0.047, distance], steer, [x]);
  }
  render(distance);
  requestAnimationFrame(frame);
}

fly.addEventListener('click', start);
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
  dragPitch = clamp((event.clientY - originY) / 55, -1, 1);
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
resize();
requestAnimationFrame(frame);

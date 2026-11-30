'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = document.querySelector('#status');
const fly = document.querySelector('#fly');
const seed = 42;
const hz = 60;
const speed = 23;
const gate = 93;
const finish = 169;
const walls = [[-2.45, 0.85], [3.1, 7.5]];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const noise = (x, z) => {
  const n = Math.sin(x * 115.17 + z * 71.7 + seed) * 43758.5453;
  return n - Math.floor(n);
};

let width, height, focal, x, velocity, camera, tick, elapsed, active, shortcut, recorder, inputs;
let pointer = null;
let drag = 0;
let previousTime;
let accumulator = 0;
const keys = new Set();

function reset() {
  x = -4.3;
  velocity = 0;
  camera = x;
  tick = elapsed = accumulator = 0;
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
  status.textContent = 'Blue · Wide pass     Gold · Shortcut';
}

function stop(message) {
  active = false;
  status.textContent = message;
  fly.textContent = 'Retry';
  fly.hidden = false;
}

function step(input) {
  inputs.push(input);
  velocity += (input * 10 - velocity) * 0.12;
  x = clamp(x + velocity / hz, -8.5, 6.8);
  camera += (x - camera) * 0.055;
  tick++;
  const distance = tick * speed / hz;
  if (distance >= gate && distance < gate + 7) {
    if (walls.some(([left, right]) => x > left - 0.25 && x < right + 0.25)) {
      stop('Clipped the ridge. Line up with the blue or gold flags before you reach it.');
      return;
    }
    shortcut = x > 1.1 && x < 2.85;
  }
  if (distance >= (shortcut ? finish - 23 : finish)) {
    stop((shortcut ? 'Shortcut' : 'Wide pass') + ' · ' + (tick / hz).toFixed(2) + ' s');
  }
}

function terrainY(x, z) {
  return -z * 0.047 + Math.max(0, Math.abs(x) - 9) * (0.65 + noise(x, z) * 0.85);
}

function render(distance) {
  const horizon = height * 0.38;
  const cameraY = 6 - distance * 0.047;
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
  for (let z = ridge + 155; z >= ridge; z -= 5) {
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

  if (distance < gate + 7) {
    const near = Math.max(gate, distance - 3);
    const far = gate + 7;
    for (const [left, right] of walls) {
      const peak = (left + right) / 2;
      const base = terrainY(0, near);
      const front = [project(left, base, near), project(left, base + 7, near),
        project(peak, base + 12, near), project(right, base + 7, near), project(right, base, near)];
      polygon([front[2], project(peak, base + 13, far), project(right, base + 7, far),
        project(right, base, far), front[4], front[3]], '#344c59');
      polygon(front, '#627986');
      polygon([front[2], project(peak - 0.6, base + 9, near), project(peak + 0.6, base + 9, near)], '#e9eff1');
    }
    for (const [left, right, color] of [[-7, -2.8, '#81dcff'], [1, 2.95, '#ffd46f']]) {
      for (const mark of [left, right]) {
        const markerZ = Math.max(gate - 4, distance + 1);
        const base = terrainY(mark, markerZ);
        polygon([
          project(mark - 0.11, base, markerZ), project(mark + 0.11, base, markerZ),
          project(mark + 0.11, base + 9.5, markerZ), project(mark - 0.11, base + 9.5, markerZ)
        ], color);
        polygon([
          project(mark, base + 9.5, markerZ), project(mark + 0.7, base + 9.2, markerZ),
          project(mark, base + 8.8, markerZ)
        ], color);
      }
    }
  }

  const [pilotX, pilotY] = project(x, terrainY(0, distance) + 3.5, distance + 1);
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
    const steer = Math.round(input * 127) / 127;
    accumulator += dt;
    while (active && accumulator + 1e-9 >= 1 / hz) {
      step(steer);
      accumulator -= 1 / hz;
    }
    elapsed = tick / hz + (active ? accumulator : 0);
    recorder.frame(time, [camera, 6 - elapsed * speed * 0.047, elapsed * speed], steer, [x]);
  }
  render(elapsed * speed);
  requestAnimationFrame(frame);
}

fly.addEventListener('click', start);
let origin;
canvas.addEventListener('pointerdown', event => {
  if (!active || pointer !== null) return;
  pointer = event.pointerId;
  origin = event.clientX;
  drag = 0;
  canvas.setPointerCapture(pointer);
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId === pointer) drag = clamp((event.clientX - origin) / 50, -1, 1);
});
canvas.addEventListener('lostpointercapture', () => {
  pointer = null;
  drag = 0;
});
addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  keys.add(event.key);
});
addEventListener('keyup', event => keys.delete(event.key));
addEventListener('blur', () => keys.clear());
addEventListener('resize', resize);
reset();
resize();
requestAnimationFrame(frame);

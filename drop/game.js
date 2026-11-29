(() => {
  const DROP = window.DROP ||= {};
  const speed = 27;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const sample = (curve, t) => curve?.values[clamp(Math.floor(t * curve.rate), 0, curve.values.length - 1)] ?? 0.4;

  DROP.createRunner = (canvas, onFrame) => {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('This browser needs WebGL 2 to run DROP.');
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `#version 300 es
      in vec3 position;
      in vec3 color;
      uniform float aspect;
      out vec3 shade;
      void main(){
        float z = position.z;
        gl_Position = vec4(position.x * 1.65 / aspect, position.y * 1.65, z - 1., z);
        shade = mix(color, vec3(.028,.021,.075), smoothstep(16.,122.,z));
      }`],
      [gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float;
      in vec3 shade;
      out vec4 pixel;
      void main(){pixel = vec4(shade,1.);}`]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name, offset] of [['position', 0], ['color', 12]]) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
    }
    const aspect = gl.getUniformLocation(program, 'aspect');
    gl.enable(gl.DEPTH_TEST);

    const keys = new Set();
    let map, clock, gates, previous, lane, drift, score, hits, end, pointer;
    const stripe = [.18, .94, .88];
    const coral = [1, .27, .48];
    const road = [.07, .084, .16];
    const violet = [.31, .20, .54];
    const gold = [1, .78, .32];

    window.addEventListener('keydown', event => {
      if (event.target.closest?.('button,input,a')) return;
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
        event.preventDefault();
        keys.add(event.code);
      }
    });
    window.addEventListener('keyup', event => keys.delete(event.code));
    window.addEventListener('blur', () => keys.clear());
    canvas.addEventListener('pointerdown', event => {
      pointer = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (canvas.hasPointerCapture(event.pointerId)) pointer = event.clientX;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, () => { pointer = undefined; });
    }

    function load(nextMap, nextClock, startAt = 0) {
      map = nextMap;
      clock = nextClock;
      gates = [];
      const kicks = map.onsets.filter(hit => hit.band === 'kick' && hit.strength >= 0.35);
      for (const hit of kicks) {
        if (hit.t < startAt + 2 || hit.t > map.duration - 0.4 || hit.t - (gates.at(-1)?.t ?? -2) < 0.52) continue;
        if (map.drops.some(drop => Math.abs(drop - hit.t) < 0.85)) continue;
        const index = gates.length;
        const open = (index + Math.floor(sample(map.bright, hit.t) * 8)) % 3;
        gates.push({ t: hit.t, open, resolved: false });
      }
      previous = startAt;
      lane = drift = score = hits = 0;
      end = false;
      draw();
    }

    function frame() {
      requestAnimationFrame(frame);
      draw();
    }

    function draw() {
      if (!map) return;
      const t = clamp(clock(), 0, map.duration);
      const dt = clamp(t - previous, 0, 0.05);
      previous = t;
      const steer = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
      const bounds = canvas.getBoundingClientRect();
      const target = pointer === undefined ? null : clamp(((pointer - bounds.left) / bounds.width - 0.5) * 13, -4.7, 4.7);
      drift += ((target === null ? steer * 13 : clamp((target - lane) * 12, -16, 16)) - drift) * Math.min(1, dt * 10);
      lane = clamp(lane + drift * dt, -4.7, 4.7);
      for (const gate of gates) {
        if (gate.resolved || gate.t > t) continue;
        gate.resolved = true;
        if (Math.abs(lane - (gate.open - 1) * 3.5) <= 1.45) score++;
        else hits++;
      }
      const drop = map.drops.find(time => Math.abs(time - t) < 1.25);
      const jump = drop === undefined ? 0 : Math.max(0, Math.sin((t - drop) * Math.PI / 1.25)) * 3.1;
      const center = time => Math.sin(time * (0.57 + map.bpm / 300)) * (7 + 7 * sample(map.energy, time));
      const elevation = time => Math.sin(time * 0.9) * (2 + 4 * sample(map.bright, time));
      const origin = center(t), base = elevation(t);
      const vertices = [];
      function point(time, x, y) {
        return [center(time) + x - origin - lane * 0.26,
          elevation(time) + y - base - 3.5 + (time - t) * 1.30 - jump,
          7.5 + (time - t) * speed];
      }
      function tri(a, b, c, color) {
        for (const p of [a, b, c]) vertices.push(...p, ...color);
      }
      function quad(a, b, c, d, color) {
        tri(a, b, c, color);
        tri(a, c, d, color);
      }
      function strip(a, b, left, right, height, color) {
        quad(point(a, left, height), point(a, right, height), point(b, right, height), point(b, left, height), color);
      }

      const near = Math.floor((t - 0.24) * 20);
      for (let i = near; i < near + 93; i++) {
        const a = i / 20, b = (i + 1) / 20;
        const overDrop = map.drops.some(time => a >= time && a < time + 0.75);
        if (overDrop) {
          strip(a, b, -5.4, -4.2, 0, coral);
          strip(a, b, 4.2, 5.4, 0, coral);
          if (i % 3 === 0) strip(a, b, -2, 1.8, -1.6 - Math.sin(a * 42), violet);
          continue;
        }
        strip(a, b, -5.4, 5.4, 0, i % 10 < 5 ? road : [.095, .11, .20]);
        strip(a, b, -5.45, -5.24, 0.07, stripe);
        strip(a, b, 5.24, 5.45, 0.07, stripe);
        if (i % 6 < 3) {
          strip(a, b, -1.8, -1.71, 0.05, violet);
          strip(a, b, 1.71, 1.8, 0.05, violet);
        }
        if (i % 9 === 0) {
          for (const side of [-1, 1]) {
            const x = side * (8 + 4 * Math.abs(Math.sin(a * 3.7)));
            const h = 2.5 + 7 * sample(map.energy, a);
            quad(point(a, x, -4), point(a, x + 0.15, -4), point(a, x + 0.15, h), point(a, x, h), violet);
          }
        }
      }

      for (const beat of map.beats) {
        if (beat < t - 0.22 || beat > t + 4.4) continue;
        strip(beat, beat + 0.032, -5.15, 5.15, 0.11, [.25, .31, .52]);
      }
      for (const gate of gates) {
        if (gate.t < t - 0.18 || gate.t > t + 4.4) continue;
        for (let i = 0; i < 3; i++) {
          const x = (i - 1) * 3.5;
          if (i === gate.open) {
            strip(gate.t - 0.14, gate.t + 0.12, x - 1.42, x + 1.42, 0.14, gold);
            continue;
          }
          const a = gate.t, b = a + 0.13;
          quad(point(a, x - 1.54, 0.14), point(a, x + 1.54, 0.14), point(a, x + 1.54, 1.8), point(a, x - 1.54, 1.8), coral);
          strip(a, b, x - 1.54, x + 1.54, 1.8, gold);
        }
      }
      const y = 0.7 + jump;
      const nose = point(t + 0.055, lane, y + 0.15);
      const left = point(t - 0.09, lane - 0.63, y - drift * 0.017);
      const right = point(t - 0.09, lane + 0.63, y + drift * 0.017);
      const peak = point(t - 0.035, lane, y + 0.28);
      tri(nose, left, peak, stripe);
      tri(nose, peak, right, [.09, .48, .62]);
      tri(left, right, peak, coral);
      tri(left, point(t - 0.22, lane - 0.49, y), point(t - 0.09, lane - 0.32, y), gold);
      tri(right, point(t - 0.22, lane + 0.49, y), point(t - 0.09, lane + 0.32, y), gold);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(bounds.width * dpr));
      const height = Math.max(1, Math.round(bounds.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform1f(aspect, width / height);
      const flash = drop === undefined ? 0 : Math.max(0, 1 - Math.abs(t - drop) * 5);
      gl.clearColor(.028 + flash * .15, .021 + flash * .05, .075 + flash * .18, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 6);
      const finished = t >= map.duration;
      if (!end) onFrame({ t, score, hits, total: gates.length, jumping: jump > 0.05, finished });
      end = finished;
    }
    requestAnimationFrame(frame);
    return { load };
  };

  DROP.builtIn = (context, alternate) => {
    const bpm = alternate ? 96 : 132;
    const beat = 60 / bpm;
    const duration = beat * 64;
    const drop = beat * (alternate ? 24 : 16);
    const rate = 22050;
    const audioBuffer = context.createBuffer(1, Math.ceil(rate * duration), rate);
    const data = audioBuffer.getChannelData(0);
    const melody = alternate ? [0, 7, 3, 10, 5, 12, 7, 3] : [0, 0, 7, 12, 3, 3, 10, 7];
    const root = alternate ? 55 : 65.406;
    const beats = Array.from({ length: 64 }, (_, i) => i * beat);
    const hasKick = index => index >= 0 && (alternate ? index % 4 !== 2 : index < 12 || index >= 16);
    const envelope = t => t < drop ? 0.25 + 0.28 * (t / drop) : 0.86 - (t - drop) / duration * 0.30;
    const energy = { rate: 20, values: Array.from({ length: Math.ceil(duration * 20) }, (_, i) => envelope(i / 20)) };
    const bright = { rate: 20, values: energy.values.map((_, i) => melody[Math.floor(i / (20 * beat)) % 8] / 12) };
    let noiseSeed = 41;
    const sine = phase => Math.sin(2 * Math.PI * phase);

    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const index = Math.floor(t / beat);
      const local = t - index * beat;
      const step = local % (beat / 2);
      const freq = root * 2 ** (melody[index % melody.length] / 12);
      noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
      const noise = noiseSeed / 2147483648 - 1;
      const kick = hasKick(index) ? sine(47 * local + 2.5 * (1 - Math.exp(-48 * local))) * Math.exp(-local * 19) : 0;
      const hat = noise * Math.exp(-step * 110);
      const snare = index % 2 ? noise * Math.exp(-local * 34) : 0;
      const bass = (sine(freq * local) + 0.28 * sine(freq * 2 * local)) * Math.min(local * 130, 1) * Math.exp(-local * 5);
      const lead = (sine(freq * 4 * step) + 0.25 * sine(freq * 8.01 * step)) * Math.min(step * 110, 1) * Math.exp(-step * 9);
      data[i] = (kick * .42 + hat * .08 + snare * .13 + bass * envelope(t) * .33 + lead * .13) * Math.min(1, (duration - t) * 3);
    }

    return {
      title: alternate ? 'Velvet Drift' : 'Voltage', bpm, duration, beats, energy, bright,
      downbeats: beats.filter((_, i) => i % 4 === 0),
      onsets: beats.flatMap((t, i) => hasKick(i) ? [{ t, band: 'kick', strength: 0.83 }] : []),
      sections: [{ start: 0, end: drop, type: 'build', energy: .4 }, { start: drop, end: duration, type: 'drop', energy: .8 }],
      drops: [drop], fingerprint: alternate ? 'demo-velvet-drift' : 'demo-voltage', version: 1, audioBuffer
    };
  };
})();

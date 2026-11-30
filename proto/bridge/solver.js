/**
 * Deterministic 3D XPBD truss bridge solver for the Phase 1 prototype.
 * Supports axial tension/compression limits, buckling, 3D torsional load shifting,
 * and exact failure attribution (first snapped member + cause).
 */

export const FIXED_DT = 1 / 60;
export const SUBSTEPS = 12;
const GRAVITY = -9.81;

/**
 * Create the initial damaged 3D bridge scenario.
 * Span: x in [0, 10] across 4 bays (2.5m each), width z in [-1, +1], height y in [0, 1.8].
 */
export function createBridgeScenario() {
  const nodes = [];
  const members = [];

  const addNode = (id, x, y, z, pinned = false, mass = 120) => {
    const idx = nodes.length;
    nodes.push({
      id,
      x, y, z,
      px: x, py: y, pz: z,
      ox: x, oy: y, oz: z,
      vx: 0, vy: 0, vz: 0,
      pinned,
      invMass: pinned ? 0 : 1 / mass,
    });
    return idx;
  };

  // Deck stations i=0..4 at x = 0, 2.5, 5, 7.5, 10; front z=-1, back z=+1
  const deckF = [];
  const deckB = [];
  for (let i = 0; i <= 4; i++) {
    const x = i * 2.5;
    const pinned = i === 0 || i === 4;
    deckF.push(addNode(`dF${i}`, x, 0, -1, pinned, 140));
    deckB.push(addNode(`dB${i}`, x, 0, 1, pinned, 140));
  }

  // Top chord nodes i=0..4 at y = 1.8 (end posts pinned at abutments)
  const topF = [];
  const topB = [];
  for (let i = 0; i <= 4; i++) {
    const x = i * 2.5;
    const pinned = i === 0 || i === 4;
    topF.push(addNode(`tF${i}`, x, 1.8, -1, pinned, 90));
    topB.push(addNode(`tB${i}`, x, 1.8, 1, pinned, 90));
  }

  // Under-deck pier anchor node at midspan bottom (provides an arch/king-post option)
  const pierMid = addNode('pierMid', 5.0, -1.8, 0, true, 0);

  const byId = Object.fromEntries(nodes.map((n, idx) => [n.id, idx]));

  const addMember = (a, b, opts = {}) => {
    const na = nodes[a];
    const nb = nodes[b];
    const restLen = Math.hypot(nb.x - na.x, nb.y - na.y, nb.z - na.z);
    members.push({
      id: opts.id || `${na.id}-${nb.id}`,
      a,
      b,
      restLen,
      compliance: opts.compliance ?? 8.0e-8,
      maxTension: opts.maxTension ?? 52000,
      maxCompression: opts.maxCompression ?? 44000,
      kind: opts.kind || 'steel', // 'steel' | 'damaged' | 'brace'
      broken: false,
      force: 0,
      ratio: 0, // signed: >0 tension, <0 compression; |ratio| >= 1 breaks
      peakRatio: 0,
      lambda: 0,
    });
  };

  // Longitudinal deck chords (front bay 1-2 deck chord is fatigued/cracked)
  for (let i = 0; i < 4; i++) {
    addMember(deckF[i], deckF[i + 1], i === 1
      ? { kind: 'damaged', maxTension: 24500, maxCompression: 20825 }
      : { maxTension: 95000, maxCompression: 82000 });
    addMember(deckB[i], deckB[i + 1], { maxTension: 95000, maxCompression: 82000 });
  }

  // Top chords
  for (let i = 0; i < 4; i++) {
    addMember(topF[i], topF[i + 1], { maxTension: 90000, maxCompression: 76000 });
    addMember(topB[i], topB[i + 1], { maxTension: 90000, maxCompression: 76000 });
  }

  // Verticals
  for (let i = 1; i <= 3; i++) {
    addMember(deckF[i], topF[i], { maxTension: 72000, maxCompression: 62000 });
    addMember(deckB[i], topB[i], { maxTension: 72000, maxCompression: 62000 });
  }

  // Side diagonals: bay 1-2 front diagonal is MISSING; bay 2-3 back diagonal is weakened
  const diagOpts = { maxTension: 74000, maxCompression: 62000 };
  addMember(topF[0], deckF[1], diagOpts);
  // Missing: bay 1-2 front diagonal
  addMember(topF[3], deckF[2], diagOpts);
  addMember(topF[4], deckF[3], diagOpts);

  addMember(topB[0], deckB[1], diagOpts);
  addMember(topB[1], deckB[2], { maxTension: 31500, maxCompression: 26775 });
  addMember(topB[3], deckB[2], { kind: 'damaged', maxTension: 24800, maxCompression: 21080 });
  addMember(topB[4], deckB[3], diagOpts);

  // Transverse floor beams & top struts (missing top strut at i=2 creates torsional twist)
  for (let i = 1; i <= 3; i++) {
    addMember(deckF[i], deckB[i], { maxTension: 56000, maxCompression: 48000 });
  }
  addMember(topF[1], topB[1], { maxTension: 48000, maxCompression: 40000 });
  addMember(topF[3], topB[3], { maxTension: 48000, maxCompression: 40000 });

  // Outer-bay deck X-bracing only
  addMember(deckF[0], deckB[1], { maxTension: 48000, maxCompression: 40000 });
  addMember(deckF[4], deckB[3], { maxTension: 48000, maxCompression: 40000 });

  const sockets = [
    'tF0', 'tF1', 'tF2', 'tF3', 'tF4',
    'tB0', 'tB1', 'tB2', 'tB3', 'tB4',
    'dF1', 'dF2', 'dF3',
    'dB1', 'dB2', 'dB3',
    'pierMid',
  ];

  return { nodes, members, byId, sockets, pierMid };
}

let cachedHealthyKeys = null;
function getHealthyKeys() {
  if (!cachedHealthyKeys) {
    const sc = createBridgeScenario();
    cachedHealthyKeys = new Set(
      sc.members
        .filter((m) => m.kind !== 'damaged' && m.kind !== 'brace')
        .map((m) => [sc.nodes[m.a].id, sc.nodes[m.b].id].sort().join('|'))
    );
  }
  return cachedHealthyKeys;
}

function parseSocketId(id) {
  if (id === 'pierMid') return { pier: true, st: 2 };
  return { pier: false, layer: id[0], side: id[1], st: Number(id[2]) };
}

/**
 * Shared legal-brace rule used by both the UI picker and bridge-check.mjs:
 * allows same-side 1-bay truss members, abutment-to-midspan cable stays,
 * overhead top-chord portals, and under-deck pier struts (never through the roadway).
 */
export function isLegalBrace(idA, idB) {
  if (!idA || !idB || idA === idB) return false;
  const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
  if (getHealthyKeys().has(key)) return false;

  const pa = parseSocketId(idA);
  const pb = parseSocketId(idB);
  if (pa.pier || pb.pier) {
    const other = pa.pier ? pb : pa;
    return other.layer === 'd' && Math.abs(other.st - 2) <= 1;
  }
  if (pa.side === pb.side) {
    if (Math.abs(pa.st - pb.st) <= 1) return true;
    const isStay = (end, mid) =>
      (end.st === 0 || end.st === 4) && end.layer === 't' && mid.st === 2 && mid.layer === 'd';
    return isStay(pa, pb) || isStay(pb, pa);
  }
  return pa.st === pb.st && pa.layer === 't' && pb.layer === 't';
}

/**
 * Add a player-placed steel brace between two socket IDs using shared solver specs.
 */
export function addBraceMember(sim, idA, idB) {
  const a = sim.byId[idA];
  const b = sim.byId[idB];
  if (a == null || b == null || a === b) {
    throw new Error(`Invalid brace endpoint: ${idA}-${idB}`);
  }
  sim.members.push({
    id: `brace:${idA}-${idB}`,
    a,
    b,
    restLen: Math.hypot(
      sim.nodes[b].x - sim.nodes[a].x,
      sim.nodes[b].y - sim.nodes[a].y,
      sim.nodes[b].z - sim.nodes[a].z
    ),
    compliance: 4.5e-8,
    maxTension: 58000,
    maxCompression: 48000,
    kind: 'brace',
    broken: false,
    force: 0,
    ratio: 0,
    peakRatio: 0,
    lambda: 0,
  });
}

/**
 * Compute truck world position and lateral load shift over time t in [0, duration].
 */
export function getTruckState(t, duration = 6.0) {
  const u = Math.max(0, Math.min(1, t / duration));
  const x = 0.3 + u * 9.4;
  // Phase 1 (x < 4.5): load biases front (-0.45); Phase 2 (x >= 4.5): cargo shifts hard to back (+0.90)
  const shiftT = Math.max(0, Math.min(1, (x - 4.4) / 1.0));
  const smoothShift = shiftT * shiftT * (3 - 2 * shiftT);
  const zOffset = -0.45 + smoothShift * 1.35; // -0.45 -> +0.90
  const mass = 3600; // heavy 3.6t cargo truck
  return { x, zOffset, mass, u, shifted: smoothShift > 0.5 };
}

function applyTruckLoad(sim, truck) {
  const { x, zOffset, mass } = truck;
  const bay = Math.max(0, Math.min(3, Math.floor(x / 2.5)));
  const tx = Math.max(0, Math.min(1, (x - bay * 2.5) / 2.5));
  const wzB = Math.max(0.05, Math.min(0.95, (zOffset + 1) * 0.5));
  const wzF = 1 - wzB;

  const totalForce = mass * GRAVITY;
  const weights = [
    { id: `dF${bay}`, w: (1 - tx) * wzF },
    { id: `dF${bay + 1}`, w: tx * wzF },
    { id: `dB${bay}`, w: (1 - tx) * wzB },
    { id: `dB${bay + 1}`, w: tx * wzB },
  ];

  const forces = new Float64Array(sim.nodes.length);
  for (const item of weights) {
    forces[sim.byId[item.id]] += totalForce * item.w;
  }
  return forces;
}

/**
 * Advance the simulation by one FIXED_DT frame (with optional truck load).
 */
export function stepBridgeFrame(sim, truck, recordFailure = true, t = 0) {
  const subDt = FIXED_DT / SUBSTEPS;
  const truckFy = truck ? applyTruckLoad(sim, truck) : new Float64Array(sim.nodes.length);
  const frameForceAccum = new Float64Array(sim.members.length);
  let newFailure = null;

  for (let sub = 0; sub < SUBSTEPS; sub++) {
    for (let i = 0; i < sim.nodes.length; i++) {
      const n = sim.nodes[i];
      if (n.pinned) continue;
      n.px = n.x;
      n.py = n.y;
      n.pz = n.z;

      const fy = GRAVITY + truckFy[i] * n.invMass;
      n.vx *= 0.992;
      n.vy = (n.vy + fy * subDt) * 0.992;
      n.vz *= 0.992;

      n.x += n.vx * subDt;
      n.y += n.vy * subDt;
      n.z += n.vz * subDt;
    }

    for (const m of sim.members) m.lambda = 0;

    for (let iter = 0; iter < 3; iter++) {
      for (const m of sim.members) {
        if (m.broken) continue;
        const na = sim.nodes[m.a];
        const nb = sim.nodes[m.b];
        const wSum = na.invMass + nb.invMass;
        if (wSum === 0) continue;

        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const dz = nb.z - na.z;
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-8) continue;

        const C = len - m.restLen;
        const alpha = m.compliance / (subDt * subDt);
        const dLambda = (-C - alpha * m.lambda) / (wSum + alpha);
        m.lambda += dLambda;

        const scale = dLambda / len;
        if (!na.pinned) {
          na.x -= na.invMass * dx * scale;
          na.y -= na.invMass * dy * scale;
          na.z -= na.invMass * dz * scale;
        }
        if (!nb.pinned) {
          nb.x += nb.invMass * dx * scale;
          nb.y += nb.invMass * dy * scale;
          nb.z += nb.invMass * dz * scale;
        }
      }
    }

    for (let i = 0; i < sim.nodes.length; i++) {
      const n = sim.nodes[i];
      if (n.pinned) continue;
      n.vx = (n.x - n.px) / subDt;
      n.vy = (n.y - n.py) / subDt;
      n.vz = (n.z - n.pz) / subDt;
    }

    for (let mi = 0; mi < sim.members.length; mi++) {
      const m = sim.members[mi];
      if (m.broken) continue;
      frameForceAccum[mi] += -m.lambda / (subDt * subDt);
    }
  }

  for (let mi = 0; mi < sim.members.length; mi++) {
    const m = sim.members[mi];
    if (m.broken) continue;
    const force = frameForceAccum[mi] / SUBSTEPS;
    m.force = force;
    const ratio = force >= 0 ? force / m.maxTension : force / m.maxCompression;
    m.ratio = ratio;
    const absRatio = Math.abs(ratio);
    if (absRatio > m.peakRatio) m.peakRatio = absRatio;

    if (recordFailure && absRatio >= 1.0) {
      m.broken = true;
      if (!newFailure) {
        newFailure = {
          memberId: m.id,
          kind: m.kind,
          mode: force >= 0 ? 'tension_snap' : 'compression_buckle',
          time: Number(t.toFixed(2)),
          truckX: truck ? Number(truck.x.toFixed(2)) : 0,
          shifted: truck ? truck.shifted : false,
        };
      }
    }
  }

  return newFailure;
}

/**
 * Run a full simulation with up to 2 player-added braces: [[idA, idB], ...].
 */
export function runSimulation(braces = [], opts = {}) {
  const duration = opts.duration ?? 6.0;
  const sim = createBridgeScenario();

  for (const [idA, idB] of braces) {
    addBraceMember(sim, idA, idB);
  }

  // Calm dead-load settle before the truck rolls onto the span
  for (let s = 0; s < 30; s++) {
    stepBridgeFrame(sim, null, false, 0);
  }
  for (const m of sim.members) m.peakRatio = 0;

  const totalSteps = Math.round(duration / FIXED_DT);
  let firstFailure = null;
  let preFailureTop = null;
  let maxDeckDrop = 0;
  let collapsed = false;

  for (let step = 0; step < totalSteps; step++) {
    const t = step * FIXED_DT;
    const truck = getTruckState(t, duration);
    const fail = stepBridgeFrame(sim, truck, true, t);
    if (fail && !firstFailure) {
      firstFailure = fail;
      preFailureTop = [...sim.members]
        .sort((a, b) => b.peakRatio - a.peakRatio)
        .slice(0, 5)
        .map((m) => ({ id: m.id, peakRatio: Number(m.peakRatio.toFixed(2)), broken: m.broken }));
    }

    for (let i = 1; i <= 3; i++) {
      for (const prefix of ['dF', 'dB']) {
        const n = sim.nodes[sim.byId[`${prefix}${i}`]];
        const drop = -n.y;
        if (drop > maxDeckDrop) maxDeckDrop = drop;
        if (drop > 0.65) collapsed = true;
      }
    }
  }

  const brokenCount = sim.members.filter((m) => m.broken).length;
  const passed = !collapsed && brokenCount === 0;
  const topStressed = [...sim.members]
    .sort((a, b) => b.peakRatio - a.peakRatio)
    .slice(0, 5)
    .map((m) => ({ id: m.id, peakRatio: Number(m.peakRatio.toFixed(2)), broken: m.broken }));

  return {
    passed,
    collapsed,
    brokenCount,
    maxDeckDrop: Number(maxDeckDrop.toFixed(3)),
    firstFailure,
    preFailureTop: preFailureTop || topStressed,
    topStressed,
  };
}

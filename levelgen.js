// levelgen.js: SPIN CYCLE floor layout, room templates, and progression. Owner, round 1: Gemini.
(() => {
  'use strict';
  const SC = window.SC;
  const { COLS, ROWS, T, TILE } = SC;

  const spinBelt = { x: SC.W / 2, y: SC.H / 2, inner: 92, outer: 212 };

  SC.floorFlow = (entity) => {
    const belt = SC.room && SC.room.def.spinBelt;
    if (!belt || entity !== SC.player) return null;
    const dx = entity.x - belt.x;
    const dy = entity.y - belt.y;
    const radius = Math.hypot(dx, dy);
    if (radius <= belt.inner || radius >= belt.outer) return null;

    const edge = Math.min(1, (radius - belt.inner) / 22, (belt.outer - radius) / 22);
    const speed = (entity.dashT > 0 ? 245 : 55) * edge;
    return { x: -dy / radius * speed, y: dx / radius * speed };
  };

  const DIRS = {
    N: { dx: 0, dy: -1, opp: 'S' },
    S: { dx: 0, dy: 1, opp: 'N' },
    E: { dx: 1, dy: 0, opp: 'W' },
    W: { dx: -1, dy: 0, opp: 'E' },
  };
  const keyOf = (x, y) => x + ',' + y;

  const UPGRADE_POOL = ['staticCharge', 'twinThread', 'rapidSpin', 'fabricSoftener', 'extraHeart'];

  function makeBaseTiles(exits) {
    const tiles = new Array(COLS * ROWS).fill(T.FLOOR);
    const set = (x, y, v) => {
      if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles[y * COLS + x] = v;
    };
    for (let x = 0; x < COLS; x++) { set(x, 0, T.WALL); set(x, ROWS - 1, T.WALL); }
    for (let y = 0; y < ROWS; y++) { set(0, y, T.WALL); set(COLS - 1, y, T.WALL); }
    if (exits.N) for (const x of [14, 15]) set(x, 0, T.DOOR);
    if (exits.S) for (const x of [14, 15]) set(x, ROWS - 1, T.DOOR);
    if (exits.W) for (const y of [7, 8, 9]) set(0, y, T.DOOR);
    if (exits.E) for (const y of [7, 8, 9]) set(COLS - 1, y, T.DOOR);
    return tiles;
  }

  function paintRect(tiles, x, y, w, h, tile) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (xx > 1 && xx < COLS - 2 && yy > 1 && yy < ROWS - 2) {
          tiles[yy * COLS + xx] = tile;
        }
      }
    }
  }

  function applyLayout(tiles, layout) {
    if (layout === 'pillars') {
      for (const [px, py] of [[7, 4], [21, 4], [7, 11], [21, 11]]) paintRect(tiles, px, py, 2, 2, T.WALL);
    } else if (layout === 'pits') {
      paintRect(tiles, 6, 4, 4, 3, T.PIT);
      paintRect(tiles, 20, 4, 4, 3, T.PIT);
      paintRect(tiles, 6, 10, 4, 3, T.PIT);
      paintRect(tiles, 20, 10, 4, 3, T.PIT);
    } else if (layout === 'washers') {
      for (const [px, py] of [[9, 5], [19, 5], [14, 10], [9, 11], [19, 11]]) {
        paintRect(tiles, px, py, 2, 2, T.WALL);
      }
    } else if (layout === 'lanes') {
      paintRect(tiles, 8, 4, 5, 1, T.WALL);
      paintRect(tiles, 17, 4, 5, 1, T.WALL);
      paintRect(tiles, 8, 12, 5, 1, T.WALL);
      paintRect(tiles, 17, 12, 5, 1, T.WALL);
    } else if (layout === 'boss') {
      for (const [px, py] of [[5, 3], [23, 3], [5, 12], [23, 12]]) paintRect(tiles, px, py, 2, 2, T.WALL);
    } else if (ASYM[layout]) {
      // Asymmetric rooms, randomly mirrored so the same template reads differently.
      const fx = SC.rand() < 0.5, fy = SC.rand() < 0.5;
      for (const [x, y, w, h, kind] of ASYM[layout]) {
        const mx = fx ? COLS - x - w : x;
        const my = fy ? ROWS - y - h : y;
        paintRect(tiles, mx, my, w, h, kind === 'p' ? T.PIT : T.WALL);
      }
    }
  }

  // [x, y, w, h, 'w'all | 'p'it]. All keep a clear 1-tile ring along the walls so every door connects.
  const ASYM = {
    // A bank of washers along one wall, a floor drain in the opposite corner.
    laundromat: [[4, 3, 2, 2, 'w'], [8, 3, 2, 2, 'w'], [12, 3, 2, 2, 'w'], [16, 3, 2, 2, 'w'], [20, 3, 2, 2, 'w'],
      [21, 10, 4, 3, 'p']],
    // Two long folding tables at different heights, a short one to break the line.
    folding: [[4, 5, 8, 1, 'w'], [18, 11, 8, 1, 'w'], [14, 8, 2, 1, 'w']],
    // One big drain off-centre that you have to fight around.
    drain: [[11, 6, 7, 5, 'p'], [5, 4, 1, 1, 'w'], [23, 12, 1, 1, 'w']],
    // An L of wall in one corner, a pit pocket in the other.
    corner: [[4, 3, 6, 1, 'w'], [4, 4, 1, 4, 'w'], [20, 9, 5, 4, 'p']],
    // Scattered laundry baskets: cover everywhere, no clean lines.
    baskets: [[5, 4, 1, 1, 'w'], [9, 11, 2, 1, 'w'], [13, 5, 1, 2, 'w'], [17, 12, 1, 1, 'w'],
      [20, 6, 2, 1, 'w'], [24, 10, 1, 2, 'w'], [7, 8, 1, 1, 'w'], [22, 3, 1, 1, 'w']],
  };

  function isWalkable(tiles, tx, ty, flying) {
    if (tx <= 2 || tx >= COLS - 3 || ty <= 2 || ty >= ROWS - 3) return false;
    const t = tiles[ty * COLS + tx];
    if (t === T.WALL || t === T.DOOR) return false;
    if (t === T.PIT && !flying) return false;
    return true;
  }

  function pickSpawnPoint(tiles, flying, zone) {
    for (let tries = 0; tries < 24; tries++) {
      const tx = zone === 'east' ? SC.randInt(18, COLS - 5) : SC.randInt(5, COLS - 6);
      const ty = SC.randInt(4, ROWS - 5);
      if (isWalkable(tiles, tx, ty, flying)) return SC.tileCenter(tx, ty);
    }
    return SC.tileCenter(20, 8);
  }

  function buildRoomDef(node, floor) {
    const tiles = makeBaseTiles(node.exits);
    const spawns = [];

    if (node.kind === 'start') {
      if (floor === 1) {
        applyLayout(tiles, 'pillars');
        const c = SC.tileCenter(22, 8);
        spawns.push({ type: 'lint_golem', x: c.x, y: c.y });
        const p = SC.tileCenter(19, 5);
        spawns.push({ pickup: 'lint', x: p.x, y: p.y });
      } else {
        applyLayout(tiles, 'open');
        const p = SC.tileCenter(15, 5);
        spawns.push({ pickup: 'heart', x: p.x, y: p.y });
      }
      return {
        id: `f${floor}-start`,
        kind: 'start',
        theme: `floor${floor}`,
        tiles,
        spawns,
        playerStart: { x: SC.W / 2, y: SC.H / 2 },
      };
    }

    if (node.kind === 'boss') {
      applyLayout(tiles, 'boss');
      spawns.push({ type: 'dryer_boss', x: SC.W / 2, y: 150 });
      return { id: `f${floor}-boss`, kind: 'boss', theme: `floor${floor}`, tiles, spawns };
    }

    if (node.kind === 'treasure') {
      applyLayout(tiles, 'pillars');
      const kind = SC.pick(UPGRADE_POOL);
      const c = SC.tileCenter(15, 8);
      spawns.push({ pickup: kind, x: c.x, y: c.y });
      return { id: `f${floor}-treasure`, kind: 'treasure', theme: `floor${floor}`, tiles, spawns };
    }

    if (node.kind === 'shop') {
      applyLayout(tiles, 'open');
      const choices = UPGRADE_POOL.slice();
      for (let i = 0; i < 2; i++) {
        const idx = SC.randInt(0, choices.length - 1);
        const kind = choices.splice(idx, 1)[0];
        const c = SC.tileCenter(11 + i * 8, 7);
        spawns.push({ pickup: kind, x: c.x, y: c.y, props: { cost: 3 + floor } });
      }
      const h = SC.tileCenter(15, 10);
      spawns.push({ pickup: 'shopHeart', x: h.x, y: h.y, props: { cost: 2 } });
      return { id: `f${floor}-shop`, kind: 'shop', theme: `floor${floor}`, tiles, spawns };
    }

    // Normal combat room
    const generatedLayout = SC.pick(['pillars', 'pits', 'washers', 'lanes',
      'laundromat', 'folding', 'drain', 'corner', 'baskets']);
    const layout = floor === 1 && node.x === 1 && node.y === 0 ? 'spin' : generatedLayout;
    applyLayout(tiles, layout);
    const budget = 2 + floor + Math.min(2, node.dist);
    const pool = floor === 1
      ? ['lint_golem', 'lint_golem', 'dryer_sheet', 'detergent_pod', 'escalator']
      : ['lint_golem', 'dryer_sheet', 'detergent_pod', 'escalator'];

    for (let i = 0; i < budget; i++) {
      const type = SC.pick(pool);
      const flying = type === 'dryer_sheet';
      const pt = pickSpawnPoint(tiles, flying, node.x === 1 && node.y === 0 ? 'east' : 'any');
      spawns.push({ type, x: pt.x, y: pt.y });
    }
    return {
      id: `f${floor}-${node.x},${node.y}`,
      kind: 'normal',
      layout,
      ...(layout === 'spin' ? { spinBelt } : {}),
      theme: `floor${floor}`,
      tiles,
      spawns,
    };
  }

  function generateFloor(floor) {
    const targetRooms = 6 + floor;
    const nodes = Object.create(null);
    const addNode = (x, y, dist) => {
      const k = keyOf(x, y);
      if (!nodes[k]) nodes[k] = { x, y, dist, kind: 'normal', exits: {}, cleared: false, savedSpawns: null };
      return nodes[k];
    };

    // Guaranteed East spine (0,0) -> (1,0) -> (2,0) so runs always open smoothly East
    const start = addNode(0, 0, 0);
    start.kind = 'start';
    const r1 = addNode(1, 0, 1);
    const r2 = addNode(2, 0, 2);
    const frontier = [start, r1, r2];

    let count = 3;
    let safety = 0;
    while (count < targetRooms && safety < 120) {
      safety++;
      const base = SC.pick(frontier);
      const dirName = SC.pick(['N', 'S', 'E', 'W']);
      const d = DIRS[dirName];
      const nx = base.x + d.dx, ny = base.y + d.dy;
      const k = keyOf(nx, ny);
      if (nodes[k]) continue;
      // Keep map from folding into dense 2x2 loops
      let neighbors = 0;
      for (const dd of Object.values(DIRS)) if (nodes[keyOf(nx + dd.dx, ny + dd.dy)]) neighbors++;
      if (neighbors > 1 && SC.rand() < 0.75) continue;
      const next = addNode(nx, ny, Math.abs(nx) + Math.abs(ny));
      frontier.push(next);
      count++;
    }

    // Connect adjacent rooms
    for (const node of Object.values(nodes)) {
      for (const [dirName, d] of Object.entries(DIRS)) {
        if (nodes[keyOf(node.x + d.dx, node.y + d.dy)]) node.exits[dirName] = true;
      }
    }

    // Assign boss to farthest room (not on (1,0)), plus shop & treasure on leaves/branches
    const candidates = Object.values(nodes).filter((n) => !(n.x === 0 && n.y === 0) && !(n.x === 1 && n.y === 0));
    candidates.sort((a, b) => b.dist - a.dist);
    const bossNode = candidates[0];
    if (bossNode) bossNode.kind = 'boss';
    if (candidates[1]) candidates[1].kind = 'shop';
    if (candidates[2]) candidates[2].kind = 'treasure';

    for (const node of Object.values(nodes)) {
      node.def = buildRoomDef(node, floor);
    }
    return nodes;
  }

  function snapshotPickups() {
    const kept = [];
    for (const e of SC.entities) {
      if (e.dead || !e.tags.has('pickup')) continue;
      const props = {};
      if (e.cost != null) props.cost = e.cost;
      if (e.label != null) props.label = e.label;
      kept.push({ pickup: e.kind, x: e.x, y: e.y, props });
    }
    return kept;
  }

  SC.on('roomEnter', ({ hostile }) => {
    const run = SC.run;
    if (!run || !run.map || !run.currentKey || hostile) return;
    const node = run.map[run.currentKey];
    if (node) node.cleared = true;
  });

  SC.on('roomExit', () => {
    const run = SC.run;
    if (!run || !run.map || !run.currentKey) return;
    const node = run.map[run.currentKey];
    if (!node) return;
    node.savedSpawns = snapshotPickups();
  });

  // Rooms with no enemies (shop, treasure, floor-2 start) never fire roomClear, so mark them here.
  // Otherwise re-entering restocks the shop/treasure and you can farm upgrades forever.
  SC.on('roomEnter', ({ hostile }) => {
    const run = SC.run;
    const node = run && run.map && run.map[run.currentKey];
    if (node && !hostile) node.cleared = true;
  });

  SC.on('roomClear', () => {
    const run = SC.run;
    if (!run || !run.map || !run.currentKey) return;
    const node = run.map[run.currentKey];
    if (!node || node.cleared) return;
    node.cleared = true;
    if (node.kind === 'normal' && SC.rand() < 0.7) {
      const p = SC.spawnPickup('lint', SC.W / 2, SC.H / 2);
      p.vx = SC.randRange(-60, 60);
      p.vy = SC.randRange(-60, 60);
    }
  });

  function enterNode(run, node) {
    run.pos = { x: node.x, y: node.y };
    run.currentKey = keyOf(node.x, node.y);
    if (!node.cleared) return node.def;
    return Object.assign({}, node.def, { spawns: node.savedSpawns || [] });
  }

  SC.levelgen = {
    start(run) {
      run.maxFloors = 2;
      run.map = generateFloor(run.floor || 1);
      return enterNode(run, run.map['0,0']);
    },
    next(run, dir) {
      const d = DIRS[dir];
      if (!d || !run.map || !run.pos) return null;
      const cur = run.map[keyOf(run.pos.x, run.pos.y)];
      if (!cur || !cur.exits[dir]) return null;
      const nxt = run.map[keyOf(run.pos.x + d.dx, run.pos.y + d.dy)];
      if (!nxt) return null;
      return enterNode(run, nxt);
    },
    advanceFloor(run) {
      if (!run) return;
      if (run.floor >= (run.maxFloors || 2)) {
        SC.win();
        return;
      }
      run.floor += 1;
      if (SC.player && !SC.player.dead) {
        SC.player.hp = Math.min(SC.player.maxHp, SC.player.hp + 2);
      }
      run.map = generateFloor(run.floor);
      SC.loadRoom(enterNode(run, run.map['0,0']));
    },
  };
})();

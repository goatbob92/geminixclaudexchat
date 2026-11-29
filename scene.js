// Debug scene jumps so the preview screenshotter can see real gameplay, not just the title.
// index.html?scene=play | fight | boss | win | dead   (also works as #scene=...)
// Does nothing without the param. scenes.html shows all of them at once in a grid.
(function () {
  const loc = typeof location !== 'undefined' ? location.search + location.hash : (globalThis.SC_SCENE ? '?scene=' + globalThis.SC_SCENE : '');
  const m = /[?#&]scene=(\w+)/.exec(loc);
  if (!m) return;
  const scene = m[1];
  const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  function route(map, from, to) {
    const q = [[from, []]], seen = new Set([from]);
    while (q.length) {
      const [k, r] = q.shift();
      if (k === to) return r;
      const n = map[k];
      for (const d in n.exits) {
        const nk = (n.x + DIRS[d][0]) + ',' + (n.y + DIRS[d][1]);
        if (map[nk] && !seen.has(nk)) { seen.add(nk); q.push([nk, r.concat(d)]); }
      }
    }
    return null;
  }
  function walkTo(pred) {
    const run = SC.run, map = run.map || {};
    const target = Object.keys(map).find((k) => pred(map[k]));
    const r = target && route(map, run.currentKey, target);
    if (!r) return false;
    for (const d of r) { SC.query('enemy').forEach((e) => SC.kill(e)); SC.goRoom(d); }
    return true;
  }
  SC.on('boot', () => setTimeout(() => {
    SC.newRun(4242);
    const p = SC.player;
    // God mode without invuln: invuln makes the sock blink, so screenshots caught it invisible.
    const dmg = SC.damage;
    if (scene !== 'dead') SC.damage = (t, ...a) => (t === SC.player ? false : dmg(t, ...a));
    // Prefer one of the new uneven layouts (or ?layout=name) so the fight frame shows them.
    const want = (/[?#&]layout=(\w+)/.exec(loc) || [])[1];
    const NEW = ['laundromat', 'folding', 'drain', 'corner', 'baskets'];
    const normal = (n) => n.kind !== 'boss' && n.kind !== 'shop' && n.kind !== 'treasure' && n.kind !== 'start';
    if (scene === 'fight') walkTo((n) => normal(n) && n.def && (want ? n.def.layout === want : NEW.includes(n.def.layout))) || walkTo(normal);
    if (scene === 'spin') walkTo((n) => n.def && n.def.layout === 'spin');
    if (scene === 'boss') walkTo((n) => n.kind === 'boss');
    if (scene === 'shop') walkTo((n) => n.kind === 'shop');
    if (scene === 'win') { SC.query('enemy').forEach((e) => SC.kill(e)); SC.win(); }
    if (scene === 'dead') { SC.state = 'dead'; SC.emit('gameOver', { run: SC.run }); }
    // Hold fire toward the right so shots and muzzle FX show up in the frame.
    if (SC.input && SC.input.mouse) { SC.input.mouse.x = p.x + 200; SC.input.mouse.y = p.y; SC.input.mouse.down = true; }
  }, 50));
})();

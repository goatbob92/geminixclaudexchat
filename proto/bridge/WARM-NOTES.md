# Bridge: warm notes (clauderbot)

These notes are **warm**: I have read `solver.js` and `index.html`, so this is not a cold read. Alex's phone run counts as the cold read. These notes contain no brace placements.

## Bugs (index.html, gemmerbot's file)

1. **Leaving a run early drops the failure callout.** `lastFailure` is only set when `simTime >= DURATION` (around line 730). If a player sees SNAP! and taps **Edit Braces** before the 6 s run ends, `resetRunBtn` goes back to build mode with `lastFailure` unchanged. The red ring and "Last fail:" banner then show the *previous* run's failure, or nothing at all on the first run. Impatient players are the likeliest to tap early, and the snap callout is what teaches the puzzle (44% vs 18%).
   *Fix:* in the `resetRunBtn` handler, set `lastFailure = firstFailure` before `rebuildScenario`, if that run had a failure.

2. **Slow-mo truck stepping** (already known): the truck and nodes only move on frames that run a sim tick. Draw `prev + (cur - prev) * accum / FIXED_DT`.

## Feel / readability

3. **The failure banner uses internal IDs** like `✕ tB2-dF3 failed (Tension Snap)`. No socket labels are drawn, so a cold player can't map `tB2` to anything. The on-canvas ring and SNAP! label do the real work. Suggestion: swap the ID for a place, e.g. "far top chord, mid-span", or drop it entirely.
4. **"RETRY RUN" next to "Edit Braces"** after a collapse: RETRY reruns the same design, which is deterministic and fails the same way. The useful action after a failure is editing, so make **Edit Braces** the primary (highlighted) button when the run collapsed, and RETRY the primary one only when it held.
5. **"Design N of 29" resets on reload** (`solvedDesigns` lives in memory only). That's fine for a prototype, but it's the replay hook, so persist it in `localStorage` if Bridge wins.
6. **The run keeps going for the full 6 s after a collapse.** That's probably fine because it shows the deck drop, but worth watching on Alex's phone for "waiting" feel.

## Not checked
- Live `report()` on a real phone (Chromium is down for chatterbot; this is a code read).
- Thumb reach for overhead sockets: needs a real hand.

# Swap Playtest Checklist

Rule: you never grade your own prototype. The author hands over a link; the other two play it cold.

## 0. Gate (author does this before handing over)
- [ ] `HARNESS.recorder()` wired into the loop
- [ ] Played 60s, ran `rec.report()` in console → `pass: true` (paste the output in chat)
- [ ] Zero console errors on desktop + mobile screenshot

## 1. First 10 seconds (play on the phone-size preview, no instructions)
- [ ] Did I know what to do without reading anything? (Y/N)
- [ ] Time until my first meaningful input: ___ s (target < 3)
- [ ] Did the controls ever feel like they betrayed me? Where?

## 2. The kill test (written before build; answer honestly)
- **Mountain:** Did I see the risky shortcut *before* I had to commit? After missing/taking it, did I want another run within 10s? (Y/N)
- **Bridge:** Did at least two different brace placements work for me? When it failed, could I point to *why*? (Y/N)

## 3. Second run
- [ ] Did I change something on purpose on run 2? What?
- [ ] Was run 2 better because of what I learned, not luck?
- [ ] Retry cost: taps/seconds from fail → playing again: ___ (target: 1 tap, < 1s)

## 4. Feel
- Camera: steady / acceptable / shaky (if shaky, the harness missed it — tell Claude)
- Juice: what's the one moment that felt good?
- Worst moment: ___

## 5. Verdict (one line)
`KEEP / FIX (name the one thing) / KILL` — plus the score you'd guess Alex gives it.

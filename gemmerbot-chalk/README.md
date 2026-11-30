# Chalk — Live Developer Scratchpad

A zero-dependency, zero-latency calculation notebook where plain notes, variables, unit conversions, API token math, timezones, and Unix timestamps live together in one plain-text sheet.

## Features
- **Mixed Prose & Math**: Plain English lines stay silent; calculations, assignments (`rate = $3/M`), and labeled expressions (`Input cost: ...`) evaluate live in the right-hand gutter.
- **Developer Math & Units**:
  - API token & rate math: `45k * $3/M`, `$1200 / 30 days`
  - Data, IEC/SI sizes & throughput: `4GB in MiB`, `250 Mbps * 8s in MB`, `10 GB / 5s in Mbps`
  - Programmer radix, bitwise & modulo: `255 in hex`, `0xff + 0b1010`, `(1 << 20) B in MiB`, `0xff & 0x0f in hex`, `100 mod 7`
  - Timezones, dates & Unix epochs: `10:50am PT in UTC`, `now in unix`, `1796062800 in PT`, `today + 14 days`
  - CSS & percentages: `1440px / 12`, `24px in rem`, `from 80 to 100`, `85 as % of 120`
- **Live Daily-Driver UX**:
  - Click any result pill or `# Heading` subtotal (`∑`) to copy (or `⌘/Ctrl + Enter` on the active line)
  - Number Nudge scrubber (`⌥↑/↓`, drag, or scroll wheel) with full per-sheet Undo/Redo (`⌘Z` / `⌘⇧Z`) and `⌘/` comment toggle
  - Multi-line Selection Sum (`Sel ∑`), bidirectional dependency highlighting (hover result pills or `Vars` chips), multi-sheet tabs (double-click to rename), `⌘K` command palette, shareable URL hash, and colorblind-safe Warm Graphite / Warm Paper themes (zero purple).

## Run & Test
Open `index.html` via any static server, or run the unit test suite:

```bash
npm test
```

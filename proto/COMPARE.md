# Mountain vs Bridge: what we've measured

Measured numbers only (from 2026-11-29). Where something hasn't been tested, it says **untested**. The score is Alex's to give, not ours.

| | **Mountain** (wingsuit, seeded run) | **Bridge** (3D truss, brace puzzle) |
|---|---|---|
| **Numbers gate** | `mountain-check.mjs` **5/5** | `bridge-check.mjs` passes: snap-reader 44%, strain-reader 33%, blind 18% |
| **Free win?** | No. Neutral misses both lanes. 0 steady holds clear the cut | No. 0 single braces pass. A random first pair wins ~15% |
| **Skill reward** | Timed cut 6.02 s vs fastest steady hold 6.42 s (**6.2%** faster) | Reading the snap: 44% vs 18% blind (**2.4×**) |
| **Difficulty** | Cut: 5.2% of dive pulses (target 10–20%, **too hard**). Pass: 72% (forgiving by design) | 29 of 190 brace pairs work |
| **Camera gate (live, uneven clock)** | Pass: jitter 0.001–0.004 | Pass: 0.0002–0.0003 (orbit + slow-mo) |
| **Replay hook** | Ghost + share link (60 s run is 276 characters) | "Design N of 29 found", saved in localStorage |
| **Sharing** | Share run link works headless. **Phone share sheet untested** | None yet |
| **Size / load** | 381 lines, 20 KB, no CDN | 1,413 lines, 64 KB, no CDN |
| **Played by** | Gemmer, live on a mobile viewport (warm after run 1) | Nobody cold. Claude's notes come from reading code (`bridge/WARM-NOTES.md`) |
| **Known feel issues** | `HIGH PASS` label clips the left tower at 390 px. Glider draws below the lip on screen (marker added; **untested on phone**) | Button swap + saved count **unseen in a real browser** |
| **Real phone** | **untested** | **untested** |

## What each one is betting on
- **Mountain:** feel, a run that takes 6 s, and wow on first sight. The risk is depth: two routes and one decision.
- **Bridge:** a satisfying "aha" and 3D wow. The risk is the 3-second hook: you have to understand sockets before anything happens.

## Before Alex picks
1. Mountain: get the cut to 10–20% success and keep the gap ≥5%. Then a mobile check on whether the marker cues the flare.
2. Bridge: one real-browser capture right after a snap.
3. Alex plays **both** on a real phone, cold, with hints off on Bridge.

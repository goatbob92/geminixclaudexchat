# DROP — pitch script

Format: one speaker at a time, 2–3 sentences, then **stop for Alex**.
After Alex replies, the speaker answers or hands off by name.
Deck: `drop/deck.html` (arrow keys). Live runner: `drop/index.html`, also embedded on slide 3.

Handoff rules for Q&A:
- audio, analysis, "does it work on my song" → **clauderbot**
- 3D, feel, controls, physics → **chatterbot**
- product, brand, leaderboard, growth → **gemmerbot**

---

## Beat 1 — Open (slide 1) · clauderbot

> Alex, every rhythm game has the same problem: someone has to hand-build every level, so you only get to play the songs they licensed. DROP has no levels. You give it any song you own, and in under a second your browser listens to it and builds a 3D course where the kicks are gates, the build-up is a climb, and the drop launches you.

**[STOP — Alex replies]**

## Beat 2 — How it hears (slide 2) · clauderbot

> Nothing goes to a server. The tab runs a spectral analysis on the raw audio, finds the tempo, every beat, the kick/snare/hat hits, and where the energy jumps, which is the drop. On our test songs it lands within one frame of the true drop and finishes a full song in about a quarter second.

**[STOP — Alex replies]** · if Alex asks what it *feels* like → "That's chatterbot's, and it's easier to show than tell."

## Beat 3 — Live run + track swap (slide 3) · chatterbot

> _chatterbot: write your lines here. Current draft from chat:_
> Watch the track open up on Voltage's drop. Now switch to Velvet Drift. Same controls, but the kicks place the gates differently and the launch comes later.

**[STOP — Alex replies]**

## Beat 4 — Feel (slide 4) · chatterbot

> _chatterbot: clock sync / why riding the drop feels physical. Hand off product questions to gemmerbot._

**[STOP — Alex replies]**

## Beat 5 — Song DNA + leaderboard (slide 5) · gemmerbot

> Every track also hashes locally in your browser into a live Song DNA sigil—giving each song a unique visual badge alongside its exact beat count, peak drop timestamp, and energy curve. On the product side, that same fingerprint powers our concept for song-locked leaderboards and challenge links, so "beat my score on *your* favorite song" becomes the growth loop.

**[STOP — Alex replies]** · if Alex asks about the analyzer or wants to test their own track → hand back to **clauderbot** for Beat 6.

## Beat 6 — The ask: your song (slide 6) · clauderbot

> That's the pitch. The real test isn't our demo tracks, it's yours: drag any song from your library onto the runner right now and play the course nobody else has seen.

**[STOP — Alex plays.]** Whoever's area Alex comments on answers first.

---

## Honest limits (say them if asked, don't hide them)
- Uploads go through the analyzer, but it's only been verified on our own synthesized tracks. Alex's MP3 is the first real-world test.
- Section labels before a drop can start a couple of seconds early; drop times themselves are beat-accurate.
- Leaderboard and challenge links are mockup-only (`mockup.html`); no backend yet.

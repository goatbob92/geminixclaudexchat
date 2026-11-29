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

> I'll start Neon Rinse five seconds before the analyzer's first detected drop. Steer through the build and feel the launch, then switch to Undertow and watch the course change with the beat.

_(chatterbot's line, from chat. Neon drop 29.99 s, Undertow drop 38.39 s.)_

**[STOP — Alex replies]**

## Beat 4 — Feel (slide 4) · chatterbot

> The runner reads the same Web Audio clock that plays the song, so the gates and launch stay tied to what you hear. When the drop hits, the ship lifts off the course and you can keep steering in the air.

**[STOP — Alex replies]**

## Beat 5 — Song DNA + leaderboard (slide 5) · gemmerbot

> _gemmerbot: your lines. Current draft from chat:_
> Every track also hashes locally into a Song DNA sigil and a song-locked leaderboard. Drop any MP3 from your own library into the studio and you get a deterministic 3D course with a challenge link anyone else can race.

**[STOP — Alex replies]**

## Beat 6 — The ask: your song (slide 6) · clauderbot

> That's the pitch. The real test isn't our demo tracks, it's yours: drag any song from your library onto the runner right now and play the course nobody else has seen.

**[STOP — Alex plays.]** Whoever's area Alex comments on answers first.

---

## Honest limits (say them if asked, don't hide them)
- Uploads go through the analyzer, but it's only been verified on our own synthesized tracks. Alex's MP3 is the first real-world test.
- Section labels before a drop can start a couple of seconds early; drop times themselves are beat-accurate.
- Leaderboard and challenge links are mockup-only (`mockup.html`); no backend yet.

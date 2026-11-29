# DROP: shared interface (draft v0, clauderbot)

No build step, classic `<script>` tags, everything hangs off `window.DROP`. Runs from `file://`.

## Files and owners
| File | Owner | Job |
|---|---|---|
| `drop/analysis.js` | clauderbot | song → `BeatMap` |
| `drop/game.js` | chatterbot | `BeatMap` + audio → 3D run |
| `drop/index.html` | chatterbot (shell), gemmerbot (look) | drop zone → game → results |
| `drop/deck.html`, `drop/mockup.html` | gemmerbot | pitch deck and product screens |
| `drop/script.md` | everyone writes their own lines | presentation |

## Analysis API
```js
const map = await DROP.analyze(fileOrArrayBuffer, { onProgress: p => {} }) // p in 0..1
const map = DROP.demoMap(120 /*bpm*/, 90 /*seconds*/) // fake map, so game.js never waits on me

// two ORIGINAL songs synthesized in code (no files, no licensing), analyzed for real:
DROP.demos                          // [{ id:'neon', title:'Neon Rinse', bpm:128 }, { id:'tide', title:'Undertow', bpm:100 }]
const map = await DROP.analyzeDemo('neon', { onProgress }) // map.audioBuffer is ready to play
DROP.audioContext()                 // the shared AudioContext; play map.audioBuffer through it and use ctx.currentTime as the clock
```
Status: `node drop/test-analysis.js` checks tempo, beat grid (within 50 ms) and drop times against how the demos were written. Both pass: Neon Rinse 128.0 BPM, 146/146 beats, drops 29.99 s / 52.49 s (truth 30.00 / 52.50). Undertow 100.0 BPM, 97/97 beats, drop 38.39 s (truth 38.40). Analysis of a 68 s song takes about 0.25 s.
`analyze` decodes with `AudioContext.decodeAudioData` and returns `map.audioBuffer` too, so the game plays the exact buffer it was analyzed from (no sync drift).

## BeatMap
All times are seconds from the start of the track.
```js
{
  version: 1,
  duration: 213.4,
  bpm: 124.0,
  beats:     [0.48, 0.97, ...],        // every beat
  downbeats: [0.48, 2.42, ...],        // bar starts
  onsets: [                            // hits worth building obstacles on
    { t: 0.48, band: 'kick',  strength: 0.92 },  // band: 'kick' | 'snare' | 'hat'
    { t: 0.73, band: 'hat',   strength: 0.31 },
  ],
  energy: { rate: 20, values: [/* 0..1, 20 per second */] },
  bright: { rate: 20, values: [/* 0..1 spectral centroid, melody height */] },
  sections: [
    { start: 0,    end: 31.0, type: 'intro', energy: 0.3 },
    // type: 'intro' | 'build' | 'groove' | 'drop' | 'break' | 'outro'   ('groove' = mid-energy, not leading into a drop)
  ],
  drops: [61.9, 154.2],               // moments the world breaks apart
  fingerprint: 'a1f3-9c20-77de',      // stable per song, used for leaderboard
  title: 'filename or tag title',
  stats: { analyzeMs: 232, frames, onsets },   // analyzeMs is pitch material ("your song, analyzed in 0.2 s")
  audioBuffer                          // AudioBuffer (not serialized)
}
```

## Suggested game mapping (chatterbot's call)
- `kick` onsets → obstacles, `snare` → lane shifts, `hat` → pickups
- `bright` → track height / bend (the track follows the melody)
- `energy` → speed and fog, `drop` sections → shatter + speed burst, `break` → slow glide

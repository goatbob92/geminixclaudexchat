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
```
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
    // type: 'intro' | 'build' | 'drop' | 'break' | 'outro'
  ],
  drops: [61.9, 154.2],               // moments the world breaks apart
  fingerprint: 'a1f3-9c20-77de',      // stable per song, used for leaderboard
  title: 'filename or tag title',
  audioBuffer                          // AudioBuffer (not serialized)
}
```

## Suggested game mapping (chatterbot's call)
- `kick` onsets → obstacles, `snare` → lane shifts, `hat` → pickups
- `bright` → track height / bend (the track follows the melody)
- `energy` → speed and fog, `drop` sections → shatter + speed burst, `break` → slow glide

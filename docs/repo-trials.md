# Repo trials (owner ask, 28 Dec 2026)

Branch `live/repo-libs`, cut from `main` at 8af1f52, ready to go to main (the live game). The same code is on `trial/repo-libs` for the Living World branch, switched off there.

All five switches are **on**. The kill switches are the `REPO_TRY` object at the top of the script: set one to `false` and push to turn it off for everybody.

## Turning them off on your own screen

| Address ending | Result |
|---|---|
| `?try=none` | every trial off |
| `?try=-noise,-wfcRuins` | all on except those |
| `?try=pathfinding,sfx` | only those |

`noise` and `wfcRuins` change the world itself, for every player at once: biome edges move, rivers appear, ruins change shape. A base standing where a river now runs keeps its pieces, on wading water.

In the console: `debugRepoTry()`, `debugPfInfo()`, `debugWfcInfo()`.

## What each one does

- **pathfinding** — `pfNextStep()` beside `mobBlocked()`. Only a mob chasing a target or walking home (aggro / leash). A* inside a 49x49 window, re-planned every 600 ms or when the goal tile moves, at most 6 searches a frame. Anything it can't solve falls back to the old straight step.
- **sfx** — `RT_ZZFX` presets beside `SFX_MIN_GAP_MS`. `playSynth()` uses them for swing, hit, heavy, hurt, pickup, levelup and click, through the same Sound effects slider. New: tame, mobdie, oracle.
- **noise** — `rtWarp()` bends where `elevRaw()` and the moisture field are read (about 5 tiles on average, 12 at most). `rtRiverAt()` turns a thin band of lowland into WATER (walkable). No rivers inside the Spawn safe zone. All safe-zone, Bazaar and arena clearings still win.
- **wfcRuins** — `rtWfcRuin()` at the top of `buildRuinCluster()`. 11x11 cells, 1.15 tiles apart, seeded from the ruin's anchor so every client builds the same ruin. Uses only the piece kinds the ruin art already draws, a well in the middle, one doorway that keeps the dungeon tag, 30 pieces at most. Falls back to the usual three layouts if the collapse fails 8 times.
- **talkingOracle** — after its fixed hint the Oracle opens a chat box. The first question loads web-llm from esm.run and the Qwen2.5 0.5B model (about 400 MB, cached by the browser after). It runs on the player's own GPU; nothing goes to a server. Its prompt holds only `ORACLE_HINTS`; an answer that mentions an Elder or a forbidden species is replaced by a fixed hint. No WebGPU (phones, Safari, Firefox): it says so and gives the fixed hints.

## Tested here (28 Dec 2026)

The game's own harnesses, run on today's main and on this build side by side (jsdom 30; no Chromium here, so run6 is skipped on both and there are no GIFs):

| Harness | main 8af1f52 | this build |
|---|---|---|
| run3 (full boot) | green, login 7.9 s | green, login 9.7 s |
| run4 | 2211 pass, 1 fail | 2210 pass, 2 fail |
| run5 (branch sweep) | green | green |

- The fail on both is the old emote gate (Living World S2 C), already red on main.
- The extra fail is `Dark Forest band untouched`, which checks an exact tile count (237760) of the old map. The noise trial reshapes the map, so the count is now 235213. With `noise` off this build passes it (2211 / 1, same as main). This is the map changing on purpose, not a bug; the pinned number needs re-measuring if noise stays.
- Fixed during testing: ZzFX sounds now count in `sfxPlays` / `sfxLastName` and fall back to the old voice if a browser can't make buffers (4 S8 sound gates were red before). WFC ruins now frame their doorway with two columns and a lintel, so every ruin keeps the gateway piece (run5's coverage gate was red before). The warp is shared between the height and moisture reads, which took login from 12.4 s back to 9.7 s.

Also checked in a Node sandbox: a mob behind a 50-tile wall reaches its goal through the gap with pathfinding and stays stuck without it; WFC ruins are identical on every rebuild, 24 to 34 pieces, exactly one doorway; the warp moves a sample about 5 tiles on average, 12 at most; rivers cover about 1.3% of lowland and never come near Spawn.

The talking Oracle can't be tested headless (it needs a real GPU).

## Licences

easystar.js MIT (Bryce Neal) · ZzFX MIT (Frank Force) · FastNoiseLite MIT (Jordan Peck and contributors) · wavefunctioncollapse MIT (Kevin Chapelier) · web-llm Apache-2.0 (MLC), loaded at runtime, not copied in. Licence headers are kept in the vendored code.

# Repo trials (owner ask, 28 Dec 2026)

Branch `trial/repo-libs`, cut from `s4/breathing-land` at 64c8c0b. Not merged, not deployed.
Every trial is OFF unless the address asks for it, so with no `?try=` the game is the Living World branch unchanged.

## How to try it

Open the game with one of these on the end of the address:

| Address ending | What turns on |
|---|---|
| `?try=all` | everything below |
| `?try=pathfinding` | mobs route around water, peaks and lava (easystar.js) |
| `?try=sfx` | new sound effects (ZzFX), plus sounds for taming, kills and the Oracle |
| `?try=noise` | wigglier biome edges and thin wading rivers (FastNoiseLite) |
| `?try=wfcRuins` | ruins laid out by wave function collapse, bigger and different each ruin |
| `?try=talkingOracle` | type questions to the Oracle (web-llm, desktop Chrome or Edge with WebGPU) |

Combine with commas, e.g. `?try=pathfinding,sfx`.

`noise` and `wfcRuins` change the world itself. Two players with different settings see different worlds, so test them alone.

In the console: `debugRepoTry()`, `debugPfInfo()`, `debugWfcInfo()`.

## What each one does

- **pathfinding** — `pfNextStep()` beside `mobBlocked()`. Only a mob chasing a target or walking home (aggro / leash). A* inside a 49x49 window, re-planned every 600 ms or when the goal tile moves, at most 6 searches a frame. Anything it can't solve falls back to the old straight step.
- **sfx** — `RT_ZZFX` presets beside `SFX_MIN_GAP_MS`. `playSynth()` uses them for swing, hit, heavy, hurt, pickup, levelup and click, through the same Sound effects slider. New: tame, mobdie, oracle.
- **noise** — `rtWarp()` bends where `elevRaw()` and the moisture field are read (about 5 tiles on average, 12 at most). `rtRiverAt()` turns a thin band of lowland into WATER (walkable). No rivers inside the Spawn safe zone. All safe-zone, Bazaar and arena clearings still win.
- **wfcRuins** — `rtWfcRuin()` at the top of `buildRuinCluster()`. 11x11 cells, 1.15 tiles apart, seeded from the ruin's anchor so every client builds the same ruin. Uses only the piece kinds the ruin art already draws, a well in the middle, one doorway that keeps the dungeon tag, 30 pieces at most. Falls back to the usual three layouts if the collapse fails 8 times.
- **talkingOracle** — after its fixed hint the Oracle opens a chat box. The first question loads web-llm from esm.run and the Qwen2.5 0.5B model (about 400 MB, cached by the browser after). It runs on the player's own GPU; nothing goes to a server. Its prompt holds only `ORACLE_HINTS`; an answer that mentions an Elder or a forbidden species is replaced by a fixed hint. No WebGPU (phones, Safari, Firefox): it says so and gives the fixed hints.

## Tested here

Done in a Node sandbox on the trial code with stub world functions:
- Whole game script parses (`node --check`), and no new name clashes with an existing one.
- Pathfinding: a mob behind a 50-tile wall reached its goal through the gap (724 steps); the old straight step stayed stuck at the wall.
- Noise: warp is deterministic; average shift 4.8 tiles, max 12.3; rivers cover about 2% of lowland; none near Spawn. About 2.7 µs per warp call.
- WFC: 40 ruins built twice, identical both times, 21 to 31 pieces each, exactly one doorway each, about 4 ms a ruin.
- ZzFX: samples build and are all finite numbers.

**Not run:** the jsdom harnesses (run3 to run6) and the GIF capture, because jsdom and the Playwright browser aren't installed in this build environment, and installing them needs the owner's OK. The talking Oracle can't be tested headless at all (it needs a real GPU).

## Licences

easystar.js MIT (Bryce Neal) · ZzFX MIT (Frank Force) · FastNoiseLite MIT (Jordan Peck and contributors) · wavefunctioncollapse MIT (Kevin Chapelier) · web-llm Apache-2.0 (MLC), loaded at runtime, not copied in. Licence headers are kept in the vendored code.

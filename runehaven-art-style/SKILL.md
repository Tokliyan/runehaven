---
name: runehaven-art-style
description: Use this skill whenever working on RuneHaven's visual rendering, art style, or Canvas 2D drawing code — including terrain, characters, buildings, lighting, shadows, particles, or camera projection. Always consult this before writing or editing any RuneHaven rendering code, even for small tweaks, since it contains the exact target aesthetic (Thronefall/Bad North/Islanders flat-shaded isometric), the projection math, the locked colour palette, and a running list of known visual problems flagged by the user that must not be reintroduced. Trigger this for phrases like "rebuild the game art", "the game looks bad", "fix the rendering", "make it look like Thronefall", or any request to touch RuneHaven's HTML/Canvas visuals.
---

# RuneHaven Art Style — Isometric Flat-Shaded Edition

RuneHaven is a 2D persistent multiplayer survival RPG (full game design in the project's game bible, not in this skill). This skill is ONLY about the visual rendering layer — terrain, characters, buildings, lighting. It does not cover gameplay logic (combat, inventory, crafting, multiplayer sync), which must never be touched when doing an art pass unless explicitly requested.

## Target aesthetic

Primary reference: **Thronefall**. Secondary influence: **Bad North** (moodier, cooler shadows) and **Islanders** (bright modular building shapes). The user has explicitly said Thronefall is the closest to what they want — lean hardest on it.

Core traits of the target look:
- Flat-shaded low-poly-style 3D, faked entirely in 2D Canvas (no WebGL/3D library)
- True isometric ground plane — tilted diamond tiles, not top-down
- No black outlines — shapes read via flat colour contrast + hard shadow only
- Tiny, ant-scale characters — world feels grand, characters feel like pieces on a board
- Hard-edged directional shadows that shift with a day/night sun angle (not soft glow)
- Warm, cohesive base palette with strong per-biome identity colours (volcano red-black, dark forest near-black green, sacred meadow golden) — never desaturated/muddy, never clashing
- Buildings and props read as solid 3D objects via 2-3 flat-shaded faces (top/left/right), not painted textures or gradients

## Technical foundations (do not re-derive each time — these are settled)

**Isometric projection**: world (x, y) → screen. Screen X is the difference of the two world axes scaled by half tile width; screen Y is the sum of the two world axes scaled by half tile height. Objects gain apparent height by subtracting a pixel Z offset from screen Y.

**Depth sorting**: every drawn entity (terrain tile, tree, rock, building, player, item, projectile) sorts back-to-front by `world x + world y`. This is the single most common isometric bug — always verify sorting is applied to ALL entity types, not just some.

**Elevation**: terrain has integer height levels (water/deep = -1, ground = 0, hills = 1-2, peaks = 3). Higher tiles cast visible stepped cliff faces down to their lower neighbours (south and east faces specifically, shaded darker than the top face) — this is what makes the ground read as tiered rather than flat. If a screenshot shows terrain looking flat with no elevation read, this is the first thing to check — the cliff-face rendering is likely missing or too subtle.

**Movement/data model**: player position stays plain flat world x/y coordinates in the database — isometric is a rendering-only concern. Never let an art pass touch the data model, combat math, or multiplayer sync. Mouse aim converts screen→world via the inverse of the projection formula above before combat logic runs; combat itself is unchanged flat-world distance math.

**Sun/shadow direction**: shadows are computed from the shared day/night clock — long and low-angle at dawn/dusk, short near midday, faint stub shadows at night. This must be a real per-object shadow shape (a flat dark polygon/ellipse offset in the sun's direction), not a static blob under every object.

## Locked colour palette (biome → [top-face colour, alt-shade for checkerboard variation])

```
Deep water    #2c5a72 / #295570
Shallow water #43859e / #40819a
Shallow halo  #6fb0c4 / #6daec2
Sand          #e6d5a0 / #e0cf98
Plains        #8fb562 / #89b05c
Meadow        #a3c470 / #9dbf6a
Forest        #75a355 / #6f9e50
Dark forest   #3c5c36 / #375631
Rock          #b3a993 / #ada38d
Peak (snow)   #ece7db / #e6e1d5
Volcanic rock #5c3c3c / #563838
Lava          #ff7a3c / #f97438
Ruins         #bcb4a2 / #b6ae9c
```

**`Shallow halo` is a shipped v8 addition to this locked palette, named here for
the first time (slice 9c, owner's answer to `docs/nightly/8.md` decision 7, Sun 27
Dec 2026).** The three water rows map to the game's `B` enum as: `Deep water` is
`B.DEEP`, `Shallow water` is `B.WATER`, and `Shallow halo` is `B.SHALLOW` — the
band `biomeAt` puts between `B.WATER` and the land, whose `PAL` comment has called
it "+ shallow-water halo" since v8. It is live in `main`, not an S4 addition. Read
a `#6fb0c4` in the water as this entry, not as palette drift. Both of its values
are read off `PAL` in `runehaven.html`; the alt shades on the rows above it are
this skill's own older numbers, which drifted from the file (the 2026-08-21
entry records that for Deep water). Nothing in that older drift is changed here.

Flat-face shading formula: side faces are the top colour darkened by a multiplier (~0.72 for the "SW-facing" face catching less light, ~0.55 for the "SE-facing" face in full shadow). Keep this ratio consistent across ALL objects (terrain, trees, rocks, buildings) so the whole world reads under one consistent light source.

## Known visual problems flagged by the user (running list — check new builds against this before shipping)

### 2027-01-02 (Living World S4 — TWO SHIPPED-PIXEL FIXES, daily slice 9g) — ON BRANCH `s4/breathing-land`, NOT MERGED
The first slice since the owner's merge of Wed 30 Dec 2026 that is ALLOWED to
move pixels `main` ships — NEXT_BUILD rule 9 names this as the exception, with
before/after GIFs and the owner's approval. Both fixes are defects earlier
slices found, measured and deliberately left alone. Every `PIXEL_BIOMES` switch
is byte-identical to what `main` ships (all six true) and `REPO_TRY` is
untouched; nothing was merged and nothing was pushed to `main`. Four GIFs in
`docs/nightly/`: `reeds9g-volcano-day.gif`, `reeds9g-volcano-night.gif`,
`tufts9g-forest-day.gif` and `forest9g-reset.gif`, BEFORE in all four being the
branch head `ee7f4f2`. Full report `docs/nightly/9g.md`.

- **A TUFT BEHIND A CLIFF IS NO LONGER DRAWN OVER IT.** `pbDrawTufts` is one
  flat pass called after the WHOLE ground, depth-sorting nothing against the
  terrain, so a tuft whose own tile was hidden behind higher ground in front of
  it was painted on top of that ground — this skill's own "Depth sorting: every
  drawn entity sorts back-to-front by `world x + world y` … always verify
  sorting is applied to ALL entity types, not just some", with the tuft pass as
  the entity type it was not applied to. `docs/nightly/9d.md` measured 27 of 40
  reeds with rock, not water, at their own base pixel; 9e.md recorded that
  `coast` shipping true made it live. **The fix is `pbTuftHidden`, a ray walked
  once per tuft inside `pbBuildTufts`** — invert the projection at a candidate
  height and the world point landing on the base pixel `h` levels up is at
  `(gx + s, gy + s)` with `s = (h - h0) * HZ / (2 * IH2)`, the same offset on
  both axes, one level of it being `PB_AIR_SHIFT`'s own 0.727 tiles. Any tile
  whose top stands at or above that ray blocks the pixel. **Cull, not sort**, as
  the slice's "whichever is smaller and cheaper" allows, and **at build time**,
  because terrain height is fixed for a world, the projection never rotates and
  `pbOnGroundReset` drops the lists on every rebuild. The live pass is
  byte-identical and draws 4.9% fewer sprites.
- **It is NOT the reeds' problem alone, which is the half nobody had measured.**
  Over 12,507 tufts on an unbiased grid across the whole map, culled by biome:
  SHALLOW 230 of 1212 (19.0%), SAND 17 of 427, FOREST 18 of 1626, MEADOW 15 of
  1169, DARKFOREST 5 of 270, PLAINS 52 of 7803 (0.67%). `tufts9g-forest-day.gif`
  is the clearest of the four: grass standing on the pale slope ABOVE the green,
  on the dark cliff face, and on the tan band, all three gone after.
- **THE FIRST VERSION OF THIS FIX WAS WRONG AND THE DOUBT PASS CAUGHT IT, before
  a single picture was taken.** It sampled the ray once per whole height level —
  0.727 tiles on each axis, **1.45 along the `x + y` the screen cares about** —
  so the tiles the ray crosses BETWEEN samples were never tested. The
  fresh-context review measured the residue and then measured how far down each
  cliff face the leftover base pixels sat: **28 of 2987 tufts still over a face,
  the two worst 17 px and 23 px down a 32 px cliff, both on SHALLOW**, which is
  to say reeds, which is to say the defect still shipping. It is a tile-by-tile
  DDA now, entering every tile the ray touches including both at a corner, for
  about six height lookups instead of four. Against a brute-force silhouette
  walk: **0 tufts drawn over a top face, 0 over a cliff face, 0 culled while
  visible**, so the gate asserts zero rather than a bound fitted to a residue.
- **THE FOREST'S LIGHT NO LONGER HANGS OVER A WORLD THAT IS GONE.** `pbAirChunk`
  keys on chunk coordinates with no seed and bakes the tiles that were FOREST or
  DARK FOREST *at build time* with their `groundZ`; the draw consumes those
  lists with no biome re-check, testing the switch and never `biomeAt`. Nothing
  ever dropped the caches, so after an Unmaking the SHIPPED forest drew dapples
  and shafts on the previous world's tiles at the old heights, and a player
  standing still never evicted them. `pbAirChunks.clear(); pbAirCells.clear();`
  in `pbOnGroundReset` — `docs/nightly/9c.md`'s own one line, waiting since 28
  Dec for a slice allowed to move shipped pixels. **`forest9g-reset.gif` is the
  whole thing in one picture**: rebuilt to a seed where that ground is 25 of 25
  probes volcanic rock, the branch head draws **96 pale forest dapples pooling on
  lava-cracked rock** and this build draws **0**.
- **Frame cost, all six switches on against all off**, at the two spots these
  tufts live in: x0.985 and x1.071 at the river, x1.031 and x1.037 at the Forest
  edge, against the 1.15 limit. The occlusion test's own cost is on the
  chunk-build path, not the frame: `pbBuildTufts` goes from 0.048–0.051 ms a
  chunk to 0.057–0.063 over 4,320 warm builds, which at three builds a frame is
  at most +0.035 ms in a 16.7 ms frame.

## JUDGMENT CALLS THIS VERSION
- **Cull rather than clip.** A tuft whose base pixel a nearer tile covers is not
  drawn at all, rather than clipped to the part of it that would show. The slice
  allows "depth-sort or occlusion test, whichever is smaller and cheaper" and a
  clip is neither; a tuft whose base is behind a cliff is behind the cliff. If
  the owner wants tall reeds to peek over a one-step bank, that is a look
  decision and wants its own slice.
- **`PB_TUFT_OCC_H = 4`** is read off `rawHeight`'s PEAK branch (`2 + round(noise
  * 2)`) rather than derived symbolically, and the gate scans 1,726,596 tiles
  every third in both axes to assert nothing stands above it. One-sided on
  purpose: a tile above the ceiling is what would be missed.
- **PEAK's `variedZ` jitter, up to +9 px, is left out of the test.** It can only
  make an occluder taller, so ignoring it under-culls and never over-culls. No
  tuft biome is PEAK, so it only ever applies to an occluder.
- **The rebuild GIF uses a FIXED seed** through `debugWorldSeedSet` rather than
  the Unmaking's random one, because the before half and the after half have to
  land in the same new world to be comparable. run4's clause drives the real
  `performWorldReset()`.

## WHAT THE FRESH-CONTEXT REVIEW FOUND
Eleven findings, and it earned its keep twice: one real defect in the fix (the
per-level ray above, fixed before any GIF was taken) and three gate assertions
that proved nothing — `PB_TUFT_OCC_RISE` compared against the same three
constants (`X === X`), a purity probe calling the function twice in one tick
(passes for any deterministic function, camera-readers included; it moves the
player and the camera between calls now), and a sparse one-sided height scan.
A fourth: step 2's clause asserted `pbAirCells` empty after the reset but never
non-empty before, so it would have stayed green with the clear deleted — it
drives `pbDrawAirLight`, the one writer of that map, and asserts both now. Two
findings are declared trade-offs rather than fixed, three are reported to the
owner in `docs/nightly/9g.md` section 6, and none was noise. Cross-model
skipped: non-interactive context. Gate integrity: run4 **2249 -> 2253**, run6
**35 -> 35**, `debug/run4.js` +399 / -0, no clause silenced or loosened, no
existing tunable moved.

### 2026-12-25 (Living World S4 — SAND and DARK FOREST follow-ups, round 2, daily slice 7c) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.sand` and `PIXEL_BIOMES.darkforest` both ship **false** and
nothing here is in `main`. This is not a biome either — it is the owner's
seven answers of Mon 21 Dec 2026 to the seven decisions `docs/nightly/7b.md`
raised, turned into code. Before/after GIFs are `docs/nightly/sand7c-day.gif`,
`sand7c-full.gif`, `darkforest7c-mist.gif` and a fourth diagnostic one,
`darkforest7c-mist-proof.gif`; BEFORE in all four is the branch head this
slice started from, not main. The full report is `docs/nightly/7c.md`.

**Seven answers, and every number in them is the owner's but one.** The
exception is named below.

- **The blowing-sand bar scales with the wind.** 7b's flat 0.33 moved the
  DESKTOP as well as the phone: at Wind motion Full the sweep went from 182
  streaks on 13 of 24 instants to 325 on 24 of 24 — not more sand at once, the
  cap of 14 held, but sand blowing all the time. `pbAirStreakBar()` is **0.42
  at Full, 0.33 at Low, linear in `WIND.amp` between**. Measured
  deterministically over the real gust field, 24 fixed instants and 81 tiles:
  **452 of 1944 tile-instants** can raise sand at Full against **1258** under
  7b's flat bar — 35.9% of its reach. The real spawner agrees: Full 227 on 17
  of 24, Low 10 on 1 of 24, Off none.
- **A sand streak over the SEA comes down onto it.** The datum is
  `pbLifeSurfZ`, not `groundZ` — the same number on every tile at or above
  ground level, `-HZ` over water, so one call closes the sea half of 7.md R2
  and the land half does not move by a bit.
- **And it EASES onto a new datum** instead of stepping. `PB_AIR_STREAK_ZTAU`
  0.15 s, the owner's number, plus a hard per-frame ceiling
  `PB_AIR_STREAK_ZSTEP` **1.6 px — the one number this slice chose** — because
  an 0.15 s ease alone cannot promise the owner's 2 px bound at the main
  loop's own `dt` clamp of 0.05 s, where 16 px eased is 5.33 px in a frame.
  Largest frame-to-frame z move: **1.600 px at 60, 30 and 20 fps alike**,
  against 7b's whole 16 px. **What it costs, and it is the old defect in slow
  motion:** 7b's assignment was never wrong in POSITION, only discontinuous;
  the ease is continuous and wrong in position for the whole settling window,
  so a streak crossing onto a tile one step up is briefly drawn INSIDE the
  slope again. A 16 px step takes **0.400 s** to come within 1 px at 60 fps
  and a streak crosses a tile every 0.17-0.27 s, so over broken ground it never
  quite arrives.
- **The Dark Forest's mist freezes WHERE IT IS at Wind motion Off**, at each
  cell's own phase, not at the shared `CYC * 0.5` pin 7b used. Toggling Full to
  Off at one instant changes **nothing**: same 21 puffs, same 9.4362 of drawn
  alpha, all 84 ellipses in the same places, 0.00% against the owner's 5% bar.
  It then stays still across a whole world-day. **Reduce motion keeps 7b's pin
  by instruction** — it is an accessibility setting, not a look setting.
  **The drift is frozen as a VECTOR**: freezing its length alone left every
  bank swinging round its own birthplace as the live wind veered (up to 1.25
  rad off its base), which a gate caught and reading did not. Slice 7b could
  not have had this bug: its pin makes `dr` exactly zero.
- **A correction to 7b's "1.6x foggier".** Measured on what is DRAWN rather
  than on `env`, Reduce motion is **1.09x the alpha per puff and fewer puffs**,
  not 1.6x: the lowest-env cells never reach the screen, since `env < 0.06`
  drops the bank and `lv < 1` drops the puff.
- **The ripple set is unchanged**, as asked: four crest orientations, 7.1554
  art px pitch.
- **The ripple direction carries no `cos` or `sin`.** `PB_SAND_RIP_B` holds
  the eight h-values where the old argmax changed its answer; `pbSandRipple`
  compares one hash against them. **It costs no look change at all** — checked
  against the real argmax at 40,000 evenly spaced h, and by the fresh-context
  review at 2,000,000 random h, at +/-3 ulps either side of every boundary and
  on 20,000 real seeds: zero disagreements. Every seed keeps the vector it had,
  and the cross-engine divergence class is gone. `i & 7` wraps the top bucket,
  which is load-bearing: `hash2` divides by 2^32 - 1, so h can be exactly 1.0.
- **The gull gets its lift back.** `2.8 * Math.sin(Math.PI * cyc / 1.4)`, the
  owner's formula. Peak **2.8000 px** against 7b's taper's 0.700, **0.0000 px
  at both ends** of the 1.4 s burst, peak at **cyc 0.700** — the middle — so
  the bird rises through the first half of its flap and settles through the
  second instead of descending through the whole back half. Largest
  frame-to-frame step over a whole 8.5 s cycle: **0.1945 px** against the
  owner's 0.5. **One limit:** that bar is frame-rate conditional, because the
  half-sine's peak rate is 8.983 px/s and the gull reads the unclamped wall
  clock — it breaks below about **18 fps**, where the streak's 2 px bar was
  deliberately made unconditional.
- **Cost.** Real frames per second, interleaved on/off: Sand **x0.935 at zoom
  1.0 and x0.985 at the 1.6x default**, Dark Forest **x1.059 and x1.050**,
  limit 1.15. Nothing here adds a draw; blowing sand at Full costs LESS than
  last night, because the bar went back up. Cold chunks, reported not gated:
  Sand 7.70 ms (texture 4.90), Dark Forest 7.30 (5.30); warm 1.58 and 1.40.
- **Gates.** run4 2243 -> **2248 PASS / 1 FAIL**, run6 35 -> 34 PASS / 1 FAIL
  under load and **35 PASS / 0 FAIL** on a clean re-run, run3 and run5 clean.
  Six new clauses, five UPDATED and none relaxed (7b-1, 7b-2, 7b-5, 7b-6 and
  SAND 6 all pin lines this round moves; each asserts the new truth and keeps
  its own measurement). **run4's one red is NOT this slice's and was proved so
  rather than assumed**: a baseline run of the branch head this slice started
  from failed the same single clause and nothing else, 2242 PASS / 1 FAIL.
  **13 mutations run, 13 caught**, 11 by a MEASUREMENT; the one pin-only is
  explained in the report. One clause was strengthened because the mutation
  pass walked through it: 7c-1 wrote the two bars into its own arithmetic and
  then asserted the answer — the same shape slice 7b caught in its ripple
  clause — and reads them off the code now.
- Do not reintroduce: a blowing-sand bar that does not scale with `WIND.amp`
  (one bar for every setting moves the desktop when you aim at the phone); a
  streak datum that reads 0 over water; a z correction that steps rather than
  eases, or an ease with no per-frame ceiling (the two bounds are not the same
  requirement); a mist freeze that pins every cell at one shared phase, or one
  that freezes the drift's length while leaving its direction live; a Reduce
  motion branch that looks like the Wind-Off branch — they are an accessibility
  setting and a look setting and the owner has said they may differ; a ripple
  direction picked by an argmax over `Math.cos`/`Math.sin`, or a bucket index
  without the `i & 7` wrap; a gull flap term that is non-zero at either end of
  its burst.

(Correction to the entry below, from slice 7c on Mon 21/Thu 24 Dec 2026. In
the SLICE 7b entry: the blowing-sand bar is **no longer a flat 0.33** — it
scales with `WIND.amp`, 0.42 at Full and 0.33 at Low, so "the desktop moved
too" is **fixed**; the streak that ignores the ground is now fixed **over
water as well as land**, and the 16 px pop it introduced is **gone**, traded
for a lag; the gull's peak lift is **2.8 px again**, not 0.700, and it no
longer descends through the back half of its flap; "about 1.6x more mist,
perfectly uniform" at Wind motion Off is **no longer true** — Off freezes each
cell at its own phase now, and the measured gap was never 1.6x on what is
drawn; and `pbSandRipple`'s `cos`/`sin` argmax is **gone**, with every seed
keeping the vector it had. Everything else in that entry stands.)

### 2026-12-24 (Living World S4 — COAST AND WATER, daily slice 8) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.coast` ships **false** and nothing here is in `main`: the sea in
the game today is exactly main's. The sixth and last forged biome of S4, and
the one night of the six that is mostly a repair — four of the five coast notes
the 1a review left on 2026-11-24, fixed with a gate each, plus the last copy of
the ambient-life clock bug. Report and five GIFs: `docs/nightly/8.md`,
`docs/nightly/coast-*.gif`.

- **The tide stops running onto the bank.** The bright foam line sits 0.08 of a
  tile out in the water and that inset is SHIPPED art, so it did not move; the
  swash is clamped instead. `PB_AIR_TIDE_RUN` 0.04 caps the RUN-UP (the retreat
  keeps its full `PB_AIR_TIDE_A` 0.12). One tile of inward offset is 19.677 px
  perpendicular to the shore edge, so the line's centre sat 0.787 px onto the
  bank for 26.8% of every 14 s cycle before tonight — the fixed defect **foam on
  the grass of vertical shores**, dormant behind the switch. Measured over 420
  shore tiles: the centre now reaches the edge 0 times.
- **No foam on the south and east shores** (the locked rule, the owner's answer
  3 of Sun 20 Dec 2026). `pbDrawWaterExtras` had been laying two strokes along
  every south and east edge, where the land stands IN FRONT of the water and a
  stroke lands on the bank — the "white L-brackets" Gauntlet S2 R3 removed from
  `render()`. Both strokes are gone and so is everything that existed only for
  them: `pbAirSeg`, both segment batches, both foam palettes, `PB_AIR_LV`.
  `st.foamSE` stays as the counter that proves it holds at 0. The wet-sand band
  on those edges stays — the rule is about foam.
- **The tide's screen offsets snap to whole backing pixels** (`pbAirSnapD`),
  like everything else in the air module. It snaps the DELTA, not the point, so
  a zero offset is still exactly zero and the shipped surf has not moved.
- **The wet band travels with the line above it.** Under the north and west foam
  it was pinned to the tile edge while the bright line moved up to 2.4 px up the
  beach; it takes the same swash offset now.
- **The dragonfly's wing is on the world clock** (`pbLife_Ts * 19.2`, the same
  rate as the old `pbLife_T / 52`). This was the LAST copy of the defect slices
  4, 5 and 6 each fixed one of — the bee, the deer, the crow. Every frame of
  every ambient creature in the module is now a pure function of the world clock
  and the tile hash, which is what the ambient-life pillar asks for.
- **What the coast is, measured.** One switch covers THREE terrain ids (SHALLOW,
  WATER, DEEP) and so three ground textures, 4, 3 and 3 colours of the 40
  allowed; only SHALLOW carries the floor you can see through, which is why it
  is the busiest at 12.2% of its art pixels against WATER's 2.9% and DEEP's
  1.7%. It is the only forged biome with NO tree AND no ground prop. Its reeds
  and lily pads are the only tufts in the game drawn in another biome's palette
  (the Meadow's), which is how a water plant reads green against blue with no
  new entry, and the lily pad is the only tuft kind whose lean frame is folded
  to 0 — a pad floats, it has no blade to bend.
- **The lily pad very nearly cannot grow, and nothing was changed about it.**
  `pbTuftPlan` wants a SHALLOW tile with NO cardinal land neighbour, but
  `biomeAt` only makes a tile SHALLOW where a cardinal neighbour IS land. Over
  2500 SHALLOW tiles scanned across the map: 2500 shore, 0 open, 0 lily pads,
  1534 reeds. Reported for the owner, as slice 6 reported that crows cannot
  live under the Dark Forest's canopy.
- **Absent and reported, never invented:** the README Coast row's floating weed,
  wooden pier stubs and shells (no `coast` key in `PB_PROP_P` at all) and its
  shoreline tree reflections (the only reflection in the game is the Tower's,
  which is v8 and shipped).
- **Cost.** Real frames per second at the shoreline, interleaved on/off in one
  session: **x1.038** at zoom 1 and **x1.013** at 1.6, limit 1.15. Canvas
  operations x1.041 baked and x1.023 with the forge off. 46 sprites bake at
  0.08 ms each, 33 colours at most. A warm shoreline ground chunk is 1.21 ms;
  the cold one is **4.90 ms**, inside the 6 ms budget, and it is the only cold
  chunk in S4 that may generate three ground textures at once — it generated
  3 in 3.20 ms.
- **Gates.** run4 2234 -> **2243 PASS / 0 FAIL** (nine new, COAST 1-9), run6
  33 -> **35 PASS / 0 FAIL**, run3 and run5 clean (1366 coverage draws). **13
  mutations, 13 caught.** Two gates above this slice were UPDATED and neither
  relaxed, each with its reason in the file: slice 1a's surf clause now pins
  `pbAirSnapD` and measures the DRAWN point against the world-space one
  quantised to the backing grid, and slice 7b's mist clause pins the tide
  through `pbAirTide`'s whole body rather than one expression.
- **One real defect the fresh-context review caught and this slice fixed:**
  snapping each screen axis on its own moves the swash off the shore edge's
  normal by up to 0.671 px at view scale 1, which was more than the margin
  `PB_AIR_TIDE_RUN` 0.06 left — at a view scale near 1.1364 the foam line's
  centre landed ON the edge. The clamp is 0.04 now and the gate measures the
  drawn line over 61 view scales instead of the pre-snap number.
- **Known and reported, not fixed** (all in `docs/nightly/8.md` with numbers):
  the clamp fixes the line's CENTRE, so 0.413 px of the 2.4 px stroke still
  reaches past the edge onto the bank's cliff FACE — making that zero needs a
  0.019 clamp (no swash at all) or a move of the shipped inset, which wants its
  own slice; the one-sided clamp flat-tops the swash, so the waterline parks for
  about 27% of each cycle while the band under it keeps changing; snapping per
  tile puts a ~0.9 px kink in the band about every 4 tiles; the south and east
  wet bands still carry no tide offset; and `PAL[B.SHALLOW]` `#6fb0c4` is a
  shipped addition to this skill's locked palette (the skill's "Shallow water
  #43859e" is this file's `B.WATER`) that the palette block does not yet name.
- Do not reintroduce: a foam stroke on a south or east shore; a swash that
  carries the bright line's centre past the shore edge; a tide offset that is
  not on the backing-pixel grid; a wet band pinned to the tile edge while the
  line above it moves; a creature frame driven by `pbLife_T` rather than the
  world clock.

### 2026-12-21 (Living World S4 — SAND and DARK FOREST follow-ups, daily slice 7b) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.sand` and `PIXEL_BIOMES.darkforest` both ship **false** and
nothing here is in `main`: the beach and the Dark Forest in the game today are
exactly main's. This slice is not a biome — it is the owner's nine answers of
Sun 20 Dec 2026 to the questions slices 5, 6 and 7 raised, turned into code.
Before/after GIFs are `docs/nightly/sand7b-*.gif` and
`docs/nightly/darkforest7b-mist*.gif`, and BEFORE in all five is the branch
head this slice started from, not main — both switches are false, so main
would have shown the owner his own beach rather than what his answers did. The
full report is `docs/nightly/7b.md`.

**Six changes, every one of them the owner's own number or formula.** Nothing
here was designed by the night.

- **The gull stops snapping.** `pbLifeStepGull`'s flap lift was `cyc * 2`,
  which ramped to 2.800 logical px over the 1.4 s burst and then vanished in
  the single frame `flap` went false — a 2.8 px drop on a bird 64-92 px up,
  once every 8.5 s, with its shadow jumping with it. It is
  `cyc * 2 * Math.max(0, 1 - cyc / 1.4)`, the owner's own taper. Measured over
  a whole cycle at 1/30 s: largest frame-to-frame step **0.0900 px** against
  his bar of 0.5, where the same measurement read 2.800 before. Note what the
  taper costs, because "taper" and "remove" are not the same thing: peak lift
  falls from 2.800 px to **0.700 px** at `cyc` 0.7, and the gull now descends
  through the second half of its own flap. That is the owner's formula
  verbatim; a half-sine would taper at both ends and keep the lift.
- **A sand streak rides the ground — the land half of it.** Its `z` was
  absolute and nothing re-based it, so a streak crossing a slope was drawn
  about 14 px inside it. The spawn offset is kept as `zo` and both the spawn
  and every step read `groundZ` at the streak's current tile. **The sea half
  of that defect is NOT fixed and the code says so**: `groundZ` is
  `max(0, heightAt) * HZ`, so it reads 0 over water where this module's own
  water datum is `pbLifeSurfZ`'s `-HZ`, and a streak out over the sea sits
  exactly where it always did. The owner's instruction names `groundZ`, and
  putting streaks down on the water is a look change. And the fix has a price
  of its own: `groundZ` is a step function of the whole tile, so `z` now moves
  **HZ = 16 px in one frame** when a streak crosses a height boundary, which
  it does several times in its 0.7-1.4 s life. The 2.8 px pop on the gull was
  removed and a 16 px pop on the streak was accepted, by instruction.
- **The beach stops reading like fabric.** The ripple phase's divisor is **32**
  against the old 12, so the period is **7.1554 art px** (4.4721 logical, about
  five across a 44-px tile top) against 2.68 art px / 1.68 logical, at which a
  ripple LINE could not survive quantisation and all that was left was a
  stipple on a fixed diagonal lattice. The trough band stays at the owner's
  0.11. The wobble is untouched at `* 22` and the same number quietly fixes it
  too: over the divisor it was **1.83 full periods** of jitter, which displaced
  a crest past its neighbours instead of bending it, and at 32 it is **0.69**,
  so a crest bends. Looked at magnified before and after: spaced crests where
  there was a stipple.
- **The ripples are this WORLD's.** They ran along the world -y axis on every
  beach on every seed. `pbSandRipple` takes the same base angle `windFrame`
  starts from, `hash2(worldSeed | 0, 17, 9931) * 6.2832`, and nothing that
  moves — no clock, no live `WIND` read — projects it into the axes the
  texture is really laid in (`pbGroundTex` hands the pattern an unrotated
  `DOMMatrix`, so art px run along SCREEN x and y, not world x and y) and picks
  the nearest of **eight whole-number vectors, all of length sqrt(20)**, so the
  pitch is identical on every seed and only the angle moves. It stays baked in
  the ground chunk cache; nothing is redrawn per frame. Over eight seeds: five
  distinct directions, stable on re-asking, five distinct textures, tiling
  holds for all eight candidates. **Two limits, both reported:** eight vectors
  are four crest orientations, so a crest can sit up to **26.57 deg** off
  square (measured worst over twelve seeds, 23.56); and it is square to the
  wind's BASE, while the live wind wanders up to **+/-1.25 rad** off that base
  (mean deviation 34.1 deg, over 45 deg for 30.5% of the time), so the crests
  are square to the wind on average and not at every moment. Set-once is the
  owner's own choice and is what keeps the texture baked.
- **Blowing sand reaches the phone.** The spawner's bar is **0.33** against
  0.42. At Wind motion Low, the phone default, a clear sky peaks at
  `0.550 * 0.5 * 1.3 = 0.3573` and so used to miss by 15% with no escape hatch,
  because a beach never has weather. Measured over a whole 232 s wind cycle:
  Low raises **36 streaks on 3 of 24 instants** where it raised none, and Off
  still raises none, structurally — `WIND.amp` is 0 there and `pbAirSpawn`
  returns on that line before it reaches the bar. **The desktop moved too and
  the owner did not ask for that:** at Full the same sweep raises **325
  streaks on 24 of 24 instants** against slice 7's 182 on 13 of 24. Peak alive
  is 14 either way, the cap, so what changed at Full is how OFTEN sand is
  blowing, not how much at once. A bar that scaled with `WIND.amp` would have
  moved Low without touching Full; 0.33 flat is the owner's number.
- **The Dark Forest's mist stops at Wind motion Off.** `f.still` is
  reduce-motion only, so Off left the drift at the 0.05 base — 53% of Full, not
  zero — and the 96 s bank cycle kept re-rolling every puff. A local
  `frz = still || !WIND.amp` freezes the drift and the bank clock. **It also
  thickens the mist, and that is reported rather than tuned:** freezing pins
  every cell's `age` at `CYC * 0.5`, so `env` is 1.0 in every cell at once
  where it averages 2/pi across staggered cells at Full — about **1.6x more
  mist, perfectly uniform**, and every bank re-rolls its position on the way
  in rather than parking where it stood. That is the shape the reduce-motion
  branch already had, which is why it was kept.

**The three the same owner answer says to LEAVE MOVING at Off are untouched
and pinned so a later night cannot quietly freeze them**: the coast tide, the
Forest's dapple and its light shafts. Reduce motion still stops everything.

- **Cost.** Real frames per second, interleaved on/off in one session:
  Sand **x0.939 at zoom 1.0 and x1.079 at the 1.6x default**, Dark Forest **x1.074 and x1.045**, limit 1.15. In
  deterministic canvas operations (run4) the Sand is x0.939/1.079 by frame rate (run4's canvas-operation figure is unchanged by this slice: the ripple is the same per-art-pixel test with a different constant) baked. The
  ripple change is free by construction — the same per-art-pixel test with two
  different constants, inside the same baked texture — and the mist change
  removes work at Off rather than adding it.
- **Gates.** run4 2229 -> **2234 PASS / 0 FAIL**, run6
  33 -> 33 PASS / 0 FAIL (run twice), run3 and run5 clean. Five new clauses, two UPDATED and neither
  relaxed: SAND 2 used to assert "the ripples do not turn with the wind" and
  SAND 6's table had a row asserting ZERO streaks at Low — both were true of
  the code slice 7 measured and both are exactly what the owner answered, so
  each asserts the new truth and asserts MORE than it did (SAND 2 now proves
  tiling for all eight candidates as well as this world's; SAND 6's Low row now
  asserts a positive, the harder half, with every other row unchanged).
  **13 mutations run, 13 caught**, 10 of them by a MEASUREMENT rather than a
  pinned line; the three pin-only ones are each explained in the report.
  Three clauses were strengthened because the mutation pass walked through
  them: the ripple clause was computing its pitch from a number written into
  the gate, the streak clause never called the real spawner, and when it did it
  stood on a beach at ground level, where an absolute z and a ground-relative
  one are the same number.
- Do not reintroduce: a ripple phase whose period does not divide the 192-px
  tile (the eight candidates are whole-number vectors for exactly this reason);
  a ripple direction that reads the LIVE wind rather than the world's base
  angle, which would take the texture out of the chunk cache; clearing the
  WHOLE texture cache on a world reset, which makes the shipped build
  regenerate two textures that do not depend on the seed; a streak whose z is
  absolute; an ambient frame picked from `pbLife_T` instead of the world clock;
  freezing the tide, the dapple or the light shafts at Wind motion Off.

(Corrections to the two entries below, from slice 7b on Sun 20/Mon 21 Dec
2026. Both still describe code the owner has since asked to change, and this
file is what the next session reads before it reads the code, so read these
six lines with them. In the SAND entry: the ripple period is **7.1554 art px**,
not 2.68 — the divisor is 32; the wobble is **0.69 of a period**, not 1.83; the
blowing-sand bar is **0.33**, not 0.42, and blowing sand DOES now reach Wind
motion Low; and "the ripples never turn with the wind / their crests run
exactly along the world -y axis on every beach on every seed" is **no longer
true** — the direction is chosen once per world from the wind's base angle. The
gull's 2.800 px altitude drop is **fixed** (largest step now 0.0900 px), and
the streak that ignores the ground is fixed **over land only**, not over water.
In the DARK FOREST entry: "Wind motion: Off does not stop the ground mist" is
**fixed** — it stops drifting and stops re-forming, and it also becomes about
1.6x thicker and uniform while it is off. Everything else in both entries
stands.)

### 2026-12-20 (Living World S4 — SAND, daily slice 7) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.sand` ships **false** and nothing here is in `main`: the beach in
the game today is exactly main's. Before/after GIFs for the owner are in
`docs/nightly/sand-*.gif` (day, dusk, night, a wind closeup, the beach's real
border and an honest border against main as it ships); the full slice report is
`docs/nightly/7.md`. The owner flips the switch after he has seen them.

**`runehaven.html` is byte-for-byte unchanged by this slice**, and that is the
headline rather than an omission. Slices 4, 5 and 6 each carried one repair —
the bee's wing clock, the deer's bolt clock, the crow's wing-beat clock — and
this one carries none, because **both of the Sand's creatures were already on
the world clock**. The review found plenty; every actionable item is dead code
in shared or shipped paths, a tunable number, or a change to how the biome
moves, and the slice's own instruction is *the texture reads like fabric:
report, do not redraw.*

What the forged Sand is, with the switch on:
- **A ribbon, not a field, and almost everything follows from that.** Sand is
  **4.66%** of the land, it exists only where water is within two tiles
  (`featureTypeAt` turns inland sand into ROCK), and the **densest 11x11
  window anywhere within 900 tiles of spawn holds 51 of 121**. Every tool in
  `debug/` that hunts for a biome asks for more than 100 and so cannot find
  this one; both `s4cap.js` (which has a `coast` spot that can) and
  `s4fps.js` (which gained a densest-window fallback) are dealt with in the
  report.
- **The cheapest ground in the game and the brightest.** `pbTexGen(B.SAND)`
  is **four colours** against the Dark Forest's 7, the Plains' 12 and the
  Forest's and Meadow's 14, mean luminance **199.7** against the Plains'
  162.2, and it covers only **18.3%** of the tile so `pbTone` and the flat
  top still read through. Three of its four colours come off `PAL[B.SAND]`
  `#e6d5a0` through `pbMix` — the best ratio in S4; the fourth, `#f8f0d6`,
  is a literal, as the Plains' pebbles and the Meadow's flowers are.
- **It is the only forged ground that is a FIELD rather than a scatter**:
  every one of the 192x192 art pixels is tested against a travelling ripple
  phase instead of having marks dropped on it. And **it tiles**, proved not
  assumed: the phase's linear part leaves remainder 0 across the tile and the
  wobble on top is `pbTn`, which wraps on both axes — 0 mismatches over 128
  probes. There is no seam down a long run of beach.
- **Why it reads like fabric, with the numbers.** The phase advances
  `(2, 4) / 12` per art pixel, so its period perpendicular to the ripple is
  **2.68 art px — 1.68 logical px, 26 periods across one 44-px tile top,
  smaller than a shell prop.** The dark band is 11% of that, **0.29 of a
  pixel**: at that pitch a ripple *line* cannot exist and what survives
  quantisation is a stipple of single dark pixels on a fixed diagonal
  lattice, each very often with a light pixel beside it — a 16.5% luminance
  step repeating every 1.68 px. The wobble makes it worse, not better: at
  `* 22` it is **1.83 full periods** of jitter, so crests are displaced past
  their neighbours rather than bent. And the Sand branch is the **only**
  forged ground that never calls `patch()`, so there is no structure at all
  above the ripple pitch — which is why there are no "dune lines" either.
- **Dune grass that knows where the dunes are.** `pbTuftPlan` gives Sand the
  DUNEGRASS kind and no other kind ever, and asks for `hash > 0.55` beside a
  grass biome against `hash > 0.95` away from one. Measured: **0.434 tufts a
  tile at the grass edge against 0.036 on the open beach, a factor of 12** —
  the sharpest spatial rule in S4, because the others sort tufts by kind and
  this one decides whether a tuft exists. It also **fits its box**: 8.48
  against `PB_TUFT_BOX`'s +/-9 over the three real variants, where the
  Forest's fern reaches 10.31 and is clipped.
- **No tree at all.** `pbTreeKind` returns `null` for Sand over 2,000 hashes
  spanning its whole domain, so the README Sand row's "palm-like coast trees"
  and "beach boulders" do not exist. Reported, never invented.
- **Two creatures, which no other biome has**: the CRAB on the ground, three
  forged frames, scuttling **sideways** along world `(+1, -1)` which is
  straight along the screen; and the GULL in the air off `pbLifeWingGrid`.
  Both are of the DAY — the beach is empty after dusk — and **the beach is
  the most crowded ambient screen in S4**: at zoom 1.0 it raises **22 of the
  module's 24**, leaving two places for whatever it borders, where the Meadow
  left eleven.
- **Blowing sand**, the second of S4's only two wind-borne particles. Swept
  over a whole 232 s cycle of the wind's breath: **182 streaks at Full on 13
  of 24 instants**, never over the cap of 14, and **none at Low, in rain, in
  fog, at Off or with the switch off**.
- **Cost.** Real frames per second at the Sand spot, interleaved on/off in
  one session: **x0.967 at zoom 1.0 and x1.009 at the 1.6x default**, limit
  1.15. In deterministic canvas operations (run4): x1.002 baked and x1.000
  with the forge off. The cheapest of the five biomes, and structurally so —
  there is no tree to replace and no light layer, so it adds 24 leaning tufts
  and a pattern fill and takes nothing away. A warm ground chunk bakes in
  1.14 ms (1.50 worst); the first, cold chunk, which also generates the whole
  texture (3.10 ms of it), took **4.30 ms** against the 6 ms budget — inside
  it, where the Dark Forest's 8.50 was not.
- **Known problems, none fixed in this slice** (all measured in
  `docs/nightly/7.md`): **blowing sand never appears at Wind motion Low**,
  the phone default — the gate wants 0.42 and a clear sky at half amplitude
  reaches 0.3575, with no escape hatch because **a beach never has weather**
  (`weatherTypeFor` returns `"clear"` for `B.SAND` on every roll), ash
  reaches only 0.390 and the one strength that does clear it, snow's 0.4875,
  falls on ROCK and PEAK alone. **The ripples never turn with the wind** and
  their crests run **exactly along the world -y axis** on every beach on
  every seed, while the streaks travel along `WIND.dx/dy`, so for about half
  the wind's drift the sand blows *along* the crests instead of across them.
  **A gull's altitude drops 2.800 px in one frame** at the end of every flap
  burst, once every 8.5 s, and its shadow jumps with it. **A sand streak
  ignores the ground under it** — its `z` is absolute and never re-based on
  `groundZ`, and it covers 3-8 tiles in its life off a beach at most five
  wide, so it ends up floating over the sea or buried in a slope. **The
  crab's facing is planned, stored, loaded and then discarded** (the stepper
  passes a literal `1`, and `flip = false` would stop it mirroring anyway).
  **`pbTuftDraw`'s `b === B.SAND ? pbTuftColors(B.PLAINS)` arm is 100% dead**
  — the dune-grass branch is all literals, which makes dune grass the one
  tuft whose tones are not derived from `PAL[b]`, and leaves its gust-band
  sheen flat at the extreme lean where every other grass brightens. **The
  claw wave is one art pixel.** **Blowing sand blows at night** although the
  README says days. And **four guards on this biome cannot fail**:
  `arenaFloorAt` returns 0 for every non-PLAINS biome, and `pbGroundProps`
  duplicates its only call site's switch — both halves proved by mutations
  that leaked nothing when either was removed alone.
- **Gates.** run4 2221 -> **2229 PASS / 0 FAIL**, run6 31 -> **33 PASS / 0
  FAIL**, run3 and run5 clean (1366 coverage draws). **14 of 18 mutations
  caught**, and the four misses are each explained in the report rather than
  papered over: one mutated a bake-time cost the per-frame clause cannot see
  by design (its per-frame equivalent IS caught), and two removed one half
  each of a doubly-guarded switch (removing both IS caught). Two clauses were
  strengthened, never relaxed. **Gate integrity:** counts only rose, no gate
  silenced, no threshold moved; the seven deleted lines in `git diff --
  debug/` are comment prose in one block, checked to contain no part of any
  assertion.
- **A correction to slice 6.** That slice recorded run4's S2 emote clause as
  reproducible, three runs out of three. Tonight's baseline on this branch,
  taken before a line was written, was **2221 PASS / 0 FAIL** — it passed,
  and passed in all four full runs. It is flaky, not reproducible. A fourth
  flaky clause turned up too, `v58 C/D`, red once and green otherwise.
- Do not reintroduce: a Sand tuft keyed without its biome (its key is the
  only thing separating it, since its colours are literals); a forged tree on
  sand; a ripple phase whose period does not divide the 192-px tile; an
  ambient frame picked from `pbLife_T` instead of the world clock; changing
  where the Sand's tufts or props stand.

### 2026-12-15 (Living World S4 — DARK FOREST, daily slice 6) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.darkforest` ships **false** and nothing here is in `main`: the
Dark Forest in the game today is exactly main's. Before/after GIFs for the
owner are in `docs/nightly/darkforest-*.gif` (day, dusk, night, a wind
closeup, a darkforest-plains border, plus two extras explained below); the
full slice report is `docs/nightly/6.md`. The owner flips the switch after he
has seen them.

The slice's own instruction about this biome was "the roots look scribbly:
report, do not redraw", and nothing about how the Dark Forest looks moved.
What it is, with the switch on:
- **A floor with no grass in it at all.** `pbTexGen(B.DARKFOREST)` is the one
  forged ground in the file that lays **no blades** — the Plains draws 820,
  the Meadow 1000, the Forest 520, this one none. It is bare dark earth in
  two tones broken up by a moss pass, crossed by 26 sinuous root strokes and
  dusted with 40 grains of needle grit: **7 colours**, the fewest of any
  forged ground, against the 40 allowed. **"Near-black soil" is a measured
  fact**: its painted mean is **53.9 of 255** over 7,846 painted art px,
  **below its own palette entry's 68.7**, where the Forest's 112.2 sits at
  near parity with its own 118.0. It is also the one biome whose **moss
  lightens** — `pbMix(base, 1.22, -0.2)` against the Forest's
  `pbMix(base, 0.84, -0.4)` — which is what reads as wet sheen on near-black
  earth.
- **The sparsest undergrowth in the game, and all of it dead.**
  `pbTuftPlan` gives the Dark Forest `[h > 0.82 ? 1 : 0, 4]` — one kind and no
  fallback. Kind 4 is **DEADGRASS**, dead blades and a thorn shoot, which a
  sweep of every biome id confirms `pbTuftPlan` hands to this biome and to no
  other. Measured: **0.192 tufts a tile against the Forest's 0.280 (x0.69)**, both
  from the same whole-map sample tonight (slice 5 measured the Plains at
  0.555 the same way), and **100.0% of them deadgrass**.
- **Two tree kinds of its own**, `gnarl` and `darkpine` at 38% / 62%, which
  `pbTreeKind` hands to no other biome, both carrying the faint knot-glow
  `#9fe8c4` the README's Dark Forest row asks for. **This is the one biome
  where "three heights" is true of the trees that really stand**: `DARKFOREST_H_T`
  grows a tree above hash 0.24 while `pbTreeSize` buckets at 0.45 and 0.75, so
  the 380 trees measured split **27% / 45% / 28%** — where the Forest's
  smallest height is 5.3% and every Plains and Meadow tree is the largest.
- **The thickest ground props in the file**, `PB_PROP_P.darkforest` 0.13 a
  tile (measured 12.45%) against the Forest's 0.1 / 10.08%: roots twice,
  glowshrooms, bones, thorns and a dead log, all baked into the ground chunk.
  **16.0% of them are the glowshrooms** the night's lights hang on.
- **Crows, and only in the clearings.** The crow is the one kind
  `pbLifeFits` gives this biome, and unlike the deer its habitat does not
  reach past its own biome. It is a real forged sprite (10 of them: two
  ground frames and three air frames, both ways round), unlike the Meadow's
  bee. **Measured and reported, not changed: the densest 15x15 Dark Forest
  window on the harness seed (192 of 225 tiles) raises NO crow at all,
  because 0 of its 192 tiles pass `pbLifeOpen`** — a crow needs all six tiles
  in front of it clear of anything that grows, and this is the densest forest
  in the game by owner decision (the 2026-10-13 exception, 47.9% tree tiles).
  Crows belong to the Dark Forest's clearings. Where one really stands, the
  cap behaves: 10 candidates, 10 drawn, all 10 crows at the busiest hour.
- **The three layers that get BRIGHTER as the sun goes down** — the only part
  of S4 that does. Glow mushrooms breathing on the floor (4 in view, cap 24),
  the cool lights they become in `collectLights()`'s list once it is dark (0
  by day, 4 at night), and the ground mist that parts around you (18 puffs by
  day, 21 at night, cap 54). The biome's own dapple is the rare one —
  `hash2(tx, ty, 3301) < 0.03` against the Forest's `< 0.11` — and it goes
  out at night like the Forest's.
- **Repaired tonight:** a crow's wing-beat in the air came from `pbLife_T`,
  the rAF timestamp, in **both** of its flights — the burst out and the way
  home — so two clients watching the same crow cross the same clearing at the
  same world moment drew its wings on different beats of the four-frame cycle.
  It is the world clock's now, `((pbLife_Ts * 10.5) | 0)`, same rate
  (1000 / 95), same `+ i` flock stagger, same look. **This is the third biome
  running to find this identical defect** — slice 4 fixed the bee's wings,
  slice 5 the deer's bolt, and both named `pbLifeStepDragon` as the last copy
  while missing the crow's two. Only the dragonfly's survives, and it is the
  coast slice's. `pbLife_T` stays in `pbLifeStepCrow` by design: the burst is
  a local reaction and its whole timeline is this tab's own clock; only the
  frame the wing is drawn on moved.
- **Known problems, none fixed in this slice** (all measured in
  `docs/nightly/6.md`): **"Wind motion: Off" does not stop the ground mist** —
  `f.still` is reduce-motion only, so the drift falls to 0.050 tiles a second
  (53% of Full, not zero) and the 96-second bank cycle keeps fading banks in
  and re-rolling every puff; this is the same design call the owner has
  already reserved about the tide (coast note 2) and about the Forest's
  dapple (slice 5), and one answer settles all three. **The Dark Forest's
  dapple is painted in the Forest's warm amber** though the code's own comment
  says "the Dark Forest's, rare, is cold" — both kinds share one `pbAirDap`
  bucket set, so there is structurally nowhere for a second colour, and the
  dark branch gets only `a *= 0.55`. **The mushroom pulse never reaches the
  night's emissive add** — `pbAirGlowP` feeds only `L.a`, which the additive
  teal pass ignores, so at night the glow each mushroom casts is constant and
  only the hole it cuts in the darkness breathes. **The glow cap is applied in
  chunk-scan order, not by distance**: glowshrooms are 2.17% of tiles, so a
  solid screen holds about 41 against the cap of 24 and which 17 go unlit is
  decided by ascending chunk order. **The glow rings and the mist are the only
  Dark Forest layers not snapped to whole backing pixels** (`pbAirSnapX/Y`
  exist and are called at exactly one site in the file, the coast's glints) —
  the same class slice 5 recorded for the Forest's light. **Almost every tone
  is a literal, not derived from `PAL[B.DARKFOREST]`** — 4 of the texture's 5,
  all of deadgrass, all of gnarl and darkpine, the props, the mist palette and
  the glow rings — worse here than the Forest's literals because more of the
  biome is literal. **`gnarl`'s variant hash collides with `broad` and
  `birch`**: `pbTreeDraw`'s stream is `hash2(v * 13 + kind.length, ...)` and
  all three names are five characters, so the Dark Forest's six gnarl looks
  are silhouette-identical to the Forest's six broad-leaf looks, only
  recoloured. **gnarl is not bare-limbed** as its README row asks — it gets
  the densest nine-lobe canopy mode. **Cobwebs and "pale eyes in the dark"
  do not exist anywhere in the file**, and hanging moss is on gnarl only
  though darkpine is 62% of the biome's trees — the same shape as slice 4's
  hay bales. And **every root in the biome fans to the right**
  (`a = (r(i) - 0.5) * 2.4`, so `cos(a) >= 0.362` always, with no mirrored
  variant), which is the arithmetic behind the slice's own "scribbly".
- **Cost, and the one number over budget.** Real frames per second at the
  Dark Forest spot, interleaved on/off in one session
  (`debug/s4fps.js darkforest 0.45`): **x1.019 at zoom 1.0 and x1.037 at the
  1.6x default**, limit 1.15. In deterministic canvas operations (run4):
  **x0.686** baked, x1.008 worst case with the forge off — the forged Dark
  Forest is cheaper than the live art it replaces, as the Plains, Meadow and
  Forest all were. A warm Dark Forest ground chunk bakes in **1.36 ms** (1.80
  worst) against the 6 ms budget. **The first, cold chunk took 8.50 ms, of
  which 6.70 ms is generating the texture — the first S4 ground bake to go
  OVER the 6 ms budget**, against the Meadow's 3.40 and the Forest's 4.10.
  The recipe reports the cold chunk rather than gating it, and the gate does
  not gate it, but the number is here because it is the biggest of the four:
  this is the only biome whose texture evaluates a value-noise lookup for
  every one of its 192x192 art pixels before the 26 root walks on top. It is
  paid once per world, so in practice it is one dropped frame on first
  entering the biome.
- **Gates.** run4 2211 -> **2220 PASS / 1 FAIL**, run6 29 -> **31 PASS / 0
  FAIL**, run3 and run5 clean (1366 coverage draws) — the count rose by
  exactly the 9 and 2 clauses this slice added. run4's one FAIL is the
  pre-existing S2 emote clause and the proof is a full run4 on the branch head
  BEFORE a line of this slice was written: 2211 PASS / 1 FAIL, same clause.
  **Correction to slices 4 and 5, which both called it a flake: tonight it
  failed three runs out of three** — the baseline and both post-change runs —
  so in this container it is reproducible, not intermittent, and it deserves
  a day session rather than another night's footnote. All nine of this
  slice's clauses passed in both post-change runs.
  run6's Colosseum frame-rate clause did not fire tonight. 115 Dark Forest
  sprites bake for real in 0.71 ms average (p95 1.60), 0 null, 0 bad — though
  the dearest of them uses exactly 40 colours, the cap itself.
  **14 of 15 mutations caught**; the one that was not is recorded with its measured headroom rather
  than papered over — the whole-frame 1.15x perf comparison cannot see a
  regression inside the live light layers smaller than about 15,500 canvas
  operations a frame, because at the measured spot the Dark Forest's live
  layers are 4 glow mushrooms and 21 mist puffs against a 33,000-operation
  frame. **Gate integrity:** count only rose, no gate silenced, no threshold
  moved, zero deleted lines in `git diff -- debug/`, and the only
  `runehaven.html` change is the crow's two wing-beat lines and the comment
  that explains them.
- Do not reintroduce: an ambient frame picked from `pbLife_T` instead of the
  world clock (this is the third biome running); a Dark Forest tuft keyed
  without its biome; deadgrass handed to any other biome; changing where the
  Dark Forest's trees, tufts or props stand, or thinning its owner-approved
  density; a gradient anywhere in the forged ground.

(Correction to the entry below: it says `PIXEL_BIOMES.forest` ships false and
nothing of it is in `main`. Not any more — the owner approved the Forest GIFs
on Tue 15 Dec 2026 and `forest: true` is in `main`, so the shipped switch set
is now plains true, forest true and everything else false.)

### 2026-12-14 (Living World S4 — FOREST, daily slice 5) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.forest` ships **false** and nothing here is in `main`: the Forest
in the game today is exactly main's. Before/after GIFs for the owner are in
`docs/nightly/forest-*.gif` (day, dusk, night, a wind closeup, a forest-plains
border, plus two extras explained below); the full slice report is
`docs/nightly/5.md`. The owner flips the switch after he has seen them.

The slice's own instruction was "Forest looked good; change nothing about its
look", and nothing about how the Forest looks moved. What it is, with the
switch on:
- **A forest floor, not a lawn.** `pbTexGen(B.FOREST)` is a 192-art-px tileable
  texture of **14 colours**, every green derived from `PAL[B.FOREST]` `#75a355`
  through `pbMix`. It lays **520 blades** against the Plains' 820 and the
  Meadow's 1000 — sparser on purpose — then adds the three things no other
  grass biome's texture has: 420 leaf-litter marks in three browns, 34 twigs,
  and a moss pass that walks every one of the 192x192 art pixels. Its four
  grass tones differ from both the Plains' and the Meadow's, so forest grass
  detail is never field green.
- **Undergrowth off the top of the tile hash.** `pbTuftPlan` gives the Forest
  `[h > 0.72 ? 1 : 0, h > 0.86 ? 3 : 0]` — the **FERN** kind, which no other
  biome draws, on the top slice of the same hash that decides whether there is
  a tuft at all. Measured: **0.289 tufts a tile against the Plains' 0.555**
  (x0.52), **50.8% of them ferns**. A forest floor is sparser than open field.
- **Two tree kinds of its own**, `broad` and `pine` at 38% / 62%, which
  `pbTreeKind` hands to no other biome — so although `pbTreeDraw` takes no
  biome, a Forest tree can never be served another biome's canopy.
- **The thickest ground props of the three grass biomes**, `PB_PROP_P.forest`
  0.1 a tile (measured 9.50%) from mushrooms, stump, log, mossrock and roots,
  all baked into the ground chunk.
- **Deer at dawn and dusk**, hours `[0, 0.12]` and `[0.44, 0.62]`. The deer is
  the one ambient kind whose habitat reaches past its own biome: a Forest tile
  always, and a Plains tile within two tiles of Forest **only while the
  Forest's switch is on**. Unlike the Meadow's bee it really is a forged
  sprite — 24 of them, six frames both ways round in doe and buck.
- **Dapple and shafts, the only part of S4 that draws light rather than
  scenery.** Up to 96 moving light patches on the floor whenever the sun is up,
  and up to 6 shafts in the air but **only while the sun is LOW** (dawn
  0.03-0.14, dusk 0.38-0.52). Measured: 71 dapples and 5 shafts at day 0.08,
  71 and 0 at midday, 71 and 5 at 0.45, and nothing at all at 0.55 or at night.
- **Repaired tonight:** a bolting deer's gather-and-leap frame came from
  `pbLife_T`, the rAF timestamp, so two clients watching the same deer bolt at
  the same world moment drew it on opposite halves of the cycle. It is now
  `((pbLife_Ts * 10.5) | 0) & 1` — the world clock, same rate (1000 / 95),
  same lockstep, same look. **This is the identical defect slice 4 found in
  the bee's wings**; that slice's note named `pbLifeStepDragon` as the last
  copy and missed the deer. `pbLifeStepDragon` still has it and stays the
  coast slice's.
- **The Forest's fireflies are NOT S4's.** The locked rule (gold `#ffe89a`,
  Forest and Dark Forest, night only) is satisfied by main's pre-S4 ambient
  spawner, which is `Math.random`-driven, camera-local and never consults
  `PIXEL_BIOMES.forest` — so they ship today and the switch does not touch
  them either way. There is no firefly anywhere inside the module.
- **Known problems, none fixed in this slice** (all measured in
  `docs/nightly/5.md`): **"Wind motion: Off" does not stop the dapple's shimmer
  or the shafts' pulse** — `f.still` is reduce-motion only and three
  free-running sines ignore `WIND.amp`, so the light keeps crawling while
  every tree and tuft is frozen; this is the same design call the owner has
  already reserved about the tide (coast note 2) and one answer settles both.
  **`canopy()` leans the broad canopy the wrong way round** — the lean
  argument `1.15 - 0.7*fy` *decreases* with height, so a size-2 broad tree's
  bottom lobes shift 3.30 px and its top lobes 1.65 px, against the trees
  header's own "offset grows with height"; the pine path gets it right, and
  the fix is blocked because `canopy()` is shared with the oak and elm the
  Plains ships. **The fern's variant 1 is clipped at its own bake edge**,
  reaching -10.31 and +9.78 against `PB_TUFT_BOX`'s +/-9 at the two strongest
  lean frames — one tuft in six, and `PB_TUFT_BOX` is shared with every
  shipped biome. **The shaft lean clamp binds for essentially every shaft**, so
  shafts in one clearing fan out at different angles instead of running along
  one sun. **The smallest of the three tree heights is 5.3% of real trees**
  (featureTypeAt grows a Forest tree above hash 0.42, pbTreeSize buckets the
  same hash at 0.45) — and next door it is worse and not the Forest's: Plains
  and Meadow trees need `h > 0.965`, so every one of them is the largest size
  and the Plains entry's "three sizes" is not true today. **Tree and prop
  colours are literals**, carried character for character from the legacy
  `drawTree`, not derived from `PAL[B.FOREST]`. **The two light layers are the
  only Forest things not snapped to whole backing pixels**, which is why the
  shimmer above is visible at all. And the **forest-plains seam** is the same
  untextured staircase the Meadow slice recorded — `forest-border.gif`.
- **Cost.** Real frames per second at the Forest spot, interleaved on/off in
  one session (`debug/s4fps.js forest 0.45`, the dusk hour so both light layers
  are alight): **x0.863 at zoom 1.0 and x0.862 at the 1.6x default**, limit
  1.15 — the forged Forest is *cheaper* than the live art it replaces. In
  deterministic canvas operations (run4): **x0.386** baked, x1.013 worst case
  with the forge off. A warm Forest ground chunk bakes in 1.48 ms (1.90 worst)
  against the 6 ms budget; the first, cold chunk, which also generates the
  whole texture (2.80 ms of it — the dearest of the three grass biomes,
  because the moss pass walks every art pixel), took **4.10 ms**: still inside
  the budget and the closest of the three to it.
- **Gates.** run4 2203 -> **2212 PASS / 0 FAIL**, run6 27 -> **29 PASS / 0
  FAIL**, run3 and run5 clean (1366 coverage draws). **11 of 11 mutations
  caught.** Both run4 numbers are from clean runs: three different run4
  clauses have now gone red once each and green otherwise (an S2 emote gate in
  slice 4, a Meadow petal gate and an S7 snow-speed gate tonight), all of them
  pushed before the Forest block and none of them touching it — the report has
  the five-run record and the S7 one's tell. Two of
  tonight's own gates were strengthened rather than relaxed: the parity clause
  passed a mutation three others caught, because with tufts ignoring the switch
  the whole tuft pass drew nothing and "0 Forest sprites" was true for the
  wrong reason; and the bolt-clock gate was rewritten after it failed for a
  real reason that was not the repair — a chased deer is pushed at the FRAME
  delta, so a minutes-long frame jump takes it out of the bolt branch
  altogether. **Gate integrity:** count only rose, no gate silenced, no
  threshold moved, zero deleted lines in `git diff -- debug/`, and the only
  `runehaven.html` change is the deer's bolt-clock line.
- Do not reintroduce: an ambient frame picked from `pbLife_T` instead of the
  world clock (this is the second biome running); a Forest tuft keyed without
  its biome; fireflies anywhere outside Forest and Dark Forest at night;
  changing where the Forest's trees, tufts or props stand; a gradient anywhere
  in the forged ground.

### 2026-11-29 (Living World S4 — MEADOW, daily slice 4) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
`PIXEL_BIOMES.meadow` ships **false** and nothing here is in `main`: the Meadow
in the game today is exactly main's. Before/after GIFs for the owner are in
`docs/nightly/meadow-*.gif` (day, dusk, night, a wind closeup and a
meadow-plains border); the full slice report is `docs/nightly/4.md`. The owner
flips the switch after he has seen them. (Correction to the entry below: it
says `PIXEL_BIOMES.plains` ships false. Not any more — the owner approved the
Plains GIFs on Sat 28 Nov and `plains: true` is in `main`.)

The Meadow's art was built before tonight; this slice gated it, reviewed it,
measured it and repaired one defect. What it is, with the switch on:
- **Its own ground.** `pbTexGen(B.MEADOW)` is a 192-art-px tileable texture of
  **14 colours**, every green derived from `PAL[B.MEADOW]` `#a3c470` through
  `pbMix`: 1000 blades (the Plains draws 820), 260 three-blade clumps, and 150
  clover-and-flower specks whose four flower colours (`#f8f6ec`, `#f6d65c`,
  `#e880a0`, `#b096e0`) are the only literals in it — daisy, buttercup, pink,
  lavender, which is the README's own flower list. Its grass tones are the
  Meadow's, never the Plains' (a gate holds all four apart, so a Meadow tuft
  can never be served the Plains' green).
- **The flower drift.** `pbTuftPlan`'s Meadow branch puts flower tufts on the
  37.3% of tiles where `valueNoise(tx / 4.1, ty / 4.1, seed + 2027) > 0.58` —
  a drift, not scatter — and grass tufts elsewhere. **86.8% of every Meadow
  tuft is a flower tuft** and the Meadow carries **1.70x the Plains' tuft
  count**: about 2.5 readable flower heads and 2.4 one-pixel flower specks a
  tile. Density and placement are owner-locked and untouched; the figures are
  in the report because the owner asked for them.
  Dead code found while measuring: a flower tuft is written to carry 2 to 4
  heads (`n2 = 2 + ((r(50) * 3) | 0)`) but `r(50)` can only take three values
  world-wide and all three fall in [1/3, 2/3), so **every flower tuft draws
  exactly three heads** and always has. Not changed — it would move the look.
- **A birch meadow.** `pbTreeKind` gives 37% birch / 38% oak / 25% elm against
  the Plains' 17% birch (`alt > 0.4` where the Plains uses `alt > 0.72`).
  Where a tree stands is untouched; only how it is drawn changes.
- **Clover underfoot.** `PB_PROP_P.meadow` 0.03 a tile against the Plains'
  0.035, two of its three prop slots clover, baked into the ground chunk.
- **Bees and petals.** The bee is the only ambient kind whose habitat is the
  Meadow (`pbLifeFits`' default), day only, 13 candidates against the module's
  cap of 24 at the 1.6x default. It is drawn LIVE in `pbDrawLifeAir`, not
  through the forge: three art pixels of gold `#f2c22a`, three of dark
  `#2a2018`, a wing that swaps `#eef6f8` / `#c9dde4` with its frame, snapped to
  the art grid. (`pbLifeMakeDef` has no bee branch, so `pbLifeSprite(6, ...)`
  would hand back the DRAGONFLY grid — dead code for the bee, and a trap: a
  gate written this night fell into it and baked four dragonflies before a
  magnified frame showed what the game actually draws.) A gust over `g > 0.3`
  lifts petals downwind, day only, clear or snowy weather only, ceiling 17.
- **Repaired tonight:** a bee's wing frame came from `pbLife_T`, the rAF
  timestamp, so two clients at the same world moment drew its wings
  differently. It is the world clock's now, `((pbLife_Ts * 26.3) | 0) & 1` —
  same rate (1000 / 38), same lockstep, same look. `pbLifeStepDragon` has the
  same bug and belongs to the coast slice.
- **Fireflies: this skill wins over the README S4 table.** The table gives the
  Meadow "fireflies at night"; the locked rule is gold, Forest and Dark Forest,
  night only. The code already agreed and a gate now holds it there — so the
  Meadow's night has no bees (day only), no petals (day only) and no fireflies:
  forged ground and leaning grass under moonlight, and nothing else.
- **Known problems, none fixed in this slice** (all measured in
  `docs/nightly/4.md`): **hay bales do not exist** anywhere in the file though
  the README's Meadow row asks for them; the clover prop's greens `#4f7c34` /
  `#78a84c` and the oak and birch canopy highlights `#9cc86c` / `#a2cc6e` are
  not derived from `PAL[B.MEADOW]` — the highlights land within 8/255 of the
  Meadow's own ground tone, so a lit canopy barely separates from the field,
  because they were chosen for the Plains where the gap is three times wider;
  the seam teeth between Meadow and Plains are flat raw-`PAL` islands with no
  texture on them that bypass `pbTone`, and with both biomes forged the texture
  boundary is the ruled tile diamond, a staircase along a border run; tufts and
  the flower decor bake `finish: false`, so no outline; and the petals are the
  one S4 effect that is not a pure function of the world clock (`Math.random`
  throughout, parity with the leaves and motes they share the array with), and
  they keep drifting for up to 4.6 s after Wind motion is set to Off.
- **Cost.** Real frames per second at the Meadow spot, interleaved on/off in
  one session on top of the Plains that already ships (`debug/s4fps.js`):
  **x0.994 at zoom 1.0 and x1.039 at the 1.6x default**, limit 1.15. In
  deterministic canvas operations (run4): **x0.901** baked — the forged Meadow
  is cheaper than the live art it replaces — and x0.999 worst case with the
  forge off. A warm Meadow ground chunk bakes in 1.25 ms (1.70 worst) against
  the 6 ms budget; the first, cold chunk, which also generates the whole
  texture (1.60 ms of it), took 3.40 ms, reported and not gated.
- **Gates.** run4 2193 -> **2202 PASS**, run6 25 -> **27 PASS / 0 FAIL**, run3
  and run5 clean. 12 of 12 mutations caught. run4's one FAIL is a pre-existing
  S2 emote gate that run4 breaks itself by leaving focus in a login input; the
  game is fine and the gate is not this slice's to touch — see the report.
  **Gate integrity:** count only rose, no gate silenced, no threshold moved, the
  only `runehaven.html` change is the bee's wing-clock line.
- Do not reintroduce: a Meadow tuft keyed without its biome (it would be served
  the Plains' green grass); a per-object wobble instead of the one wind field;
  per-frame tuft redraws instead of the five baked lean frames; changing where
  the Meadow's flowers, trees or decor stand; a gate that bakes
  `pbLifeSprite(6, ...)` and calls the result a bee.

### 2026-11-25 (Living World S4 — PLAINS, the breathing land) — ON BRANCH `s4/breathing-land`, NOT SHIPPED
Nothing here is in `main` and nothing here is approved yet. `PIXEL_BIOMES.plains`
ships **false**: the Plains you see in the game today is still exactly main's.
Before/after GIFs for the owner are in `docs/nightly/plains-*.gif` (day, dusk,
night, a wind closeup and a plains-forest border); the full slice report is
`docs/nightly/1b.md`. The owner flips the switch after he has seen them.

What the forged Plains is, with the switch on:
- **One wind for the whole world.** `windFrame(ms, weather)` once a frame from
  the shared world clock (`Date.now() - worldEpoch`) and the weather, so every
  client sees the same gust cross the same field with nothing sent over the
  network. Gust crests are bands `WIND_GUST_LEN` 11 tiles apart travelling
  downwind at `WIND_GUST_SPEED` 3.4 tiles a second; `windLean(x, y)` is the
  signed screen-x lean everything that bends reads. New Settings row **Wind
  motion** Off / Low / Full (`WIND_AMP` 0 / 0.5 / 1, Low exactly half of Full),
  phones default to Low, Reduce motion forces 0.
- **Forged ground.** `pbTone` moves the flat top one step lighter or darker on
  slow world noise, so a field reads as broad rolling patches and not a grid;
  `pbGroundTex` lays a 192-art-px tileable flat-pixel texture (`pbTexGen`, no
  canvas, 12 colours on Plains) anchored to the iso origin so it crosses tile
  edges; `pbGroundProps` bakes stones and logs into the ground chunk at
  `PB_PROP_P.plains` 0.035 a tile. All inside the tile's own diamond, all in
  the ground cache, so none of it costs a frame.
- **Tufts that lean.** Per 16x16 chunk a fixed list from tile hashes
  (`pbBuildTufts`), drawn live as a sprite swap across **five baked lean
  frames** (`pbLeanFrame`, -2..2, `PB_LEAN_GAIN` 3.2) — never a per-frame
  redraw. Plains gets grass and, on the noise patches, tall grass.
- **Trees.** Plains oaks, birches and elms (`pbTreeKind`), three sizes, two
  variants, five lean frames, baked through the forge. **Placement and density
  are untouched** — only how a tree is DRAWN changes. A tree leans
  `PB_TREE_STIFF` 0.75 of what the grass at its feet does, never further.
- Rules kept: no gradients, flat fills and flat pixel textures only; light from
  the top-left; the locked palette (every tone is derived from `PAL[b]`, no new
  entry); the forge finish's own-hue outline, never black; everything snapped
  to whole backing pixels; the 40-colour cap per sprite.
- **Cost.** Real frames per second at the Plains spot, interleaved on/off in one
  session (run6's method, `debug/s4fps.js`): **x1.021–x1.039**, limit 1.15. In
  deterministic canvas operations (run4): x0.337 baked — forged scenery is
  *cheaper* than the live art it replaces — and x1.035 worst case with the forge
  off. A warm ground chunk bakes in 1.26–2.49 ms against the 6 ms budget.
- **Known problems, none of them fixed in this slice** (all are in
  `docs/nightly/1b.md` with measurements): the wind's screen-x share `WIND.sx`
  has a deliberate ±0.4 dead zone and so is **discontinuous at zero** — four to
  twelve times every two hours of world clock the whole field's lean flips sign
  in one frame, up to two baked lean frames at once; the wading push that parts
  grass around you is not scaled by `WIND.amp`, so grass still parts with Wind
  motion Off and under Reduce motion (main's v8 grass does the same, so this is
  parity, not a regression); forged tufts are skipped on the 3x3 ring under
  every base piece and along the spawn trail while the old v8 tufts are
  suppressed there, so those tiles keep the forged ground texture but carry no
  blades; `pbTuftSprite` has no `k = 0` fallback on a bake-budget miss, unlike
  the tree and decor paths, so a tuft can drop out for a frame; ground props
  baked into a chunk during a forge backoff are gone until that chunk is
  re-baked.
- **Not Plains, but on this branch and dormant:** the tide's swash
  (`PB_AIR_TIDE_A` 0.12 against the foam line's 0.08 inset) would put ~2 px of
  surf on the bank for 26.8% of every cycle once `coast` is true — the fixed
  defect "foam on the grass of vertical shores", see below — and the air
  module draws foam on the south and east shores, which the locked rule says
  carry none. Both wait on the coast slice and an owner decision.
- Do not reintroduce: a per-object random wobble instead of one wind field;
  per-frame tuft redraws instead of baked lean frames; changing where trees
  stand during an art pass; a gradient anywhere in the forged ground.

### 2026-10-25 (Living World S3 — creatures that live)
Owner approved the design ("approve") and saw the in-game GIFs. What shipped:
- **Finer grid for everything:** FORGE_ART_LOGICAL 0.625 (one art px = one screen px at 1.6x) with FORGE_SS 2; heroes and creatures share it.
- **The pixel finish (forgeFinish):** speckle cleanup, top-left highlight (x1.16+16), bottom-right shade (x0.78), an outline in the sprite's own darkened hue (x0.28+(14,12,24)), and a Bayer 4x4 dissolve for deaths; re-quantized to <= 40 colours. forgeQuantize now cuts over the colour histogram (much faster).
- **Creature forge:** `ctx` is a `let` and is pointed at a scratch canvas for one bake (always restored in finally). Mobs bake their BODY only (MOB_BODY mode in drawMob); disc, tame ring, shadow, wraith bolt and overlays stay live. aura() glows are recorded during a bake and drawn live and translucent; the wraith is drawn at 0.86 alpha. Sprites are trimmed; the cache is bounded by count (2400) and pixels (16e6); forgeLast holds keys; a bake over 30k art px may only be a frame's first.
- **Families and beats:** see the README table. Each species has its own idle beat. Owner rules: a pet not in PET_COMBAT never attacks; dragons have no happy. Mounts hold still (ride / ridewalk). Airborne families keep their hover through beats and hits.
- **Timing:** a mob's wind-up tell plays up to the family's impact frame (CR_IMPACT) and the strike from it, so the blow lands with the damage. Heavies (drake, golems, Demon Knight) load slower and shake the screen through the shake setting. Pets start their attack at the impact frame.
- **Facing:** beasts and pets now face their target or travel; the Elder Drake (whose art faces left) faces where it is going.
- **Known limits:** the humanoid "weapon rig" is the existing raise offset driven by the pose (cocked on the wind-up, driven down on the strike), not a full arm rotation; remote pets do not show attacks (pet swings are not synced); "guild companions" do not exist in the game, so there was nothing to animate.
- Do not reintroduce: flat-black outlines, a second bob on top of a forged pose, baked translucent glows.

### 2026-10-24 (Living World S2 — pixel-art characters that act)

Owner approved the GIFs on 2026-10-24. Owner D1 is B+: finer pixels, at most 40 colours per sprite, no outline.

**The PIXEL FORGE.** This is now the rule for actors; nothing is hand-drawn.
- **Bake.**
  - `drawUnit` is drawn at 4× into a scratch canvas.
  - It is box-filtered (premultiplied) down to the art grid, with alpha solid or clear at 100.
  - Colours are reduced by median cut to at most 40, and the result is cached (LRU 900).
- **Grid.** The art grid is a WHOLE number of backing pixels per art pixel: `forgeGrid(RENDER_DPR × zoomTarget)`. Sprites are drawn with smoothing off at a backing-pixel-snapped corner, so pixels are square and never shimmer.
- **Boxes.** Standing states use a narrow box. Attack, gather, cast, hurt, death and emote use the WIDE box, so weapons are never clipped.

**The POSE RIG.**
- Each body's arms are wrapped in `poseArm` (rotation about the shoulder).
- `HERO_POSE` (REST is frozen and all zero, so v15's pixels are unchanged at rest) adds:
  - lean, squash/stretch (`sqY` + stretches), lift, body `dx`, and lunge feet (`legF`/`legBk`);
  - dust, smear (a flat crescent on the FORWARD swing only), sparks, and a hit flash (source-atop, offscreen only).
- The weapon's GRIP rides the front arm, and the blade keeps its own absolute angle (`wAng`, 0 = upright).

**States.**
- Idle has 24 frames at 200 ms; walk 8; attacks 8 (with a choreography per weapon kind); cast, gather and death 6; hurt 3.
- Also block, tame, ride, and emotes (X: wave, cheer, sit).
- Your state rides the move broadcast (`an`), so friends see you act.

**Don't reintroduce:**
- a weapon tied rigidly to the arm angle (it pointed at the ground on wind-ups);
- a smear on the wind-up;
- per-frame-scale sprite keys (they thrash while the zoom eases);
- a single bake failure switching the forge off.

**Not yet:** pets and mobs (session 3) and the world (sessions 4–5) are still smooth, so the mixed look is approved and temporary.

### 2026-10-24 (Living World S1 — camera zoom & device pixels)

README "The Living World", session 1 (owner D2: default zoom 1.6×).
- **Zoom.**
  - The world is still drawn in LOGICAL pixels; IW2/IH2/HZ, `worldToScreen` and depth by x + y are untouched.
  - One view transform does the scaling: `RENDER_DPR` (devicePixelRatio, capped at 2), then the shake in CSS px, then `zoomNow`.
  - Scroll or pinch (and Safari gestures) zooms from 1.0 to 2.2 in 0.05 steps, eased, saved as `rh_zoom` when it settles.
  - Use `viewW()`/`viewH()`, never `canvas.width`, for "how big is the view".
- **Sharp on Retina.** The backing store is `innerWidth × dpr`. The camera snaps to whole BACKING pixels.
- **Ground cache.**
  - Chunks bake at `min(VIEW_SCALE, 3.2)`, with the origin snapped to a backing pixel, so the run6 pixel match holds at 1×, 1.6×, 2.2× and Retina.
  - Nothing is baked while the zoom eases: stale chunks are drawn resampled, then re-baked 2 per frame.
  - A 40 Mpx budget covers chunks and spares together.
- **Screen-size things stay screen-size:**
  - nameplates and world labels (positions follow the zoom, letters don't grow);
  - the hit shake;
  - weather;
  - the tower edge-arrow.
- The night light canvas is CSS-sized.
- **Camera look-ahead:** up to 1.6 tiles in your direction of travel. Knockback and teleports aren't counted as travel.
- **Don't reintroduce:**
  - drawing the world assuming an identity transform;
  - a 1:1 offscreen blit (bake offscreen canvases at `VIEW_SCALE`);
  - `canvas.width` used as the logical view size.

### 2026-10-23 (RT pass — Readability, Transitions, Landmarks, "be extravagant")

Owner asked to lift the three weakest S9 axes. Same rules: flat fills, PAL
locked, no new gradient, ground work inside the tile's own diamond (S4 cache).
- **Transitions:** `drawBiomeSeams` — between different same-height biomes the
  edge interlocks (hash-owned teeth, corner cuts), higher neighbours cast a
  foot shadow, and seam props (tufts on sand by grass, pebbles by rock, shrubs
  by woods). Water, lava, peaks and caves are skipped. Deterministic per tile.
- **Readability:** actor disc is a value jump (dark rim + bright core, r 13);
  your own disc pulses (`ME_PULSE_MS`) and you get a faint cream backlight;
  player scale 2.1 → 2.4; loot is raised, ringed and glints every 2.6 s.
- **Landmarks:** Bazaar stalls are tents (`BAZAAR_STALL_K` 1.45) with pennants
  and lanterns, each sorting on its own (`bazstall`), plus a well, crates and a
  130 px banner pole with bunting. Colosseum: eight banner poles, a champion
  statue on a stepped plinth with braziers, a dark ring line in the sand.
  Volcano: second lava flow, crater halo, a 9-puff smoke plume lit from below.
  Ancient Forge: molten channel, quench pool, steam, braziers. Night lights at
  Bazaar, Forge and Colosseum.
- Don't reintroduce: "floating coloured squares" stalls, staircase biome
  borders, a player found only by its nameplate.
- Still open (Sonnet re-score): basalt cracks everywhere (VOL_CRACK pinned),
  cave interiors unchanged, sawtooth coasts.

### 2026-10-22 (Front Page Rework — title screen, character select, settings: "The Reforging Update")

README spec "Front Page Rework" (owner request 2026-10-22, reference images:
Thronefall's Settings screen and upgrade tooltip). Menu layer only — nothing
in the world, the HUD or gameplay changed.

- **Type and tokens.** Grenze Gotisch (display/blackletter) + Cormorant
  Garamond (menu and body) join the one Google Fonts @import; every new rule
  uses the `--menu-*` tokens (parchment ink #e9dcc0, dim, faint, the game's
  gold #e8b64c for active/hover/focus only, card #16171b, 14px radius). The
  HUD keeps Barlow.
- **Title screen.** Logo top-left, tagline in spaced italic small caps, a
  left menu of real buttons (Play / Settings / Redeem a Code / Credits) that
  turns gold framed "– Play –", ↑/↓/Enter/Esc; update banner bottom-left,
  world status bottom-right, a What's new card (once per device per update).
- **Backdrop — JUDGMENT CALL (YELLOW):** the spec's live world was not taken;
  the world is only generated inside ENTER and render() reads the logged-in
  player throughout, so it could not run safely before login. Shipped instead
  as key art in the locked style: flat-shaded low-poly ridges (lit/shade faces
  per the 0.72/0.55 rule), the Eternal Tower's silhouette with lit windows, a
  moon, pines and <= 40 drifting gold motes (none under Reduce motion), flat
  fills only, painted once per size; stops at ENTER. The left-side shade is a
  CSS gradient on the DOM, not the canvas.
- **Character select.** Underlined serif name field; the five class cards are
  the tooltip card — portrait, blackletter name, spaced role line, serif
  description, "Best with" in dim italic, three round badges (first filled,
  gold when picked); the picked card lifts 6px with a gold edge;
  "– ENTER THE WORLD –" with a gold underline. Five cards always fit one row.
- **Settings** is a full-screen page in the reference's look: blackletter
  "Settings", spaced italic tabs with the active one "-GRAPHICS-", italic
  serif rows, ON/OFF toggles drawn as 14px squares (the ON/OFF text kept),
  "– CLOSE –", Esc closes. Scoped to #settingsOverlay — in-game panels that
  reuse .set-tab are untouched.
- **Kept byte-identical:** every id, the ENTER / PIN / resume / redeem flows,
  the pinned markup tags, the intro rules, the one AudioEngine.init().
- Independent Opus review: 4 bugs fixed (a not-ready ENTER was clickable; Esc
  did not close Settings; Enter during the intro pressed Play; the setItem
  count gate) + risks fixed (Back during a resume pause, redeem needing a
  name, What's new marked seen when shown, large-text wrap, colour tokens).

### 2026-10-22 (Gauntlet S8 — Feel pass: hit-stop, shake switch, synthesised SFX, first five minutes)

GAUNTLET.md S8.
- **Hit-stop.** HIT_STOP_MS 50 (spec 40–60). Heavy = a crit, a killing blow, or
  a melee hit >= 1.5x your weapon's base damage (relative, so it stays rare at
  every tier), or a hit you take >= 30% of max hp. update() is held while
  render() carries on; at least 350 ms between freezes; the freeze pushes the
  wall-clock mob wind-ups, mob swings and the taming channel on by its length,
  so it never eats a dodge window. Not for your own ranged/pet hits, ashfall,
  or a blow the safe zone refused.
- **Screen shake.** SHAKE_MS 220 / SHAKE_PX 5 (the old fixed values, now named)
  and SHAKE_HEAVY_PX 8 for a heavy hit's window; Settings > Graphics > Screen
  shake (default on, persisted) turns it off. Same random jitter + linear decay.
- **Sound effects.** `AudioEngine.playSynth()` — oscillators + one cached noise
  buffer, no files: swing, hit, heavy, hurt, pickup, level-up, UI click (one
  capture-phase listener on every <button>). Through sfxGain (the Sound effects
  slider and mute), never init() (ENTER keeps the one gesture), silent with no
  or a suspended context (asks it to resume), 45 ms per-name gap.
- **The first five minutes** (walked as a new account with real key presses):
  1. FIXED — new accounts spawned anywhere in the 452-tile safe zone (~200
     tiles from the Grounds in the walk): "walk to the marked stone" pointed at
     nothing on screen. They now start at the Tutorial Grounds.
  2. FIXED — the start could be beside a tree or inside the Spawn Forge's
     radius, so "[E] Gather Wood" / "[C] Spawn Forge" competed with step 1. The
     spot is now clear of both, of fences and of other newcomers, and random.
  3. FIXED — after the tutorial nothing suggested a goal; the completion
     message now points at the Bounty Board just north.
  4. FIXED — the first wood gather and the dummy strike were silent.
  5. LISTED — the wayfinding signpost's 7px "‹ TOWER / FORGE ›" sits under the
     SPAWN FORGE label (pre-existing; the label layout is gate-pinned).
  6. LISTED — the inventory panel covers the day card's "1 online" line.
  7. LISTED — toasts share one slot, so a tame result and the tutorial
     completion overwrite each other within a second.
  8. LISTED — nothing keeps worldgen trees/decor off the Grounds themselves.
- Independent Opus review: 2 bugs fixed (silent wood gather; the Drake sweep's
  heavy shake downgraded) + risks fixed (stutter from every runic hit heavy,
  freeze eating dodge windows, suspended-audio pile-up, sounds for refused
  PvP hits, start spot in the forge radius / on one shared tile / after the
  first broadcast, a failed insert teleporting a returning player). Known: the
  swing/flash timers keep animating through the 50 ms hold.

### 2026-10-22 (Gauntlet S7 — Real Stakes: weather, death weight, raid alerts)

README spec "Real Stakes — Weather, Death Weight & Raid Alerts". No new
tables; every respawn timer untouched.

- **Weather (PART A).** `weatherAt()` = hash(worldSeed, 300 s slot, 256-tile
  region) decides if the region's weather turns (WEATHER_CHANCE 0.4); the
  biome under you decides which: Rain (forest/plains/meadow/enchanted/sacred
  meadow, mob aggro x0.75), Fog (dark forest, ruins at night: aggro x0.6,
  flat rgba(16,20,26,0.28) fill, other plates hidden past 8 tiles), Ashfall
  (volrock/caldera/lava: 1 dmg / 4 s, not with the Fireward Draught, not in
  a safe zone, and NOT combat — no music, logout window, shake or Guard Break
  use), Snow (rock/peak: -15% on foot). A new type commits after 1.5 s
  (no flicker at biome edges). Screen-space layer after the world and its
  darkness, before the HUD: rain = 1x8 streaks, ash = 2x2 light flecks with
  a few embers, snow = 2x2 dots; whole pixels, flat, cap 160, none under
  Reduce motion. Day card: "Day 433 — Morning · Rain". Clear indoors.
- **Death (PART B).** The overlay lists exactly what dropped ("You dropped:
  12 Wood, 3 Iron Ore, Iron Sword"). Your PACK (orange) is on the compass and
  the minimap card for 10 min or until every row of the drop is picked up —
  your client only. A fresh pile carries a faint flat light column (8 px +
  2 px, whole pixels) for 2 min for everyone (pile_beacon broadcast with a
  ttl, capped at 16, merged within 2 tiles) and is a collectLights light at
  night. **Bug fixed:** equipped weapon/armour are pointers into the pack and
  were dropped twice on every death (a free copy each time).
- **Raids (PART C).** A hit that lowers YOUR piece (not a repair) or destroys
  it: "Your base is under attack!" at most every 20 s, a red RAID compass mark
  for 60 s, the combat-music signal. Login: "While you were away: N base
  pieces were damaged, and M destroyed" — damaged = below basePieceMaxHp AND
  below its hp at your last logout on this device; destroyed = count at last
  logout minus now. Per device, keyed by world seed + username; a failed or
  cut-short read of base_pieces reports nothing. The compass and minimap
  still never read a base or ground table — they read transientMarks().
- **Spec-ordered gate count changes:** combat-music sites 3 -> 4 (the raid
  alert) and localStorage.setItem sites 5 -> 6 (the base record), each with
  its reason written into the gate.
- Independent Opus review: 2 bugs fixed (Architect/brace false "damaged";
  a failed read reported the whole base destroyed) + risks fixed (beacon
  flood and clock, weather flicker, ash dodge, ash as combat, empty death
  clearing the pack, hp-less pieces). Known limit: the PACK mark does not
  survive a reload.

### 2026-10-22 (Gauntlet S6 — World Encounters: the Elder Drake roams, Bounty Board)

README spec "World Encounters — Roaming Boss & Bounty Board".

- **APPROVED BIBLE DEVIATION (README World Encounters PART A, owner decision
  2026-10-12):** the Elder Drake (`RUNEHAVEN_BIBLE.md:132`, "Volcano, World
  Boss") no longer lives only at the Volcano — it is the roaming world boss.
  No new creature was added.
- **How it roams.** `drakeRoamHome(nowMs)`: legs of DRAKE_LEG_MS 20 min,
  targets from `hash2(leg, k, worldSeed + 60617)` within DRAKE_ROAM_R 900 of
  the VOLCANO, straight-line between targets, memoised from leg 0. Pure in
  wall-clock time + worldEpoch + worldSeed — no network message. The Drake's
  `hx/hy` IS that home every frame; the existing idle/leash/combat/mob_sync
  code does the rest. It flies (no terrain check). Respawn lands exactly on
  the home. `worldBossPos()` is the harness hook.
- **Safe Zones.** A target, or a straight leg to it, within
  DRAKE_SAFE_MARGIN 30 of Spawn's SAFE_RADIUS, any OTHER_SAFE_ZONES, the
  Bazaar or the Colosseum is re-hashed (next k). `drakeStep` never ends a step
  inside one (slides ±45/±90° first).
- **Judgment calls (S6, for the owner):** DRAKE_LEG_MAX 960 (a leg is at most
  half the Drake's own speed, so it can always catch its home after a fight);
  half-speed idle patrol with no pause and an idle band of 6.5 (no idle/leash
  flicker); a stale mob_sync target (> 1.5 s) is dropped for the Drake; the
  one placement without walking is the rejoin after it was not simulated
  (you changed space, or a hidden tab > 10 s with both points > 40 tiles off).
  Because the home keeps moving during a fight (spec: "leashing measures from
  the current home"), a long fight in one spot drifts — the Drake breaks off
  once its home is a leash (24) away, and the fight moves with it.
- **Bounty Board** at Spawn (SPAWN + (0.5, -5.5), between Shrine and Oracle):
  two posts, plank face, three parchment notices, today's with a gold pin;
  whole-pixel rects, sun shadow, x+y sort, gold "BOUNTY BOARD" world label.
  One creature per `worldDayNum()` day (never the same two days running),
  from hostile MOBS that worldgen spawns plus Common/Uncommon companions.
  Slay or tame it: +2 Runic Stone (invAdd, like the duel reward), once per
  player per day, persisted in the `cosmetics` jsonb (`bounty: {seed, day}`)
  — no new SQL. Reading it also says where the Drake was last seen
  ("far to the N"), in the compass dial's own 8 points.
- Independent Opus review: 3 bugs fixed (stale mob_sync pinned the roaming
  Drake; a frozen home made clients disagree mid-fight; bounty repeats), plus
  risks fixed (claim lost on reload, Salamander King in the pool, idle/leash
  flicker, stuck at zone edges, tame credited across a day rollover).

### 2026-10-21 (Gauntlet S4 — Performance: ground cache, whole-pixel camera, quiet HUD)

README spec "Performance — Ground Cache & Quiet HUD". Rendering-scope changes,
none of them visible by design (the pixel gate proves the ground is identical):

- **The ground is baked.** 16x16-tile chunks (GC_TILES), each an offscreen
  canvas painted once by the SAME drawGroundTile in the live diagonal order,
  kept in an LRU of GC_MAX 48, at most GC_BAKE_PER_FRAME 2 bakes a frame; a
  visible unbaked chunk is drawn by the direct path in its slot, so nothing
  pops in. Chunks are blitted back to front by cx + cy in 8 trimmed bands.
  Hooked onto tileCache.clear(), so every world build/reset empties it.
  Interiors, the S2 seam underlay and everything animated stay live.
- **The camera lands on whole pixels.** worldToScreen / screenToWorld round
  the world's screen offset once per camera (camOffset). Without it a baked
  chunk was up to half a pixel off the direct path on every high-contrast
  edge (1–2.6% of the frame); with it the two are pixel-identical, and
  characters stay locked to the ground instead of drifting against it.
- The ground pass moved unchanged into drawGroundPass(); the water/lava
  animation loop now walks only tiles whose drawing can reach the screen
  (the world-aligned bounds rectangle's corners are always off-screen).
- **HUD** writes are skipped when the string is unchanged; the compass dial is
  rebuilt only when rounded bearings or labels change; the minimap redraws on
  a tile change, a change in the players on it, or every 250 ms.
- RENDER_SCALE = 1 records the CSS-pixel canvas decision (no devicePixelRatio).

**Measured** (headless 1280x720, interleaved against main, 6 samples):
Colosseum 31.5 -> 43.4 fps (+38%), Bazaar 23.0 -> 32.8 (+43%), Ancient Forge
21.6 -> 52.4 (+142%), Spawn 33.1 -> 41.4 (+25%). Pixel match, cache on vs off:
0.000% of the frame differs at Spawn, a coast, the volcano rim and a forest edge.

**Owner decision (2026-10-21):** the run6 frame-rate bar is cache on >= 1.2x
cache off, not 1.4x. Measured on/off 1.22–1.34x; drawing NO ground at all
measured 1.39–1.69x across runs (the Colosseum's S2 stone pieces carry much
of that frame), so 1.4x sits at or past the ceiling on some runs; the rest of
the gap is the cost of the chunk blits and the S2 seam underlay. run6 prints
that ceiling every run. Tried and rejected: baking the seam underlay into
chunks (broke the pixel match, no measurable gain).

**Independent review (fresh Opus):** no correctness defects in the cache, the
camera snap or the HUD. Fixed: past GC_MAX visible chunks (1440p/4K) the LRU
evicted chunks the same frame still needed and re-baked forever — a chunk
used this frame is never evicted now, the overflow is drawn directly (at
2560x1440: 48 blitted + 7 direct, 0 bakes once settled; raise GC_MAX for big
screens); a failed canvas context counts against the bake budget and turns
the cache off instead of re-allocating every frame. Gates made real: the
minimap move test has a control (a still frame in a fresh window draws 0);
the compass has a positive case; the direct-chunk gate checks every visible
chunk is drawn exactly once; the water/lava cull is proved on the geometry;
the ANIM C ripple gate counts the tiles the pass actually walks.

**Gate integrity:** run4 1870 -> 1888 PASS, 0 FAIL; new debug/run6.js (Playwright,
prints "skipped" without it): 4 pixel-match + 2 frame-rate gates. Gates UPDATED,
not relaxed: the Expansion 2a cull proofs and v55 GATE 4 measure the DIRECT
path and run with GROUND_CACHE false (the spec says so); the cull proof's
screen model now uses the snapped projection (it reported 1944 vs 1968 tiles
from the half-pixel disagreement, not a missed tile); "v52 B: the sand goes
UNDER" follows the pass into drawGroundPass and also checks the bake path;
the S2 underlay position gate looks after the underlay call (drawGroundTile
now also appears earlier, in the cache's direct fallback). The only lowered
threshold is the run6 frame-rate bar, by recorded owner decision. Tunables
added (GC_*, MAP_REDRAW_MS, RENDER_SCALE) are the spec's own; no README-listed
tunable changed; parse floor intact; no service_role key.

### 2026-10-16 (Gauntlet S2 rounds 2–4 — the Volcano, actors you can find, seams, surf)

Showcase polish loop, rounds 2, 3 and 4 (the last the stage allows). Each
round fixed the lowest categories of the previous Sonnet re-score.
Rendering-scope changes:

- **Round 2 — the Volcano and the labels.** A drawn (never terrain-written)
  stepped **cone** stands on the lava, found by `volcanoConeSite()` (cached
  per world). The crust became one surface: LAVA_CRUST_SHARE 0.45 -> 0.66
  with the threshold re-tuned to it (LAVA_CRUST_T 0.52 -> 0.404), plates
  inset 1.04 so they join, and a **crack network** owned by tile EDGES
  (both neighbours hash the same pair, so they always agree), batched into
  two strokes a frame. At night open lava and cracks **cut through the dark**
  as one flat batched fill in the light pass (LAVA_NIGHT_GLOW 0.72); lava
  behind the cone stays dark. World labels **step clear of the local
  player's plate**; mob name tags moved into the overlay pass on the dark
  plate; the COMPASS / MINIMAP captions wear the same plate. Night flocks
  are bats, never birds. The shot tour settles 4 s per view and adds a
  fight and both phone layouts.
- **Round 3 — set pieces and shores.** The cone is five tiers, 96 px to the
  crater, standing in a **moat of open lava** (VCONE_MOAT 6.4 — no crust
  near it, so the dark cone sits on a bright ring) with dark ash from the
  crater (the forges keep their pale smoke). Shore **foam only on the north
  and west edges** — on the south/east edge the land stands in front of the
  water and the stroke landed on the grass as white "L-brackets". The
  Beastmaster gate has two braziers that are night lights; the Ancient Forge
  roof is the locked Volcanic rock fired lighter (ANCIENT_ROOF, no new
  palette entry).
- **Round 4 — actors you can find, surf that reads.** A **flat team-colour
  disc** on the ground under every actor (you gold, other players blue,
  mobs red; ACTOR_DISC / ACTOR_DISC_R), under the sun shadow and sprite,
  no outline, no gradient, not bobbing. An enemy tag that would land on the
  local player's BODY (not just the plate) now steps above the plate.
  **Foam is a continuous band**: each stroke spans its full tile edge and a
  run of FOAM_RUN 4 tiles pulses together. The cone site now checks its
  whole SQUARE base for lava — at VCONE_R 7.0 the diamond reach skipped the
  (±5,±5) corners and the base overhung volcanic rock (a run4 gate caught it).
- **The tile seams, and what they cost.** Round 3 closed the 1px lattice
  between ground tiles by growing every top face 0.8px (TILE_SEAM_PAD).
  Measured: −13% fps at the Colosseum, −9% at Spawn. Round 4 removed it and
  closes the seams with a **ground underlay** instead: a coarse grid of plain
  fillRects (UNDER_CELL 80 px) under the ground pass, each the mean of the two
  checker tones of the tile under it, re-sampled only when the camera crosses
  a tile. A one-texel-per-tile image through the iso transform was tried
  first and measured ~5% (rejected). No lattice on land or sea at 1x.

**Score** (mean of ten category averages): 2.97 (S0) -> 3.28 (r1) -> 3.54
(r2) -> 3.57 (r3) -> **3.67** (r4). Final categories: Readability 3.24,
Transitions 3.27, Landmark 3.50, Fill 3.62, Depth 3.63, UI 3.70, Water 3.82,
Life 3.95, Palette 3.96, Night 4.00. The stage's stop rule (every category
>= 4) was NOT met; it stopped on the four-round cap. Round 4 was scored on
the TILE_SEAM_PAD build; the underlay that replaced it shows the same
seam-free ground. Still open, weakest first: actors are 8x16 px (the disc
helps on dark ground, not on pale grass/sand); no sand rim on the plains
and stair-step biome seams; landmarks other than the Tower, Colosseum and
Volcano need proximity; cave interiors are ~55% void; the floating HP bar
and phone HUD; no rim light; the forge/volcano pools are paler than the
locked water pair; south/east shores carry no foam.

- **Independent review (fresh Opus reviewer, after round 4)** found nine
  defects, none that throw; seven fixed before shipping: night lava no longer
  punches through the higher rim in front of edge tiles (only interior lava
  glows); the cone is cut out of the night punch-out by a pixel clip (no lit
  sawtooth, no closure per tile); foam stops at FOAM_FRONT_T 0.27 of an edge
  where land stands in front of it (measured on the projection — it was being
  drawn on the grass of vertical shores); several lifted labels stack 15 px
  apart instead of printing on each other; crack edges are a bit mask (no
  array per crusted tile per frame); the underlay paints nothing past the
  world edge; foam builds no colour strings over open water. Left open: a
  mob tag plate can dim the top of the "!" attack warning; riders get no
  disc (the gate now says "on foot").

**Frame rate** (headless 1280x720, interleaved against S1 — the start of
S2 — final build, 6 samples each): Colosseum 35.0 -> 33.4 (-4.5%), Bazaar
26.3 -> 25.6 (-2.6%), Ancient Forge -1.7%, Spawn -1.2%. Inside the stage's
10% budget. (Against S0 the Forge and Colosseum views are not comparable:
S1 moved both on this seed.)

**Gate integrity:** run4 1840 -> 1870 PASS, 0 FAIL (run3 clean, run5 CAUGHT
none; parse floor intact). Gates UPDATED, not relaxed, each with its reason
in run4.js: "WCF G: crust share" now quotes the tunable instead of a literal
45 and still allows +/-8 points; "WCF G: crust forms plates" bar raised to
share + 0.15 (stronger); "WCF G: no plate or vent in front of higher ground"
pins the new `&& !inConeMoat(tx, ty)` line (it only removes crust; the height
loop still counts every crust tile); "ANIM C: chop and foam survive" pins the
new foam pulse line; "the lava light is hard-edged" now expects two batched
fills (the crater glow is drawn after the cone clip) plus the clip and no
per-tile closure; the R3 foam gate now checks the four STROKES (north/west
starts only) instead of forbidding any read of the front neighbours, which
the fix needs; the R3 seam gate now MEASURES the underlay (every cell
recomputed from the tile under it, every tile its own PAL pair) instead of
matching a constant. Tunables changed: LAVA_CRUST_SHARE 0.45 -> 0.66 (with
LAVA_CRUST_T, LAVA_CRUST_INSET) — README PART G names it "(tunable)", changed
for S2's scored Volcano problem; **flagged for the owner**, since README's
gate text still says 45%. No README-listed tunable otherwise; no new
gradient; no service_role key.

### 2026-10-14 (Gauntlet S2 round 1 — readability, landmark set pieces, ambient life)

Showcase polish loop, round 1, targeting the three lowest categories of the
2026-10-13 scoring (Landmark presence 2.17, Life 2.44, Readability 2.61).
Rendering-scope changes:

- **Nameplates are drawn last.** Player plates (name, guild rows, HP bar) are
  queued and painted in one overlay pass after every y-sorted entity, at the
  same offsets — the username row and HP bar have not moved a pixel. The three
  world labels (SPAWN FORGE, THE ORACLE, BEASTMASTER SHRINE) sit on the
  nameplate's own dark plate in the same pass.
- **The player shows through cover.** Only when world structure sorted in
  front of the local player overlaps its body (an occlusion probe inside
  drawBox / drawPyramid / the tree crown / the lintel beam, armed only for
  structure kinds), the sprite is re-drawn on top at PLAYER_GHOST_A 0.55 from
  an offscreen canvas. No outline, no palette change; in the open nothing is
  drawn, so swing arcs, auras and hit flashes keep their pixels.
- **The Colosseum is a set piece.** The two alpha ellipses are gone: the floor
  is painted tile by tile in the ground pass (locked Sand checker, an old
  stain, a darker slab ring at the wall, locked Ruins paving breaking up into
  grass toward the stands) — biome still PLAINS. Outer columns are plinth +
  slender shaft + lighter capital, 8 of 22 broken stumps; lintels join
  standing neighbours (drawBeam: the locked facet split on a rotated
  footprint); seating blocks are two steps, the low wall has a coping; every
  column and tier casts the SUN shadow. Pieces are visual only.
- **The Ancient Forge is a furnace house**: basalt plinth, coursed body with a
  molten arched mouth on its SW face, cornice, pyramid roof, tall chimney
  with a glowing flue, embers and smoke, a molten sill, a quench pool and an
  anvil. It stands 2.4 tiles behind the ANCIENT point, which is now the
  forecourt you land on; crafting radius and landing are untouched. The Spawn
  Forge silhouette is untouched.
- **The Beastmaster Shrine has a gate**: two pillars, a lintel, a gold rune
  plaque and a horned beast head, one tile behind the unchanged altar; the
  label is lifted above it.
- **Life**: leaves fall in Forest and Dark Forest by day; butterflies reach the
  Sacred Meadow and a share of open plains; the Ancient Forge and the Volcano
  breathe the forge's own `smoke` particle (only near the camera); bird flocks
  cross the view by day and four crows wheel over the Colosseum (the Tower
  birds' own glyph — the Tower's three birds are untouched); meadow rabbits
  are placed per 10-tile cell at the world's scale with v8's exclusions (v8
  had three in the whole world). Everything but the rabbits stops under Reduce
  motion; fireflies stay gold, forest-only, night-only. No new gradient.

**Score:** overall 2.97 -> 3.28. Landmark presence 2.17 -> 3.00, Readability
2.61 -> 2.95, Life 2.44 -> 2.62, Depth 2.94 -> 3.63, Fill 3.00 -> 3.52,
Palette 3.42 -> 3.86, Water 3.09 -> 3.27, Transitions 3.14 -> 3.13, Night
3.50 -> 3.50, UI 3.35 -> 3.26 (the new fight and phone frames joined the card).
Life barely moved because the new cues are 2-3 px and the tour snapped 1.5 s
after each hop — round 2's first target. Still open: the Volcano reads as an
orange carpet with no cone; actor contrast; grey seas; cave voids; the
unplated COMPASS/MINIMAP captions.

**Frame rate** (headless 1280x720, main vs this build, 4 samples each):
Colosseum 36.0 -> 33.4 (-7%), Bazaar 25.9 -> 25.1 (-3%), Ancient Forge 23.5 ->
23.3, Spawn 36.0 -> 37.4 (noise). Inside the stage's 10% budget.

**Gate integrity:** run4 1800 -> 1840 PASS, 0 FAIL (run3 clean, run5 CAUGHT
none). Two gates UPDATED, not relaxed, both still asserting their original
claim: "all three render as real structures" now names `arenaFloorAt` (the
floor's painter) instead of the removed `drawColosseumFloor`; "the sand goes
UNDER everything standing on it" now asserts the stronger mechanism (ground
pass before the entity gather, the ground tile paints it, no sorted floor
entity left). 40 new S2 gates measure the overlay, the probe, the arena floor
(208 sand / 488 paved tiles on the harness seed), columns and lintels, the
forge and gate placement, and >= 6 moving things with >= 3 kinds of motion on
seven day views. No tunable from the README list changed; parse floor intact;
no service_role key.

### 2026-10-13 (World Check Fixes — landmarks, compass, caves, lava, Dark Forest)

Built in the owner-started gauntlet session from last night's saved patch plus
README's OWNER DECISIONS (2026-10-13), then through two fresh-context doubt
cycles (findings classified and fixed before shipping). Rendering-scope changes:

- **Landmarks stand on land.** The Ancient Forge was a box in open sea on the
  harness seed. ANCIENT and COLOSSEUM now pass a land test (isPlaceableLand's
  0.44-0.84 band); when no spot is 100% in band, a ranked fallback picks the
  spot with **no sea**, then no >50% ROCK/PEAK mass, then the fewest snow-band
  tiles (`discTerrain` / `betterLandSpot`). An extended search (attempts
  40-119, only when the best of forty is still bad) runs on ~1 world in 5.
  Over 200 seeds: 0 arenas with sea, worst ROCK/PEAK mass 45%, at most a few
  snow-band rim tiles.
- **The Colosseum gets the Bazaar's clearing**: level PLAINS out to
  COLOSSEUM_R + 3, no trees, no decor (was 346 features + 151
  bushes/pebbles/flowers). The guard set grew for both clearings (RUINB,
  VOLROCK, CALDERA, UWCAVE, ABYSSAL), the flatten only touches ground it
  cleared, and Ruins are kept off both clearings. **The hand-composed ruin is
  never altered.**
- **Compass labels never overlap** each other, a tick letter, a landmark dot
  or the centre: greedy nearest-first, three inward radii, above or below the
  anchor, else dot only. Dots never move.
- **[?] help never covers the HUD**: each card lifts by its own overlap
  (`--help-lift-mm`, `--help-lift-zone`; #hudPrompt rides the zone lift), is
  re-measured on resize and every 500 ms while open, and a card with no room
  above it is hidden while the list is open (`.help-hidden`).
- **Caves no longer float in the daytime sky**: flat near-black backdrop
  (#07080c caves, #0a0612 Abyssal Hollow) and the overworld ground pass is
  skipped inside interiors (it painted the map's top-left sea past a cave's
  far edges). The v55 cave darkness pass is untouched.
- **Lava reads as molten crust**: plates from a smooth field
  (`lavaCrustAt`, LAVA_PLATE_SCALE 3.5, LAVA_CRUST_T 0.52 -> 45.2% of the
  core) nearly fill their tile (inset 0.86), so the thin orange seams
  between neighbouring plates are the glowing cracks (P(crusted neighbour)
  79%); vents pulse on ~20% of lava tiles (peak alpha 0.42, fills pre-built).
  **Volcano silhouette protected**: no plate or vent is drawn on a tile with
  any front neighbour (side or diagonal) that is not lava — gated by real
  heights. Crust colour is the existing VOLROCK face shade, no new palette
  entry.
- **Dark Forest is the densest forest, with its clearings** (owner-approved
  exception to "never alter placement/density", DARKFOREST only):
  47.9% tree tiles vs Forest 36.8%, clearing area 37.3% vs 36.7%.
  **JUDGMENT CALL:** owner decision 4 named the mechanism "lower only
  clusterNoise, keep h at 0.42"; measured, that removes about half the
  clearings — the opposite of the decision's own aim ("denser WITH
  clearings"). Under the owner's delegation the build follows the aim:
  cluster stays 0.42, per-tile `h` 0.42 -> 0.24.

**YELLOW — the live world moves.** Fixing placement moves the Ancient Forge
and the Colosseum on almost every seed, and because Safe Zones keep ZONE_SEP
from both, the four Safe Zones move on most seeds too; Ruins move on ~1 seed
in 9 (now kept off the Bazaar and the arena). Existing bases may now sit near
or inside a different Safe Zone. Open tabs on the old version disagree about
zones/arena until refreshed.

**Visual check** (debug/shot.js, real Chromium): forge on volcanic land;
arena a clean level floor; volcano crust with glowing seams (night: dark
plates, warm cracks); both caves on a dark backdrop; Dark Forest dense with
clearings; help list open with nothing covered (browser overlap check:
none). Showcase scoring of these shots (stage 2 round 1): overall 2.97/5,
weakest Landmark presence 2.17 and Life 2.44 — the next pass's targets.

**Gate integrity:** run4 1718 -> 1800 PASS, 0 FAIL. Gates changed with
reasons: HELP_LIFT_MIN (a production constant that only existed to make a
jsdom gate non-zero) removed and the lift tested as a pure function; two
fallback gates that compared a number with itself now assert "no sea"; the
Mount gate that could not fail now asserts owner decision 2's 424; the
Dark Forest gates assert the measured aim; "Dark Forest band untouched"
235,008 -> 237,760, proven to be landmark overrides only (old positions
restored inside the new build give main's count minus exactly the 293 DF
tiles the new arena clearing takes). Parse floor intact; no service_role key.

### 2026-09-24 (v59 — Matched-Tier Gear Bonus)

A mechanics version, and the rendering-scope half of it is two branches:
**one extra word and one recomputed number on the armour inventory row, and
one HUD line.** **The canvas was never entered.** No palette entry, biome
colour, facet multiplier, projection constant, silhouette, sprite or draw
call was touched, and the canvas gradient count is 13 before and 13 after.

- **The HUD line is `tameBuffUntil`'s line again** — same card
  (`#hudPlayer`), same `<br><span style="color:…">` one-liner, same rule
  that a line appears only while it means something, which is the v21 breath
  readout's rule and all four v58 effect lines' rule. No new HUD element, no
  new card, no new CSS, nothing added to the thirteen v56 audited.
- **It introduces no colour.** The line wears `tierColor(mtier)` — the
  existing iron/runic/dragonsteel swatches (`#cdd2da` / `#5ae0f0` /
  `#c07ae8`) the inventory rows and nameplates already wear — so the line
  and the gear it describes match by construction rather than by a hex
  typed twice. `grep` finds no new hex anywhere in this diff.
- **The armour row is the panel's OWN row, unchanged in shape.** Same
  `.inv-row weapon` class, same `data-a` and `data-it` keys, same
  `.iconwrap`/`.qty` structure — the right-hand column simply states the
  number really in force instead of the table's, and adds the word
  "matched" when it is the matched one. Because the row keeps `data-it`,
  the Animation Pass's row animations keep working on it for free.
- **Zero new component styles, the eleventh version running.**
- **The number the row and the line both state comes from
  `armorReduceNow()`** — the same single helper `applyDamage()` multiplies
  by. There is no second copy of the arithmetic anywhere, so what the player
  is told and what the hit actually costs cannot drift apart. `run4` proves
  that by measuring real HP loss and comparing it to what the panels say.
- **Two pre-existing harness faults surfaced on this diff, and both were
  fixed rather than worked around** (the full account, with the measured
  evidence, is in this version's commit message — it is not rendering
  scope). In short: v27's `Guard Break reuses the armour reduce math`
  gate asserts the source literal this version renamed, and now asserts
  the whole shared shape on both sides instead, which is a stronger claim
  than the two fragments it replaces. And v58's movement gate was handed a
  spot it could not walk from — the terrain under a fixed coordinate is not
  stable between runs in this harness, and on one run the spot came back
  `B.PEAK`, which is BLOCKED — so its search now requires somewhere a
  player can genuinely stand and step from. Neither gate was weakened,
  skipped or quarantined, and neither fault was in the game.
- **`run5` gained a matched-tier sweep, and it sweeps both sides of both
  branches at all three tiers.** A brand new account wields nothing and
  wears nothing, so the matched row branch and the matched HUD line are
  dead to the coverage harness unless the gear is put on deliberately —
  each armour equipped with a matching weapon and then with a mismatched
  one, the row and the line drawn each time, on and off. 1349 coverage
  draws before, 1361 after.

## JUDGMENT CALLS THIS VERSION

- **The size of the bonus: `ARMOR_MATCH_BONUS = 0.05`, flat, added to the
  armour's base `reduce`.** The spec explicitly asked the build to propose
  it ("propose a small bonus"), so this is the one genuinely open number
  here, and it is marked TUNABLE in the source beside the reasoning. It
  runs iron 0.15 → 0.20, runic 0.28 → 0.33, dragonsteel 0.42 → 0.47. Three
  real constraints picked it rather than taste: it is far smaller than one
  tier step (iron → runic is +0.13), so matched iron still takes MORE
  damage than mismatched runic and matching can never substitute for
  upgrading; the top of the range lands under Guard Break's 0.50, so the
  strongest coherent loadout still reduces by less than the Knight's
  one-hit window; and flat rather than proportional keeps dragonsteel from
  being paid the most in absolute terms and pushed past 0.50. All three are
  gates in `run4`, measured, not asserted.
- **The bonus is shown, not silent.** The spec's proof gates ask only that
  the bonus be real and measured; they do not ask for UI. A passive a
  player cannot see is one they cannot deliberately choose, and the whole
  point of this spec is rewarding a deliberate choice — so the row states
  the real number and the HUD names the matched tier. Both are additive
  branches on elements that already existed.
- **The craft row was deliberately left alone.** A craft row describes the
  item itself, and an armour's matched value depends on what the player
  happens to be holding, which the forge cannot know. It continues to state
  the piece's own base reduction, exactly as it always has.
- **The word on the row is "matched", lowercase, appended after the
  number.** A minor naming choice; any of several would read fine.
- **The version number.** `NEXT_BUILD.md` names the spec by title and no
  version at all, so this entry is numbered v59 purely because it follows
  v58 in this file. If the project's own numbering has moved on elsewhere,
  the number is the only thing here that needs changing.

## WHAT THE FRESH-CONTEXT REVIEW FOUND

⚠️ **ECC never ran, for the second version running, and this time it could
not be made to.** The repo declares the plugin in `.claude/settings.json`,
but `~/.claude/plugins/installed_plugins.json` again held an empty plugin
map in this environment — so step 0 of the standard process was reached,
checked first-hand exactly as it says to, and the install step it names was
then **refused by this environment's own permission layer** rather than
failing on the network. No ECC skill, hook or GateGuard was present at any
point, and nothing intercepted a single command in this build.

That is the honest data point and it is worth stating plainly: **the ECC
review half of step 0 did not happen.** Everything else in the gauntlet did
— the parse check, the grep checklist with its twelve preservation entries,
and all three harnesses — and the gates below are the real substitute for
it, not a claim that the review was performed. A human with an interactive
session can install the plugin and run the pass against this diff directly;
nothing about this version blocks that afterwards.


### 2026-09-20 (v58 — Consumables)

Mostly a mechanics version, and the rendering-scope half of it is small and
deliberately additive: **one new inventory-row branch, four new HUD lines,
one new craft-row stat branch, five new item icon colours, and nothing
else.** **The canvas was never entered.** No palette entry, biome colour,
facet multiplier, projection constant, silhouette, sprite or draw call was
touched, and the canvas gradient count is 13 before and 13 after — which is
v57's number, not v56's twelve, because v57 added one.

⚠️ **This file has no v57 entry.** v57 (Animation & A Living World) shipped
`runehaven.html` and `debug/run4.js` from another machine and never wrote its
changelog here, so the entry directly below this one is v56's. That gap is
recorded rather than filled: writing a v57 entry now would mean inventing an
account of work this session did not do.

- **The new inventory row is the panel's OWN row with two additions, and
  that is the whole of PART A's UI.** A consumable renders as a plain
  `.inv-row` — same class, same `data-it` key, same `.iconwrap`/`.qty`
  structure — with the right-hand column stating the real measured effect
  instead of only a count, and a Use control sitting inside it. **That
  control is the v25 pet Feed control's exact shape**: a bare `<span>` with
  an inline `cursor: pointer`, `text-decoration: underline` and the same
  `#bee078`, stopping its own click for the same reason the Feed control
  does. **Zero new component styles, the tenth version running**, and
  `grep '[data-use]'` finds nothing at all in the stylesheet.
- **Because the row keeps `data-it`, the Animation Pass's own row
  animations keep working on it for free** — a new draught fades in and a
  changed count flashes exactly as wood and stone do. That was the reason to
  extend the existing row rather than build a consumable row beside it.
- **The four HUD lines are `tameBuffUntil`'s line, four times.** Same card
  (`#hudPlayer`), same `fmtLeft()`, same `<br><span style="color:…">`
  one-liner, same rule that a line appears only while it means something —
  which is the v21 breath readout's rule as well. No new HUD element, no new
  card, no new CSS, nothing added to the thirteen v56 audited.
- **The Swiftfoot line says "suppressed while mounted", and the word matters.**
  It shipped as "held", which reads as *preserved* — and the deadline is an
  absolute `Date.now()` figure that keeps running while you ride, exactly as
  the Shrine blessing's does, so nothing is held at all. A draught drunk in
  the saddle is spent for nothing. Caught by the fresh-context review below;
  the string is now the one that is true, and `run5` greps for the new word.
- **Two of the five new icon colours are not new colours at all.** The
  breath draught wears `#7fd8e8`, which is the exact value the breath
  readout and the Diver's Charm already wear, and the fire draught wears
  `#ff7a3c`, which is the locked Lava palette entry verbatim. The HUD lines
  wear the same two, so an item and the line it lights match by
  construction.
- **The other three are new hexes and are listed as such**: `#c2564e` raw
  meat, `#d08a4a` cooked meat (also its HUD line), `#78d0a8` Swiftfoot (also
  its HUD line). ITEM_META icon dots have never been drawn from the locked
  biome palette — they are per-item identity swatches — but three is three,
  and they are the easiest thing here to want re-picked.
- **The craft row gained a fifth `statTxt` branch and states a real
  number.** Weapons show damage, armour shows a reduction, a charm shows
  breath seconds — a consumable now shows its magnitude and duration, from
  `consumableEffectText()`, **the same single helper the inventory row uses,
  so the two can never drift apart.** That is the spec's own "measured and
  stated, not a vague temporary boost" applied to the place a player first
  meets the item as well as to the pack.
- **`run5` gained a consumables sweep, and it sweeps all four rather than a
  representative one.** A brand new account carries no consumable and has no
  timer running, so every one of these branches is dead to the coverage
  harness unless it is put there deliberately — each row rendered, each one
  used through the real action, the post-use repaint drawn, all four HUD
  lines on together and then all four off, the mounted branch of the
  Swiftfoot line (its own string, otherwise never drawn), and all four craft
  rows at the real Spawn Forge. 1324 coverage draws before, 1349 after.


## WHAT THE FRESH-CONTEXT REVIEW FOUND (and it was worth running)

NEXT_BUILD.md asked for ECC's fresh-context review workflow against this
diff, and for an honest report of what it found "even if the answer is
'nothing new'". **The answer is not "nothing new".**

⚠️ **First, the ECC part, because it is the actual data point asked for: ECC
never ran.** The repo declares it in `.claude/settings.json`, but
`~/.claude/plugins/installed_plugins.json` holds an empty plugin map in this
environment — no ECC skill, no hook, no GateGuard was present, and nothing
intercepted a single command at any point in this build. **As configured,
invoking it is currently a no-op.** The review was run anyway, as a genuinely
separate pass over the diff by a reviewer that had not written it, which is
the substance of what the instruction wanted.

**It found two real defects that the full 56-gate suite had passed over, and
both are now fixed with regression gates that provably fail without the fix.**

1. **⚠️ THE BREATH DRAUGHT WAS A COMPLETE NO-OP UNDERWATER — the one
   situation the item exists for.** `updateBreath()` only ever ADDS to
   `me.breath` in its two regen branches, and **both require that you are not
   diving**; while you are down on `B.DEEP` the only thing that runs is the
   drain. The draught raised the CEILING only, so drinking at 12 air left
   left the tank at 12, drowned you on exactly the frame you would have
   drowned anyway, and displayed **"Breath 12/143"** while doing it — which
   reads as though air had been gained. The advertised effect string,
   "+30s breath for 180s", was false in the only case that mattered, and
   the spec's Part C calls this item "a direct, in-world answer to the
   underwater-reachability conversation".
   **Every one of the original breath gates passed with this bug present,
   because every one of them sets `diving: false` before it looks.** The fix
   is two lines in `useItem()` — drinking air now gives air, clamped to the
   ceiling it just raised. The new gate drinks WHILE DOWN on a real
   `B.DEEP` tile, and reverting the fix fails it: `12 -> 12 air in a
   30 -> 30 tank`.
2. **⚠️ THE ELDER DRAKE'S FIRE BREATH WAS NOT FIRE FOR ANYONE BUT ITS LOCAL
   TARGET.** The phase-2 sweep and phase-3 breath are **the one place in the
   game where a mob damages players other than the one it is locally
   targeting**, and those go out over the wire through `dealHit()`, whose
   broadcast payload is a **fixed field list**. An `opts` flag not named in
   that list does not survive the wire — so the Fireward Draught protected
   exactly one player in the cone and silently let everyone else eat the full
   hit, with no `RESISTED` float to hint at it. **A single-client harness can
   never reach that path by playing**, so it is pinned at both ends instead:
   the cone's call site, `dealHit()`'s payload, and a driven receive.

**Four harness weaknesses it also caught, all fixed:**
- **The entire 56-gate block sat inside `if (hooks exist)` with no outer
  assertion.** Renaming any one hook would have made all 56 gates evaporate
  while run4 still printed all-PASS and zero FAIL. **That is precisely the
  silent skip this suite exists to prevent**, so the existence of the hooks
  is a gate now, asserted outside the guard.
- **The speed gate asserted that a function returns what the function
  returns** — it only read `speedPotionMult()`. It now **walks the player for
  real** through `update()`'s movement branch with a dispatched
  `KeyboardEvent` and measures displacement: 9.20 tiles plain against 11.50
  drinking, a live ratio of 1.250. (Worth knowing: `keys` is a top-level
  `let`, and top-level lets never land on `window` — a first attempt to poke
  `window.keys` directly would have silently done nothing.)
- **The herb/essence "FIRST time" gate had a tautological half** that counted
  textual occurrences of `rare_herb:` anywhere in the script and required
  them to be > 0 — already true before v58. Removed; the RECIPES table is
  the only place that can answer the question, so it is the only place asked.
- **A comment claimed the PART D comparison values were "read LIVE rather
  than restated", and one of them was restated:** the Spawn Safe Zone's
  regen rate has **no named constant anywhere in the file** — it is an inline
  `2.5` in `update()`. The gate was comparing the food rate against a
  duplicate that could silently drift. It is no longer exported at all; the
  gate reads the real literal out of the source.

**Two things it flagged that are deliberately NOT changed, recorded so the
decision is visible rather than missed:**
- **Part D was never checked against PvP, and that is a genuine gap in the
  spec's own framing.** Every number here is sized against mob damage,
  safe-zone regen, mount speed, armour and guild buffs — **not against a
  player.** There is no `useItem()` cooldown, no interrupt on damage, and no
  restriction inside the Colosseum or during a duel, which pays
  `DUEL_REWARD_RUNIC`. Sustained healing is **capped at 3 HP/s** whatever
  the stack size, because re-using refreshes rather than extends — against
  12.5 DPS from fists that is ~24% negation, not the deadlock first
  suspected, and ~7% at dragonsteel tier. Left as is because re-tuning
  against PvP is a balance decision the locked spec does not ask for, but
  **a food cooldown or a damage interrupt is the obvious lever** if duels
  start feeling spongy.
- **`raw_meat` measurably increases `ground_items` volume.** Boar and Bear
  have the two highest counts in the game (24 each), and expected drops per
  kill go 1.2 -> 1.9 and 1.3 -> 2.1 — roughly **+60% persisted rows from the
  two mobs players kill most.** Every client loads the whole table at login
  with **no filter and no expiry**, and unpicked meat accumulates forever.
  That missing expiry is pre-existing and systemic rather than something this
  build introduced, and adding one is well outside a Consumables spec — but
  **the two drop chances (0.7 and 0.8) are the cheap lever** if the table
  starts to hurt, and an age filter on the login read is the real fix.
- **One further note it raised, recorded as a fact rather than a fix:**
  `opts.fire` on a broadcast hit is attacker-controlled, because the hit
  handler spreads the whole remote payload into `opts`. It is left
  unvalidated deliberately and the comment now says so — the branch only ever
  subtracts, so **the worst a forged flag can do is make the sender's own hit
  weaker.** There is no direction in which it pays to lie.

**Verdict on the exercise: the review earned its keep.** Two shipped defects,
one of them invisible to every gate written alongside the feature and in the
item's single most important use case, plus four gates that would have
outlived their own usefulness. The pass cost one round trip and it did not
override the existing gate discipline — RED stayed RED, and every fix went
back through the full gauntlet.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent or where the world had moved
under it. All shipped through the full gate (parse clean, `run3`
`CAUGHT ERROR: none`, `run4` **1692/1692 with zero FAIL** including 67 new
v58 gates, `run5` 1349 coverage draws clean, a 59-line grep checklist with
zero misses) — refinements to consider, not unfinished work. The mechanics
and balance half of these also lives in the commit message, per the README's
split.

1. **⚠️ THE SPEC'S OPENING PREMISE HAS PARTLY EXPIRED, AND IT IS WORTH
   KNOWING BEFORE ANYTHING ELSE HERE.** It states that herb and essence are
   "pure dead weight right now: a player can gather them and nothing in the
   game ever asks for them again." **Half of that is no longer true** —
   v25's Salamander King feeding consumes `rare_herb`, and its own comment
   says so ("Feeding reuses rare_herb, gatherable but with no purpose at all
   since v17"). The spec's **bolded** claim, "used in zero crafting recipes
   anywhere in the current file", was still exactly true at build time and
   is the half this version fixes. Built to the bolded claim; flagged rather
   than quietly corrected, because the spec was written before v25 landed
   and someone may want to re-read it with that in mind.
2. **⚠️ THE ONE GENUINELY UNSPECIFIED DECISION: where raw meat comes
   from.** PART B says "reuse whatever raw-meat-equivalent loot already
   drops, or gate behind a Forge interaction turning a raw material into a
   cooked one". **There was no raw-meat-equivalent** — every loot entry in
   every mob in the file was wood, stone, iron_ore, iron_bar, runic_stone or
   dragonsteel, verified directly. So this is the sentence's second half,
   and `raw_meat` was added to the loot tables of the **two canon beasts the
   bible already names** (Boar in Plains/Meadow, Bear in Forest), whose
   tables until now were wood and stone. **No new mob, no new biome, no new
   gatherable node and no bible content was invented** — two items were
   added and both are flagged non-canon in the file, exactly as
   `divers_charm` (v21) and `void_shard` (v32) are. The existing wood/stone
   entries and their chances are untouched and `run4` pins them.
   **This is the single most reversible decision here**: if raw meat should
   come from somewhere else, it is two loot lines and one recipe.
3. **A Forge cooks the meat, and a forge is an odd oven.** It is the spec's
   own proposed mechanism and it reuses the entire existing crafting gate
   rather than inventing a campfire, but it is worth a second look.
4. **THE STACKING RULE: the Swiftfoot Draught does not stack with a mount at
   all.** The spec leaves this "TBD ... must not compound into something
   absurd, check against both directly", so both were checked directly.
   **Mount**: `MOUNT_SPEED_MULT` is 1.6 and the Duskfox Elder's is 3.2, so a
   multiplicative draught would have put a mounted Duskfox rider at
   9.2 × 3.2 × 1.25 = **36.8 tiles/s** — the exact absurdity named. Rather
   than pick a tolerable number, `speedPotionMult()` returns **1 while
   mounted**, so compounding is impossible by construction rather than by
   tuning. The HUD says "held while mounted" so a player is never confused
   about a timer that is running and doing nothing. **Guild**: checked
   against all five advantages at both tiers, and **not one of them
   multiplies `PLAYER_SPEED`** — `run4` drives the multiplier under every
   guild at both tiers and asserts it never moves.
5. **The breath bonus is FLAT and added AFTER the guild multiply, which is
   its whole stacking rule.** The Drowned Court's Tier 2 is ×2.25; had the
   bonus gone inside the multiply it would have become +67s. The live
   ceiling goes 113s → 143s and no further, driven and asserted at both
   tiers.
6. **Re-using an item that is already running REFRESHES its timer rather
   than extending it.** Unspecified, and this is the direction that keeps a
   stack of five a supply rather than one long uninterruptible buff.
7. **The four timers are session-local, with no database column.**
   Deliberately `tameBuffUntil`'s own storage — no schema change, no
   migration, nothing added to `savePlayer()`'s fixed column list (pinned by
   a gate that reads the function body). A logout ends every effect; the
   items themselves live in `inventory` and persist normally, which is the
   split v35's cosmetics already made. **Death does NOT clear them**, for
   consistency with `tameBuffUntil`, which a death has never cleared either.
8. **"Fire" is exactly three creatures: Elder Drake, Phoenix, Salamander
   King.** Every hostile whose home is the volcano or the caldera, which is
   the spec's "tying naturally to Volcano/Caldera expeditions". **The two
   Demon Knights that guard the drake are deliberately excluded** — they
   guard the volcano, they are not made of it, and including them would
   quietly turn the draught into a general boss-fight resist. Lava is in
   `BLOCKED`, so no player ever stands in it and there is no environmental
   fire to cover.
9. **`aquatic_essence` and `void_shard` still have no recipe after this
   build, and that is deliberate.** The breath draught was the obvious home
   for aquatic essence, but aquatic essence is only gatherable **by
   diving** — the item that exists to let you dive longer would have been
   gated behind already diving, which is the exact bootstrapping wall v21
   wrote itself a note about when it priced the Diver's Charm in iron and
   wood. The spec names herb and essence and only those.
10. **Every number is a TUNABLE and every one was sized against a live value
    rather than in isolation** (the spec's PART D): food 3 HP/s for 8s = 24
    HP, against the safe zone's own 2.5 HP/s and a maxHp of 100; speed ×1.25
    against a mount's 1.6; breath +30s flat against a 113s ceiling; fire −25%
    against runic armour's permanent −28% and Guard Break's −50%, one damage
    source only, multiplying with armour rather than summing so nothing can
    reach immunity, with the existing 1-damage floor intact. `run4` asserts
    each of those **relationships from the live constants**, not the numbers
    from this list.

### 2026-09-11 (v56 — UI Consistency & Onboarding Pass)

Three parts and all three are rendering, which is the first time that has been
true. PART A is the keybind bar, PART B is a real per-element audit of all
thirteen top-level HUD elements, PART C holds the compass and the minimap back
until Tutorial Grounds is done. **Not one palette entry, biome colour, facet
multiplier, projection constant, silhouette or canvas draw call was touched —
this pass never enters the canvas.** Twelve real canvas gradients before and
twelve after, which is v55's own number unchanged.

- **PART A is one table, and that is the actual fix.** The line named fourteen
  keys in one unbroken string and every version that shipped a mechanic
  appended another to it — v33's build, v35's character, v39's travel, v51's
  give. Shortening the string would have bought one version. The entries live
  in a single `HELP_ENTRIES` table now and a `core` flag is the only thing
  deciding which of them the default line shows, so **a future mechanic
  appends one row, lands in the expanded reference automatically, and costs
  the default line nothing.** Four core entries by default (move, attack,
  gather, inventory — the spec's own four) against fourteen total.
- **`#helpFull` ships in the DOM and is hidden by CSS, never built on first
  click** — `#hudBoss`'s own "the markup and the JS agree from frame one"
  rule. It means a grep, a screen reader and the JS all see the same complete
  reference whatever the toggle is doing, and it is why two existing harness
  gates that read the help text for a rebound `block` and a rebound `ability`
  still pass verbatim rather than being weakened.
- **The `[?]` is `#settingsBtn`'s rule, one selector wider.** No fill, the
  panel hairline, dim text going gold on hover. The one thing it has to
  unlearn is `.hud`'s `pointer-events: none`, because **it is the only
  clickable thing that has ever lived on a HUD card.** Zero new component
  styles, the eighth version running.
- **PART B found six real drifts across the thirteen, and they are listed
  because "checked, found none" was not an acceptable answer.** Ten of the
  thirteen are the shared `.hud` class and were genuinely clean. The three
  that were built independently were not:

  ```
  element              was                          now
  #hpBarWrap/#bossBar  rgba(8,10,16,0.85) fill      var(--panel)
                       border-radius: 8px           4px
                       no backdrop-filter           blur(2px)
  #toast               no backdrop-filter           blur(2px)
                       no line-height (~1.2)        1.5
                       padding: 8px 20px            8px 14px
                       border: --gold-dim           rgba(232,182,76,0.4)
  #hudPrompt           border-color: --gold-dim     rgba(232,182,76,0.4)
  #hudMinimap          padding: 0 + 4px dial margin padding: 4px
  #hudMap              padding: 4px                 unchanged, now matched
  ```
- **The bar fill was the one that mattered.** `rgba(8,10,16,0.85)` is a
  hand-mixed near-copy of `--panel` (`rgba(16,20,30,0.88)`) — close enough to
  look intentional, different enough that the HP bar sat a shade darker and a
  shade more transparent than every card around it. It is the variable now, so
  it cannot drift again.
- **THE FIND: two gold accent languages were in use and nobody had noticed.**
  The rgba wash `rgba(232,182,76,0.4)` that `#hudZone` and `#hudTutorial` wear
  (and that `#hudUnmaking` and `#hudBoss` wear in red at
  `rgba(200,72,56,0.55)`) is the CARD accent; the solid `--gold-dim` is the
  INTERACTIVE accent, worn by a focused field, a hovered button and a selected
  tab in seven places. `#hudPrompt` and `#toast` are cards wearing the
  interactive one. Both moved; the interactive sites are untouched.
- **⚠️ THE SECOND FIND, and it is a real bug rather than a colour: the compass
  dial has been overflowing its own card by 2px since v35.** `#hudMinimap` is
  148px border-box, less 2px of border, leaving 146px of content for a 140px
  dial carrying 8px of margin — 148 into 146. The two widget cards were also
  reaching the same 4px inset by two different mechanisms (the compass through
  a margin on the dial, the minimap through padding on the card). Both use the
  padding now and the box is sized from the dial rather than the other way
  round: **140 + 8 padding + 2 border = 150 exactly.** Every radius, centre and
  tick the JS computes against that 140px dial is untouched.
- **The 4px widget inset is deliberately NOT the `.hud` 8px 14px text
  padding**, and that is now a written rule instead of an accident: those two
  cards frame a fixed-size square widget rather than a line of text, and an
  asymmetric frame around a square reads as a mistake. All thirteen do share
  identical `border-radius` (4px), `backdrop-filter` (blur(2px)) and
  `background` (`var(--panel)`), each asserted per element against the real
  stylesheet rather than sampled.
- **PART C is two conditions, and it reuses `inInterior()`'s own idiom.** A
  brand new player's first screen taught movement and combat while two
  separate navigational cards sat in both bottom corners. `tutorialDone` is
  the exact flag the spec asks for: `endTutorial()` sets it whether the
  tutorial was **finished or skipped**, so both doors are one condition, and a
  returning player carries it off their own row at login — **nobody who has
  seen the Grounds once ever loses the compass again.** Tutorial Grounds' own
  logic is untouched; its card, its three steps and its wolf are all still
  exactly where they were, and `run4` pins that they are up while the two
  navigational cards are held back.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus one harness change the pass
required. All shipped through the full gate (parse clean, `run3`
`CAUGHT ERROR: none`, `run4` **1582/1582 with zero FAIL** including 39 new
v56 gates, `run5` 1324 coverage draws clean, 40 flat and comment-stripped
greps) — refinements to consider, not unfinished work.

1. **⚠️ THE HARNESS PRECONDITION IS THE ONE THING WORTH A SECOND LOOK.** All
   three harnesses log in on the NEW-player path (`players: null` in the
   stub), so after PART C they boot mid-tutorial with both navigational cards
   correctly hidden — which breaks four existing v35/v46/v51 gates that assert
   the compass and minimap are up. Fixed by establishing the precondition
   after login in `run4` and `run5`
   (`debugSetV35({ tutorialDone: true, tutorialActive: false })`, a hook that
   already existed and had never once been called) rather than by weakening a
   single one of those assertions, **every one of which is unchanged**. PART
   C's own gates set it back to false, prove the hold, and restore it. Worth
   knowing because it means **the harnesses no longer test the very first
   screen by default** — PART C's gates are now the only place that state is
   exercised.
   **In `run4` it had to become a helper called three times, and that is a
   real find about the harness rather than a workaround.** The PIN block
   genuinely re-logs the client in (its own comment says so), the session
   resume block does it again — and a login re-reads `tutorial_done` off the
   players row, which the table stub never stores. So every re-login silently
   puts the client back on a first-ever screen. Diagnosed by instrumenting
   rather than guessed: `tutorialDone` was `true` after boot and `false` by
   the v46 and v51 blocks. Any future block that needs the two navigational
   cards up must call `tutorialAlreadySeen()` first.
2. **The HP/boss bar radius went 8px -> 4px, and 8px was arguably deliberate.**
   On a 16px-tall bar, 8px is exactly half the height — a capsule. The spec's
   own proof gate asks that all thirteen share identical radius values, so it
   was unified rather than excepted. This is the single easiest thing here to
   want reverted: it is one value, and the capsule was not ugly.
3. **`#toast` keeps `z-index: 20` against the HUD's 5, and that is not drift.**
   A notification has to outrank the cards it appears over; that is the whole
   job. Pinned as deliberate in `run4` so a later pass cannot "fix" it into a
   regression.
4. **`#hudHelp` keeps its dim 12px against the card 14px.** The file has a
   consistent secondary-text idiom — `--text-dim` at a smaller size, worn by
   `.tut-skip` at 11px, `.mm-tick` at 9px and `.craft-row .mats` at 12px — and
   the help line is secondary text. Also outside the proof gate's own list,
   which names spacing, radius and colour and not font size. Pinned as
   deliberate for the same reason as the toast.
5. **`mount` is in the expanded reference, and it was missing before.** It has
   had a binding since v28 and a `KEYBIND_LABELS` row, and the old STATIC
   markup advertised it — but `refreshHelpLine()` never generated it, so it
   has been the one binding the game would not tell you about for twenty-eight
   versions. "The full current list" is fourteen entries, so it is one of
   them. Found while building the table, not looked for.
6. **The expanded list is a block under the core line, capped at
   `#hudTutorial`'s own 460px.** The card is bottom-pinned so it grows upward
   and the core line never moves sideways. 460px is an existing measurement in
   the file rather than a new one; letting the reference run inline would have
   rebuilt the wall this part exists to remove.
7. **`helpExpanded` is session-local, not persisted.** It gets no row in the
   settings store and no column in the database, exactly like which panel is
   open. One `let` to promote if it should survive a reload.
8. **The `[?]` has no keybind.** The spec asks for "a small, unobtrusive
   toggle (a `[?]` icon or similar)" and says nothing about a key; binding one
   would have meant picking a seventeenth letter and adding a row to
   `KEYBIND_LABELS`, which is inventing rather than following. It is a click
   and an `aria-expanded` button.

### 2026-09-01 (v51 — the wisps made visible, minimap texture, guild badges and nameplates)

Eleven parts, and four of them are rendering: PART A makes the v50 wisps
actually visible and stops them cannibalising the Enchanted Forest's own
motes, PART B gives the minimap card real texture, PART G is six new badges,
and PART E's nameplate rows are where those badges live. The density work
(PARTS C, D, H), the combat-logout window (F), the fast-travel gate (I), the
give key (J) and the panel refresh (K) are mechanics and live in the commit
message, not here — along with every guild EFFECT. Below is only how it looks.

- **PART A is one `continue`, and that is the whole fix.** v50's own note
  said the wisp fires "INSTEAD of the mote/firefly chain below, never as well
  as it" — which meant the one biome that already had ambient life, the
  Enchanted Forest, got nothing new from v50 at all: a wisp simply replaced a
  mote one-for-one. Only that biome falls through now, so its motes and the
  new wisps are both alive at once; the other three windows keep the
  exclusion, because there is nothing underneath them to add to. Proved
  behaviourally rather than by grep — `run4` pumps real ambience over a real
  Enchanted Forest tile and fails unless BOTH a marked wisp and an unmarked
  v17 mote are alive together.
- **The fire chance is 0.32 -> 0.55 and it is now a named constant.** It was
  a literal buried in a condition, which is why nothing could read it. One
  lever for all four windows.
- **PART B is a mark, not a redraw.** The minimap tile loop was one
  `fillRect` from a two-colour checkerboard and nothing else, so a forest and
  an empty plain differed only by hue. A tile that really grows something now
  takes one 2px fleck inside its 4px cell — a third of the cell is the most a
  mark can be before it becomes the tile. **Trees take a darkened version of
  the tile's OWN colour** (`shade(pal[0], 0.66)`, between the locked 0.72 and
  0.55 facet multipliers) so a fleck reads as canopy shadow on whatever
  ground it stands on rather than as a foreign green; rock/iron/runic nodes
  take one flat grey (`#7d7568`), deliberately not the Rock palette entry,
  which IS the ground under a mountain node and would be invisible.
- **The texture pass reads `featureIndex`, never a second biome scan.** The
  spec's own instruction, and it matters twice: the chunk builder already
  produced that index for the loaded window, so this costs one Map lookup per
  cell, AND the card can only ever mark tiles the world genuinely grew
  something on — a mined node leaves the index and its fleck goes with it.
  **Herbs, magic essence, meteors and the Golden Orb are deliberately
  unmarked**, for the same reason the card carries no base pieces: a map that
  points at loot is a map that finds things for you.
- **PART G's badges are silhouette first and colour second**, because colour
  alone cannot carry a 14px mark against six ground palettes and a day/night
  pass. No two share a shape family: `choir` is the only hollow shape (an
  open arch — a bell with its middle missing), `court` the only comb over
  solid bars (a crown gone under), `vein` the only downward triangle,
  `bough` the only Y, `bramble` the only radial three-pointed star, `tide`
  the only stacked pair of chevrons and the only badge carrying no emblem at
  all. Flat fills, hard edges, two facets on the locked shading split, no
  outline and no gradient.
- **Every badge was measured at the real render size before being called
  final, not judged at mockup scale** — which is where the earlier five-icon
  sketch (bell / wave / ore vein / leaf / thorned fist) fell down: a leaf and
  a fist are the same blob at 14px. Rasterised at 4x supersampling at
  **14 / 16 / 18px**, per-scanline widest painted span:

  ```
  at 14px           painted px   median span   p10 span   sub-1px scanlines
  hollow_choir           87.8       5.75px       3.25px         0.0%
  drowned_court          91.9       3.00px       1.25px         9.1%
  quiet_vein             71.8       6.00px       1.25px         7.4%
  gilded_bough           49.3       3.25px       2.25px         1.0%
  bramblewatch           64.2       4.00px       2.00px         3.8%
  nameless_tide          64.3       2.50px       2.50px         3.3%
  ```
  Every sub-1px scanline in that table is a tapering tip (a crown point, a
  triangle apex), not a limb. **Two badges were reshaped by that
  measurement rather than by eye**: `bramblewatch`'s three thorns were
  sharp triangles at 19.8% sub-1px scanlines and 36 painted pixels — the
  thinnest thing in the set — and became blunt-tipped spikes on a wider hub;
  `nameless_tide`'s chevrons were reshaped and moved down the box after the
  worst-pair silhouette overlap came back at 0.457 against the arch.
- **Pairwise silhouette overlap at 16px, worst pair 0.441** (bramblewatch
  against nameless_tide — a three-point star against two chevrons, in
  different colours). Every other pair is under 0.43 and most are under 0.35.
  That is a real number rather than a claim, and it is the one to beat if a
  badge is ever redrawn.
- **PART E's nameplate rows ARE the existing nameplate.** Same dark plate,
  same Barlow, same centred text, same screen anchor — stacked upward, so the
  username row and the HP bar under it do not move by a pixel and no second
  display mechanism was invented. A remote player's guild is computed from
  the name the function was already handed, so nothing new is looked up or
  synced to draw anyone's.
- **⚠️ THE MOTTO IS VERBOSE OVER A CROWD, and it is the spec's own
  instruction.** At 9px it is 100-190px of plate above every player in sight;
  in a busy Bazaar that is a lot of text. Dropping to the badge-and-name row
  alone is deleting one branch, and it is the first thing to want changed if
  it reads as noise.
- **⚠️ The Nameless Tide has no motto, deliberately.** The spec gives mottos
  for the five and none for the sixth, and writing one would be inventing
  lore. Its plate carries its name and its badge and stops there.
- **⚠️ v47, v48, v49 and v50 have no entries in this file at all** — the
  newest before today is v46, though four versions have shipped since. Found
  while adding this one; not backfilled, because reconstructing four
  versions' rendering notes after the fact would be writing history rather
  than recording it. Worth knowing when reading this list as a running
  record.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus the two places following it
literally would have shipped something wrong. All shipped through the full
gate (parse clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4`
**1340/1340 with zero FAIL**, `run5` 1315 coverage draws clean, 85 flat greps
plus 19 comment-stripped scoped greps) — refinements to consider, not
unfinished work. The first is by far the most important.

1. **⚠️ THE GUILD SYSTEM CONTRADICTS THE BIBLE, AND THE SPEC DOES NOT SAY SO.**
   The bible's TEAMING & ALLIANCES section says verbatim: "No formal guild or
   clan system exists in the game. All alliances and teaming are organised
   outside of RuneHaven." A previous spec proposed guilds, DROPPED them for
   exactly that reason, and left a permanent `run4` gate asserting the word
   "guild" appears nowhere in the file. v51 PART E builds one anyway — in
   detail, across two document revisions, naming all five guilds, their
   mottos and their effects. **PART I in the same spec marks itself as "the
   explicit bible deviation already discussed and approved directly"; PART E
   carries no such marking**, which is the whole reason this is flagged at
   the top rather than buried. It was shipped, not stopped, because every
   word of the content is the owner's own and nothing was invented here — but
   whether the deviation is wanted is a creative call that belongs to the
   owner, not to an overnight build. What was actually built is an unchosen
   birth-house granting one passive effect and rendering a name: there is no
   join, leave, invite, member list, roster or chat anywhere in the file, and
   no guild table. The retired gate is **replaced, not deleted**, with one
   pinning exactly those absences. Reverting is deleting the `GUILDS` block
   and its call sites.
2. **The Nameless Tide's plate carries no motto, because inventing one would
   be inventing lore.** The spec gives mottos for the five and none for the
   sixth. `guildPlateLines()` is the one place that decides, so the canvas
   never has to know.
3. **The badge set was iterated by MEASUREMENT, not by eye, and two shapes
   changed because of it.** `bramblewatch` came in at 19.8% sub-pixel
   scanlines and 36 painted pixels at 14px — the thinnest thing in the set —
   and its three sharp thorns became blunt-tipped spikes on a wider hub;
   `nameless_tide` was reshaped and moved down its box after the worst
   silhouette overlap came back at 0.457 against the arch. Final worst pair
   is 0.441. The spec asked for exactly this ("test each at the actual render
   size before calling a shape final"), so the numbers are in the entry above
   rather than a claim that it was done.
4. **The motto renders for EVERY player, not just yourself.** The spec says
   "beside the player's existing name display" without qualifying whose. Cost:
   100-190px of extra plate over every player on screen. Flagged above; one
   branch to remove.
5. **`GUILD_BADGE_PX` is 14, the bottom of the spec's own 14-18 band.** A
   nameplate is the tightest space in the game and the measurement says every
   badge still holds together there, so the smallest size that works is the
   right default. One constant.
6. **PART B's "minimap" is `updateWorldMap()`, not `updateMinimap()`.** The
   spec names the latter; that function draws the compass DIAL and has no
   tile loop at all. Exactly one function in the file has "a single fillRect
   per tile from a two-colour checkerboard palette", and it is the one that
   was changed.
7. **Rock, iron and runic nodes all take the same grey fleck.** The spec says
   "a small grey fleck for rock/mountain tiles" and does not distinguish ore
   from stone. Three colours would also have started saying WHICH ore is
   where, which is the loot-map line the card deliberately does not cross.
8. **PART C's pet multipliers are small (1.5 / 1.4 / 1.25) and that is the
   measurement's doing.** The 30-second rule was run against the real table
   first: every overworld species was already inside the 138-tile walk, with
   wolf at 108.5 the closest to it. A bigger multiple would have made a Wind
   Sprite into wallpaper. Real before/after numbers are in the commit message.
9. **"Overworld-biome species" is read as "species with a non-empty `biomes`
   list".** That excludes `water_dragon` and `shadow_dragon`, whose counts
   drive a daily cap and no density at all — the exact thing v47 flagged
   about them. It also means the "four dragons share one number" convention
   breaks: Fire and Storm go to 53, Water and Shadow hold at 42. Deliberate,
   and a one-line revert either way.
10. **PART C's mob tiers are the BIBLE's difficulty tiers, not a rarity
    table.** Combat mobs have no `PET_RARITY` entry, so Easy/Medium/Hard took
    v49's own Common/Uncommon/Rare multipliers in order. Both half-values
    round UP, which is v49's phoenix precedent rather than a new rule.
11. **PART H's sweep moved two constants, and it had to.** v50's gate was
    "density went up and NOT ONE separation moved"; at twenty clusters that is
    simply not achievable — six seeds placed 10-12 with 664/400 held, and a 4x
    search budget on the failing seed placed the identical 17, so it is
    geometry rather than the budget. The spec anticipated this in its own
    words ("far more likely to start crowding RUIN_SEP/RUIN_ZONE_SEP"). Swept
    for the LARGEST pair that fits: 360 / 300, verified 20/20 and 4/4 on all
    six seeds. `ZONE_SEP`, `RUIN_FOOT` and `ZONE_R` are untouched and still
    pinned unchanged, so nothing was relaxed that did not have to be.
12. **⚠️ RUINS STILL FAIL THE 30-SECOND RULE, and it is reported rather than
    fixed.** 694 -> 401 tiles between neighbours against a 138-tile walk.
    Reaching the rule would need roughly 170 clusters; the spec locked 20.
    Two spacings went UP for an honest reason worth knowing —
    golem 30.7 -> 33.6 and crystal_golem 23.3 -> 41.7 — because RUINB-only
    species now spread across twenty clusters instead of ten.
13. **PART J is `G`, not the `Q` that was asked for.** `Q` is
    `KEYBINDS.ability` and rebinding it would have silently broken every
    class's core ability. Flagged in the spec itself, so this is following it
    rather than overriding it. It also cost a harness fix: `run4`'s
    persistence probe rebound `dive` onto `g`, which the v23 duplicate check
    then correctly refused, so a test about persistence started failing for a
    reason unrelated to persistence. Moved to `v`; the assertion is unchanged.
14. **The Gilded Bough's "rare-pet" is the file's OWN rare-and-up list**
    (`speciesIsCapped`, i.e. `CAPPED_RARITIES` = rare/epic/elder/admin) rather
    than a second list that could drift away from it. That includes the Epic
    tier, where a 0.20 base is exactly where a felt bump lands.
15. **`GUILD_BOUGH_TAME` 0.12, `GUILD_TIDE_TAME` 0.10, `GUILD_TIDE_REGEN`
    0.5/s.** All unstated. The first is over half a Shrine blessing (0.20)
    permanently; the second is exactly half of it, which is what "a smaller,
    permanent version" reads as; the third is a fifth of the Spawn Safe
    Zone's own 2.5/s, so it closes a wound on a long walk and does nothing
    inside a fight.
16. **The granted `guild` column can only ever grant an ADMIN guild.** The
    spec says the Nameless Tide is handed out by editing a row AND that the
    five are never chosen and never re-rollable; making the column
    admin-only is what keeps both sentences true at once. **No SQL migration
    is needed for the five** — they are a hash of the username and nothing is
    stored. Only the sixth needs `alter table players add column guild text;`
    and it degrades safely without it (nobody has it).
17. **⚠️ A cave Glow Moth is rendered but not targetable, and that is
    PRE-EXISTING.** An interior wild lives in `rec.wilds` while
    `nearestWild()` walks the global `wilds` array, so the cave hatchling
    dragon has been in exactly this state since v29. PART D places the moth
    the same way the dragon is placed, and inherits it. Making interior wilds
    tameable changes the taming path for every interior creature at once,
    which is a different version's job — flagged rather than smuggled in
    under a density part.
18. **PART D's expected ratio is derived, and getting it wrong once is worth
    recording.** An interior's hostiles are the Sea Serpent stream (untouched)
    plus the troll/wraith stream, so the population moves by
    (1 + 1.2)/(1 + 2) = 0.733, not by 1.2/2 = 0.6. The gate is now bounded on
    both sides at the real ratio, so a future pass can neither restore the old
    density nor thin it further without failing.
19. **The proof gate asking that the Nameless Tide be "meaningfully rarer
    than the other twelve" is stale spec text from the thirteen-guild draft.**
    The corrected design says it is not rollable at all, so the honest
    assertion is that its rate is EXACTLY ZERO over 4,000 usernames — which is
    what `run4` pins, alongside the five each landing within 25% of an even
    fifth (measured: 793-811 of 4000).
20. **⚠️ `run4`'s "no clan system" gate had to become comment-stripped.** The
    new `GUILDS` block quotes the bible clause it exists to honour, and that
    clause contains the word "clan" — so a blunt grep over the raw file failed
    on the documentation of the rule it was enforcing. Same lesson v50's "the
    bake is gone" gate already wrote down.

### 2026-08-25 (v46 — Death Timer, Session Resume, Expansion 3, the real Minimap, block for all, the credit)

Nine parts, and only two of them are rendering: PART D adds a genuinely new
HUD card, and PART C doubles the world every one of them is drawn in. PART A's
timer, PART B's session resume, PART E's block rule, PART F's presence net and
PART G's credit live in the README and the commit message. **Not one palette
entry, biome colour, rarity threshold, noise wavelength, cliff-face ratio,
`SPECIES_K`, `MOB_K` or silhouette was touched.**

- **The minimap is a SECOND card, and the compass is untouched.** The two
  answer different questions — the dial says which way the Tower is, the map
  says what the ground under your feet actually is — and neither can do the
  other's job, so this is an addition rather than a replacement. It is the
  `.hud` card again (same fill, same hairline, same radius and blur, the
  `.mm-title` rule shared verbatim with the compass) with a canvas inside it
  and **zero new component styles**: the two CSS rules it adds are a position
  and a size. That is the sixth version running (v33, v35, v38, v39, Mob
  Rarity, this) to add to the HUD without inventing a component.
- **It is top-down, deliberately NOT the isometric plane.** An 11x11 patch of
  diamonds at 11px each is a smear; a map is the one place in this game where a
  square grid reads better than the world's own projection. Everything in it is
  a flat fill of a colour the world already uses — `PAL[biome]` with the same
  `(tx + ty) % 2` checkerboard alternate `drawGroundTile` itself picks — so the
  map's greens are the world's greens and a Caldera reads hot on the card
  exactly as it does on the ground. No gradients, no outlines, no blur: the
  flat-shaded rule holds on the HUD too. `run5` draws it standing on **all 19
  ground biomes**.
- **⚠️ CLOSE RANGE IS THE WHOLE DESIGN, and it is the v35 compass's own
  omission applied to a different shape.** Eleven tiles across is roughly what
  is already on screen, so the map cannot be used to FIND anything — the
  bible's "does not reveal exact base locations" is honoured by having nothing
  to leak. `basePieces` and `baseIndex` are not read anywhere in
  `updateWorldMap()` and a proof gate greps the function for both names; so are
  `features`, `mobs`, `wilds` and `decor`. Terrain and players, exactly as the
  spec lists, and nothing else.
- **It hides inside a cave interior**, like the compass and the breath readout
  before it: in there the grid is the interior's own and `biomeAt` would be
  answering about the surface a hundred tiles overhead. Both directions are
  swept for real in `run5`.
- **⚠️ Every class now wears the Knight's shield when it blocks.** PART E
  removes the class gate from `isBlocking()`, and `drawUnit`'s block pose was
  already class-agnostic — a plain steel shield raised on the facing side — so
  a blocking Mystic paints a shield it does not carry the rest of the time.
  That is the only option that invents no art, and it is the single most likely
  thing here to want a second look. Five per-class silhouettes each getting
  their own guard pose is a real art pass, not a tweak.
- **⚠️ EXPANSION 3 IS THE WHOLE WORLD AT TWICE THE SIZE, AND IT IS THE THING
  MOST WORTH A SCREENSHOT.** `N` 1000 -> 2000 is **4x the area** — 1,000,000
  tiles become 4,000,000 — and every landmark, cone, buffer and footprint moved
  with it so each is the same proportion of the world it always was: volcano
  cone 113 -> 226, lava core 31 -> 62, PEAK->ROCK buffer 175 -> 350, `elevRaw`'s
  two divisors 500 -> 1000 and 150 -> 300, `SAFE_RADIUS` 113 -> 226, all six
  landmark radii and all eleven landmark separations, `RUIN_FOOT` 19 -> 38,
  `ZONE_R` 34 -> 68, `RUIN_SEP`/`ZONE_SEP` 166 -> 332, `RUIN_ZONE_SEP` 100 ->
  200, the Elder Drake's search ring 9..81 -> 18..162. **A Ruin's ground patch
  is now 76 tiles across around a composition that is still five tiles wide** —
  that ratio is unchanged from Expansion 2b and is the one that reads
  differently at this scale.
- **Verified with a real six-seed sweep, not six calls to a no-op** (worldSeed
  swapped, caches cleared, `placeLandmarks()` and `buildFeatureList()` re-run).
  All six landmarks placed on **6/6** seeds; six Ruins and four Safe Zones on
  **6/6**; snow back on the mountain on **6/6** (8,000-9,800 PEAK tiles inside
  60 of MOUNT); the Elder Drake present on **6/6**; a tagged mountain ruin on
  **5/6** and a Crystal Golem actually standing in it on **5/6** — better than
  the 9/12 Expansion 2b documented at its own scale, so `MOUNTAIN_RUIN_ELEV`
  needed no change: measured at N=2000 it still sits at the eligible pool's own
  p73-p75 (p75 = 0.670 across the six seeds), exactly where 2b put it.
- **⚠️ THE FIND, and it is the same shape as 2b's vanished Elder Drake:
  Crystal Golem stopped existing.** Not because the species broke — because
  the one Ruin cluster tagged `mtn` on the harness seed landed 254.5 tiles from
  SPAWN and **every one of its 3,439 RUINB tiles sat inside the wild-spawn
  exclusion**. Two constants scale at different rates: a Ruin's clearance from
  spawn was `SAFE_RADIUS + 24` (a radius plus a FIXED margin, 137 -> 250) while
  the spawn exclusions are pure distances and doubled outright (150 -> 300 and
  175 -> 350). They crossed at N=1000 already and a 19-tile footprint hid it;
  at N=2000 a 38-tile footprint 250 out is wholly inside a 350-tile exclusion.
  Scaling the margin only postpones it, so the relationship is written down
  instead — `WILD_SPAWN_MIN` and `MOB_SPAWN_MIN` are named, and a cluster must
  clear the larger of them by its own whole footprint. "Every ruin-only species
  can reach every cluster" is now true by construction at any `N`, and `run4`
  asserts it as that relationship rather than as a literal.
- **⚠️ THE SECOND FIND: the Dragon Elder Altar was standing in open ocean.**
  Its placement loop has never checked what it was building on — only
  separations — and at N=1000 that was luck. At the doubled radius the harness
  seed's own altar landed on `B.DEEP`: the one structure in the world that
  wakes a Dragon Elder, in the middle of the sea, on the exact seed all three
  harnesses boot. `run4`'s own "on ground a player can actually stand on" gate
  caught it. One `isPlaceableLand` condition, and `isPlaceableLand` rather than
  `biomeAt` for the reason that function's own comment gives. 0/6 seeds on
  blocked terrain now.
- **⚠️ THE COST OF THE SCALE-UP IS BOOT AND MEMORY, and it is measured rather
  than guessed.** `buildFeatureList()` walks the whole `N*N` grid and
  `tileCache` ends up holding every tile of it. Measured in the jsdom harness:
  **login 1.5s -> 7.4s and heap 93 MB -> 310 MB.** That is 5x the time and 3.3x
  the memory for 4x the area. Per-FRAME cost is untouched — Expansion 2a made
  the ground viewport-bound and `run4`'s tile-count ceiling still passes — so
  this is entirely a login cost. It is the v19 bake-canvas note in a new form,
  and chunking or lazily building the feature list is a rendering-architecture
  decision rather than a tunable, so it is flagged and not invented.
- **⚠️ The diver lost ground again, for the second expansion running.**
  `BREATH_MAX` is on both expansion specs' explicit do-NOT-scale list, so the
  ocean has now grown 3.125x and then 2x while one tank of air has not moved
  since v21. Measured: the Underwater Caves go 88.5% -> **73.3%** of the biome
  by area (670 of 860 pockets) and the Abyssal Hollow 90.9% -> **73.1%** (392
  of 520). The **largest pocket in each is still reachable** (124 and 17 tiles
  of deep water to cross against a 138 budget) and that assertion was
  deliberately not relaxed. See judgment call 6.

## PERMANENT NOTE — HOW TO BECOME ADMIN (v46 PART I, documentation only)

There is deliberately **no in-game way to self-promote to admin**, and that is
the same two-key safety principle as the world-reset safeguard rather than an
oversight. To grant it:

> Open the Supabase dashboard, go to the **`players`** table, find your own
> row, and set its **`role`** column to **`admin`**. The next login reads it
> and grants admin, including Duskfox Elder access.

`players.role` is read and never written by the game (`run4` pins that), and an
absent column reads as `"player"` — so the safe direction is that nobody can
execute a reset, never that everybody can. If the column does not exist yet:
`alter table players add column role text default 'player';`

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus one thing it names that does
not exist in the file under that name. All shipped through the full gate (parse
clean, `run3` `CAUGHT ERROR: none`, `run4` **1,078/1,078 with zero FAIL**,
`run5` 1,071 coverage draws clean including all 19 ground biomes through the
new minimap) plus a genuine six-seed worldgen sweep — refinements to consider,
not unfinished work.

1. **⚠️ PART E names `canBlock()`. There is no such function.** The gate it
   describes is real and is exactly where it says — the class test lived in
   `isBlocking()`, the single predicate every block path in the file runs
   through — so only one location was ever possible and the rename is the
   spec's, not the file's. Same call v25 made when its spec said `kind ===` and
   the chain dispatched on `species`. The two class names now appear nowhere
   near that function, which is how the proof gate for it is written.
2. **PART A moved the UNIT, not just the value.** `RESPAWN_MINUTES = 10`
   became `RESPAWN_SECONDS = 30` rather than `RESPAWN_MINUTES = 0.5`, so the
   name still says what the number means. Still one constant, still read in
   exactly one place, and the `mm:ss` readout needed no change at all.
3. **PART B's auto-submit fires only for a name the database confirms exists
   AND that needs no PIN.** The spec says "auto-fill and auto-submit if found".
   Taken literally, a stored name the world no longer has (a reset, a typo
   stored long ago) would be auto-CREATED as a fresh character with no class
   chosen, every single load — a worse outcome than a pre-filled login card.
   A lookup that could not be made at all ("unknown") also does not submit, and
   does not clear the key either, so a transient network fault never costs a
   player their stored name.
4. **PART B stores a name and nothing else, and writes it only after the world
   is up.** A refused login leaves whatever was stored before it exactly as it
   was. The PIN gate is genuinely still in front of the world: the resume goes
   through the real `enterBtn.onclick`, so `requirePinForLogin()` runs on it
   exactly as on a click — pinned by a gate that stores a protected name and
   asserts the submit never happens.
5. **PART C leaves `INTERIOR_N` alone.** Expansion 2b's spec named the cave
   grid explicitly; this one says `N: 1000 -> 2000` and nothing else. An
   interior is not the overworld and its density is already keyed to its own
   floor count, so scaling it would be an unstated change. Pinned at 80.
6. **⚠️ `run4`'s dive-reachability bar moves 0.8 -> 0.7, and this is the SECOND
   consecutive version to restate it.** Expansion 2b called its own restatement
   "the one gate here that is genuinely weaker than before"; this one is weaker
   again and saying so plainly is the point. It is arithmetic, not a fix — every
   lever that could prevent it (breath, the pocket noise wavelength, the rarity
   threshold) is locked by the spec. **If the intent is that a diver can reach
   anywhere, the fix is a real design change and belongs in a spec: scale
   `BREATH_MAX` with the world, or keep the rare pockets off the open ocean.**
   Every number is printed on every run so it can never go quiet.
7. **Six spawn/placement search budgets scaled by AREA (4x), not by PART C's
   2x** — ruins/zones 60,000 -> 240,000, wilds 36,000 -> 144,000, mobs 5,400 ->
   21,600, `calderaSpot` 36,000 -> 144,000. These are counts of random samples
   across the map, so samples-per-tile is the invariant, exactly as v19 argued.
   They break early on success, so a world that places cleanly pays nothing.
8. **`METEOR_COUNT` and the ambient decor counts were deliberately NOT scaled**,
   the same call 2b made at a bigger ratio. Fourteen meteor sites and three
   grazing rabbits are now spread across 4x the ground, so both read thinner —
   deliberate, following the spec's own scaling rule, and worth a look next
   pass.
9. **The volcano's inner `h = 3` rim branch is dead, and it has been since
   Expansion 2b — noted, not "fixed".** `h = dV < 16.5 ? 3 : 2` only ever runs
   for VOLROCK/CALDERA, and 2b scaled the lava core to 31 while leaving 16.5,
   so no tile could reach it. It is doubled to 33 with everything else (still
   dead, still costing nothing) rather than being restored to ~103, because
   putting an `h = 3` ring back into the cone would change the volcano
   silhouette — which is on this skill's must-not-regress list — and that is a
   visual decision, not a scaling one. **This is the first thing to check if
   the volcano ever reads flat-topped.**
10. **The minimap's own two colours.** Other players are drawn in their OWN
    class colour (`CLASSES[cls].lit`) — the same thing that identifies them in
    the world, so nothing new has to be learned — and the local player is a
    slightly larger gold square, which is the HUD's accent and the compass's
    own mark colour. Gold on the ground still means Elder and nothing else;
    this is HUD chrome, where the compass has used gold marks since v35. Hard
    flat squares, never rings: a ring means downed or tameable.
11. **PART F is a net, not a diagnosis, and the code says so in as many
    words.** The count is `others.size + 1` off the realtime channel and no app
    logic miscounts the map it has, so the safety net covers both directions a
    count can be wrong in: a re-announce (`track` + a forced move broadcast) for
    a client that went quiet, and a reconcile against the channel's own
    presence roster for a ghost whose `leave` packet never arrived. **An empty
    roster reads as "cannot tell", never as "nobody is here"** — the same
    fallback discipline every optional table in this file uses — so a client
    library without `presenceState()` costs the re-announce and nothing else
    and can never empty the world of other players. 20s, tunable. Both
    directions are driven for real by `run4` against a settable stub roster.
12. **⚠️ PART H: NO CODE CHANGE, and it needs one answer from the user.** The
    playlist and the file paths were re-read and are correct relative paths
    that resolve on Netlify. The most likely real cause is that the report came
    from opening a downloaded copy of the file directly (`file://`), where some
    browsers apply stricter media-loading rules than a hosted site. **Was the
    music tested on the live Netlify URL or on a local file?** That answer
    decides where to look, and nothing was changed blind.
13. **`run4`'s stub gained a settable presence roster and a `track` counter,
    both additive.** The roster starts null, which makes `presenceState()`
    return the same empty object it always did, so nothing that already passed
    can behave differently because of it. `debugWorldInfo().player` gained
    `deadUntil` — a field the game already writes, and the only way to see that
    the respawn wait really is 30 seconds.
14. **`run5` gained a v46 sweep and no coverage list needed extending** — no
    species, mob, weapon kind or class was added this version. The minimap is
    drawn standing on **all 19 ground biomes**, with a nearby player, a remote
    player in another space (which must not draw) and a downed one, plus the
    interior hide and the return to the surface. It hard-fails if fewer than 10
    biome windows drew or if the card does not come back. 1,055 -> **1,071**.
15. **The push to `main` that the README's step 8 invites was deliberately not
    attempted.** This session is instructed to develop and push only on its
    designated branch. The README calls a blocked push to `main` a nice-to-have
    and explicitly not a failure, so the build lands on the branch as usual and
    a human can sync it. Same call every version since Expansion 2b has made.

### 2026-08-22 (PIN Fixes — the login card finally says when the PIN system is off, and an old account can opt in)

**Not a rendering build either.** Same scope as the entry below it: the login
card and the Supabase calls behind it. Two new DOM elements, no new table, no
canvas call read or written. Not a palette entry, biome, cliff-face ratio,
`SPECIES_K`, `MOB_K`, silhouette or shadow was touched, and `run5`'s coverage
sweep is byte-identical at **1,055 draws** — which is the point: the world
draws exactly as it did this morning.

- **Both fixes close holes the entry below flagged in its own daylight.** Its
  judgment call 7 said in as many words that "a pre-existing account stays
  unprotected forever ... nothing in the game will ever offer them one" — PART B
  is that offer. And its three-state design meant a world whose SQL had not
  been run showed *nothing at all*, new account or not; PART A gives that
  silence a voice. **Judgment call 7 below is now closed** — left in place, as
  the running list requires, because it is the regression check for it.
- **Neither element invents a component.** The notice is the `.panel` card
  language at aside scale — same `var(--panel)` fill, same `--panel-edge`
  hairline, same dim body text — with an `✕` that goes gold on hover, and the
  same `-12px` pull inside the login card's 22px gap that ties the PIN field to
  the name field. The offer is `#settingsBtn`'s bordered text-button idiom, one
  step quieter in `--text-dim` on a bare background: it is an offer, and an
  offer must never look like the thing you came here to press.
- **They are mutually exclusive by design, and that is the one real design
  decision in this build.** Mode `"none"` means two different things — "this
  name has no PIN" and "this world has no PIN system" — and the offer is only
  ever made for the first. Offering to protect a name in a world with nowhere
  to store the PIN would be a promise the code cannot keep, so that case gets
  the notice instead. `pinProtectOffered()` is the single predicate both the
  link and the submit-time gate read, so the two can never disagree.
- **The notice is one-time in the strong sense.** The latch is set the first
  time it goes up and never cleared, so a dismissal is permanent for the
  session and — the thing actually worth pinning — the debounced probe that
  fires on every keystroke cannot re-raise it. `run4` proves it with a mutation
  the harness would otherwise have missed: remove the latch and three gates go
  red.
- **The opt-in raises the exact field a new account gets**, worded "Create a
  PIN", and `checkReady()` needed no change at all — it already waits on the
  PIN field whenever the field is showing, so the button arms and disarms
  correctly for free. **NOT NOW** puts the card back exactly as it was, cleared
  field included, which is what keeps "always available" from quietly becoming
  "now required".
- **Verified by eye in real Chromium at 1280x900**, both states: the notice
  under the name field with the offer beneath it, and the opted-in state with
  the PIN field raised and the label flipped to NOT NOW. No page errors, and
  the class cards, connect box and ENTER button all sit where they always did —
  the card grows by one row and nothing reflows past it.
- **⚠️ The offer is only reachable from the login screen, like everything else
  on that card.** A player already in the world who decides they want a PIN has
  to log out to get one. Same standing limit v23 recorded for the settings
  panel, and the same fix if it is ever wanted.
- **⚠️ The notice is a statement, not an instruction.** It says PIN protection
  is not active; it does not say that running one line of SQL turns it on,
  because a login screen is the wrong place to talk to whoever administers the
  world. If the world's owner is also its only player, that line is in the
  entry below and in this build's commit message.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent or where following its wording
literally would have shipped something that contradicts its own other half. All
shipped through the full gate (parse clean, `run2` and `run3` `CAUGHT ERROR:
none`, `run4` **955/955 with zero FAIL** over three consecutive runs, `run5`
1,055 coverage draws clean, 39/39 grep checks including the preservation half,
plus a real-Chromium pass) — refinements to consider, not unfinished work.

1. **⚠️ PART B says the offer appears "whenever `mode === "none"`", and it does
   not appear when that mode came from a missing table.** Taken literally, the
   two parts of this spec contradict each other on exactly one state: PART A
   says tell the player the PIN system is not active, PART B says offer to use
   it. Only one reading is sensible, so the offer additionally requires
   `system === true` and `exists === true`. Pinned in `run4` from both
   directions — the offer is made for an old unprotected name and is never made
   with the table gone.
2. **The offer is a toggle, and the second label is "NOT NOW — ENTER WITHOUT A
   PIN".** The spec says the link reveals the field and never says how a player
   who changes their mind gets out. Without a way back, clicking once would
   make a PIN mandatory for that submit — `checkReady()` waits on a shown field
   — which is the exact opposite of "never required, always available".
3. **A retroactive PIN is refused below `PIN_MIN`, exactly as a new one is.**
   The spec says the submit "writes `account_pins` exactly like a new account
   does", and a two-character PIN is not something the create path would have
   stored. The refusal names the way out ("or press NOT NOW to enter without
   one"), so it can never be a dead end.
4. **`requirePinForLogin()` answers with a fourth mode, `"protect"`, rather
   than reusing `"create"`.** The two write to the same table with the same
   never-throws discipline, but they are reached from opposite branches of
   `loginPlayer()` — the returning-player branch and the new-account one — and
   a `"create"` arriving at a name that already has a players row would have
   been genuinely ambiguous to read six months from now.
5. **The write is not an upsert.** `"protect"` is only ever returned when the
   fresh lookup says there is no row, so an insert is the honest statement of
   that; an upsert would silently overwrite a PIN set by someone else in the
   seconds in between, which is the one outcome this whole feature exists to
   prevent.
6. **Two toasts on the retroactive write, one for each direction.** The spec
   names no feedback. A player who just chose to protect their name and gets
   nothing back has no way to know whether it took — and the failure direction
   matters more than the success one, since it is the case where they walk away
   believing something that is not true.
7. **The notice fires from the probe and from the submit, and never from
   `accountPinLookup()` itself.** The lookup is called by both and by the
   harness directly; putting the notice inside it would make a pure question
   have a side effect on the screen. Pinned by a gate asserting a bare lookup
   raises nothing.
8. **`run5` was not extended, deliberately.** Step 7 of the standard process
   asks for coverage of any new species, mob, weapon kind or class — this build
   adds none, and adds no canvas draw of any kind, so its lists are already
   complete. The unchanged 1,055 is itself the assertion that no render branch
   moved.
9. **`run4` grew 30 gates and re-uses GATE 4's own table-missing window for
   PART A**, then runs PART B after it, because every assertion above counts
   `account_pins` rows and PART B writes the second one. Each new gate was
   mutation-tested: four deliberate breakages (the notice silenced, the offer
   never made, the write removed, the one-time latch removed) each turned the
   relevant gates red, so none of them is a test that passes by accident.
10. **The spec's third proof gate is a source grep, and it is now permanent.**
    "Nothing related to guilds or a new admin table was added anywhere" is
    checked as: zero occurrences of *guild* or *clan* in the entire file, the
    complete set of tables the script talks to still being exactly the eight
    that existed this morning, and `players.role` still being read by the one
    line the corrected spec quotes. A future version cannot quietly add either
    without failing.

### 2026-08-22 (Account PIN Protection — one new field on the login card, and no canvas at all)

**Not a rendering build.** The whole change is the login screen and the
Supabase calls behind it: one new DOM input, one new table, one gate in front
of the enter click. Not a palette entry, biome, cliff-face ratio, `MOB_K`,
`MOB_TALL`, silhouette or shadow was read, let alone touched, and the canvas
draws exactly as it did in the Mob Rarity build below. It is logged here
because the login card is the one screen a player sees before any of that, and
because the entry above is where the next morning looks first.

- **The gap it closes is real and it was one line wide.** Any existing username
  could be typed by anyone and loaded straight into that account. From this
  version a name that has a PIN on file must produce it, and a name that has
  never existed must set one in the same submit that creates it.
- **The field is the name field's twin, deliberately.** Same `var(--panel)`
  box, same border, same focus glow, 220px against the name's 300px and pulled
  up `-12px` inside the login card's 22px gap so the two read as one pair
  rather than two questions. `type="password"` with `inputmode="numeric"`, so
  a phone offers the keypad and a shoulder never reads the PIN. No new
  component language: the whole rule set is a copy of `#username`'s.
- **It is invisible until it has a reason to exist.** The initial state is an
  inline `display:none` in the markup (so the JS check and the DOM agree from
  the first frame), and a debounced lookup on the name field is the only thing
  that ever raises it — as **"Create a PIN"** for a name nobody has, or
  **"Enter your PIN"** for one that is protected. An unprotected old account
  never sees it at all.
- **⚠️ The button now waits for two fields, not one.** `checkReady()` gained a
  second condition and it only applies while the PIN field is showing, so the
  login screen a pre-existing player sees behaves exactly as it always has.
  The refusal path is a real gate underneath that, not the button state: the
  harness clicks the handler directly, past the disabled button, and is still
  refused.
- **Three states, and "no PIN system" is one of them.** A missing
  `account_pins` table reads as "no PIN system active" everywhere — lookup,
  gate and insert — so a world whose SQL has not been run logs in precisely as
  it did yesterday. Same fallback discipline as v33's `base_pieces` and Mob
  Rarity's `rare_takes`, and `run4` drives the table's absence for real rather
  than asserting the branch exists.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus two limits of the mechanism
that are worth seeing in daylight. All shipped through the full gate (parse
clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4` **925/925 with zero
FAIL** over four consecutive runs, `run5` 1,055 coverage draws clean, 50/50
grep checks including the preservation half) — refinements to consider, not
unfinished work.

1. **⚠️ A small SQL update is needed before any of this does anything**, and it
   is the spec's own statement verbatim: `create table account_pins (username
   text primary key, pin text);`. Both directions are asserted by real gates:
   with the table absent every lookup reads as "no PIN system active", every
   login proceeds exactly as it did before this version, and writing a PIN row
   into the missing table never throws. Same shape of note as v25, v33, v34,
   v38 and Mob Rarity.
2. **⚠️ The PIN is stored as typed, in the `text` column the spec locks, and
   that column is readable by anyone holding the anon key.** This is a client
   gate: it closes the gap the spec actually names — someone typing another
   player's name into the login screen — and nothing wider. Hashing it, or
   moving the comparison server-side behind RLS, is the real lock and is a
   design decision rather than a tunable, so it is flagged here instead of
   invented. **`accountPinLookup()` is the one function to change** if the
   comparison ever moves off the client.
3. **`PIN_MIN = 4` and `maxlength="12"`, and the spec names no length.** Four
   is the shortest thing anybody calls a PIN; the field accepts any characters
   rather than digits only, because "PIN" is what the spec calls it but
   nothing in it says a passphrase must be refused. One named constant.
4. **A lookup that cannot be made at all degrades to no gate, exactly like a
   missing table.** No credentials entered yet, or a `players` select that
   errors, resolves to mode `"unknown"`, and `"unknown"` lets the login
   through. The alternative — refusing to log anyone in when the database is
   unreachable — fails in the direction the spec explicitly rules out ("never
   block login"), and every path behind it fails on its own anyway.
5. **The typing-time probe is advisory; the submit-time check is the gate.**
   `requirePinForLogin()` re-runs both lookups on the real click and never
   reads what the probe decided, so a probe that never ran (a pasted name, a
   harness setting `.value` directly, a slow network) can never be the thing
   that lets someone in. The probe is debounced 350ms and sequence-stamped so
   a late answer about an older name cannot overwrite the current one.
6. **⚠️ There is no PIN recovery, and the spec describes none.** A player who
   forgets theirs is locked out until someone edits the `account_pins` row in
   Supabase. That is the honest cost of the feature as specified, and the
   first thing to design if it bites.
7. **⚠️ A pre-existing account stays unprotected forever.** The spec's flow
   raises the field in exactly two cases — a new name, or a name with a PIN on
   file — so there is deliberately no "add a PIN to my old account" path. Every
   account created from now on is protected; the ones that predate this build
   are not, and nothing in the game will ever offer them one.
8. **The gate runs before `loadWorld()`, not after.** A refused login costs a
   single select and leaves the login card exactly as it was, rather than
   generating a world for someone who is about to be turned away. The audio
   unlock still runs first, because it has to happen inside the user gesture
   itself.
9. **All three harnesses had to be told about the PIN, and `run4`'s stub grew
   two capabilities.** `BootTest` is a genuinely new name, so `run3`/`run5`
   now submit a PIN with it — without that they would have sat on the login
   screen for their whole timeout and every later assertion would have run
   against a world nobody entered. `run4`'s `players` went from a single
   `null` to a row list (empty still means "no such name", so its boot login is
   the same new-player path byte for byte), `.eq()` and `.maybeSingle()` now
   really filter for both new tables, and a `pinTableMissing` switch simulates
   the one failure mode the spec names. No new species, mob, weapon or class
   shipped, so `run5`'s coverage lists are unchanged.
10. **`run4`'s boot login is now the first proof gate itself.** It clicks ENTER
    once with the PIN field empty and asserts the refusal — login card still
    up, message shown, **no `players` row written** — then clicks again with
    both fields and enters. That is stronger than a unit call, because it
    proves the account genuinely cannot come into existence without the PIN,
    which is the exact thing the spec asks to be shown.

### 2026-08-22 (Mob Rarity + Music — rarity-banded pet scale, the Elder band, the boss cue)

Five parts, and only two of them are rendering: PART C resizes the entire
tameable roster by its bible rarity, and PART E adds a MUSIC block to the
credits panel. PART A's daily population caps, PART B's two corrected tame
bases and PART D's playlist wiring live in the README and the commit message.
Not one palette entry, biome, landmark, cliff-face ratio or `MOB_K` value was
touched, and the whole world outside the creatures themselves draws exactly as
it did yesterday.

- **Every pet's silhouette now says its rarity, and it is the only thing in
  the world that says it.** Rarity had never been written down in the file —
  it existed as a comment beside a tame chance and nowhere else — so
  `PET_RARITY` is the bible's own table transcribed, and PART C's four bands
  are applied straight off it: **common x1.20, uncommon x1.35, rare x1.575,
  epic x1.775**, each the midpoint of the spec's range. Measured across the
  roster the realised bands are **x1.199 / x1.352 / x1.575 / x1.775** — four
  genuinely different amounts in rarity order, so the gap between the
  commonest pet and the rarest widened **1.48x** rather than being preserved.
  That is Tuning/Polish PART G's rule (size says danger) applied to the axis
  the pets actually differ on.
- **⚠️ The Elders needed a dedicated band or this build would have made them
  SMALLER than the line they head, and that is not arithmetic — it is what the
  previous attempt proved empirically before it stopped.** A Rare-banded
  Crystal Golem lands at **2.68** against Tuning/Polish's 2.70 Golem Elder,
  and Rare-banded dragons at **2.44** against a 2.40 Dragon Elder. Any
  multiplier the Elders could legally have taken closed the gap the previous
  version had just opened. So `golem_elder: 4.05, dragon_elder: 3.60,
  unicorn_elder: 2.78` are absolute values, not a bump — **+51% / +48% / +36%**
  over their own line at the NEW tier sizes, and `run4` pins that as the
  relationship rather than as the literal, exactly as before.
- **⚠️ `MOB_TALL` is the same trap Tuning/Polish measured its way out of,
  entered through a different door, and it was measured again rather than
  guessed.** The "!" tell and the HP bar draw at `sy - 20 - MOB_TALL` and
  nothing scales that offset, so five bodies that grew 35-58% would have ended
  up wearing their own tell. Every value is the whole offset `20 + tall` times
  the factor that creature's own `SPECIES_K` moved by: **bear 7 -> 17, griffin
  10 -> 21, phoenix 8 -> 24, golem_elder 29 -> 54**, and **boar gets its first
  entry ever at 7** — it had none, exactly as the Elder Drake had none before
  v30. Verified with a transform-tracking canvas recorder that maps every path
  coordinate through the live CTM, run against the pre-change file first to
  reproduce Tuning/Polish's own published numbers (troll 49.9px vs its
  documented 50.4, sea serpent 106.6 vs 107.6) before a value was moved.
- **The Salamander King keeps its 4 for the SECOND version running, and it is
  now a better fit than it was.** Tuning/Polish's reason was that it is the one
  long-and-low body in the table and its bar was already floating well clear.
  Measured: at x1.775 it paints **18.3px** against a 24px offset, so the rule
  would have pushed its bar to **43** — a body-length above a creature it is
  supposed to belong to. Its clearance goes **+13.2 -> +5.7px**, which is the
  bar sitting closer to the King, not further.
- **⚠️ Five creatures paint decorative elements ABOVE their own tell and always
  have. Nothing regressed, and the numbers are here so nobody re-derives them.**
  Measured clearance (tell minus topmost painted pixel), before -> after:
  bandit -2.2 -> -2.2, dark_wraith -6.5 -> -6.5, sea_serpent -8.6 -> -8.6 (its
  own entry says this: "over the head, under the topmost rising bubble"), bear
  -3.8 -> -4.2, phoenix -2.9 -> -3.9, griffin -11 -> -14, **golem_elder -25.7
  -> -37.4**. Every ratio is preserved exactly, which is the rule working — the
  tell keeps the relationship to its body it was tuned to have. **The Golem
  Elder is the one worth a screenshot**: it is the largest of them, its excess
  is its gold Elder aura and crown rather than the body, and if the "!" reads
  as buried the fix is a real value for that creature, not another scale pass.
- **The credits panel gained a MUSIC block and not one new component style.**
  Same `.cr-row` / `.cr-role` / `.cr-name` the RUNEHAVEN block has used since
  v23, driven off a second data array beside `CREDITS`, through one shared
  builder so the two lists cannot drift into different languages. That is the
  fifth version running (v33, v35, v38, v39, this) that has added to a panel
  without inventing a component.
- **⚠️ A world at its daily cap is a world with things visibly MISSING from
  it, and that is new.** Until now every client generated the same rare roster
  at every login; from this version a Rare-and-up species that has been taken
  today simply is not drawn anywhere, and `run5` renders that world for real
  (**rare+ wilds left: 0** on the harness seed). Nothing marks the absence — no
  message, no empty nest, no tell of any kind — which is correct for a world
  whose pitch is that a taken pet is gone, but it means a player can walk the
  whole Undercave and find nothing without ever learning why.
- **Noted, no action taken (pre-existing, outside this build):** the
  Tuning/Polish entry below claims `run5` "gained a Tuning/Polish sweep" taking
  it 945 -> 1,144 draws. The committed `debug/run5.js` is unchanged since
  Expansion 2a and measured **945** on the pre-change file — that sweep is not
  in the repo. Flagged here rather than reconstructed, since guessing at what
  it contained would be inventing a test. This version's own sweep is real and
  additive (945 -> **1,055**), and it adds the `RESIZED` list that entry says
  should exist.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus one thing it asserts about
the file that turned out not to be true. All shipped through the full gate
(parse clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4` **899/899 with
zero FAIL** over ten consecutive runs, `run5` 1,055 coverage draws clean,
65/65 grep checks including the preservation half) — refinements to consider,
not unfinished work.

1. **⚠️ A small SQL update is needed for the cap to persist**, and it is the
   spec's own statement verbatim: `create table rare_takes (id bigserial
   primary key, species text, day_num integer, taken_at timestamptz default
   now());`. Both directions are asserted by real gates: with the table absent
   every select and insert reads as "no takes yet today", the world spawns
   exactly as it did before this version, and recording a take never throws.
   Same shape of note as v25, v33, v34 and v38.
2. **⚠️ The daily cap for a species is its own world population — its
   `count` — and the spec names no number.** The alternative was inventing a
   per-tier budget, which is a design decision rather than a tunable; `count`
   is the number of that species that would have stood in the world anyway, so
   the cap reads as "the whole world's worth, and then it restocks tomorrow".
   Dragons and Salamander Kings get 3, Crystal Golems 2, Shadowfox/Lightfox/
   Krakenling/Unicorn 4, Phoenix 3 (from `MOBS`, since its wild form is a
   hostile beast), the three Elders 1. **`speciesDailyCap()` is the one line to
   change** if a tighter daily budget was meant.
3. **⚠️ The spec says the PvP-dragon-killing mechanic is "a separate,
   already-built system". It is not built.** There is no wild dragon mob, no
   dragonsteel drop from a tamed pet, and no kill path for a companion at all —
   a downed pet recovers at full HP and is never lost. The requirement it
   attaches is a NEGATIVE one ("must not interact with this cap at all"), so it
   is satisfied, and satisfied structurally rather than by luck: a take is
   recorded from exactly two wild-side places, a tamed creature is a `pets` row
   that can reach neither, and nothing in the file ever deletes a `rare_takes`
   row. Noted rather than silently corrected, the same way Expansion 2a noted
   the spec's "13 places" count.
4. **The cap gates the hostile-beast spawn loop and the two hand-placed
   singletons too, not just the passive wilds.** "That species does not spawn
   again" has to mean the place it actually spawns from: Phoenix is Rare and
   spawns through `MOBS`, and the Golem Elder and Unicorn Elder are placed by
   hand after both loops. An uncapped species gets its full count back from the
   same helper, so no Goblin, Bandit, Troll, Wraith, Sea Serpent or Elder Drake
   population moves by a single spawn — asserted, not assumed.
5. **The Unicorn Elder's cap decides WHETHER there is one today, never WHERE.**
   The tile is still drawn uniformly across the whole map with no biome test,
   so the bible's "no pattern or hint" is untouched and v39's flagged cost
   (roughly 2 seeds in 200 put it somewhere unreachable) is unchanged.
6. **The world reset does NOT clear `rare_takes`.** The spec names
   `base_pieces` and the three Elder flags; a take is a record of something
   that happened today rather than progress a player holds, and the cap
   restocks on its own at the next `worldDayNum()` either way. Same reasoning
   v39 gave for leaving `mined_nodes` and `ground_items` alone.
7. **Each band is the MIDPOINT of the spec's range rather than an end of it.**
   The spec gives ranges and the Elder percentages it quotes (+51/+48/+35) only
   reconcile against a Rare multiplier near 1.57, so the midpoints are what its
   own arithmetic was computed from. Realised: +51% / +48% / **+36%** — the
   Unicorn Elder is one point off the spec's figure, which is 2dp rounding on
   `unicorn` (1.30 x 1.575 = 2.0475 -> 2.05), and it clears `run4`'s 1.35
   relationship bar with the least room of the three. **That is the number to
   re-derive first if the Rare band is ever retuned.**
8. **`MOB_TALL` was moved at all, which PART C does not mention.** It is not a
   size, it is the pixel offset the v13 fairness rule depends on, and the file's
   own comment already prescribes the rule for it. Leaving it would have buried
   five creatures' tells inside their own chests — the exact failure
   Tuning/Polish wrote a paragraph about. One-line reverts, individually.
9. **`PET_RARITY` is a new top-level table, and it is transcription, not
   design.** Every entry is the tier the bible's rarity table already assigns.
   Basilisk and the Duskfox Elder are deliberately absent — both are in the
   bible, both are genuinely unbuilt, and an entry for a species that does not
   exist would be the first invented thing in it. `run4` asserts the table
   against an independent copy of the bible's own list and asserts both
   absences.
10. **The Elder cue is scoped by three call sites, and the third is the only
    one that can ever fire for two of the four Elders.** A hit landed on a mob,
    a mob's own swing, and an active companion's attack. The Dragon Elder and
    the Unicorn Elder are never mobs, so without the companion signal the
    `WILD_SPECIES` half of PART D's two-table rule would have been dead code —
    `run4` drives a real tamed Dragon Elder into a real fight to prove it is
    not.
11. **The switch compares against the track currently playing, not against a
    boolean.** `inCombatMusic` was enough when there was one combat track; with
    two, a fight that turns into an Elder fight mid-way has to be able to hand
    the channel over without first passing through the rotation. `combatTrackUrl`
    is that memory, and the Elder branch is deliberately FIRST so its priority
    is the branch order rather than a rule written somewhere else.
12. **`siren.mp3` is appended to the playlist rather than inserted.** An
    existing session's `bgIndex` keeps landing on the track it would have
    landed on until it wraps. `audio/` also holds `boss_tension.mp3`,
    `roaming_pop.mp3`, `roaming_siren.mp3` and `roaming_song.mp3` — byte-identical
    duplicates of `tension.mp3`, `Pop.mp3`, `siren.mp3` and `song.mp3` under
    other names. The spec names `siren.mp3` and `tension.mp3` specifically, so
    those are what is wired; the four aliases are referenced nowhere, exactly
    like v24's held-out sixth track.
13. **Composer credit is a new MUSIC block in the credits panel, and only the
    attributed tracks are in it.** The spec attributes four tracks to two
    people; `Slower_Jamz.mp3`, `Long_Way_Home.mp3` and `nu_metal.mp3` have no
    named composer and are deliberately absent rather than guessed at. The two
    existing "Dev Team" collaboration rows are untouched — a composer credit is
    a different claim from a collaboration credit, and `run4` asserts both
    survive.
14. **Six `run4` literals were updated, not relaxed**, plus one turned from a
    literal into the thing it was actually testing. The playlist is still an
    exact list in an exact order (five tracks now, and the rotation loop reads
    its own length so the next track added cannot leave a stale bound behind);
    `playMusic` is still pinned to an exact call-site count (three, not two);
    the audio-file manifest still insists every named file exists on disk (eight
    now); the two mount-seat `SPECIES_K` literals move with PART C while the
    ordering assertion beside them — `shadowfox > griffin > lightfox` — is
    untouched and still holds. The one that changed shape is v39's "the roster
    is loaded BEFORE the roll that reads it", which was an ADJACENCY literal
    (`await loadPets();\n    buildFeatureList();`) and is now a genuine ordering
    check, because PART A correctly puts `loadRareTakes()` between them.
15. **⚠️ `run4`'s Mob Rarity block freezes `Date.now()` for its duration**, and
    this is a correction to a real flake rather than a convenience. The world
    day is 600 real seconds long and `run4` runs for a good few of them, so
    `worldDayNum()` can tick over mid-block — which would reset the very
    counter being measured, and would also let a Blood Moon start between two
    `buildFeatureList()` calls being compared and move the presence rolls under
    both. The clock is handed back at the end. Every day-boundary assertion in
    the block crosses one deliberately, via the setter.
16. **`run4`'s supabase stub learned to filter `.eq()`, for one table.** "The
    take was recorded for TODAY" and "the day rolled over" are the same query
    against a stub that returns the whole table, so the reload gate could not
    have been honest without it. Scoped to `rare_takes` by name, on the same
    allow-list `base_pieces` and `pets` already use for insert recording.
17. **`run5` gained a Mob Rarity sweep and the `RESIZED` list.** 945 ->
    **1,055** draws: every resized creature through `drawSpecies` and the six
    with hostile forms through `drawMob` wearing their tell and their bar, a
    world rebuilt at its daily cap and rendered over real frames, the three
    music states driven through the real per-frame check, and the credits
    panel. No species, mob, weapon kind or class was added this version, so the
    existing `*_LIST` arrays needed nothing; `RESIZED` is the list to extend
    when a creature is resized.
18. **The push to `main` that the README's step 8 invites was deliberately not
    attempted.** This session is instructed to develop and push only on its
    designated branch. The README calls a blocked push to `main` a nice-to-have
    and explicitly not a failure, so the build lands on the branch as usual and
    a human can sync it. Same call Expansion 2b and Tuning/Polish both made.

### 2026-08-21 (Tuning/Polish — Elders, the Bazaar, player travel, sand, mob scale)

The deferred polish pass on top of Expansion 2b. Eight parts, no new species,
no new biome, no new landmark and not one entry of the locked palette touched.
Almost everything here is a number that was already in the file being moved to
where it should have been, and the reason it is worth a long entry is that
three of those numbers turned out to be wrong for reasons nobody had measured.

- **The three Elders were a stat tier wearing a base-tier silhouette.** Golem
  Elder stood 13% over a Golem and Dragon Elder 19% over the four dragons —
  the v39 entry's own claim that "scale alone says Elder" was true only if you
  had one of each side by side. The spec's proposed 2.70 / 2.40 / 1.85 are
  taken as written and put them **+46% / +55% / +42%** over the largest of
  their own line, which is roughly the Bear-to-Sea-Serpent gap: a difference
  you read across a valley with nothing to compare against. Pinned as a
  RELATIONSHIP in `run4`, never as a literal, so a future pass that sizes up a
  base tier cannot leave an Elder quietly level with it.
- **The Grand Bazaar's footprint genuinely grew, and it was measured rather
  than eyeballed.** Six stalls on a 3.4-tile ring inside a 7-tile safe zone
  read as a roadside cluster, smaller on the ground than the Colosseum next
  door. Now **nine stalls on a 5.5 ring inside a 10-tile zone**, all three
  moving together on purpose — more stalls inside an unchanged footprint would
  have been detail packed into the same space, which is the thing PART B says
  it is not. Measured with a transform-tracking canvas recorder that maps every
  path coordinate through the live CTM: the drawn structure went **243.6 x
  141.0px to 370.9 x 225.9 — 2.44x the painted area.** The trading floor grew
  with the ring (1.5 x 1.2 tiles -> 2.6 x 2.1) because a wider ring around an
  unchanged centre makes a place emptier, not grander. Three canvas hues were
  added so nine stalls are nine colours; no biome, tier or class colour is
  reused. **No reference or preview canvas draws the Bazaar** — the only
  preview canvases in the file are the five class-select cards, which render
  `drawUnit` — so PART B's "re-verify the render-preview scale math" has
  nothing to re-derive, and that was checked rather than assumed.
- **⚠️ The sand "line" is a cream cliff face, and this is the third time this
  exact mistake has been caught.** The report was read against the two SAND
  palette shades, and PART B of the spec is right that they are near-identical
  (`#e6d5a0` / `#e4d39e`). The real edge is elsewhere: sand sits at `h=0` and
  the sea at `h=-1`, so **every beach tile in the world draws a full 16px cliff
  face down to the water** — `CLIFF` `#c9bda2` at 0.82/0.62 — a hard grey-brown
  band running the entire coastline against a pale gold beach. That is v18's
  UNDERCAVE lesson and v22's CALDERA lesson a third time: *a biome-coloured
  tile wearing cream cliffs reads as a palette bug.* Sand now joins the three
  existing per-biome face exceptions on the same locked 0.8 / 0.58 ratio.
- **The wet-sand band was a second hard line, and an unnaturally straight
  one.** It was a flat full-tile wash at a fixed `0.5`, so a beach switched
  from dry to wet at full strength along its whole run. It now reads **how many
  sides actually touch the sea** (one wet side is faintest, a spit with three
  is darkest) at a much lower base alpha, with a per-tile hash breaking up
  what is left. Still a hard-edged flat fill — softened means lower contrast
  and a wandering edge, never a gradient.
- **Sand gained grain, using the cliff faces' own wear-detail technique.**
  Four hashed specks per tile in a slightly darker and a slightly lighter
  sand — a hash, a threshold, a small flat shape, exactly as the cliff cracks,
  moss and notches have worked since v8. Two near-identical shades with no
  texture between them leave the tile EDGES as the only thing the eye has to
  read, which is the other half of why a beach reads as banded.
- **⚠️ PART E NEEDS VISUAL CONFIRMATION AND HAS NOT HAD IT.** All of the above
  is a diagnosis from the code, not a sighting. If a line survives, it is
  somewhere else — the next most likely candidate is the SHALLOW halo's own
  edge where `#43859e` meets sand — and this entry should be corrected to say
  so rather than the fix being piled on.
- **Mob sizing is banded by threat, deliberately not multiplied.** A flat
  multiplier moves every silhouette and tells a player nothing new. Each
  creature's bump comes from its own `hp x dmg` in `MOBS`: **+4% common,
  +8% uncommon, +20% dangerous, +28% boss** — so Goblin goes 1.44 -> 1.50 while
  Troll goes 1.94 -> 2.33 and the Elder Drake 3.40 -> 4.35, and the gap between
  the smallest and largest thing in the world gets **wider**, not preserved.
  The four fight-to-tame beasts and the Salamander King are in it too, since
  each has a hostile form drawn from the same branch; the purely passive pets
  are not, because they carry no threat for a threat hierarchy to rank.
- **⚠️ `MOB_TALL` is a PIXEL offset and nothing scales it, which is a trap
  this build walked into and had to measure its way out of.** The "!" tell and
  the HP bar draw at `sy - 20 - MOB_TALL`, so a body that grows without it
  ends up wearing its own tell — and the v13 fairness rule is on the
  must-not-regress list. Every value is its old hand-tuned one scaled by the
  factor its creature moved by, applied to the WHOLE offset `20 + tall` rather
  than to `tall` alone (the 20 does not scale either). Troll is the proof: it
  painted exactly 42px above its baseline at `MOB_K` 1.94 and its "!" landed at
  exactly 42, so that value was tuned to the body, and 31 puts it back at 51
  against a body now painting 50.4.
- **Two `MOB_TALL` entries are not scaled, and both are real finds.**
  `sea_serpent` 15 -> **78**, taking v21's own written note ("the one number
  here most worth checking against a screenshot"). Measured, it was never
  close: the body paints **107.6px** above the baseline and the bar was drawn
  at 35 — across the middle coil rather than above the reared head. And
  `elder_drake` gets its **first entry ever**: it shipped in v30 at `MOB_K`
  3.40 with no entry at all, so the largest creature in the world has always
  drawn its tell 30px inside its own chest. 46 puts it at 66 against a 64.4px
  body. Both are the largest visual corrections in this version and both want
  a screenshot.
- **The FAST TRAVEL panel gained a second tab and not one new component
  style.** The strip is the v23 settings card's own `.set-tabs` / `.set-tab` /
  `.set-sec` classes, reused verbatim — they were always global class rules,
  never scoped to `#settingsCard` — and the rows are the `.craft-row`
  treatment the PLACES tab already uses. That is the fourth version running
  (v33, v35, v39, this) that has added a panel without inventing a component.
- **Player rows are BUILT, not interpolated.** Every other list in this file
  is made of names the game chose; this one is made of names other players
  typed. They go in through `textContent`, where markup in a username is text
  and can never be markup, and `run4` proves it with a real `<img src=x
  onerror=...>` username.
- **⚠️ The Dark Wraith is the one creature whose size deliberately does not
  follow its threat, and that is now pinned rather than left to be "fixed".**
  It is the file's only ranged mob — v18 pushed its `atkRange` to 4.5 so it
  never closes — and its danger is the distance, not its mass. It has read
  smaller than a Goblin since v18 and must keep doing so; an incorporeal
  spectre the size of a Troll would be a different creature. `run4` asserts
  the size/threat ordering over every other mob AND asserts this exception
  explicitly, so a future pass cannot quietly "correct" it.
- **Noted, no action taken (pre-existing, outside this build):** the locked
  palette in this skill gives Deep water as `#2c5a72 / #295570`; the file has
  `#2c5a72 / #2b5870`. One alt-shade drifted at some point, it is a difference
  of three in one channel, and nothing this version touches goes near it —
  flagged here rather than silently "fixed" in either direction.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus three things it asked to be
confirmed that turned out not to be true. All shipped through the full gate
(parse clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4` **842/842 with
zero FAIL**, `run5` 1,144 coverage draws clean, 63/63 grep checks including
the preservation half) — refinements to consider, not unfinished work.

1. **⚠️ PART C's teleport is gated on owning the Unicorn Elder, and the spec
   does not say either way.** The M panel is that companion's own bible-granted
   ability ("fast travel across the entire world") and every row in it is
   already refused without one; an ungated tab inside a card that says "You
   have no way of travelling like this" would be two different rules in one
   place. The alternative reading — that player-travel is a new ability every
   player has — is a real design change (a free short-range teleport for
   everyone, in a world whose whole pitch is that it is vast), so the
   conservative reading won. **It is one condition in `travelToPlayer()` to
   revert.** This is the single most likely call here to want changed.
2. **The landing spot is refused rather than clamped when a target is deep
   inside a protected zone.** PART C says landing near someone inside a Safe
   Zone or the Colosseum "should not teleport you inside it without meeting
   its own normal entry conditions" — and the normal entry condition for both
   is walking across the boundary, since neither has any other. So the search
   skips every tile inside either zone, and if the whole 3-5 ring is inside
   one, the travel is refused with a message rather than dropping you at some
   arbitrary nearest-legal tile a long way off. Travelling OUT of a zone is
   never blocked; that direction was never the protected one.
3. **The 60s cooldown is on player-travel only, not shared with the landmark
   list.** The spec attaches it to this mechanic and names its reason —
   combat positioning — and the six landmarks are fixed public points nobody
   fights over. Two lines to merge them if the intent was one global cooldown.
4. **⚠️ PART D asked me to confirm the cave counts scale with the larger area.
   They did not, and the gap was 20%.** `INTERIOR_AREA_K` is grid over grid,
   and the grid is not what a player walks. Measured across sixteen real
   interiors on the harness seed: a 26x26 grid yields **201-449 floor tiles,
   mean 297.9**, and a 50x50 yields **1,130-1,718, mean 1,368.9** — real
   walkable area grew **4.60x** against a factor of **3.70x**, because the
   two-tile wall border is 28% of a 26x26 grid and only 15% of a 50x50 one,
   and the connectivity pass carves more corridors out of the bigger one. So
   every count keyed to the grid came out **20% sparser per floor tile** than
   v29/v30 tuned: bigger AND emptier, the exact failure PART D names. The four
   content counts are now keyed to each interior's OWN floor count against the
   measured 26x26 mean (`INTERIOR_FLOOR_26 = 298`, a tunable), which restores
   the density exactly — **1.41 -> 1.42 nodes, 1.74 -> 1.74 ore, 1.01 -> 1.00
   hostiles per 100 floor tiles** — and makes an unusually open cave get
   proportionally more in it instead of coming out hollow. The connectivity
   passes and the free-standing pillars are placed against the GRID and keep
   `INTERIOR_AREA_K` unchanged.
5. **⚠️ The v30 ore veins were never exported to any harness, so "confirm the
   ore vein count scales" was not a thing that could be checked from outside.**
   `debugSpaceInfo()` exported `nodes`, `wilds` and `mobs` and simply not
   `ore`, which is why 2b's own PART C could assert the essence nodes and only
   trust the ore. Added, same copy-out shape as `nodes`, along with the real
   `floorTiles` count the new density is keyed to — and `run4` now has an
   exact ore window and a six-interior density gate that prints its numbers.
6. **`BAZAAR_RING` and `BAZAAR_STALLS` became named constants rather than
   staying inline literals.** They were `3.4` and a `< 6` loop bound inside
   `drawBazaarEntity`; a gate cannot read a literal, and PART B's proof is
   specifically that the footprint grew. Both are now beside `BAZAAR_R` where
   the three numbers that have to move together are visible together.
7. **⚠️ `run4`'s comment-stripper sanity check moved 0.6 -> 0.5, and this is a
   correction to a proxy rather than a relaxed gate.** It exists to catch a
   stripper that ate the whole file; what it actually caught was this repo's
   comment density crossing 40% of the script, which landed the ratio on
   exactly **0.600** and failed a check about the STRIPPER for reasons with
   nothing to do with it — taking the four `bakeTerrain` gates that depend on
   it down with it. The real test is structural, so it is now **four** probes
   spread across the file instead of two.
8. **`run4`'s two interior node-count windows were recomputed, not relaxed.**
   Both were derived from `INTERIOR_N` and are now derived from the
   interior's own `floorTiles` against the same 298 the game uses, so they
   still cannot drift from the game's own factor and are still exact windows.
   A third, matching window was added for the ore.
9. **PART F's fix is one line, and the gate for it is behavioural rather than
   a grep.** `enterDeath()` now calls `refreshPanels()`. The spec's diagnosis
   was exactly right — `dropAllItems()` was never the bug — so `run4` puts a
   real pack on the player, **opens the Inventory panel**, kills them through
   the real `enterDeath()` path, and asserts both halves: the data is gone AND
   the open panel repainted. The open panel is the whole condition the report
   was describing.
10. **`run5` gained a Tuning/Polish sweep, and the sand half of it is the
    reason.** The ground-biome sweep draws the FIRST `SAND` tile it finds,
    which need not have water beside it — so neither the new sand cliff face
    nor the softened wet band was guaranteed a run, and the coverage would
    have passed while testing none of it. It now finds a genuine waterline
    tile and draws it with both downhill sides, plus a dry inland one, plus
    the widened Bazaar, plus **all twelve resized creatures through the real
    `drawMob` path in 192 state combinations** (four states x winding x hurt).
    945 -> **1,144** coverage draws. `RESIZED` is the list to extend when a
    mob is added; no species, mob, weapon kind or class was added this
    version, so the existing `*_LIST` arrays needed nothing.
11. **`debugScaleInfo()` is a new hook, for the same reason every hook here
    exists.** `SPECIES_K`, `MOB_K`, `MOB_TALL` and `WEAPONS` are top-level
    `const`s that never land on `window`, so PARTs A, G and H could otherwise
    only be checked by grepping the source for a literal — and a literal proves
    a line was typed, never that the relationship between two creatures holds.
    Copies. `debugTravelInfo()` / `debugSetTravel()` are its PART C twins.
12. **Three canvas hues invented for the Bazaar's extra stalls** (`#3cb8a8`,
    `#c84a7a`, `#7ac83c`). Nine stalls sharing six colours would have read as
    a repeat. Checked against every biome, tier and class colour in the file;
    none is reused, and they sit in the same bright-canvas language the
    original six do.
13. **The push to `main` that the README's step 8 invites was deliberately not
    attempted.** This session is instructed to develop and push only on its
    designated branch. The README calls a blocked push to `main` a
    nice-to-have and explicitly not a failure, so the build lands on the
    branch as usual and a human can sync it. Same call 2b made.

### 2026-08-21 (Expansion 2b — the real scale-up, N 320 -> 1000)

The world Expansion 2a was the prerequisite for. `N` 320 -> 1000 is **9.77x
the area** — 102,400 tiles become 1,000,000 — and cave interiors go 26x26 ->
50x50. Not one biome colour, rarity threshold, noise wavelength or drawing
decision was touched; every number that moved is a DISTANCE, scaled by the
one ratio 1000/320 = 3.125.

- **This is the version 2a made survivable, and the proof is a number that
  did not move.** The old bake at N=1000 would have been a ~3.8 GB offscreen
  canvas painted at every login. There is no bake, so per-frame cost follows
  the viewport and nothing else: **2,009 tiles at 1024x768**, against 1,985
  before the scale-up, and the whole 24-tile difference is a bug fix
  (`GROUND_UP`, below) rather than the ten-fold world. The frame scans a
  viewport, not `N*N`, and `run4` pins that as a ratio as well as a count.
- **The volcano, the mountain and the snow line all keep their silhouettes,
  because every radius that draws them scaled together** — cone 36 -> 113,
  lava core 10 -> 31, the PEAK->ROCK buffer 56 -> 175, and `elevRaw`'s two
  distance divisors 160 -> 500 and 48 -> 150. The landmark is the same
  proportion of the world it always was, which is what the World Expansion
  entry below spent a whole failed night learning.
- **⚠️ The spec's reused constant list was NOT complete at this ratio, and
  the two things it missed were both visible.** It was proved complete at
  240 -> 320 and reused on that authority; PART E's own "confirm all
  landmarks place without overlap at the new distances" gate is what caught
  it. Both misses are the same shape — a distance from a fixed point that
  the list does not name — and both are now scaled by the same 3.125x:
  - **`MOUNT` had to clear `VOLCANO` by only 78 tiles against a no-snow
    buffer that had just scaled to 175.** The mountain landed 137.6 from the
    volcano and came out bare ROCK: PEAK fell from 2.12% of the map to 0.61%
    and **none of the remainder was on the mountain**. That is the
    2026-07-11 "snow flush against volcanic rock" fix running in reverse,
    and it is on the must-not-regress list. Now 244, and the mountain is
    513.8 clear with snow back at 1.93%.
  - **The Elder Drake vanished from the world entirely.** Its hand-placement
    sweeps a ring 3..26 tiles from the volcano centre looking for VOLROCK;
    once the lava core scaled to 31, every tile that ring could reach was
    lava, the search returned `null`, and the bible's only boss-tier
    creature simply was not there. Ring is 9..81 now — inside the core where
    3 was, inside the cone where 26 was.
  - The same class of miss was corrected in the other four separations
    (Bazaar 40 -> 125, Ancient 30 -> 94, Colosseum 34 -> 106, Dragon Elder
    Altar 24 -> 75) before it could bite. At 40 the Grand Bazaar could have
    been raised on volcanic rock; at 34 the Colosseum could have been in the
    lava core.
- **⚠️ A real Expansion 2a bug, latent until this scale made it fire:
  `GROUND_UP` was derived from `3 * HZ` and terrain reaches height 4.**
  Its own comment said "the tallest terrain (h=3)", but `rawHeight()`'s peak
  branch is `2 + Math.round(valueNoise(...) * 2)` — that is v8's "peak height
  now varies 2-4 levels", and it genuinely returns 4. A height-4 PEAK with
  full jitter stands 73px tall and 80 could not cover it plus its snow spike,
  so such a tile sitting just past the bottom edge was culled while its spike
  still belonged on screen. **That is a peak popping into view as you walk
  south**, and the same arithmetic was short at N=320 — no tested camera had
  ever stood over the case. `4 * HZ + 9 + 15 + 8`. Cost: 24 tiles a frame.
- **⚠️ The Storm Dragon became completely untameable, and v22's own written
  fix is now taken.** Its only biome is `B.PEAK`, which is in `BLOCKED`, so
  it must be tamed from a walkable neighbour — v22 shipped knowing one of the
  three could land out of reach and wrote down the remedy rather than taking
  it ("a walkable-adjacency filter on the spawn search"). Snow massifs grew
  from 2,174 tiles to 19,224, so a random PEAK tile is now usually deep
  inside one: **all three dragons came out unreachable, two with no standable
  tile within five tiles in any direction.** `reachOnFoot` is opted into by
  exactly one species, the same way `mountainRuinOnly` is, so no other
  spawn search shifts under it. 0/3 -> **3/3 tameable**, better than the 2/3
  this seed managed at N=320. Griffin is also PEAK-only and deliberately does
  NOT carry the flag: it is a mob with an 8-tile aggro radius, so it comes
  down off the peak to you. A wild wanders 0.9 tiles from home and never will.
- **Cave interiors are genuinely bigger and genuinely as full.** 676 tiles ->
  2,500; measured floor area per interior 201-430 -> **1,130-1,594**. Every
  count inside is multiplied by one factor, `INTERIOR_AREA_K`, written as
  `(INTERIOR_N * INTERIOR_N) / (26 * 26)` rather than as a number so the next
  change to the grid carries its own density: essence/void nodes 3-5 -> 11-18,
  ore veins 4-7 -> 15-26, hostiles 3 -> 11 in a cave and 2 -> 7 in a Hollow,
  free-standing pillars 14 -> 52. The per-cave density a player actually
  walks through is unchanged; there is just 3.7x more cave to walk.
- **Connectivity did not regress, but only because the pass count scales
  too.** The overhaul's guarantee is that every floor tile is reachable from
  the arrival point, and the loop that delivers it joins the largest orphaned
  region once per pass — six passes over a 3.7x grid left **one sealed-off
  tile in three of sixteen real interiors**, against zero at 26x26. The cap
  is `6 * INTERIOR_AREA_K` now and breaks the instant nothing is orphaned, so
  a connected cave pays nothing for it. Back to zero, and `run4` now walks six
  real interiors and hard-fails on a single unreachable tile.
- **⚠️ The ocean outgrew the diver, and that is the spec's own decision
  showing through.** `BREATH_MAX` is on PART B's explicit do-NOT-scale list
  beside the other player-interaction distances, so the sea got 3.125x wider
  and one tank of air did not. v21's bar was EVERY Underwater Cave pocket
  within one tank; at N=1000 there are **205 pockets instead of 21**, and
  **175 of them (88.5% of the biome by area)** are within the 138-tile budget,
  with the worst at 334. The Hollow is 115/131 and 90.9%. The biome is not
  lost — the largest pocket in the world, 1,663 tiles, sits directly on the
  shore — but there is now open sea you cannot cross, and the count is
  printed by `run4` on every run so it can never go quiet. Same treatment
  v22 gave the out-of-reach Storm Dragon and v39 the Unicorn Elder.
- **Room for fifty players, measured rather than assumed.** 438,812 walkable
  land tiles, 43.9% of the map: **8,776 tiles each at 50 concurrent, 93.7
  tiles of mean spacing, and 221 screenfuls of land** at the viewport the
  ground pass actually draws. Six Ruins sit at least 166.7 apart and four
  Safe Zones at least 235.1, on every seed swept.
- **A latent interior bug fixed in passing, because the count change lands on
  its line:** `mkInteriorMob` built its id as `spaceId + ":" + kind`, so both
  trolls in a cave carried the identical id and a peer's damage or death
  broadcast (`mobs.find(x => x.id === p.id)`) could only ever resolve to the
  first of them. Rare enough to miss at two; at seven it would have been the
  normal case. The index is folded in.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, or where following its reused
constant list literally would have shipped something broken. All shipped
through the full gate (parse clean, `run3` `CAUGHT ERROR: none`, `run4`
**771/771 with zero FAIL**, `run5` 945 coverage draws clean with all 19 ground
biomes drawn, 63/63 grep checks) plus a genuine six-seed sweep and a
like-for-like sweep of the pre-change build on the same seeds — refinements to
consider, not unfinished work.

1. **⚠️ Six constants were scaled that PART B's list does not name.** The
   spec's heading is "every constant relative to a fixed point, scaled by
   3.125x" and offers the list as the enumeration of those; the five landmark
   separations and the Elder Drake's search ring are constants relative to a
   fixed point that the enumeration misses. Applying the stated RULE to them
   is following the spec, and every value is `old * 3.125` rounded with no
   design freedom in it — the same call v19 made under "Part B's explicit
   catch-all". The alternative was knowingly shipping a snowless mountain and
   a world with no boss in it, which is precisely the failure the World
   Expansion's own RED report is about. This is the single most important
   thing to check on this build.
2. **`MOUNTAIN_RUIN_ELEV` 0.72 -> 0.66, taking the remedy the constant's own
   comment already names.** The threshold did not need scaling — `elevRaw` is
   a 0..1 field at any `N` — but the pool it is applied to moved: ruins are
   drawn from tiles 150 in from the edge and clear of spawn/volcano/mount, and
   at N=1000 that pool is genuinely lower-lying (elevRaw >= 0.72 covers 19.90%
   of it at N=320 and 13.31% at N=1000). Held at 0.72 the six ruins of the
   harness seed topped out at 0.6666 and **none** qualified — Crystal Golem
   unreachable, exactly the case the comment was written for. Measured across
   twelve seeds by each world's highest ruin: N=320 @ 0.72 gives a mountain
   ruin on 7/12; N=1000 gives 4/12 @ 0.72, 6/12 @ 0.69, **9/12 @ 0.66**.
   0.66 beat the share-preserving 0.69 because 0.69 still leaves the harness
   seed at zero, and beat 0.64 because 0.64 buys no extra seeds while tagging
   two or three ruins per world instead of one. It sits at the eligible pool's
   own p75, so "meaningfully elevated" still means something, and nowhere near
   demanding snow. **⚠️ It clears the harness seed by only 0.0066** — that
   seed is deterministic so it cannot drift on its own, but it is the number
   to re-derive if worldgen moves again.
3. **The interior Sea Serpent count scales; the interior DRAGON does not.**
   PART C says node/mob/ore counts scale, and the Sea Serpent is a mob — one
   of them in a 2,500-tile cave is a creature you can walk a whole interior
   without meeting, so four across that area is the density v29 actually
   tuned. The Water/Shadow Dragon is a WILD, is not in PART C's list, and
   v29 made it a deliberate singleton ("matches how rare and dangerous
   finding one should feel"); multiplying it by 3.7 would change pet rarity,
   which is a design decision and not a density one. One per interior, as
   before.
4. **Free-standing pillars scale too, though PART C names only node/mob/ore.**
   They are the thing that stops a big chamber reading as an empty field, and
   14 of them across 3.7x the floor is visibly sparser. Same factor, same
   line of reasoning; a one-word revert if the sparser cave was wanted.
5. **⚠️ `run4`'s dive-reachability bar is RESTATED, and it is the one gate
   here that is genuinely weaker than before.** "Every pocket within one
   tank" was reachable at N=320 and is arithmetically impossible at N=1000
   with `BREATH_MAX` on the spec's do-not-scale list — every lever that could
   prevent it (breath, the pocket noise wavelength, the rarity threshold) is
   explicitly locked by the spec. It is now three assertions instead of one —
   at least 80% of pockets, at least 80% of the biome by AREA, and the single
   largest pocket in the world must be reachable — plus a printed count of
   what falls outside. Real margins today are 85%/88.5% and 88%/90.9%. If
   the intent was that a diver can reach anywhere, the fix is a real design
   change (scale breath, or keep pockets off the deep ocean) and it belongs
   in a spec, not here.
6. **`run4`'s "Golem/Bandit spawns near multiple Ruin clusters" is retargeted
   rather than forced.** It was always a coin flip and is now a losing one:
   three Golems drawn independently across six clusters land in two or more
   only ~72% of the time, and this seed happened to win at N=320 and lose at
   N=1000 (20260821 spreads them across two clusters, 777777 across three —
   nothing in the placement code changed). Bandits are worse; they draw from
   PLAINS as well as RUINB, and RUINB is ~4% of that pool at BOTH scales, so
   barely one of the nine ever stands in a ruin at all. What is pinned now is
   deterministic and is what would really be broken if the carve or the search
   regressed: every Golem is inside a real cluster, they are a population and
   not a pile, and the cluster spread is still printed on every run.
7. **Two `run4` test SPOTS were derived rather than left as literals**, both
   broken by `SAFE_RADIUS` 36 -> 113 and neither a game bug. The combat-music
   test took its hit at spawn + 60, which is now inside the safe zone where
   `applyDamage` correctly returns early. The v27 ability block picked the
   first clear ring it found, which now lands 0.8 tiles outside the boundary
   — so the ghost player it places 1.4 tiles inward sat INSIDE the zone and
   `dealHit` refused, which is the game working. It now requires the whole
   working area clear, since that block puts dummies 5.6 tiles out.
8. **`run4`'s snow-spike model was corrected, and it is a correction, not a
   relaxation.** The gate assumed a spike rises 15px above a tile's diamond
   TOP; the code draws `moveTo(spx, cy - sph)`, 15px above its CENTRE. The
   gate was 11px pessimistic, which matters because it is the thing sizing
   `GROUND_UP` — modelling the real geometry is what let the genuine `4 * HZ`
   bug be fixed at its true size instead of papered over with 27px of slack
   the frame would have paid for every tile.
9. **The three scale-bound `run4` pins were updated, not relaxed** — `N`
   320 -> 1000, `SAFE_RADIUS` 36 -> 113, Dark Forest 1,528 -> 12,687
   re-measured rather than derived (it is not a clean multiple; rare
   noise-threshold biomes are high-variance on any single seed, already
   documented below). The RUINB-per-cluster census window and the
   Golem-near-cluster radius now follow `RUIN_FOOT` instead of the v20
   literals, and the per-frame tile ceiling moved 2000 -> 2100 for the 24
   tiles the `GROUND_UP` fix costs, with the viewport-independent ratio gate
   unchanged at 1.35x. The two Expansion 2a pins that said "N is untouched at
   320" now say 1000: 2a's job was to change nothing, 2b's is to change
   exactly this, and what they still prove is that the ground pass reads
   whatever `N` is rather than carrying a baked assumption.
10. **`run4` gained an interior-connectivity gate, which PART E asks for and
    nothing previously covered.** It walks six real interiors from six
    different cave entrances at least 120 tiles apart, flood-fills from the
    real exit tile, and hard-fails on a single unreachable floor tile — plus
    asserts the smallest interior has more floor than the LARGEST 26x26 one
    ever produced (430), so "genuinely bigger" is pinned rather than claimed.
11. **Nothing was added to `run5`'s coverage lists because nothing new was
    added to the game** — no species, mob, weapon kind or class this version.
    Coverage moved 949 -> 945 draws purely because the roster a single seed
    happens to spawn shifted; all 19 ground biomes still draw through
    `drawGroundTile`, which is the assertion that matters.
12. **⚠️ The Ancient Forge still stands inside the volcano cone, and that is
    unchanged behaviour, not a new overlap.** It places 91 tiles from the
    volcano centre inside a 113-tile cone — exactly the ratio it had at
    N=320 (29 inside 36). It is the only place dragonsteel can be smelted and
    dragonsteel comes from the volcano, so this is the design working; it is
    called out because a naive footprint check flags it and the next person
    to run one should not think it new.
13. **The push to `main` that step 8 invites was deliberately not attempted.**
    This session is instructed to develop and push only on its designated
    branch. The README calls a blocked push to `main` a nice-to-have and
    explicitly not a failure, so the build lands on the branch as usual and a
    human can sync it.

### 2026-08-21 (Expansion 2a — viewport-based ground rendering)

The single pre-baked full-map terrain canvas is gone. Ground tiles are drawn
per frame, visible ones only. **Nothing about the world changed** — no biome,
no colour, no constant, no `N`, no landmark, not one drawing decision. This is
a rendering-technique swap and the whole point of it is that you cannot tell.
It is the prerequisite that makes the real ~1000 scale-up (2b) safe, not the
scale-up itself.

- **What actually left the file: a 14124x7174px offscreen canvas — 101 Mpx,
  387 MB — and a 102,400-tile paint at every login.** That is the thing the
  World Expansion entry above flagged when it scaled to 320 instead of 480:
  "canvas memory scales with N^2". It no longer does. A frame now draws
  **1,985 tiles at 1024x768**, and the count follows the viewport, not the
  world. At N=1000 the bake would have been ~3.8 GB; the per-frame count would
  be exactly what it is today.
- **`drawGroundTile()` is `bakeTerrain()`'s own loop body, moved — not
  rewritten.** 441 lines carried across with only their indentation changed,
  verified by diffing the moved body back against the pre-change file: **the
  only content difference in the whole move is the two lines that turned a
  tile into bake-canvas coordinates.** Cliff faces reading `heightAt(tx,ty+1)`
  / `heightAt(tx+1,ty)`, jittered PEAK tops, the N-relative world-edge DEEP
  darkening, the three per-biome cliff-face colourings (VOLROCK/LAVA, CALDERA,
  UNDERCAVE), and every ground treatment from v8's sand and snow spikes to
  v22's caldera crust are all still exactly the code that drew them.
- **The two coordinate lines are a cancellation, not a re-derivation.** The
  bake wrote at `isoX(wx,wy) + bakeOX` and the sheet was then blitted at
  `w/2 - isoX(cam) - bakeOX`. Compose the two and the bake origin cancels
  identically, leaving `worldToScreen(tx + 0.5, ty + 0.5, zTop)`. That is why
  this is a move rather than a port: the pixel was always this pixel.
- **Draw ORDER is the load-bearing part, and it is unchanged.** The bake swept
  diagonally, back-to-front by `tx + ty`, because a tile's cliff faces hang
  DOWN over its southern and eastern neighbours — the frame loop sweeps the
  same diagonals over its own rectangle. Row-major would have put those faces
  under tiles that used to paint over them, which would have read as broken
  elevation, not as a subtle ordering bug. It is pinned by a gate.
- **The viewport bounds are the entity pass's own four-corner
  `screenToWorld()` block, moved up the function so both passes share it** —
  the spec was explicit that there must not be a second bounds system, and
  there isn't. The ground reads those bounds plus `GROUND_MARGIN`.
- **⚠️ The one real difference you could see, and it is an improvement.** The
  old frame blitted a bitmap at a fractional offset, so the entire ground was
  bilinearly resampled every frame and swam very slightly as the camera moved.
  Drawn directly, the same geometry lands crisp. Identical shapes, identical
  colours, sharper edges. If the ground looks *different* rather than
  *cleaner*, that is worth a screenshot — it is the only channel by which this
  version could have changed the look at all.
- **⚠️ Real-browser frame cost is the thing this build could not measure.**
  The harnesses stub the canvas, so they count calls and never rasterise. What
  is measured: the pass issues **5,900–9,100 fill/stroke ops per frame** at
  1024x768 depending on biome (mountains and caldera are the expensive end,
  open water the cheap end), roughly 1.1–1.7 painted shapes per tile. That is
  a real number to hold a real frame-time reading against, and getting one is
  the single most useful thing to do before 2b.
- **⚠️ The tile count follows the viewport, so the ~2000 ceiling is a
  1024x768 ceiling.** About 4,300 tiles fit a 1920x1080 screen and the pass
  draws ~20% more than fit, so a full-screen desktop is nearer **5,200 tiles
  and ~24,000 paint ops per frame**. Nothing is wrong with that, but it is
  where the per-frame cost actually lives, and it is why the assertion has a
  viewport-independent half beside the flat number.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent or where following it literally
would have shipped something weaker. All shipped through the full gate (parse
clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4` **761/761 with zero
FAIL**, `run5` 949 coverage draws clean, 46/46 grep checks) plus the
old-versus-new comparison below — refinements to consider, not unfinished
work.

1. **A per-tile screen cull was added, which the spec did not ask for, because
   without it PART B's own number is unreachable.** The corner bounds are the
   bounding box of a diamond, so a little over half of that rectangle is off
   screen at any size: at 1024x768 the rectangle holds **5,250 tiles and only
   1,985 are on screen**. Drawing the rectangle would have meant 2.6x the
   per-tile cost for nothing and blown straight past the spec's own ~2000
   ceiling. The cull is the same `worldToScreen` arithmetic the tile was about
   to do anyway, tested before any drawing — not a second bounds system.
2. **`GROUND_UP` = `3*HZ + 9 + 15 + 8` and `GROUND_DOWN` = `IH2 + HZ + 8`,
   written as their derivation rather than as numbers.** UP is the tallest
   terrain plus the PEAK jitter plus the tallest snow spike; DOWN is half a
   tile plus one full height step, which is the deepest a cliff face can hang.
   The `+ 8` on each is slack. Both are proved rather than trusted: a `run4`
   gate walks a wide window of real tiles, computes each one's true painted
   extent from its own height and its south/east neighbours', and fails if any
   tile the cull skipped would have painted inside the canvas.
3. **`GROUND_MARGIN` = 3, the spec's own proposal, kept — and it is
   comfortable rather than lucky.** Worked through: a tile can paint about 72px
   above its own baseline, which is 6.5 tile-units, and 3 on top of the entity
   pass's existing corner margins buys ten. Measured across seven camera
   positions and a twelve-step pan, zero tiles dropped.
4. **The peak-jitter cache the spec offered as an option was declined, with a
   measurement.** `hash2` is six integer ops: **20.8 ns/call**. The same value
   through a `Map` keyed by `"tx,ty"` is **401.6 ns/call** — string
   concatenation and a hash lookup to avoid six integer ops. Caching it would
   have been **19x slower** than recomputing. It also turns out barely to
   matter either way: across a real frame the ground code averages well under
   one `hash2` per tile, because most tiles are flat water or grass and never
   enter a branch that calls it. `biomeAt`/`heightAt` were already cached on
   integer keys and needed nothing.
5. **The ground is still drawn inside a cave interior, where it cannot be
   seen.** The pre-change frame blitted the world ground unconditionally and
   then painted the interior over it, so skipping it would have been a visible
   change — the thing PART C forbids — rather than a saving. Left exactly as it
   was, and flagged here as the one obvious optimisation this version
   deliberately did not take.
6. **The visual-equivalence proof is a build-time comparison, not a shipped
   harness, because it needs the pre-change file.** It booted both builds on
   the same stub world, confirmed they generate the identical world (zero
   biome and zero height mismatches), then at **nine fixed camera positions**
   — spawn, coast, mountain, volcano, forest, dark forest, ruins, and the
   volcano and mountain centres — recorded every ground draw call from both
   and compared them argument for argument, transforming the old stream by the
   blit offset that frame would have used. **17,853 tiles, 203,433 draw ops,
   zero mismatches, zero visible tiles lost.** What is pinned permanently in
   `run4` is everything still checkable from the shipped file alone.
7. **`run4`'s "the bake is gone" gate greps the script with its COMMENTS
   STRIPPED.** The new code explains itself by naming what it replaced, so a
   blunt grep for `bakeTerrain` would fail on its own documentation. What
   matters is that no executable reference survives, and there are four of
   those gates — one per removed identifier — plus a sanity check on the
   stripper itself so it cannot pass by accident.
8. **`run5`'s biome-ground coverage had to be rebuilt, and this is the change
   most worth knowing about.** Since v18 it counted tiles of a biome and took
   a non-zero count as proof that biome's ground branch had drawn — sound only
   because the bake painted every tile of the map at boot. With the bake gone,
   a boot at spawn touches no cave, no hollow and no caldera anywhere, so
   counting alone would have **quietly become a weaker test that still
   passed** — the exact failure mode v22 caught in the underwater BFS. The
   counts stay (they are still the reachability check they always were) and
   all **19 ground biomes are now drawn for real through `drawGroundTile`**,
   each with its two uphill neighbours so the south and east cliff-face
   branches get a run at a real height step. `GROUND_BIOMES` is the list to
   extend when a biome gains its own ground treatment. 892 -> **949** draws.
9. **The spec says `terrainBake`/`bakeOX`/`bakeOY` are "used in exactly 13
   places"; the real count is 17 occurrences on 16 lines.** The surface area
   it describes is right — five regions: the declarations, the definition, two
   call sites (login and the v39 world reset) and the one blit — so this is a
   counting difference, not a missed call site, and every one of the 17 is
   accounted for. Noted rather than silently corrected, since the spec offered
   the number as evidence it had checked.
10. **The ground stats hang off `debugWorldInfo()` as one `ground` field
    rather than becoming a new `debugGroundInfo()` hook.** `groundStats` and
    the three constants are top-level, so a harness has no other way to see
    them; but this is world-shaped information and `debugWorldInfo` is where
    the biome ids, the landmark positions and the placement constants already
    live. The pass also records the camera and viewport it ran at, so a gate
    recomputes the same screen positions instead of assuming them.

### World Expansion — N 240 -> 320, built after a genuine RED

The overnight attempt correctly stopped: its "complete list" of constants
relative to a fixed point missed the volcano cone radius, lava core,
PEAK->ROCK buffer, elevRaw's distance terms, and the ruin/zone exclusion
radii near Volcano/Mount — leaving Sunforge Caldera and Crystal Golem
unreachable. Rebuilt with the real complete list, scaled N to 320 instead
of the original 480 target: bakeTerrain() pre-renders the whole map into
one canvas, and canvas memory scales with N^2 — 480 would have meant ~4x
memory, 320 keeps it to ~1.8x, a deliberate safety call once the real
cost was understood, not a retreat.

Two MORE real regressions found during verification, both latent bugs
exposed by the new landmark positions, not new bugs introduced by them:
- Safe Zone terrain-clearing excluded `BLOCKED.has(b)`, which includes
  PEAK — a zone near enough to Mount for its natural elevation to reach
  PEAK never got flattened to grass. Never triggered before because no
  zone had ever landed that close. Fixed to match the Spawn zone's own
  clearing, which already overrides everything unconditionally.
- Safe Zone placement never checked separation against the Bazaar,
  Ancient Forge, or Colosseum — they didn't exist when that loop was
  written (v20, landmarks added v37). A zone could always in principle
  have landed on the Bazaar's own protection; new positions finally
  triggered it on a real seed. Added the three missing checks.

Verified with a genuine six-seed sweep (worldSeed swapped, tileCache
cleared, placeLandmarks() re-run, not six calls to a no-op), same rigor
the original failure report used: Sunforge Caldera 3/6 -> 5/6 seeds,
Crystal-Golem-viable mountain ruins 0/6 -> 2/6 (baseline was 3/6 — a real
but honest partial gap, not a perfect match, worth knowing rather than
overclaiming). Full gauntlet 741/0.

### 2026-08-20 (v39 — the Elder trio, the Golden Orb, and the secret event)

The three Elder pets the bible has listed since the beginning, the Eternal
Tower's own Golden Orb, and the world-ending event none of it may ever
mention. This is the REVISED v39 spec: the previous attempt correctly failed
overnight on Golem Elder's offline base-guardian layer, and the revised spec
defers that behaviour explicitly — so this version's Golem Elder is a normal
fight-to-tame companion, same shape as Griffin, with no guardian or offline
logic anywhere in its code path (a proof gate greps for seven such
identifiers and fails on any of them).

- **The Elder read is one rule applied three times: same silhouette as the
  line it heads, re-cut in a different material.** That is the v25 Crystal
  Golem rule, and it is what lets "that is a Golem — but not one of those"
  land at distance with no label. Golem Elder is the Golem body, blocky and
  slab-headed, at `SPECIES_K` 2.10 against Golem's 1.85; Dragon Elder is
  `dragonV2` again with a fifth `DRAGON_PAL` entry, at 1.85 against the four
  dragons' 1.55; Unicorn Elder is the Unicorn's silhouette at 1.45 against
  1.30. Each is the largest of its own line, so scale alone says Elder.
- **`aura()` is finally doing the job it was written for.** The v18 helper's
  own comment says it was "built to be reused by Elder-tier content later" —
  it has sat unused outside the Dark Wraith since. All three Elders stand
  inside it, in warm gold, at a radius that scales with the body.
- **Gold was the one colour still free, and it now means exactly one thing
  on the ground.** Runic is cyan, dragonsteel violet, the tame ring pale
  green, the friendly pet bar gold but a BAR — a different shape entirely.
  A gold wash pooled under a creature is an Elder and nothing else.
- **Golem Elder carries gold seams where a young Golem has cracks, and NO
  moss.** Moss is the young Golem's signature (the v25 rule) and must not
  spread up the line. Its "elder" tell on the silhouette is a broken crown
  of three stone shards above the head slab — a young Golem's head is a bare
  slab, so the crown is the whole read.
- **The Dragon Elder is deliberately not a fifth hue.** Every other dragon
  is a colour (water/fire/storm/shadow); this one is a MATERIAL — dark
  bronze plate with gold in every place the others carry their element
  (ridge, horn, bone, claw). One new `dragonV2` variant branch beside the
  existing four: slow gold motes off the muzzle rather than fire's fast
  orange squares, because this one is not breathing at you, it is burning.
- **The Unicorn Elder's tell is the horn**: solid gold, longer than the
  Unicorn's, and carrying three heavy rings rather than the Unicorn's five
  faint spiral marks. The mane goes gold with it; the body stays pale.
- **The Dragon Elder Altar is the Beastmaster Shrine's stepped stone,
  inverted.** Same language deliberately — these are the two altars in the
  world you bring something to — but three courses of near-black basalt
  instead of two of pale grey, and an open gold CRADLE on top holding
  nothing. The empty cradle IS the composition: a shape that is obviously
  missing its object is the only clue the place gives. **It never lights up
  or animates for a player carrying the orb** — that would be a tooltip in
  another form.
- **The Golden Orb is hard-faceted, not a glow.** Four flat facets and a
  single white highlight square, hovering on a slow sine over the same Elder
  aura — so the object that wakes an Elder wears the same gold the three of
  them do. No gradient on the body itself.
- **The countdown is the `.hud` card again, and the only red one in the
  game.** It sits where the tutorial line sits (nothing else uses the top
  centre, and the two can never be up together). Read its two strings before
  ever touching them: `THE WORLD IS UNMAKING` and a number. It names no
  cause, no creature, no place and nothing reversible — a player who sees it
  learns only that the world has ten seconds left, and everything else has
  to be worked out from what they were doing when it started.
- **The FAST TRAVEL panel adds no new component styles** — the `.panel`
  card, `.craft-row` rows, one CSS line for its position, exactly as v33 and
  v35 managed. Its list is the six fixed landmarks and **never a base
  piece**, the same omission the v35 compass makes and for the same reason;
  a gate greps the whole section for `basePieces`/`baseIndex`.
- **⚠️ The Unicorn Elder can land somewhere you cannot reach.** Its tile is
  a flat draw over the entire map with no biome test, exactly as the spec
  and the bible demand ("no pattern or hint"), so measured over 200 seeds:
  97 walkable, 101 reachable only by diving, and **2 genuinely unreachable**
  on a peak or in lava. That is the rule working as written, not a bug —
  printed by `run4` on every run so the cost is never invisible, the same
  way v22 prints the Storm Dragon's unreachable third. If a walkability
  filter is ever wanted, it is a real design change: it would make the draw
  non-uniform, which is the thing the bible forbids.
- **⚠️ Nothing in the world marks where the Dragon Elder Altar is.** It is
  34 tiles from the Tower on a hashed angle, outside the safe zone, with no
  beacon and no compass row — found, not signposted, like every pocket biome
  since v17. The Tower is visible from anywhere and the altar is not, which
  means the orb can be carried a long time before its use is discovered.
  Deliberate, and the same standing note v22 and v38 both made.
- **⚠️ A creature drawn on a deep-water tile still looks like it is
  standing.** Nothing renders differently underwater (the open v21 note),
  and roughly half of all seeds put the Unicorn Elder out at sea — so this
  pre-existing gap is now much more likely to actually be seen.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent. All shipped through the full
gate (parse clean, `run2` and `run3` `CAUGHT ERROR: none`, `run4` **741/741
with zero FAIL**, `run5` 879 coverage draws clean, 80/80 grep checks) —
refinements to consider, not unfinished work.

1. **Every Elder is a singleton, but they are kept singular in two different
   ways.** The Golem Elder is a creature that has to be standing somewhere to
   be fought, so it respawns — on its own 12-hour timer (below). The Dragon
   Elder is a ritual, so the altar asks the `pets` table whether one already
   exists anywhere in the world before it stirs, and refuses without
   consuming the orb if so. The Unicorn Elder is one worldgen tile. The
   bible states "one exists in the entire world" only for the admin-only
   Duskfox Elder, so this reading comes from the trio's framing and from the
   reset clearing "all three Elder ownership flags".
2. **⚠️ A pre-existing bug fixed in passing, because the new code sits on the
   same lines: the Elder Drake's documented 6-hour respawn was never
   applied.** All three sites that set a respawn deadline used the flat
   `MOB_RESPAWN_MS`, and the killer broadcasts its own deadline — so the 6h
   value was only ever a fallback for a packet that never arrives that way.
   `mobRespawnMs(kind)` is now the single place any of it is decided.
   Adding a second long-timer creature to those lines meant either fixing
   this or knowingly copying it into a new expression; flagged rather than
   done silently, and it is a one-line revert if the drake was wanted
   farmable.
3. **`GOLEM_ELDER_RESPAWN_MS` = 12 real hours.** Unstated. Twice the drake's
   six, because taming one is permanent where killing the drake is not.
4. **Elder stats: 420hp/20dmg for the fight, and 120/16, 130/20, 90/12 as
   companions.** All unstated. The Golem Elder sits above Sea Serpent (the
   hardest ordinary mob) and well under the Elder Drake's 900. Dragon Elder
   is the strongest companion because the bible says exactly that; Unicorn
   Elder is deliberately NOT the best fighter — its value is the travel and
   the luck. Loot is runic_stone only: the bible names four dragonsteel
   sources and a Golem is not one of them.
5. **Tame base 0.15 for the two that can be attempted, and none at all for
   the Dragon Elder.** Elder is the tier above Epic's 0.20. The altar has no
   roll because the bible names none — the expedition IS the attempt, and a
   15% roll on a once-per-48-hours item would be a different design.
6. **"Deepest ruins" is the furthest-from-centre RUINB tile, taken across
   every cluster** — one tile in the world. That is the spec's own
   instruction ("gate to the furthest-from-center tile within RUINB"),
   resolved to a single global maximum rather than one per cluster, since
   three Elders and three ownership flags only make sense as singletons.
7. **`UNICORN_ELDER_LUCK` = 0.25, added to the presence roll.** The spec
   says "a passive multiplier ... same shape as `bloodMoonActive()`'s boost",
   and that boost is a flat ADDITION — shape won over the word "multiplier".
   Deliberately a shade under the Blood Moon's 0.30 so the world event still
   reads as the bigger night.
8. **⚠️ `loginPlayer()` and `loadPets()` now run BEFORE worldgen.** The
   presence roll happens exactly once, inside `buildFeatureList()`, and the
   roster was loaded three calls later — so the luck buff could never have
   done anything. Both functions were re-checked for any dependency on
   worldgen output and neither has one. This is the only ordering change in
   the file, and a gate pins it.
9. **Fast travel is a 16th keybind, `M`.** Deliberately not `T`: v23's own
   rebinding gate moves `up` onto T to prove a rebind takes, and a default
   sitting there would fail a test that is testing something else entirely.
   The three count assertions were **updated, not relaxed** — 15 → 16
   bindable actions, 16 labelled rows, and the default table now names all
   sixteen — so a future pass cannot lose the binding without failing.
10. **A remote player's combat state is one new `cb` flag on the move
    broadcast.** The trigger's second condition is "both show
    `combatMusicUntil > now`", and that value is per-client — so each Elder's
    combat is its OWNER's, computed on their own machine and carried beside
    `pe`/`mo`/`sp`/`cs` on the one existing channel. No new channel, no new
    table, no new authority.
11. **A `world_reset_pending` arriving over the channel starts the countdown
    but NEVER arms execution.** The spec asks for two keys; taken literally,
    an admin who merely received a forged packet would have both. The arming
    flag is only ever set by a client that watched the four conditions hold
    itself, and a gate greps the receive handler to prove it never touches
    that flag.
12. **The reset regenerates the world in place rather than reloading the
    page.** A new seed means everything downstream of it has to be rebuilt,
    which is precisely what boot already does — so it clears the caches and
    re-runs `placeLandmarks` / `buildFeatureList` / `bakeTerrain`. A
    `location.reload()` would be untestable in the harness and would lose
    the player's session for no gain.
13. **`mined_nodes` and `ground_items` are NOT cleared by the reset.** The
    spec names `base_pieces` and the three Elder flags; going further is a
    destructive change nobody asked for. The cost is a handful of stale
    tile keys in the new world, and it is worth revisiting alongside
    whatever else "all progress wiped" should eventually mean.
14. **The `players.role` column is read, never written, and an absent column
    reads as "player".** That is the safe direction for the one thing it
    gates: degrading means nobody can execute a reset, never that everybody
    can. **No SQL update is required for this version** — the game is fully
    playable without the column, and only an admin-executed world reset is
    unavailable until someone adds it (`alter table players add column role
    text default 'player';`).
15. **Two harness changes, both allow-listed rather than global.** `pets`
    joined `run4`'s recording-insert list (with `.single()` unwrapping)
    because the Dragon Elder is minted by an insert and the plain stub never
    lands one; and `channel.send()` now records into an array, because
    "broadcast it ONCE" is a real requirement with no other way to observe
    it. Both are additive — nothing that already passed can behave
    differently.
16. **`run5` gained a v39 sweep** — all three Elder bodies through
    `drawSpecies` and `drawPet`, the Golem Elder through every `drawMob`
    state, the altar and the orb drawn directly and then walked to in the
    live world with real frames pumped. It hard-fails if the Golem Elder or
    the Unicorn Elder was never placed, or if this window's orb was already
    claimed. 803 → **879** coverage draws.

### 2026-08-19 (v38 — the locked v35 spec: minimap, tutorial, reclassing, cosmetics, the Oracle)

Five smaller systems in one version. **The version number is v38, not v35.**
`NEXT_BUILD.md` still pointed at the README's locked "v35" spec, which was
never built — v37 shipped ahead of it — so this is that spec, built late and
numbered where it actually lands. Every claim it makes about the current file
was re-verified before a line was written: none of the five systems existed
(zero occurrences of minimap/tutorial/reclass/cosmetic/oracle in the file),
levelling really is the single `me.level` counter with no XP field anywhere,
and the three landmarks the spec calls "unscheduled" have since shipped in
v37 and were left alone exactly as it asks. Same shape of call v27 made when
its own spec opened "v26 shipped successfully" and v26 had not.

- **The compass is the `.hud` card, reused, and its whole design is an
  omission.** Three rows — TOWER, VOLCANO, SPAWN — and nothing else: no
  coordinates, no scale, no distance, no player dot, and **no base piece,
  ever**. The bible's base pitch is that the world is vast and obscurity is
  your defence, so a minimap that could betray a base would undo an entire
  system. `basePieces` and `baseIndex` are not read anywhere in that section
  and a proof gate greps for both names there, plus a live test that builds a
  real Foundation and proves the compass does not flinch.
- **The only new component in the whole version is the arrow**, a CSS
  triangle rotated to the bearing. It inherits `--ui-scale` and the panel
  language for free, exactly as v33's two base panels did.
- **The bearing is the ON-SCREEN one, not a world-axis compass.** The ground
  plane is isometric, so `atan2(isoY(dx,dy), isoX(dx,dy))` is what makes the
  arrow point where the player is actually looking — the same conversion
  `drawTowerArrow()` has used since v8. Pinned by a gate: standing (10,10)
  south-east of the Tower puts it at exactly −90°.
- **The compass hides inside a cave**, where the grid is the interior's own
  and a world bearing would be a lie. Same rule as v21's breath readout: on
  screen only while it means something.
- **The Tutorial Grounds are two props and one HUD line — no new systems.**
  A marked stone with a pulsing ring and a thin gold beacon (so the very
  first thing a new player is asked to do is findable from across the safe
  zone), and a straw-headed training dummy on a wooden post with a painted
  red-and-cream target. Both are `drawBox` on the locked 0.72/0.55 split,
  both take the standard sun shadow and the `x + y` sort, and both are gone
  from the entity list the instant the tutorial ends. They are the lesson,
  not world furniture.
- **The dummy has no HP, no AI and no loot** — it is scenery that the real
  attack path notices, which is why nothing in the combat code had to learn
  about it. The wolf is an ordinary `WILD_SPECIES.wolf` pushed into `wilds`,
  so the v12 hold-E channel does all the work with no special case.
- **Every step names the real bound key**, generated from `KEYBINDS` like the
  v23 help line. A tutorial that says "WASD" to someone who rebound their
  keys is worse than no tutorial.
- **Cosmetics are drawn INSIDE the unit's own local space**, so a hat flips,
  scales and bobs with the body under it rather than floating beside it. The
  cloak goes down before `drawHeroBody` so the body paints over it; the hat
  goes on after. Flat fills, hard edges, no gradients, no glow, no outline.
- **A hat anchors off the class it is worn on, never a flat offset.** The
  Mystic's hood apex sits nine sheet-units above the Beastmaster's antler
  band, so `COS_HAT_Y` carries a value per class — the same reasoning v28's
  `mountSeatOffsetY()` used when it scaled the rider's lift by `SPECIES_K`.
  All six hats are swept across all five bodies in `run5` for exactly this
  reason.
- **A weapon skin recolours the held silhouette and does nothing else.** Same
  geometry, same weapon, same damage — it replaces one colour argument to
  `drawHeldWeapon` and there is a gate asserting the equipped weapon's `dmg`
  is unchanged while one is worn.
- **The pet accessory is deliberately NOT any of the three existing pet
  overlays.** The gold HP bar means friendly-and-hurt (v16), the slate arc
  means downed, the pale-green pulsing ring means tameable-right-now (v14).
  A collar or ribbon is a fourth thing and wears none of those shapes — it is
  a small flat band at the neck, scaled by that species' own `SPECIES_K` so
  it neither swallows a Sprite nor vanishes on a Golem.
- **The Oracle is a seated hooded seer on the Shrine's own stone.** The dais
  is reused verbatim (`#9a9084` / `#b4ac9e`) because these are the two things
  in the world you walk up to and ask something of, and they should read as
  one civilisation. The figure is deliberately nothing like a player Mystic:
  no legs, a wide seated base, a deep blue robe (`#274b6e`) instead of the
  Mystic's violet, gold hem, and ONE slow orbiting rune rather than the
  Mystic's ring of them.
- **⚠️ The compass sits bottom-left, above the help line.** The Crafting and
  BUILD panels open on that side; at a short viewport with "large" text they
  scroll rather than overlap, but it is the one placement worth a screenshot.
- **⚠️ Nothing in the world marks where the Oracle is.** It is inside the
  safe zone and the compass points at SPAWN, so it is findable — but a new
  player who skips the tutorial has no reason to know it exists. The same
  standing note v22 made about its two unmarked biome pockets.
- **⚠️ Cosmetics have no preview anywhere.** You equip one from the pack and
  find out what it looks like on the tiny in-world sprite. The class-select
  cards already render a full-size animated `drawUnit`, so a preview is a
  call site rather than a rebuild — the most likely thing to want next.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent, plus two things about the repo it
could not have known. All shipped through the full gate (parse clean, `run2`
and `run3` `CAUGHT ERROR: none`, `run4` **729/729 with zero FAIL**, `run5` 990
coverage draws clean, 52/52 grep checks) — refinements to consider, not
unfinished work.

1. **⚠️ The spec is labelled v35 and this ships as v38.** `NEXT_BUILD.md`
   pointed at it, but v37 had already shipped, so numbering this v35 would put
   an out-of-order version in the changelog. Its two stale framing lines — "v34
   shipped successfully" and "Grand Bazaar / Ancient Forge / Ruined Colosseum
   remain unscheduled" — describe other versions, not this one's work, and its
   "explicitly not touched" list is honoured either way: none of those three
   was touched. Everything the spec asserts about `runehaven.html` itself was
   re-verified and still true.
2. **⚠️ A small v38 SQL update is needed** for two of the five to persist:
   `alter table players add column tutorial_done boolean;` and
   `alter table players add column cosmetics jsonb;`. Both degrade cleanly and
   both directions are asserted: with no `tutorial_done` the Grounds replay on
   each login (one keypress to skip), and with no `cosmetics` the worn slots
   reset each session while the cosmetic ITEMS keep persisting in `inventory`
   like every other item. The writes live in their own `savePlayerExtras()`,
   un-awaited and error-swallowing — the v25 `last_fed_at` pattern — so
   `savePlayer()`'s fixed column list never learns about a column that might
   not be there and normal saving cannot break. Same shape of note as v25,
   v33 and v34.
3. **`class` joined `savePlayer()`'s column list.** It is an existing column
   the insert has always written and nothing ever updated, because until
   reclassing existed a class could not change. No schema change.
4. **The compass shows direction and NOTHING else — not even distance.** The
   bible says "general direction only". A distance to a fixed landmark would
   arguably be harmless, but the rule reads as a deliberate limit and the
   cheapest way to honour it is to have nothing else to leak.
5. **Reclassing lives in a new CHARACTER panel on `K`,** the 15th
   `KEYBIND_DEFAULTS` entry and the natural remaining letter after v33 took B.
   The spec says nothing about where a player reclasses; the settings panel is
   login-only, and class is not inventory. The two count assertions were
   **updated, not relaxed** — 14 → 15 bindable actions and 13 → 14 labelled
   rows — so a future pass cannot lose the binding without failing.
6. **Confirmation is a second click on the same row, not a browser dialog.**
   The spec asks for "a confirmation prompt first"; the row arms, states the
   consequence in the panel's own `.craft-row` language, and only then commits.
7. **Cosmetic names beyond the bible's six hats.** The bible names the hats
   exactly and gives only categories for the rest, so Crimson / Azure /
   Verdant Cloak, Gilded / Obsidian Finish and Pet Collar / Pet Ribbon are
   named here. Thirteen items in four slots; adding more is a data change.
8. **Drop rates 4–10%, and 50% from the Elder Drake.** The bible sets none.
   Goblin, Bandit and Boar are deliberately excluded: "earned through
   gameplay" should mean something was actually fought. Every rate is a
   one-line tunable.
9. **Worn cosmetics drop on death, like everything else.** The bible's
   "players drop all items on death" is absolute and a cosmetic is an item —
   so the four slots clear and the items go with the inventory. Following the
   v21 charm precedent exactly, the slots are only pointers, so nothing is
   duplicated.
10. **Cosmetics sync to other players** through one new `cs` field on the move
    broadcast, the same shape `pe` (v28) and `sp` (v29) already use, and
    normalised on arrival so a malformed payload can only ever resolve to real
    cosmetics in their own slots. Showing off is the entire point of a
    cosmetic; a purely local one would be half the feature.
11. **The tutorial's taming step completes whether the tame succeeds or not.**
    The lesson is the channel, and a 50% roll must never be able to strand a
    new player inside step three. Pinned by a gate that forces the resist
    branch.
12. **ESCAPE skips the tutorial and is deliberately not a `KEYBINDS` action.**
    It is the one key v23 made unbindable, so it can never be remapped out
    from under someone who wants out.
13. **`run4`'s tutorial walkthrough restarts a fresh one rather than using the
    boot's.** The v24 gate above it replays the intro card mid-session and
    skips it with Escape, which is also the tutorial's skip key — a collision
    that cannot happen in a real session, since the card only ever plays
    before login. That the tutorial DID start on its own at login is asserted
    separately, through a `tutorialRuns` counter.
14. **`run5` gained a v38 sweep** — every hat on all five class bodies, every
    cloak, every skin across all eight weapon silhouettes, both pet
    accessories on every species and through the real `drawPet` path, the
    Oracle, both tutorial props, and a live tutorial with frames pumped. It
    hard-fails if the props were never alive or the compass drew any number of
    rows other than three. 803 → **990** coverage draws.
15. **Noted, no action taken (pre-existing, outside this spec's scope):**
    `dragonsteel_shield` carries `armor: true` in `ITEM_META` but has no
    `ARMORS` entry, so opening the Inventory while holding one would throw on
    `ARMORS[type].tier`. It predates this version, giving it a `reduce` value
    would be inventing a stat, and v38 touches nothing in that path — flagged
    here rather than fixed silently.

### 2026-08-18 (Elder Drake palette hotfix)

Flagged by the user directly: the drake "looks like a normal goon" despite
the silhouette matching the approved reference. Root cause found by
re-reading this skill's own rule 20: the original palette was five shades
of near-black muddy brown (#2a2622/#403a34/#17140f/#221f1b/#0d0b09) with
only tiny decorative ember accents — a direct violation of "never
desaturated/muddy" and the flat-colour-contrast identity rule. The
reference image's painterly shadow-mood got pulled into the sprite instead
of this game's bold flat-shaded language.

FIXED: same geometry, unchanged — spine ridge, horn, hunched stance, teeth
were never the problem. Body recoloured true near-black (#14100d), and the
spine ridge / horn / tail spikes / vein cracks became bold glowing ember
(#ff7a3c, matching the locked Lava palette entry) instead of tiny dark-on-
dark decoration — real structural contrast, not an accent. Verified via
node before touching main; full gauntlet re-run clean, 591/591.
Dated entries, most recent first. When a build fixes one, mark it FIXED but don't delete it — it's a regression check for the future.

### 2026-08-18 (v30 — Elder Drake, ruin variety, idle-wander, real gathering + Pickaxe)

Four systems in one version. Built in-session after the spec was recovered
from git history — it had been accidentally overwritten by the v32 spec
push while NEXT_BUILD.md still pointed at it, which would have failed the
overnight run with nothing to build.

- **Elder Drake** — the bible's only boss-tier creature, absent from the
  game until now. 900hp/28dmg, one instance, hand-placed near the Volcano
  rather than by the hashed spawn loop (biomes:[] so the loop skips it).
  Guaranteed Dragonsteel. 6-hour respawn. Three phases: normal above 60%,
  a 50-degree cone sweep below it, a 90-degree breath below 30% — both
  specials reuse v27's spear-cone and staff-splash shapes rather than
  inventing new combat code.
- **Ruin variety** — all six ruins previously called one hardcoded layout.
  Now three (original, Collapsed Tower, Sunken Courtyard), picked
  deterministically from each ruin's own anchor so it never changes.
- **Idle-wander** — the old fixed 0.8-tile shuffle became a patrol scaled
  to each mob's own leashRadius, with a real ~3.5s pause / ~3.5s move
  cycle keyed off m.ph so mobs do not drift in sync.
- **Real gathering** — nodes have HP, each press deals the equipped
  weapon's own dmg, so tier already controls mining speed with no new
  stat. Ore needs an axe or pickaxe. Pickaxe added at Iron and Runic
  (Dragonsteel deferred: needs The Ancient Forge, unbuilt). weaponKind()
  checks "pickaxe" BEFORE "axe" — "pickaxe" contains "axe", and the
  unmatched fallback is "sword", so order mattered twice.

Interior cave nodes were deliberately left as a one-press pick — they are
a gathered resource, not something you mine through, and v29/v32's branch
was left untouched.

Three v13/v20 assertions were updated rather than forced: sea_serpent is
still the hardest NON-BOSS mob (which is what it always meant), and the
fixed per-piece ruin census no longer describes a world with three layouts.

JUDGMENT CALLS
- **900hp/28dmg, 6h respawn, MOB_K 3.40** — all unstated; sized so the
  drake is unambiguously the largest and hardest thing in the world.
- **Node HP 30 wood / 40-55 ore** — unstated. Ore tougher than wood.
- **Pickaxe stats (11 and 22 dmg)** — deliberately weaker than the axe
  line in a fight, since their dmg doubles as mining power.
- **Cone angles 50 and 90 degrees** — unstated; wide enough that phase 3
  is genuinely hard to sidestep.

### 2026-08-19 (v37 — the three remaining bible landmarks)

Grand Bazaar, The Ancient Forge and the Ruined Colosseum: named in the
bible from the beginning, the last structures never built, and not
scheduled anywhere on the roadmap until they were spotted missing. Placed
deterministically from worldSeed at worldgen like every other landmark.

- **The Ancient Forge** was the biggest find here. `nearAncient()` had
  existed as a stub returning `false` since dragonsteel recipes were
  written — every one of them was already gated on it, with nowhere for
  it to be true. Making the landmark real turns that gate on. Placed near
  the Volcano, where dragonsteel actually comes from.
- **A real gap caught by the proof gates:** the bible lists SEVEN
  dragonsteel items and only the sword existed — because until this
  version there was no forge that could make any of them. The other six
  (Bow, Axe, Elder Runestaff, Shadow Dagger, Lance, Shield) were added,
  all gated to the Ancient Forge.
- **The Grand Bazaar** is a real safe zone, per the bible's "trading hub
  inside a safe zone". No trading system was invented: the bible says
  item-for-item at players' own risk, which the existing drop/pickup
  already does. Protection IS the mechanic.
- **The Ruined Colosseum** is the deliberate inverse — the one place in
  the game that turns PvP ON, overriding safe-zone protection. Both
  duellists must be inside the ring, so nobody can stand in the arena and
  swing at someone safely outside it.

Art: the Bazaar is a ring of bright canvas stalls (reads as "people
gather here" from a distance against the world's greens), the Ancient
Forge is black basalt with a molten mouth and rising embers, and the
Colosseum is a deliberately BROKEN ring with three collapsed sections and
fallen rubble — ruined, not a clean stadium.

JUDGMENT CALLS
- **Radii 7 / 4 / 9** — unstated. The Ancient Forge's 4 matches
  SPAWN_FORGE's existing crafting proximity exactly.
- **Placement distances (Bazaar 48 from Tower, Ancient 22 from Volcano,
  Colosseum 60 from Tower)** — unstated; chosen so all three are findable
  without being clustered, with separation checks against each other.
- **Dragonsteel stats (30-44 dmg)** — the sword's existing 40 was the only
  reference point; the other six scale around it by weapon type, above
  runic tier throughout.
- **The Colosseum overriding safe zones rather than merely not being one**
  — the bible calls it an open duelling arena, and it would be neither
  open nor an arena if a Safe Zone could ever generate over it.

### 2026-08-19 (v34 — Bases part 2: raiding & generation)

Everything v33 deliberately left out. Structures can now be destroyed,
generators actually produce, and the Architect finally does something.

- **⚠️ A small v34 SQL update is needed.** Two columns:
  `alter table base_pieces add column hp integer;` and
  `alter table base_pieces add column last_collected timestamptz;`
  Everything degrades gracefully without it — a piece with no `hp` reads
  as FULL (never destroyed), a generator with no `last_collected` reads
  as just-collected (never backdated into crediting years of imaginary
  production). Both directions are asserted by real proof gates simulating
  the pre-migration state. Same shape of note as v25 and v33.
- **HP straight off the bible's own words** — 40/90/180/350/800 for wood
  through dragonsteel. "Near indestructible" is 20x a wood wall.
- **`baseHit()` is modeled on `dealHit()`/`mobHit()`**, same broadcast
  discipline. Structures are a third melee target through the SAME attack
  key — no confirmation step, because the bible's raiding pitch is low
  friction. Players and mobs win ties: a wall must never steal a swing
  meant for the person standing behind it.
- **A destroyed chest spills** through the existing `ground_items` path
  rather than silently deleting what was inside.
- **Generator yield is computed on demand**, exactly like
  `salamanderHappiness()` — nothing ticks, nothing runs server-side while
  you are offline, the elapsed time already knows. Capped at 24h so a
  generator neglected for a week does not dump a week at once.
- **Quick Brace redesigned.** "Completes a placement instantly" made no
  sense once v33 shipped — placement was already instant. It now restores
  a damaged piece to full HP within 4 tiles: the same idea aimed at the
  thing that actually takes time, and real defensive value mid-raid.
  Still never throws when nothing is nearby.
- **Two Architect passives**, always on: +20% structure HP and 1.25x
  generation. Stamped at placement, so a piece keeps what it was built
  with even if its owner later reclasses.

A real bug caught by the harness before shipping: the insert was sending
`arch` (a local-only field with no column) and `lastCollected` (wrong case
— the column is `last_collected`), which would have failed against the
real schema. Fixed by building the row explicitly and copying rather than
mutating what the insert hands back.

Two prior assertions were updated rather than forced: v33's exact-six-column
schema check now allows v34's two documented additions, and v27's "the
Architect tie-in is deliberately unbuilt" guard was retired, exactly as
v31 retired its event guards.

JUDGMENT CALLS
- **GENERATOR_RATE 1/1.5/2/3/4 per hour by tier, 24h cap** — the bible
  sets no rate. A trickle you come back to, not a replacement for going out.
- **QUICK_BRACE_R = 4 tiles** — unstated. Close enough to require standing
  with your base, not a map-wide repair.
- **Architect bonuses 1.20 HP / 1.25 generation** — unstated; meaningful
  without making the other four classes feel wrong to build with.
- **Generators are owner-only to collect.** Unstated, but the alternative
  is anyone walking up and emptying yours, which the bible's raiding rules
  already cover through destruction instead.

### 2026-08-18 (v33 — Bases part 1: placement & construction)

The first thing in this world a player builds. Six placeable pieces —
Foundation, Wall, Door, Storage Chest, Forge, Generator — across the bible's
five material tiers. Raiding, destruction, per-piece HP, the Generator's
actual production tick and the Architect class tie-in are v34 and are
deliberately absent rather than half-built. Costs, spacing and persistence
live in the README + commit message; below is only how it all looks.

- **Not one new palette entry.** A piece is tinted with the colour its own
  MATERIAL already has in `ITEM_META` — wood `#a06a34`, stone `#a8a8b2`, iron
  bar `#d0d4dc`, runic stone `#5ac8e0`, dragonsteel `#b06ce0`. That is what
  makes tier legible across a valley without a label, an icon or a badge, and
  it means the bible's "higher material tiers are your backup defence" is
  something you can read off a base from outside it. A dragonsteel wall is
  violet because dragonsteel is violet.
- **Every piece is `drawBox`, on the locked 0.72 / 0.55 facet split.** No new
  shading path, no gradients, no outlines. They take the standard sun shadow
  and sort by `x + y` with everything else, so a player can stand behind their
  own wall and be occluded by it like any tree or rock.
- **The Door is the v20 dungeon-entrance language, in the piece's own
  material** — two jambs carrying a lintel over a flat near-black opening. The
  mouth is dark because it is a dark colour, not because it is blurred. That
  reuse is deliberate: a door has to read as a *gap in the wall run* at a
  glance, and this file already had a shape that says "way through".
- **The Storage Chest is the dev chest's silhouette, and deliberately NOT its
  paint.** Same base box, same slightly-wider lid — but the gold strap and the
  "DEV SUPPLY" label are gone, and the strap is the piece's own material
  darkened. The two must never be confused; one is a ⚠️ DEV-ONLY object.
- **The player Forge is the Spawn Forge shrunk, including its ember mouth and
  its anvil colours (`#3e424a` / `#4a4f58`), reused verbatim.** It is the same
  building, smaller — which is the read, since it does exactly the same job.
  The Spawn Forge keeps its scale, its slate roof and its name plate; nothing
  about it was touched.
- **The Generator is deliberately inert-looking.** A slow, quiet core pulse
  (`sin(t/900)`, alpha 0.28–0.46) rather than a working animation, because it
  produces nothing this version and must not advertise output it does not
  have. When v34 gives it a real tick, that is where the animation earns its
  keep.
- **A bare Foundation carries an inset upper slab.** Without it, a low flat
  box at 3px reads as a painted patch of ground rather than as something
  built — and the Foundation is the one piece you look at before there is
  anything else there to give it context.
- **Both new panels are the existing panel language, reused, with zero new
  component styles.** The BUILD list is the `.craft-row` treatment the
  Crafting panel already uses; the tier picker and both Storage Chest lists
  are `.inv-row`, and the selected tier wears the same gold `.equipped`
  marker an equipped weapon does. Only two lines of CSS were added, both of
  them positions.
- **⚠️ Walls have no orientation.** A Wall is a full-tile block, not an
  axis-aligned panel, so a wall run reads as a row of cubes rather than as a
  continuous barrier. Nothing in the spec asked for rotation and adding one
  means a rotation control and a second silhouette — but this is the single
  most likely thing to want next, and it is the difference between "a base"
  and "a fence made of boxes".
- **⚠️ Nothing marks a base as yours from outside it.** No owner name floats
  over a piece, and the only owner-dependent behaviour in the world is that
  your own Door lets you through. Correct for this version — the bible's whole
  base pitch is that anyone who finds your base walks straight in — but it
  means a Door is visually identical whether it will open for you or not.

## JUDGMENT CALLS THIS VERSION

Calls made where the locked spec was silent. All shipped through the full gate
(parse clean, `run3` `CAUGHT ERROR: none`, `run4` **628/628 with zero FAIL**,
`run5` 803 coverage draws clean) — refinements to consider, not unfinished
work.

1. **⚠️ A small v33 SQL update is needed before anyone can build.** The new
   table is `create table base_pieces (id bigserial primary key, kind text,
   tier text, x float8, y float8, owner text);` — exactly the spec's six
   columns and exactly `ground_items`' shape. Without it, placement refunds
   its materials and says so out loud rather than keeping an unsaved
   structure that would vanish on the next login; everything else in the game
   is unaffected. Same shape of note as v25's `last_fed_at` column.
2. **Storage Chest contents are SESSION-LOCAL.** The spec pins `base_pieces`
   to exactly id/kind/tier/x/y/owner — no contents column, no second table —
   so there is no schema here for what is inside a chest. The chest itself
   persists; what you leave in it does not, yet. Flagged rather than solved,
   because solving it is a schema decision (a JSON column on the row, or a
   `chest_items` table) and inventing one was not this version's job. This is
   the same call v21 made for the charm slot.
3. **Build costs: Foundation 4, Wall 3, Door 3, Chest 3, Forge 5, Generator
   5 — units of the chosen tier's material.** The bible sets no build costs at
   all. Deliberately flat across tiers, so choosing dragonsteel costs you
   dragonsteel rather than *more* dragonsteel. Every one is a one-line tunable.
4. **`BASE_ANCHOR_R = 8` tiles.** "Anchors everything else nearby" had to
   become a number. Eight leaves room for a real structure around one
   Foundation at the spec's 3-tile spacing without letting a single Foundation
   licence a base that sprawls across a region. Tunable.
5. **`BASE_PLACE_DIST = 2` — pieces are raised on the tile you face, two out.**
   The spec says nothing about how a player aims a placement. Two tiles is
   far enough that you can never seal yourself inside your own wall the moment
   it appears, and it reuses `facing`, which every other directional thing in
   this file already reads.
6. **Terrain and interiors are refused as build sites, though the spec names
   only safe zones.** A `BLOCKED` tile is lava, deep water or a peak — nothing
   stands there — and an interior is a different space whose coordinates are
   not world coordinates, so a piece built inside a cave would appear on the
   surface. Only one reading of either is sensible.
7. **Minimum spacing is measured against EVERYONE's pieces, not just your
   own.** The spec says "between any two player pieces". Measuring only your
   own would let two players interleave bases tile-by-tile, which is exactly
   what the rule exists to prevent.
8. **A failed insert refunds the materials rather than keeping the piece.**
   The spec does not cover a write that comes back empty. Keeping it locally
   would show the player a structure that silently vanishes on their next
   login and takes its cost with it.
9. **`B` is the BUILD key, the 14th `KEYBIND_DEFAULTS` entry**, labelled
   "Build" in the remapping screen. It was the only sensible letter still
   unbound after v27 took Q and v28 took R. The two v23/v27/v28 assertions
   that pinned the counts were **updated, not relaxed** — 13 → 14 bindable
   actions and 12 → 13 labelled rows — so a future pass cannot lose the
   binding without failing.
10. **The v27 guard asserting "no base/structure system was invented for the
    Architect" is retired**, exactly as v31 retired its two event guards, and
    replaced by the real proof gates above. What it was actually protecting is
    still pinned: a new assertion checks the Architect's own class tie-in is
    genuinely absent, not quietly half-built.
11. **`run4` and `run5` learned a recording insert stub, scoped by table name
    to `base_pieces` alone.** The shared stub returns the whole table for
    every call, so an insert never lands anywhere — which makes the
    round-trip gate ("insert, then re-select, same data comes back")
    untestable and, in `run5`, leaves every base render branch unreachable.
    Deliberately allow-listed to one table so no existing assertion's
    behaviour can shift underneath it.
12. **`run4`'s Door test flips the stored owner in the stub table and reloads**
    rather than adding an owner setter to the game. That proves both halves of
    the door rule — the owner passes, someone else is stopped — through the
    real persistence path instead of a debug-only shortcut.

### 2026-08-18 (v32 — Abyssal Hollow, reusing v29's interior system)

Second interior-bearing biome. Generalized v29's system rather than
duplicating it, specifically so Dungeons can be the third without another
rewrite: `uwcaveClusterAnchor()` became `clusterAnchor(tx,ty,biomeConst)`,
`enterInterior()` took a biome parameter (defaulted, so every v29 call site
still works), and space ids became `cave:<kind>:<anchor>`.

- Abyssal interiors read colder and near-black against the cave's
  blue-grey, with violet bioluminescence instead of cyan.
- Shadow Dragon moved INSIDE — `biomes: []`, no surface spawn, same as
  Water Dragon in v29. Moved, not duplicated.
- No hostile mob inside the Hollow: Sea Serpent is a UWCAVE creature and
  the bible names none for the Hollow, so inventing one was declined.
- `void_shard` added as the Hollow's resource. The bible names "rare
  aquatic resources" for Underwater Caves but nothing for the Hollow, so
  this is a deliberate new addition, flagged as such rather than presented
  as implementing something already specified.

Three issues found and fixed, none of them in the game logic:

1. A debug teleport did not reset `me.space`, so a harness that walked
   into a cave earlier in its sequence ran every later check from inside
   one — six breath assertions failed from that single cause.
2. The dive test picked its "shore" tile as anything not DEEP/PEAK/LAVA,
   which now matches ABYSSAL — a doorway, not standable ground. The player
   was teleported onto one and correctly pulled in. Test selection fixed;
   the game behaviour was right.
3. The interior debug hook ignored the biome parameter, so entering an
   ABYSSAL tile still searched for a UWCAVE cluster and found nothing.

One assertion was deliberately retargeted rather than forced: the gather
plumbing is already proven by v29's identical test, and `doInteract()`
will prefer taming the Shadow Dragon that also lives in the interior if it
is the nearer target. The v32 change is which resource the node carries,
so that is what is asserted.

JUDGMENT CALLS

- **`void_shard`** — name, colour, and existence all invented; no bible
  text to implement. Flagged as new content, not interpretation.
- **No mob in the Hollow** — declining to invent one, rather than reusing
  Sea Serpent somewhere it does not belong.
- **Same 3-5 node count and 26x26 grid as v29** — no reason to differ, and
  differing would have been an unstated change.

### 2026-08-18 (v31 — Blood Moon and Meteor Shower)

Both world events, built in-session. Deliberately derived rather than
broadcast: each is a pure function of worldEpoch + worldSeed, so every
client computes the same Blood Moon on the same night and races for the
same meteor rocks, with no new table, no new channel, and no authority
problem over who "started" the event.

- **Blood Moon**: `worldDayNum() % 12 === 0` and night. Mobs get x1.35 hp
  and damage, x1.5 aggro radius ("more aggressive"), and rare species get
  +0.30 on their presence roll — which is the roll that decides whether a
  Shadowfox/Unicorn/Lightfox exists at all this session, so the bible's
  "increase significantly" lands where it actually matters.
- **Meteor Shower**: hashed per 15-minute slice at a 12% chance, so it is
  genuinely unpredictable to a player but identical for every client. The
  sites are hashed off the same slice, which is what makes the bible's
  "scramble to reach them first" a real race — everyone sees the same
  fourteen rocks. They are FINITE, so the first player there claims it.
  None land in a safe zone.

IMPORTANT NAMING NOTE: `bloodDecayFrac()` further up the file is NOT this.
That is the v12 PvP-kill tame window and only shares the word "blood".
Checked before writing a line, and deliberately named `bloodMoonActive()`
so the two can never be confused by a future version.

Two v27/v28 guard assertions asserting these events had NOT been started
were retired on purpose and replaced with real proof gates.

JUDGMENT CALLS

- **x1.35 mob hp/dmg** — "stronger" is unquantified in the bible. Enough
  to feel it, not enough to make a Blood Moon night unsurvivable. Tunable.
- **x1.5 aggro radius** — the mechanical reading of "more aggressive".
- **+0.30 presence roll** — applied to presence rather than count, so the
  effect is "the rare thing is actually out tonight" rather than "there
  are more of a thing that already spawned".
- **15-minute slices at 12%** — "randomly with no fixed pattern" needed a
  concrete shape. Averages a shower every couple of hours. Both tunable.
- **14 sites per shower** — enough to be a real scramble on a 240x240 map
  without blanketing it.
- **Meteor ore yields runic_stone** — the bible says "rare ore" without
  naming a new material, and inventing one would be unstated content.

### 2026-08-18 (v29 — real cave interiors, Underwater Caves as the proof of concept)

Built directly in-session, same as v28. Genuinely new architecture — the
first system in the game where a player's position isn't just an x,y on
the one shared grid. Underwater Caves stop being a tinted patch of ocean
tile and become an actual place you walk into, generated on demand,
shared with anyone else who finds the same entrance.

- One field, `sp`, added to the move broadcast. The receive side already
  processes every broadcast on the one channel; it now skips rendering or
  colliding with anyone whose space doesn't match. No second channel, no
  new sync system — confirmed and asserted directly, not just claimed.
- Each interior is a 26x26 grid generated once from a seed derived from
  the physical cave's own connected-cluster anchor plus `worldSeed` —
  nothing stored server-side, and two players entering the same cave get
  provably identical geometry (asserted by regenerating from a cleared
  cache and diffing every tile).
- Entry hooks the exact moment breath already stopped draining on a
  UWCAVE tile — no new detection, the interior IS the air pocket that
  moment was always describing.
- Water Dragon and Sea Serpent moved inside — removed from the surface
  `biomes: []` entirely, not duplicated. Confirmed absent from the
  surface and confirmed present inside, both directions asserted.
- `aquatic_essence` — the bible's "rare aquatic resources," promised since
  the biome list existed and unbuilt until now.

A real bug found and fixed before this shipped: `me.space` was never
initialized on player construction, only ever set inside `exitInterior()`.
Every player counted as "inside a cave" from the moment they logged in,
which silently broke breath everywhere. Fixed by making the interior check
treat an unset space as "main" rather than trusting every construction
path to remember a new field — six failing assertions, one root cause.

A second, smaller issue: the debug hook for entering a cave called
`enterInterior()` directly without first honoring the precondition its
only real call site guarantees — that the player is already standing on
the entry tile. Fixed the hook, not the game logic, which was correct the
whole time.

JUDGMENT CALLS

- **26x26 interior size** — unstated. Big enough to feel like a real
  space, small enough to generate and render cheaply. Tunable.
- **3-5 aquatic_essence nodes per interior** — the spec's own range,
  implemented as `3 + hash(...) * 3`.
- **A single Water Dragon and single Sea Serpent per interior**, not a
  population — matches how rare and dangerous finding one should feel,
  distinct from a normal wilds density.
- **The exit tile sits at the arrival corner**, not somewhere separate —
  simplest correct choice for a first version; nothing stops a future
  version from making entry and exit different points.

### 2026-08-17 (v28 — full mounting, all nine bible species)

Built directly in-session rather than overnight. Mounting had been deferred
five separate times (v16/v17/v18/v19/v21) and then lost entirely once — a v26
spec was written, never verified as built, and quietly overwritten while the
conversation moved on. This is the same design, re-verified line by line
against the real post-v27 file before a single edit.

- `MOUNTABLE_SPECIES` — the bible's nine, exactly: stag, griffin,
  crystal_golem, the four dragons, shadowfox, lightfox.
- `R` joins `KEYBIND_DEFAULTS` as `mount`, so it inherits the v23 remapping,
  conflict-checking and persistence with no new code. Nothing hardcoded.
- `MOUNT_SPEED_MULT = 1.6`, applied only to the player's own movement — it
  multiplies alongside the existing SLOW/blocking factors rather than
  replacing them.
- `mountSeatOffsetY()` scales the rider's lift by the mount's own SPECIES_K,
  because a lightfox (1.05) and a shadowfox (1.66) genuinely do not sit the
  same height off the ground. Flat offsets were rejected for that reason.
- `updatePet()` early-returns the pet to the rider's own tile while mounted —
  no trailing, no circling glide — and the proof gate asserts BOTH directions:
  seated while mounted, trailing again after dismount, so the suspend is real
  and not just a coincidence of starting position.
- `updatePetCombat()` returns early while mounted. A mount lunging at things
  mid-ride isn't bible-required and reads wrong.
- `mo` on the move broadcast, so remote players see a rider seated rather
  than a rider standing next to a pet.
- `enforceMountValidity()` runs every frame: swap or lose the active pet and
  the rider is dismounted rather than left in a state pointing at nothing.

JUDGMENT CALLS

- **`MOUNT_SPEED_MULT = 1.6`** — unstated anywhere. Fast enough to be the
  real reason to mount, slow enough that the world doesn't shrink. Tunable.
- **`2.2` seat base** — the multiplier on SPECIES_K. Chosen so the smallest
  mount still clearly carries the rider and the largest doesn't float.
- **The v27 class ability works while mounted.** The original v26 draft could
  not have accounted for this — abilities did not exist yet. Blocking it
  would have been unstated scope, so it follows the same rule as combat:
  fully allowed, and there is now a proof gate asserting it fires.
- **`R` over any alternative.** Q went to the ability in v27; R was the only
  remaining letter that reads as "ride" and collides with nothing.

### 2026-08-16 (v27 — five class abilities + real spear/staff identity)
No new species, no new biomes, no world colour touched, and not one existing
draw call altered. v27 is a mechanics version — the cooldowns, the damage
multipliers, the cone angle and the counterplay rules live in the README + this
commit message. Its whole rendering scope is **one new effect and one HUD
line**, and both are things that already existed being pointed somewhere new.
- **The AOE ring is `aura()`, reused, with exactly one thing added: `rx`
  grows.** The v18 helper (pulsing radial wash + ground ellipse + rising
  diamond motes) was written to be reused and this is the first time anything
  has. Feeding it a radius that scales with the effect's own 0→1 life is what
  turns a standing wash into a ring travelling outward; nothing inside `aura()`
  was touched, and no second effect system was built. Radius is in **tiles**
  converted at `IW2` — the tile half-width — which is what plants the ring on
  the ground plane instead of floating it at an arbitrary pixel size.
- **Two rings, one code path, deliberately the same violet.** Mystic's Arcane
  Burst draws at 4 tiles, a staff orb's splash at 2, both in `#9670dc` — the
  Mystic's own lit palette colour, as `"150,112,220"` because `aura()` wants a
  triplet, not a css colour. They read as the same magic because they *are* the
  same magic: the class most associated with area damage, and the weapon that
  class carries. A staff splash in a different hue would have read as a second,
  unrelated system.
- **The ring draws after the entity pass and before the damage numbers** — over
  the ground it covers, under the numbers it caused. Its alpha falls to zero
  across its 520ms life, so it never lingers as a decal.
- **The staff splash got a ring even though the spec only asked for one on the
  Mystic.** This is the v18 wraith-bolt lesson again: a body dying 2 tiles away
  from where the orb landed has no visible cause otherwise. Same helper, same
  colour, smaller radius — a flagged call, not an addition to the art language.
- **Ability feedback is the v9 floating-text language, not new HUD chrome.**
  `GUARD BREAK` / `MARKED` / `ARCANE BURST` / `RALLY` / `QUICK BRACE` on cast,
  and `GUARDED` on a hit the Knight's window absorbed — each in its own class
  palette colour, in exactly the shape `POISONED`, `BLOCKED -n` and `RECOVERED`
  already use. No new panel, no new bar, no aura on the character.
- **The HUD help line gained `Q class ability`,** generated from `KEYBINDS` like
  every other entry since v23, so it follows a rebind instead of lying about it.
  The static fallback string in the markup was updated to match.
- **⚠️ There is no cooldown readout anywhere.** Five abilities now sit on
  cooldowns from 7s to 12s and the only feedback that one is ready is pressing
  Q and having something happen. That was not in the spec and no HUD element
  was invented for it, but it is the single most likely thing to want next —
  and it is a HUD line, not a rebuild, since `debugAbilityInfo()` already
  exposes every timestamp it would need.
- **⚠️ Nothing distinguishes a Knight standing inside a Guard Break window.**
  The cast floats once and then the buff is invisible until a hit lands on it.
  Deliberate — the v12 rule that buffs are private and carry no character aura —
  but worth a look now that an *enemy* has a reason to care (Marked Shot exists
  specifically to punch through it, and a Ranger cannot see what they are
  punching through).

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent, plus one thing the spec asserted
that is not true of this repo. All shipped through the full gate (parse clean,
`run3` `CAUGHT ERROR: none`, `run4` **528/528 with zero FAIL**, `run5` 792
coverage draws clean) — refinements to consider, not unfinished work.
1. **⚠️ The spec opens "v26 shipped successfully". It did not — v26 was never
   built in this repo.** `runehaven.html`'s last build commit is **v25**, this
   skill's newest entry before today was **v25**, and there is no mounting code
   and none of the v26 species in the file. v27 was built anyway, and
   deliberately, because **v27 does not depend on v26 for anything**: every
   claim it makes about the current code was re-verified directly before a line
   was written — `tryAttack()`'s universal 1.6x backstab crit and per-type
   knockback weights (`axe` 1.1 / `spear` 0.6 / `sword` 0.55 / `dagger` 0.2)
   are exactly as described and untouched, `CLASSES` really was palette plus
   flavour text, spears really did hit one target, staves really did fire a
   single-target `"orb"`, `aura()` is present, and Q really was unbound. Nothing
   in v27 references mounting or the v26 species. **If v26 was meant to ship
   first, it is still outstanding and this version does not block it.**
2. **Arcane Burst deals the equipped weapon's damage, unscaled.** The spec
   locked the 4-tile radius and the `dealHit`/`mobHit` route but named no damage
   number. Using `equippedWeapon().dmg` keeps it inside the existing damage
   economy and lets it scale with gear like everything else, instead of adding a
   flat constant that would be strong at iron tier and worthless at dragonsteel.
   One line to change if a fixed number or a multiplier was wanted.
3. **Marked Shot does NOT consume the Knight's Guard Break window.** The spec
   says a Marked Shot "cannot be blocked by" the window — it does not say
   whether it strips it. It punches through and leaves the guard standing for
   the next ordinary hit, which is the reading that makes the pair genuine
   counterplay rather than a dispel. `run4` pins both halves.
4. **Knockback for the two new AOE paths: 0.3 (burst) and 0.15 (splash),
   tunables.** Unspecified. Both deliberately lighter than a committed melee
   swing, since neither is one. The spear thrust keeps v10's existing `0.6`
   spear weight exactly — the spec said not to touch that table and nothing did.
5. **Rally Companion loads its 3 charges whether or not a companion is out.**
   The spec gates nothing on having one, and the charges are spent inside
   `updatePetCombat()`, so with no pet nothing spends them and nothing breaks.
   Casting it petless burns the 9s cooldown for no effect — the same shape as
   Architect's deliberate no-op, and arguably the same thing to revisit.
6. **The rally bonus multiplies the post-Beastmaster damage.** A Beastmaster's
   own +20% passive (`PET_BM_BUFF`, v16) is already baked into `def.dmg`, so
   +40% lands on top of it: a rallied wolf is 4 → 5 → 7. Adding the two as one
   +60% instead would have been the other reading; this one keeps the passive a
   passive.
7. **The `ability` action is the 12th `KEYBIND_DEFAULTS` entry, labelled "Class
   ability" in the remapping screen.** The two v23 `run4` assertions that pinned
   "11 bindable actions" were **updated, not relaxed** — the count, the default
   table and the check-site list all moved to 12, so a future pass cannot lose
   the binding without failing. (Aside: the spec's parenthetical says the
   current defaults include `r`. They do not, and never have — there are eleven
   and `r` is not one of them. Q was unbound either way, which is the part that
   mattered.)
8. **`debugSetPlayer()` gained `cls`, `equipped` and `armor`; three new hooks
   joined it.** `debugAbilityInfo()` / `debugSetAbility()` are copies and a
   setter in the v21/v23/v25 pattern. `debugCombatHandles()` is the deliberate
   exception: it returns **live** `others` / `mobs` / `projectiles`, because
   PART D's gates have to stand real targets in the world to prove a burst, a
   thrust and a splash hit more than one of them. Same reasoning
   `debugAudioEngine()` used for its live handle.
9. **`run4`'s v27 block reads `window.performance.now()`, never the bare Node
   global.** The game runs on jsdom's clock and the harness on Node's; the two
   have different time origins, so mixing them made every ability-window
   comparison silently wrong. Found and fixed during this build — worth knowing
   for any future gate that asserts against a timestamp.
10. **`run5` gained an ability-ring sweep** — all five classes cast for real
    with frames pumped while a ring is alive, plus the staff splash's own ring,
    and it hard-fails if no ring was ever alive (the render branch is
    unreachable in the plain 5-frame boot). 758 → **792** coverage draws. No
    species, mob, weapon kind or class was added this version, so the existing
    `*_LIST` arrays are already complete.

### 2026-08-15 (v25 — Crystal Golem, Krakenling, Salamander King)
Three new species, no new biomes and no world colour touched. All three bodies
are approved concept art from the locked spec, **ported verbatim** into the
existing `P`/`EY` helper convention in the `drawSpecies` chain — not redrawn,
not reinterpreted. Spawn gating, stats and the feeding mechanic live in the
README + commit message; below is only how they look.
- **Crystal Golem** (Rare, mountain ruins). Deliberately the *same silhouette*
  as the young Golem — same blocky two-facet body, same head slab, same arm
  blocks — re-cut in pale crystal (`#9fc4e8` / `#5a7fb0`, `#d4e8f8` top facet).
  That sameness is the point: it must read instantly as "a Golem, but made of
  something else", the bible's own framing. The tells that separate them are a
  **violet core glow** (`#e8a8f8` + a soft square halo) where Golem has its
  runic-cyan eye, **facet lines** where Golem has cracks, a white shine facet,
  and **no moss** — moss is the old-stone Golem's signature and must never be
  added here.
- **Krakenling** (Epic, Abyssal Hollow). Deep-violet mantle (`#5a3a6e` /
  `#7a5a92`) over five tentacles that sway on a per-tentacle sine offset, big
  pale eyes, and three slow-pulsing bioluminescent dots along the mantle. It is
  the only cephalopod in the game and shares nothing with the dragon bodies it
  lives beside on `B.ABYSSAL` — at that depth the Shadow Dragon is the only
  other thing down there, so the two must not converge.
- **Salamander King** (Epic, Sunforge Caldera). Long, low and horizontal —
  molten orange (`#d84a28` / `#f07038`) with a dark `#8c2c14` jaw, a three-peak
  **gold crown ridge** (`#f4c020`) that is what makes it a *King* rather than a
  big lizard, matching gold belly marks, and a single hard heat-shimmer stroke.
  Its palette is the Caldera's own (`#f2c884` ground), so it reads as native to
  that biome rather than dropped onto it.
- **One branch, both forms.** The Salamander King's hostile rampage form draws
  from the exact same `drawSpecies` branch as the tamed companion, via the v14
  `def.tameable` route in `drawMob` — same creature, same art, which is the
  whole point of a pet that can turn on you. It therefore inherits the walk
  bob, sun shadow, `x+y` depth sort, the amber "!" wind-up tell, the red mob HP
  bar and the pale-green weakened tame ring with no per-species special casing.
- **Companion panel**: the Salamander King's row carries a `N% fed` readout.
  Below 30% it flips to the HUD's existing low-HP language — the same
  `var(--danger)` red, the same "this is going wrong" read — plus a "feed it!"
  nudge. This is deliberately **not** new panel chrome, and it is **not** the
  pet HP bar, the downed ring or the tame ring: happiness is a fourth state and
  reuses the low-HP colour only, never those shapes.
- All three are ground species, so they take the standard walk bob, sun shadow,
  depth sort and every v16 combat overlay unchanged. `SPECIES_K`: Crystal Golem
  1.50, Krakenling 1.10, Salamander King 1.20.

## JUDGMENT CALLS THIS VERSION
Five, all flagged in code at the site of each. Everything here shipped through
the full gate (parse, run3 clean, run4 476/476 with zero FAIL, run5 clean) —
this is a complete version, and these are refinements to consider, not
unfinished work.
1. **Crystal Golem's `SPECIES_K` is 1.50, not the spec's literal 1.15.** The
   spec asked for both "1.15" and "slightly smaller than regular Golem's
   existing entry — confirm against Golem's actual current value and stay close
   to it, don't invent a wildly different scale". Golem is **1.65**. 1.15 is not
   slightly smaller than 1.65; it is Stag's value, a deer, and would have made
   the Rare variant a third smaller than the Uncommon one it is meant to read as
   a rarer sibling of. The confirm-against-the-real-value clause is what caught
   it, so it won. **One-line revert if the smaller silhouette was intended.**
2. **The Krakenling art's branch head was changed from `kind ===` to
   `species ===`.** The drawing body is untouched, exactly as specified. The
   spec placed the branch "alongside the other wild species checks", and that
   chain dispatches on `species` — there is no `kind` in scope anywhere in
   `drawSpecies`, so `kind === "krakenling"` would have thrown on every frame.
   Krakenling is a wild pet, not a mob, so `drawMob`'s `m.kind` chain was not
   its home either. Only one location was ever possible.
3. **Crystal Golem's tame base is 0.25, but not "matching Golem's".** The spec
   said 0.25 "matching Golem's"; Golem's actual base is **0.50**. 0.25 was kept
   because it is the Rare-tier baseline every other Rare pet in the file already
   uses (Unicorn and all four dragons) — the number is right, only the stated
   reason was wrong.
4. **Every rostered Salamander King is checked for starvation, not just the
   active one.** The spec gated *feeding* on being the active companion but did
   not say which pets the rampage check walks. Checking only the active one
   would mean a benched King rampaged the instant it was brought back out, with
   no way to have prevented it. Feeding still works exactly as specified — select
   the pet, then Feed.
5. **`last_fed_at` persistence degrades instead of failing.** The feed clock is
   written to a `last_fed_at` column on the `pets` table, un-awaited and
   error-swallowing, and falls back to `tamed_at` (which *is* the spec's
   "tame-time on capture") when the column is absent. **A small v25 SQL update
   is needed for feeds to survive a reload** — `alter table pets add column
   last_fed_at timestamptz;` — but the game is fully playable without it and
   nothing can throw either way.

Also noted, no action taken: the bible **does** list Crystal Golem on its
MOUNTABLE PETS line, where the spec said it did not. No riding code was added
anyway, because riding is deferred for *every* species alike — the same
standing position v21 and v22 recorded for the dragons. Nothing to revisit until
mounting itself is built.

### 2026-08-13 (v24 — the intro card + real background/combat music)
No new species, no new biomes, no world colour touched. The rendering scope of
v24 is one screen that plays before the game does; the music rotation, the
combat switch and the audio file layout live in the README + commit message,
not here.
- **The intro card is a COVER, not a screen of its own.** The login card is
  already built and sitting underneath it — the same pattern the death and
  settings overlays use — so the card's *exit* is the crossfade rather than
  something that happens before one. Measured in real Chromium: at 2040ms the
  card is at 0.57 and the login at 0.43, at 2160ms 0.25 / 0.75. If those two
  ever stop overlapping, the crossfade has been broken back into a cut.
- **Pure typography, no image assets**, in the login screen's own language:
  Almendra Display gold for the two named lines, dim letter-spaced Barlow for
  the connective one, over the login's dark ground with the same warm radial
  behind it. Nothing here is new art — it is the logo treatment, reused.
- **Three lines, and the sentence itself is untouched**: "Hashbrown Studios" /
  "in collaboration with STG Records presents" / "RuneHaven". The line is the
  locked copy word for word; only where it wraps was a choice.
- **700ms fade+scale in (0.86 → 1), 1200ms hold, 700ms fade+scale out (1 →
  1.07)**, all on one eased `cubic-bezier(.22,.68,.28,1)` — never linear, and
  the exit deliberately mirrors the entrance rather than inventing a second
  motion. Traced frame by frame in real Chromium on a cold load.
- **BUG FOUND AND FIXED BY EYE: the login screen was briefly visible at load.**
  The transition sat on `#login` itself, so the initial hide *animated* — for
  the first few hundred ms you watched the login fade out underneath a card
  that had not faded in yet. The hide is now instant (`body.intro-hide`) and
  only the reveal is transitioned (`body.intro-exit`). Lesson, and it is the
  v9 draw-order lesson again in CSS: a transition you only want in one
  direction has to be scoped to that direction.
- **BUG FOUND AND FIXED BY EYE: the fade-in never ran at all.** The card comes
  out of `display: none`, and Chromium starts no transition from a
  display:none before-change style — so the entry class and the class that
  animates away from it collapsed into one and the card simply popped in. A
  `requestAnimationFrame` was NOT enough; it takes a synchronous layout read
  (`void introEl.offsetWidth`) to commit the entry state first. **Both of
  these looked completely correct in the harness** — jsdom has no computed
  transitions — which is exactly why they were caught in a browser and are now
  pinned by source assertions in `run4`.
- **Any keypress or click skips it, and the skip cannot fall through.** The
  card is the click target while it is up, the handler is inert once the exit
  has started, and `intro-lock` keeps the login's `pointer-events: none` until
  the card is fully gone. Proven, not assumed: `run4` clicks with a counter on
  the ENTER button, and the real-Chromium pass clicks at the exact coordinates
  of ENTER underneath — 0 triggers both times.
- **It plays every page load, deliberately.** No localStorage skip-forever,
  and `run4` asserts the intro code touches no storage at all.
- **⚠️ Nothing about the music is visible.** There is no now-playing readout,
  no audio cue in the HUD, and no visual tell that the combat track has taken
  over. That was not in the spec and is not obviously wanted, but it means the
  only feedback that the rotation is alive is the sound itself.
- **⚠️ The card is never seen by a returning player any differently.** It is
  the same 2.6s every load, skippable, with no shorter second-time variant —
  which is what "plays every time" asks for, but is the first thing to want
  changed if it starts to feel long.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent, or where it explicitly asked to be
told. All verified through the full gate (420/420 in `run4`, zero FAILs, `run3`
and `run5` clean) plus a real-Chromium pass — refinements to consider, not
unfinished work.
- **The track roles are the spec's own proposal, shipped as proposed and
  flagged here because the spec asked for exactly that.** `nu_metal.mp3` is the
  combat track; `Pop` / `Slower_Jamz` / `Long_Way_Home` / `song` are the
  four-track rotation, in that order; the sixth file is held out of both. If
  any of those roles is wrong, changing it is one line in `BG_PLAYLIST` or one
  string in the loop check — nothing else in the wiring depends on which file
  is which.
- **The held-out sixth track's filename appears nowhere in `runehaven.html`,
  not even in a comment.** That is what lets its gate be a blunt "this string
  is not in the file" rather than a judgement about what counts as wiring.
- **Line 2 carries "presents"** rather than giving it a fourth line of its own.
  The spec allowed 2–3 lines; a studio line, a connective line and the title is
  the shape that fits in three without splitting the title away from it.
- **Timings 700 / 1200 / 700ms** — inside the spec's 0.6–0.8 / 1–1.5 / 0.6–0.8
  windows, and picked at the middle rather than the edges. The **250ms skip
  exit** is not in the spec at all: a skip that took the full 700ms would not
  read as "straight to the login screen", and both halves of the crossfade are
  driven off that one number so they can never drift apart.
- **`z-index: 50`, above even the settings overlay's 40.** The card covers the
  whole app while it is up, and the settings panel is unreachable underneath it
  by definition.
- **The card scales with the v23 `--ui-scale` lever** — `#introCard > *` joins
  the existing zoom rule. Same decision v23 made for the two full-viewport
  overlays: the children scale, never the overlay.
- **The music check lives at the end of `update()`**, the per-frame game logic,
  with `musicCheckAt` as a next-check timestamp ~1s out. The spec said "in the
  main game loop... throttled to roughly once a second" and gave no mechanism;
  a timestamp is the same shape as every other throttle in this file, and
  `run4` asserts a second check inside the window re-fetches nothing.
- **Three new harness hooks** — `debugIntroInfo()`, `debugMusicInfo()` and
  `debugSetMusicState()`, beside the v21/v23 ones. The intro and playlist state
  are all top-level `let`s, which never land on `window`; copies, except the
  setter, which exists so the combat gate can place a linger window without
  waiting six real seconds.
- **Two v23 `run4` assertions were updated, not relaxed.** "No imagined
  music/SFX trigger points" pinned `playMusic` at *zero* call sites, which was
  the correct v23 state and is exactly what v24 was asked to change; it is now
  pinned at two (rotation + combat switch), with SFX still pinned at zero
  because no sound-effect files have been provided. The ENTER-gesture assertion
  follows `init()` into its new `if (AudioEngine.init()) playNextBgTrack();`
  shape and additionally pins it as the only `init()` call site in the file.
- **`AudioEngine` itself was not touched**, as instructed — the rotation is a
  layer on top. The one edit inside it is a three-line comment that said
  nothing in the game calls `playMusic` on purpose, which stopped being true.

### 2026-08-12 (v23 — QOL: settings menu, accessibility, credits, favicon)
No new species, no new biomes, no change to a single world colour. v23 is
quality-of-life and infrastructure — the keybind config object, the audio
engine and the persistence layer live in the README + commit message. Below is
only what changed about how the game LOOKS.
- **The settings panel is the existing panel language, reused, not a new one.**
  Dark `--panel` card, `--panel-edge` hairline, Almendra Display gold header,
  Barlow body, the same 5px radius and blur as Inventory/Crafting/Companions.
  The only new component is the tab strip, and it is the class-card selection
  treatment (gold border + gold text on the active one) at button scale. A
  settings menu that invented its own visual language would read as a
  different program bolted onto the game.
- **The entry point is a bordered text button under the tagline**, not a bare
  gear glyph — `⚙ SETTINGS` in dim text with a `--panel-edge` border that goes
  gold on hover, which is the login card's own idiom (`#connectBox summary`).
  It sits between the tagline and the name field, in the one place on that
  card where nothing had to move to make room.
- **Text size is ONE root-level lever, `--ui-scale`.** Small 0.88 / medium 1 /
  large 1.18, applied as `zoom` to the HUD, the panels, the toast, the HP bar,
  the settings card and the CHILDREN of the two full-viewport overlays. The
  children, not the overlays themselves, so `#login` and `#deathOverlay` keep
  their own full-screen flex layout and only their contents grow.
- **`#login` gained `justify-content: safe center`.** At "large" the login card
  outgrows the viewport, and centred flex content clips at the TOP of a scroll
  container instead of scrolling to it — the logo and the name field were
  unreachable. `safe` falls back to start-alignment only in the overflow case,
  so the default screen is pixel-identical. Verified in real Chromium at
  1280x820 both before and after.
- **Colourblind mode moves the GREENS and never the reds.** Deuteranopia kills
  red-vs-green; red-vs-blue survives it, so every pure green that pairs against
  a red becomes `#4bb8e8` — the mob HP bar (against `#c84838`), the weakened
  tame ring and its name tag, the HUD HP numbers, the player HP bar fill and
  the connection dot. The reds stay exactly where they are: shifting both ends
  would have been a whole second palette to keep coherent. Canvas side is
  `tameCol()` / `tameRgb()`, CSS side is the `body.cb` rules — two halves of
  one decision, change them together.
- **The gold pet HP bar and the gold-green downed arc were deliberately left
  alone.** Neither of them reads against a red — the v16 rule is that gold
  means friendly and red means hostile, which is exactly the distinction that
  survives deuteranopia already. Recolouring them would have cost the v16
  read for nothing.
- **Reduce motion is one honest toggle over the AMBIENT spawner only** — the
  motes, fireflies, embers, snow, butterflies, bugs and the forge chimney
  smoke. Combat, death and dive particles are untouched, because those are
  feedback: a player who cannot see a hit burst cannot read the fight. One
  switch serving both low-end performance and motion sensitivity, as specced,
  and it drains the existing particles rather than snapping them off — `run4`
  pins it at zero ambient particles alive after 11 simulated seconds.
- **Credits are the panel treatment again**, a dim letter-spaced role over the
  name, and both the credits list and the Collaborations list build from data
  arrays so swapping real names in is a one-line change, never a markup edit.
- **The STG Records logo keeps its `#e8e4da` backing and 6px padding.** The
  mark is near-black line work on a near-black field; on the dark panel
  without the pale plate it renders as an empty square. Confirmed by eye in
  real Chromium — the coin reads clearly on the plate. **Do not remove it.**
- **Favicon**: the approved hashbrown mark, icon only, embedded as the
  pre-built two-size (16 + 32) `.ico` data URI. No splash, no animation —
  that is explicitly a later version once the rest of the logo set arrives.
- **⚠️ The settings panel is reachable from the login screen and nowhere
  else**, which is exactly what the spec scoped. Once you are in the world the
  gear is gone with the login card, so a player cannot rebind a key, change
  text size or mute the game mid-session. This is the single most likely thing
  to want next; the panel itself is already a fixed overlay at `z-index: 40`
  above everything, so surfacing it in-game is a hotkey and a HUD button, not
  a rebuild.
- **⚠️ Nothing in the world canvas was seen rendered this version.** The login
  screen and all five settings sections were screenshotted in real Chromium,
  but entering the world needs live Supabase creds, so the colourblind swap on
  the tame ring / mob HP bar and the text-size lever on the HUD are proven by
  assertion (`run4`, `run5`) and not by eye. Worth one screenshot next to a
  weakened creature with the toggle on.
- **⚠️ `zoom` scales padding and borders with the text, not just glyphs.** That
  is what keeps the HUD boxes proportioned instead of bursting, but it means
  "large" is really a UI scale. On a short viewport the panels are `max-height:
  70vh` scrolling already, so nothing is cut off — but a very small screen at
  "large" will have the HUD taking noticeably more of it.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent, or where following its wording
literally would have shipped a half-applied feature. All verified through the
full gate (371/371 in `run4`, zero FAILs, `run3` and `run5` clean) —
refinements to consider, not unfinished work.
- **"11 keybind check sites" is 11 bindable ACTIONS across 13 lines, and all 13
  were converted.** The spec's own enumeration lists twelve checks for eleven
  actions — `interact` is checked twice, once as a single-press action and once
  as the held key that sustains the taming channel. On top of that its list
  omits the two keyup twins (`cancelTaming` on interact-up, `sendMove` on
  block-up, plus the raw `e.key === "Shift"` compare). Leaving those literal
  would have shipped a rebind that half-applies: rebind interact and the taming
  channel never cancels; rebind block and the pose never drops. Every site that
  keys off one of the 11 actions now reads `KEYBINDS`, and `run4` greps the
  source for both halves — the new lookups present, the old literals gone.
- **The arrow keys stay hardcoded as a second movement binding.** They are not
  one of the 11 actions and the spec said every other line at each site stays
  as it is, so `keys[KEYBINDS.up] || keys["arrowup"]` is the shape. Asserted, so
  a future pass does not "finish" them by accident.
- **Text size is `zoom: var(--ui-scale)`, not a root font-size.** Every size in
  the stylesheet is a px literal, so changing the root font-size moves nothing
  without rewriting each rule — which is the per-element override the spec
  explicitly ruled out. One custom property on `:root`, one rule, no duplicated
  numbers. 0.88 / 1 / 1.18 are tunables.
- **`#4bb8e8` for the colourblind green** and the matching `#2c6f96 → #4bb8e8`
  HP-bar gradient. The spec asked for a Deuteranopia-safe swap and gave no
  values; this is the existing `--runic` cyan family pulled toward blue so it
  cannot be confused with the runic tier colour it sits near.
- **Which contrasts count as "the handful".** Swapped: mob HP bar, weakened
  tame ring, weakened name tag, HUD HP numbers, player HP bar, connection dot.
  Not swapped: the gold pet bar and the gold-green downed arc (see above), and
  the biome palette, which has no red/green pair a player must tell apart.
- **Fullscreen is not re-requested on boot.** The API only works inside a user
  gesture, so a stored `true` cannot be honoured at page load without a click
  to hang it on. The stored value is what the panel last showed and the request
  itself only ever fires from the button. Flagged because "all settings persist"
  is true of the preference here, not of the state.
- **Default volumes 80 / 70 / 80 and all three unmuted.** Unspecified; music
  sits under SFX so a future track cannot drown combat feedback on first boot.
- **The HUD help line is now generated from `KEYBINDS`.** Not asked for, but it
  was a hardcoded "WASD move • SPACE attack • …" string that would have started
  lying the moment anyone rebound anything. `run4` asserts it re-renders as
  "TASD" after rebinding up to T.
- **Rebinding refuses duplicates rather than stealing the key**, with the reason
  said out loud in an inline message under the list — the spec asked for exactly
  this. ESCAPE and TAB are additionally unbindable: ESC is the capture-cancel
  key, and TAB would trap keyboard focus in the panel.
- **Credits placeholder is two `{role, name}` rows**, not three lines — "Created
  by [Your Name] and the RuneHaven development team" is one credit with one
  role, and splitting it would have made the array shape wrong for the real
  names it exists to receive.
- **`debugSettingsInfo()` and `debugAudioEngine()` — two new harness hooks**,
  beside `debugWorldInfo()` / `debugSetPlayer()`. `KEYBINDS`, `SETTINGS` and
  `particles` are all top-level `let`s, which never land on `window`, so PART
  F's gates cannot see any of them otherwise. Copies, except the deliberate
  live handle to the audio engine so its methods can actually be called.
- **`loadSettings()` resets to the defaults before reading storage**, which is
  what makes calling it a genuine reload of the subsystem — that is what the
  persistence gate leans on, and it is also correct behaviour for a key that
  was removed from storage.
- **`run4` installs a real in-memory `localStorage` for the persistence gate.**
  The shared harness header stubs it to a no-op, which cannot prove a round
  trip; the probe only replaces it if writes are not already sticking, so the
  header is untouched.
- **`run5` gained a v23 sweep** — every mob drawn weakened through both sides of
  the colourblind swap, and `updateParticles` through both sides of the
  reduce-motion gate. 660 → 718 coverage draws. Extend it whenever another
  colour or ambient effect learns a v23 twin.

### 2026-08-11 (v22 — Abyssal Hollow + Sunforge Caldera, Storm Dragon, Shadow Dragon)
Two more rare biome pockets and the last two dragons the bible lists. Nothing
here needed new art: both biomes are the proven pocket technique a fifth and
sixth time, and both dragons are one call each into the shared body that has
been sitting in the file since v18. Stats, counts and tame chances live in the
README + commit message; below is only how it all looks.
- **Abyssal Hollow** (rare DEEP variant, `B.ABYSSAL`). Palette
  `#182a36 / #162632` — the Underwater Caves' blue-grey rock taken down to
  roughly half its luminance and pulled colder still. The read is **below**
  the caves, not beside them: `#2f4a54` is a cave you have swum into,
  `#182a36` is the floor of the world. It is carved from `B.DEEP` on its own
  noise field, so the v21 dive is the only way in — **no new access logic was
  written for it at all.** That is not a shortcut, it is the point: every
  breath rule keys on `B.DEEP` specifically, so a Hollow tile is an air pocket
  exactly as a UWCAVE tile is, for free.
- **Hollow floor is the v21 cave floor made sparse.** Same three elements,
  three deliberate subtractions and nothing else: a heavier shadow pool
  (`rgba(4,10,16,0.46)` vs `0.34`), **one** fissure instead of two, and **at
  most one** bioluminescent speck behind a much higher gate (`0.86` vs `0.58`)
  instead of up to three, in a dimmer, greyer blue (`#4a96be` against the
  caves' `#8fe8f4`). Minimal bioluminescence is what the depth reads as.
  Still the **baked** speck-and-halo language, still deliberately NOT the
  drifting `mote` particle — the v18 rule that motes mark the two rare
  *surface* biomes and must not spread holds at a fifth and sixth biome.
- **A Hollow tile sits at sea-floor height (`h = -1`)**, same as UWCAVE and
  for the same reason: the plateau branch would otherwise raise the deepest
  point in the world out of the open ocean as a cliff-walled island.
- **Sunforge Caldera** (rare VOLROCK variant, `B.CALDERA`). Palette
  `#f2c884 / #eec27c` — plain volcanic rock `#5c3c3c` gone blinding. It is the
  brightest ground in the world after snow, and deliberately far more
  saturated than PEAK's `#ece7db`; the v6 PEAK→ROCK buffer already keeps snow
  42 tiles clear of the volcano, so the two can never touch and be confused.
- **The Caldera keeps the volcano cone's height.** Its carve happens *after*
  the volcano override (VOLROCK does not exist before then), and it inherits
  the cone's `h = 3 / 2` and the cone's erosion exemption. Left to fall
  through to the plateau branch it would have punched 2–3 level pits into the
  rim — the volcano silhouette is on this file's must-not-regress list, and
  the spec asked for hotter-looking VOLROCK, not a hole in the mountain.
  `run4` now hard-fails if any caldera tile drops below the cone.
- **Its cliff faces are its own hot tone**, `shade("#f2c884", 0.8 / 0.58)`,
  joining the VOLROCK and UNDERCAVE exceptions rather than wearing the cream
  `CLIFF_SW`/`CLIFF_SE`. Same v18 lesson: a biome-coloured tile with cream
  cliffs reads as a palette bug.
- **Caldera ground is the cave treatment inverted** — a *bright* inner pool
  (`rgba(255,240,206,0.30)`) instead of a dark one, two glowing crust cracks,
  and an occasional white-hot ember flake. Hard-edged flat fills only, no
  gradients; the heat comes from colour contrast.
- **The heat shimmer is the v8 lava shimmer, reused verbatim** — same
  wavering stroke, same rise cycle, own hash offsets, over a fainter and paler
  version of the lava glow. The spec said reuse a cheap one if it exists and
  skip it otherwise; it existed ten lines away. **No new particle system was
  built.**
- **Both dragons are one line of art each.** `DRAGON_PAL.storm` /
  `DRAGON_PAL.shadow` and `dragonV2()`'s `"storm"` (lightning flicker) and
  `"shadow"` (layered trail) branches were all pre-staged in v18 and have sat
  unused since, so the branches are `dragonV2(sx, sy, DRAGON_PAL.storm, t,
  "storm")` and its shadow twin, and nothing else. Ground species for the same
  reason all four dragons are — the shared body plants its claws on the
  baseline — so both inherit the walk bob, sun shadow, x+y depth sort and
  every v16 combat overlay with no special casing. `SPECIES_K` 1.30 each,
  matching their two siblings. All four call sites still pass `DRAGON_PAL.*`
  and the parameter is still named `PAL`, never `P` — re-grepped, no
  regression of the v18 collision.
- **⚠️ One of the three Storm Dragons in the test seed cannot be reached.**
  `B.PEAK` is in `BLOCKED` and always has been (Griffin has spawned there
  since v14), taming needs the player within 1.8 tiles, and the player can
  only stand on non-blocked ground. Measured over each creature's wander
  ellipse: the three sit 1.32 / 1.66 / **2.73** tiles from the closest point a
  player can occupy, so two are tameable and the third can be seen from the
  rocks below and never caught. The locked spec pins the spawn to `B.PEAK`, so
  this follows it exactly rather than second-guessing it, and it is now
  measured and printed by `run4` on every run — with a hard failure if the
  count ever reaches zero. **This is the thing most worth revisiting.** The
  fix, if one is wanted, is a walkable-adjacency filter on the spawn search,
  not a different biome — but that changes which tiles qualify and would need
  re-measuring.
- **⚠️ Nothing marks either pocket from outside it.** The Hollow is found
  exactly like the Underwater Caves — an ordinary stretch of dark sea with
  somewhere inside it — and the Caldera is a bright patch you walk into on the
  volcano's flank. Consistent with every prior pocket, but the Caldera is the
  first one that is genuinely *visible* at distance, since it is the brightest
  ground in the world sitting on a raised cone. Worth a screenshot to check it
  reads as heat rather than as snow on the volcano.
- **⚠️ Caldera tiles carry no ore.** `featureTypeAt`'s VOLROCK branch (iron at
  0.92, runic at 0.992) does not extend to `B.CALDERA`, so the carve quietly
  removes ~175 tiles' worth of chances from the volcanic band. That is the
  spec following its own explicit exclusion — dragonsteel acquisition from the
  Caldera is deferred until there is a reason to visit beyond the dragon — but
  it means the Caldera is currently scenery with no resource of its own.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent. All shipped and verified through
the full gate (324/324 in run4, zero FAILs) — refinements to consider, not
unfinished work.
- **The Abyssal Hollow wins the overlap with the Underwater Caves.** Both are
  carved from `B.DEEP` on independent fields, so some tiles satisfy both and
  the spec never says which takes precedence. The Hollow is tested first, so
  the rarer, deeper biome wins: letting the commoner one pre-empt it would
  make the Hollow rarer than its own threshold says and would chew holes in
  its pockets. Cost, measured: UWCAVE 1677 → **1619** tiles, 21 → 22 pockets,
  every one still reachable inside a single bare tank (max crossing 90 of a
  138-tile budget). Dark Forest is still exactly 763, so `run4`'s pin holds
  untouched.
- **`ABYSSAL_RARITY = 0.90` and `CALDERA_RARITY = 0.85`** — both the spec's
  proposals, kept. Measured: the Hollow is **965 tiles, 3.1% of the deep sea,
  across 13 pockets** (largest 694), against the caves' 5.2% — genuinely
  rarer, which was the stated intent. Every one of the 13 is reachable on a
  bare tank (max crossing 39). The Caldera is **175 tiles in 3 pockets**
  (largest 137) out of 1120 VOLROCK, and all 175 are walkable from spawn
  without diving — that is a `run4` assertion, not an observation.
- **The Caldera inherits VOLROCK's cone height and erosion exemption.** The
  spec says nothing about height. There were two defensible readings — the
  v18 precedent where an UNDERCAVE pocket drops to plateau height and reads as
  a recessed bowl, or keeping the cone — and the volcano silhouette being on
  the must-not-regress list settles it. Flagged because "caldera" does mean a
  crater, so a deliberate bowl is a legitimate thing to want instead; it would
  be one line, and `run4`'s pit assertion would need inverting.
- **Palette hexes for both biomes.** The spec gave directions ("near-black
  blue, minimal bioluminescence, sparse" / "near-white/orange glow") and no
  values. Picked to sit clearly apart from every neighbour: the Hollow from
  UWCAVE and deep water, the Caldera from VOLROCK, LAVA and PEAK.
- **Logging in on an `B.ABYSSAL` tile brings you back already diving.** v21
  added that guard for UWCAVE because surfacing into a ring of blocked deep
  water is a softlock; a Hollow tile is the same shape of tile, so leaving the
  guard UWCAVE-only would have shipped it with a second hole. Not new access
  logic — the existing guard, made whole.
- **`count: 3` for both dragons,** matching Fire and Water Dragon. The spec
  locked stats and tame chance but not density.
- **`debugSetPlayer()` now snaps the camera when it sets a position.** The
  camera eases toward the player at `dt*6`, so a harness that moved the player
  across the map and pumped a handful of frames was still rendering the tiles
  around SPAWN — every on-camera branch it meant to reach silently never ran.
  This is the same assignment login and respawn already make, and it is what
  lets `run5` actually execute the Caldera's animated shimmer (verified: 852
  draws, where before the change it was 0).
- **`run4`'s underwater reachability BFS now treats `B.ABYSSAL` as free to
  cross but never as a starting point.** Left alone it would have seeded the
  search from Hollow tiles as though they were dry land and reported the
  caves as far closer to shore than they are — a silently weaker test, not a
  failing one, which is the kind worth catching.

### 2026-08-10 (v21 — Underwater Caves, the dive mechanic, Water Dragon, Sea Serpent)
A fourth rare biome pocket, two new creatures, and the first time the player
can be somewhere the world previously refused to let them stand. Breath
numbers, drowning damage, the Diver's Charm recipe and both creatures' combat
stats live in the README + commit message; below is only how it all looks.
- **Underwater Caves** (rare DEEP variant, `B.UWCAVE`). Palette
  `#2f4a54 / #2c4650` — the point is that it reads as **rock that happens to
  be underwater**, not as more sea. Far greyer and darker than deep water's
  `#2c5a72`, and pulled cold/blue away from the Underground Caves' warm
  `#4a453e`, so the two cave biomes can never be mistaken for one another.
- Cave floor is the v18 cave language taken cold: a dark inner diamond
  (`rgba(8,18,26,0.34)`), two hard fissure strokes, and up to three
  **bioluminescent accents** — hard-edged blue speck (`#8fe8f4` / `#5fc4d8`)
  over a flat square halo. **That accent is the ENCHANTED FOREST UNDERGROWTH
  treatment recoloured, deliberately NOT the drifting `mote` particle kind.**
  Motes mark the two rare *surface* biomes (v17) and the v18 rule that they
  must not spread to a third stands — this is the *baked* glow language, which
  was always a separate thing. Do not merge them.
- **A cave pocket sits at sea-floor height (`h = -1`), like the water around
  it.** Without that it would fall through to the plateau-noise branch and
  rise out of the open ocean as a cliff-walled island — the exact opposite of
  the read. It also means a UWCAVE tile never draws a cliff face, which is
  correct: the caves are a hole in the sea, not a step in the land.
- **The surrounding deep water is unchanged and still blocked.** That is the
  whole composition: an ordinary-looking stretch of dark sea that you now
  discover has somewhere inside it. Nothing marks a pocket from the surface —
  found, not signposted.
- **Water Dragon is one line of art, not new art.** `dragonV2()` and
  `DRAGON_PAL.water` were both pre-staged in v18 (including the water
  variant's fin flashes and rising bubbles), so the branch is
  `dragonV2(sx, sy, DRAGON_PAL.water, t, "water")` and nothing else. A ground
  species for the same reason Fire Dragon is — the shared body plants its
  claws on the baseline — so it inherits the walk bob, sun shadow, x+y depth
  sort and every v16 combat overlay with no special casing. `SPECIES_K` 1.30,
  identical to its fire sibling. This is what pre-staging the palette bought.
- **Sea Serpent**: approved concept art ported verbatim, not redrawn — only
  the v15 port convention applied (`sx`/`sy` → `(0)`, since drawMob's chain
  runs inside the body transform, exactly as goblin/troll/bandit/wraith do).
  Two cresting coils with phase-offset wave motion, dorsal spine spikes, a
  reared neck and finned head, and its own rising bubbles. `MOB_K` **2.60** —
  by far the largest thing in the roster — with `MOB_TALL` 15, a low-profile
  body whose overlays sit above the reared head rather than the coils.
- **Diving cue: three pale bubbles rising off the local player and fading.**
  Local-player only, like every v16 combat overlay, because no other player's
  dive state is synced. It reuses the Sea Serpent's own bubble treatment (thin
  stroked ring, no fill, no gradient) rather than inventing an effect, and it
  is deliberately not a mote.
- **HUD gains a breath readout**, and only when it means something — while
  diving, or while it is still refilling afterwards. It turns red and reads
  DROWNING at zero. `F` is now in the help line.
- **⚠️ Nothing renders differently underwater.** There is no blue wash, no
  darkening, no surface line above the diver — a diving player is drawn
  exactly as a walking one, plus bubbles. That was not in the spec and adding
  it is a real rendering-architecture question (it would have to compose with
  the day/night light pass), so it was left alone. It is the most likely thing
  to want next: right now the read that you are *under* the water rather than
  on it comes entirely from the terrain and the bubbles.
- **⚠️ The Sea Serpent's `MOB_TALL` of 15 is a starting estimate.** The art is
  ~28px tall at native scale and 2.6× that drawn, so the "!" tell and the HP
  bar sit close to the head rather than clear above it. It reads, but it is
  the one number here most worth checking against a screenshot.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent, or where following it literally
would have contradicted its own stated intent. All shipped and verified
through the full gate (282/282 in run4) — refinements to consider, not
unfinished work.
- **The movement gate is a DEEP-only exception, not the literal line the spec
  printed.** The spec wrote `if (me.diving || !BLOCKED.has(...))` and then, two
  sentences later, said "B.PEAK and B.LAVA stay blocked regardless of diving
  state — this is specifically a deep-water exception, not a general noclip."
  The literal line is a general noclip: it would have let a diving player walk
  onto lava. Shipped the stated intent as `diveBlocked(b)`, which is BLOCKED
  with the single `B.DEEP` exception, and `run4` now asserts peaks and lava
  stay shut while diving.
- **`UWCAVE_RARITY = 0.82`** (the spec's proposal, kept) — 1677 tiles in the
  test seed, 5.4% of the deep sea, across **21 separate pockets**, the largest
  320 tiles. Seven pockets touch shore directly and every one of the 21 is
  reachable inside a single bare 30s tank; 19 are reachable *and returnable*
  on one tank. Those are now assertions in `run4`, not observations, because
  an unreachable cave here loses more than a merely rare one elsewhere.
- **The Sea Serpent art block in the spec had a duplicated `else if (kind ===
  "sea_serpent") {` header and one extra closing brace** — a copy-paste
  artifact, not a second branch: inserted as written it is a syntax error. The
  body itself is unambiguous, so it was used once, verbatim.
- **Cave palette `#2f4a54 / #2c4650`** and the shadow/fissure/accent values.
  The spec asked for "desaturated blue-grey rock, sparse bioluminescent
  accents" and gave no hexes. Picked to sit clearly apart from both deep water
  and the warm Underground Caves.
- **The bioluminescent accent is the BAKED Enchanted-Forest undergrowth
  language, not the drifting `mote` particle.** The spec said "reuse the
  particle/glow language already established for Enchanted Forest's motes,
  shifted toward blue"; the v18 rule says motes must not spread to a third
  biome. The baked speck-and-halo satisfies both, and is what the Enchanted
  Forest floor actually uses.
- **`B.UWCAVE` forced to `h = -1`.** The spec never mentions height. Every
  other water tile is -1 and the plateau branch would otherwise raise a cave
  pocket into an island — only one reading is sensible.
- **Deep water is NOT in `SLOW`.** Diving happens at full walking speed, which
  is what the 30s-tank reachability numbers above are measured against. A
  swim-speed penalty would be a real design change and would need those
  numbers re-measured.
- **The Diver's Charm is designed content, not bible content** — the bible
  names no diving gear at all. It is an *item*, not a pet/mob/biome/location,
  so it is not the kind of thing the never-invent rule forbids, but it is
  flagged here explicitly. Its slot (`me.charm`) is a third equip slot built
  on the armor slot's exact pattern.
- **The charm's equipped state is session-local, deliberately not persisted.**
  `savePlayer()` writes a fixed column list and the players table has no
  column for it; adding one is a schema change this build has no way to
  verify. The charm itself lives in the inventory, which *is* persisted — only
  which slot it sits in resets, like starting each session surfaced and full
  of air. On death the slot is cleared without pushing a second drop, since
  the item was already dropped with the inventory (unlike the armor slot,
  which duplicates — pre-existing, left alone).
- **Surfacing on deep water is refused, not auto-pushed.** The spec offered
  either. Refusing is one branch and cannot fail; a push has to pick a
  destination tile and can. The toast says why.
- **Two related states the spec didn't cover, both fixed the obvious way:**
  respawning clears `diving` and refills breath (otherwise drowning respawns
  you flagged as diving on dry land, where breath never refills), and logging
  in *on* a UWCAVE tile brings you back already diving (otherwise you surface
  into a ring of blocked water).
- **Sea Serpent tunables:** 1.8 attack range / 1900ms cooldown / aggro 7 /
  leash 12 / move 1.5 / count 3, dropping `runic_stone ×2 @80%` and
  `iron_bar ×2 @90%`. Only HP, damage and windup were locked. Loot is existing
  materials at a generous rate because the bible's "rare aquatic loot" has no
  dedicated item and inventing one was explicitly not this version's job.
  Water Dragon's `count: 3` matches Fire Dragon's.
- **`debugSetPlayer()` — a new harness hook** beside `debugWorldInfo()`. PART F
  requires proving the dive gate end to end, and `me` is a top-level `let` that
  never lands on `window`; without a way to place the player, none of it is
  reachable. It writes only fields the game already writes every frame.
- **The bubble cue was built, though the spec marked it optional.** It is the
  only thing on screen that distinguishes diving from walking, and `run5` now
  covers both it and the real `drawPlayerEntity` branch that calls it.

### 2026-08-09 (v20 — Ruins as repeatable structures + scattered Safe Zones)
No new species, no new mobs, no palette changes. The single hand-composed Ruin
becomes six of them, scattered, and the bible's "Other Safe Zones" arrive as
four rest points. Separations, search budgets and the placement rules live in
the README + commit message; below is only what changed about how the world
READS.
- **The Ruin stops being a landmark and becomes a structure you find.** v19
  placed one Ruin by angle-and-radius from the Tower, which kept it orbiting
  the town centre at a fixed distance — it read as part of the spawn hub's
  furniture rather than as somewhere out in the world. Six clusters now place
  by the same hashed sampling the wilds and mobs use, so they land anywhere
  the island has room. Measured in the test seed: centres 45–52 tiles apart,
  spread across all four quadrants, none within 61 tiles of spawn.
- **The hand-composed ruin composition is untouched — it is now built six
  times.** `buildRuinPieces()` → `buildRuinCluster(center)`, every piece still
  at its exact v6 offset from the cluster centre. The user declared that
  composition DONE and it must never be altered; repeating it is not altering
  it. All six clusters are deliberately identical, which is what makes them
  read as the same lost civilisation rather than six unrelated set pieces.
- **New set piece: the dark dungeon entrance**, one per cluster, set into the
  gap in the north wall run (the wall segments sit at x −2.4/−1.4/−0.4 and
  1.6/2.6, so +0.6 is the doorway). Two jambs carrying a lintel, ~34px tall
  (≈3 tiles at `IH2` 11) — the tallest thing in a cluster — over a flat
  near-black trapezoid mouth that tapers inward as it rises. Stone is
  `#8f8878` / lintel `#9c9484`: the same ruin stone taken down in value, so it
  reads as this architecture gone deeper and colder rather than as a
  different material. Hard-edged flat fills only, standard 0.72/0.55 facet
  split via `drawBox` — the mouth is dark because it is a dark colour, not
  because it is blurred. Bible-supported ("Ruins — ... dungeon entrances");
  purely visual, nothing behind it is enterable this version.
- **Other Safe Zones read as clearings, not as buildings.** Four of them,
  each a radius-8 disc of plain grass on level ground with the existing ruin
  stone well as its only anchor — the same well art, reused, no new drawing
  code. Deliberately quiet: a rest point should read as somewhere the land
  opens up, not as another structure competing with the Ruins.
- **The clearing is guarded like the RUINB carve** (`!BLOCKED`, not water), so
  a zone that lands on the coast keeps its shoreline instead of painting grass
  out over the sea. Two of the four do exactly that in the test seed.
- **⚠️ Two of the four Safe Zones sit on the coastline** — ~15% of their disc
  is water. Placement tests land fitness on the CENTRE tile only, which is
  what the exhaustive 57,600-tile (240×240) scan behind this spec measured, so
  this follows the spec exactly rather than second-guessing it. The result is
  defensible (a coastal rest point by the water reads fine) but if a fully
  inland clearing is wanted, the fix is a footprint check rather than another
  separation number — and it would need re-measuring, since it changes which
  spots qualify.
- **⚠️ No boundary ring on the scattered zones.** The Spawn zone has its gold
  dashed ellipse; these have only the grass edge and the HUD's safe-zone
  indicator. The spec listed the well and the clearing as the whole visual
  treatment, so nothing was added beyond it. Worth a look — the protected
  radius and the grass radius are identical (8), so the green edge *is* the
  boundary, but it is a softer read than the ring.
- **RUINB ground now covers six pockets instead of one** — 63–69 tiles per
  cluster, 408 total. Golem (RUINB-only) and Bandit both reach more than one
  cluster in the test seed, so the ruin biome's creatures are spread across
  the world rather than stacked in a single spot.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent. All shipped and verified through
the full gate — refinements to consider, not unfinished work.
- **Ruin-to-Ruin separation set to 40.** The spec pins Ruin-to-Zone at 24 and
  every zone separation at 40, and says the Ruins' own separations are
  unchanged — but v19 had a single Ruin, so a Ruin-to-Ruin number never
  existed to carry forward. 40 matches the zone-to-zone value and puts ~35
  tiles of open ground between two 4.5-tile footprints. Measured result: the
  closest pair lands at 45.1, so the constraint is not the binding one.
- **Safe Zone protected radius = clearing radius = 8, one constant.** The spec
  gives the radius-8 clearing and says `inSafeZone()` extends to the zones,
  but never states a separate protection radius. Using one number for both
  means the visible green circle IS the safe area, with no invisible margin in
  either direction. (The Spawn zone deliberately keeps its own arrangement,
  where the grass disc is 6 tiles wider than the protection.)
- **The clearing also flattens terrain to `h = 0`,** like the Spawn zone does.
  The spec says "grass clearing" and nothing about height; a well straddling a
  three-level cliff step would not read as a clearing. Setting `h = 0` also
  puts the whole disc below the `h >= 1` edge-erosion branch, so no erosion
  exemption was needed — one change instead of two.
- **The dungeon entrance's placement, size and two stone colours** are visual
  tunables the spec left open (it specified only "two jambs, a lintel, a flat
  near-black trapezoid mouth, ~2.5–3 tiles tall, darkened ruin stone"). The
  wall-run gap was chosen because it is the one spot in the locked composition
  that is already empty, so nothing had to move to make room.
- **FIX 3 resolved by not re-seeding, not by widening the budget.** The
  wilds/mobs pattern folds `placed` into the hash offset, restarting the
  candidate stream from `a = 0` after every success; under the Ruins' tighter
  constraints that is what exhausted the search on the sixth cluster. One
  fixed stream swept once is the smaller change of the two the spec offered,
  and it also stops the search re-testing candidates it already rejected.
- **`debugWorldInfo()` now also exports `RUINS`, `OTHER_SAFE_ZONES`, the five
  placement constants, mob/wild home spots and the ruin set-piece list** (all
  copies). Same reason as v19's landmark export: these are top-level `let`s
  and `const`s, which never land on `window`, so PART C's proof gates cannot
  see them any other way.
- **`run4`'s Dark Forest pin re-measured to 763, not carried over.** PART C
  required this explicitly. 875 → 763 because six RUINB carves (not one) and
  four grass clearings now take more tiles from the moisture band. The
  invariant being guarded is unchanged — the rare-variant noise fields still
  never touch it; only landmark overrides do, as they always have.
- **`run5` gained a ruin set-piece sweep** (`RUINPIECE_LIST`), covering all
  eight kinds at synthetic coordinates and then every piece the live world
  actually built. Clusters now sit far from spawn, so the 5-frame boot is no
  longer guaranteed to draw a single one — exactly the gap that sweep exists
  to close. It also hard-fails if a listed kind was never built.

### 2026-08-05 (v19 — world scale-up, N 80 → 240)
No new art and no new species. The island itself is 3x wider in each direction
(9x the area), and everything that was measured in absolute tiles moved with it.
Entity counts, search budgets and the density rule live in the README + commit
message; below is only what changed about how the world READS.
- **The cramped island is FIXED — it was a scale problem, not a content
  problem.** v17/v18 kept adding biomes and species onto an 80x80 dev-scale
  map, so every new region landed shoulder-to-shoulder with the last one.
  Growing the map and rescaling the distances (rather than thinning content)
  is what buys back the space between things.
- **Rare-biome pockets are now large enough to be places, not patches.** The
  three v17/v18 overlays sample their own noise field; that field's wavelength
  went `/4` → `/20` — 5x, deliberately more than the map's own 3x, so a pocket
  grows faster than the world around it. Measured in the test seed: Enchanted
  Forest 9 distinct regions (largest 220 tiles, vs 64 tiles across the WHOLE
  old map), Sacred Meadow 4, Underground Caves 8. The spec's back-off
  condition — "only one or two enormous blobs per biome" — did not trigger, so
  `/16` was not needed. The rarity thresholds are untouched, so each variant's
  share of its parent biome is exactly what it was; only pocket size and count
  moved.
- **Landmark separation scales with the world.** Volcano/Mount/Ruin now place
  at 75/72/57 tiles from the Tower instead of 25/24/19, with every
  minimum-separation buffer tripled to match. Verified in the test seed that
  all three actually found a valid spot rather than silently exhausting their
  12 attempts and shipping wherever the last try landed — that failure mode is
  now a `run4` assertion, not a hope.
- **Volcano and mountain keep their silhouettes.** Cone rim, lava core, the
  VOLROCK band and the PEAK→ROCK buffer that keeps snow off volcanic rock
  (the 2026-07-11 "no transition" fix) all tripled together, so the landmark
  reads at the same proportion of the world it always did rather than becoming
  a pinprick on a bigger map.
- **Safe zone still reads as plain grass**, at `SAFE_RADIUS` 27 instead of 9 —
  the full-override radius, the height flatten and the erosion exemption all
  scaled together, verified by spot-checking tiles out to the new radius.
- **⚠️ The Eternal Tower now sits INSIDE the safe zone.** Spawn and Tower are
  pinned to `N/2` with fixed offsets (18 tiles apart), and the locked spec
  explicitly said not to change them — so as `SAFE_RADIUS` went 9 → 27 the
  zone grew out past the Tower. The spawn hub is now a compact cluster in a
  much larger world instead of a spread the size of the map. Nothing breaks
  (mobs were already excluded far past the Tower), but it is a visible change
  in how the centre reads and is the most likely thing to want revisiting.
- **⚠️ The baked terrain canvas is now 10604x5414px (~57 Mpx, ~219 MB) —
  up from 3564x1894 (~6.8 Mpx, ~26 MB).** `bakeTerrain()` paints the whole
  map into one offscreen canvas at boot; that is inherent to N and the spec
  did not raise it. Within desktop Chrome/Firefox limits, but it is well past
  what mobile Safari will allocate, and boot cost rose ~290ms → ~300ms in the
  harness (which stubs the actual painting, so the real-browser cost is
  higher). Flagging rather than fixing: chunking the bake is a rendering
  architecture decision, not a tunable, and inventing one was not in scope.
- **Ambient decor did not scale and now reads thin.** Grazing rabbits (3),
  the Tower's circling birds (3), butterflies, torches and fences are all
  fixed counts and none of them appear in the spec's density list, so they
  were left exactly as they were — across 9x the area they are now much
  sparser than before. Deliberate (following the spec's explicit list), not
  an oversight, but worth a look next pass.

## JUDGMENT CALLS THIS VERSION
Calls made where the locked spec was silent or where the world's new size broke
an assumption it didn't mention. All shipped and verified through the full gate
— these are refinements to consider, not unfinished work.
- **"Safe-zone grass flatten, first/second check" resolved to three sites, not
  two.** The spec's table lists one `SAFE_RADIUS + 2` → `+6` and one
  `SAFE_RADIUS + 3` → `+9`, but the code has the `+2` pattern twice (the
  biome grass override in `biomeAt` and the height flatten in `rawHeight`) and
  `+3` twice. Applied the spec's mapping to every safe-zone grass/flatten
  site — `+2`→`+6` on both, `+3`→`+9` on the erosion exemption — since any
  other split would leave the grass disc and the flat disc different sizes.
- **One extra distance check found and scaled 3x**, under Part B's explicit
  catch-all: the grazing-rabbit spawn exclusion, `SAFE_RADIUS + 3` → `+9`.
  It is the same category as the wild-pet and mob exclusions the spec listed.
- **Spawn-search budgets scaled by AREA (9x), not by Part B's 3x** — wilds
  4000 → 36000, mobs 600 → 5400. These are counts of random samples taken
  across the map, so samples-per-tile is the invariant that has to hold; at 3x
  the cave and ruin species fell short of their new counts purely because the
  search ran out. Costs ~12ms of boot. Not a design number.
- **Glow Moth reaches 7–9 of its 9 target, run to run** — Underground Caves
  are only ~90 tiles and wilds must sit 3 tiles apart, so the last one or two
  are geometry-limited, not budget-limited. Left as is; raising it would mean
  either more cave tiles or tighter spacing, both real design changes.
- **`debugWorldInfo()` now also exports `SAFE_RADIUS`, `SPAWN`, `TOWER` and the
  three landmark positions** (as copies). Part E requires proving the landmarks
  actually placed, and like the biome ids they are lexically scoped consts that
  a harness cannot otherwise see.
- **The three harnesses no longer sleep a fixed 200ms after clicking ENTER;
  they wait for the login screen to actually hide.** At the new scale boot takes
  ~300ms, so the old fixed sleep expired *before* login finished and every
  assertion after it silently ran against a world that was never entered —
  `run3` still printed `CAUGHT ERROR: none` while testing nothing. This was
  found and fixed during this build; it is the single most important change in
  the harnesses.
- **`run4`'s scale-bound pins were updated, not relaxed.** "Dark Forest band
  untouched" was pinned at `dark === 1` — a true value only at N=80 — and is
  now pinned at `dark === 875`, the same invariant at the new scale. The
  density table was updated to the v19 locked numbers with the same
  exact-value style v18 used.
- **The Dark Wraith is now asserted rather than excused.** v18 shipped with an
  open note that it could not be tested because Dark Forest was a *one-tile*
  band in the test seed. The scale-up fixed that as a side effect — the same
  moisture logic over 9x the tiles yields an 875-tile band, and the wraith now
  reliably spawns 6x — so the gap is closed and held closed by a real
  assertion. Shadowfox (Dark Forest-only too) benefits identically but keeps
  its presence roll, so it still can't be asserted.

### 2026-08-04 (v18 — Underground Caves, Fire Dragon, Glow Moth, Dark Wraith)
A third rare biome pocket and three new creatures. Density counts, combat stats,
tame chances and the Dark Wraith's ranged mechanism live in the README + commit
message, not here — below is only how it all looks.
- **Underground Caves** (rare ROCK/PEAK variant, `B.UNDERCAVE`). Palette
  `#4a453e / #474239` — the parent Rock hue with the warmth and the value taken
  out of it, so a cave pocket reads as a **hole punched in the highland**, not
  as one more shade of rock. Its cliff faces are the cave tone shaded on the
  locked 0.8 / 0.58 ratio, **not** the cream `CLIFF_SW`/`CLIFF_SE` — a dark tile
  wearing cream cliffs read as a palette bug in every test frame.
- Cave ground is a deep shadow pool (`rgba(12,10,16,0.34)` inner diamond), two
  hard fissure strokes, and a sparse warm mineral glint with a flat halo.
  **Hard-edged flat shapes only, no gradients** — same rule the Enchanted Forest
  undergrowth follows.
- **Caves deliberately do NOT get drifting motes.** Motes mark the two rare
  *surface* biomes (v17); spreading them to a third would destroy the "you have
  found somewhere rare" read that earns them. Caves carry their identity through
  value and shadow instead. Do not merge these treatments.
- A cave pocket carved out of a snow PEAK loses the peak height rule and drops
  to plateau height, which reads as a recessed bowl in the massif. That is
  wanted, not a bug — it is what makes the cave mouth legible from above.
- **`aura()` — new shared render helper** (pulsing radial wash + ground ellipse
  + rising diamond motes). Takes an `"r,g,b"` triplet rather than a css colour
  because every stop composes its own alpha. Used by the Dark Wraith now, built
  to be reused by Elder-tier content later.
- **`dragonV2()` + `DRAGON_PAL` — one shared dragon body, four palettes**
  (water / fire / storm / shadow) with only `fire` wired up this version, so
  later dragons need no rework. Its palette parameter is named **`PAL`, never
  `P`** — `P` is this file's global polygon helper and shadowing it would
  silently break every draw call in the body. (`PAL` shadowing the biome-palette
  global inside that one function is harmless; nothing in there reads a biome
  colour.)
- **Fire Dragon**: approved concept art ported verbatim. It is a **ground
  species** — the art plants its claws on the baseline — so it inherits the
  standard walk bob, sun shadow, x+y depth sort and every v16 combat overlay
  with no special casing. `SPECIES_K` 1.30, the reference-sheet hatchling scale.
- **Glow Moth**: `SPECIES_K` 0.32, the smallest thing in the roster. Its warm
  radial gradient is the one place a gradient is correct here — it is a light
  source, not a surface. That same colour is reused as the light it casts: while
  it is the active pet the **local player's own light widens 150→215 and warms
  to `rgba(244,232,160,…)`**. It is deliberately not a second light entity — no
  stacking, no toggle, on while active — so it can never double-expose a scene.
- **Dark Wraith**: incorporeal read — 86% alpha body, drifting tatter fringe,
  violet eye squares with a soft square halo, and the new `aura()` beneath it.
  Ported into `drawMob`'s in-transform chain with `sx`/`sy` substituted for
  `(0)`, the same v15 port convention goblin/troll/bandit already use.
  `MOB_K` 1.30, `MOB_TALL` 4.
- **The wraith's ranged strike is a visible bolt**, drawn *after* the body and
  *outside* the body transform so it reads as reaching the target rather than as
  part of the silhouette — a 240ms violet line that fades out. Without it a hit
  from 4.5 tiles away has no visual cause at all. The v13 fairness rule is
  untouched: the amber "!" still plays for a full 600ms first.

## JUDGMENT CALLS THIS VERSION
Rendering-scope calls made where the spec was silent. All shipped and working —
these are refinements to consider, not unfinished work.
- **Cave palette `#4a453e / #474239`** and the shadow/fissure/glint values. The
  spec asked for "desaturated rock, deep shadow, sparse ambient light" and gave
  no hexes. Picked to sit clearly apart from volcanic `#5c3c3c` (warm) and plain
  Rock `#b3a993` (light).
- **`UNDERCAVE_RARITY = 0.80`** — yields 41 cave tiles in the test seed, 8.2% of
  the Rock/Peak pool, deliberately between Sacred Meadow's 3.7% and Enchanted
  Forest's 12.4%. Pure tunable; raise it for rarer caves, lower it for more.
- **Fire Dragon as a ground species, and Glow Moth as a flier at `alt: 12`**
  (matching Wind Sprite). Neither was stated; both follow from the supplied art.
- **`GLOW_MOTH_LIGHT_R = 215`** against the unlit default of 150. "A soft
  radius" was the whole brief — this is a ~43% widening, tunable either way.
- **240ms bolt lifetime** for the wraith's ranged strike.

### 2026-07-31 (v17 — Enchanted Forest, Sacred Meadow, and three new species)
Two rare-variant biomes and three new creatures. Biome rarity thresholds, tame
chances, time gates and the two new gatherables' mechanics live in the README +
commit message, not here — below is only how they look.
- **Enchanted Forest** (rare Forest variant). Palette `#55736a / #527066` — the
  canopy is **deliberately desaturated**, green pulled toward slate-teal, and
  the trees use their own facet set (`#6a9086 / #557a72 / #3d5c58`, violet-grey
  trunk). That desaturation is the whole point: it is what lets the
  bioluminescent undergrowth read. If a future pass "fixes" the canopy back to
  forest green, the glow disappears into it. Undergrowth is baked into the tile
  as hard-edged teal specks with a flat halo — **no gradients**, the shimmer
  comes from colour contrast, per the flat-shaded rule.
- **Sacred Meadow** (rare Meadow variant). Golden dawn palette
  `#cfc079 / #ccbd75`, warm grass strokes, occasional gold bloom, and a soft
  light-shaft treatment — a pale wedge laid across the tile. The shaft is a
  hard-edged polygon, not a bloom or blur; it reads as a shaft of light, and
  keeping it hard-edged is what keeps it inside the art language.
- **Drifting motes** are a new particle kind (`mote`): twinkling square core +
  square halo, rising slowly, teal in the Enchanted Forest and warm gold in the
  Sacred Meadow. **These are not fireflies.** Fireflies are gold, forest/dark
  forest only, and night only; motes run day and night and mark the rare
  biomes. Do not merge the two treatments — a mote appearing in plain Forest at
  night would destroy the "you have found somewhere rare" read.
- **Stag / Unicorn / Lightfox**: approved concept art inserted verbatim into the
  `drawSpecies` chain in the existing `P`/`R`/`EY` helper convention — ported,
  not redrawn or reinterpreted. `SPECIES_K` ratios from the reference sheet:
  Stag 1.15, Unicorn 1.30 (tallest ground pet after Shadowfox/Golem), Lightfox
  1.05. All three are ground species, so they inherit the standard walk bob,
  sun shadow, x+y depth sort, and every v16 combat overlay (gold HP bar, lunge,
  downed ring) with no per-species special-casing.
- **Two new gatherable node silhouettes**, both deliberately unlike the ore
  nodes so the 2026-07-07 "everything is grey cube debris" problem does not come
  back: **Rare Herb** is a swaying frond cluster with pale seed heads — plant-
  shaped, no rock base; **Magic Essence** is a hovering violet wisp over a small
  mossy stone, with orbiting motes tying it to the Enchanted Forest floor.
- Grass tufts and cliff moss now follow the variant tones (warm gold in the
  Sacred Meadow, teal-grey in the Enchanted Forest) rather than staying plains
  green — a variant biome whose grass detail is the parent biome's colour reads
  as a palette bug.

### 2026-07-29 (v16 — pet combat states: lunge, damage, downed/recovery)
No new creature art and no new species this build — v16 is a mechanics pass
(stats/targeting/cooldowns live in the README + commit message). The rendering
scope is the set of states the existing pet art now has to read in:
- **Attack lunge, deliberately NOT a wind-up tell.** Pets get a ~200ms sine
  shove toward the target and nothing else. The v13 fairness rule (raised
  weapon + amber "!" before every hit) is a MOB rule and must stay mob-only —
  pets aren't mobs, and giving them a telegraph would misread as an enemy
  about to strike the player. If a pet ever pops an amber "!", that's a bug.
- **Downed read (0 HP, recovers after 75s — pets are never lost).** Dimmed to
  55% alpha, walk bob replaced by a crouch offset so it sits/cowers, and
  fliers (Griffin/Phoenix) drop from their ~28px follow altitude to 2px — a
  grounded flier is the loudest possible "out of the fight" signal. At its
  feet: a dim slate ring with a gold-green arc that sweeps to full over the
  recovery, plus a small "downed Ns" label.
- **The downed ring is NOT the pale-green pulsing tame ring.** That ring means
  "this creature can be tamed right now" (v14) and must keep meaning only
  that. Different colour, different shape (filling arc vs pulse), different
  unit. Never merge the two treatments.
- **Pet HP bar**: same language as the v13 mob bar — thin, above the unit,
  hidden at full HP — but **gold (#d8a24c), not red**. Red bars mean hostile;
  a friendly unit must not wear one. Bar and flash offsets scale by
  `SPECIES_K` so the big pets (Golem 1.65, Shadowfox 1.66, Bear 1.60) don't
  wear their bar inside their own silhouette.
- All combat overlays are **local-player only** — remote pet HP isn't synced,
  so other players' pets keep the plain v11 follower treatment.
- HUD: active-pet HP/damage line under the blood-window line; the Companions
  roster rows now carry each pet's combat stat (or "no combat role" for the
  four Sprites, which have none by design).

### 2026-07-15 (v15 — reference sheet v3 incorporated: players, pets, mobs, weapons, armour)
The whole approved art-reference package is now the live game art. Zero mechanics changed.
- **Players — Direction A "Heroic"**: five distinct silhouettes replace the triangle+head. Mystic = floor-length robe, NO legs, bell sleeves, glowing eyes in a pointed hood, orbiting runes. Knight = broadest body, closed crested helm (no face), plate lames, tabard, shield slung on the back. Ranger = lean, half-cape one shoulder, quiver of fletched arrows, visible jaw under the hood. Beastmaster = asymmetric one-shoulder pelt, bare arms/chest, claw necklace, antler band. Architect = boxy work apron, hammer + chisel on the belt, rolled plans on the back, pencil behind ear. Locked class palettes unchanged. Bodies live in `drawHeroBody` at sheet-native 28px, scaled by `HERO_K = 11/28` inside drawUnit — the 11-unit local space and S=2.1 world proportion are unchanged.
- **Held weapons**: drawHeldWeapon body swapped for the v3 geometry — crossguards+pommels, fuller highlights, bound hafts, bearded axe edges, bow risers with strings, crossbow laths+nuts+bolts, prong-set staff orbs. Same name/signature/local slot, so every call site (players, class-select previews) upgraded at once.
- **Armour**: flat trapezoid → tinted facets + two lame lines + pauldron caps. Tier colours unchanged.
- **Pets (all 11)** and **mobs (goblin/bandit/troll)**: reference-sheet v2 bodies, machine-ported via context-first helpers (P/R/EY/BND/SCL — new names, zero collisions). Per-species/mob draw scales in `SPECIES_K`/`MOB_K` implement the approved size ratios: shadowfox+golem markedly bigger (mount-plausible), bandit human-height, troll ~1.8× player. Overlay heights (`MOB_TALL`) and the weakened ring scale with body size.
- Wind-up raise preserved on all three humanoid weapons through the port — the tell must still read.

### 2026-07-15 (v14 — Troll + fight-to-tame pets: Boar, Bear, Griffin, Phoenix)
Rendering-scope changes (HP/damage/aggro/tame numbers live in the session record):
- **Troll**: big hunched grey-green bulk (#6f8a5e / #41563a), clearly taller than a Bandit — heavy brow shelf, two tusks, stone club, moss patches. Slow stomp reads its weight; its wind-up tell is 750ms vs the standard 550ms and MUST stay visibly longer.
- **Boar** (low brown, dark bristle ridge, ivory tusks, curly tail), **Bear** (biggest ground pet: shoulder hump, round ears, claws), **Griffin** (lion body + pale eagle head, gold beak, flapping wings — flier follow at ~28px when tamed), **Phoenix** (flame-orange bird, gold flame crest, persistent ember-mote trail in ALL states — flier follow ~28px). One drawSpecies branch each serves both the hostile mob form and the tamed follower — same creature, same art, which is the point of fight-to-tame.
- **Weakened tell**: when a fight-to-tame creature drops below the wear-down threshold it stops attacking, cowers (slight crouch offset), and a pale-green pulsing ring appears at its feet + the name tag flips to "weakened!" green. This is the tame-window advertisement — if players don't notice the state change, check the ring is drawing.
- Hostile beasts reuse the amber "!" wind-up tell; no weapon-raise (they have no weapons) — the "!" plus a pre-lunge crouch IS their tell.

### 2026-07-14 (v13 — hostile mob framework: Goblin + Bandit art)
Rendering-scope changes (mob HP/damage/aggro numbers, wear-down threshold, and the peer-sync model live in the session record, not here):
- **Goblin**: small hunched green humanoid — two-facet body (#5f8a3c / #46682c), pale-green head blob, two pointed ear triangles, crude brown club held low. Reads smaller and scrappier than any player class.
- **Bandit**: human-scale but hooded — leather two-facet body (#7a5c40 / #5a4430), near-black hood covering the head blob, short steel blade. Deliberately darker/duller than player Knights so the silhouette can't be confused for another player.
- **Wind-up tell (the fairness rule)**: before every mob attack there is a ~550ms telegraph — the weapon arm raises AND an amber "!" pops above the head. A hit must NEVER land without this tell rendering first. If mobs ever feel like they hit instantly, check the tell is drawing.
- **Mob HP bars**: thin bar above the mob only once damaged (full-HP mobs stay clean), same visual language as player bars but smaller and red-tinted.
- Mobs use the standard unit sun-shadow, depth-sort by x+y like every other entity, and die with the existing burst particle language — no new death art.

### 2026-07-14 (v12 — bible pet roster + Beastmaster Shrine)
Rendering-scope changes (tame percentages, blood-decay curve, bait/bond mechanics, shrine timings live in the session record as tunable values, not here):
- **Fox/Fawn/Owl art RETIRED** with their species — replaced by seven bible-accurate species. Legacy roster rows may still reference them; code guards prevent crashes but they no longer render or follow.
- **Four elemental Sprites** (hovering wisps, low float ~10px, gentle bob): **Tree** (leafy green teardrop + sprig), **Water** (cyan droplet + wave arc), **Stone** (chunky hovering rock cluster + orbiting pebble), **Wind** (translucent pale swirl strokes — the only intentionally semi-transparent creature).
- **Wolf pup** (grey faceted, ears/snout/tail — direct descendant of v10's wolf art at smaller scale), **young Golem** (heavy blocky, moss patch, slow stomp bob), **Shadowfox** (sleek near-black fox, faint dark wisp trail; night-only so it mostly renders under the night palette).
- **Beastmaster Shrine**: small stepped stone altar near the safe zone edge, carved antler motif + paw dots on the face — same hand-crafted architecture language as the Forge. Pulses a warm gold-green glow (Tower-orb treatment) while any shrine blessing is active in the world.
- HUD: tame prompts now show the live computed success %, plus small lines for active shrine blessing countdown and blood-bonus state. Buff is deliberately private — no character aura.

### 2026-07-13 (v11 — logo font, plateau silhouette, Wild Companions art)
Rendering-scope changes (taming chance, roster mechanics, and the retirement of v10's auto-assigned pets live in the session record, not here):
- **Logo/header font**: Eagle Lake → **Almendra Display** (user pick from Art Nouveau direction). Gold + glow unchanged; Barlow body untouched.
- **BUG FIXED: grey plateau read as a straight-edged tabletop.** Root cause: baked notches were paint-only and too rare (hash > 0.78/0.8) to break a long contiguous cliff line — the plateau's actual tile silhouette stayed perfectly straight. Fix is geometric + paint: (a) deterministic **edge erosion** — boundary tiles of elevated regions (h ≥ 1, non-volcano, non-peak, non-safe-zone) drop one level ~30% of the time, breaking straight runs with real steps; (b) notch/outcrop chances raised to 0.55/0.6/0.7. Lesson: silhouette problems need geometry changes, not just surface decoration.
- **Wild Companions art**: three tameable species, low-poly faceted, distinct from rabbits and from each other — **Fox** (rust-orange, pointed ears, bushy tail; forests), **Fawn** (tan, taller thin body, white spot dots; meadows), **Owl** (stubby grey-brown flier, big head; rocky foothills). Wild ones wander near a home point; tamed active ones reuse the trail/circle follow language from v10. Old wolf/hawk models retired with the auto-assign system.
- New UI panel: Companions roster (same dark panel + gold header + Barlow language as Inventory/Crafting). Taming shows a small channel bar above the creature.

### 2026-07-13 (v10 — fonts, pets, armor, combat-feel pass)
Rendering-scope changes (combat mechanics — crit multiplier, poison numbers, knockback amounts, block reduction — live in the session record, not here):
- **Fonts replaced**: logo + panel headers Cinzel → **Eagle Lake** (user found Cinzel too basic); body UI Rubik → **Barlow**. All in-canvas ctx.font uses updated to Barlow. Gold colour + glow treatment on the logo unchanged.
- **Companion pets (visual-only)**: wolf (faceted grey ground-follower, trailing bob) and hawk (small faceted glider, circles the player when idle, trails at altitude when moving). Deterministic per player from username hash, drawn for all clients client-side, deliberately distinct silhouettes from ambient rabbits. No combat/stats yet.
- **Armor chest-plate tint**: single trapezoid overlay on the torso in tier colour (steel/cyan), lit/dark split matching the body facets. Base silhouette unchanged.
- **Block pose**: shield classes holding block show an enlarged raised shield on the facing side.
- **Hit stagger**: struck players recoil a few px opposite the hit direction with fast decay (local player directional; remote players brief shake during their flash window).
- **Poison tell**: small green motes rise off poisoned players while the effect runs.
- **Crit tell**: backstab damage numbers render amber with an "!" and slightly larger than normal hits.

### 2026-07-11 (v9 — combat/UI visual pass)
Rendering-scope changes (gameplay additions — new weapon types, recipes, dev chest — are documented in the session record, not here, per this skill's visual-only scope):
- **BUG FIXED: runic/dragonsteel auras were invisible** — the tier aura was drawn as a flat ellipse under the unit BEFORE the unit's own sun-shadow ellipse, which painted over it at the same position. Fix: tier effects now draw AFTER the unit, as a visible pulsing ring + rising motes. Lesson: draw-order within a single entity matters as much as entity sort order.
- **Every equipped weapon now renders a held silhouette** on the tiny unit (sword/spear/dagger/axe/bow/crossbow/staff), tier-coloured (steel/cyan/purple). Class identity props (helm, hood, hat, shield) stay; class default weapon props yield to the equipped weapon.
- **Melee swings sweep the weapon's own silhouette**, per-weapon motion: dagger fast tight arc, sword medium arc, spear straight thrust, axe wide slow arc, staff = magic pulse (no physical swing).
- **Projectiles have real shapes**: fletched arrow (bows), short thick bolt (crossbows), glowing orb (staves). Tier colours kept.
- **Floating damage numbers** rise and fade on hits (outgoing and incoming).
- **UI font swapped**: body text Pixelify Sans → Rubik (clean geometric sans; pixel font clashed with the flat-shaded direction). Cinzel retained for logo + panel headers only. All in-canvas ctx.font uses updated to match.
- **Class cards enlarged with idle-animated previews** + per-class "best weapons" blurb.
- Inventory rows now carry diamond item icons matching in-world ground-item icons.
- New world prop: dev supply chest near spawn (distinct wooden chest silhouette — flagged DEV-ONLY in code).

### 2026-07-11 (second review, v6 build) — addressed in v8
Confirmed working in v6 and MUST NOT regress: no fake roads (plateau elevation), decor density, birds, angular runic crystals, mountain/volcano separation, hand-composed ruin (user declared it DONE — never alter its composition), organic tree clustering (user likes it — never alter placement/density).
- **Individual tree art reads childish/clip-art** (two stacked circles). FIXED in v8: faceted low-poly polygon canopies, hard lit/dark facet split, per-tree width/lean/archetype variety; two canopy archetypes per forest (tall faceted + wide flat-top). Placement untouched.
- **Iron nodes mistaken for tiny huts** (rectangular orange patch = roof). FIXED in v8: orange vein streaks across facets, irregular boulder silhouettes.
- **Snow mountain reads as one flat wedge/glacier slab.** FIXED in v8: peak height now varies 2–4 levels via fine noise, producing broken stepped massif.
- **Sand flat/textureless; some sand non-coastal and unexplained.** FIXED in v8: dune ripple strokes, wet-sand band at waterline, shells/driftwood; non-coastal sand becomes rocky foothill.
- **Shape language too box-and-cone for natural features.** FIXED in v8: rocks get 3 hashed silhouettes (worn boulder / jagged shards / low slab); cliff faces get occasional notches and outcrop chunks. Architecture (Tower/Forge) deliberately stays clean/geometric by contrast.
- Additions in v8: ruin well (decor), signpost with real directional text, grazing rabbits, tower water reflection (when coastal), torch posts whose night glow marks lit ground near spawn, player-proximity grass sway, daytime butterflies over meadows, dock/jetty, sun-dimming cloud passes, deliberate dirt trail Spawn→Forge (single narrow intentional trail — distinct from the old fake-road bug), parallax horizon hills, lava heat-shimmer lines, bugs near bushes.
- Deferred pending user confirmation (do NOT build silently): interactable healing well; ore spawning in 2–3 node clusters.

### 2026-07-11 (screenshot review, v5 build) — all addressed in v6
Confirmed working in v5 and MUST NOT regress: monumental tower design, forge building silhouette, clean grass safe zone, cream stepped cliffs, warm palette, finite distinct ore.
- **Runic nodes too frequent + shards read as scattered "blue flames"** — reduce spawn rate sharply; sharper angular Bad North-style crystals, no rounded flame tops. FIXED in v6.
- **Ruins read as cluttered rubble/messy village** — replaced per-tile scatter with one hand-composed layout: broken wall run, standing archway, corner fragment, fallen column, sparse rubble, open ground between. FIXED in v6.
- **Long diagonal grey bands across grass (fake "roads")** — cliff faces along thin single-level noise contours formed corridor strips. Fixed by generating elevation from coarse plateau noise (wide blobs, no thin contour lines). FIXED in v6. Open design option (not built): deliberate stone paths Spawn→Forge→Tower, Thronefall-style.
- **Mountain snow block flush against volcano rock, no transition** — enforced larger landmark separation + no snow PEAK tiles within volcano radius (downgraded to ROCK buffer). FIXED in v6.
- **World too sparse vs references** — added non-gatherable decor: bushes, flowers, pebbles, fence bits near spawn. FIXED in v6.
- **No shoreline life** — animated white foam edge where shallow water meets land. FIXED in v6.
- **No sky/horizon treatment** — day/dusk/night-reactive gradient sky behind the island; deep water stays dark. FIXED in v6.
- **Cliff faces a single flat tone** — added baked cracks, moss drip at grass tops, subtle base banding; approach/colours unchanged. FIXED in v6.
- **Forge lacks individual character** — added doorway with shadow, warm window, beam, wood stack; silhouette unchanged. FIXED in v6.
- **No ambient life** — 3 bird silhouettes circling the Tower. FIXED in v6.
- **Peak silhouette boxy** — per-tile jittered peak tops + occasional snow spikes for jagged outline. FIXED in v6.
- **World edge is an invisible wall** — deep water darkens toward the map border (kept dark, not lightened). FIXED in v6.

### 2026-07-07 (screenshot review, isometric v4 build) — all FIXED in v5, verified via 2026-07-11 screenshot
- **Ore/rock nodes look identical and infinite** — no visual distinction between plain rock / iron / runic stone at normal zoom (colour flecks too small to read). Gameplay-wise, ore nodes were also infinitely mine-able — **this is a gameplay bug, not art, but was flagged in the same pass**: nodes must be consumed on gather and not respawn instantly (or respawn on a long timer), and must have a clearer, larger, more distinct visual per ore type — bigger colour patches, not tiny flecks, or a distinct silhouette shape per type.
- **The Spawn Forge is not visually distinct from generic rock/ore clutter** — needs a clear forge silhouette (anvil/furnace/chimney shape) that reads instantly as "building," not more grey rubble.
- **Safe zone ground rendered as a separate brown/dirt patch with a strange bright green pool in the middle** — this is wrong; the safe zone should just be the normal grass biome under the dashed boundary ring, not a distinct crater-like texture.
- **The Eternal Tower reads as a thin plain silo, not a grand centerpiece** — needs significantly more visual mass/width, a proper stepped base, and architectural silhouette detail (buttresses, wider crown, more levels) — it should dominate the skyline the way Thronefall's central keep does.
- **Ruins and mountain both read as generic "grey cube debris"** with no distinct silhouette language separating "this is a ruin" from "this is a mountain" from "this is a rock resource node." Each needs its own distinct shape vocabulary.
- **Mysterious floating "+1" diamond icons** appeared scattered near mountain/ruins in a screenshot — flagged as a likely rendering bug (unclear source), needs investigation, not a wanted effect.
- **Tree spacing too uniform/grid-like** — reads as a planted orchard rather than an organic forest; needs randomised clustering and gaps.
- **Player light glow is a hard, unnatural circular vignette** ("flashlight cone" look) rather than ambient light bleeding naturally into the surroundings.
- **No visible stepped elevation/cliffs** despite height data existing — the ground reads flat with no sense of tiers, even in mountain regions.

## Process reminder for whoever is iterating on this

1. Read this skill fully before touching any rendering code.
2. After any build, the user reviews via **screenshot**, not a live look from Claude (Claude cannot see the rendered canvas directly). Wait for a screenshot before assuming a fix worked.
3. When the user reports a new problem, add it to the "Known visual problems" list above (with date) before or while fixing it, so it persists across sessions.
4. Do not touch gameplay logic (combat, inventory, database schema, multiplayer sync) during an art-only pass unless the user explicitly asks — cross-reference the "Technical foundations" section above.
5. World size, landmark list, and other scope decisions for the current dev build are tracked in conversation/project context, not duplicated here — this skill is about the RENDERING RULES only.

# Slice 4 (S4 Meadow) — second, independent review

**Date:** 2026-12-09 (idle night; nothing was built and `runehaven.html` was not touched)
**Status of the slice itself:** AWAITING your approval since 2026-11-29. This file does
not change it and does not change any code.

## Why this exists

Tonight's build began by reading the queue from `main`, where slice 4 still shows
QUEUED, and started re-building it. Before that was caught, a fresh-context reviewer
was already running over the Meadow's code with only the spec and the code, no context.
It came back with 25 findings, 15 of them claimed as real defects.

Rather than throw that away, every load-bearing claim was re-checked by hand against
`runehaven.html` (and two of them computed), because a reviewer's claim is not a
finding until it is verified. The verdicts below are mine, not the reviewer's. Slice 4's
own review on 2026-11-29 (`docs/nightly/4.md`) already found and recorded four owner
decisions; the items marked **NEW** are the ones that are not in it.

**Nothing here is urgent enough to block the approval on its own** — the Meadow's
switch is still `false`, so none of it is in a player's hands. But four of them are
worth knowing *before* you decide, because three are one-line fixes and one of them
affects slice 5 (Forest), not slice 4.

---

## Verified, and worth a fix before the Meadow ships

### 1. The lavender is unreachable — the Meadow has no lavender flower at all. **NEW**
`runehaven.html:22253` — CONFIRMED by computation, not by eye.

The flower tuft's palette has five entries, but only three tuft variants exist
(`v = (hash2(tx, ty, 2037 + i*7) * 3) | 0`) and the palette index is drawn from a hash
stream that does not depend on the lean frame, so the whole set of reachable flowers is
a fixed, enumerable list. Evaluating `hash2` for all three variants:

| variant | flowers it draws |
|---|---|
| v=0 | poppy, buttercup, daisy |
| v=1 | buttercup, poppy, bluebell |
| v=2 | daisy, daisy, daisy |

`pal[2]`, `#9a74d8` — the lavender — is selected by **no variant anywhere in the
world**. The README's Meadow row asks for "poppies, daisies, lavender, bluebells"; what
ships is poppies, daisies, bluebells and a buttercup that is not in the spec. One tuft
in three is three identical white daisies.

Fixing this changes which *colours* a flower tuft draws, not how many tufts there are or
where they stand, so it is inside the owner-locked density rule. It would, however,
change the Meadow's look, so it needs your call rather than a night's.

### 2. The petal cap is exceeded by one. **NEW**
`runehaven.html:24098-24104` — CONFIRMED by inspection.

```js
if (g > 0.3 && ... && pbAirCount("petal") < PB_AIR_PETAL_CAP && ...) {
  const n = 1 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) { particles.push({ ... kind: "petal" ... }); }
```

The cap is tested once, then the loop pushes one **or two**. At exactly 15 live petals
the test passes and 17 can exist against `PB_AIR_PETAL_CAP = 16`. The sand-streak arm
below pushes exactly one and is correct; only the Meadow's arm is wrong.

This matters for the gates, not just for the look: the obvious cap gate
(`petals <= caps.petals`, which `debugPbAirInfo` invites by reporting the two side by
side) would fail intermittently, and raising it to 17 would be exactly the kind of
quietly-weakened gate `gate-integrity` exists to catch.

### 3. Petals keep moving with Wind motion Off and under Reduce motion. **NEW**
`runehaven.html:24124-24128` — CONFIRMED by inspection.

```js
const k = WIND.s * WIND.amp * (0.5 + windGust(p.x, p.y)) * 2.2;
p.x += (WIND.dx * k + Math.sin(t / 430 + p.ph) * 0.3) * dt;
```

With `WIND.amp === 0` the wind term `k` is zero, but the three per-particle
`Math.sin/cos` terms (seeded from `p.ph = Math.random() * 9` at spawn) and `p.vz` keep
integrating, so petals already aloft drift and sink for up to 4.6 s after everything
else has frozen.

This is the same family as a defect already on the known-problems list for Plains (the
wading push that parts grass is not scaled by `WIND.amp` either), and it is the art
skill's own do-not-reintroduce item, "a per-object random wobble instead of one wind
field". It also means the stated gate "with Wind motion Off the frame is pixel-identical
between two timestamps" is not strictly true while petals are in the air.

---

## Verified, and about slice 5 rather than slice 4

### 4. Turning the Meadow on changes where Forest deer walk. **NEW**
`runehaven.html:22896` — CONFIRMED by inspection. Latent today.

```js
function pbLifeDeerOk(x, y, lvl) { ...
  return (b === B.FOREST || b === B.PLAINS || b === B.MEADOW) && pbOn(b) && ... }
```

The set of tiles a deer may step onto reads `pbOn(B.MEADOW)`. Deer are only ever
*planted* in Forest and Plains, so this does nothing today — but once slice 5 ships
`forest: true`, flipping the Meadow switch will change the walk paths of deer near a
forest/meadow edge. That breaks the assumption the queue rests on ("Forest looked good;
change nothing about its look" is no longer guaranteed by leaving `meadow` false), and
it makes a Forest before/after GIF not reproducible from the Forest switch alone.

`pbLifeWaterOk` reads `pbOn(B.WATER)` and the deer arm of `pbLifeFits` reads
`pbOn(B.FOREST)` — the same family of cross-switch coupling, so this is worth settling
once rather than per biome. **Recommend deciding this before slice 5 runs.**

---

## Verified, already in `docs/nightly/4.md`

- **Hay bales do not exist.** `grep -i` over the whole file finds nothing, and
  `PB_PROPS.meadow` is `["stones", "clover", "clover"]`. The slice and the README both
  name them. Already one of the four decisions in the slice's own report.
- **Dragonflies cannot appear in a Meadow-only slice.** `pbLifeFits` puts them on
  `B.SHALLOW`, whose switch key is `coast`, and `pbLifeBuild` requires `pbOn(b)` on the
  candidate tile. The slice names "bees and dragonflies" as Meadow specifics; with only
  `meadow` true there are zero dragonflies, by construction. (The README's own wording
  is "dragonflies by water", so the code may simply be right and the slice's phrasing
  loose — but it means the Meadow GIFs cannot show one.)
- **No fireflies in the Meadow.** Confirmed: the only firefly spawn is
  `(b === B.FOREST || b === B.DARKFOREST) && isNight`. The code follows the art skill,
  not the README's Meadow row, which is what slice 4 asked for.

## Claims I checked and found overstated

- **"Petals never lift, they only fall."** The vertical wobble (`±2.6`) is larger than
  the sink rate (`vz ∈ [-2.4, -0.8]`), so a petal visibly rises and falls while net
  descending. "Petals lift off in gusts and drift downwind" is a fair description of
  what it does. Not a defect; a look note at most.
- **"`pbAirSpawn` reads `WIND` before it is set, so a persisted Wind-Off setting still
  spawns petals."** The ordering is real — `update()` runs before `render()`, and
  `windFrame` is only called in `render` — but after the first frame `WIND` holds the
  *previous* frame's values, not the module defaults. So this is one frame of staleness
  at session start, not an ongoing leak. Negligible.
- **"`hash2` can return exactly 1.0 and index past the prop list."** Possible in
  principle; over 1.44M tiles the maximum observed is 0.9999988 and there are no exact
  hits. Vanishingly rare, and the consequence is one missing clover.

## Lower-priority items, reported not fixed

Shared with Plains (which ships `true`), so by the biome recipe these are
report-don't-fix, but they are real and the Meadow inherits them:

- **Ground props are keyed on the live zoom scale, not the zoom target**
  (`runehaven.html:22166`), unlike tufts, trees and decor, which all use `pbPx()`
  precisely to avoid re-baking during an ease. Because props are baked with
  `force: true`, they also bypass the per-frame millisecond budget. During a zoom ease
  over fresh terrain this mints dozens of near-duplicate `prop|clover|*` keys a frame,
  each evicting something from the cache the heroes share. Worth a look independently of
  the Meadow.
- **`pbGroundTex` allocates a `DOMMatrix` per tile per frame** on the direct ground path
  (`runehaven.html:22070`); the transform is invariant for a whole chunk.
- **37% of Meadow trees are birches** (`alt > 0.4`) against the spec's "a few birches";
  Plains uses `alt > 0.72` for 17%. Only affects how a tree is drawn, not where it
  stands, so it is inside the locked rule — but it is a look decision for you.
- **Three flower-tuft looks in the whole Meadow**, one of which is three identical
  daisies, which will read as tiling and compounds your "flowers are too dense" note.
- **The forge back-off holes hit the Meadow harder than Plains**: two thirds of the
  Meadow's ground props are clover, so one back-off window during a chunk bake strips
  most of the Meadow's ground decoration until that chunk is re-baked. Already on the
  known-problems list for Plains; worse here.
- **The bee is outside the forge** — nine raw `fillRect`s, no stable forge key, no
  own-hue outline, not counted against the cache budget, and it is the one airborne
  thing that ignores the wind field. The code comment reads deliberate, but it means the
  recipe's "forge keys stable, 40-colour cap, cache inside budget" gate does not cover
  the Meadow's one new life kind.
- **`pbLifeBuild` searches for habitats of species whose switch is off**, so the
  switch-off configuration is measurably slower than main — which is the baseline the
  1.15x gate compares against.
- **The `PAL` table has drifted from the art skill's locked table** (every alt shade is
  a uniform −3/−3/−3 step; Meadow is `#a0c16d` live against `#9dbf6a` in the skill).
  Pre-existing and world-wide, but it means a Meadow changelog entry must not repeat the
  "every tone is derived from `PAL[b]`" claim verbatim.

## What was checked and found correct

No gradient, no black outline, no `createLinearGradient`/`addColorStop`/`shadowBlur`
anywhere in the module. The ground texture is world-anchored and snapped, so two chunks
baked under different cameras meet. `pbTn` tiles correctly. The plan, tuft and life keys
are injective over their reachable ranges. Bee placement and the wind are a pure
function of the shared world clock, the seed and tile hashes. `pbLeanFrame` clamps to
−2..2, so the five-frame promise holds. The tuft lists, life plans and particle array
are all bounded. With `meadow: false` nothing Meadow-specific draws and nothing pre-S4
is suppressed — the v8 proximity tufts, butterflies and bugs all still run on Meadow
tiles.

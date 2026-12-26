# BUILD_FAILED — slice 9, still blocked after the night of Sat 2026-12-26 / Sun 2026-12-27

## Second night, same block (re-checked 2026-12-26 18:07 UTC, head `4773531`)

Tonight's run found this report already on the branch and, per the routine, tried
to fix exactly what it describes. **It cannot be fixed without an owner answer**,
so nothing was built and nothing was changed: `runehaven.html` is still
byte-for-byte identical to `main`'s at the lines that matter and to last night's
head, `git status` is clean apart from this file, and slice 9 stays **QUEUED**.
`LIVING_WORLD_DAILY.md` was not edited. No harness was re-run: not one line of
the game has changed since slice 7c measured them, so a re-run could only
reprint 7c's numbers.

**Tonight's owner rule does not unblock it.** The rule carried in tonight's
prompt (19 Dec 2026) says an AWAITING need counts as met, keep every
`PIXEL_BIOMES` switch as the slice says, never merge to main, and "still stop on
any design question". Last night already applied the AWAITING half — that is how
slice 9 qualified at all. The rule answers none of the five questions below, and
its last clause is the one that stops this night too.

**The four findings below were re-verified against the code tonight, independently
of last night's text**, and all four hold:

| Claim | Re-checked how | Holds? |
|---|---|---|
| Plains and Forest are live, so their gaps are shipped pixels | `PIXEL_BIOMES` on this branch and on `main` are the same line, `plains: true`, `forest: true` (`runehaven.html:21722` in both) | YES |
| squirrels and woodpeckers do not exist | `grep -rni` over the repo: zero hits outside `README.md`, this file and the slice's own row | YES |
| the module cannot put a creature on a tree | `pbLifeOpen` (`runehaven.html:22983`) returns `false` if ANY of `PB_LIFE_FRONT`'s six offsets has `featureTypeAt(...) !== null` | YES |
| the rabbit has no player-proximity term | `drawCritter` (`runehaven.html:16231`) body: no `me.x`, `me.y`, `hypot`, `dist` or `player` | YES |
| bats are world-wide at night, not Dark Forest at dusk | the flock spawner (`runehaven.html:15096-15110`) gates on `nightAlpha(getDayT()) > 0.4` with no biome term, and `bat: night` | YES |

So this is not a stale report and not a measurement error. Slice 9 asks for look
decisions that the owner reserves, in biomes that are already in players' hands.
**It needs re-specifying, not re-attempting** — a third night on it will stop
here again. The suggested 9a / 9b / 9c split at the end of this file is still the
shortest route out.

The original report follows, unchanged.

---

# BUILD_FAILED — night of Fri 2026-12-25 / Sat 2026-12-26

**Slice attempted:** 9 — "S4 night life and final review" (the only QUEUED NIGHT
slice whose Needs are met; 8 is AWAITING, which tonight's owner rule counts as
met). Branch `s4/breathing-land`, head `6d4eaa7`.

**`runehaven.html` is byte-for-byte unchanged.** Nothing was patched, no gate was
touched, no switch was moved. `git diff HEAD -- runehaven.html` is empty. The
file parses (both script blocks, `new Function`). The harnesses were not re-run,
because no line of the game changed since slice 7c measured them last night.

**Slice 9 is left QUEUED.** Its status was not advanced and
`LIVING_WORLD_DAILY.md` was not edited.

---

## What stopped the night, in one line

Every gap slice 9 names is in a biome whose switch is **`true` in `main`**, so
filling any of them changes shipped pixels — and NEXT_BUILD rule 9 plus the
owner's answer 4 of Sun 20 Dec say a change to shipped pixels gets **its own
slice, with before/after GIFs, and waits for the owner's approval**. Slice 9
carries no ★ and names no GIFs, so there is no approval route inside it.

`PIXEL_BIOMES` on this branch and on `main` are the same line:
`{ plains: true, meadow: false, forest: true, darkforest: false, sand: false, coast: false }`.
**Plains and Forest are live.** The two creatures that are missing outright are
both Forest creatures.

I did the audit half of the slice, which needs no design decision, and it is
below. I did not start the whole-branch fresh-context review or "merge prep" —
see "What is left" at the end.

---

## The audit: which small creatures exist (measured, not read off the code)

Measured with the build's own `debugLifeAt(x, y, 10s, night)` at a spot per
biome at least 60 tiles out from `SPAWN`, each spot chosen so at least 60 of its
own 9x9 is its own biome, and with the biome mix of the 1280x720 view recorded
beside it so the counts can be read honestly. Day and night, ten simulated
seconds each.

| Creature | Exists? | Measured | README asks for | Verdict |
|---|---|---|---|---|
| **butterflies** | YES | 17 by day on a view that is **759 of 759 tiles Plains**; 71 on the Meadow view | Plains "butterflies by day", Meadow "butterflies and bees" | **MET** |
| **fireflies** | YES | **40** on the Forest view and **29** on the Dark Forest view at night; **0** on the Meadow view at night | table says Meadow; the art skill's locked rule says Forest and Dark Forest, night, gold `#ffe89a` | **MET** — and the code matches the locked rule, which already won this disagreement in slice 4 |
| **rabbits** | YES, the creature | 0 at the Plains spot, 1 at the Meadow spot | Plains "Rabbits", and pillar 4's "rabbits that **bolt when you get near**" | **PARTIAL** — see below |
| **bats** | YES | **3 to 4 at every spot at night, including the 100%-Plains view** | Dark Forest "bats **at dusk**" | **PARTIAL** — see below |
| **squirrels** | **NO** | zero occurrences in the whole repo outside `README.md` and the slice's own text | Forest "squirrels that scamper up trunks" | **MISSING ENTIRELY** |
| **woodpeckers** | **NO** | zero occurrences, same | Forest "woodpeckers" | **MISSING ENTIRELY** |

Two readings that are **not** findings, recorded so nobody chases them:

- **The 0 rabbits at the Plains spot is the safe zone, not a bug.** `SAFE_RADIUS`
  is **452** and `rabbitInCell` excludes `SAFE_RADIUS + 9`, so no rabbit exists
  within 461 tiles of spawn. The Plains spot is 60 tiles out. The spots that are
  outside it (462) do show one.
- **Butterflies counted on a Forest or Sand view, and fireflies on a Meadow
  view, are view mixing, not a biome leak.** The spawner keys on each tile's own
  biome; a camera standing in one biome sees its neighbours. The pure-Plains
  view above is the clean reading, and the Meadow view at night has zero
  fireflies, which is the locked rule holding.

### The seven S4 ambient kinds, for comparison

`PB_LIFE_NAMES` is `deer, crab, crow, gull, fish, dragonfly, bee` — seven kinds,
`PB_LIFE_CAP` 24 for all kinds together. **None of the six creatures slice 9
names is in the S4 module at all.** Butterflies, fireflies, bats and rabbits are
all pre-S4: butterflies and fireflies are `particles` entries from the v8 /
Gauntlet S2 R1 ambient spawner, bats are the `flocks` system (`bat: night`), and
rabbits are `rabbitInCell` / `localRabbits` plus three world `critters`. The art
skill already records the firefly half of this ("The Forest's fireflies are NOT
S4's").

---

## Why each gap cannot be filled in a night slice

### 1. Squirrels and woodpeckers — missing entirely, and they are Forest creatures

- **Shipped pixels.** `forest: true` is in `main`. A new Forest ambient creature
  is in players' hands the moment this branch merges. Rule 9 and owner answer 4
  send that to its own ★ slice.
- **The module has no model for a creature on a tree, and is built to avoid
  one.** All seven habitats are tile predicates — `pbLifeFits(sp, tx, ty, b)`
  switches on biome alone. Worse, `pbLifeOpen` **rejects** any tile whose own or
  front tiles carry a feature (`featureTypeAt(...) !== null` over
  `PB_LIFE_FRONT`'s six offsets), precisely so a crown never hides a creature.
  "Scampers up trunks" inverts that rule: the squirrel must stand **on** a
  feature tile and be depth-sorted against the canopy that currently disqualifies
  the tile. That is a new placement and sorting model, not a new row in an
  existing table. Slice 6 already measured how little room the other way leaves:
  0 of 192 tiles in the densest Dark Forest window pass `pbLifeOpen`.
- **The spec is one phrase each.** "squirrels that scamper up trunks" and, for
  the woodpecker, the single word "woodpeckers" — no hours, no frequency, no
  scare response, no climb height, no draw path (forged like the deer, or live
  like the bee), and for the woodpecker no behaviour at all. These are look
  decisions, and the owner reserves those.
- **The cap is shared.** `PB_LIFE_CAP` is 24 across all kinds. Slice 7 measured
  Sand raising 22 of 24 at zoom 1.0. Two new Forest kinds compete with the deer
  that already ships, so even the amount of *existing* Forest life on screen
  would move — shipped pixels again, by a second route.

### 2. The rabbit's bolt

The creature exists; the behaviour does not. There is **no player-proximity term
anywhere in the rabbit path** — not in `rabbitInCell`, not in `localRabbits`, not
in `drawCritter`, which moves the rabbit on two free-running sines around a
hashed home spot and hops it on a third. Grepping the whole function body for
`me.x`, `me.y`, `hypot` or `dist` returns nothing.

Blocked because the rabbit is shipped pre-S4 art in a shipped biome, so changing
how it moves is a shipped-pixel change; and because the trigger radius, the bolt
speed, where it bolts to, whether it comes back, and whether Reduce motion stops
it are all unspecified. That last one is not a free choice: the art skill records
"Everything but the rabbits stops under Reduce motion", so the rabbit is
deliberately exempt today and a bolt would have to decide that exemption again.

### 3. Bats in the Dark Forest at dusk

Bats exist and are measured at **every** spot at night, including a view that is
759 of 759 tiles Plains. Two differences from the README's Dark Forest row:
they are not biome-scoped at all, and they fire at **night**
(`nightAlpha(getDayT()) > 0.4`) rather than at dusk.

Blocked because scoping them to the Dark Forest would **remove bats from the
rest of the world at night**, which is a visible world-wide change to the shipped
build, and because it would undo a Gauntlet S2 R2 decision taken for a scored
reason — the code's own comment says "Night frames lost every bird and scored
Life 2", and the art skill's line reads "Night flocks are bats, never birds". Whether the
README's Dark Forest row is meant to *narrow* that or just to *mention* it is
exactly the kind of call I must not make.

---

## What the owner needs to answer

1. **Do squirrels and woodpeckers get built at all, and if so as what?** They are
   new creatures in a biome that is live, so on the current rules they want their
   own ★ slice with before/after GIFs. If yes, that slice needs: forged or live
   draw path, hours, frequency, climb height, scare response, and whether the
   squirrel is allowed to stand on a feature tile (which needs `pbLifeOpen`'s
   opposite, and a depth-sort against the canopy).
2. **Does anything get taken off the 24-creature cap to make room**, or does the
   cap rise? Either way the amount of shipped Forest life on screen moves.
3. **Does the rabbit get its bolt**, and does it then stop under Reduce motion
   like everything else, or stay exempt as it is today?
4. **Is the README's "bats at dusk" in the Dark Forest a narrowing** — bats only
   there, only at dusk, and gone from the rest of the world's night — or just a
   mention of bats that the world-wide night flock already satisfies?
5. **What does "merge prep" mean concretely**, given NEXT_BUILD rule 1 says a
   night may never merge or push to `main` and the owner does the merge himself?

Answers 1-4 are look calls. Answer 5 is a scope call. None of them is a tunable.

---

## What is left of slice 9

- **Audit — done**, and it is the table above. No code change was needed for it.
- **Whole-branch fresh-context review — not started.** It needs no design
  decision to *produce*, but almost every finding it could raise in Plains or
  Forest is unfixable tonight for the same shipped-pixel reason, and the review
  is worth more once slice 9 is re-specified (it may well split into an audit
  slice, a ★ creature slice and a review slice). Say the word and it runs as its
  own night.
- **Merge prep — not started**, pending question 5.

## Suggested shape, if it helps

Re-spec slice 9 as 9a / 9b / 9c: **9a** the audit above, already done and
closable; **9b ★** squirrels and woodpeckers with before/after GIFs and the six
decisions in question 1 settled, plus the rabbit's bolt and the bat call if they
are wanted; **9c** the whole-branch fresh-context review and merge prep. That
keeps every shipped-pixel change behind a GIF, which is what rule 9 and owner
answer 4 ask for.

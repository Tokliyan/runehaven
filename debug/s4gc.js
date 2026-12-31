/* s4gc.js — the WARM GROUND-CHUNK BAKE cost, many samples, `noise` on vs off.
   Usage: node debug/s4gc.js [html] [biomes] [reps]
     biomes  comma list of PIXEL_BIOMES keys to measure, default
             "meadow,forest,darkforest,sand" (slice 9f step 4's four)
     reps    measured 3x3 passes per biome per mode, default 6 (54 samples;
             the slice asks for at least 40)

   WHY THIS EXISTS. run6's four `Living World S4 <biome> perf` gates each pin
   `r.gc.max < 6` on the WORST OF EIGHT warm chunks from a single 3x3 pass.
   Slice 9e ran the identical build three times and got Meadow 8.90 / 9.00 /
   10.90 ms, Forest 7.30 / 4.30 / 6.20 and Dark Forest 6.60 / 10.50 / 5.30 —
   swings as large as the effect — so eight samples cannot say whether the
   `noise` repo trial's `rtWarp` really made the bake dearer or the container
   was loaded. This tool asks the same question with enough samples to answer
   it, and with `noise` as the one variable.

   THE METHOD, and where it differs from run6, deliberately:
   - the spot finder for each biome is run6's own, copied unchanged, so the
     ground baked is the same ground run6 bakes;
   - the bake loop is run6's own 3x3 `gcBake` pass with its `freeBudget()`,
     its `groundCacheReset()` and its reused `into` canvas, repeated;
   - ONE WARM-UP PASS is thrown away first, so every measured chunk has a warm
     forge cache and a generated ground texture. run6 instead throws away only
     the first chunk of its single pass, which leaves whatever props that pass
     met for the first time inside its "warm" eight;
   - the switches are the ones the game SHIPS with (all six true as of the
     owner's merge of Wed 30 Dec 2026) except `plains`, which is turned off,
     which is exactly what run6's Meadow block sets. run6's Forest, Dark
     Forest and Sand blocks additionally see `meadow` false, because the
     Meadow block before them puts it back that way — one switch, on spots
     where no Meadow tile is in view;
   - `noise` is moved with the page's own `?try=-noise` URL switch at BOOT,
     never at runtime, so the whole world is generated one way or the other.

   Not a gate: it prints, it never fails, it changes no budget and no bake
   code. Playwright or Chromium missing prints "skipped" and exits 0, like
   run6, s4fps.js and shot.js. Stubbed Supabase, no network. */
const fs = require('fs'), path = require('path');
let pw;
try { pw = require('playwright'); }
catch (e) {
  try { pw = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); }
  catch (e2) { console.log('skipped: playwright is not available (' + e.message.split('\n')[0] + ')'); process.exit(0); }
}
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'runehaven.html'));
const BIOMES = (process.argv[3] || 'meadow,forest,darkforest,sand').split(',').map(s => s.trim()).filter(Boolean);
const REPS = process.argv[4] === undefined ? 6 : Math.max(1, +process.argv[4]);
const EXE = process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium';
if (!fs.existsSync(EXE)) { console.log('skipped: no Chromium at ' + EXE); process.exit(0); }

const STUB = fs.readFileSync(path.join(__dirname, 'run6.js'), 'utf8').match(/const STUB = `([\s\S]*?)`;/)[1];

const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const f2 = v => v.toFixed(2);

(async () => {
  const rows = [];
  for (const noise of [true, false]) {
    const b = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    for (const KEY of BIOMES) {
      const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.route('**/*', r => {
        const u = r.request().url();
        if (u.startsWith('file:')) return r.continue();
        if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB });
        return r.abort();
      });
      await p.goto('file://' + FILE + (noise ? '' : '?try=-noise'));
      await p.waitForTimeout(1500);
      await p.evaluate(() => {
        document.querySelectorAll('.class-card')[3].click();
        document.getElementById('username').value = 'GcBot';
        document.getElementById('pinInput').value = '2468';
        const u = document.getElementById('sbUrl'), k = document.getElementById('sbKey');
        if (u) u.value = 'https://stub.supabase.co'; if (k) k.value = 'stub-key';
        document.getElementById('enterBtn').onclick();
      });
      await p.waitForFunction(() => document.getElementById('login').style.display === 'none', null, { timeout: 120000 });
      await p.waitForTimeout(1500);
      await p.keyboard.press('Escape');

      const r = await p.evaluate(({ KEY, REPS }) => {
        /* run6's own freeBudget, verbatim */
        const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
        /* run6's own spot finders, one per biome, copied unchanged — the
           thresholds differ per biome because the bands differ in width, and
           the Dark Forest's keeps the best window it sees rather than
           demanding a fixed count. */
        const BN = { meadow: B.MEADOW, forest: B.FOREST, darkforest: B.DARKFOREST, sand: B.SAND, plains: B.PLAINS };
        const want = BN[KEY];
        if (want === undefined) return { err: 'no biome ' + KEY };
        const NEED = { meadow: 180, forest: 200, darkforest: 200, sand: 60, plains: 200 }[KEY];
        const BEST = KEY === 'darkforest';          // run6's Dark Forest block keeps the densest window
        let pc = null;
        for (let r2 = 0; r2 < 9000; r2++) {
          const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
          let n = 0;
          for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === want) n++;
          if (BEST) { if (!pc || n > pc[2]) pc = [tx, ty, n]; if (n >= NEED) break; }
          else if (n >= NEED) { pc = [tx, ty, n]; break; }
        }
        if (!pc) return { err: 'no spot ' + KEY };

        /* the switches the game ships with, read off the page, with plains
           off and this biome on — run6's Meadow block's own assignment */
        const ship = Object.assign({}, debugPbInfo().PIXEL_BIOMES);
        PIXEL_BIOMES.plains = false; PIXEL_BIOMES[KEY] = true;

        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null;
        const pass = () => {                       // run6's 3x3, verbatim
          groundCacheReset();
          const gms = [];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            freeBudget();
            const t0 = performance.now();
            cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
            gms.push(performance.now() - t0);
          }
          return gms;
        };
        const warmup = pass();                     // thrown away: cold texture, first-seen props
        const tex = { gen: pbStats.texGen, ms: pbStats.texMs };
        const warm = [], passMax = [];
        for (let rep = 0; rep < REPS; rep++) {
          const gms = pass();
          for (const v of gms) warm.push(v);
          passMax.push(Math.max.apply(null, gms));
          /* run6 reports the worst of EIGHT from one pass; this is the worst
             of NINE from one pass, the closest comparable figure */
        }
        for (const k in ship) PIXEL_BIOMES[k] = ship[k];   // leave them as they ship
        groundCacheReset(); pbTuftLists.clear();
        return { at: pc, warm, passMax, tex, cold: warmup[0], warmupWarm: warmup.slice(1),
                 noiseOn: !!debugRepoTry().noise, sw: Object.assign({}, debugPbInfo().PIXEL_BIOMES),
                 bakes: debugPbInfo().stats.bakes, fails: debugPbInfo().stats.fails };
      }, { KEY, REPS });

      if (r.err) { console.log(`${KEY} (noise ${noise ? 'on' : 'off'}): ${r.err}`); await p.close(); continue; }
      const over = r.warm.filter(v => v >= 6).length;
      console.log(`${KEY} @ ${r.at[0]},${r.at[1]} (${r.at[2]}/225 ${KEY}), noise ${r.noiseOn ? 'ON' : 'OFF'}: ` +
        `${r.warm.length} warm chunks — mean ${f2(mean(r.warm))} ms, p90 ${f2(q(r.warm, 0.90))}, max ${f2(Math.max.apply(null, r.warm))} ` +
        `(budget 6 ms; ${over} of ${r.warm.length} at or over it)`);
      console.log(`  cold chunk ${f2(r.cold)} ms (${r.tex.gen} texture${r.tex.gen === 1 ? '' : 's'} generated, ${f2(r.tex.ms)} ms of it); ` +
        `worst of each 3x3 pass: ${r.passMax.map(f2).join(', ')}; warm-up pass warm eight ${r.warmupWarm.map(f2).join(', ')}`);
      console.log(`  switches after: ${JSON.stringify(r.sw)}; ${r.bakes} bakes, ${r.fails} failed` + (errs.length ? `; PAGE ERRORS ${errs.slice(0, 4).join(' | ')}` : ''));
      rows.push({ KEY, noise, warm: r.warm, passMax: r.passMax, at: r.at });
      await p.close();
    }
    await b.close();
  }

  console.log('');
  console.log('biome        | noise | n  | mean | p90  | max   | >=6ms | worst-of-pass');
  for (const KEY of BIOMES) for (const noise of [true, false]) {
    const row = rows.find(x => x.KEY === KEY && x.noise === noise);
    if (!row) continue;
    console.log(`${(KEY + '            ').slice(0, 12)} | ${noise ? 'on ' : 'off'}   | ${(row.warm.length + '  ').slice(0, 2)} | ` +
      `${f2(mean(row.warm))} | ${f2(q(row.warm, 0.90))} | ${(f2(Math.max.apply(null, row.warm)) + '    ').slice(0, 5)} | ` +
      `${(row.warm.filter(v => v >= 6).length + '/' + row.warm.length + '    ').slice(0, 5)} | ${row.passMax.map(f2).join(' ')}`);
  }
})();

/* s4gc.js — the WARM GROUND-CHUNK BAKE cost, many samples, `noise` on vs off.
   Usage: node debug/s4gc.js [html] [biomes] [reps] [mode]
     biomes  comma list of PIXEL_BIOMES keys, default
             "meadow,forest,darkforest,sand" (slice 9f step 4's four). All six
             of run6's gated biomes are supported: plains, meadow, forest,
             darkforest, sand, coast.
     reps    measured 3x3 passes per biome per mode, default 6 (54 samples in
             `sweep`, 48 in `paired`; the slice asks for at least 40)
     mode    `sweep` (default) or `paired`, or `both`. See below.

   WHY THIS EXISTS. run6 gates SIX clauses of the form `r.gc.max < 6`, where
   `r.gc.max` is the worst of EIGHT warm ground-chunk bakes from a single 3x3
   pass (run6.js:464 Plains, 557 Meadow, 651 Forest, 763 Dark Forest, 865 Sand,
   973 Coast). Slice 9e ran the identical build three times and got Meadow 8.90
   / 9.00 / 10.90 ms, Forest 7.30 / 4.30 / 6.20 and Dark Forest 6.60 / 10.50 /
   5.30 — swings as large as the effect — so eight samples cannot say whether
   the `noise` repo trial's `rtWarp` really made the bake dearer or the
   container was loaded. This tool asks the same question with enough samples.

   TWO MODES, because they answer two different questions.

   `sweep` — many samples of the ordinary thing. One page per (mode, biome),
   `noise` moved at BOOT with the page's own `?try=-noise` switch, so the whole
   world is generated one way or the other. ONE WARM-UP PASS is thrown away,
   then `reps` passes of nine chunks each are measured.
     Its weakness, and it is a real one: the spot finder calls `biomeAt`, which
   the warp changes, so the two modes are measured at DIFFERENT COORDINATES —
   different terrain, different tree and prop mix, different neighbours. The
   two modes also run in a fixed order (on first, then off) minutes apart on a
   shared container, so container drift is confounded with the variable. Read
   `sweep` as "what does a warm chunk cost in each world", never as a
   controlled on/off comparison. Each printed line names its own spot.

   `paired` — the controlled comparison. ONE page, ONE spot (found with `noise`
   ON), and the two modes INTERLEAVED pass by pass with `debugRepoTry({noise})`,
   which clears `tileCache` and so resets the ground cache. Same coordinates,
   same session, alternating, so a machine that slows down halfway through
   slows both modes. This is the mode to quote for "is it dearer under rtWarp".
   It reports run6's own statistic: the first chunk of each pass is discarded
   and the worst of the remaining EIGHT is the pass figure.

   WHERE BOTH DIFFER FROM run6, deliberately, and it is not nothing:
   - the spot finders are run6's own, copied unchanged, so the CENTRE of the
     ground is the ground run6 bakes. But `GC_TILES` is 16, so a 3x3 pass bakes
     48x48 = 2304 tiles while the finder only ever checked a 15x15 = 225-tile
     window: about a tenth of what gets baked is verified to be the biome at
     all, in this tool and in run6 alike.
   - the switches are the ones the game SHIPS with (all six true since the
     owner's merge of Wed 30 Dec 2026) except `plains`, which is turned off.
     That is exactly what run6's Meadow block sets. The later run6 blocks drift
     further, because each one puts its own biome back to false on the way out:
     run6's Forest gc runs with `meadow` false too (1 switch away from this
     tool), its Dark Forest gc with `meadow` and `forest` false (2 away), its
     Sand gc with `meadow`, `forest` and `darkforest` false (3 away), its Coast
     gc with `meadow`, `forest` and `darkforest` false (3 away). More layers on
     means more work, so this tool reads HIGH against run6 for the later
     biomes, never low.
   - one warm-up pass does not fully warm. Measured over this tool's own
     sixteen `sweep` cells, the FIRST measured pass averages 7.66 ms against
     5.60 ms for passes 2-6, a 37% penalty, so pass 1 inflates every `max` and
     `p90` printed here. `paired` is not affected the same way: it discards the
     first chunk of every pass, which is where the penalty sits.
   - THE SAND TEXTURE IS NEVER WARM. `groundCacheReset()` calls
     `pbOnGroundReset()`, which does `pbTexCache.delete(B.SAND)`
     (runehaven.html:26739) because the Sand texture depends on `worldSeed`. So
     for `sand` the first chunk of EVERY pass regenerates the 192x192 Sand
     ground texture. In `sweep` that chunk is counted and the Sand row reads
     high because of it; in `paired` it is the discarded chunk, as in run6.
     `texGen` below is read once, after the warm-up, so it does not show the
     later regenerations.
   - n is not independence. All of a cell's samples come from one page, one
     boot, one spot and one contiguous stretch of wall-clock. `p90` and the
     over-budget counts describe that stretch, not a population; the real
     replication unit is the whole run, so run the tool more than once.

   Not a gate: it prints, it never fails a build, it changes no budget and no
   bake code. Playwright or Chromium missing prints "skipped" and exits 0, like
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
const REPSARG = process.argv[4];
if (REPSARG !== undefined && !Number.isFinite(+REPSARG)) { console.log('reps must be a number, got ' + JSON.stringify(REPSARG)); process.exit(1); }
const REPS = REPSARG === undefined ? 6 : Math.max(1, Math.round(+REPSARG));
const MODE = process.argv[5] || 'sweep';
if (['sweep', 'paired', 'both'].indexOf(MODE) < 0) { console.log('mode must be sweep, paired or both, got ' + JSON.stringify(MODE)); process.exit(1); }
const EXE = process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium';
if (!fs.existsSync(EXE)) { console.log('skipped: no Chromium at ' + EXE); process.exit(0); }

const STUBM = fs.readFileSync(path.join(__dirname, 'run6.js'), 'utf8').match(/const STUB = `([\s\S]*?)`;/);
if (!STUBM) { console.log('skipped: could not read the Supabase stub out of debug/run6.js (its `const STUB = ` declaration moved)'); process.exit(0); }
const STUB = STUBM[1];

const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const f2 = v => (v === undefined || v === null || !isFinite(v)) ? '  -  ' : v.toFixed(2);
const pad = (s, n) => (String(s) + '                    ').slice(0, n);

/* the page-side spot finders and the bake pass. Everything in here is run6's,
   copied unchanged except where the header above says otherwise. */
const PAGE_SRC = `(${function (KEY) {
  const BN = { plains: 'PLAINS', meadow: 'MEADOW', forest: 'FOREST', darkforest: 'DARKFOREST', sand: 'SAND', coast: 'COAST' };
  if (!BN[KEY]) return { err: 'no biome ' + KEY };
  let pc = null;
  if (KEY === 'coast') {
    /* run6's Coast block's own finder (run6.js:930-938): a SHALLOW tile with
       at least 60 sea tiles and 6 shore tiles in the surrounding 15x15 */
    const isSea2 = b => b === B.SHALLOW || b === B.WATER || b === B.DEEP;
    for (let r2 = 0; r2 < 9000 && !pc; r2++) {
      const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
      if (biomeAt(tx, ty) !== B.SHALLOW) continue;
      let n = 0, shore = 0;
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
        if (isSea2(biomeAt(tx + dx, ty + dy))) n++;
        if (biomeAt(tx + dx, ty + dy) === B.SHALLOW && (heightAt(tx + dx, ty + dy - 1) >= 0 || heightAt(tx + dx - 1, ty + dy) >= 0)) shore++;
      }
      if (n >= 60 && shore >= 6) pc = [tx, ty, n, shore];
    }
  } else {
    const want = B[BN[KEY]];
    const NEED = { plains: 200, meadow: 180, forest: 200, darkforest: 200, sand: 60 }[KEY];
    const BEST = KEY === 'darkforest';       // run6's Dark Forest block keeps the densest window it sees
    for (let r2 = 0; r2 < 9000; r2++) {
      const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
      let n = 0;
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === want) n++;
      if (BEST) { if (!pc || n > pc[2]) pc = [tx, ty, n]; if (n >= NEED) break; }
      else if (n >= NEED) { pc = [tx, ty, n]; break; }
    }
  }
  return pc ? { at: pc } : { err: 'no spot ' + KEY };
}})`;

/* one 3x3 pass, run6's own, with run6's own freeBudget */
const PASS_SRC = `(${function (a) {
  const KEY = a.KEY, pc = a.pc, prime = a.prime;
  const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
  if (prime) {
    PIXEL_BIOMES.plains = false; PIXEL_BIOMES[KEY] = true;
    debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
    groundCacheReset(); camOffset();
    pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
  }
  const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
  if (!window.__s4gcCv) window.__s4gcCv = null;
  groundCacheReset();
  const gms = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    freeBudget();
    const t0 = performance.now();
    window.__s4gcCv = gcBake(cx0 + dx, cy0 + dy, window.__s4gcCv) || window.__s4gcCv;
    gms.push(performance.now() - t0);
  }
  return { gms: gms, tex: { gen: pbStats.texGen, ms: pbStats.texMs } };
}})`;

async function boot(b, noise) {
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
  return { p, errs };
}

const row = (o) => {
  const over = o.vals.filter(v => v >= 6).length;
  return `${pad(o.KEY, 12)} | ${pad(o.noise ? 'on' : 'off', 3)} | ${pad(o.vals.length, 3)} | ` +
    `${f2(mean(o.vals))} | ${f2(q(o.vals, 0.90))} | ${pad(f2(Math.max.apply(null, o.vals)), 5)} | ` +
    `${pad(over + '/' + o.vals.length, 7)} | ${pad(o.at ? o.at[0] + ',' + o.at[1] : '?', 11)} | ${o.passMax.map(f2).join(' ')}`;
};

(async () => {
  let browser = null;
  const sweep = [], paired = [];
  try {
    /* ---------------- sweep ---------------- */
    if (MODE === 'sweep' || MODE === 'both') {
      for (const noise of [true, false]) {
        browser = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
        for (const KEY of BIOMES) {
          const { p, errs } = await boot(browser, noise);
          const spot = await p.evaluate(`${PAGE_SRC}(${JSON.stringify(KEY)})`);
          if (spot.err) { console.log(`sweep ${KEY} (noise ${noise ? 'on' : 'off'}): ${spot.err} — NO ROW FOR THIS CELL`); await p.close(); continue; }
          const warmup = await p.evaluate(`${PASS_SRC}(${JSON.stringify({ KEY, pc: spot.at, prime: true })})`);
          const vals = [], passMax = [];
          for (let rep = 0; rep < REPS; rep++) {
            const r = await p.evaluate(`${PASS_SRC}(${JSON.stringify({ KEY, pc: spot.at, prime: false })})`);
            for (const v of r.gms) vals.push(v);
            passMax.push(Math.max.apply(null, r.gms));
          }
          const st = await p.evaluate(() => ({ sw: Object.assign({}, debugPbInfo().PIXEL_BIOMES), noise: !!debugRepoTry().noise,
                                               bakes: debugPbInfo().stats.bakes, fails: debugPbInfo().stats.fails }));
          console.log(`sweep ${KEY} @ ${spot.at[0]},${spot.at[1]} (${spot.at[2]}/225), noise ${st.noise ? 'ON' : 'OFF'}: ` +
            `${vals.length} chunks — mean ${f2(mean(vals))} ms, p90 ${f2(q(vals, 0.90))}, max ${f2(Math.max.apply(null, vals))} ` +
            `(budget 6 ms; ${vals.filter(v => v >= 6).length} of ${vals.length} at or over it)`);
          console.log(`  cold chunk ${f2(warmup.gms[0])} ms (${warmup.tex.gen} textures generated, ${f2(warmup.tex.ms)} ms of it); ` +
            `worst of each pass: ${passMax.map(f2).join(', ')}; discarded warm-up pass ${warmup.gms.map(f2).join(', ')}`);
          console.log(`  switches: ${JSON.stringify(st.sw)}; ${st.bakes} bakes, ${st.fails} failed` + (errs.length ? `; PAGE ERRORS ${errs.slice(0, 4).join(' | ')}` : ''));
          sweep.push({ KEY, noise, vals, passMax, at: spot.at });
          await p.close();
        }
        await browser.close(); browser = null;
      }
    }

    /* ---------------- paired ---------------- */
    if (MODE === 'paired' || MODE === 'both') {
      browser = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
      for (const KEY of BIOMES) {
        const { p, errs } = await boot(browser, true);
        const spot = await p.evaluate(`${PAGE_SRC}(${JSON.stringify(KEY)})`);
        if (spot.err) { console.log(`paired ${KEY}: ${spot.err} — NO ROW FOR THIS BIOME`); await p.close(); continue; }
        await p.evaluate(`${PASS_SRC}(${JSON.stringify({ KEY, pc: spot.at, prime: true })})`);   // prime, discarded
        const out = { on: { v: [], pm: [] }, off: { v: [], pm: [] } };
        for (let rep = 0; rep < REPS; rep++) for (const m of ['on', 'off']) {
          await p.evaluate((n) => debugRepoTry({ noise: n }), m === 'on');   // clears tileCache -> groundCacheReset
          await p.evaluate(`${PASS_SRC}(${JSON.stringify({ KEY, pc: spot.at, prime: false })})`); // re-warm after the toggle
          const r = await p.evaluate(`${PASS_SRC}(${JSON.stringify({ KEY, pc: spot.at, prime: false })})`);
          const warm = r.gms.slice(1);          // run6's own shape: discard the first chunk of the pass
          for (const v of warm) out[m].v.push(v);
          out[m].pm.push(Math.max.apply(null, warm));
        }
        await p.evaluate(() => debugRepoTry({ noise: true }));
        const st = await p.evaluate(() => ({ sw: Object.assign({}, debugPbInfo().PIXEL_BIOMES), noise: !!debugRepoTry().noise }));
        console.log(`paired ${KEY} @ ${spot.at[0]},${spot.at[1]} (${spot.at[2]}/225, found with noise ON), ${REPS} interleaved pairs, ` +
          `worst-of-8 per pass (run6's own statistic):`);
        for (const m of ['on', 'off'])
          console.log(`  noise ${pad(m, 3)}: ${out[m].v.length} chunks — mean ${f2(mean(out[m].v))} ms, p90 ${f2(q(out[m].v, 0.90))}, ` +
            `max ${f2(Math.max.apply(null, out[m].v))}, ${out[m].v.filter(v => v >= 6).length} of ${out[m].v.length} at or over 6 ms; ` +
            `per pass ${out[m].pm.map(f2).join(', ')}`);
        console.log(`  switches: ${JSON.stringify(st.sw)}; noise left ${st.noise ? 'ON' : 'OFF'}` + (errs.length ? `; PAGE ERRORS ${errs.slice(0, 4).join(' | ')}` : ''));
        for (const m of ['on', 'off']) paired.push({ KEY, noise: m === 'on', vals: out[m].v, passMax: out[m].pm, at: spot.at });
        await p.close();
      }
      await browser.close(); browser = null;
    }

    const head = 'biome        | nse | n   | mean | p90  | max   | >=6ms   | spot        | worst-of-pass';
    if (sweep.length) {
      console.log('\nSWEEP — different world, different spot per mode, fixed order. Not a controlled comparison.');
      console.log(head);
      for (const KEY of BIOMES) for (const n of [true, false]) { const r = sweep.find(x => x.KEY === KEY && x.noise === n); if (r) console.log(row(r)); }
    }
    if (paired.length) {
      console.log('\nPAIRED — one page, one spot, modes interleaved pass by pass. This is the controlled comparison.');
      console.log(head);
      for (const KEY of BIOMES) for (const n of [true, false]) { const r = paired.find(x => x.KEY === KEY && x.noise === n); if (r) console.log(row(r)); }
    }
  } catch (e) {
    console.log('s4gc FAILED: ' + (e && e.message ? e.message : e));
    console.log((e && e.stack) ? e.stack.split('\n').slice(0, 6).join('\n') : '');
    process.exitCode = 1;
  } finally {
    if (browser) { try { await browser.close(); } catch (e2) { /* already gone */ } }
  }
})();

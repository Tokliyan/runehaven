/* s4fps.js — the S4 biome's frame cost in real frames per second, on vs off.
   Usage: node debug/s4fps.js [html] [biome] [dayT] [zoom...]
     biome  plains (default) — the PIXEL_BIOMES key to switch on and off,
            or `all` / `all@<biome>` for every switch at once (slice 9c);
            `at:<x>,<y>` or `all@at:<x>,<y>` stands on one named tile (slice 9d)
     dayT   0..1 world clock, default 0.45 (golden dusk, the slice's GIF hour)
     zoom   one or more view scales to measure at; default "1 1.6"

   The method is run6 section 2's, unchanged: one browser session, one camera
   position, `count(ms)` over requestAnimationFrame, and the two modes
   INTERLEAVED over 5 repetitions so a machine that slows down halfway through
   slows both of them. Switching a PIXEL_BIOMES switch resets the ground cache,
   so each mode gets 2.5 s to re-bake every visible chunk before it is counted
   (run6 gives the cache the same settle).

   Not a gate: it prints, it never fails. Playwright or Chromium missing prints
   "skipped" and exits 0, like run6 and shot.js. Stubbed Supabase, no network. */
const fs = require('fs'), path = require('path');
let pw;
try { pw = require('playwright'); }
catch (e) {
  try { pw = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); }
  catch (e2) { console.log('skipped: playwright is not available (' + e.message.split('\n')[0] + ')'); process.exit(0); }
}
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'runehaven.html'));
/* Slice 9c step 3(d) wants the frame cost of EVERY S4 switch on together
   against all of them off, measured with this tool. One biome key cannot say
   that, so `all` is a second mode: it toggles all six PIXEL_BIOMES keys in a
   single `debugSetPb` call and stands on the spot of the biome named after
   the @ — `all` alone means `all@plains`, the biome the player spawns in,
   and `all@coast` stands on the shore, where one switch bakes three ground
   textures at once. The spot finder itself is untouched, so each spot is the
   same ground the GIFs and the per-biome figures used. The five single-biome
   keys take exactly the path they always took: `ALLSW` is false for them and
   every line below behaves as it did before tonight. */
const ARG = process.argv[3] || 'plains';
const ALLSW = ARG === 'all' || ARG.indexOf('all@') === 0;
const KEY = ALLSW ? (ARG.split('@')[1] || 'plains') : ARG;
const LABEL = ALLSW ? 'all switches, standing in ' + KEY : KEY;
const DAYT = process.argv[4] === undefined ? 0.45 : +process.argv[4];
const ZOOMS = (process.argv.slice(5).length ? process.argv.slice(5) : ['1', '1.6']).map(Number);
const EXE = process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium';
if (!fs.existsSync(EXE)) { console.log('skipped: no Chromium at ' + EXE); process.exit(0); }

const STUB = fs.readFileSync(path.join(__dirname, 'run6.js'), 'utf8').match(/const STUB = `([\s\S]*?)`;/)[1];

(async () => {
  const b = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith('file:')) return r.continue();
    if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB });
    return r.abort();
  });
  await p.goto('file://' + FILE);
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    document.querySelectorAll('.class-card')[3].click();
    document.getElementById('username').value = 'FpsBot';
    document.getElementById('pinInput').value = '2468';
    const u = document.getElementById('sbUrl'), k = document.getElementById('sbKey');
    if (u) u.value = 'https://stub.supabase.co'; if (k) k.value = 'stub-key';
    document.getElementById('enterBtn').onclick();
  });
  await p.waitForFunction(() => document.getElementById('login').style.display === 'none', null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  await p.keyboard.press('Escape');

  /* stand in the middle of a broad field of the biome, the same finder the
     capture tool uses, so the figure and the GIFs are the same ground */
  const spot = await p.evaluate(({ KEY, DAYT }) => {
    /* Slice 8 added `coast`. It is not a biome you can stand in the middle of
       at all — PIXEL_BIOMES.coast covers SHALLOW, WATER and DEEP, and what the
       switch changes is the SHORE: three ground textures, the reeds and lilies,
       the tide's wet band, the glints, the fish and the dragonflies. So the
       coast's spot is the one debug/s4cap.js already uses for its `coast`
       captures — a SAND tile with open sea in the surrounding 11x11 — and it is
       found by the same test, so the frame cost and the GIFs stand on the same
       ground, which is what this tool's header promises. The five biomes
       measured before tonight take the branch they always took. */
    const BN = { plains: B.PLAINS, meadow: B.MEADOW, forest: B.FOREST, darkforest: B.DARKFOREST, sand: B.SAND, coast: B.SAND };
    const want = BN[KEY];
    /* slice 9d: `at:<x>,<y>` as the biome key stands on one named tile, the
       same grammar s4cap gained for step 4. The river the `noise` repo trial
       carves has no PIXEL_BIOMES key of its own, so `all@at:901,1716` is the
       only way to ask what the whole S4 layer costs ON a river. Validated
       like s4cap's: a typo must reach the `err` path, never a NaN camera. */
    const AT = KEY.indexOf('at:') === 0 ? KEY.slice(3).split(',') : null;
    const atOk = !!AT && AT.length === 2 && Number.isFinite(+AT[0]) && Number.isFinite(+AT[1])
      && +AT[0] >= 0 && +AT[0] < N && +AT[1] >= 0 && +AT[1] < N;
    if (AT && !atOk) return { err: 'no spot ' + KEY };
    if (!AT && want === undefined) return { err: 'no biome ' + KEY };
    /* Slice 7: the "more than 100 of the surrounding 121 tiles" test below is
       unchanged and is still what a spot has to clear. What is new is the
       FALLBACK: SAND is a shore ribbon, so no window anywhere on the map
       reaches 100 (the densest within 900 tiles of spawn holds 51) and this
       tool simply printed "no spot sand" and exited 1. A biome that cannot
       be stood in the middle of still has a frame cost worth measuring, so
       when nothing clears 100 the walk now takes the DENSEST window it saw
       and says so in `same`. For every biome that does clear 100 — plains,
       meadow, forest, darkforest — the first branch still wins on exactly
       the tile it always picked, so nothing measured before moves. */
    let best = null, bestAny = null;
    if (atOk) {                                  // one named tile: no search, and the loop below never runs
      const x = +AT[0], y = +AT[1];
      let sea = 0;
      for (let oy = -5; oy <= 5; oy++) for (let ox = -5; ox <= 5; ox++) {
        const q = biomeAt(x + ox, y + oy);
        if (q === B.SHALLOW || q === B.WATER || q === B.DEEP) sea++;
      }
      best = { x, y, same: sea, sea };
    }
    for (let r = 4; r < 900 && !best; r += 3) for (let a = 0; a < 72 && !best; a++) {
      const x = Math.round(SPAWN.x + Math.cos(a / 72 * 6.283) * r), y = Math.round(SPAWN.y + Math.sin(a / 72 * 6.283) * r);
      if (biomeAt(x, y) !== want) continue;
      let same = 0, sea = 0;
      for (let oy = -5; oy <= 5; oy++) for (let ox = -5; ox <= 5; ox++) {
        const q = biomeAt(x + ox, y + oy);
        if (q === want) same++;
        if (q === B.SHALLOW || q === B.WATER) sea++;
      }
      if (KEY === 'coast') {                       // s4cap's own coast test, unchanged
        if (!bestAny || sea > bestAny.sea) bestAny = { x, y, same, sea };
        if (sea > 25 && same > 30) best = { x, y, same, sea };
        continue;
      }
      if (!bestAny || same > bestAny.same) bestAny = { x, y, same };
      if (same > 100) best = { x, y, same };
    }
    const dense = !!best;
    if (!best) best = bestAny;
    if (!best) return { err: 'no spot ' + KEY };
    for (const m of mobs) if (Math.hypot(m.x - best.x, m.y - best.y) < 16) { m.x += 40; m.y += 40; }
    debugSetDayT(DAYT);
    me.x = best.x + 0.5; me.y = best.y + 0.5; cam.x = me.x; cam.y = me.y;
    return { at: best, biome: biomeAt(best.x, best.y), same: best.same, sea: best.sea, dense };
  }, { KEY, DAYT });
  if (spot.err) { console.log(spot.err); await b.close(); process.exit(1); }
  console.log(`${KEY} spot ${spot.at.x},${spot.at.y}: ${spot.same} of the surrounding 121 tiles are ${KEY.indexOf('at:') === 0 ? 'water' : KEY === 'coast' ? 'sand' : KEY}` +
    (spot.sea === undefined ? '' : ` and ${spot.sea} are open sea`) +
    (spot.dense ? '' : (KEY === 'coast' ? ' — the wettest window on this seed, by s4cap\'s own coast test' : ' — the DENSEST window on this seed, since none reaches the usual 100 (this biome is a ribbon)')));

  for (const z of ZOOMS) {
    await p.evaluate((z) => debugSetZoom(z), z);
    await p.waitForTimeout(800);
    const r = await p.evaluate(async ({ KEY, ALLSW }) => {
      const count = ms => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
      const out = { on: [], off: [] };
      /* what the file ships with, read off the page rather than written in
         here, so restoring cannot drift from PIXEL_BIOMES' own defaults */
      const SHIP = Object.assign({}, debugPbInfo().PIXEL_BIOMES);
      const every = v => { const o = {}; for (const k in SHIP) o[k] = v; return o; };
      for (let rep = 0; rep < 5; rep++) for (const mode of ['off', 'on']) {
        debugSetPb({ biomes: ALLSW ? every(mode === 'on') : { [KEY]: mode === 'on' } });
        await new Promise(z2 => setTimeout(z2, 2500));      // the switch reset the ground cache: let it re-bake
        out[mode].push(await count(2000));
      }
      debugSetPb({ biomes: ALLSW ? SHIP : { [KEY]: false } });  // leave it as it ships
      const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
      const st = debugPbInfo();
      return { on: avg(out.on), off: avg(out.off), onAll: out.on, offAll: out.off,
               sw: st.PIXEL_BIOMES, sprites: st.forgeCacheSize, bakes: st.stats.bakes, fails: st.stats.fails };
    }, { KEY, ALLSW });
    const cost = r.off / r.on;      // > 1 means the biome costs frames
    console.log(`${LABEL} frame rate at zoom ${z}: on ${r.on.toFixed(1)} fps, off ${r.off.toFixed(1)} fps ` +
      `— frame COST x${cost.toFixed(3)} (limit 1.15) — on ${r.onAll.map(v => v.toFixed(1))}, off ${r.offAll.map(v => v.toFixed(1))}`);
    console.log(`  switches after: ${JSON.stringify(r.sw)}; forge cache ${r.sprites} sprites, ${r.bakes} bakes, ${r.fails} failed`);
  }
  if (errs.length) console.log('PAGE ERRORS', errs.slice(0, 6).join(' | '));
  await b.close();
})();

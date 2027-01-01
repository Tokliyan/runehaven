/* S4 world capture (for the owner's before/after GIFs): node debug/s4cap.js <outdir> <html> <spot> <dayT> <frames> <pb:on|off> [weather] [gapMs] [wind:off|low|full] [rebuild:seed:<n>]
   spot: plains | meadow | forest | darkforest | sand | coast | border:<a>:<b> (a tile of biome a with biome b in view) | at:<x>,<y> (one named tile, slice 9d)
   pb: a biome key or comma list (plains, meadow, forest, darkforest, sand, coast, plains,meadow) = ONLY those switches on (the "after" look while the shipped switch is still false); off = every S4 biome
   switch off (the "before" look, same as main); on = the build's own switches; all = every switch on.
   dayT: 0..1 world clock (0.25 morning, 0.45 golden dusk; pick a night value where nightAlpha(dayT) >= 0.6).
   wind: slice 7b added this — the Wind motion SETTING to capture under (off | low | full). Left out, the build's own
   default stands, which is what every capture before slice 7b used. It exists because two of that slice's three GIFs
   are about what the wind setting does: blowing sand at Low, and the Dark Forest's mist holding still at Off.
   rebuild: slice 9g added this, for the one GIF that is about what a WORLD REBUILD leaves behind.
   `seed:<n>` warms the camera up in the world the capture booted into, then rebuilds the world to seed
   <n> through debugWorldSeedSet -- tileCache.clear(), elevCache, rawHCache, placeLandmarks and
   buildFeatureList, which is performWorldReset()'s own rebuild block and therefore reaches
   pbOnGroundReset by the same chain -- puts the camera back on the same tile, warms again and only then
   captures. A FIXED seed and not the real Unmaking's random one, because the before half and the after
   half have to land in the SAME new world or the two pictures are not comparable; run4's own clause
   drives performWorldReset() itself. Left out, nothing is rebuilt and the tool behaves exactly as it
   did for slices 1b through 9d.
   Enters the real world (stubbed Supabase), stands there, warms up, saves canvas frames. */
const fs = require('fs'), path = require('path'), pw = require('playwright');
const [OUT, FILE, SPOT, DAYT, NF, PB, WX, GAP, WND, RST] = process.argv.slice(2);
const STUB = fs.readFileSync(path.join(__dirname, 'shot.js'), 'utf8').match(/const STUB = `([\s\S]*?)`;/)[1];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await pw.chromium.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
    if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB }); return r.abort(); });
  await p.goto('file://' + path.resolve(FILE)); await p.waitForTimeout(1200);
  await p.evaluate(() => { document.querySelectorAll('.class-card')[0].click(); document.getElementById('username').value = 'Harsh';
    document.getElementById('pinInput').value = '2468'; const u = document.getElementById('sbUrl'), k = document.getElementById('sbKey');
    if (u) u.value = 'https://stub.supabase.co'; if (k) k.value = 'stub-key'; document.getElementById('enterBtn').onclick(); });
  await p.waitForFunction(() => document.getElementById('login').style.display === 'none', null, { timeout: 90000 });
  await p.waitForTimeout(2000); await p.keyboard.press('Escape');
  const info = await p.evaluate(async ({ SPOT, DAYT, NF, PB, WX, GAP, WND, RST }) => {
    const BN = { plains: B.PLAINS, meadow: B.MEADOW, forest: B.FOREST, darkforest: B.DARKFOREST, sand: B.SAND, coast: B.SAND };
    if (PB === 'off' && typeof debugSetPb === 'function') debugSetPb({ biomes: { plains: false, meadow: false, forest: false, darkforest: false, sand: false, coast: false } });
    if (!['on', 'off', 'all'].includes(PB) && typeof debugSetPb === 'function') {   // any comma list of biome keys: ONLY those switches on (plains | meadow | plains,meadow | ...)
      const keys = String(PB).split(','), bi = { plains: false, meadow: false, forest: false, darkforest: false, sand: false, coast: false };
      for (const k of keys) if (k in bi) bi[k] = true; debugSetPb({ biomes: bi }); }
    if (PB === 'all' && typeof debugSetPb === 'function') debugSetPb({ biomes: { plains: true, meadow: true, forest: true, darkforest: true, sand: true, coast: true } });
    window.updateMob = function () {}; window.drawPlayerPlate = () => {}; window.queueWorldLabel = () => {};
    let want, other = null;
    if (SPOT.startsWith('border:')) { const s = SPOT.split(':'); want = BN[s[1]]; other = BN[s[2]]; } else want = BN[SPOT];
    let best = null;
    /* slice 9d step 4: `at:<x>,<y>` stands on one named tile instead of letting
       the biome finder choose. The river the `noise` repo trial carves through
       the lowland has no PIXEL_BIOMES key of its own — inland it is plain
       B.WATER — so there was no other way to name its ground. The finder below
       is untouched and still runs for every other spot: its own loop already
       stops as soon as `best` is non-null. */
    if (SPOT.indexOf('at:') === 0) {
      const sAt = SPOT.slice(3).split(',');
      /* Both coordinates must be real numbers on the map. Without this a
         typo gives { x: NaN, y: NaN }, which is TRUTHY, so the finder's own
         `if (!best) return { err: ... }` never fires: the capture would run
         with a NaN camera, write every frame, and print "at":{"x":null}
         because JSON.stringify turns NaN into null. The printed `at` line is
         this tool's only provenance record, so it must never be a null. */
      if (sAt.length === 2 && Number.isFinite(+sAt[0]) && Number.isFinite(+sAt[1])
          && +sAt[0] >= 0 && +sAt[0] < N && +sAt[1] >= 0 && +sAt[1] < N) best = { x: +sAt[0], y: +sAt[1] };
    }
    for (let r = 4; r < 900 && !best; r += 3) for (let a = 0; a < 72 && !best; a++) {
      const x = Math.round(SPAWN.x + Math.cos(a / 72 * 6.283) * r), y = Math.round(SPAWN.y + Math.sin(a / 72 * 6.283) * r);
      if (biomeAt(x, y) !== want) continue;
      let same = 0, oth = 0, sea = 0;
      for (let oy = -5; oy <= 5; oy++) for (let ox = -5; ox <= 5; ox++) { const q = biomeAt(x + ox, y + oy);
        if (q === want) same++; if (other !== null && q === other) oth++; if (q === B.SHALLOW || q === B.WATER) sea++; }
      if (other !== null ? (same > 45 && oth > 35) : SPOT === 'coast' ? (sea > 25 && same > 30) : same > 100) best = { x, y };
    }
    if (!best) return { err: 'no spot ' + SPOT };
    for (const m of mobs) { if (Math.hypot(m.x - best.x, m.y - best.y) < 16) { m.x += 40; m.y += 40; } }
    debugSetDayT(+DAYT); me.x = best.x + 0.5; me.y = best.y + 0.5; cam.x = me.x; cam.y = me.y;
    if (WX && WX !== '-' && typeof debugSetWeather === 'function') try { debugSetWeather({ force: WX }); } catch (e) {}
    if (WND && WND !== '-' && typeof setSetting === 'function') try { setSetting('wind', WND); } catch (e) {}
    await new Promise(r => setTimeout(r, 1500));
    const tW0 = performance.now(); while (performance.now() - tW0 < 2500) await new Promise(r => requestAnimationFrame(() => r()));
    /* slice 9g: rebuild the world under a camera that does not move, then warm again */
    let rebuilt = null;
    if (RST && RST.indexOf('seed:') === 0 && typeof debugWorldSeedSet === 'function') {
      const rs = +RST.slice(5);
      if (!Number.isFinite(rs)) return { err: 'bad rebuild seed ' + RST };
      const was = debugWorldSeedSet(rs);
      me.x = best.x + 0.5; me.y = best.y + 0.5; cam.x = me.x; cam.y = me.y;
      const tR0 = performance.now(); while (performance.now() - tR0 < 3000) await new Promise(r => requestAnimationFrame(() => r()));
      rebuilt = { from: was, to: rs, biomeNow: biomeAt(best.x, best.y),
                  air: typeof debugPbAirInfo === 'function' ? { chunks: debugPbAirInfo().chunks, dapples: debugPbAirInfo().dapples, shafts: debugPbAirInfo().shafts } : null };
    }
    const shots = [];
    for (let f = 0; f < +NF; f++) {
      await new Promise(r => requestAnimationFrame(() => r()));
      shots.push(canvas.toDataURL('image/png'));
      await new Promise(r => setTimeout(r, +(GAP || 110)));
    }
    window.__shots = shots;
    return { at: best, biome: biomeAt(best.x, best.y), n: shots.length, weather: curWeather, rebuilt,
      wind: typeof debugSettingsInfo === 'function' ? debugSettingsInfo().SETTINGS.wind : null,
      air: typeof debugPbAirInfo === 'function' ? { mist: debugPbAirInfo().mistPuffs, streaks: debugPbAirInfo().sandStreaks, streakSpawns: debugPbAirInfo().streakSpawns } : null,
      pb: typeof debugPbInfo === 'function' ? { sw: debugPbInfo().PIXEL_BIOMES, st: debugPbInfo().stats } : null };
  }, { SPOT, DAYT, NF, PB, WX, GAP, WND, RST });
  if (info.err) { console.log(info.err); process.exit(1); }
  for (let i = 0; i < info.n; i++) { const u = await p.evaluate(i => window.__shots[i], i); fs.writeFileSync(`${OUT}/${String(i).padStart(3, '0')}.png`, Buffer.from(u.split(',')[1], 'base64')); }
  console.log(JSON.stringify({ at: info.at, n: info.n, weather: info.weather, wind: info.wind, air: info.air, rebuilt: info.rebuilt, sw: info.pb && info.pb.sw, tufts: info.pb && info.pb.st.tufts, tuftsHidden: info.pb && info.pb.st.tuftsHidden, fails: info.pb && info.pb.st.fails }));
  if (errs.length) console.log('ERRS', errs.slice(0, 6).join('\n'));
  await b.close();
})();

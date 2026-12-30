/* run6.js — S4 Performance browser gates (Playwright). Usage: node run6.js [html]
   1. PIXEL MATCH: at four camera positions (Spawn, a coastline, the volcano
      rim, a forest edge) draw one ground-only frame with the ground cache OFF
      and one with it ON (debugGroundFrame — underlay and ground pass only, so
      no entity, particle, HUD or clock is in it), and count pixels whose
      largest channel difference is > 8. Each must be <= 0.5% of the frame.
   2. FRAME RATE: in one session, at the Colosseum and the Bazaar, frames per
      second with the cache ON must be >= 1.2x the frames with it OFF (owner
      decision 2026-10-21; README has the measurements). The no-ground
      ceiling is printed beside it.
   3. LIVING WORLD S1 (camera zoom + device pixels): the same pixel match at
      zoom 1.0 and 2.2 at the spawn and a forest edge; a second page at
      deviceScaleFactor 2 (canvas must be 2x the window, pixel match at the
      1.6x default); and at the Bazaar the frame rate at 1.6x and 2.2x must be
      >= 0.9x the 1.0x figure, measured interleaved in one session.
   Like shot.js, a machine without Playwright or Chromium prints "skipped"
   and exits 0 — every jsdom gate in run3/run4/run5 still runs. Stubbed
   Supabase; never touches the network or the live database. */
const fs = require('fs'), path = require('path');
let pw;
try { pw = require('playwright'); }
catch (e) {
  try { pw = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); }
  catch (e2) { console.log('skipped: playwright is not available (' + e.message.split('\n')[0] + ')'); process.exit(0); }
}
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'runehaven.html'));
const EXE = process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium';
if (!fs.existsSync(EXE)) { console.log('skipped: no Chromium at ' + EXE); process.exit(0); }

const STUB = `
(function(){
  const tableData = { world:{seed:123456789,created_at:new Date(Date.now()-864e5*3).toISOString()},
    mined_nodes:[],players:null,ground_items:[],base_pieces:[],pets:[],account_pins:[] };
  function chain(t){ const c=new Proxy(function(){},{get(_,p){ if(p==='then'){const d=tableData[t];return r=>r({data:d===undefined?null:d,error:null});} return ()=>c; }, apply(){return c;}}); return c; }
  window.supabase = { createClient:()=>({ from:t=>chain(t), rpc:()=>chain('rpc'),
    channel:()=>{const ch={on:()=>ch,subscribe:cb=>{if(cb)setTimeout(()=>cb('SUBSCRIBED'),0);return ch;},send:async()=>{},track:async()=>{},untrack:async()=>{},presenceState:()=>({})};return ch;},
    removeChannel:()=>{} }) };
})();`;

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
    document.getElementById('username').value = 'GateBot';
    document.getElementById('pinInput').value = '2468';
    const u = document.getElementById('sbUrl'), k = document.getElementById('sbKey');
    if (u) u.value = 'https://stub.supabase.co'; if (k) k.value = 'stub-key';
    document.getElementById('enterBtn').onclick();
  });
  await p.waitForFunction(() => document.getElementById('login').style.display === 'none', null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  await p.keyboard.press('Escape');
  const results = [];

  /* ---- 1. pixel match ------------------------------------------------- */
  const spots = await p.evaluate(() => {
    const out = {};
    const ring = (cx, cy, rMax, test) => {
      for (let r = 0; r <= rMax; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
        if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) continue;
        if (test(x, y)) return [x, y];
      }
      return null;
    };
    out.spawn = [Math.floor(SPAWN.x), Math.floor(SPAWN.y)];
    out.coast = ring(SPAWN.x, SPAWN.y, 400, (x, y) => biomeAt(x, y) === B.SHALLOW &&
      heightAt(x, y - 1) >= 0 && heightAt(x + 1, y) >= 0);
    out.volcanoRim = ring(VOLCANO.x, VOLCANO.y, 160, (x, y) => biomeAt(x, y) === B.LAVA &&
      biomeAt(x + 1, y) !== B.LAVA && heightAt(x + 1, y) > heightAt(x, y));
    out.forestEdge = ring(SPAWN.x, SPAWN.y, 600, (x, y) => biomeAt(x, y) === B.FOREST &&
      biomeAt(x + 1, y) === B.PLAINS && biomeAt(x, y + 1) === B.PLAINS);
    return out;
  });
  for (const [name, at] of Object.entries(spots)) {
    if (!at) { results.push([`S4 pixel match: found a ${name} camera position`, false]); continue; }
    const r = await p.evaluate(([x, y]) => {
      // a fractional camera on purpose: the camera offset is snapped to whole pixels for BOTH paths (camOffset), so this proves the snap holds
      me.x = x + 0.37; me.y = y + 0.61; cam.x = me.x; cam.y = me.y; me.diving = false;
      const w = canvas.width, h = canvas.height;
      debugGroundFrame(false);
      const off = ctx.getImageData(0, 0, w, h).data;
      const info = debugGroundFrame(true);
      const on = ctx.getImageData(0, 0, w, h).data;
      let diff = 0;
      for (let i = 0; i < off.length; i += 4) {
        const d = Math.max(Math.abs(off[i] - on[i]), Math.abs(off[i + 1] - on[i + 1]), Math.abs(off[i + 2] - on[i + 2]));
        if (d > 8) diff++;
      }
      return { diff, total: w * h, passes: info.passes, chunks: info.size, cached: debugGroundCache().blits > 0 };
    }, at);
    const pct = 100 * r.diff / r.total;
    console.log(`pixel match ${name} at ${at}: ${r.diff} of ${r.total} px differ by > 8 (${pct.toFixed(3)}%), ${r.passes} passes, ${r.chunks} chunks cached`);
    results.push([`S4 pixel match at ${name}: ${pct.toFixed(3)}% of the frame differs by more than 8 (limit 0.5%)`, r.cached && pct <= 0.5]);
  }

  /* ---- 2. frame rate -------------------------------------------------- */
  /* Living World S1: the S4 frame-rate gate is measured at zoom 1, the 1:1
     camera it was calibrated at — at the 1.6x default far fewer tiles are on
     screen and headless Chrome sits on its 60 fps vsync cap with the cache on
     AND off, so a ratio there measures the cap, not the cache. The zoom's own
     frame-rate gates follow below. */
  await p.evaluate(() => debugSetZoom(1));
  for (const [name, expr] of [['Colosseum', 'COLOSSEUM'], ['Bazaar', 'BAZAAR']]) {
    const r = await p.evaluate(async (expr) => {
      const P = eval(expr);
      me.x = P.x + 0.5; me.y = P.y + (expr === 'COLOSSEUM' ? 9.5 : 0.5); cam.x = me.x; cam.y = me.y;
      const count = ms => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
      const out = { on: [], off: [], none: [] };
      debugSetGroundCache(true); await new Promise(z => setTimeout(z, 2500));   // let every visible chunk bake
      const pass = window.drawGroundPass;
      for (let rep = 0; rep < 5; rep++) for (const mode of ['off', 'on', 'none']) {
        // 'none' draws no ground at all: the ceiling any ground cache could reach (printed, not gated)
        window.drawGroundPass = mode === 'none' ? () => {} : pass;
        debugSetGroundCache(mode !== 'off'); await new Promise(z => setTimeout(z, 300));
        out[mode].push(await count(2000));
      }
      window.drawGroundPass = pass;
      debugSetGroundCache(true);
      const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
      return { on: avg(out.on), off: avg(out.off), none: avg(out.none), onAll: out.on, offAll: out.off };
    }, expr);
    console.log(`frame rate ${name}: cache on ${r.on.toFixed(1)} fps, off ${r.off.toFixed(1)} fps (x${(r.on / r.off).toFixed(2)}); no ground at all ${r.none.toFixed(1)} fps (ceiling x${(r.none / r.off).toFixed(2)}) — on ${r.onAll.map(v => v.toFixed(1))}, off ${r.offAll.map(v => v.toFixed(1))}`);
    /* Owner decision 2026-10-21 (README, Performance spec, frame-rate gate):
       the bar is 1.2x. At build time drawing NO ground reached only 1.39x at
       the Colosseum, so 1.4x was out of reach for any ground cache there. */
    results.push([`S4 frame rate at ${name}: cache on ${r.on.toFixed(1)} fps >= 1.2x cache off ${r.off.toFixed(1)} fps (ceiling x${(r.none / r.off).toFixed(2)})`, r.on >= 1.2 * r.off]);
  }

  /* ---- 3. Living World S1: the pixel match at every scale ------------------
     The same method as section 1 — one ground-only frame with the cache OFF
     and one with it ON, pixels whose largest channel differs by more than 8,
     at most 0.5% — but at the zoom range's two ends (1.0 and 2.2) at the
     spawn and the forest edge. After each zoom the real loop is given 1.5 s to
     re-bake every visible chunk at the new scale (the cache never bakes while
     the zoom moves and re-bakes two a frame after), and the frame is only
     compared if no stale chunk is left in it: a resampled chunk is a
     different image by design. */
  const cmpFrame = () => {
    const w = canvas.width, h = canvas.height;
    const s0 = debugGroundCache().staleBlits || 0;
    debugGroundFrame(false);
    const off = ctx.getImageData(0, 0, w, h).data;
    const info = debugGroundFrame(true);
    const on = ctx.getImageData(0, 0, w, h).data;
    let diff = 0;
    for (let i = 0; i < off.length; i += 4) {
      const d = Math.max(Math.abs(off[i] - on[i]), Math.abs(off[i + 1] - on[i + 1]), Math.abs(off[i + 2] - on[i + 2]));
      if (d > 8) diff++;
    }
    const g = debugGroundCache();
    return { diff, total: w * h, passes: info.passes, chunks: info.size, cached: g.blits > 0, stale: (g.staleBlits || 0) - s0, scale: g.VIEW_SCALE, bakeScale: g.bakeScale, w, h };
  };
  const goTo = ([x, y, z]) => {
    if (z) debugSetZoom(z);
    me.x = x + 0.37; me.y = y + 0.61; cam.x = me.x; cam.y = me.y; me.diving = false;
  };
  for (const z of [1, 2.2]) {
    for (const name of ['spawn', 'forestEdge']) {
      const at = spots[name];
      if (!at) { results.push([`Living World S1 pixel match at ${z}x: found a ${name} camera position`, false]); continue; }
      await p.evaluate(goTo, [at[0], at[1], z]);
      await p.waitForTimeout(1500);
      const r = await p.evaluate(cmpFrame);
      const pct = 100 * r.diff / r.total;
      console.log(`pixel match ${z}x ${name} at ${at}: ${r.diff} of ${r.total} px differ by > 8 (${pct.toFixed(3)}%), scale ${r.scale}, ${r.passes} passes, ${r.chunks} chunks cached, ${r.stale} stale blits`);
      results.push([`Living World S1 pixel match at ${z}x at the ${name}: ${pct.toFixed(3)}% of the frame differs by more than 8 (limit 0.5%), view scale ${r.scale}, ${r.stale} stale chunks in the frame`,
        r.cached && r.stale === 0 && r.scale === z && pct <= 0.5]);
    }
  }

  /* ---- 4. Living World S1: a Retina screen --------------------------------
     A second page at deviceScaleFactor 2, set up exactly like the first. The
     backing store must be 2x the CSS size (and the page must see ratio 2),
     and the cached ground must still match the direct path pixel for pixel at
     the 1.6x default — a backing scale of 3.2, the cap on the bake scale. */
  const errs2 = [];
  const p2 = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  p2.on('pageerror', e => errs2.push(e.message));
  await p2.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith('file:')) return r.continue();
    if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB });
    return r.abort();
  });
  await p2.goto('file://' + FILE);
  await p2.waitForTimeout(1500);
  await p2.evaluate(() => {
    document.querySelectorAll('.class-card')[3].click();
    document.getElementById('username').value = 'GateBot';
    document.getElementById('pinInput').value = '2468';
    const u = document.getElementById('sbUrl'), k = document.getElementById('sbKey');
    if (u) u.value = 'https://stub.supabase.co'; if (k) k.value = 'stub-key';
    document.getElementById('enterBtn').onclick();
  });
  await p2.waitForFunction(() => document.getElementById('login').style.display === 'none', null, { timeout: 120000 });
  await p2.waitForTimeout(1500);
  await p2.keyboard.press('Escape');
  const ret = await p2.evaluate(() => ({ dpr: window.devicePixelRatio, iw: innerWidth, ih: innerHeight, cw: canvas.width, ch: canvas.height, zoom: zoomNow, scale: VIEW_SCALE,
    lightW: lightCanvas.width, lightH: lightCanvas.height }));
  console.log(`retina page: devicePixelRatio ${ret.dpr}, inner ${ret.iw}x${ret.ih}, canvas ${ret.cw}x${ret.ch}, zoom ${ret.zoom}, view scale ${ret.scale}, light canvas ${ret.lightW}x${ret.lightH}`);
  results.push([`Living World S1 Retina: devicePixelRatio ${ret.dpr} gives a backing store of 2x the window — canvas ${ret.cw}x${ret.ch} = 2 x ${ret.iw}x${ret.ih}, at the 1.6x default (view scale ${ret.scale})`,
    ret.dpr === 2 && ret.cw === 2 * ret.iw && ret.ch === 2 * ret.ih && ret.zoom === 1.6 && ret.scale === 3.2]);
  results.push([`Living World S1 Retina: the night light canvas stays CSS-sized (${ret.lightW}x${ret.lightH}), not 4x the fill`, ret.lightW === ret.iw && ret.lightH === ret.ih]);
  for (const name of ['spawn', 'forestEdge']) {
    const at = spots[name];
    if (!at) { results.push([`Living World S1 Retina pixel match: found a ${name} camera position`, false]); continue; }
    await p2.evaluate(goTo, [at[0], at[1], 1.6]);
    await p2.waitForTimeout(1500);
    const r = await p2.evaluate(cmpFrame);
    const pct = 100 * r.diff / r.total;
    console.log(`pixel match retina 1.6x ${name} at ${at}: ${r.diff} of ${r.total} px differ by > 8 (${pct.toFixed(3)}%), scale ${r.scale}, bake scale ${r.bakeScale}, ${r.passes} passes, ${r.chunks} chunks cached, ${r.stale} stale blits`);
    results.push([`Living World S1 Retina pixel match at 1.6x at the ${name}: ${pct.toFixed(3)}% of the ${r.w}x${r.h} frame differs by more than 8 (limit 0.5%), ${r.stale} stale chunks in the frame`,
      r.cached && r.stale === 0 && r.w === 2 * ret.iw && r.scale === 3.2 && r.bakeScale === 3.2 && pct <= 0.5]);
  }
  await p2.close();
  if (errs2.length) results.push(['Living World S1 run6: no page errors on the Retina page (' + errs2.slice(0, 3).join(' | ') + ')', false]);

  /* ---- 5. Living World S1: zooming in must not cost frame rate -------------
     At the Bazaar, in one session, interleaved (1.0, 1.6, 2.2, 1.0, ...), the
     average frames per second at 1.6x and at 2.2x must each be at least 0.9x
     the 1.0x figure. Each switch is a debugSetZoom (a jump, no ease) followed
     by 1.5 s for the cache to re-bake every visible chunk at the new scale,
     so what is timed is the settled frame, which is what a player sits in. */
  {
    const r = await p.evaluate(async () => {
      const P = BAZAAR;
      me.x = P.x + 0.5; me.y = P.y + 0.5; cam.x = me.x; cam.y = me.y; me.diving = false;
      debugSetGroundCache(true);
      const count = ms => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
      const out = { 1: [], 1.6: [], 2.2: [] };
      for (let rep = 0; rep < 4; rep++) for (const z of [1, 1.6, 2.2]) {
        debugSetZoom(z); await new Promise(res => setTimeout(res, 1500));
        out[z].push(await count(2000));
      }
      const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
      debugSetZoom(1.6);
      return { f1: avg(out[1]), f16: avg(out[1.6]), f22: avg(out[2.2]), all: out };
    });
    console.log(`frame rate by zoom at the Bazaar: 1.0x ${r.f1.toFixed(1)} fps, 1.6x ${r.f16.toFixed(1)} fps (x${(r.f16 / r.f1).toFixed(2)}), 2.2x ${r.f22.toFixed(1)} fps (x${(r.f22 / r.f1).toFixed(2)}) — 1.0 ${r.all[1].map(v => v.toFixed(1))}, 1.6 ${r.all[1.6].map(v => v.toFixed(1))}, 2.2 ${r.all[2.2].map(v => v.toFixed(1))}`);
    results.push([`Living World S1 frame rate at the Bazaar: 1.6x ${r.f16.toFixed(1)} fps >= 0.9 x the 1.0x figure ${r.f1.toFixed(1)} fps (x${(r.f16 / r.f1).toFixed(2)})`, r.f16 >= 0.9 * r.f1]);
    results.push([`Living World S1 frame rate at the Bazaar: 2.2x ${r.f22.toFixed(1)} fps >= 0.9 x the 1.0x figure ${r.f1.toFixed(1)} fps (x${(r.f22 / r.f1).toFixed(2)})`, r.f22 >= 0.9 * r.f1]);
  }

  /* ---- 6. Living World S2: the Pixel Forge in a real browser ---------------
     jsdom's canvas is a stub, so the real bake is only provable here.
     (1) Every class is baked through forgeBake at forgeGrid(1.6).px with a
         sword strike frame: it must return a canvas whose pixels are only
         alpha 0 or 255 and use at most FORGE_MAX_COLORS colours.
     (2) The boxes are big enough: across every class and every state (all
         attack kinds and frames, gathering, casting, hurt, the death fall,
         the emotes — baked in the wide box; idle, walk, block, taming — in
         the narrow one) no solid pixel touches the sprite's outer edge, so
         nothing is clipped (a spear thrust, the dust cloud, a raised arm).
     (3) Standing still, the cache goes quiet: after the idle loop has been
         baked, 60 rendered frames add no bake, no live draw, no fallback, the
         forge stays on and the sprites are served as hits.
     (4) A bake costs less than 4 ms on average (the cost that is paid once
         per new frame of a player, never per drawn frame). */
  {
    const r = await p.evaluate(() => {
      const S = 2.4, FI = debugForgeInfo(), px16 = forgeGrid(1.6).px, px22 = forgeGrid(2.2).px;
      const classes = Object.keys(CLASSES);
      const mk = (cls, fr, o) => Object.assign({ owner: 'gate', cls, S, tier: 'iron', face: { x: 1, y: 1 }, wk: fr.tool || 'sword', atier: 'iron', blocking: false, cos: null,
        step: fr.step, bob: fr.bob, pose: fr.P, tA: fr.tA, animKey: fr.key, wide: false }, o || {});
      const scan = (e) => {
        const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set();
        let badAlpha = 0, solid = 0, edge = 0;
        for (let y = 0; y < e.H; y++) for (let x = 0; x < e.W; x++) {
          const i = (y * e.W + x) * 4, a = d[i + 3];
          if (a !== 0 && a !== 255) badAlpha++;
          if (a === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (x === 0 || y === 0 || x === e.W - 1 || y === e.H - 1) edge++; }
        }
        return { badAlpha, solid, colours: cols.size, edge };
      };
      const out = { px16, classes: [], tot: 0, edgeBad: [], times: [], maxColours: 0, nulls: 0, FI: { MAXC: FI.FORGE_MAX_COLORS } };
      // (1) one strike frame of a sword for each class
      const dur = swingDur('sword');
      const strike = heroAnimFrame({ s: 'attack', k: 'sword', at: 0, dur }, 3.5 / 8 * dur, 0);
      for (const cls of classes) {
        const t0 = performance.now();
        const e = forgeBake(mk(cls, strike, { wide: true }), px16);
        const ms = performance.now() - t0;
        if (!e) { out.nulls++; out.classes.push({ cls, null: true }); continue; }
        const s = scan(e); e.cv.width = e.cv.height = 0;
        out.classes.push({ cls, isCanvas: e.cv instanceof HTMLCanvasElement, W: e.W, H: e.H, px: e.px, colours: s.colours, reported: e.colors, badAlpha: s.badAlpha, solid: s.solid, ms });
        out.maxColours = Math.max(out.maxColours, s.colours);
      }
      // (2) every state, every frame, every class: nothing touches the edge of its box
      const jobs = [];
      const atk = ['sword', 'axe', 'dagger', 'spear', 'staff', 'fists', 'bow', 'crossbow'];
      for (const k of atk) { const d2 = k === 'bow' || k === 'crossbow' ? ANIM_SHOOT_MS : swingDur(k); for (let i = 0; i < 8; i++) jobs.push([heroAnimFrame({ s: 'attack', k, at: 0, dur: d2 }, (i + 0.5) / 8 * d2, 0), true, k === 'fists' ? null : k, 'attack ' + k + ' ' + i]); }
      for (const k of ['chop', 'mine', 'pick']) for (let i = 0; i < 6; i++) jobs.push([heroAnimFrame({ s: 'gather', k, at: 0, dur: ANIM_GATHER_MS }, (i + 0.5) / 6 * ANIM_GATHER_MS, 0), true, null, 'gather ' + k + ' ' + i]);
      for (let i = 0; i < 6; i++) { jobs.push([heroAnimFrame({ s: 'cast', at: 0, dur: ANIM_CAST_MS }, (i + 0.5) / 6 * ANIM_CAST_MS, 0), true, 'staff', 'cast ' + i]); jobs.push([heroAnimFrame({ s: 'death', at: 0, dur: ANIM_DEATH_MS }, (i + 0.5) / 6 * ANIM_DEATH_MS, 0), true, 'sword', 'death ' + i]); }
      for (let i = 0; i < 3; i++) jobs.push([heroAnimFrame({ s: 'hurt', at: 0, dur: ANIM_HURT_MS }, (i + 0.5) / 3 * ANIM_HURT_MS, 0), true, 'sword', 'hurt ' + i]);
      for (let i = 0; i < 8; i++) jobs.push([heroAnimFrame({ s: 'emote', k: 'wave', at: 0, dur: 1600 }, i * 100 + 10, 0), true, 'sword', 'wave ' + i]);
      for (let i = 0; i < 6; i++) jobs.push([heroAnimFrame({ s: 'emote', k: 'cheer', at: 0, dur: 1400 }, i * 100 + 10, 0), true, 'sword', 'cheer ' + i]);
      jobs.push([heroAnimFrame({ s: 'emote', k: 'sit', at: 0, dur: 0 }, 10, 0), true, 'sword', 'sit']);
      for (let i = 0; i < 24; i++) jobs.push([heroAnimFrame({ s: 'idle' }, 0, i * 200 + 3), false, 'sword', 'idle ' + i]);
      const stride = 2 * Math.PI * WALK_MS;
      for (let i = 0; i < 8; i++) jobs.push([heroAnimFrame({ s: 'walk' }, 0, (i + 0.5) / 8 * stride), false, 'sword', 'walk ' + i]);
      jobs.push([heroAnimFrame({ s: 'block' }, 0, 0), false, 'sword', 'block'], [heroAnimFrame({ s: 'tame', at: 0 }, 100, 0), false, 'sword', 'tame']);
      out.jobs = jobs.length;
      for (const px of [px16, px22]) for (const cls of (px === px16 ? classes : ['Knight'])) for (const [fr, wide, wk, label] of jobs) for (const face of [1, -1]) {
        const t0 = performance.now();
        const e = forgeBake(mk(cls, fr, { wide, wk, face: { x: face, y: 1 }, blocking: label === 'block' }), px);
        const ms = performance.now() - t0;
        out.times.push([wide, ms]);
        if (!e) { out.nulls++; continue; }
        const s = scan(e); out.tot++; e.cv.width = e.cv.height = 0;
        out.maxColours = Math.max(out.maxColours, s.colours);
        if (s.edge || s.badAlpha || s.colours > FI.FORGE_MAX_COLORS) out.edgeBad.push(`${cls} ${label} ${face} @${px.toFixed(3)}: edge ${s.edge} badAlpha ${s.badAlpha} colours ${s.colours}`);
      }
      return out;
    });
    for (const c of r.classes) console.log(`forge bake ${c.cls}: ${c.null ? 'null' : `${c.W}x${c.H} art px at ${c.px}, ${c.colours} colours (reported ${c.reported}), ${c.solid} solid px, ${c.badAlpha} partly transparent, ${c.ms.toFixed(2)} ms`}`);
    results.push([`Living World S2 forge (1): each of the ${r.classes.length} classes bakes a sword strike frame at forgeGrid(1.6).px (${r.px16}) into a canvas of only alpha 0 / 255 with at most ${r.FI.MAXC} colours (most used ${r.maxColours})`,
      r.classes.length === 5 && r.classes.every(c => !c.null && c.isCanvas && c.badAlpha === 0 && c.colours <= r.FI.MAXC && c.colours <= c.reported && c.reported <= r.FI.MAXC && c.solid > 150 && c.W > 20 && c.H > 20)]);
    results.push([`Living World S2 forge (2): the boxes never clip — ${r.tot} sprites (${r.jobs} state frames x 5 classes x both facings at 1.6x, plus the Knight at 2.2x) have no solid pixel on their outer edge, only alpha 0 / 255 and at most ${r.FI.MAXC} colours${r.edgeBad.length ? '; first offenders: ' + r.edgeBad.slice(0, 4).join(' | ') : ''}`,
      r.nulls === 0 && r.tot === r.jobs * (5 + 1) * 2 && r.edgeBad.length === 0]);
    const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const tn = r.times.filter(t => !t[0]).map(t => t[1]), tw = r.times.filter(t => t[0]).map(t => t[1]), ta = r.times.map(t => t[1]).concat(r.classes.map(c => c.ms));
    const srt = ta.slice().sort((a, b) => a - b), p95 = srt[Math.floor(srt.length * 0.95)];
    console.log(`forge bake time over ${ta.length} bakes: average ${avg(ta).toFixed(2)} ms (narrow ${avg(tn).toFixed(2)}, wide ${avg(tw).toFixed(2)}), p95 ${p95.toFixed(2)}, max ${srt[srt.length - 1].toFixed(2)}`);
    /* Living World S3: limit 4 -> 6 ms. Reason: the owner-approved finer grid (one art px = one screen px at 1.6x) has ~3-4x the art pixels per sprite
       (the quantize + finish passes run over all of them). Measured on a quiet machine on the S3 branch before this change: average 4.58 ms
       (narrow 3.02, wide 5.06); 6 ms is the smallest round figure with ~30% headroom over it. */
    results.push([`Living World S2 forge (4): a bake is cheap — over ${ta.length} bakes the average is ${avg(ta).toFixed(2)} ms (narrow ${avg(tn).toFixed(2)}, wide ${avg(tw).toFixed(2)}; limit 6 ms), p95 ${p95.toFixed(2)} ms`, avg(ta) < 6]);
  }
  {
    /* (3) standing still: the idle loop is 24 frames of 200 ms, so give the real loop longer than one loop to bake them all */
    await p.evaluate(() => { debugSetForge(false); debugSetForge(true); debugSetZoom(1.6); me.x = SPAWN.x + 0.5; me.y = SPAWN.y + 0.5; cam.x = me.x; cam.y = me.y; me.diving = false; });
    await p.waitForTimeout(7000);
    const r = await p.evaluate(async () => {
      const a = debugForgeInfo();
      await new Promise(res => { let n = 0; const f = () => { if (++n >= 60) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const b = debugForgeInfo();
      return { on: b.FORGE_ON, a: a.stats, b: b.stats, size: b.size, onBefore: a.FORGE_ON };
    });
    console.log(`standing still: bakes ${r.a.bakes} -> ${r.b.bakes}, hits ${r.a.hits} -> ${r.b.hits}, live ${r.a.live} -> ${r.b.live}, fallbacks ${r.a.fallbacks} -> ${r.b.fallbacks}, ${r.size} sprites cached, forge ${r.on ? 'on' : 'OFF'}`);
    results.push([`Living World S2 forge (3): standing still for 60 rendered frames adds no bake (${r.a.bakes} -> ${r.b.bakes}), no live draw (${r.a.live} -> ${r.b.live}) and no fallback (${r.a.fallbacks} -> ${r.b.fallbacks}); every frame is a cache hit (${r.b.hits - r.a.hits} hits), FORGE_ON stays true and nothing failed (${r.b.failures} failures)`,
      r.onBefore && r.on === true && r.b.bakes === r.a.bakes && r.b.live === r.a.live && r.b.fallbacks === r.a.fallbacks && r.b.hits - r.a.hits >= 55 && r.b.failures === 0 && r.size > 0]);
  }

  /* ---- 7. Living World S3: every creature through the real forge ---------- */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], deathOk: 0, deathN: 0, ms: [], maxC: 0 };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const run = (owner, kind, body, s, opts) => { const n = CR_FRAMES[s], solids = [];
        for (let i = 0; i < n; i++) { forgeBakesLeft = FORGE_BAKES_PER_FRAME; forgeBakeMsLeft = 1e9; const t0 = performance.now();
          const e = crFrame(owner + s + i, kind, opts.sk, body, 0, { s, x: (i + 0.5) / n }, opts); out.ms.push(performance.now() - t0); out.n++;
          if (!e) { out.nulls.push(kind + ' ' + s + i); continue; } const q = scan(e); solids.push(q.solid); out.maxC = Math.max(out.maxC, q.cols);
          if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 20) out.bad.push(`${kind} ${s}${i}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`); }
        if (s === 'death' && solids.length === n) { out.deathN++; if (solids[n - 1] < solids[0] * 0.6) out.deathOk++; } };
      for (const kind of Object.keys(MOBS)) { const m = { kind, id: 'g6' + kind, x: me.x, y: me.y, fx: 1, fy: 0, state: 'idle', ph: 0, hp: 1, maxHp: 1, dead: false, winding: false };
        const big = Math.min(2.4, Math.max(1, (MOB_K[kind] || SPECIES_K[kind] || 1) / 1.5));
        for (const s of ['idle', 'beat', 'move', 'attack', 'hurt', 'death']) { m.dead = s === 'death'; run('g6m', kind, mobBodyFn(m), s, { big, flip: 1, sk: 'm' }); } }
      for (const sp of Object.keys(WILD_SPECIES)) { const big = Math.min(2.2, Math.max(1, (SPECIES_K[sp] || 1) / 1.3)), fam = crFamily(sp);
        for (const s of ['idle', 'beat', 'move', 'happy', 'attack', 'sit']) { if (s === 'attack' && !PET_COMBAT[sp]) continue; if (s === 'happy' && fam === 'dragon') continue;
          run('g6p', sp, speciesBodyFn(sp), s, { big, flip: -1, sk: 's' }); } }
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    console.log(`S3 creature bakes: ${r.n}, average ${avg.toFixed(2)} ms, most colours ${r.maxC}`);
    results.push([`Living World S3 forge (1): every mob x 6 states and every species x its allowed states (${r.n} frames, both facings in play) bakes into alpha 0 / 255, <= 40 colours, never empty — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}`,
      r.n > 1500 && r.nulls.length === 0 && r.bad.length === 0]);
    results.push([`Living World S3 forge (2): every death dissolves — the last frame keeps under 60% of the first's pixels for ${r.deathOk} of ${r.deathN} mobs; average creature bake ${avg.toFixed(2)} ms (limit 10)`, r.deathN >= 15 && r.deathOk === r.deathN && avg < 10]);
    const w = await p.evaluate(async () => {
      debugGrantPet('wolf'); const a = debugForgeInfo().stats;
      await new Promise(res => setTimeout(res, 2500));
      const b = debugForgeInfo().stats;
      return { on: debugForgeInfo().FORGE_ON, cb: b.creatureBakes - a.creatureBakes, fail: b.failures - a.failures, pet: !!eval('forgeLast.get("pet:me")') };
    });
    results.push([`Living World S3 forge (3): in the world a pet is drawn from the forge (pet sprite ${w.pet}, ${w.cb} creature bakes in 2.5 s, ${w.fail} failures, forge on ${w.on})`, w.on && w.pet && w.cb > 0 && w.fail === 0]);
  }


  /* ---- 8. Living World S4: the Plains scenery through the REAL forge ------
     Slice 1a. run4 proves the keys, the quantiser and the budgets without a
     canvas; these are the two figures that need a real one: what a Plains
     sprite actually comes out as, and what a bake actually costs. Only
     Plains is gated — the other five biomes get theirs as each is built. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, keys: [] };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`); };
      PIXEL_BIOMES.plains = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      const px = pbPx();
      /* Plains tufts (grass, tall grass) x 3 variants x 5 lean frames */
      for (const kind of [0, 1]) for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++)
        take(`tuft ${kind}/${v}/${k}`, () => pbTuftSprite(kind, v, k, B.PLAINS, px));
      /* Plains trees (oak, birch, elm) x 3 sizes x 2 variants x 5 lean frames */
      for (const kind of ['oak', 'birch', 'elm']) for (let sb = 0; sb < 3; sb++) for (let v = 0; v < 2; v++) for (let k = -2; k <= 2; k++)
        take(`tree ${kind}/${sb}/${v}/${k}`, () => pbTreeSprite(kind, sb, v, k, px, false));
      /* Plains ground props and decor */
      for (const kind of PB_PROPS.plains) for (let v = 0; v < 6; v++)
        take(`prop ${kind}/${v}`, () => pbPropSprite(kind, v, px, true));
      for (const kind of ['bush', 'flowers', 'wildflowers', 'pebble']) for (let v = 0; v < 6; v++) for (let k = -1; k <= 1; k++)
        take(`decor ${kind}/${v}/${k}`, () => pbSprite('decor|' + kind + '|' + v + '|' + k, px,
          kind === 'wildflowers' ? { l: -14, r: 14, t: -11, b: 3 } : kind === 'bush' ? { l: -11, r: 11, t: -14, b: 3 } : { l: -8, r: 8, t: -10, b: 3 },
          pbDecorDraw(kind, v, k), kind === 'bush' || kind === 'pebble' ? undefined : { finish: false }));
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE GROUND CHUNK BAKE, each one timed on its own rather than a whole
         ground PASS divided by the chunks it happened to bake (which charges
         every blit and every direct tile to the bake and reads ~10 ms). The
         216 sprites above are already in the cache, so these are the warm
         bakes the budget is about; the first one is reported separately
         because a cold chunk also bakes whatever ground props it meets. */
      let pc = null;
      for (let r = 0; r < 9000 && !pc; r++) {
        const tx = 60 + (r * 71) % (N - 120), ty = 60 + (r * 131) % (N - 120);
        let n = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === B.PLAINS) n++;
        if (n >= 200) pc = [tx, ty];
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
      }
      PIXEL_BIOMES.plains = false;
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Plains scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}`);
    results.push([`Living World S4 forge (run6): every Plains scenery sprite bakes for real — ${r.n} tuft, tree, ground-prop and decor sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}`,
      r.n >= 150 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40)]);
    results.push([`Living World S4 perf (run6): a bake stays inside the 6 ms budget with Plains on — ${r.n} scenery sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at} bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks (the first, cold, which also bakes the ground props it meets: ${r.gc.cold.toFixed(2)} ms); the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6 &&
      !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
  }


  /* ---- 9. Living World S4: the MEADOW through the REAL forge -------------
     Slice 4, the same shape as block 8 and measured the same way. run4 proves
     the Meadow's keys, its texture and its budgets without a canvas; these are
     the two figures that need a real one: what a Meadow sprite actually comes
     out as (the flower tufts, the birch-heavy tree mix, the clover props and
     the Meadow's one ambient creature), and what a Meadow ground chunk
     actually costs to bake. The Meadow's switch is put back to false. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, tex: null, bee: null };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return null; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`);
        return q; };
      PIXEL_BIOMES.plains = false; PIXEL_BIOMES.meadow = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
      const px = pbPx();
      /* the Meadow's tufts: grass (kind 0) and the FLOWER kind (2), which is
         the one the Plains never draws — 3 variants x 5 lean frames each */
      for (const kind of [0, 2]) for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++)
        take(`tuft ${kind}/${v}/${k}`, () => pbTuftSprite(kind, v, k, B.MEADOW, px));
      /* its trees (oak, birch, elm — the same three the Plains draws, in a
         birch-heavy mix) and its ground props (stones and clover) */
      for (const kind of ['oak', 'birch', 'elm']) for (let sb = 0; sb < 3; sb++) for (let v = 0; v < 2; v++) for (let k = -2; k <= 2; k++)
        take(`tree ${kind}/${sb}/${v}/${k}`, () => pbTreeSprite(kind, sb, v, k, px, false));
      for (const kind of PB_PROPS.meadow) for (let v = 0; v < 6; v++)
        take(`prop ${kind}/${v}`, () => pbPropSprite(kind, v, px, true));
      /* The Meadow's own ambient creature, the bee, has NO sprite to bake:
         pbDrawLifeAir draws it live, as three art pixels of gold, three of
         dark and a wing that swaps colour with its frame, snapped to the art
         grid (`if (c.sp === PB_LIFE_BEE)`). So there is nothing for this
         block to ask the forge for, and asking anyway would bake something
         the game never draws — pbLifeMakeDef has no bee branch, so
         pbLifeSprite(6, ...) returns the DRAGONFLY grid in the dragonfly's
         palette, dead code for the bee. What is checked here instead is that
         the live path is still the live path. */
      out.bee = { live: /if \(c\.sp === PB_LIFE_BEE\) \{/.test(pbDrawLifeAir.toString()),
                  gold: pbDrawLifeAir.toString().indexOf('#f2c22a') > 0,
                  snapped: pbDrawLifeAir.toString().indexOf('x = Math.round(x / q) * q; y = Math.round(y / q) * q;') > 0 };
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE MEADOW GROUND CHUNK BAKE. The Meadow is patchier than the Plains:
         the broadest 15x15 window on this seed holds 196 of 225 Meadow tiles,
         so the scan asks for 180 (block 8's Plains scan asks for 200). */
      let pc = null;
      for (let r2 = 0; r2 < 9000 && !pc; r2++) {
        const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
        let n = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === B.MEADOW) n++;
        if (n >= 180) pc = [tx, ty, n];
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        /* the texture is generated lazily by the first Meadow tile that asks
           for it, so the COLD chunk below carries the whole of pbTexGen. That
           is reported, never gated (the biome recipe's step 4). */
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
        out.tex = { gen: pbStats.texGen, ms: pbStats.texMs };
      }
      PIXEL_BIOMES.meadow = false; PIXEL_BIOMES.plains = true;      // back to the switches that ship
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Meadow scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; bee drawn live ${r.bee && JSON.stringify(r.bee)}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}; texGen ${r.tex ? r.tex.gen : '?'} in ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms`);
    results.push([`Living World S4 Meadow forge (run6): every Meadow scenery sprite bakes for real — ${r.n} flower-and-grass tuft, tree and clover-and-stone prop sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}; the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M. The Meadow's bee asks the forge for nothing: it is drawn live in pbDrawLifeAir, gold and dark with a wing that swaps with its frame, snapped to the art grid (live ${r.bee && r.bee.live}, gold ${r.bee && r.bee.gold}, snapped ${r.bee && r.bee.snapped})`,
      r.n >= 130 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40) &&
      !!r.bee && r.bee.live && r.bee.gold && r.bee.snapped && !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
    results.push([`Living World S4 Meadow perf (run6): a bake stays inside the 6 ms budget with the Meadow on — ${r.n} scenery sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at ? r.gc.at.slice(0, 2).join(',') : '?'} (${r.gc.at ? r.gc.at[2] : '?'} of 225 tiles Meadow) bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks; the first, cold chunk — which also generates the 192x192 Meadow ground texture (${r.tex ? r.tex.gen : '?'} generated, ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms of it) and bakes whatever clover it meets — took ${r.gc.cold.toFixed(2)} ms and is REPORTED, not gated (the biome recipe's step 4)`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6]);
  }

  /* ---- 10. Living World S4: the FOREST through the REAL forge -----------
     Slice 5, the same shape as blocks 8 and 9 and measured the same way.
     run4 proves the Forest's keys, its texture, its deer, its light and its
     budgets without a canvas; these are the figures that need a real one:
     what a Forest sprite actually comes out as (the fern undergrowth, the
     broad-and-pine mix in three heights, the five woodland props and the
     DEER, which unlike the Meadow's bee really does go through the forge),
     and what a Forest ground chunk actually costs to bake. The Forest's
     switch is put back to false. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, tex: null, deer: null };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return null; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`);
        return q; };
      PIXEL_BIOMES.plains = false; PIXEL_BIOMES.forest = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
      const px = pbPx();
      /* the Forest's tufts: grass (kind 0) and the FERN kind (3), its
         undergrowth, which no other biome draws — 3 variants x 5 lean frames */
      for (const kind of [0, 3]) for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++)
        take(`tuft ${kind}/${v}/${k}`, () => pbTuftSprite(kind, v, k, B.FOREST, px));
      /* its trees: broad and pine, the two kinds pbTreeKind gives no other
         biome, x 3 heights x 2 variants x 5 lean frames */
      for (const kind of ['broad', 'pine']) for (let sb = 0; sb < 3; sb++) for (let v = 0; v < 2; v++) for (let k = -2; k <= 2; k++)
        take(`tree ${kind}/${sb}/${v}/${k}`, () => pbTreeSprite(kind, sb, v, k, px, false));
      /* and its woodland ground props (the list names mushrooms twice, so the
         five distinct kinds are taken once each) */
      for (const kind of ['mushrooms', 'stump', 'log', 'mossrock', 'roots']) for (let v = 0; v < 6; v++)
        take(`prop ${kind}/${v}`, () => pbPropSprite(kind, v, px, true));
      /* THE DEER. Unlike the Meadow's bee, the Forest's own ambient creature
         really is a forged sprite: pbLifeMakeDef has a DEER branch, so every
         one of its six frames (stand, graze, two walks, a passing frame and
         the leap) bakes for real, both ways round and in both variants — the
         doe and the buck, which is what v === 1 selects. */
      const deerN0 = out.n;
      for (let fr = 0; fr < 6; fr++) for (const face of [0, 1]) for (const v of [0, 1])
        take(`deer ${fr}/${face}/${v}`, () => pbLifeSprite(PB_LIFE_DEER, fr, face, v));
      out.deer = { n: out.n - deerN0, pal: PB_LIFE_PAL.deer.B, buck: /pbLifeDeerGrid\(fr, v === 1\)/.test(pbLifeMakeDef.toString()) };
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE FOREST GROUND CHUNK BAKE. The Forest is the widest of the three
         grass bands on this seed, so the scan asks for block 8's own 200. */
      let pc = null;
      for (let r2 = 0; r2 < 9000 && !pc; r2++) {
        const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
        let n = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === B.FOREST) n++;
        if (n >= 200) pc = [tx, ty, n];
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        /* the texture is generated lazily by the first Forest tile that asks
           for it, so the COLD chunk below carries the whole of pbTexGen —
           and the Forest's is the most expensive of the three grass biomes,
           because its moss pass walks all 192x192 art pixels. Reported,
           never gated (the biome recipe's step 4). */
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
        out.tex = { gen: pbStats.texGen, ms: pbStats.texMs };
      }
      PIXEL_BIOMES.forest = false; PIXEL_BIOMES.plains = true;      // back to the switches that ship
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Forest scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; deer sprites ${r.deer && JSON.stringify(r.deer)}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}; texGen ${r.tex ? r.tex.gen : '?'} in ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms`);
    results.push([`Living World S4 Forest forge (run6): every Forest scenery sprite bakes for real — ${r.n} fern-and-grass tuft, broad-and-pine tree, woodland-prop and DEER sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}; the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M. Unlike the Meadow's bee the Forest's own creature really does go through the forge: ${r.deer ? r.deer.n : 0} deer sprites, six frames both ways round in the doe and the buck (${r.deer && r.deer.buck}), in the deer's own palette (${r.deer && r.deer.pal})`,
      r.n >= 130 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40) &&
      !!r.deer && r.deer.n === 24 && r.deer.buck && r.deer.pal === '#b98b5c' &&
      !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
    results.push([`Living World S4 Forest perf (run6): a bake stays inside the 6 ms budget with the Forest on — ${r.n} scenery and creature sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at ? r.gc.at.slice(0, 2).join(',') : '?'} (${r.gc.at ? r.gc.at[2] : '?'} of 225 tiles Forest) bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks; the first, cold chunk — which also generates the 192x192 Forest ground texture (${r.tex ? r.tex.gen : '?'} generated, ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms of it, the dearest of the three grass biomes because its moss pass walks every art pixel) and bakes whatever mushrooms, stumps and logs it meets — took ${r.gc.cold.toFixed(2)} ms and is REPORTED, not gated (the biome recipe's step 4)`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6]);
  }

  /* ---- 11. Living World S4: the DARK FOREST through the REAL forge ------
     Slice 6, the same shape as blocks 8, 9 and 10 and measured the same way.
     run4 proves the Dark Forest's keys, its near-black texture, its crow,
     its glow and mist and its budgets without a canvas; these are the
     figures that need a real one: what a Dark Forest sprite actually comes
     out as (the DEADGRASS undergrowth, the gnarl-and-darkpine mix in three
     heights, the five woodland props and the CROW, which like the deer
     really does go through the forge), and what a Dark Forest ground chunk
     actually costs to bake. The Dark Forest's switch is put back to false
     and the switches that really ship (plains and forest true) are
     restored after it. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, tex: null, crow: null, dark: null };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0, sum = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; sum += (d[i] + d[i + 1] + d[i + 2]) / 3; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size, mean: solid ? sum / solid : 0 }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return null; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`);
        return q; };
      PIXEL_BIOMES.plains = false; PIXEL_BIOMES.forest = false; PIXEL_BIOMES.darkforest = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
      const px = pbPx();
      /* the Dark Forest's one tuft kind: DEADGRASS (4), its undergrowth,
         which pbTuftPlan hands to no other biome — 3 variants x 5 lean
         frames. Its own measured darkness is recorded beside it: a dead
         blade is near-black where a Forest fern is green. */
      const tuftMeans = [];
      for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++) {
        const q = take(`tuft 4/${v}/${k}`, () => pbTuftSprite(4, v, k, B.DARKFOREST, px));
        if (q) tuftMeans.push(q.mean);
      }
      /* its trees: gnarl and darkpine, the two kinds pbTreeKind gives no
         other biome, x 3 heights x 2 variants x 5 lean frames */
      for (const kind of ['gnarl', 'darkpine']) for (let sb = 0; sb < 3; sb++) for (let v = 0; v < 2; v++) for (let k = -2; k <= 2; k++)
        take(`tree ${kind}/${sb}/${v}/${k}`, () => pbTreeSprite(kind, sb, v, k, px, false));
      /* and its ground props (the list names roots twice, so the five
         distinct kinds are taken once each) */
      for (const kind of ['roots', 'glowshrooms', 'bones', 'thorns', 'deadlog']) for (let v = 0; v < 6; v++)
        take(`prop ${kind}/${v}`, () => pbPropSprite(kind, v, px, true));
      /* THE CROW. Like the deer and unlike the Meadow's bee it really is a
         forged sprite: pbLifeMakeDef has a CROW branch, so all five of its
         frames bake for real both ways round — two on the ground from
         pbLifeCrowGrid (stand and peck) and three in the air from
         pbLifeWingGrid (up, level, down), which is what PB_LIFE_FLAP
         indexes. The crow takes no variant, so v is 0. */
      const crowN0 = out.n;
      for (let fr = 0; fr < 5; fr++) for (const face of [0, 1])
        take(`crow ${fr}/${face}`, () => pbLifeSprite(PB_LIFE_CROW, fr, face, 0));
      out.crow = { n: out.n - crowN0, pal: PB_LIFE_PAL.crow.K,
                   wing: /pbLifeWingGrid\(0, fr - 2\)/.test(pbLifeMakeDef.toString()),
                   flap: JSON.stringify(PB_LIFE_FLAP) };
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE DARK FOREST GROUND CHUNK BAKE. The Dark Forest is a narrower
         band than the Forest, so the scan keeps the best 15x15 window it
         sees rather than demanding a fixed 200 of 225. */
      let pc = null;
      for (let r2 = 0; r2 < 9000; r2++) {
        const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
        let n = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === B.DARKFOREST) n++;
        if (!pc || n > pc[2]) pc = [tx, ty, n];
        if (n >= 200) break;
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        /* the texture is generated lazily by the first Dark Forest tile that
           asks for it, so the COLD chunk below carries the whole of
           pbTexGen. Reported, never gated (the biome recipe's step 4). */
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
        out.tex = { gen: pbStats.texGen, ms: pbStats.texMs };
      }
      /* the forged floor against the biome it borders, from the REAL
         textures: "near-black soil" as a measured number */
      const texMean = (b) => { const t = pbTexGen(b); let s = 0, n2 = 0;
        for (let i = 0; i < t.length; i += 4) if (t[i + 3]) { s += (t[i] + t[i + 1] + t[i + 2]) / 3; n2++; } return { mean: n2 ? s / n2 : 0, px: n2 }; };
      const dk = texMean(B.DARKFOREST), fo = texMean(B.FOREST);
      out.dark = { dfMean: dk.mean, dfPx: dk.px, fMean: fo.mean,
                   tuftMean: tuftMeans.length ? tuftMeans.reduce((a, b) => a + b, 0) / tuftMeans.length : -1 };
      PIXEL_BIOMES.darkforest = false; PIXEL_BIOMES.plains = true; PIXEL_BIOMES.forest = true;   // back to the switches that ship
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Dark Forest scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; crow sprites ${r.crow && JSON.stringify(r.crow)}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}; texGen ${r.tex ? r.tex.gen : '?'} in ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms; darkness ${r.dark && JSON.stringify(r.dark)}`);
    results.push([`Living World S4 Dark Forest forge (run6): every Dark Forest scenery sprite bakes for real — ${r.n} deadgrass tuft, gnarl-and-darkpine tree, woodland-prop and CROW sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}; the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M. Like the deer and unlike the Meadow's bee the Dark Forest's own creature really does go through the forge: ${r.crow ? r.crow.n : 0} crow sprites, five frames both ways round — two on the ground and three in the air from pbLifeWingGrid (${r.crow && r.crow.wing}), which is what PB_LIFE_FLAP ${r.crow && r.crow.flap} indexes — in the crow's own near-black palette (${r.crow && r.crow.pal}). And "near-black soil" is a measured fact in a real canvas: the forged Dark Forest texture's painted mean is ${r.dark ? r.dark.dfMean.toFixed(1) : '?'} of 255 against the Forest's ${r.dark ? r.dark.fMean.toFixed(1) : '?'}, and its dead blades average ${r.dark ? r.dark.tuftMean.toFixed(1) : '?'}`,
      r.n >= 110 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40) &&
      !!r.crow && r.crow.n === 10 && r.crow.wing && r.crow.pal === '#2b2933' && r.crow.flap === '[3,2,4,2]' &&
      !!r.dark && r.dark.dfMean > 0 && r.dark.dfMean < r.dark.fMean && r.dark.tuftMean > 0 && r.dark.tuftMean < 128 &&
      !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
    results.push([`Living World S4 Dark Forest perf (run6): a bake stays inside the 6 ms budget with the Dark Forest on — ${r.n} scenery and creature sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at ? r.gc.at.slice(0, 2).join(',') : '?'} (${r.gc.at ? r.gc.at[2] : '?'} of 225 tiles Dark Forest) bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks; the first, cold chunk — which also generates the 192x192 Dark Forest ground texture (${r.tex ? r.tex.gen : '?'} generated, ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms of it) and bakes whatever roots, glowshrooms, bones, thorns and dead logs it meets, the thickest prop field in the file at 0.13 a tile — took ${r.gc.cold.toFixed(2)} ms and is REPORTED, not gated (the biome recipe's step 4)`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6]);
  }

  /* ---- 12. Living World S4: the SAND through the REAL forge -------------
     Slice 7, the same shape as blocks 8 to 11 and measured the same way.
     run4 proves the Sand's keys, its seamless ripple texture, its crab and
     gull, its blowing sand and its budgets without a canvas; these are the
     figures that need a real one: what a Sand sprite actually comes out as
     (the dunegrass tuft, the four beach props and BOTH of this biome's
     ambient creatures, which unlike the Meadow's bee really go through the
     forge), and what a Sand ground chunk costs to bake. There is no tree to
     bake: Sand is the one forged biome pbTreeKind gives none. The Sand's
     switch is put back to false. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, tex: null, crab: null, gull: null, trees: null };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return null; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`);
        return q; };
      PIXEL_BIOMES.plains = false; PIXEL_BIOMES.forest = false; PIXEL_BIOMES.sand = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
      const px = pbPx();
      /* its tufts: the DUNEGRASS kind (5) alone, x 3 variants x 5 lean frames */
      for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++)
        take(`tuft 5/${v}/${k}`, () => pbTuftSprite(5, v, k, B.SAND, px));
      /* its beach props (the list names shells twice, so the four distinct
         kinds are taken once each) */
      for (const kind of ['shells', 'driftwood', 'starfish', 'pebbles']) for (let v = 0; v < 6; v++)
        take(`prop ${kind}/${v}`, () => pbPropSprite(kind, v, px, true));
      /* and NO TREE: asked for across the whole of pbTreeKind's domain, this
         biome is handed null every time, so there is nothing here to bake.
         Recorded as a number rather than left silent. */
      const tk = new Set();
      for (let i = 0; i < 500; i++) tk.add(pbTreeKind({ tx: (i * 7) % N, ty: (i * 13) % N, h: (i % 100) / 100 }, B.SAND));
      out.trees = { kinds: [...tk].map(String), only: tk.size === 1 && tk.has(null) };
      /* BOTH of this biome's creatures. The crab is the only ambient sprite
         in the module baked with flip off (pbLifeMakeDef sets flip = false
         for it), so its two faces are the same grid under two keys; the gull
         is a winged grid like the crow's, mirrored for its facing. */
      const crabN0 = out.n;
      for (let fr = 0; fr < 3; fr++) for (const face of [0, 1])
        take(`crab ${fr}/${face}`, () => pbLifeSprite(PB_LIFE_CRAB, fr, face, 0));
      out.crab = { n: out.n - crabN0, pal: PB_LIFE_PAL.crab.R, noflip: /sp === PB_LIFE_CRAB\) \{ g = pbLifeCrabGrid\(fr\); pal = PB_LIFE_PAL\.crab; flip = false; \}/.test(pbLifeMakeDef.toString()) };
      const gullN0 = out.n;
      for (let fr = 0; fr < 3; fr++) for (const face of [0, 1])
        take(`gull ${fr}/${face}`, () => pbLifeSprite(PB_LIFE_GULL, fr, face, 0));
      out.gull = { n: out.n - gullN0, pal: PB_LIFE_PAL.gull.W, wings: /pbLifeWingGrid\(1, fr\)/.test(pbLifeMakeDef.toString()) };
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE SAND GROUND CHUNK BAKE. Sand is a shore RIBBON, never a field:
         the densest 15x15 window anywhere on this seed holds 78 tiles of
         225, against the Dark Forest's 192 and the grass biomes' 200+, so
         blocks 8-11's thresholds find nothing here and this one asks for 60,
         exactly as run4's own Sand block does. */
      let pc = null;
      for (let r2 = 0; r2 < 9000 && !pc; r2++) {
        const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
        let n = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (biomeAt(tx + dx, ty + dy) === B.SAND) n++;
        if (n >= 60) pc = [tx, ty, n];
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        /* the texture is generated lazily by the first Sand tile that asks
           for it, so the COLD chunk below carries the whole of pbTexGen.
           Reported, never gated (the biome recipe's step 4). */
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
        out.tex = { gen: pbStats.texGen, ms: pbStats.texMs };
      }
      PIXEL_BIOMES.sand = false; PIXEL_BIOMES.forest = true; PIXEL_BIOMES.plains = true;   // back to the switches that ship
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Sand scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; crab ${r.crab && JSON.stringify(r.crab)}; gull ${r.gull && JSON.stringify(r.gull)}; trees ${r.trees && JSON.stringify(r.trees)}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}; texGen ${r.tex ? r.tex.gen : '?'} in ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms`);
    results.push([`Living World S4 Sand forge (run6): every Sand scenery sprite bakes for real — ${r.n} dunegrass tuft, shell-driftwood-starfish-and-pebble prop and CRAB and GULL sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}; the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M. This is the only biome with TWO forged creatures: ${r.crab ? r.crab.n : 0} crab sprites in the crab's own shell red ${r.crab && r.crab.pal}, baked with mirroring OFF so its two faces are one grid under two keys (${r.crab && r.crab.noflip}), and ${r.gull ? r.gull.n : 0} gull sprites off pbLifeWingGrid (${r.gull && r.gull.wings}) in the gull's white ${r.gull && r.gull.pal}. And it is the only biome with NO tree to bake at all: over 500 tile hashes pbTreeKind hands Sand ${r.trees ? r.trees.kinds.join(',') : '?'} (${r.trees && r.trees.only})`,
      r.n >= 50 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40) &&
      !!r.crab && r.crab.n === 6 && r.crab.noflip && r.crab.pal === '#d9553a' &&
      !!r.gull && r.gull.n === 6 && r.gull.wings && r.gull.pal === '#f6f6f2' &&
      !!r.trees && r.trees.only &&
      !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
    results.push([`Living World S4 Sand perf (run6): a bake stays inside the 6 ms budget with the Sand on — ${r.n} scenery and creature sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at ? r.gc.at.slice(0, 2).join(',') : '?'} (${r.gc.at ? r.gc.at[2] : '?'} of 225 tiles Sand — a shore ribbon, so most of the chunk is its neighbours) bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks; the first, cold chunk — which also generates the 192x192 ripple texture (${r.tex ? r.tex.gen : '?'} generated, ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms of it) and bakes whatever shells and driftwood it meets — took ${r.gc.cold.toFixed(2)} ms and is REPORTED, not gated (the biome recipe's step 4)`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6]);
  }

  /* ---- 13. Living World S4: the COAST through the REAL forge -------------
     Slice 8, the same shape as blocks 8 to 12 and measured the same way.
     run4 proves the coast's keys, its three water textures, its reeds and
     lilies, its fish and dragonfly, the tide's four repairs and its budgets
     without a canvas; these are the figures that need a real one: what a
     coast sprite actually comes out as (the reed and the lily pad, and both
     of this biome's own ambient creatures, the FISH SHADOW and the
     DRAGONFLY), and what a shoreline ground chunk costs to bake when ONE
     switch has to generate THREE ground textures. There is no tree and no
     ground prop to bake at all: the coast is the only forged biome with
     neither. The coast's switch is put back to false. */
  {
    const r = await p.evaluate(() => {
      const out = { n: 0, nulls: [], bad: [], ms: [], maxC: 0, minSolid: 1e9, cache: null, gc: null, tex: null, fish: null, dragon: null, trees: null, props: null };
      const scan = (e) => { const d = e.cv.getContext('2d').getImageData(0, 0, e.W, e.H).data, cols = new Set(); let bad = 0, solid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] !== 255) bad++; if (d[i + 3] === 255) { solid++; cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } } return { bad, solid, cols: cols.size }; };
      const freeBudget = () => { pbLeft = 1e9; pbMsLeft = 1e9; pbTreeLeft = 1e9; pbTreeMsLeft = 1e9; pbForceLeft = 1e9; pbBackoffUntil = 0; };
      const take = (name, mk) => { freeBudget(); const t0 = performance.now(); const e = mk(); out.ms.push(performance.now() - t0); out.n++;
        if (!e) { out.nulls.push(name); return null; }
        const q = scan(e); out.maxC = Math.max(out.maxC, q.cols); out.minSolid = Math.min(out.minSolid, q.solid);
        if (q.bad || q.cols > FORGE_MAX_COLORS || q.solid < 4) out.bad.push(`${name}: ${q.bad} partial, ${q.cols} cols, ${q.solid} solid`);
        return q; };
      PIXEL_BIOMES.plains = false; PIXEL_BIOMES.forest = false; PIXEL_BIOMES.coast = true;
      groundCacheReset(); pbTuftLists.clear(); forgeCache.clear(); forgeCachePx = 0;
      pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
      const px = pbPx();
      /* its two plant kinds: REEDS (6) on the shore tiles and LILY PADS (7)
         out in the open shallows, x 3 variants x 5 lean frames each */
      for (const kind of [6, 7]) for (let v = 0; v < 3; v++) for (let k = -2; k <= 2; k++)
        take(`tuft ${kind}/${v}/${k}`, () => pbTuftSprite(kind, v, k, B.SHALLOW, px));
      /* and NO TREE and NO GROUND PROP, for all three of the terrain ids the
         one `coast` key covers. Recorded as numbers rather than left silent:
         the README's Coast row asks for "wooden pier stubs" and "floating
         weed" and the file has neither, which the slice reports. */
      const tk = new Set();
      for (const b of [B.SHALLOW, B.WATER, B.DEEP])
        for (let i = 0; i < 300; i++) tk.add(pbTreeKind({ tx: (i * 7) % N, ty: (i * 13) % N, h: (i % 100) / 100 }, b));
      out.trees = { kinds: [...tk].map(String), only: tk.size === 1 && tk.has(null) };
      out.props = { keys: Object.keys(PB_PROP_P), hasCoast: Object.prototype.hasOwnProperty.call(PB_PROP_P, 'coast') };
      /* BOTH of this biome's creatures. The FISH is the only ambient sprite
         in the module that is a SHADOW — pbLifeFishDraw lays one flat dark
         shape, no body, no outline — and the DRAGONFLY is the smallest
         winged grid in the file. */
      const fishN0 = out.n;
      for (let fr = 0; fr < 2; fr++) for (const face of [0, 1]) for (let v = 0; v < 3; v++)   // 2 tail beats x 2 facings x 3 pitches
        take(`fish ${fr}/${face}/${v}`, () => pbLifeSprite(PB_LIFE_FISH, fr, face, v));
      out.fish = { n: out.n - fishN0, noPal: !PB_LIFE_PAL.fish,
                   own: /if \(sp === PB_LIFE_FISH\) return \{ key, box: .*?draw: pbLifeFishDraw\(fr, face, v\) \};/.test(pbLifeMakeDef.toString()) };
      const dragN0 = out.n;
      for (let fr = 0; fr < 2; fr++) for (const face of [0, 1])
        take(`dragonfly ${fr}/${face}`, () => pbLifeSprite(PB_LIFE_DRAGON, fr, face, 0));
      out.dragon = { n: out.n - dragN0, pal: PB_LIFE_PAL.dragon && PB_LIFE_PAL.dragon.B,
                     grid: /pbLifeDragonGrid\(fr\)/.test(pbLifeMakeDef.toString()) };
      out.cache = { size: forgeCache.size, px: forgeCachePx, MAX: FORGE_CACHE_MAX, PX: FORGE_CACHE_PX, MAXC: FORGE_MAX_COLORS };
      /* THE SHORELINE GROUND CHUNK BAKE. The coast is an EDGE, so the window
         has to hold both halves of it — enough sea and enough shore — exactly
         as run4's own coast block asks. One switch generates THREE textures
         here (SHALLOW, WATER and DEEP), where every other biome generates
         one, so the cold chunk carries up to three pbTexGen runs. Reported,
         never gated (the biome recipe's step 4). */
      let pc = null;
      const isSea = (q) => q === B.SHALLOW || q === B.WATER || q === B.DEEP;
      for (let r2 = 0; r2 < 9000 && !pc; r2++) {
        const tx = 60 + (r2 * 71) % (N - 120), ty = 60 + (r2 * 131) % (N - 120);
        if (biomeAt(tx, ty) !== B.SHALLOW) continue;
        let n = 0, shore = 0;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
          if (isSea(biomeAt(tx + dx, ty + dy))) n++;
          if (biomeAt(tx + dx, ty + dy) === B.SHALLOW && (heightAt(tx + dx, ty + dy - 1) >= 0 || heightAt(tx + dx - 1, ty + dy) >= 0)) shore++;
        }
        if (n >= 60 && shore >= 6) pc = [tx, ty, n, shore];
      }
      out.gc = { chunks: 0, cold: -1, avg: -1, max: -1, tiles: GC_TILES, at: pc };
      if (pc) {
        debugSetPlayer({ x: pc[0], y: pc[1] }); debugSetCam(pc[0], pc[1]);
        groundCacheReset(); camOffset();
        pbTexCache.clear(); pbStats.texGen = 0; pbStats.texMs = 0;
        const cx0 = Math.floor(pc[0] / GC_TILES), cy0 = Math.floor(pc[1] / GC_TILES);
        let cv = null; const gms = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          freeBudget();
          const t0 = performance.now();
          cv = gcBake(cx0 + dx, cy0 + dy, cv) || cv;
          gms.push(performance.now() - t0);
        }
        const warm = gms.slice(1);
        out.gc.chunks = gms.length; out.gc.cold = gms[0];
        out.gc.avg = warm.reduce((a, b) => a + b, 0) / warm.length;
        out.gc.max = Math.max.apply(null, warm);
        out.tex = { gen: pbStats.texGen, ms: pbStats.texMs };
      }
      PIXEL_BIOMES.coast = false; PIXEL_BIOMES.forest = true; PIXEL_BIOMES.plains = true;   // back to the switches that ship
      groundCacheReset(); pbTuftLists.clear();
      return out;
    });
    const avg = r.ms.reduce((a, b) => a + b, 0) / Math.max(1, r.ms.length);
    const p95 = r.ms.slice().sort((a, b) => a - b)[Math.floor(r.ms.length * 0.95)] || 0;
    console.log(`S4 Coast scenery bakes: ${r.n}, average ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, most colours ${r.maxC}; fish ${r.fish && JSON.stringify(r.fish)}; dragonfly ${r.dragon && JSON.stringify(r.dragon)}; trees ${r.trees && JSON.stringify(r.trees)}; props ${r.props && JSON.stringify(r.props)}; ground chunk warm ${r.gc.avg.toFixed(2)} ms (max ${r.gc.max.toFixed(2)}, cold ${r.gc.cold.toFixed(2)}) over ${r.gc.chunks} chunks at ${r.gc.at}; texGen ${r.tex ? r.tex.gen : '?'} in ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms`);
    results.push([`Living World S4 Coast forge (run6): every coast scenery sprite bakes for real — ${r.n} REED and LILY PAD tuft (30) and FISH and DRAGONFLY (16) sprites into alpha 0 / 255 only, at most ${r.cache ? r.cache.MAXC : '?'} colours (most used ${r.maxC}), never empty (smallest ${r.minSolid === 1e9 ? 0 : r.minSolid} solid px) — ${r.nulls.length} null, ${r.bad.length} bad${r.bad.length ? ': ' + r.bad.slice(0, 3).join(' | ') : ''}; the cache holds ${r.cache ? r.cache.size : '?'} sprites and ${r.cache ? (r.cache.px / 1e6).toFixed(2) : '?'}M pixels, inside ${r.cache ? r.cache.MAX : '?'} / ${r.cache ? (r.cache.PX / 1e6).toFixed(0) : '?'}M. It has two forged creatures like the Sand, and the FISH is unlike every other sprite in the module: it is a flat SHADOW drawn straight into the sprite rather than blitted from an ASCII grid, so it is the one ambient kind with no entry in PB_LIFE_PAL at all (${r.fish && r.fish.noPal}, its own branch at the top of pbLifeMakeDef: ${r.fish && r.fish.own}) — ${r.fish ? r.fish.n : 0} of them, 2 tail beats x 2 facings x 3 pitches. The ${r.dragon ? r.dragon.n : 0} DRAGONFLY sprites come off pbLifeDragonGrid (${r.dragon && r.dragon.grid}) in the dragonfly's blue ${r.dragon && r.dragon.pal}. And it is the only forged biome with NO tree AND no ground prop: over ${3 * 300} tile hashes across all three water ids pbTreeKind hands it ${r.trees ? r.trees.kinds.join(',') : '?'} (${r.trees && r.trees.only}), and PB_PROP_P holds ${r.props ? r.props.keys.join(', ') : '?'} with no \`coast\` key at all (${r.props && !r.props.hasCoast})`,
      r.n >= 46 && r.nulls.length === 0 && r.bad.length === 0 && r.minSolid >= 4 && r.maxC <= (r.cache ? r.cache.MAXC : 40) &&
      !!r.fish && r.fish.n === 12 && r.fish.noPal && r.fish.own &&
      !!r.dragon && r.dragon.n === 4 && r.dragon.grid && r.dragon.pal === '#3d78d6' &&
      !!r.trees && r.trees.only && !!r.props && !r.props.hasCoast &&
      !!r.cache && r.cache.size <= r.cache.MAX && r.cache.px <= r.cache.PX]);
    results.push([`Living World S4 Coast perf (run6): a bake stays inside the 6 ms budget with the coast on — ${r.n} scenery and creature sprite bakes average ${avg.toFixed(2)} ms (p95 ${p95.toFixed(2)}), and a whole ${r.gc.tiles}x${r.gc.tiles}-tile ground chunk at ${r.gc.at ? r.gc.at.slice(0, 2).join(',') : '?'} (${r.gc.at ? r.gc.at[2] : '?'} of 225 tiles sea, ${r.gc.at ? r.gc.at[3] : '?'} of them shore) bakes in ${r.gc.avg.toFixed(2)} ms on average and ${r.gc.max.toFixed(2)} ms at worst over ${r.gc.chunks - 1} warm chunks; the first, cold chunk — which is the only one in S4 that may generate THREE ground textures at once, one for each terrain id the single \`coast\` key covers (${r.tex ? r.tex.gen : '?'} generated, ${r.tex ? r.tex.ms.toFixed(2) : '?'} ms of it) — took ${r.gc.cold.toFixed(2)} ms and is REPORTED, not gated (the biome recipe's step 4)`,
      avg < 6 && p95 < 6 && r.gc.chunks >= 9 && r.gc.avg >= 0 && r.gc.avg < 6 && r.gc.max < 6]);
  }

  if (errs.length) results.push(['S4 run6: no page errors (' + errs.slice(0, 3).join(' | ') + ')', false]);
  await b.close();
  let ok = true;
  for (const [n, pass] of results) { console.log((pass ? 'PASS' : 'FAIL') + ' - ' + n); if (!pass) ok = false; }
  process.exit(ok ? 0 : 1);
})().catch(e => { console.log('RUN6 ERROR: ' + (e.stack || e)); process.exit(1); });

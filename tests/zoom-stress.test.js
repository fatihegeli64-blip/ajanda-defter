/* Yoğun el yazısında yakınlaştırma stres testi (sayfa başına 6.000 çizgi). Ölçülür: kare süreleri, uzun işler,
   keskin katman süreleri, tuval belleği tepe/son, süreç belleği (Linux'ta), hatalar. Hareket sayısı: STRESS_N (varsayılan 150).
   Eşikler masaüstü Chromium içindir; gerçek Android cihaz ölçümü değildir. */
const fs = require('fs'), H = require('./lib/harness'), D = require('./lib/dense');
const N = +(process.env.STRESS_N || 150);
function pss() { const o = { r: 0, g: 0 }; try { for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cl = ''; try { cl = fs.readFileSync('/proc/' + d + '/cmdline', 'utf8'); } catch (_) { continue; } if (!/chrom/i.test(cl)) continue; let v = 0; try { const m = fs.readFileSync('/proc/' + d + '/smaps_rollup', 'utf8').match(/^Pss:\s+(\d+)/m); v = m ? +m[1] / 1024 : 0; } catch (_) {} if (/--type=renderer/.test(cl)) o.r += v; else if (/--type=gpu-process/.test(cl)) o.g += v; } } catch (_) {} return { r: Math.round(o.r), g: Math.round(o.g) }; }
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    await ctx.addInitScript(() => { const L = window.__cv = []; const ce = Document.prototype.createElement; Document.prototype.createElement = function (t, ...a) { const e = ce.call(this, t, ...a); if (String(t).toLowerCase() === 'canvas') L.push(new WeakRef(e)); return e; };
      window.__cen = () => { let px = 0; for (const r of L) { const c = r.deref(); if (c && c.width * c.height > 4) px += c.width * c.height; } return Math.round(px * 4 / 1048576); };
      window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch (_) {}
      window.__pk = 0; setInterval(() => { const c = window.__cen(); if (c > window.__pk) window.__pk = c; }, 40);
      window.__fr = []; let last = performance.now(); const f = t => { window.__fr.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await D.fill(p, { 8: 6000, 9: 6000 }, { np: 35, mixed: false });
    await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(500);
    await p.reload(); await p.waitForTimeout(2500); await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(4000);
    await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(3000);
    T.ck(await p.evaluate(() => (strokes[8] || []).length) === 6000, 'yoğun sayfa yüklendi (6.000 çizgi)');
    const cdp = await ctx.newCDPSession(p), touch = H.touchOf(cdp);
    const pinch = async (cx, cy, d0, d1) => { await touch('touchStart', [[cx - d0 / 2, cy], [cx + d0 / 2, cy]]); for (let s = 1; s <= 8; s++) { const d = d0 + (d1 - d0) * s / 8; await touch('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
    const pan = async (x, y, dx, dy) => { await touch('touchStart', [[x, y]]); for (let s = 1; s <= 8; s++) { await touch('touchMove', [[x + dx * s / 8, y + dy * s / 8]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
    await p.evaluate(() => { window.__fr = []; window.__lt = []; window.__pk = 0; window.__hd = []; const o = window.renderVisibleTiles; window.renderVisibleTiles = async function (...a) { const t = performance.now(); const r = await o.apply(this, a); window.__hd.push(performance.now() - t); return r; }; });
    let pk = { r: 0, g: 0 }; const iv = setInterval(() => { const v = pss(); if (v.r + v.g > pk.r + pk.g) pk = v; }, 150); const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const z = await p.evaluate(() => zoom), cx = 400 + (i * 97) % 480, cy = 250 + (i * 61) % 300;
      if (z > 7) await pinch(cx, cy, 420, 160); else if (z < 1.5 || i % 3) await pinch(cx, cy, 160, 420); else await pinch(cx, cy, 420, 200);
      if (i % 7 === 0) await pan(cx, cy, (i % 2 ? -1 : 1) * 180, 60);
      await p.waitForTimeout(i % 5 === 0 ? 1500 : 120);
    }
    await p.waitForTimeout(3000); clearInterval(iv);
    const m = await p.evaluate(() => { const f = window.__fr.slice().sort((a, b) => a - b), q = k => Math.round(f[Math.floor(f.length * k)] || 0), hd = window.__hd.slice().sort((a, b) => a - b); return { p95: q(.95), max: Math.round(f[f.length - 1] || 0), j200: window.__fr.filter(x => x > 200).length, j1000: window.__fr.filter(x => x > 1000).length, lt: window.__lt.length, ltMax: Math.round(Math.max(0, ...window.__lt)), hdN: hd.length, hdMed: Math.round(hd[hd.length >> 1] || 0), peak: window.__pk }; });
    await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(800); const after = await p.evaluate(() => window.__cen());
    console.log(`ÖLÇÜM ${N} hareket, ${Math.round((Date.now() - t0) / 1000)} sn | kare p95 ${m.p95} ms, en uzun ${m.max} ms, >200ms ${m.j200}, >1sn ${m.j1000} | uzun iş ${m.lt}, en uzun ${m.ltMax} ms | keskin katman ${m.hdN}× ortanca ${m.hdMed} ms | tuval tepe ${m.peak} MB, sonra ${after} MB | süreç belleği tepe ${pk.r}+${pk.g} MB`);
    T.ck(m.j1000 === 0, '1 saniyeden uzun donma yok', m.j1000 + ' adet'); T.ck(m.ltMax < 1000, 'en uzun iş < 1000 ms', m.ltMax + ' ms');
    T.ck(m.peak < 400, 'tuval belleği tepe < 400 MB', m.peak + ' MB'); T.ck(after < 150, 'hareketler bitince tuval belleği < 150 MB', after + ' MB');
    T.ck(await p.evaluate(() => (strokes[8] || []).length) === 6000, 'hiçbir çizgi kaybolmadı');
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

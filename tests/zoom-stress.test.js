/* Yoğun el yazısında yakınlaştırma stres testi (sayfa başına 6.000 çizgi; STRESS_STROKES ile değişir). Ölçülür: kare süreleri,
   uzun işler, keskin katman süreleri, tuval belleği tepe/son, süreç belleği (Linux'ta), hatalar. Hareket sayısı: STRESS_N (varsayılan 150).
   Keskin katman süreleri uygulamanın kendi kaydından (window.__ajHDStats) okunur: yalnızca gerçek çizimler sayılır
   (index 1 çağrısı boş döner, sayılmaz). Aşamalar: pdf, ink (yazı kaydı + bu sırada yapılan raster), compose (kalan raster), toplam.
   Eşikler masaüstü Chromium içindir; gerçek Android cihaz ölçümü değildir. */
const fs = require('fs'), H = require('./lib/harness'), D = require('./lib/dense');
const N = +(process.env.STRESS_N || 150), NS = +(process.env.STRESS_STROKES || 6000);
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
    await D.fill(p, { 8: NS, 9: NS }, { np: 35, mixed: false });
    await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(500);
    await p.reload(); await p.waitForTimeout(2500); await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(4000);
    await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(3000);
    T.ck(await p.evaluate(() => (strokes[8] || []).length) === NS, `yoğun sayfa yüklendi (${NS} çizgi)`);
    const cdp = await ctx.newCDPSession(p), touch = H.touchOf(cdp);
    const pinch = async (cx, cy, d0, d1) => { await touch('touchStart', [[cx - d0 / 2, cy], [cx + d0 / 2, cy]]); for (let s = 1; s <= 8; s++) { const d = d0 + (d1 - d0) * s / 8; await touch('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
    const pan = async (x, y, dx, dy) => { await touch('touchStart', [[x, y]]); for (let s = 1; s <= 8; s++) { await touch('touchMove', [[x + dx * s / 8, y + dy * s / 8]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
    await p.evaluate(() => { window.__fr = []; window.__lt = []; window.__pk = 0; window.__ajHDStats.length = 0; });
    let pk = { r: 0, g: 0 }; const iv = setInterval(() => { const v = pss(); if (v.r + v.g > pk.r + pk.g) pk = v; }, 150); const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const z = await p.evaluate(() => zoom), cx = 400 + (i * 97) % 480, cy = 250 + (i * 61) % 300;
      if (z > 7) await pinch(cx, cy, 420, 160); else if (z < 1.5 || i % 3) await pinch(cx, cy, 160, 420); else await pinch(cx, cy, 420, 200);
      if (i % 7 === 0) await pan(cx, cy, (i % 2 ? -1 : 1) * 180, 60);
      await p.waitForTimeout(i % 5 === 0 ? 1500 : 120);
    }
    await p.waitForTimeout(3000); clearInterval(iv);
    const m = await p.evaluate(() => { const f = window.__fr.slice().sort((a, b) => a - b), q = k => Math.round(f[Math.floor(f.length * k)] || 0);
      const S = window.__ajHDStats.slice(), pc = (a, k) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0); };
      const kinds = {}; for (const s of S) (kinds[s.kind] = kinds[s.kind] || []).push(s);
      const hd = Object.entries(kinds).map(([k, a]) => { const ok = a.filter(s => s.ok), f = key => `${pc(ok.map(s => s[key]), .5)}/${pc(ok.map(s => s[key]), .9)}`; return `${k}: ${ok.length} çizim (+${a.length - ok.length} yarıda) toplam ${f('total')} ms [pdf ${f('pdf')}, yazı ${f('ink')}, birleştirme ${f('compose')}] en uzun ${Math.round(Math.max(0, ...ok.map(s => s.total)))} ms`; }).join(' | ');
      return { p95: q(.95), max: Math.round(f[f.length - 1] || 0), j200: window.__fr.filter(x => x > 200).length, j1000: window.__fr.filter(x => x > 1000).length, lt: window.__lt.length, ltMax: Math.round(Math.max(0, ...window.__lt)), tbt: Math.round(window.__lt.reduce((s, x) => s + Math.max(0, x - 50), 0)), hdN: S.filter(s => s.ok).length, hdMed: pc(S.filter(s => s.ok).map(s => s.total), .5), hd, peak: window.__pk }; });
    await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(800); const after = await p.evaluate(() => window.__cen());
    console.log(`ÖLÇÜM ${N} hareket, ${NS} çizgi, ${Math.round((Date.now() - t0) / 1000)} sn | kare p95 ${m.p95} ms, en uzun ${m.max} ms, >200ms ${m.j200}, >1sn ${m.j1000} | uzun iş ${m.lt}, en uzun ${m.ltMax} ms, TBT ${m.tbt} ms | keskin katman (gerçek çizim) ${m.hdN}× ortanca ${m.hdMed} ms | tuval tepe ${m.peak} MB, sonra ${after} MB | süreç belleği tepe ${pk.r}+${pk.g} MB`);
    console.log(`ÖLÇÜM keskin katman ortanca/p90 — ${m.hd}`);
    T.ck(m.hdN > 0, 'keskin katman gerçek çizimleri ölçüldü', m.hdN + ' adet');
    T.ck(m.j1000 === 0, '1 saniyeden uzun donma yok', m.j1000 + ' adet'); T.ck(m.ltMax < 1000, 'en uzun iş < 1000 ms', m.ltMax + ' ms');
    T.ck(m.peak < 400, 'tuval belleği tepe < 400 MB', m.peak + ' MB'); T.ck(after < 150, 'hareketler bitince tuval belleği < 150 MB', after + ' MB');
    T.ck(await p.evaluate(() => (strokes[8] || []).length) === NS, 'hiçbir çizgi kaybolmadı');
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

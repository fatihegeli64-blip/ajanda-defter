/* Sayfa çevirmeden (gerçek çevirme animasyonu) kısa süre sonra önbellekten çıkan görüntüler bırakılmış olmalı:
   canlı tuval belleği bütçeye yakın kalmalı (eskiden 6 sn boyunca bütçenin ~1,8 katına çıkıyordu). Çevirme sonrası sayfalar doğru. */
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => { const { b, ctx, p, errs } = await H.openApp({ mem: 8 }); const T = H.checker();
  try {
    await p.addInitScript(() => { window.__cv = []; const oc = Document.prototype.createElement; Document.prototype.createElement = function (t, o) { const e = oc.call(this, t, o); if (String(t).toLowerCase() === 'canvas') window.__cv.push(new WeakRef(e)); return e; }; });
    await p.reload(); await p.waitForFunction(() => window.ajandaLib); await p.waitForTimeout(1500); await H.importPDF(p);
    const pg = {}; for (let n = 4; n <= 15; n++) pg[n] = 2500; await D.fill(p, pg);
    await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1500);
    const cdp = await ctx.newCDPSession(p);
    const live = async () => { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(200); return p.evaluate(() => { let t = 0; for (const r of window.__cv) { const e = r.deref(); if (e && e.width > 1 && e.height > 1) t += e.width * e.height * 4 / 1048576; } return { live: Math.round(t), budget: window.ajandaMemBudgetMB(), used: Math.round(memTotal() * 4 / 1048576) }; }); };
    let peak = 0, last;
    for (let k = 0; k < 5; k++) { await p.evaluate(() => document.getElementById('nextBtn').click()); await p.waitForFunction(() => !turning, null, { timeout: 30000 }); await p.waitForTimeout(1500); last = await live(); peak = Math.max(peak, last.live); }
    for (let k = 0; k < 3; k++) { await p.evaluate(() => document.getElementById('prevBtn').click()); await p.waitForFunction(() => !turning, null, { timeout: 30000 }); await p.waitForTimeout(1500); last = await live(); peak = Math.max(peak, last.live); }
    const cur = await p.evaluate(() => ({ current, keys: [0, 1].map(i => String(sharpKey[i]).split('|')[0]).join('/') }));
    console.log('  ', JSON.stringify({ peak, last, cur }));
    // bütçede sayılmayan canlı tuval kalmamalı (ekran tuvalleri, zemin kopyası, çevirme WebGL tuvali de sayılıyor)
    T.ck(peak <= last.used + 10, 'çevirmeden 1,5 sn sonra bırakılan görüntüler gerçekten bırakıldı', `canlı en yüksek ${peak} MB, bütçede sayılan ${last.used} MB`);
    T.ck(peak <= last.budget * 1.1, 'çevirmeden 1,5 sn sonra canlı tuval belleği bütçe içinde', `canlı en yüksek ${peak} MB, bütçe ${last.budget} MB`);
    T.ck(cur.current === 8 && cur.keys === '8/9', '5 ileri 3 geri çevirmeden sonra doğru sayfalar', JSON.stringify(cur));
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

/* Faz 4: yakınlaşınca komşu sayfaların yazı görüntüsü atılmaz (bütçe izin verdikçe);
   uzaklaşıp sayfa çevirince dolu sayfanın yazısı baştan çizilmez. Bütçe aşılırsa yine bırakılır. */
const H = require('./lib/harness'), D = require('./lib/dense');
async function run(mem) {
  const { b, p, errs } = await H.openApp({ w: 1180, h: 820, dpr: 2, mem }); const T = H.checker();
  try {
    await H.importPDF(p);
    await D.fill(p, { 6: 3000, 7: 3000, 8: 3000, 9: 3000 });
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)); let paints = 0; const orig = window.paintStrokes;
      window.paintStrokes = function (x, list, w, h) { if (list.length > 500) paints++; return orig.apply(this, arguments); };
      resetZoom(); current = 6; await spread(); await W(800); current = 8; await spread(); await W(800); current = 6; await spread(); await W(800);
      const before = [...INKC.keys()].sort().join(',');
      const br = book.getBoundingClientRect(); animateZoomTo(3, br.left + br.width * .3, br.top + br.height * .4); await W(4000);
      const during = [...INKC.keys()].sort().join(','), hd = !!hdState, stats = window.ajandaMemStats(), budget = window.ajandaMemBudgetMB();
      resetZoom(); await W(1500); paints = 0; const t = performance.now(); current = 8; await spread(); const turn = performance.now() - t; await W(800);
      const after = paints; window.paintStrokes = orig;
      let tot = 0; for (const k of ['sayfaGoruntu', 'yaziOnbellek', 'zoomKatman']) tot += stats[k] || 0;
      return { before, during, hd, after, turn, tot, budget, stats };
    });
    console.log(`  [${mem} GB] önce ${r.before} | yakınken ${r.during} | bellek ${r.tot.toFixed(1)}/${r.budget} MB | çevirme ${r.turn.toFixed(0)} ms, baştan çizim ${r.after}`);
    T.ck(r.hd, `[${mem} GB] yakınlaşma katmanı açıldı`);
    // bütçe aşılmışsa ekranda olmayan hiçbir yazı görüntüsü kalmamalı (ekrandakiler bırakılamaz)
    T.ck(r.tot <= r.budget + 1 || r.during === '6,7', `[${mem} GB] bütçe: aşımda yalnızca ekrandakiler kaldı`, r.tot.toFixed(1) + ' / ' + r.budget + ' MB, yazı önbelleği ' + r.during);
    if (/8/.test(r.during)) T.ck(r.after === 0, `[${mem} GB] komşu yazı saklandı, uzaklaşıp çevirince baştan çizilmedi`);
    else T.ck(true, `[${mem} GB] bütçe yetmedi, komşu yazı bırakıldı (beklenen)`, r.during);
    return { T, errs, b };
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); return { T, errs, b }; }
}
(async () => {
  let fail = 0;
  for (const mem of [8, 2]) { const { T, errs, b } = await run(mem); fail += T.fail; console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); }
  process.exit(fail ? 1 : 0);
})();

/* Yakınlaştırma keskin katmanı: yalnızca görünen çizgiler çizilse de sonuç TÜM çizgilerin çizimiyle aynı olmalı.
   Eksik çizgi büyük fark yaratır; yarı saydam çizginin geçici tuvalinden gelen ±8/255 kenar yumuşatma farkı kabul edilir.
   Silgi, yarı saydam, kesik, düz, nokta, keski/fırça/kare uç dahil; farklı zoom ve kaydırma konumları.
   Ayrıca aynı katman ayıklamasız (tüm çizgiler) yeniden çizilir ve birebir karşılaştırılır. Tarayıcının ilk çizimi sonraki
   çizimlerden kenar yumuşatmada birkaç bayt farklı olabildiğinden (10.000 çizgide ölçüldü; ayıklamayla ilgisiz) ölçümler
   ısınmış (ikinci) çizimde yapılır. */
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p); await D.fill(p, { 4: 3000, 5: 3000 });
    for (const [z, fx, fy, pan] of [[1.5, .5, .5, 0], [3, .3, .4, 0], [6, .7, .6, 0], [10, .25, .3, 0], [4, .5, .5, 1]]) {
      await p.evaluate(async ([z, fx, fy, pan]) => { resetZoom(); current = 4; await spread(); await new Promise(r => setTimeout(r, 1200)); const r = book.getBoundingClientRect(); animateZoomTo(z, r.left + r.width * fx, r.top + r.height * fy); await new Promise(r => setTimeout(r, 600)); if (pan) { panX -= 137; panY += 61; applyTransform(); scheduleTileRender(100); } }, [z, fx, fy, pan]);
      await p.waitForFunction(() => book.classList.contains('hd-on') && hdCanvas && !hdCanvas.style.transform && hdInkL, null, { timeout: 60000 }); await p.waitForTimeout(800);
      // ısınmış çizim (A) ve ayıklamasız çizim (B): ikisi de aynı konumda katman baştan çizilerek
      const ab = await p.evaluate(async () => {
        const W = ms => new Promise(r => setTimeout(r, ms));
        const redraw = async () => { dropHD(); scheduleTileRender(50); await W(300); for (let i = 0; i < 1200 && !(hdState && hdInkL && !book.classList.contains('hd-stale')); i++) await W(100); await W(1000); return hdInkL.getContext('2d').getImageData(0, 0, hdInkL.width, hdInkL.height).data.slice(); };
        const A = await redraw(); const orig = window.strokeHits; let B; try { window.strokeHits = () => true; B = await redraw(); } finally { window.strokeHits = orig; }
        await redraw();   // katman yeniden ayıklamalı hâline döner (aşağıdaki başvuru karşılaştırması için)
        let n = 0, m = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d) { n++; if (d > m) m = d; } } return { n, m };
      });
      T.ck(ab.m <= 8, `zoom ${z}${pan ? ' + kaydırma' : ''}: ayıklamalı katman = ayıklamasız katman`, `farklı bayt ${ab.n}, en büyük fark ${ab.m}/255`);
      const r = await p.evaluate(() => {
        const vr = book.parentElement.getBoundingClientRect(), q = hdState.ratio, c = document.createElement('canvas'); c.width = hdInkL.width; c.height = hdInkL.height; const x = c.getContext('2d');
        for (let i = 0; i < 2; i++) { if (pages[i].hidden) continue; const rr = pages[i].getBoundingClientRect(), s = pageSize(i); x.save(); x.beginPath(); x.rect((rr.left - vr.left) * q, (rr.top - vr.top) * q, rr.width * q, rr.height * q); x.clip(); x.translate((rr.left - vr.left) * q, (rr.top - vr.top) * q); x.scale(rr.width / Math.max(1, s.width) * q, rr.height / Math.max(1, s.height) * q); paintStrokes(x, strokes[current + i] || [], s.width, s.height); x.restore(); }
        const a = hdInkL.getContext('2d').getImageData(0, 0, c.width, c.height).data, d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, m = 0, ink = 0; for (let i = 0; i < a.length; i++) { const x = Math.abs(a[i] - d[i]); if (x) { n++; if (x > m) m = x; } if (i % 4 === 3 && d[i]) ink++; } return { n, m, ink };
      });
      T.ck(r.m <= 8 && r.ink > 0, `zoom ${z}${pan ? ' + kaydırma' : ''}: görünen çizgiler = tüm çizgiler`, `farklı bayt ${r.n}, en büyük fark ${r.m}/255, mürekkepli piksel ${r.ink}`);
    }
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs)); await b.close(); process.exit(T.fail ? 1 : 0);
})();

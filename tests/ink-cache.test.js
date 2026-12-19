/* Sayfa yazı önbelleği: yalnızca yeni çizgi eklenince üstüne çizim = baştan çizim (piksel piksel);
   geri alma ve yerinde değişiklikte (kement taşıma) önbellek tam çizimle aynı kalır (yama yerinde günceller ya da baştan çizilir). */
const H = require('./lib/harness');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    const r = await p.evaluate(async () => {
      let rnd = 5; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
      const mk = i => { const x = R(), y = R(), pts = []; const np = 2 + Math.floor(R() * 30); for (let k = 0; k < np; k++) pts.push({ x: x + k * .002, y: y + Math.sin(k + i) * .01, pr: .2 + .7 * R() }); const st = { points: pts, color: ['#222', '#c33', '#ee2'][i % 3], width: 1 + R() * 6, ps: i % 2, pv: 1 }; const k = i % 7; if (k === 1) st.erase = true; if (k === 2) st.tip = 'chisel'; if (k === 3) st.opacity = .4; if (k === 4) st.tip = 'brush'; return st; };
      resetZoom(); current = 4; await spread(); await new Promise(r => setTimeout(r, 800));
      const n = 4, a = strokes[n] = []; for (let i = 0; i < 500; i++) a.push(mk(i));
      const s = pageSize(0), out = []; const px = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      window.ajandaInkCacheClear(); const L0 = inkLayer(n, s.width, s.height);
      for (let round = 0; round < 5; round++) {
        for (let i = 0; i < 7; i++) a.push(mk(1000 + round * 10 + i));
        const inc = inkLayer(n, s.width, s.height), d1 = px(inc).slice();
        const c = document.createElement('canvas'); c.width = inc.width; c.height = inc.height; const x = c.getContext('2d'); const ratio = inc.width / Math.round(s.width); x.setTransform(ratio, 0, 0, ratio, 0, 0); paintStrokes(x, a, Math.round(s.width), Math.round(s.height));
        const d2 = px(c); let diff = 0; for (let i = 0; i < d1.length; i++) if (d1[i] !== d2[i]) diff++; out.push({ same: inc === L0, diff });
      }
      // önbellek, sıfırdan tam çizimle piksel piksel aynı mı (yamalı yol yerinde günceller, yamasız yol baştan çizer; ikisi de doğru olmalı)
      const fresh = cv => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'), ratio = cv.width / Math.round(s.width); x.setTransform(ratio, 0, 0, ratio, 0, 0); paintStrokes(x, a, Math.round(s.width), Math.round(s.height)); const d1 = px(cv), d2 = px(c); let diff = 0; for (let i = 0; i < d1.length; i++) if (d1[i] !== d2[i]) diff++; return diff; };
      a.pop(); const u = inkLayer(n, s.width, s.height); const undoDiff = fresh(u);
      a[3].points = a[3].points.map(q => ({ ...q, x: q.x + .05 })); a.push(mk(5000)); const m = inkLayer(n, s.width, s.height);
      const movedDiff = fresh(m);
      const a2 = a[7]; for (const q of a2.points) q.y += .03; window.ajandaStrokeTouched(a2); const m2 = inkLayer(n, s.width, s.height);
      return { out, undoDiff, movedDiff, touchedDiff: fresh(m2) };
    });
    r.out.forEach((o, i) => T.ck(o.same && o.diff === 0, `ekleme ${i + 1}: önbelleğin üstüne çizim = baştan çizim`, 'farklı bayt ' + o.diff));
    T.ck(r.undoDiff === 0, 'geri alınca önbellek güncel (tam çizimle aynı)', 'farklı bayt ' + r.undoDiff);
    T.ck(r.movedDiff === 0, 'çizgi haber verilmeden yerinde değişince önbellek güncel (tam çizimle aynı)', 'farklı bayt ' + r.movedDiff);
    T.ck(r.touchedDiff === 0, 'çizgi strokeTouched ile yerinde değişince önbellek güncel (tam çizimle aynı)', 'farklı bayt ' + r.touchedDiff);
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs)); await b.close(); process.exit(T.fail ? 1 : 0);
})();

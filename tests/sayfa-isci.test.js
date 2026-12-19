// Sayfa işçisi (karo.js TE.pageInk, ?sayfaisci=1): sayfa çevirme hazırlığında komşu sayfaların yazı görüntüsü arka planda çizilir.
//  - doğruluk: işçinin görüntüsü ana iş parçacığının tam çizimiyle (aynı tuval boyutu) aynı olmalı (rasterleştirme farkı payı)
//  - kazanç: hazırlık süresi, hazırlık sırasında ana iş parçacığının uzun görevleri; hazırlık sürerken çevirme
//  - arıza: işçi hata verirse dilimli ana iş parçacığı hazırlığına dönülür, görüntü yine hazırlanır
// Ölçümler başsız masaüstü Chromium'dadır (gerçek cihaz değil). NS: komşu sayfa başına çizgi.
const H = require('./lib/harness'), D = require('./lib/dense');
const NS = +(process.env.NS || 8000);
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p); await D.fill(p, { 4: 300, 5: 300, 6: NS, 7: NS }, { mixed: true });
  await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1500);
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: false }); });
  // komşular (6, 7) hazır mı: önbellekte bugünkü çizgi özetiyle ve sağ sayfa boyutunda
  // durulma: önceki hazırlıklar (spread → prefetchNeighbors) bitsin; sonra önbellek boşaltılıp iki komşu birlikte hazırlanır
  const settle = () => p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 400 && turning; i++) await W(20); let last = -1; for (let i = 0; i < 60; i++) { await W(250); const k = (AF.st.sliced || []).length + ':' + INKC.size + ':' + (TE.pw().jobs); if (k === last && !AF.building()) break; last = k; } });
  const prep = async mode => { await settle(); return p.evaluate(async mode => {
    const W = ms => new Promise(r => setTimeout(r, ms));
    TE.pwConfig(mode); window.ajandaInkCacheClear(); AF.st.sliced = []; AF.st.slicedAbort = 0;
    const R = pages[1].getBoundingClientRect();
    await W(50); const t0 = performance.now(); window.__lt = [];
    await Promise.all([AF.buildSliced(6, R.width, R.height), AF.buildSliced(7, R.width, R.height)]);
    const w = Math.round(R.width), h = Math.round(R.height), r = inkRatio({ width: w, height: h }), cw = Math.round(w * r), ch = Math.round(h * r);
    const have = n => { const e = INKC.get(n); return !!(e && e.c.width === cw && e.c.height === ch && e.h === inkHash(n)); };
    const ms = have(6) && have(7) ? performance.now() - t0 : -1; await W(100);
    const lt = window.__lt.filter(e => e[0] >= t0); return { ms: Math.round(ms), ltN: lt.length, ltMax: Math.round(Math.max(0, ...lt.map(e => e[1]))), ltSum: Math.round(lt.reduce((a, e) => a + e[1], 0)), sliced: AF.st.sliced.slice(-4), pw: TE.pw() };
  }, mode); };
  const a0 = await prep(false); console.log('dilimli', JSON.stringify(a0));
  const a1 = await prep(true); console.log('işçi', JSON.stringify(a1));
  ok(a0.ms > 0 && a1.ms > 0, 'iki yolda da komşu yazı görüntüleri hazırlandı', `dilimli ${a0.ms} ms, işçi ${a1.ms} ms`);
  ok(a1.pw.jobs >= 2 && a1.pw.fail === 0 && a1.sliced.some(x => x.worker), 'işçi yolu kullanıldı, hata yok', JSON.stringify(a1.pw));
  ok(a1.ltMax <= Math.max(120, a0.ltMax), 'işçi yolunda ana iş parçacığı uzun görevi dilimli yoldan kötü değil', `en uzun görev işçi ${a1.ltMax} ms / dilimli ${a0.ltMax} ms`);

  // doğruluk: işçinin görüntüsü ↔ ana iş parçacığında aynı boyutta tam çizim
  const cmp = await p.evaluate(() => { const out = [];
    for (const n of [6, 7]) { const e = INKC.get(n), c = document.createElement('canvas'); c.width = e.c.width; c.height = e.c.height; const R = pages[1].getBoundingClientRect(), w = Math.round(R.width), h = Math.round(R.height), r = inkRatio({ width: w, height: h });
      const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); paintStrokes(x, strokes[n], w, h);
      const A = e.c.getContext('2d').getImageData(0, 0, c.width, c.height).data, B = x.getImageData(0, 0, c.width, c.height).data; let d2 = 0, d32 = 0, d128 = 0;
      for (let i = 0; i < A.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(A[i + k] - B[i + k])); if (d > 2) d2++; if (d > 32) d32++; if (d > 128) d128++; }
      out.push({ n, N: A.length / 4, d2, d32, d128 }); c.width = c.height = 0; }
    return out; });
  for (const c of cmp) ok(c.d32 <= c.N * 2e-4 && c.d128 <= c.N * 2e-5, `sayfa ${c.n}: işçi görüntüsü ana çizimle aynı (rasterleştirme payı)`, `${c.d2} px >2, ${c.d32} px >32, ${c.d128} px >128 / ${c.N}`);

  // hazırlık sürerken çevirme: sayfaya gelir gelmez (300 ms sonra) sonraki sayfaya geç; çevirmedeki uzun görevler
  const turn = async mode => { await p.evaluate(async () => { current = 4; await spread(); }); await settle(); return p.evaluate(async mode => {
    const W = ms => new Promise(r => setTimeout(r, ms));
    TE.pwConfig(mode);
    window.ajandaInkCacheClear(); window.ajandaTurnPrewarm(); await W(300);
    window.__lt = []; const t0 = performance.now(); document.getElementById('nextBtn').click(); await W(30);
    for (let i = 0; i < 1500 && turning; i++) await W(20);
    const ms = performance.now() - t0, lt = window.__lt.filter(e => e[0] >= t0); return { ms: Math.round(ms), cur: current, ltN: lt.length, ltMax: Math.round(Math.max(0, ...lt.map(e => e[1]))), ltSum: Math.round(lt.reduce((a, e) => a + e[1], 0)) };
  }, mode); };
  const t0 = await turn(false); console.log('çevirme dilimli', JSON.stringify(t0));
  const t1 = await turn(true); console.log('çevirme işçi', JSON.stringify(t1));
  ok(t0.cur === 6 && t1.cur === 6, 'hazırlık sürerken çevirme tamamlandı', `${t0.cur}/${t1.cur}`);

  // arıza: işçi deposu bozulur → işçi hata verir → dilimli yola dönülür, görüntü yine hazırlanır
  await p.evaluate(async () => { current = 4; await spread(); }); await settle();
  const f = await p.evaluate(async () => {
    TE.pwConfig(true); TE._pwBreak(); window.ajandaInkCacheClear(); AF.st.sliced = [];
    const R = pages[1].getBoundingClientRect(), w = Math.round(R.width), h = Math.round(R.height), r = inkRatio({ width: w, height: h }), cw = Math.round(w * r);
    await AF.buildSliced(6, R.width, R.height);
    const e = INKC.get(6); return { pw: TE.pw(), built: !!(e && e.c.width === cw && e.h === inkHash(6)), sliced: AF.st.sliced.slice(-2) };
  });
  ok(f.pw.dead && f.pw.fail >= 1 && f.built && !f.sliced.some(x => x.worker), 'işçi arızasında dilimli yola dönüldü, görüntü hazırlandı', JSON.stringify(f));

  console.log('errs', JSON.stringify(errs.filter(e => !/sayfa işçisi kapatıldı/.test(e))));
  ok(errs.filter(e => !/sayfa işçisi kapatıldı/.test(e)).length === 0, 'sayfa hatası yok', errs.join(' | '));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close(); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error('HATA', e); process.exit(1); });

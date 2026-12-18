/* Kaydırmada yalnızca açılan şeridin çizilmesi: şeritle güncellenen keskin katman, aynı konumda baştan (tam) çizilen
   katmanla karşılaştırılır (zemin = PDF + kapak, yazı katmanı ve ekrandaki birleşik katman ayrı ayrı).
   Eski görüntü kalıntısı, boşluk, dikiş izi ya da çizgi kayması büyük fark olarak görünür. Tarayıcının ilk çizimiyle sonraki
   çizimleri arasında kenar yumuşatmada birkaç baytlık fark olabildiğinden (bkz. zoom-culling) ±8/255 kabul edilir.
   Senaryolar: sağa/sola (ters yön), dikey, çapraz, kesirli kayma (piksele oturtma), art arda şeritler (birikim), hızlı
   parmak kaydırması (savurma), sayfa/kapak sınırı, büyük kayma (eski yol), yakınlık değişimi, şeritten sonra yazma.
   Masaüstü Chromium; gerçek cihaz testi değildir. */
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p); await D.fill(p, { 4: 2500, 5: 2500 });
    await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1500);
    const cdp = await ctx.newCDPSession(p), touch = H.touchOf(cdp), pen = H.penOf(cdp);
    await p.evaluate(() => {
      const W = ms => new Promise(r => setTimeout(r, ms));
      window.__ready = () => !!(hdState && hdInkL && hdBaseC && !hdCanvas.style.transform && !book.classList.contains('hd-stale') && hdState.x === panX && hdState.y === panY && hdState.z === zoom && !settleRaf);
      window.__waitHD = async () => { await W(120); for (let i = 0; i < 600 && !window.__ready(); i++) await W(50); await W(250); return window.__ready(); };
      const grab = () => [hdCanvas, hdBaseC, hdInkL].map(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.slice());
      // premultiplied fark (yarı saydam kenar piksellerinde renk kanalı yanıltmasın)
      const pd = (a, i, b2, j) => { const x = a[i + 3], y = b2[j + 3]; let d = Math.abs(x - y); for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(a[i + k] * x - b2[j + k] * y) / 255); return d; };
      window.__before = () => { window.__A = grab(); };
      // 1) şerit dışı: önceki katman birebir kaydırılmış olmalı (kalıntı/kayma yok); 2) şerit (C) içi ↔ aynı konumda tam çizim
      window.__cmp = async () => {
        const S = grab(), A = window.__A, st = window.__ajHDStats[window.__ajHDStats.length - 1], w = hdCanvas.width, h = hdCanvas.height;
        const inC = (x, y) => (st.C || []).some(c => x >= c[0] && x < c[0] + c[2] && y >= c[1] && y < c[1] + c[3]);
        const res = { kind: st.kind, ok: st.ok, px: st.px || 0, shift: [0, 0], fresh: [], old: [] };
        if (st.kind === 'serit' && A) for (const j of [1, 2]) { let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (inC(x, y)) continue; const sx = x - st.dx, sy = y - st.dy; if (sx < 0 || sy < 0 || sx >= w || sy >= h) { n++; continue; } const i = (y * w + x) * 4, k = (sy * w + sx) * 4; if (S[j][i] !== A[j][k] || S[j][i + 1] !== A[j][k + 1] || S[j][i + 2] !== A[j][k + 2] || S[j][i + 3] !== A[j][k + 3]) n++; } res.shift[j - 1] = n; }
        dropHD(); scheduleTileRender(0); await window.__waitHD(); const F = grab();
        for (const j of [0, 1, 2]) { const f = { n: 0, big: 0, m: 0, N: 0 }, o = { n: 0, big: 0, m: 0, N: 0 }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, d = pd(S[j], i, F[j], i), r = inC(x, y) ? f : o; r.N++; if (d > 2) { r.n++; if (d > 32) r.big++; if (d > r.m) r.m = Math.round(d); } } res.fresh.push(f); res.old.push(o); }
        window.__A = F; return res;
      };
    });
    const zoomTo = z => p.evaluate(async z => { const r = book.getBoundingClientRect(); animateZoomTo(z, r.left + r.width * .5, r.top + r.height * .45); await new Promise(r => setTimeout(r, 500)); return window.__waitHD(); }, z);
    const panBy = (dx, dy) => p.evaluate(async ([dx, dy]) => { window.__before(); panX += dx; panY += dy; applyTransform(); return window.__waitHD(); }, [dx, dy]);
    const pct = r => r.N ? (100 * r.n / r.N).toFixed(3) + '%' : '-';
    const fmt = c => `${c.kind}${c.ok ? '' : ' (yarıda)'}, şerit ${c.px} px | kaydırılan eski bölge birebir değil: zemin ${c.shift[0]}, yazı ${c.shift[1]} px | yeni şerit ↔ tam çizim: zemin ${pct(c.fresh[1])} (en büyük ${c.fresh[1].m}), yazı ${pct(c.fresh[2])} (en büyük ${c.fresh[2].m}, belirgin ${c.fresh[2].big}), birleşik ${pct(c.fresh[0])} | eski bölge ↔ tam çizim (tarayıcının konuma bağlı kenar farkı): zemin ${pct(c.old[1])} (en büyük ${c.old[1].m}), yazı ${pct(c.old[2])} (en büyük ${c.old[2].m})`;
    // ölçüt: kaydırılan eski bölge birebir aynı; yeni şeritte zeminde (PDF) hiçbir piksel 32/255'ten fazla farklı değil;
    // yazıda ve birleşik katmanda belirgin (>32/255) fark piksellerin ≤%0,1'i, yazıda farklı piksel ≤%1.
    // (Aynı içerik farklı konumda baştan çizilince de kenar piksellerinde bu düzeyde fark oluşur: "eski bölge ↔ tam çizim".)
    const good = c => c.shift.every(n => n === 0) && c.fresh[1].m <= 32 && c.fresh[2].big <= c.fresh[2].N * .001 && c.fresh[2].n <= c.fresh[2].N * .01 && c.fresh[0].big <= c.fresh[0].N * .001;
    const check = async (name, wantKind) => { const c = await p.evaluate(() => window.__cmp()); T.ck(c.kind === wantKind && c.ok && (wantKind !== 'serit' || good(c)), name, fmt(c)); return c; };

    T.ck(await zoomTo(3), 'zoom 3: keskin katman hazır');
    await panBy(-150, 0); await check('sola kaydırma: şerit = tam çizim', 'serit');
    await panBy(150, 0); await check('ters yön (sağa) kaydırma: şerit = tam çizim', 'serit');
    await panBy(0, -90); await check('dikey kaydırma: şerit = tam çizim', 'serit');
    await panBy(-120, 70); await check('çapraz kaydırma: şerit = tam çizim', 'serit');
    // kesirli kayma: en yakın cihaz pikseline oturtulur
    const fr = await p.evaluate(async () => { window.__before(); const x0 = hdState.x, q = hdState.ratio; panX -= 33.37; panY += 12.61; applyTransform(); await window.__waitHD(); const d = (panX - x0) * q; return { d, snap: Math.abs(d - Math.round(d)) < 1e-6, moved: Math.abs(panX - (x0 - 33.37)) }; });
    T.ck(fr.snap && fr.moved <= .26, 'kesirli kayma tam cihaz pikseline oturtuldu (en çok yarım piksel)', `kayma ${fr.d.toFixed(4)} cihaz px, oturtma farkı ${fr.moved.toFixed(3)} CSS px`);
    await check('kesirli kayma: şerit = tam çizim', 'serit');
    // art arda şeritler: her biri bir öncekinin üstüne; sonda tam çizimle karşılaştırılır (birikimli kayma/dikiş yok mu)
    const kinds = [];
    for (const [dx, dy] of [[-60, 0], [-45, 25], [70, -30], [0, 55], [-80, -20]]) { await panBy(dx, dy); kinds.push(await p.evaluate(() => window.__ajHDStats[window.__ajHDStats.length - 1].kind)); }
    const c5 = await check('5 şerit art arda: birikim yok (şerit = tam çizim)', 'serit');
    T.ck(kinds.every(k => k === 'serit'), '5 kaydırmanın hepsi şeritle güncellendi', kinds.join(','));
    // hızlı ardışık kaydırma: katman hazır olmadan yeni kaydırmalar (tek şerit, son konum)
    await p.evaluate(async () => { window.__before(); for (let i = 0; i < 5; i++) { panX -= 30; applyTransform(); await new Promise(r => setTimeout(r, 40)); } return window.__waitHD(); });
    await check('hızlı ardışık 5 kaydırma (hazır olmadan): şerit = tam çizim', 'serit');
    // gerçek parmakla hızlı kaydırma (bırakınca savrulur, kenarda durur)
    await p.evaluate(() => window.__before()); await touch('touchStart', [[700, 400]]); for (let s = 1; s <= 6; s++) { await touch('touchMove', [[700 - 18 * s, 400 + 6 * s]]); await p.waitForTimeout(16); } await touch('touchEnd', []);
    await p.evaluate(() => window.__waitHD());
    const fl = await p.evaluate(() => window.__cmp()); T.ck(fl.ok && good(fl), 'parmakla hızlı kaydırma + savrulma: katman = tam çizim', fmt(fl));
    // sayfa sınırı: kenara yakın konum (tam çizim), sonra kenara kadar (kapak ve sayfa kenarı şeritte)
    await p.evaluate(async () => { const bd = panBounds(zoom); panX = bd.maxX - 100; panY = bd.maxY - 60; applyTransform(); await window.__waitHD(); dropHD(); scheduleTileRender(0); return window.__waitHD(); });
    await p.evaluate(async () => { window.__before(); const bd = panBounds(zoom); panX = bd.maxX; panY = bd.maxY; applyTransform(); return window.__waitHD(); });
    await check('sol üst sınıra kadar kaydırma (kapak/kenar şeritte): şerit = tam çizim', 'serit');
    await p.evaluate(async () => { const bd = panBounds(zoom); panX = bd.minX + 90; panY = bd.minY + 50; applyTransform(); await window.__waitHD(); dropHD(); scheduleTileRender(0); return window.__waitHD(); });
    await p.evaluate(async () => { window.__before(); const bd = panBounds(zoom); panX = bd.minX; panY = bd.minY; applyTransform(); return window.__waitHD(); });
    await check('sağ alt sınıra kadar kaydırma: şerit = tam çizim', 'serit');
    // iki sayfa arası (orta çizgi) şeritte
    await p.evaluate(async () => { const bd = panBounds(zoom); panX = (bd.minX + bd.maxX) / 2 + 200; panY = (bd.minY + bd.maxY) / 2; applyTransform(); await window.__waitHD(); dropHD(); scheduleTileRender(0); return window.__waitHD(); });
    await panBy(-160, 0); await check('iki sayfa arası çizgi şeritte: şerit = tam çizim', 'serit');
    // büyük kayma (ekranın %30'undan fazla açılıyor): eski yol, baştan çizim
    await panBy(-700, 0); const big = await p.evaluate(() => window.__ajHDStats[window.__ajHDStats.length - 1].kind); T.ck(big === 'tam', 'büyük kayma eski yolla (baştan) çizildi', big);
    // yakınlık değişimi: şerit kullanılmaz, katman yeni yakınlıkta baştan çizilir
    T.ck(await zoomTo(4.5), 'zoom 4,5: keskin katman hazır');
    const zk = await p.evaluate(() => { const s = window.__ajHDStats[window.__ajHDStats.length - 1]; return { kind: s.kind, ok: s.ok, same: Math.abs(s.z - zoom) < 1e-9 }; }); T.ck(zk.kind === 'tam' && zk.ok && zk.same, 'yakınlık değişince baştan çizildi', zk.kind);
    await panBy(110, -40); await check('zoom 4,5 kaydırma: şerit = tam çizim', 'serit');
    // şeritten sonra yazma: çizgi kaydedilir, keskin katmanda görünür; sonraki kaydırma baştan çizer (yazı değişti)
    const n0 = await p.evaluate(() => strokes[4].length + strokes[5].length);
    await pen('mouseMoved', 500, 380, false); await pen('mousePressed', 500, 380, true); for (let s = 1; s <= 12; s++) await pen('mouseMoved', 500 + s * 8, 380 + Math.sin(s) * 10, true); await pen('mouseReleased', 596, 380, false);
    await p.waitForTimeout(600);
    const wr = await p.evaluate(() => ({ n: strokes[4].length + strokes[5].length, same: hdSameView() }));
    T.ck(wr.n === n0 + 1, 'şeritten sonra kalemle yazılan çizgi eklendi', `${n0} → ${wr.n}`);
    await panBy(-90, 30); const aw = await p.evaluate(() => window.__ajHDStats[window.__ajHDStats.length - 1].kind);
    T.ck(aw === 'tam', 'yazıdan sonraki kaydırma baştan çizildi (yazı değişti)', aw);
    await panBy(-90, 0); await check('yazıdan sonra tekrar kaydırma: şerit = tam çizim (yeni çizgi dahil)', 'serit');
    // geri al: yazı değişir, kaydırma baştan çizer ve çizgi kaybolur
    await p.evaluate(() => { undoLastStroke(); }); await p.waitForTimeout(500);
    const un = await p.evaluate(() => strokes[4].length + strokes[5].length); T.ck(un === n0, 'geri alma çalıştı', `${un}`);
    await panBy(80, 0); const ak = await p.evaluate(() => window.__cmp());
    T.ck(ak.ok && (ak.kind !== 'serit' || good(ak)), 'geri almadan sonra kaydırma: katman = tam çizim (geri alınan çizgi kalıntısı yok)', fmt(ak));
    // silgi: yakınlaşmışken silinir; silinen yer kaydırmadan sonra da silinmiş kalır
    await p.evaluate(() => { tool = 'eraser'; });
    await pen('mouseMoved', 450, 300, false); await pen('mousePressed', 450, 300, true); for (let s = 1; s <= 14; s++) await pen('mouseMoved', 450 + s * 12, 300 + s * 6, true); await pen('mouseReleased', 618, 384, false);
    await p.waitForTimeout(150);
    const er = await p.evaluate(() => (strokes[4].concat(strokes[5])).filter(s => s.erase).length);
    await panBy(-70, 25); const ek = await p.evaluate(() => window.__cmp());
    T.ck(ek.ok && (ek.kind !== 'serit' || good(ek)), 'silgiden hemen sonra kaydırma: katman = tam çizim', `${ek.kind}, silgi izi ${er} | ` + fmt(ek));
    await panBy(60, 0); await check('silgiden sonra tekrar kaydırma: şerit = tam çizim', 'serit');
    await p.evaluate(() => { tool = 'pen'; });
    // kement taşıma gibi yerinde değişiklik: çizgi sürümü değişir, şerit eski görüntüyü taşımaz
    await p.evaluate(() => { for (const st of strokes[4].slice(0, 200)) { for (const q of st.points) q.y += .02; window.ajandaStrokeTouched(st); } save(); });
    await panBy(-50, 0); const lk = await p.evaluate(() => window.__cmp());
    T.ck(lk.kind === 'tam' && lk.ok, 'yerinde taşınan çizgilerden sonra kaydırma baştan çizildi (eski görüntü taşınmadı)', lk.kind);
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs)); await b.close(); process.exit(T.fail ? 1 : 0);
})();

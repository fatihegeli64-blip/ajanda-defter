/* Yakınlaşmışken kalem: yazma, kaydırıp hemen yazma, silgi, geri al/yinele; keskin katman baştan çizimle aynı
   (canlı çizilen çizgide en fazla birkaç tonluk kenar yumuşatma farkı kabul), koordinat kayması yok, kayıt tam. */
const H = require('./lib/harness');
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    await p.evaluate(async () => { let rnd = 3; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647; for (const n of [4, 5]) { const a = strokes[n] = []; for (let i = 0; i < 2000; i++) { const x = R(), y = R(), pts = []; for (let k = 0; k < 20; k++)pts.push({ x: x + k * .001, y: y + Math.sin(k + i) * .004, pr: .3 + .5 * R() }); a.push({ points: pts, color: '#234', width: 2, ps: 1, pv: 1 }); } } save(); resetZoom(); current = 4; await spread(); });
    await p.waitForTimeout(2000);
    const cdp = await ctx.newCDPSession(p), pen = H.penOf(cdp), touch = H.touchOf(cdp);
    const pan = async (x, y, dx, dy) => { await touch('touchStart', [[x, y]]); for (let s = 1; s <= 8; s++) { await touch('touchMove', [[x + dx * s / 8, y + dy * s / 8]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
    const line = async (x, y, n = 14) => { await pen('mousePressed', x, y, true); for (let k = 1; k <= n; k++) await pen('mouseMoved', x + k * 7, y + Math.sin(k) * 10, true); await pen('mouseReleased', x + n * 7, y, false); await p.waitForTimeout(200); };
    const settle = async () => { await p.waitForFunction(() => book.classList.contains('hd-on') && !hdCanvas.style.transform && !active, null, { timeout: 30000 }); await p.waitForTimeout(1500); };
    const grab = () => p.evaluate(() => { window.__G = hdCanvas.getContext('2d').getImageData(0, 0, hdCanvas.width, hdCanvas.height).data.slice(); });
    const fresh = async () => { await p.evaluate(() => { dropHD(); scheduleTileRender(50); }); await settle(); return p.evaluate(() => { const d = hdCanvas.getContext('2d').getImageData(0, 0, hdCanvas.width, hdCanvas.height).data, A = window.__G; let n = 0, m = 0; for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i] - A[i]); if (x) { n++; if (x > m) m = x; } } return { n, m }; }); };
    const near = (r, what) => T.ck(r.m <= 4 && r.n < 20000, what, `farklı bayt ${r.n}, en büyük fark ${r.m}/255`);
    const cnt = () => p.evaluate(() => strokes[4].length + strokes[5].length);
    await p.evaluate(() => { const r = book.getBoundingClientRect(); animateZoomTo(3, r.left + r.width * .3, r.top + r.height * .4); }); await settle();
    const n0 = await cnt();
    for (let k = 0; k < 4; k++) await line(420 + k * 30, 300 + k * 25); await p.waitForTimeout(500); await settle();
    await grab(); near(await fresh(), 'yakınlaşmışken yazılanlar keskin katmanda doğru yerde');
    await pan(640, 400, -150, 40); await line(500, 420); await line(540, 450); await p.waitForTimeout(300); await settle();
    await grab(); near(await fresh(), 'kaydırır kaydırmaz yazılanlar doğru yerde');
    T.ck(await cnt() === n0 + 6, 'çizgi sayısı doğru', n0 + ' → ' + await cnt());
    await p.evaluate(() => { undoLastStroke(); undoLastStroke(); }); await p.waitForTimeout(300); await settle();
    T.ck(await cnt() === n0 + 4, 'geri al ×2', '' + await cnt());
    await grab(); near(await fresh(), 'geri alma sonrası keskin katman doğru');
    await p.evaluate(() => { redoLastStroke(); }); await p.waitForTimeout(300); await settle();
    T.ck(await cnt() === n0 + 5, 'yinele', '' + await cnt());
    await p.evaluate(() => setToolMode('eraser')); await line(430, 310, 20); await p.waitForTimeout(500); await settle();
    await grab(); near(await fresh(), 'silgi sonrası keskin katman doğru'); await p.evaluate(() => setToolMode('pen'));
    await p.evaluate(() => animateZoomReset()); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => { const out = []; for (let i = 0; i < 2; i++) { const c = inkC[i], d1 = c.getContext('2d').getImageData(0, 0, c.width, c.height).data.slice(); window.ajandaInkCacheClear(); drawInk(i, current + i); const d2 = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let j = 0; j < d1.length; j++) if (d1[j] !== d2[j]) n++; out.push(n); } return out; });
    T.ck(r[0] === 0 && r[1] === 0, 'uzaklaşınca sayfa yazısı baştan çizimle aynı', 'farklı bayt ' + r);
    await p.evaluate(() => flushSave());
    const sv = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('ajanda-ink-v1')); return [(o[4] || []).length + (o[5] || []).length, strokes[4].filter(s => !s.cut).length + strokes[5].filter(s => !s.cut).length]; });
    T.ck(sv[0] === sv[1], 'kayıt bellekteki yazıyla aynı', sv.join(' = '));
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs)); await b.close(); process.exit(T.fail ? 1 : 0);
})();

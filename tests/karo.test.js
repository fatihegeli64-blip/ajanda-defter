// Hibrit karo motoru (karo.js, varsayılan kapalı) — bayrak açıkken doğruluk:
//  1) aynı görünümde karo birleşimi ↔ mevcut keskin katman (hdCanvas) piksel karşılaştırması (silgi çizgileri dahil: PDF silinmemeli)
//  2) karo dikişlerinde fark yok
//  3) çizim sürerken yeni yakınlaştırma/kaydırma: iş iptal edilir, hata yok, sonunda tamamlanır
//  4) yazma/silme sonrası karolar güncellenir (birleşim yine mevcut katmanla aynı)
//  5) başka deftere geçişte eski karolar atılır; kapatınca (detach) uygulamanın kendi katmanı geri gelir
const H = require('./lib/harness'), D = require('./lib/dense');
const NS = +(process.env.NS || 3000);
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p); await D.fill(p, { 4: NS, 5: NS }, { mixed: true });
  await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !!window.TE && !TE.enabled), 'karo.js yüklü ve varsayılan olarak kapalı');

  // karşılaştırma: karo görünümünü al, motoru ayır, aynı görünümü uygulamanın katmanına çizdir, piksel farkı say
  const compare = () => p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms));
    TE.update(); for (let i = 0; i < 1200 && !TE.ready(); i++) await W(50); await W(300);
    if (!TE.ready()) return { err: 'karo bitmedi' };
    const snap = TE.snapshot(), px0 = panX, cnt = TE.count();
    TE.detach(); window.scheduleTileRender(0);
    for (let i = 0; i < 400 && !(hdState && hdState.z === zoom && hdState.x === panX && hdState.y === panY && !hdCanvas.style.transform); i++) await W(50); await W(500);
    if (panX !== px0) return { err: 'görünüm kaydı' };
    const A = hdCanvas.getContext('2d').getImageData(0, 0, hdCanvas.width, hdCanvas.height).data, B = snap.getContext('2d').getImageData(0, 0, snap.width, snap.height).data, w = Math.min(hdCanvas.width, snap.width), h = Math.min(hdCanvas.height, snap.height), wa = hdCanvas.width, wb = snap.width;
    const vr = book.parentElement.getBoundingClientRect(), q = hdState.ratio, rects = [0, 1].filter(i => !pages[i].hidden).map(i => hdPageGeom(i, vr, q, 0, 0).c.map(Math.round));
    const E = 32, VW = Math.round(vr.width * q), VH = Math.round(vr.height * q);   // görünüm kenarı hariç: mevcut keskin katman en alt/üst ~15 px şeridi çizmeyebiliyor (altında temel katman görünür)
    const inside = (x, y) => x >= E && y >= E && x < VW - E && y < VH - E && rects.some(c => x >= c[0] + 1 && y >= c[1] + 1 && x < c[0] + c[2] - 1 && y < c[1] + c[3] - 1);
    const br = book.getBoundingClientRect(), ox = Math.round((br.left - vr.left) * q), oy = Math.round((br.top - vr.top) * q), T = TE.cfg().T;
    const nearSeam = (x, y) => { const a = ((x - ox) % T + T) % T, c = ((y - oy) % T + T) % T; return a < 2 || a >= T - 2 || c < 2 || c >= T - 2; };
    let N = 0, n = 0, big = 0, seam = 0, empty = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!inside(x, y)) continue; const i = (y * wa + x) * 4, j = (y * wb + x) * 4; N++;
      const aa = A[i + 3], ab = B[j + 3]; let d = Math.abs(aa - ab); for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(A[i + k] * aa - B[j + k] * ab) / 255);
      if (ab === 0) empty++; if (d > 2) { n++; if (d > 32) big++; if (nearSeam(x, y)) seam++; } }
    TE.attach(); return { N, n, big, seam, empty, cnt };
  });
  const judge = (r, what) => {
    if (r.err) return ok(false, what + ': ' + r.err);
    ok(r.N > 1e5 && r.cnt > 0, what + ': karolar çizildi', r.cnt + ' karo');
    ok(r.empty === 0, what + ': boş (saydam) karo alanı yok', r.empty);
    ok(r.big <= r.N * 1e-4, what + ': mevcut keskin katmanla aynı görüntü (silgi PDF’i silmedi)', `${r.n} px >2, ${r.big} px >32 / ${r.N}`);
    ok(r.seam <= r.N * 1e-4, what + ': karo dikişlerinde fark yok', r.seam);
  };

  await p.evaluate(() => TE.attach());
  await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(4, r.left + r.width * .45, r.top + r.height * .4); await new Promise(r => setTimeout(r, 800)); });
  judge(await compare(), '400% görünüm');

  // çizim sürerken yeni hareketler: yakınlaştır → hemen kaydır → yeniden yakınlaştır (iptal + yeniden öncelik)
  const g = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); const c0 = TE.stats.cancels; let maxQ = 0;
    const r = book.getBoundingClientRect();
    for (let k = 0; k < 6; k++) {
      animateZoomTo(k % 2 ? 3 : 6, r.left + r.width * (.3 + .08 * k), r.top + r.height * .45); await W(260); TE.update(); await W(40);
      maxQ = Math.max(maxQ, TE.pending()); panX -= 60; panY -= 25; applyTransform(); TE._cancel(); TE.update(); await W(60);
    }
    animateZoomTo(10, r.left + r.width * .5, r.top + r.height * .5); await W(300); TE.update(); TE._cancel();
    animateZoomTo(1, r.left + r.width * .5, r.top + r.height * .5); await W(700); TE.update();
    for (let i = 0; i < 400 && !TE.ready(); i++) await W(50);
    return { cancels: TE.stats.cancels - c0, ready: TE.ready(), tiles: TE.count(), zoom };
  });
  ok(g.ready, 'hareket yağmuru sonrası karo kuyruğu boşaldı');
  ok(g.cancels > 0, 'yeni harekette bekleyen işler iptal edildi', g.cancels);
  ok(g.tiles === 0, '1000% → 100%: yakınlaşma bitince karolar bırakıldı', g.tiles);

  // yazma + silme sonrası güncelleme
  await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(3, r.left + r.width * .4, r.top + r.height * .4); await new Promise(r => setTimeout(r, 800)); TE.update(); for (let i = 0; i < 600 && !TE.ready(); i++) await new Promise(r => setTimeout(r, 50)); });
  await p.evaluate(() => {
    const a = strokes[4], pts = []; for (let k = 0; k < 30; k++) pts.push({ x: .2 + k * .01, y: .3 + Math.sin(k) * .02, pr: .6 });
    a.push({ points: pts, color: '#d02020', width: 6, pv: 1 }); a.push({ points: pts.map(q => ({ x: q.x, y: q.y + .01, pr: .6 })), color: '#000', width: 14, erase: true, pv: 1 });
    a.splice(10, 5); save(); redrawInk(); window.scheduleTileRender(0);
  });
  await p.waitForTimeout(600);
  judge(await compare(), 'yazma + silme sonrası');

  // başka deftere geçiş: eski karolar atılmalı
  const sw = await p.evaluate(async () => { TE.update(); for (let i = 0; i < 600 && !TE.ready(); i++) await new Promise(r => setTimeout(r, 50)); const before = TE.count(); const old = pdf; pdf = Object.assign(Object.create(Object.getPrototypeOf(old)), old); TE.update(); const after = TE.count(); pdf = old; TE.update(); return { before, after }; });
  ok(sw.before > 0 && sw.after === 0, 'başka defter açılınca eski karolar atıldı', JSON.stringify(sw));

  const d = await p.evaluate(async () => { TE.detach(); window.scheduleTileRender(0); for (let i = 0; i < 200 && !(hdState && hdState.z === zoom); i++) await new Promise(r => setTimeout(r, 50)); return { layer: !!document.getElementById('teLayer'), hd: !!(hdState && hdState.z === zoom) }; });
  ok(!d.layer && d.hd, 'motor kapatılınca uygulamanın kendi keskin katmanı geri geldi', JSON.stringify(d));
  console.log('errs', JSON.stringify(errs));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close();
})().catch(e => { console.error('HATA', e); process.exit(1); });

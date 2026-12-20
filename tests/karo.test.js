// Hibrit karo motoru (karo.js, varsayılan kapalı) — bayrak açıkken doğruluk:
//  1) aynı görünümde karo birleşimi ↔ mevcut keskin katman (hdCanvas) piksel karşılaştırması (silgi çizgileri dahil: PDF silinmemeli)
//  2) karo dikişlerinde fark yok: sınır farkı karo içi farkıyla karşılaştırılır; denetimin yapay dikiş bozulmasını yakaladığı da doğrulanır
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
  // yazı işçileri: uygulama varsayılanı (açık, 4); KARO_ISCI=1 → 3 işçi, KARO_ISCI=0 → kapalı (ana iş parçacığı yolu)
  if (process.env.KARO_ISCI === '1') await p.evaluate(() => TE.config({ workers: 3 })); else if (process.env.KARO_ISCI === '0') await p.evaluate(() => TE.config({ workers: 0 }));
  const ISCI = await p.evaluate(() => TE.cfg().workers > 0 && typeof OffscreenCanvas !== 'undefined');
  const { compare, judge } = require('./lib/karocmp')(p, ok);   // karşılaştırma + dikiş ölçütleri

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

  if (ISCI) { const w = await p.evaluate(() => [TE.stats.wkJobs, TE.stats.wkFail]); ok(w[0] > 0 && w[1] === 0, 'yazı işçileri kullanıldı, işçi hatası yok', w.join('/')); }
  if (ISCI) {   // işçi arızası (depo uyumsuz → 'eksik çizgi'): eski yola otomatik dönüş, görüntü yine doğru, hata kalıcı
    await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); TE.attach(); TE._wkBreak(); const r = book.getBoundingClientRect(); animateZoomTo(5, r.left + r.width * .5, r.top + r.height * .45); await W(800); });
    judge(await compare(), 'işçi arızası sonrası');
    const w = await p.evaluate(() => ({ ...TE.wk(), errors: TE.stats.errors })); ok(w.fail >= 1 && w.dead && !w.on && w.errors === 0, 'işçi arızasında ana iş parçacığı yoluna dönüldü, kalıcı (yeniden kurulmadı), çizim hatası yok', JSON.stringify(w));
  }
  const d = await p.evaluate(async () => { TE.detach(); window.scheduleTileRender(0); for (let i = 0; i < 200 && !(hdState && hdState.z === zoom); i++) await new Promise(r => setTimeout(r, 50)); return { layer: !!document.getElementById('teLayer'), hd: !!(hdState && hdState.z === zoom) }; });
  ok(!d.layer && d.hd, 'motor kapatılınca uygulamanın kendi keskin katmanı geri geldi', JSON.stringify(d));
  console.log('errs', JSON.stringify(errs));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close();
})().catch(e => { console.error('HATA', e); process.exit(1); });

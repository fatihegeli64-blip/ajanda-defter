// Karo + nesneler (sticker, metin): yakınlaşınca nesneler karoda görünmeli (iPhone/tablet videosunda karo açıkken sticker'lar
// kayboluyordu: karolar yalnızca PDF + yazı çiziyor, sayfanın nesne katmanını örtüyordu).
//  - nesneli sayfada karo görüntüsü uygulamanın keskin katmanıyla (HD, nesneleri de çizer) aynı olmalı
//  - yakınken nesne eklenip seçim kaldırılınca yalnızca etkilenen karolar yenilenip yeni nesne görünmeli
//  - seçili nesne karoya çizilmez, kendi öğesiyle karoların üstünde görünür
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p); await D.fill(p, { 4: 400, 5: 400 }, { mixed: true });
  await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1200);
  const { compare, judge } = require('./lib/karocmp')(p, ok);
  const deselect = () => p.evaluate(async () => { pages[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return window.studioSelectedId(); });
  // nesneler: iki emoji ve bir metin (sol sayfada; yazının altında kalırlar)
  await p.evaluate(async () => { window.studioAddEmoji('🦌'); await new Promise(r => setTimeout(r, 200)); window.studioAddEmoji('⭐'); await new Promise(r => setTimeout(r, 200)); await window.studioAddText('Karo nesne testi'); await new Promise(r => setTimeout(r, 300)); });
  const sel0 = await deselect();
  const n0 = await p.evaluate(() => [current, current + 1].reduce((a, n) => a + (window.studioObjBoxes(n) || []).length, 0));
  ok(n0 >= 3 && !sel0, 'nesneler eklendi, seçim kaldırıldı', `${n0} nesne`);

  // yakınlaş (nesnelerin olduğu bölge), karo görüntüsü ↔ HD
  await p.evaluate(async () => { TE.attach(); const W = ms => new Promise(r => setTimeout(r, ms)); const bx = window.studioObjBoxes(current)[0].b, r = pages[0].getBoundingClientRect();
    animateZoomTo(3, r.left + r.width * (bx[0] + bx[2]) / 2, r.top + r.height * (bx[1] + bx[3]) / 2); while (settleRaf) await W(5); });
  judge(await compare(), 'nesneli sayfa (yakın)');
  let s = await p.evaluate(() => TE.objStats()); ok(s.paint > 0 && s.err === 0, 'nesneler karoya çizildi, hata yok', JSON.stringify(s));

  // yakınken yeni nesne: seçiliyken karoda yok (öğesi üstte görünür), seçim kalkınca karoya işlenir
  await p.evaluate(async () => { TE.attach(); const W = ms => new Promise(r => setTimeout(r, ms)); TE.update(); for (let i = 0; i < 600 && !TE.ready(); i++) await W(50); });
  const before = await p.evaluate(() => ({ inval: TE.stats.objInval || 0, cnt: TE.count() }));
  const shown = await p.evaluate(async () => { window.studioAddEmoji('🎄'); await new Promise(r => setTimeout(r, 400)); const el = document.querySelector('.studio-object.selected'); if (!el) return null;
    const cs = getComputedStyle(el.parentElement), r = el.getBoundingClientRect(), hit = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { te: book.classList.contains('te-on'), z: cs.zIndex, vis: getComputedStyle(el.firstElementChild || el).visibility, aboveTiles: hit.indexOf(el) >= 0 && (hit.findIndex(e => e.parentElement && e.parentElement.id === 'teLayer') < 0 || hit.indexOf(el) < hit.findIndex(e => e.parentElement && e.parentElement.id === 'teLayer')) }; });
  ok(shown && shown.te && shown.vis === 'visible' && shown.aboveTiles, 'seçili nesne karoların üstünde görünüyor', JSON.stringify(shown));
  await deselect();
  judge(await compare(), 'yakınken nesne eklenip seçim kalkınca');
  const after = await p.evaluate(() => ({ inval: TE.stats.objInval || 0, s: TE.objStats() }));
  ok(after.inval > before.inval && after.inval - before.inval < before.cnt, 'yalnızca nesnenin karoları yenilendi', `${after.inval - before.inval} karo / ${before.cnt}`);
  ok(after.s.err === 0, 'nesne çiziminde hata yok', JSON.stringify(after.s));

  console.log('errs', JSON.stringify(errs));
  ok(errs.length === 0, 'sayfa hatası yok', errs.join(' | '));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close(); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error('HATA', e); process.exit(1); });

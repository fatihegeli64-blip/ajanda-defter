// Yoğun stickerlı sayfa + karo (tablette: yakınlaşınca karo dışındaki stickerlar yok oluyor, büyütüp küçültünce gidip geliyor,
// resimler yeniden yükleniyordu). Nedenler: karo açıkken seçili olmayan nesne öğeleri gizleniyordu (karo gelmemiş yerde boşluk);
// yakınlaşınca her resim 2048 px'e kadar istenip toplam resim bütçesi aşılıyor, kopyalar birbirini silip sürekli yeniden çözülüyordu.
//  - seçim yokken nesne öğeleri karo yüzünden gizlenmemeli
//  - yakınken resim çözme sayısı sınırlı kalmalı (sürekli yeniden çözme yok), resim belleği bütçe içinde kalmalı
//  - uzaklaşınca (100%) resimler yeniden çözülmemeli
const H = require('./lib/harness');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 3, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p);
  await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(800);
  // 24 fotoğraf (1600×1200), sol sayfaya ızgara halinde
  const n = await p.evaluate(async () => {
    window.__dec = 0; const ci = window.createImageBitmap; window.createImageBitmap = function () { window.__dec++; return ci.apply(this, arguments); };
    const items = [];
    for (let i = 0; i < 24; i++) { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 1600, 1200); g.addColorStop(0, `hsl(${i * 15},70%,50%)`); g.addColorStop(1, `hsl(${i * 15 + 120},70%,40%)`); x.fillStyle = g; x.fillRect(0, 0, 1600, 1200);
      x.fillStyle = '#fff'; x.font = 'bold 300px sans-serif'; x.fillText(String(i), 500, 750);
      const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); await window.studioImages.addImageBlob(bl, { w: .22 }); await new Promise(r => setTimeout(r, 30)); }
    const objs = window.studioObjBoxes(current); return objs.length; });
  // ızgaraya diz (studioObjBoxes yalnız okur; konumlar uygulamanın kendi kayıt yoluyla değil, test için doğrudan)
  await p.evaluate(async () => { pages[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); });
  ok(n >= 24, 'resimler eklendi', `${n}`);
  await p.waitForTimeout(1500);
  const vis = () => p.evaluate(() => { const els = [...document.querySelectorAll('.studio-object:not(.selected)')].filter(e => e.closest('.page') && !e.closest('.page').hidden);
    const v = () => els.map(e => getComputedStyle(e.firstElementChild || e).visibility).join(','); const bk = pages.filter(q => q.classList.contains('baked')); bk.forEach(q => q.classList.remove('baked')); // birleşik olmayan sayfa durumu (karo henüz gelmemiş yer)
    const a = v(); const on = book.classList.contains('te-on'); book.classList.remove('te-on'); const b0 = v(); if (on) book.classList.add('te-on'); bk.forEach(q => q.classList.add('baked')); return { te: on, same: a === b0, n: els.length }; });
  const mem = () => p.evaluate(() => ({ mb: +(window.__ajMem.stickerResim() || 0).toFixed(1), dec: window.__dec }));
  const m0 = await mem();
  await p.evaluate(async () => { TE.attach(); const W = ms => new Promise(r => setTimeout(r, ms)); const r = pages[0].getBoundingClientRect();
    animateZoomTo(3, r.left + r.width * .5, r.top + r.height * .35); while (settleRaf) await W(5); TE.update(); for (let i = 0; i < 600 && !TE.ready(); i++) await W(50); });
  const v1 = await vis(); ok(v1.te && v1.same && v1.n >= 24, 'yakınken (seçim yok) nesne öğeleri karo yüzünden gizlenmiyor', JSON.stringify(v1));
  const m1 = await mem(); await p.waitForTimeout(4000); const m2 = await mem();
  // çözme: ilk hazırlık + yakınlık için en çok bir büyütme turu; sonrasında bekleme süresinde yeni çözme olmamalı
  ok(m1.dec - m0.dec <= 2 * n + 4, 'yakınlaşınca resim çözme sınırlı', `${m1.dec - m0.dec} çözme / ${n} resim`);
  ok(m2.dec - m1.dec <= 2, 'yakınken sürekli yeniden çözme yok', `${m2.dec - m1.dec} çözme / 4 sn`);
  ok(m2.mb <= 14e6 * 4 / 1048576 + 1, 'resim belleği bütçe içinde', `${m2.mb} MB`);
  const s = await p.evaluate(() => TE.objStats()); ok(s.err === 0, 'karoya nesne çiziminde hata yok', JSON.stringify(s));
  await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); animateZoomTo(1, innerWidth / 2, innerHeight / 2); while (settleRaf) await W(5); await W(1500); });
  const m3 = await mem(); ok(m3.dec - m2.dec <= 2, 'uzaklaşınca resimler yeniden çözülmedi', `${m3.dec - m2.dec} çözme`);
  // bellek darlığında büyük kopyalar bırakılınca yeniden çizimde resim yerinde boşluk kalmamalı (küçük yedek çizilir)
  const hole = await p.evaluate(() => { window.studioDropBitmaps(); const [W, H] = [pages[0].offsetWidth, pages[0].offsetHeight];
    const c = document.createElement('canvas'); c.width = W * 3; c.height = H * 3; const x = c.getContext('2d'); x.scale(3, 3); let drawn = 0; const di = x.drawImage; x.drawImage = function () { drawn++; return di.apply(this, arguments); };
    window.studioPaintObjects(x, current, W, H); return { drawn, n: window.studioObjBoxes(current).filter(o => o.img).length }; });
  ok(hole.drawn === hole.n, 'büyük kopyalar bırakılınca da resimlerin hepsi çiziliyor (boşluk yok)', JSON.stringify(hole));
  // uzak görünümde (resimler ekranda ~130 px: tablette 75%) küçük kopyalar yeterli: büyük kopyalar bırakılmış olsa da yeniden çözme istenmez
  const far = await p.evaluate(async () => { const [W, H] = [pages[0].offsetWidth, pages[0].offsetHeight];
    const big = Math.max(...window.studioObjBoxes(current).filter(o => o.img).map(o => Math.max((o.b[2] - o.b[0]) * W, (o.b[3] - o.b[1]) * H))), sc = 130 / big;
    const pend = window.studioPendingImages(current, W, H, sc).length, t0 = performance.now(); await window.studioPrepare([current], { scale: sc }); return { pend, ms: Math.round(performance.now() - t0) }; });
  ok(far.pend === 0 && far.ms < 50, 'uzak görünümde küçük kopyalar yetiyor (yeniden çözme yok)', JSON.stringify(far));
  console.log('mem', JSON.stringify({ m0, m1, m2, m3 }));
  console.log('errs', JSON.stringify(errs));
  ok(errs.length === 0, 'sayfa hatası yok', errs.join(' | '));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close(); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

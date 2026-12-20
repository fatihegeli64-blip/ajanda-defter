// Karo geometrisi (iPhone Safari'de görülen karo sınırı kaymaları): görünüm değişirken karolar doğru yerde ve ölçekte kalmalı
//  1) iş sürerken kaydırma (parmak kalktıktan sonraki momentum gibi): bölge, işin başındaki değil güncel kitap konumuyla çizilmeli
//  2) görünüm boyutu değişip ekran oranı (hdRatioFor) değişince (Safari adres çubuğu küçülüp büyürken): eski orandaki karolar kullanılmamalı
// Her senaryodan sonra karo görünümü uygulamanın keskin katmanıyla karşılaştırılır (çizgi doğruluğu + dikiş ölçütleri).
// Yazı işçileri: uygulama varsayılanı (açık); KARO_ISCI=1 → 3 işçi, KARO_ISCI=0 → kapalı.
const H = require('./lib/harness'), D = require('./lib/dense');
const NS = +(process.env.NS || 3000);
(async () => {
  // 3x ekran (iPhone gibi); 1280×800'de hdRatioFor 2.75, 1280×700'de 3 verir
  const { b, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 3, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p); await D.fill(p, { 4: NS, 5: NS }, { mixed: true });
  await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(1200);
  if (process.env.KARO_ISCI === '1') await p.evaluate(() => TE.config({ workers: 3 })); else if (process.env.KARO_ISCI === '0') await p.evaluate(() => TE.config({ workers: 0 }));   // yoksa uygulama varsayılanı (açık)
  const { compare, judge } = require('./lib/karocmp')(p, ok);
  const ready = () => p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 1200 && !(TE.ready() && !TE.metrics().job); i++) await W(50); return TE.ready(); });

  // 1) iş sürerken kaydırma
  await p.evaluate(() => TE.attach());
  const r1 = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); const r = book.getBoundingClientRect();
    animateZoomTo(5, r.left + r.width * .45, r.top + r.height * .45); while (settleRaf) await W(5);
    let sawJob = 0;
    for (let k = 0; k < 12; k++) { await W(70); if (TE.metrics().job) sawJob++; panX -= 23; panY -= 9; applyTransform(); }   // momentum: işler sürerken küçük kaydırmalar
    return { sawJob };
  });
  ok(r1.sawJob > 0, 'kaydırma bölge çizimi sürerken yapıldı', JSON.stringify(r1));
  await ready();
  judge(await compare(), 'iş sürerken kaydırma sonrası');

  // 2) görünüm boyutu değişince ekran oranı değişir
  await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const r = book.getBoundingClientRect(); animateZoomTo(4, r.left + r.width * .5, r.top + r.height * .45); while (settleRaf) await W(5); });
  await ready();
  const q0 = await p.evaluate(() => [hdRatioFor(book.parentElement.getBoundingClientRect()), TE.count()]);
  await p.setViewportSize({ width: 1280, height: 700 }); await p.waitForTimeout(600);
  const q1 = await p.evaluate(() => hdRatioFor(book.parentElement.getBoundingClientRect()));
  ok(q0[0] !== q1 && q0[1] > 0, 'görünüm boyutu değişince ekran oranı değişti (karolar varken)', `${q0[0]} → ${q1}, ${q0[1]} karo`);
  await p.evaluate(() => window.scheduleTileRender(0)); await ready();
  judge(await compare(), 'ekran oranı değiştikten sonra');

  // 3) EKRAN düzeyi (CSS yerleşimi dahil; tuval karşılaştırması bunu görmez): karo açıkken ekran görüntüsü ↔ karo kapalı (HD)
  //    ekran görüntüsü; karo sınırı şeridindeki büyük fark oranı karo içindekinden belirgin yüksekse karo ekranda yanlış ölçek/konumda.
  //    (Kesirli CSS boyutlu karolar 3x ekranda piksele yuvarlanıp her karo sınırında kesik çizgiler oluşturuyordu.)
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(600);
  await p.evaluate(async () => { TE.attach(); window.scheduleTileRender(0); }); await ready(); await p.waitForTimeout(500);
  const grab = async () => { const buf = await p.screenshot(); return p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); (window.__ekran = window.__ekran || []).push(x.getImageData(0, 0, c.width, c.height)); }, buf.toString('base64')); };
  await p.evaluate(() => { window.__ekran = []; }); await grab();
  await p.evaluate(async () => { TE.detach(); window.scheduleTileRender(0); const W = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 400 && !(hdState && hdState.z === zoom && hdState.x === panX && hdState.y === panY && !hdCanvas.style.transform); i++) await W(50); await W(600); });
  await grab();
  const e3 = await p.evaluate(() => { const [A, B] = window.__ekran, w = A.width, q = devicePixelRatio, vr = book.parentElement.getBoundingClientRect(), br = book.getBoundingClientRect();
    const step = 256 * q / hdRatioFor(vr), bx = br.left * q, by = br.top * q, dd = (v, o) => { const a = ((v - o) % step + step) % step; return Math.min(a, step - a); };
    let N = 0, Sb = 0, S = 0, Ib = 0, I = 0;   // üst araç çubuğu ve alt zoom göstergesi hariç
    for (let y = Math.round((vr.top + 240) * q); y < Math.round((vr.bottom - 60) * q); y++) for (let x = Math.round((vr.left + 60) * q); x < Math.round((vr.right - 60) * q); x++) { N++;
      const dm = Math.min(dd(x + .5, bx), dd(y + .5, by)); if (dm > 1.5 && dm < 8) continue; const i = (y * w + x) * 4; let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(A.data[i + k] - B.data[i + k]));
      if (dm <= 1.5) { Sb++; if (d > 32) S++; } else { Ib++; if (d > 32) I++; } }
    window.__ekran = null; return { N, Sb, S, Ib, I, rs: S / Sb, ri: I / Ib, excess: Math.round(S - Sb * I / Ib), ratio: hdRatioFor(vr) }; });
  ok(e3.Sb > 1e4 && e3.rs <= e3.ri * 1.25 + .002 && e3.excess <= e3.N * 1e-4, 'ekranda karo sınırlarında kayma yok (sınır ↔ karo içi, 3x ekran)', `sınır %${(e3.rs * 100).toFixed(2)}, iç %${(e3.ri * 100).toFixed(2)}, fazla ${e3.excess} / sınır ${Math.round(e3.N * 1e-4)}, oran ${e3.ratio}`);

  console.log('errs', JSON.stringify(errs));
  ok(errs.length === 0, 'sayfa hatası yok', errs.join(' | '));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close(); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error('HATA', e); process.exit(1); });

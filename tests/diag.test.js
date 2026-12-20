// Takılma / kapanma günlüğü (diag.js): cihazdaki donma ve kapanmaların nedeni Bellek durumu'nda görünmeli.
//  - ana iş parçacığı uzun meşgul kalınca kaydedilir; o sırada yavaş çalışan iş adıyla eşleşir
//  - sayfa çökerse (ekrandayken) bir sonraki açılışta "beklenmedik kapanma" olarak görünür; normal yeniden yükleme sayılmaz
//  - sarılan işlevler çalışmaya devam eder (yazı işçileri hâlâ kurulur)
const H = require('./lib/harness');
(async () => {
  const { b, ctx, p: p0, errs } = await H.openApp({});
  const C = H.checker(), ok = C.ck; let p = p0;
  await H.importPDF(p); await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(600);
  const r0 = await p.evaluate(() => window.ajandaMemReport());
  ok(/Takılmalar/.test(r0) && /Beklenmedik kapanmalar: yok/.test(r0), 'Bellek durumu günlüğü gösteriyor', r0.split('\n').slice(-3).join(' | '));
  ok(await p.evaluate(() => window.redrawHistoryPage.__dg && window.inkLayer.__dg && window.spread.__dg), 'üst düzey işlevler sarıldı');
  // yavaş iş + uzun görev
  await p.evaluate(async () => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < 700) {} window.ajDiag.slow('deneme-isi', 650); }, 0); await new Promise(r => setTimeout(r, 1200)); });   // gerçek görev (evaluate'in kendisi uzun görev sayılmıyor)
  await p.waitForTimeout(400);
  const r1 = await p.evaluate(() => window.ajandaDiagReport());
  ok(/\n• [^\n]*0\.7 sn — deneme-isi 650/.test(r1), 'uzun görev kaydedildi, yavaş iş adıyla', r1.split('\n')[1]);
  // akıcılık: sayfa çevirme kare ölçümü kaydedilir
  await p.evaluate(async () => { await animatePageTurn('next'); await new Promise(r => setTimeout(r, 2000)); });
  const rt = await p.evaluate(() => window.ajandaDiagReport());
  ok(/Son çevirme: \d+ kare\/sn, \d+ kare/.test(rt), 'sayfa çevirme kare ölçümü kaydedildi', (rt.split('\n').find(l => /Son çevirme/.test(l)) || ''));
  // normal yeniden yükleme kapanma sayılmaz
  await p.reload(); await p.waitForFunction(() => window.ajandaDiagReport); await p.waitForTimeout(800);
  ok(/Beklenmedik kapanmalar: yok/.test(await p.evaluate(() => window.ajandaDiagReport())), 'yeniden yükleme kapanma sayılmadı');
  // çökme → sonraki açılışta görünür
  await p.waitForTimeout(3500);
  { const cdp = await ctx.newCDPSession(p); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 1500)); }
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(H.ORIGIN + '/index.html'); await q.waitForFunction(() => window.ajandaDiagReport, null, { timeout: 60000 }); await q.waitForTimeout(800); p = q;
  const r2 = await p.evaluate(() => window.ajandaDiagReport());
  ok(/Beklenmedik kapanmalar: \n• /.test(r2), 'çökme sonraki açılışta görünüyor', r2.split('\n').filter(l => /kapanma|^• .*(dk|az önce) \(/.test(l)).slice(0, 2).join(' | '));
  // sarmalar uygulamayı bozmadı: yazı işçisi kaynağı (paintStrokes) sarılmadı, çizim çalışıyor
  ok(await p.evaluate(() => !window.paintStrokes.__dg), 'çizim işlevleri (işçi kaynağı) sarılmadı');
  console.log('errs', JSON.stringify(errs));
  ok(errs.length === 0, 'sayfa hatası yok', errs.join(' | '));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close(); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

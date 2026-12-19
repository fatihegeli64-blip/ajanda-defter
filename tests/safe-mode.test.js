// Çökme koruması (güvenli kip): yakınlaşmışken çizim süreci çökerse (CDP Page.crash — gerçek renderer çökmesi) bir sonraki
// açılışta düşük bellek kipi açılır; normal kapanışta (uzaklaşma / sayfadan çıkma) açılmaz. Veriler etkilenmez.
// Masaüstü Chromium (başsız) — gerçek Android cihaz testi değildir (Android'de WebView çizim süreci kaybı MainActivity'de ele alınır).
const H = require('./lib/harness');
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  const C = H.checker(), ok = C.ck;
  await H.importPDF(p);
  const KEY = 'efnotes-zoom-guard';
  const zoomTo = (pg, z) => pg.evaluate(async z => { const r = book.getBoundingClientRect(); animateZoomTo(z, r.left + r.width / 2, r.top + r.height / 2); await new Promise(r => setTimeout(r, 900)); }, z);
  // yazı ekle (çökme sonrası kaybolmamalı)
  await p.evaluate(() => { const n = current; strokes[n] = strokes[n] || []; strokes[n].push({ points: [{ x: .3, y: .3, pr: .5 }, { x: .5, y: .32, pr: .5 }], color: '#123456', width: 3, pv: 1 }); save(); flushSave(); });
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => !window.ajandaSafeMode()), 'normal açılışta güvenli kip kapalı');
  await zoomTo(p, 3);
  ok(await p.evaluate(k => !!localStorage.getItem(k), KEY), 'yakınlaşınca işaret bırakıldı');
  await zoomTo(p, 1);
  ok(await p.evaluate(k => !localStorage.getItem(k), KEY), '%100\'e dönünce işaret silindi');
  // normal yeniden yükleme (pagehide) güvenli kip açmaz
  await zoomTo(p, 3); await p.reload(); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => !window.ajandaSafeMode()), 'yakınlaşmışken normal yeniden yüklemede güvenli kip açılmadı');
  await p.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click()); await p.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  // gerçek çökme: yakınlaşmışken çizim süreci çöker
  await p.evaluate(() => localStorage.setItem('efnotes-karo', '1'));
  await zoomTo(p, 4);
  ok(await p.evaluate(k => !!localStorage.getItem(k), KEY), 'çökmeden önce işaret var');
  const p2 = await ctx.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(e.message));   // bağlam kapanmasın diye önce açılır (about:blank)
  const cdp = await ctx.newCDPSession(p); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 2000));
  ok(p.isClosed() || await p.evaluate(() => 1).then(() => false, () => true), 'çizim süreci gerçekten çöktü');
  await p2.goto(H.ORIGIN + '/index.html'); await p2.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p2.waitForTimeout(1500);
  const sm = await p2.evaluate(k => ({ safe: !!window.ajandaSafeMode(), mark: localStorage.getItem(k), budget: window.ajandaMemBudgetMB() }), KEY);
  ok(sm.safe, 'çökmeden sonraki açılışta güvenli kip açıldı', JSON.stringify(sm));
  ok(!sm.mark, 'açılışta işaret silindi (yalnızca bu oturum)');
  await p2.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click()); await p2.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await p2.waitForTimeout(2500);
  const hasInk = await p2.evaluate(() => Object.values(strokes).some(a => Array.isArray(a) && a.some(s => s.color === '#123456')));
  ok(hasInk, 'çökme öncesi kaydedilen yazı duruyor');
  await zoomTo(p2, 4); await p2.waitForTimeout(1500);
  const q = await p2.evaluate(() => ({ ratio: hdState && hdState.ratio, karo: !!(window.TE && TE.on && TE.on()), budget: window.ajandaMemBudgetMB() }));
  ok(q.ratio === 1, 'güvenli kipte keskin katman cihaz oranı 1', JSON.stringify(q));
  ok(!q.karo, 'güvenli kipte karo motoru açılmadı (tercih açık olsa da)');
  ok(q.budget <= Math.round(100 * .6) + 1, 'güvenli kipte ortak görüntü bütçesi düşük', q.budget + ' MB');
  // normal kullanımla çıkış → sonraki açılış normal
  await zoomTo(p2, 1); await p2.reload(); await p2.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p2.waitForTimeout(1200);
  ok(await p2.evaluate(() => !window.ajandaSafeMode()), 'temiz çıkıştan sonra güvenli kip kapandı');
  await p2.evaluate(() => localStorage.setItem('efnotes-karo', '0'));
  console.log('errs', JSON.stringify(errs.concat(errs2).filter(e => !/crash/i.test(e))));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close();
})().catch(e => { console.error('HATA', e); process.exit(1); });

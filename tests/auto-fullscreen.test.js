// Ana ekrana yüklenen web uygulaması: ilk dokunuşta tam ekran (sistem çubukları gizli); "Tam ekran" düğmesiyle çıkınca
// kendiliğinden girilmez. Tarayıcı sekmesinde (yüklü değilken) tam ekran istenmez. NOT: masaüstü Chromium; cihaz testi değildir.
const H = require('./lib/harness'), { chromium } = require('playwright');
const C = H.checker(), ok = C.ck;
async function run(b, installed) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 760 }, hasTouch: true });
  await H.serve(ctx);
  if (installed) await ctx.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: (standalone|fullscreen)/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(H.ORIGIN + '/index.html'); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  const A = await run(b, true);
  await A.p.mouse.click(500, 700); await A.p.waitForTimeout(600);
  ok(await A.p.evaluate(() => !!document.fullscreenElement), 'yüklü uygulamada ilk dokunuşta tam ekran açıldı');
  await A.p.evaluate(() => document.exitFullscreen()); await A.p.waitForTimeout(400);
  await A.p.mouse.click(500, 700); await A.p.waitForTimeout(600);
  ok(await A.p.evaluate(() => !!document.fullscreenElement), 'tam ekran düşünce sonraki dokunuşta yeniden açıldı');
  await A.p.evaluate(() => document.getElementById('ajFull').click()); await A.p.waitForTimeout(500);
  await A.p.mouse.click(500, 700); await A.p.waitForTimeout(600);
  ok(await A.p.evaluate(() => !document.fullscreenElement && localStorage.getItem('efnotes-otofs') === '0'), '"Tam ekran" düğmesiyle çıkınca kendiliğinden girilmedi');
  ok(A.errs.length === 0, 'sayfa hatası yok (yüklü)', A.errs.join(' | '));
  await A.ctx.close();
  const B = await run(b, false);
  await B.p.mouse.click(500, 700); await B.p.waitForTimeout(600);
  ok(await B.p.evaluate(() => !document.fullscreenElement), 'tarayıcı sekmesinde tam ekran istenmedi');
  ok(B.errs.length === 0, 'sayfa hatası yok (sekme)', B.errs.join(' | '));
  await b.close();
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK'); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

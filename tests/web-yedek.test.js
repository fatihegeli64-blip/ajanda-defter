// Web sürümünde elle cihaz yedeği (klasor.js): "Yedeği kaydet" bütün defterleri tek .ajanda dosyası olarak indirir,
// "Yedekten aç" Chrome verisi silinmiş boş bir tarayıcıda o dosyadan defterleri, PDF'i ve yazıları geri getirir.
// Tekrar açınca güncel defterler atlanır (çoğaltılmaz). NOT: masaüstü Chromium; gerçek cihaz testi değildir.
const H = require('./lib/harness'), { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const C = H.checker(), ok = C.ck;
async function ctxOpen(b) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 760 }, acceptDownloads: true });
  await H.serve(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(H.ORIGIN + '/index.html'); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib && window.ajandaKlasor); await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  const A = await ctxOpen(b);
  await H.importPDF(A.p);
  await A.p.evaluate(async () => { const a = strokes[current] = []; for (let i = 0; i < 25; i++) a.push({ points: [{ x: .1 + i * .02, y: .2, pr: .5 }, { x: .12 + i * .02, y: .3, pr: .5 }], color: '#333', width: 2, ps: 1, pv: 1 }); save(); flushSave(); await new Promise(r => setTimeout(r, 300));
    const L = window.ajandaLib, d = L.lib.docs.find(x => x.id !== 'default'); L.touch(d.id); });
  // ayarlardaki satır web'de artık yedek penceresini açıyor
  const row = await A.p.evaluate(() => { const el = document.createElement('div'); document.body.appendChild(el); window.ajandaKlasor.render(el); return { txt: el.textContent, btn: !!el.querySelector('#ajkOpen') }; });
  ok(row.btn && /Cihaz yedeği/.test(row.txt) && !/Android uygulamasında/.test(row.txt), 'web sürümünde Cihaz yedeği satırı açılabilir', row.txt);
  await A.p.evaluate(() => document.querySelector('#ajkOpen').click());
  ok(await A.p.evaluate(() => !!document.querySelector('#ajKlasorPop #ajqNow') && !!document.querySelector('#ajKlasorPop #ajqRes')), 'pencerede Yedeği kaydet ve Yedekten aç var');
  const [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.evaluate(() => document.querySelector('#ajqNow').click())]);
  const file = path.join(H.OUT, dl.suggestedFilename()); await dl.saveAs(file);
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(/^Efnotes-yedek-\d{4}-\d\d-\d\d\.ajanda$/.test(dl.suggestedFilename()) && j.format === 'efnotes-backup' && j.docs.length === 1 && /^data:application\/pdf/.test(j.docs[0].pdf || ''), 'yedek dosyası indi (PDF gömülü)', dl.suggestedFilename() + ' · ' + (fs.statSync(file).size / 1024 | 0) + ' KB');
  await A.p.waitForTimeout(300);
  ok(await A.p.evaluate(() => /Son kayıt · az önce/.test(document.querySelector('#ajqLast').textContent)), 'son kayıt zamanı gösteriliyor');
  ok(A.errs.length === 0, 'sayfa hatası yok (1)', A.errs.join(' | '));
  await A.ctx.close();

  // Chrome verisi silinmiş: boş tarayıcıda dosyadan geri aç
  const B = await ctxOpen(b);
  await B.p.evaluate(() => { const el = document.createElement('div'); document.body.appendChild(el); window.ajandaKlasor.render(el); el.querySelector('#ajkOpen').click(); });
  const [fc] = await Promise.all([B.p.waitForEvent('filechooser'), B.p.evaluate(() => document.querySelector('#ajqRes').click())]);
  await fc.setFiles(file);
  await B.p.waitForFunction(() => window.__ajWebRestore, null, { timeout: 60000 });
  const r = await B.p.evaluate(() => ({ r: window.__ajWebRestore, n: window.ajandaLib.lib.docs.filter(x => x.id !== 'default').length }));
  ok(r.n === 1 && r.r.add === 1, 'defter yedekten geri geldi', JSON.stringify(r));
  await B.p.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click());
  await B.p.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await B.p.waitForTimeout(2000);
  const back = await B.p.evaluate(() => { for (const n of Object.keys(strokes)) if ((strokes[n] || []).length >= 25) return strokes[n].length; return 0; });
  ok(back === 25, 'PDF ve yazılar geri geldi', back + ' çizgi');
  // tekrar açınca çoğaltmaz
  await B.p.evaluate(() => { window.__ajWebRestore = null; });
  const [fc2] = await Promise.all([B.p.waitForEvent('filechooser'), B.p.evaluate(() => { window.ajandaKlasor.closePanel(); const el = document.createElement('div'); document.body.appendChild(el); window.ajandaKlasor.render(el); el.querySelector('#ajkOpen').click(); document.querySelector('#ajqRes').click(); })]);
  await fc2.setFiles(file);
  await B.p.waitForFunction(() => window.__ajWebRestore, null, { timeout: 60000 });
  const r2 = await B.p.evaluate(() => ({ r: window.__ajWebRestore, n: window.ajandaLib.lib.docs.filter(x => x.id !== 'default').length }));
  ok(r2.n === 1 && r2.r.skip === 1, 'aynı yedek tekrar açılınca güncel defter atlandı (çoğalmadı)', JSON.stringify(r2));
  ok(B.errs.length === 0, 'sayfa hatası yok (2)', B.errs.join(' | '));
  await b.close();
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK'); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

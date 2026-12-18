/* Kurtarma günlüğü yazılamazsa (kota dolu, işlem iptal, IndexedDB açılamıyor): kullanıcı bir kez uyarılmalı,
   asıl kayıt hemen yazılmalı; kalem kalktıktan 0,4 sn sonra çökse bile son çizgi korunmalı. */
const H = require('./lib/harness'), { chromium } = require('playwright');
const pen = async (ctx, p, y) => { const cdp = await ctx.newCDPSession(p), P = H.penOf(cdp); await P('mousePressed', 300, y, true); for (let k = 1; k <= 12; k++) await P('mouseMoved', 300 + k * 6, y + Math.sin(k) * 6, true); await P('mouseReleased', 372, y, false); };
const cnt = p => p.evaluate(() => (strokes[4] || []).filter(s => !s.cut).length);
const hookInfo = p => p.evaluate(() => { window.__infos = []; window.ajandaInfo = (t, m) => { window.__infos.push(t); }; });
async function reopen(ctx, pg, errs) {
  const cdp = await ctx.newCDPSession(pg); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 1500));
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(H.ORIGIN + '/index.html');
  await q.waitForFunction(() => window.ajandaLib && window.ajandaInkReady, null, { timeout: 60000 }); await q.waitForTimeout(1500);
  const lib = await q.evaluate(() => { const l = document.querySelector('#ajLib'); if (!l) return false; const r = l.getBoundingClientRect(), c = getComputedStyle(l); return c.display !== 'none' && r.width > 0; });
  if (lib) await Promise.all([q.waitForNavigation({ timeout: 30000 }).catch(() => {}), q.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click())]);
  await q.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await q.waitForTimeout(1200);
  await q.evaluate(async () => { resetZoom(); current = 4; await spread(); }); return q;
}
(async () => {
  const T = H.checker(); let allErrs = [];
  try {
    for (const mode of ['quota', 'abort']) {
      const { b, ctx, p, errs } = await H.openApp({}); allErrs = allErrs.concat(errs);
      await H.importPDF(p); await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(500); await hookInfo(p);
      await p.evaluate(mode => { const op = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, k) { if (typeof k === 'string' && k.endsWith(':journal')) { if (mode === 'quota') throw new DOMException('kota', 'QuotaExceededError'); const q = op.call(this, v, k); try { this.transaction.abort(); } catch (_) {} return q; } return op.call(this, v, k); }; }, mode);
      const n0 = await cnt(p); await pen(ctx, p, 300); await p.waitForTimeout(400);
      const infos = await p.evaluate(() => window.__infos); const q = await reopen(ctx, p, errs); const n1 = await cnt(q);
      T.ck(infos.length === 1 && /Kurtarma/.test(infos[0]), `günlük ${mode === 'quota' ? 'kota hatası' : 'işlem iptali'}: kullanıcı bir kez uyarıldı`, JSON.stringify(infos));
      T.ck(n1 === n0 + 1, `günlük ${mode === 'quota' ? 'kota hatası' : 'işlem iptali'}: 0,4 sn sonra çökmede çizgi korundu`, n0 + '+1 → ' + n1);
      await b.close();
    }
    { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true }); await H.serve(ctx);
      const p0 = await ctx.newPage(); await p0.goto(H.ORIGIN + '/index.html'); await p0.waitForFunction(() => window.ajandaLib); await p0.waitForTimeout(1500); await H.importPDF(p0);
      await ctx.addInitScript(() => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (n, v) { if (n === 'efnotes-ink-db') { const fake = { result: null, error: new DOMException('açılamadı', 'UnknownError') }; setTimeout(() => fake.onerror && fake.onerror(), 0); return fake; } return o.call(this, n, v); }; });
      const errs = []; let p = await reopen(ctx, p0, errs); await p.waitForTimeout(500); await hookInfo(p);
      const n0 = await cnt(p); await pen(ctx, p, 360); await p.waitForTimeout(300); const infos = await p.evaluate(() => window.__infos);
      await pen(ctx, p, 400); await p.waitForTimeout(300); const infos2 = await p.evaluate(() => window.__infos);
      p = await reopen(ctx, p, errs); const n1 = await cnt(p);
      T.ck(infos.length === 1 && /Kurtarma/.test(infos[0]) && infos2.length === 1, 'IndexedDB açılamıyor: kullanıcı bir kez uyarıldı (ikinci çizgide tekrar etmedi)', JSON.stringify(infos2));
      T.ck(n1 === n0 + 2, 'IndexedDB açılamıyor: 0,3 sn sonra çökmede çizgiler korundu', n0 + '+2 → ' + n1);
      allErrs = allErrs.concat(errs); await b.close(); }
    // sağlıklı durumda uyarı çıkmamalı, kayıt yine gecikmeli (her çizgide tüm defter yazılmaz)
    { const { b, ctx, p, errs } = await H.openApp({}); await H.importPDF(p); await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await hookInfo(p);
      await pen(ctx, p, 300); await p.waitForTimeout(300); const r = await p.evaluate(() => ({ infos: window.__infos, pending: !!saveTimer, direct: jDirect }));
      T.ck(!r.infos.length && r.pending && !r.direct, 'sağlıklı durumda uyarı yok, kayıt gecikmeli', JSON.stringify(r)); allErrs = allErrs.concat(errs); await b.close(); }
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(allErrs.filter(e => !/404/.test(e)))); process.exit(T.fail ? 1 : 0);
})();

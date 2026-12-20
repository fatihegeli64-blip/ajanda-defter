// Web sürümünde tam çevrimdışı çalışma (sw.js). Uygulama sahte bir https adresinde (/ajanda-defter/) açılır:
//  - service worker kurulur, sürümün tüm dosyaları (version.json "files" + index.html'in yüklediği dosyalar) önbelleğe iner
//  - internet kesilip sayfa yeniden açılınca uygulama eksiksiz açılır, kütüphane okunur
//  - yeni sürüm yayımlanınca arka planda iner ve sayfaya bildirilir
// NOT: masaüstü Chromium; gerçek cihaz testi değildir.
const H = require('./lib/harness'), { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const C = H.checker(), ok = C.ck;
const BASE = 'https://efnotes.test/ajanda-defter/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
let online = true, verOver = null; const hits = [];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('efnotes-karo') == null) localStorage.setItem('efnotes-karo', '0'); } catch (_) {} });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (!online) return r.abort('internetdisconnected');
    if (u.href.startsWith(H.CDN)) return r.fulfill({ status: 200, body: fs.readFileSync(path.join(H.PDFJS, path.basename(u.pathname))), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    if (!u.href.startsWith(BASE)) return r.fulfill({ status: 404, body: '' });
    let rel = decodeURIComponent(u.pathname.slice('/ajanda-defter/'.length)) || 'index.html';
    hits.push(rel);
    if (rel === 'version.json' && verOver) return r.fulfill({ status: 200, body: JSON.stringify(verOver), contentType: 'application/json' });
    const f = path.join(H.ROOT, rel);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE);
  await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib, null, { timeout: 60000 });
  let cur = null;
  for (let i = 0; i < 200 && !cur; i++) { cur = await p.evaluate(async () => { const c = await caches.open('efnotes-meta'); const r = await c.match('current'); return r ? r.text() : null; }); if (!cur) await p.waitForTimeout(300); }
  const ver = JSON.parse(fs.readFileSync(path.join(H.ROOT, 'version.json'), 'utf8'));
  ok(cur === 'efnotes-app-' + ver.v, 'service worker sürüm önbelleğini hazırladı', cur);
  const cached = await p.evaluate(async n => (await (await caches.open(n)).keys()).map(r => { const u = new URL(r.url); return u.pathname.replace('/ajanda-defter/', '') + u.search; }), cur);
  const miss = ver.files.filter(f => !cached.includes(f));
  ok(!miss.length, 'version.json dosyalarının hepsi önbellekte', miss.length ? 'eksik: ' + miss.join(',') : cached.length + ' dosya');
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/\b(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).filter(f => fs.existsSync(path.join(H.ROOT, f.split('?')[0])));
  const missR = refs.filter(f => !cached.includes(f));
  ok(!missR.length, 'index.html\'in yüklediği dosyaların hepsi (sürüm etiketiyle) önbellekte', missR.length ? 'eksik: ' + missR.join(',') : refs.length + ' dosya');
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });

  // ---- internetsiz yeniden açılış ----
  online = false; await ctx.setOffline(true); hits.length = 0;
  const errs2 = []; p.removeAllListeners('pageerror'); p.on('pageerror', e => errs2.push(e.message));
  const failed = []; p.on('requestfailed', q => { const u = q.url(); if (u.startsWith(BASE)) failed.push(u.replace(BASE, '')); });
  await p.reload();
  const up = await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib && window.ajandaWizard, null, { timeout: 30000 }).then(() => true, () => false);
  ok(up, 'internetsiz yeniden açılışta uygulama açıldı');
  await p.waitForTimeout(1500);
  ok(!failed.length, 'internetsizken uygulama dosyası yüklenemeyen yok', failed.join(','));
  ok(!errs2.length, 'internetsiz açılışta sayfa hatası yok', errs2.join(' | '));
  const pdfOk = await p.evaluate(() => typeof pdfjsLib !== 'undefined');
  ok(pdfOk, 'PDF kütüphanesi internetsiz yüklendi');
  const docs0 = await p.evaluate(() => window.ajandaLib.lib.docs.length).catch(() => -1);
  ok(docs0 >= 0, 'internetsizken kütüphane okunuyor', 'defter: ' + docs0);

  // ---- yeni sürüm (internet geri gelince) ----
  online = true; await ctx.setOffline(false);
  verOver = Object.assign({}, ver, { v: ver.v + 1, name: 'deneme' });
  const got = p.evaluate(() => new Promise(res => { navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.t === 'efnotes-updated') res(e.data.name); }); setTimeout(() => res(null), 30000); }));
  await p.evaluate(() => navigator.serviceWorker.controller.postMessage('efnotes-update'));
  const nm = await got;
  ok(nm === 'deneme', 'yeni sürüm arka planda indi ve sayfaya bildirildi', String(nm));
  const keys = await p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('efnotes-app-')));
  ok(keys.length === 1 && keys[0] === 'efnotes-app-' + (ver.v + 1), 'eski sürüm önbelleği silindi', keys.join(','));
  console.log('errs', JSON.stringify(errs));
  await b.close();
  console.log(C.fail ? 'FAIL' : 'OK', C.pass + '/' + (C.pass + C.fail));
  process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error('HATA', e); process.exit(1); });

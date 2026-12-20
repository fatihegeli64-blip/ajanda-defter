// Web sürümünde Google Drive yedeği (Google Identity Services ile izin). Google'ın kendisi yerine sahte izin penceresi ve
// bellekte çalışan sahte Drive kullanılır (yalnızca uygulamanın kullandığı uçlar).
//  - giriş → yedekle: defter, PDF ve dizin Drive'daki "Efnotes" klasörüne yüklenir
//  - Chrome verisi silinmiş gibi boş açılış: kütüphanede geri yükleme önerisi → giriş → defter ve yazılar geri gelir
//  - izin süresi dolunca otomatik yedek hata vermez, "Yedeklemek için dokun" bekler; dokununca sürer
const H = require('./lib/harness'), { chromium } = require('playwright');
const C = H.checker(), ok = C.ck;

// ---- sahte Drive ----
const F = new Map(); let nid = 1, uploads = 0;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-allow-headers': 'Authorization, Content-Type, X-Upload-Content-Type, X-Upload-Content-Length', 'access-control-expose-headers': 'Location' };
const json = (r, o, st = 200) => r.fulfill({ status: st, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify(o) });
async function drive(r) {
  const q = r.request(), u = new URL(q.url()), m = q.method();
  if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS, body: '' });
  if (!/^Bearer tok/.test(q.headers()['authorization'] || '') && !u.pathname.startsWith('/up/')) return json(r, { error: { message: 'yetkisiz' } }, 401);
  const p = u.pathname;
  if (p === '/drive/v3/about') return json(r, { user: { displayName: 'Deneme', emailAddress: 'deneme@example.com' }, storageQuota: { limit: '1000000000', usage: '1000' } });
  if (p === '/drive/v3/files' && m === 'GET') { const qs = u.searchParams.get('q') || '', nm = /name='([^']+)'/.exec(qs), par = /'([^']+)' in parents/.exec(qs);
    return json(r, { files: [...F.values()].filter(f => (!nm || f.name === nm[1]) && (!par || f.parent === par[1])).map(f => ({ id: f.id })) }); }
  if (p === '/drive/v3/files' && m === 'POST') { const b = JSON.parse(q.postData() || '{}'), id = 'f' + nid++; F.set(id, { id, name: b.name, parent: (b.parents || [])[0], data: Buffer.alloc(0) }); return json(r, { id }); }
  let mm = /^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/.exec(p);
  if (mm) { const b = JSON.parse(q.postData() || '{}'); let id = mm[1]; if (!id) { id = 'f' + nid++; F.set(id, { id, name: b.name, parent: (b.parents || [])[0], data: Buffer.alloc(0) }); }
    return r.fulfill({ status: 200, headers: Object.assign({ location: 'https://www.googleapis.com/up/' + id }, CORS), body: '' }); }
  mm = /^\/up\/(.+)$/.exec(p); if (mm) { const f = F.get(mm[1]); f.data = q.postDataBuffer() || Buffer.alloc(0); uploads++; return json(r, { id: f.id }); }
  mm = /^\/drive\/v3\/files\/([^/]+)$/.exec(p);
  if (mm) { const f = F.get(mm[1]); if (!f) return json(r, { error: { message: 'yok' } }, 404);
    if (m === 'DELETE') { F.delete(f.id); return r.fulfill({ status: 204, headers: CORS, body: '' }); }
    if (u.searchParams.get('alt') === 'media') return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/octet-stream' }, CORS), body: f.data });
    return json(r, { id: f.id, trashed: false }); }
  return json(r, { error: { message: 'bilinmeyen ' + m + ' ' + p } }, 400);
}
// ---- sahte Google izin penceresi ----
const gis = () => { window.__ajWebDriveTest = true; window.__gisCalls = 0;
  window.google = { accounts: { oauth2: { initTokenClient: cfg => ({ requestAccessToken: () => { window.__gisCalls++; setTimeout(() => cfg.callback({ access_token: 'tok' + Date.now(), expires_in: 3600 }), 20); } }) } } }; };

async function ctxOpen(b) {
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
  await H.serve(ctx); await ctx.route('https://www.googleapis.com/**', drive); await ctx.addInitScript(gis);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(H.ORIGIN + '/index.html'); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib && window.ajandaCloud); await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  // 1) giriş + yedek
  const A = await ctxOpen(b);
  await H.importPDF(A.p);
  const sig0 = await A.p.evaluate(async () => { const a = strokes[current] = []; for (let i = 0; i < 25; i++) a.push({ points: [{ x: .1 + i * .02, y: .2, pr: .5 }, { x: .12 + i * .02, y: .3, pr: .5 }], color: '#333', width: 2, ps: 1, pv: 1 }); save(); flushSave(); await new Promise(r => setTimeout(r, 300)); return jPageJSON(strokes[current]); });
  ok(await A.p.evaluate(() => document.documentElement.classList.contains('ajc-app')), 'web sürümünde bulut yedeği açık (ajc-app)');
  await A.p.evaluate(async () => { const t = window.ajandaLib.modal; window.ajandaLib.modal = () => Promise.resolve(false); await window.ajandaCloud.signIn(); window.ajandaLib.modal = t; });
  await A.p.waitForTimeout(500);
  const s1 = await A.p.evaluate(() => window.ajandaCloud.state());
  ok(s1.on && s1.user && s1.user.emailAddress === 'deneme@example.com', 'Google ile giriş yapıldı', JSON.stringify({ on: s1.on, u: s1.user && s1.user.emailAddress }));
  await A.p.evaluate(() => window.ajandaLib.showLib ? window.ajandaLib.showLib() : null);
  const n1 = await A.p.evaluate(async () => { const n = await window.ajandaCloud.run(); return n; });
  const names = [...F.values()].map(f => f.name);
  ok(names.includes('Efnotes') && names.includes('efnotes-index.json') && names.some(x => /\.json\.gz$/.test(x)) && names.some(x => /\.pdf$/.test(x)), 'defter, PDF ve dizin Drive\'a yüklendi', `${n1} defter · ${names.join(', ')}`);
  ok(await A.p.evaluate(() => window.__gisCalls) === 1, 'izin penceresi bir kez açıldı (anahtar saklandı)', String(await A.p.evaluate(() => window.__gisCalls)));
  // 3) izin süresi doldu: otomatik yedek bir dokunuş bekler
  await A.p.evaluate(() => { localStorage.setItem('efnotes-cloud-tok', JSON.stringify({ t: 'tokx', exp: Date.now() - 1000 })); });
  const st3 = await A.p.evaluate(async () => { const a = strokes[current]; a.push({ points: [{ x: .5, y: .5, pr: .5 }, { x: .6, y: .6, pr: .5 }], color: '#333', width: 2, ps: 1, pv: 1 }); save(); flushSave();
    await new Promise(r => setTimeout(r, 300)); const L = window.ajandaLib, d = L.lib.docs.find(x => x.id !== 'default'); L.touch(d.id); await new Promise(r => setTimeout(r, 300)); document.body.classList.add('aj-lib-open');   // otomatik yedek yazarken çalışmaz: kütüphane açık
    const n = await window.ajandaCloud.auto(); const el = document.createElement('div'); document.body.appendChild(el); window.ajandaCloud.render(el);
    return { n, status: window.ajandaCloud.status(), err: window.ajandaCloud.state().err, txt: el.textContent, gis: window.__gisCalls }; });
  ok(st3.status === 'tap' && !st3.err && /Yedeklemek için dokun/.test(st3.txt) && st3.gis === 1, 'izin süresi dolunca otomatik yedek hata vermeden dokunuş bekliyor', JSON.stringify(st3));
  const before = uploads;
  await A.p.evaluate(async () => { await window.ajandaCloud.run(); });   // elle (dokunuş): yeni izin alınır, yedek sürer
  ok(uploads > before && await A.p.evaluate(() => window.__gisCalls) === 2, 'izin süresi dolunca dokunuşla yeni izin alındı, yedek sürdü', `yükleme ${uploads - before}, pencere ${await A.p.evaluate(() => window.__gisCalls)}`);
  ok(A.errs.length === 0, 'sayfa hatası yok (1)', A.errs.join(' | '));
  await A.ctx.close();

  // 2) Chrome verisi silinmiş: boş açılış → öneri → giriş → geri yükleme
  const B = await ctxOpen(b);
  await B.p.waitForTimeout(5500);
  ok(await B.p.evaluate(() => !!document.getElementById('ajCloudHint')), 'boş kütüphanede Drive\'dan geri yükleme önerildi');
  await B.p.evaluate(() => { window.ajandaLib.modal = () => Promise.resolve(true); document.querySelector('#ajCloudHint .go').click(); });
  await B.p.waitForFunction(() => window.ajandaLib.lib.docs.filter(d => d.id !== 'default').length >= 1, null, { timeout: 60000 }).catch(() => {});
  await B.p.waitForTimeout(1500);
  const r2 = await B.p.evaluate(async () => { const d = window.ajandaLib.lib.docs.find(x => x.id !== 'default'); if (!d) return null; return { n: window.ajandaLib.lib.docs.filter(x => x.id !== 'default').length, id: d.id }; });
  ok(r2 && r2.n === 1, 'defter Drive\'dan geri yüklendi', JSON.stringify(r2));
  if (r2) { await B.p.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click()); await B.p.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await B.p.waitForTimeout(2000);
    const back = await B.p.evaluate(() => { for (const n of Object.keys(strokes)) if ((strokes[n] || []).length >= 25) return (strokes[n] || []).length; return 0; });
    ok(back >= 26, 'yazılar (son yedekteki hâliyle) geri geldi', back + ' çizgi'); }
  void sig0;
  ok(B.errs.length === 0, 'sayfa hatası yok (2)', B.errs.join(' | '));
  await b.close();
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK'); process.exit(C.fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

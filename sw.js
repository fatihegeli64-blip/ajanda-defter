/* Efnotes — çevrimdışı çalışma (web sürümü; APK'da kullanılmaz).
   Uygulama dosyaları sürüm sürüm önbelleğe alınır (version.json "files" + index.html'in yüklediği dosyalar): bir sürümün tüm
   dosyaları inip hazır olunca o sürüme geçilir. Böylece uygulama internetsizken de eksiksiz ve hep aynı sürümün dosyalarıyla,
   önce önbellekten (hızlı) açılır. Yeni sürüm internet varken arka planda iner; hazır olunca sayfaya bildirilir, sonraki açılışta gelir.
   Önbellekte olmayan dosyalar (sticker paketleri, yapay zekâ kütüphanesi vb.) ilk kullanımda ağdan alınıp saklanır. */
const APP = 'efnotes-app-', LIB = 'efnotes-lib-v1', META = 'efnotes-meta';
const SCOPE = self.registration.scope;
const PDFJS = ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'];

async function current() { const r = await (await caches.open(META)).match('current'); return r ? r.text() : null; }
async function setCurrent(name) { await (await caches.open(META)).put('current', new Response(name)); }

let updating = null, lastCheck = 0;
function update(force) {
  if (updating) return updating;
  if (!force && Date.now() - lastCheck < 15 * 60e3) return Promise.resolve();
  lastCheck = Date.now();
  return (updating = (async () => {
    const vr = await fetch(new URL('version.json', SCOPE), { cache: 'no-store' }); if (!vr.ok) return;
    const v = await vr.json(), name = APP + v.v, had = await current();
    if (had === name) return;
    const c = await caches.open(name);
    const ir = await fetch(new URL('index.html', SCOPE), { cache: 'no-store' }); if (!ir.ok) throw new Error('index.html');
    const html = await ir.text(), H = { headers: { 'content-type': 'text/html; charset=utf-8' } };
    const refs = new Set(['version.json']);
    for (const m of html.matchAll(/\b(?:src|href)="([^"#:]+)"/g)) refs.add(m[1]);
    for (const f of v.files || []) if (f !== 'index.html') refs.add(f);
    await Promise.all([...refs].map(async f => { const u = new URL(f, SCOPE); if (u.origin !== location.origin) return;
      const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(f); await c.put(u, r); }));
    await c.put(new URL('index.html', SCOPE), new Response(html, H)); await c.put(new URL('./', SCOPE), new Response(html, H));
    const l = await caches.open(LIB);
    for (const u of PDFJS) if (!(await l.match(u))) { try { const r = await fetch(u, { mode: 'cors' }); if (r.ok) await l.put(u, r); } catch (_) {} }
    await setCurrent(name);
    for (const k of await caches.keys()) if ((k.startsWith(APP) && k !== name) || k.startsWith('efnotes-shell-')) await caches.delete(k);
    if (had) for (const cl of await self.clients.matchAll()) cl.postMessage({ t: 'efnotes-updated', name: v.name || '' });
  })().catch(() => {}).finally(() => { updating = null; }));
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(update(true)); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', e => { if (e.data === 'efnotes-update') e.waitUntil(update(true)); });

const libFirst = req => caches.open(LIB).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()).catch(() => {}); return res; })));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // sürüm numaralı kütüphaneler değişmez: önce önbellek
  if ((url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('@huggingface/transformers')) || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdnjs.cloudflare.com') { e.respondWith(libFirst(req)); return; }
  if (url.origin !== location.origin || !url.href.startsWith(SCOPE)) return;
  // sürüm denetimi her zaman ağdan (internetsizse önbellekten)
  if (url.pathname.endsWith('/version.json')) { e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match(req, { ignoreSearch: true }))); return; }
  e.respondWith((async () => {
    const name = await current();
    if (name) {
      const c = await caches.open(name);
      const hit = (await c.match(req)) || (req.mode === 'navigate' ? await c.match(new URL('./', SCOPE)) : null);
      if (hit) { e.waitUntil(update(false)); return hit; }
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) { const copy = res.clone(); e.waitUntil(caches.open(name || APP + 'runtime').then(c => c.put(req, copy)).catch(() => {})); }
      return res;
    } catch (err) {
      const any = (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await caches.match(new URL('./', SCOPE)) : null);
      if (any) return any; throw err;
    }
  })());
});

/* Efnotes — çevrimdışı çalışma için basit önbellek (önce ağ, olmazsa önbellek). */
const CACHE = 'efnotes-shell-v210';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('efnotes-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Yapay zekâ kütüphanesi (jsdelivr): sürüm numaralı dosyalar değişmez, önce önbellek — internetsiz de çalışsın.
  if ((url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('@huggingface/transformers')) || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('efnotes-lib-v1').then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()).catch(() => {}); return res; }))));
    return;
  }
  const ok = url.origin === location.origin || url.hostname === 'cdnjs.cloudflare.com';
  if (!ok) return;
  e.respondWith(fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: false }).then(r => r || caches.match(req, { ignoreSearch: true }))));
});

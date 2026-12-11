/* Efnotes: Android'den gelenler (yalnızca APK'da)
   - "Şununla aç → Efnotes" / "Paylaş → Efnotes" ile gelen PDF: yeni defter olarak eklenir ve açılır.
   - Paylaşılan fotoğraflar: açık defterin görünen sayfasına eklenir (defter açık değilse son defter açılıp eklenir).
   - Simge kısayolları: Son defter, Bugünün sayfası, Yeni defter. */
(function () {
  'use strict';
  const C = window.Capacitor;
  const AFTER = 'efnotes-after-open', PEND_IMG = 'efnotes-pending-images';
  const L = () => window.ajandaLib;
  const toast = m => { try { L().toast(m); } catch (_) {} };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} }, del: k => { try { localStorage.removeItem(k); } catch (_) {} } };
  const IN = (C && C.isNativePlatform && C.isNativePlatform() && C.isPluginAvailable && C.isPluginAvailable('Incoming') && C.registerPlugin) ? C.registerPlugin('Incoming') : (window.__ajIncomingMock || null);

  // Defter yüklenene kadar bekle (PDF ve sayfa düzeni hazır)
  async function docReady(ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < (ms || 20000)) {
      if (typeof pdf !== 'undefined' && pdf && window.ajandaGoToPage && window.studioImages) return true;
      await sleep(200);
    }
    return false;
  }
  const readerShown = () => !document.body.classList.contains('aj-lib-open') && L() && L().current !== 'default';
  const docsByOpened = () => (L() ? L().lib.docs.filter(d => d.id !== 'default').slice().sort((a, b) => (b.opened || b.modified || 0) - (a.opened || a.modified || 0)) : []);
  async function readFile(path, name, mime) {
    const url = C && C.convertFileSrc ? C.convertFileSrc(path) : path;
    const b = await (await fetch(url)).blob();
    return new File([b], name || 'dosya', { type: mime || b.type || 'application/octet-stream' });
  }
  const removeTmp = path => { try { if (IN && IN.remove) IN.remove({ path }); } catch (_) {} };

  /* ---------- Kısayollar ---------- */
  async function shortcut(name) {
    const lib = L(); if (!lib) return;
    if (name === 'son') {
      const d = docsByOpened()[0];
      if (!d) { toast('Henüz defter yok'); return; }
      return lib.openDoc(d.id); // açık olan defterse yalnızca kütüphane kapanır
    }
    if (name === 'yeni') return lib.newNotebook();
    if (name === 'bugun') {
      const isPlanner = id => { const m = lib.pagemapOf(id); return !!(m && m.planner); };
      const cur = lib.current;
      const target = (cur !== 'default' && isPlanner(cur)) ? cur : (docsByOpened().find(d => isPlanner(d.id)) || {}).id || (cur !== 'default' ? cur : null);
      if (!target) { toast('Ajanda bulunamadı. Kütüphaneden “1 yıllık ajanda” oluşturabilirsin.'); return; }
      if (target === cur) { await lib.openDoc(cur); if (await docReady()) await window.ajandaToday(); return; }
      ls.set(AFTER, JSON.stringify({ act: 'today', id: target, t: Date.now() }));
      return lib.openDoc(target); // sayfa yenilenir, açılınca "bugün"e gidilir
    }
  }

  /* ---------- Gelen dosyalar ---------- */
  const imgQueue = [];
  let imgTimer = 0;
  async function file(ev) {
    const mime = (ev.mime || '').toLowerCase(), name = ev.name || 'dosya';
    if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
      try {
        toast('PDF ekleniyor…');
        const f = await readFile(ev.path, name, 'application/pdf');
        const id = await L().importFile(f, null);
        removeTmp(ev.path);
        if (id) { toast('“' + name.replace(/\.pdf$/i, '') + '” eklendi'); await sleep(400); return L().openDoc(id); }
      } catch (e) { removeTmp(ev.path); toast('PDF eklenemedi: ' + (e && e.message || e)); }
      return;
    }
    if (mime.startsWith('image/')) { imgQueue.push(ev); clearTimeout(imgTimer); imgTimer = setTimeout(flushImages, 600); return; } // birden çok fotoğraf birlikte gelir
    removeTmp(ev.path); toast('Bu dosya türü açılamıyor: ' + name);
  }
  async function flushImages() {
    const items = imgQueue.splice(0);
    if (!items.length) return;
    if (!readerShown()) {
      const cur = L().current, d = cur !== 'default' ? { id: cur } : docsByOpened()[0];
      if (!d) { items.forEach(x => removeTmp(x.path)); toast('Fotoğraf eklemek için önce bir defter oluştur'); return; }
      if (d.id === cur) { await L().openDoc(cur); }
      else { ls.set(PEND_IMG, JSON.stringify({ id: d.id, items, t: Date.now() })); return L().openDoc(d.id); } // açılınca eklenir
    }
    await addImages(items);
  }
  async function addImages(items) {
    if (!(await docReady())) { toast('Defter açılamadı'); return; }
    let n = 0;
    for (const it of items) {
      try { const f = await readFile(it.path, it.name, it.mime); await window.studioImages.addImageBlob(f, { w: .35 }); n++; }
      catch (e) { console.warn('fotoğraf', e); }
      removeTmp(it.path); await sleep(150);
    }
    toast(n ? (n === 1 ? 'Fotoğraf sayfaya eklendi' : n + ' fotoğraf sayfaya eklendi') : 'Fotoğraf eklenemedi');
  }

  /* ---------- Sıra: olaylar tek tek işlenir ---------- */
  let chain = Promise.resolve();
  function onEvent(ev) {
    chain = chain.then(async () => {
      if (!ev || !L()) return;
      if (ev.kind === 'shortcut') return shortcut(ev.name);
      if (ev.kind === 'file') return file(ev);
      if (ev.kind === 'error') toast('Dosya alınamadı: ' + (ev.message || ''));
    }).catch(e => console.warn('incoming', e));
  }

  /* ---------- Sayfa yenilendikten sonra yarım kalan iş ---------- */
  async function resume() {
    const a = ls.get(AFTER);
    if (a) {
      ls.del(AFTER);
      try { const o = JSON.parse(a); if (o.act === 'today' && Date.now() - o.t < 60000 && L().current === o.id && await docReady()) { await sleep(300); await window.ajandaToday(); } } catch (_) {}
    }
    const p = ls.get(PEND_IMG);
    if (p) {
      ls.del(PEND_IMG);
      try { const o = JSON.parse(p); if (Date.now() - o.t < 120000 && L().current === o.id) await addImages(o.items); else o.items.forEach(x => removeTmp(x.path)); } catch (_) {}
    }
  }

  async function start() {
    for (let i = 0; i < 50 && !L(); i++) await sleep(100);
    if (!L()) return;
    chain = chain.then(resume).catch(() => {});
    if (IN && IN.addListener) { try { await IN.addListener('incoming', onEvent); } catch (e) { console.warn(e); } }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 300)); else setTimeout(start, 300);
  window.ajandaIncoming = { handle: onEvent };
})();

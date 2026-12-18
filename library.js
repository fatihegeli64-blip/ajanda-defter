/* Ajanda Studio — library.js
   Çoklu defter kütüphanesi: klasörler, 5 görünüm, .ajanda dosya dışa/içe aktarma,
   destekleyen tarayıcılarda seçilen bir klasöre dosya olarak kayıt.
   NOT: Bu dosya app.js'den ÖNCE yüklenmelidir (depolama anahtarlarını belge başına ayırır). */
(() => {
  'use strict';
  const NS_KEYS = ['ajanda-ink-v1', 'ajanda-studio-objects-v1', 'ajanda-bookmarks-v1', 'ajanda-pagemap-v1', 'ajanda-audio-v1', 'ajanda-lastpage-v1'];
  const LIBKEY = 'ajanda-library-v1', ACTIVE = 'ajanda-active-doc';
  const nget = Storage.prototype.getItem, nset = Storage.prototype.setItem, nrem = Storage.prototype.removeItem;
  let DOC = 'default';
  try { DOC = nget.call(localStorage, ACTIVE) || 'default'; } catch (_) {}
  const docKey = (id, k) => id === 'default' ? k : `d:${id}:${k}`;
  const mapKey = k => (DOC !== 'default' && NS_KEYS.includes(k)) ? docKey(DOC, k) : k;
  let touchTimer = 0;

  /* ---------- El yazısı deposu (IndexedDB) ----------
     Yazılar eskiden yalnızca localStorage'daydı (~5 MB, tüm defterler ortak; dolunca kayıt duruyordu).
     Artık asıl kayıt IndexedDB'de; bellekte bir kopya tutulur, uygulamanın geri kalanı yine eşzamanlı getItem/setItem kullanır.
     Güvenlik:
     - Açık defterin yazısı sığdığı sürece localStorage'da da sıra numarasıyla (ajanda-inkseq:) yedeklenir.
     - Açılışta IndexedDB ile localStorage karşılaştırılır, yeni olan kullanılır; localStorage kopyası ancak
       IndexedDB'ye yazıldığı kesinleşince silinir. Eski (sıra numarasız) localStorage verisi her zaman taşınır.
     - IndexedDB hiç açılamazsa her şey eskisi gibi localStorage'da kalır. */
  const INK = (() => {
    const isInk = k => typeof k === 'string' && (k === 'ajanda-ink-v1' || (k.startsWith('d:') && k.endsWith(':ajanda-ink-v1')));
    const SEQ = k => 'ajanda-inkseq:' + k, MIRROR_MAX = 1.2e6;
    const MEM = new Map(), early = new Map(), unsafe = new Set(), pending = new Set();
    // Bellek: yalnızca açık defterin yazısı bellekte tutulur. Diğer defterlerin yazısı IndexedDB'de kalır ("cold");
    // yedekleme / kopyalama gibi işler onu gerektiğinde read() ile okur. (Eskiden tüm defterlerin yazısı açılışta belleğe alınıyordu.)
    const cold = new Set();
    let on = !!(window.indexedDB), ready = false, warned = 0, seq = 0;
    const nextSeq = () => (seq = Math.max(seq + 1, Date.now()));
    const lsGet = k => { try { return nget.call(localStorage, k); } catch (_) { return null; } };
    const lsSet = (k, v) => { try { nset.call(localStorage, k, v); return true; } catch (_) { return false; } };
    const lsDel = k => { try { nrem.call(localStorage, k); } catch (_) {} };
    const activeKey = () => docKey(DOC, 'ajanda-ink-v1');
    const warn = () => {
      if (Date.now() - warned < 60000) return; warned = Date.now();
      const t = 'Notlar kaydedilemedi', m = 'Cihazın depolama alanı dolmuş olabilir. Kullanmadığın defterleri sil.';
      try { window.ajandaInfo ? window.ajandaInfo(t, m) : alert(t + ': ' + m); } catch (_) {}
    };
    const dbP = !on ? Promise.reject(new Error('IndexedDB yok')) : new Promise((res, rej) => {
      try { const r = indexedDB.open('efnotes-ink-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('ink'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); }
    });
    dbP.catch(() => {});
    const tx = (mode, fn) => {
      const p = dbP.then(db => new Promise(res => {
        try { const t = db.transaction('ink', mode); const q = fn(t.objectStore('ink')); t.oncomplete = () => res(mode === 'readonly' ? q.result : true); t.onerror = t.onabort = () => res(mode === 'readonly' ? null : false); }
        catch (_) { res(mode === 'readonly' ? null : false); }
      }), () => (mode === 'readonly' ? null : false));
      if (mode !== 'readonly') { pending.add(p); p.then(() => pending.delete(p)); }
      return p;
    };
    const put = (k, rec) => tx('readwrite', st => st.put(rec, k));
    // Açık defterin localStorage yedeği; sığmazsa eski yedek silinir (eski veri okunmasın)
    function mirror(k, rec) {
      if (k === activeKey() && rec.v.length <= MIRROR_MAX && lsSet(k, rec.v)) { if (lsSet(SEQ(k), String(rec.seq))) return true; }
      lsDel(k); lsDel(SEQ(k)); return false;
    }
    function write(k, rec) {
      MEM.set(k, rec); cold.delete(k);
      const m = mirror(k, rec);
      // başka defterin yazısı kaydedilince bellekten çıkarılır (kayıt başarısızsa bellekte kalır, veri kaybolmaz)
      put(k, rec).then(ok => { if (!ok && !m) warn(); if (ok && ready && k !== activeKey() && MEM.get(k) === rec) { MEM.delete(k); cold.add(k); }
        // kalıcı kayıt tamam: bu kayda kadarki kurtarma günlüğü artık gereksiz (app.js temizler)
        if (ok && k === activeKey()) { try { window.ajandaInkCommitted && window.ajandaInkCommitted(rec.seq); } catch (_) {} } });
    }
    // Herhangi bir defterin yazısı (bellekte yoksa IndexedDB'den). Okunamazsa hata verir: yedek/kopya boş yazıyla yapılmasın.
    async function read(k) {
      if (!on) return lsGet(k);
      try { await readyP; } catch (_) {}
      const m = MEM.get(k); if (m) return m.v;
      if (!on) return lsGet(k);
      const db = await dbP;
      const r = await new Promise((res, rej) => {
        try { const t = db.transaction('ink', 'readonly'), q = t.objectStore('ink').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error || new Error('okuma')); t.onabort = () => rej(t.error || new Error('okuma')); }
        catch (e) { rej(e); }
      });
      if (r && typeof r.v === 'string') return r.v;
      const lv = lsGet(k); if (lv != null) return lv;
      if (cold.has(k)) throw new Error('Defterin yazıları okunamadı');
      return null;
    }
    function get(k) {
      if (!on) return lsGet(k);
      const m = MEM.get(k); if (m) return m.v;
      if (ready) return null;
      const v = lsGet(k); if (v != null) return v;
      unsafe.add(k); return null;            // henüz yüklenmedi: bu oturumda üstüne yazılmaz
    }
    function set(k, v) {
      v = v == null ? '' : String(v);
      if (!on) { nset.call(localStorage, k, v); return; }
      const rec = { v, seq: nextSeq() };
      if (!ready && unsafe.has(k)) { early.set(k, rec); return; }
      write(k, rec);
    }
    function del(k) {
      MEM.delete(k); early.delete(k); cold.delete(k); lsDel(k); lsDel(SEQ(k));
      if (on) { tx('readwrite', st => st.delete(k)); tx('readwrite', st => st.delete(JK(k))); }
    }
    /* Kurtarma günlüğü: son kalıcı kayıttan sonraki yazılar (kalem her kalktığında) ayrı bir kayda yazılır; uygulama
       kayıt beklerken kapanırsa açılışta geri eklenir (app.js). Asıl kayıt biçimi değişmez; eski sürümler bu kaydı görmez.
       Yazmalar sıraya alınır, aynı anda tek yazma; bekleyen yazma yalnızca en son hâli yazar. */
    const JK = k => k + ':journal', JNONE = {};
    let jWant = JNONE, jRun = false, jLoaded = null, loadedSeq = null;
    function jPut(v) {
      if (!on || !ready) return; jWant = v; if (jRun) return; jRun = true;
      const step = () => {
        const val = jWant; jWant = JNONE; const k = JK(activeKey());
        tx('readwrite', st => (val == null ? st.delete(k) : st.put({ v: val, t: Date.now() }, k))).then(ok => {
          // yazılamadı (kota, iptal...): app.js asıl kaydı hemen yazar ve kullanıcıyı uyarır
          if (!ok) { try { window.ajandaJournalFailed && window.ajandaJournalFailed(); } catch (_) {} }
          if (jWant !== JNONE) step(); else jRun = false;
        });
      };
      step();
    }
    async function load() {
      let db; try { db = await dbP; } catch (_) { on = false; ready = true; return; }
      // localStorage'daki yazı anahtarları (eski kayıtlar / açık defterin yedeği)
      const keys = [];
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isInk(k)) keys.push(k); } } catch (_) {}
      // Bellek: önce yalnızca anahtarlar okunur; değeri belleğe alınan yalnızca açık defter ve localStorage'la karşılaştırılacaklar.
      // (Eskiden tüm defterlerin yazısı ve kurtarma kopyaları açılışta topluca belleğe okunuyordu.)
      const want = new Set([activeKey(), ...keys]);
      const rows = await new Promise(res => {
        const out = [];
        try {
          const t = db.transaction('ink', 'readonly'), st = t.objectStore('ink'), q = st.getAllKeys();
          const jq = st.get(JK(activeKey())); jq.onsuccess = () => { const r = jq.result; jLoaded = r && typeof r.v === 'string' ? r.v : null; };
          q.onsuccess = () => {
            for (const k of q.result || []) {
              if (!isInk(k)) continue;
              if (!want.has(k)) { out.push([k, null]); continue; }
              const g = st.get(k); g.onsuccess = () => out.push([k, g.result]);
            }
          };
          t.oncomplete = () => res(out); t.onerror = t.onabort = () => res(null);
        } catch (_) { res(null); }
      });
      if (!rows) { on = false; ready = true; return; }   // okunamadı: eski yönteme dön (localStorage'daki veriye dokunulmaz)
      for (const [k, r] of rows) {
        if (r === null) { if (!MEM.has(k)) cold.add(k); continue; }
        if (!r || typeof r.v !== 'string') continue;
        seq = Math.max(seq, r.seq || 0);
        if (!MEM.has(k)) MEM.set(k, r);
      }
      for (const k of keys) {
        const lv = lsGet(k); if (lv == null) continue;
        const ls = Number(lsGet(SEQ(k)) || 0), m = MEM.get(k);
        const lsWins = !m || !ls || ls > m.seq || (ls === m.seq && lv !== m.v);
        if (m && lsWins && !ls && lv !== m.v) put(k + ':kurtarma:' + m.seq, m);   // farklı eski kayıt: IndexedDB'deki sürüm de saklanır
        if (lsWins && !(m && m.v === lv)) {
          if (early.has(k)) continue;
          const rec = { v: lv, seq: nextSeq(), from: ls || 0 }; MEM.set(k, rec);   // from: yerel kopyanın kendi sıra numarası (kurtarma günlüğü eşleşmesi)
          put(k, rec).then(ok => { if (ok && k !== activeKey()) { lsDel(k); lsDel(SEQ(k)); } else if (ok) mirror(k, rec); });
        } else if (k !== activeKey()) { lsDel(k); lsDel(SEQ(k)); }   // IndexedDB'de zaten var: yer açılır
      }
      ready = true;
      { const a = MEM.get(activeKey()); loadedSeq = a ? (a.from || a.seq || 0) : 0; }   // 0: bu defterin henüz kaydı yok
      // yükleme bitmeden yazılanlar: kayıt yoksa asıl kayıt olur, varsa üstüne yazılmaz, kurtarma kopyası olarak saklanır
      for (const [k, rec] of early) { if (!MEM.has(k) && !cold.has(k)) write(k, rec); else put(k + ':kurtarma:' + rec.seq, rec); }
      early.clear(); unsafe.clear();
      // açık defter dışındakiler bellekten çıkarılır (IndexedDB'ye yazılmaları sıradaki işlemlerle garanti: okuma yazmadan sonra gelir)
      for (const k of [...MEM.keys()]) if (k !== activeKey()) { MEM.delete(k); cold.add(k); }
    }
    const readyP = (on ? load() : Promise.resolve()).catch(() => { ready = true; });
    // Bekleyen tüm yazmalar biter: sürenler ve sırada bekleyen günlük yazması da (o da başlayınca beklenir)
    async function flush() { for (let i = 0; i < 20; i++) { await Promise.all([...pending]); if (!pending.size && !jRun) return; if (!pending.size) await new Promise(r => setTimeout(r, 0)); } }
    const journal = { put: jPut, loaded: () => jLoaded, base: () => loadedSeq, seq: () => { const a = MEM.get(activeKey()); return a ? a.seq : 0; }, on: () => on && ready, avail: () => (ready ? on : null) };   // avail: false = IndexedDB yok/açılamadı (günlük çalışmaz)
    return { isInk, get, set, del, read, journal, ready: readyP, flush,  stats: () => ({ on, ready, docs: MEM.size + cold.size, inMemory: MEM.size, chars: [...MEM.values()].reduce((a, r) => a + r.v.length, 0) }) };
  })();
  window.ajandaInkReady = INK.ready;
  window.ajandaInkFlush = INK.flush;
  window.ajandaInkStats = INK.stats;
  window.ajandaInkJournal = INK.journal;

  Storage.prototype.getItem = function (k) {
    if (this !== localStorage) return nget.call(this, k);
    const m = mapKey(k); return INK.isInk(m) ? INK.get(m) : nget.call(this, m);
  };
  Storage.prototype.setItem = function (k, v) {
    if (this !== localStorage) return nset.call(this, k, v);
    const m = mapKey(k), r = INK.isInk(m) ? INK.set(m, v) : nset.call(this, m, v);
    if (k === 'ajanda-ink-v1' || k === 'ajanda-studio-objects-v1' || k === 'ajanda-bookmarks-v1' || k === 'ajanda-pagemap-v1') { clearTimeout(touchTimer); touchTimer = setTimeout(() => api.touch(DOC), 800); }
    return r;
  };
  Storage.prototype.removeItem = function (k) {
    if (this !== localStorage) return nrem.call(this, k);
    const m = mapKey(k); return INK.isInk(m) ? INK.del(m) : nrem.call(this, m);
  };
  const raw = {
    get: k => { try { return INK.isInk(k) ? INK.get(k) : nget.call(localStorage, k); } catch (_) { return null; } },
    set: (k, v) => { try { INK.isInk(k) ? INK.set(k, v) : nset.call(localStorage, k, v); } catch (_) {} },
    del: k => { try { INK.isInk(k) ? INK.del(k) : nrem.call(localStorage, k); } catch (_) {} }
  };

  /* ---------- Veri ---------- */
  const COLORS = ['#4f46e5', '#0b7fd6', '#0f9d74', '#e0457b', '#f08a24', '#8b5cf6', '#475569', '#b45309'];
  const uid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const PREF0 = { view: 'grid', sort: 'modified', dir: -1, size: 170, dates: false, pages: false, where: false, dense: false, cover: 'auto', startLib: true };
  let lib;
  function loadLib() {
    try { lib = JSON.parse(raw.get(LIBKEY)) || {}; } catch (_) { lib = {}; }
    try { window.__ajNoCover = !!((lib.docs || []).find(d => d.id === DOC) || {}).nocover; } catch (_) {}
    lib.docs = lib.docs || []; lib.folders = lib.folders || []; lib.prefs = { ...PREF0, ...(lib.prefs || {}) }; if (!lib.prefs.homeSet) { lib.prefs.startLib = true; lib.prefs.homeSet = 1; }
    if (!lib.prefs._v2) { lib.prefs.startLib = true; lib.prefs._v2 = true; }
    // 2.9.19: kartlarda yalnızca ad görünür (tarih, sayfa ve klasör ayarlardan yeniden açılabilir)
    if (!lib.prefs._nameOnly) { lib.prefs.dates = false; lib.prefs.pages = false; lib.prefs.where = false; lib.prefs._nameOnly = 1; }
    lib.docs = lib.docs.filter(d => d.id !== 'default');
    if (false) lib.docs.unshift({ id: 'default', title: 'Ajanda', folder: null, created: Date.now() - 1, modified: Date.now() - 1, pages: 0, color: COLORS[0], type: 'pdf', fav: true });
  }
  loadLib();
  const saveLib = () => raw.set(LIBKEY, JSON.stringify(lib));
  const docById = id => lib.docs.find(d => d.id === id);
  const folderById = id => lib.folders.find(f => f.id === id);

  /* ---------- IndexedDB ---------- */
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('ajanda-library-db', 1);
    r.onupgradeneeded = () => { for (const s of ['pdfs', 'thumbs', 'meta']) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const idb = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction(store, mode), rq = fn(tx.objectStore(store)); tx.oncomplete = () => res(rq && rq.result); tx.onerror = tx.onabort = () => rej(tx.error); }); };
  const dbGet = (s, k) => idb(s, 'readonly', st => st.get(k)).catch(() => null);
  const dbPut = (s, k, v) => idb(s, 'readwrite', st => st.put(v, k)).catch(() => null);
  const dbDel = (s, k) => idb(s, 'readwrite', st => st.delete(k)).catch(() => null);
  async function legacyPdf() {
    try {
      const d = await new Promise((res, rej) => { const r = indexedDB.open('ajanda-studio-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      return await new Promise(res => { const q = d.transaction('files').objectStore('files').get('pdf'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
    } catch (_) { return null; }
  }
  async function bundledPdf() {
    try { const r = await fetch('ajanda.pdf', { cache: 'no-cache' }); if (!r.ok) return null; const b = await r.blob(); return (await b.slice(0, 5).text()) === '%PDF-' ? b : null; } catch (_) { return null; }
  }
  async function getPdf(id) {
    if (id === 'default') return (await bundledPdf()) || (await legacyPdf());
    return dbGet('pdfs', id);
  }
  async function putPdf(id, blob) { if (id === 'default') return; await dbPut('pdfs', id, blob); }

  /* ---------- Boş defter PDF'i ---------- */
  function makePdf(w, h, pages, tpl) {
    let c = '0.78 0.80 0.88 RG 0.78 0.80 0.88 rg 0.6 w\n';
    if (tpl === 'lined') { for (let y = h - 72; y > 44; y -= 24) c += `36 ${y} m ${w - 36} ${y} l S\n`; c += '0.93 0.55 0.58 RG 62 30 m 62 ' + (h - 30) + ' l S\n'; }
    else if (tpl === 'grid') { for (let x = 30; x <= w - 30; x += 20) c += `${x} 30 m ${x} ${h - 30} l S\n`; for (let y = 30; y <= h - 30; y += 20) c += `30 ${y} m ${w - 30} ${y} l S\n`; }
    else if (tpl === 'dots') { for (let x = 36; x <= w - 30; x += 20) for (let y = 36; y <= h - 30; y += 20) c += `${x} ${y} 1.1 1.1 re f\n`; }
    else if (tpl === 'cornell') { const cx = w * .3; c += `${cx} 130 m ${cx} ${h - 40} l S\n30 130 m ${w - 30} 130 l S\n30 ${h - 70} m ${w - 30} ${h - 70} l S\n`; for (let y = h - 96; y > 150; y -= 24) c += `${cx + 8} ${y} m ${w - 30} ${y} l S\n`; }
    const objs = []; const n = pages;
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push(`<< /Type /Pages /Count ${n} /Kids [${Array.from({ length: n }, (_, i) => `${4 + i} 0 R`).join(' ')}] >>`);
    objs.push(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
    for (let i = 0; i < n; i++) objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents 3 0 R /Resources << >> >>`);
    let out = '%PDF-1.4\n'; const off = [];
    objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xr = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
    return new Blob([out], { type: 'application/pdf' });
  }

  /* ---------- Yardımcılar ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const safeName = s => (String(s).replace(/[\\/:*?"<>|#%&{}$!'@+`=\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)) || 'Defter';
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  const dataURLToBlob = async u => (await fetch(u)).blob();
  const fmtDate = t => { const d = new Date(t), n = new Date(); const same = d.toDateString() === n.toDateString(); return same ? d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  const folderPath = id => { const p = []; let f = folderById(id), g = 0; while (f && g++ < 30) { p.unshift(f); f = f.parent ? folderById(f.parent) : null; } return p; };
  const thumbUrls = new Map();
  async function thumbUrl(id) {
    if (thumbUrls.has(id)) return thumbUrls.get(id);
    const b = await dbGet('thumbs', id); if (!b) return null;
    const u = URL.createObjectURL(b); thumbUrls.set(id, u); return u;
  }
  function downloadBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  // İkili dosyayı köprüden küçük dilimlerle yazar (büyük PDF tek seferde gönderilince Android bellek hatasıyla çöküyordu)
  window.ajandaWriteBlobNative = async (FS, path, blob, directory) => {
    const SLB = 3 * 128 * 1024, b64 = x => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const u = String(r.result); res(u.slice(u.indexOf(',') + 1)); }; r.onerror = rej; r.readAsDataURL(x); });
    let w = null;
    for (let o = 0; o < Math.max(1, blob.size); o += SLB) {
      const data = await b64(blob.slice(o, o + SLB));
      if (o === 0) w = await FS.writeFile({ path, data, directory, recursive: true }); else await FS.appendFile({ path, data, directory });
    }
    if (!w || !w.uri) { try { w = await FS.getUri({ path, directory }); } catch (_) {} }
    return w;
  };
  window.ajandaNativeShare = async (name, blob) => {
    const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return false;
    const P = C.Plugins || {}, FS = P.Filesystem, SH = P.Share; if (!FS || !SH) return false;
    const w = await window.ajandaWriteBlobNative(FS, name, blob, 'CACHE');
    await SH.share({ title: name, url: w.uri, dialogTitle: name }); return true;
  };
  async function shareOrDownload(name, blob) {
    try { if (await window.ajandaNativeShare(name, blob)) return 'share'; } catch (e) { console.warn(e); }
    try { const f = new File([blob], name, { type: blob.type || 'application/octet-stream' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return 'share'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    downloadBlob(name, blob); return 'download';
  }

  /* ---------- Otomatik yedek (Android uygulaması: Belgeler/Efnotes klasörü) ---------- */
  const AUTOKEY = 'ajanda-autobk-v1', auto = { timer: 0, busy: false, err: '' };
  function nativeFS() { const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null; return (C.Plugins || {}).Filesystem || null; }
  function autoState() { try { return JSON.parse(raw.get(AUTOKEY) || '{}'); } catch (_) { return {}; } }
  function autoOn() { return false; } // eski otomatik dosya yedeği kapalı: yedek klasöre ve Google Drive'a kendiliğinden alınır
  function scheduleAuto(delay) { if (!autoOn()) return; clearTimeout(auto.timer); auto.timer = setTimeout(runAuto, delay == null ? 60000 : delay); }
  // Büyük defter (gömülü PDF + fotoğraflar) tek parça yazılınca Android köprüsü yüzlerce MB bellek isteyip uygulamayı
  // çökertiyordu (OutOfMemoryError). Dosya küçük parçalar hâlinde, PDF de dilim dilim base64'e çevrilerek yazılır.
  const CH = 512 * 1024, SL = 3 * 128 * 1024;
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 30)));
  const sliceB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const u = String(r.result); res(u.slice(u.indexOf(',') + 1)); }; r.onerror = rej; r.readAsDataURL(b); });
  async function writeBackup(FS, path, payload, pdf) {
    const tmp = path + '.yaziliyor';
    let json = JSON.stringify(payload);
    if (pdf) json = json.slice(0, -1) + ',"pdf":"data:application/pdf;base64,';
    await FS.writeFile({ path: tmp, data: '', directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    for (let i = 0; i < json.length; i += CH) { await FS.appendFile({ path: tmp, data: json.slice(i, i + CH), directory: 'DOCUMENTS', encoding: 'utf8' }); await idle(); }
    json = null;
    if (pdf) {
      for (let o = 0; o < pdf.size; o += SL) { await FS.appendFile({ path: tmp, data: await sliceB64(pdf.slice(o, o + SL)), directory: 'DOCUMENTS', encoding: 'utf8' }); await idle(); }
      await FS.appendFile({ path: tmp, data: '"}', directory: 'DOCUMENTS', encoding: 'utf8' });
    }
    try { await FS.deleteFile({ path, directory: 'DOCUMENTS' }); } catch (_) {}
    await FS.rename({ from: tmp, to: path, directory: 'DOCUMENTS', toDirectory: 'DOCUMENTS' });
  }
  const busyNow = () => { try { return (typeof turning !== 'undefined' && turning) || (typeof pointers !== 'undefined' && pointers.size > 0); } catch (_) { return false; } };
  async function runAuto(force) {
    if (!autoOn()) return 0;
    if (auto.busy) { scheduleAuto(); return 0; }
    if (!force && busyNow()) { scheduleAuto(20000); return 0; }
    auto.busy = true; const FS = nativeFS(), st = autoState(); st.files = st.files || {}; let n = 0;
    try {
      for (const d of lib.docs) {
        if (!force && st[d.id] && st[d.id] >= (d.modified || 0)) continue;
        try {
          const { payload, pdf } = await exportDoc(d.id, { embedPdf: false });
          let name = st.files[d.id] || ('Efnotes/' + safeName(d.title) + '-' + String(d.id).slice(-6) + '.ajanda');
          try { await writeBackup(FS, name, payload, pdf); }
          catch (e) { name = 'Efnotes/' + safeName(d.title) + '-' + String(d.id).slice(-6) + '-' + Date.now().toString(36) + '.ajanda'; await writeBackup(FS, name, payload, pdf); }
          st.files[d.id] = name; st[d.id] = Date.now(); n++; auto.err = '';
        } catch (e) { console.warn('otomatik yedek', e); auto.err = String(e && e.message || e).slice(0, 120); }
        await idle();
      }
      if (n || force) st.last = Date.now();
      raw.set(AUTOKEY, JSON.stringify(st));
    } finally { auto.busy = false; }
    return n;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && autoOn()) { clearTimeout(auto.timer); runAuto(); } });
  setTimeout(() => scheduleAuto(0), 20000);
  /* ---------- Günlük hatırlatma kaldırıldı: daha önce kurulmuş bildirimler bir kez iptal edilir ---------- */
  setTimeout(async () => {
    const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
    const LN = (C.Plugins || {}).LocalNotifications; if (!LN) return;
    try { const ids = []; for (let i = 0; i < 30; i++) ids.push({ id: 4100 + i }); ids.push({ id: 4099 }); await LN.cancel({ notifications: ids }); } catch (_) {}
  }, 6000);

  window.ajandaAutoBackup = { run: runAuto, state: autoState, on: autoOn, native: () => !!nativeFS() };

  /* ---------- Resim IDB (studio.js ile aynı) ---------- */
  const imgDb = () => new Promise((res, rej) => { const r = indexedDB.open('ajanda-images-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('images'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function imgGet(id) { try { const d = await imgDb(); return await new Promise(res => { const q = d.transaction('images').objectStore('images').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (_) { return null; } }
  async function imgPut(id, blob) { try { const d = await imgDb(); await new Promise(res => { const t = d.transaction('images', 'readwrite'); t.objectStore('images').put(blob, id); t.oncomplete = res; t.onerror = res; }); } catch (_) {} }

  /* ---------- Belge dışa / içe aktarma ---------- */
  async function exportDoc(id, { embedPdf = true, embedImages = true } = {}) {
    try { await INK.ready; } catch (_) {}
    const d = docById(id); if (!d) throw new Error('Belge yok');
    const objects = JSON.parse(raw.get(docKey(id, 'ajanda-studio-objects-v1')) || '{}'), images = {}, imageIds = [];
    // embedImages:false (bulut yedeği): resimler gömülmez, yalnızca kimlikleri listelenir; resim dosyaları ayrı ve bir kez yüklenir
    const addImg = async iid => { if (!iid || images[iid] || imageIds.includes(iid)) return; const b = await imgGet(iid); if (!b) return; if (embedImages) images[iid] = await blobToDataURL(b); else imageIds.push(iid); };
    for (const list of Object.values(objects)) for (const it of list) await addImg(it.imgId);
    const payload = {
      format: 'ajanda-note', version: 1, id: d.id, title: d.title, created: d.created, modified: d.modified, color: d.color, type: d.type, pages: d.pages, coverMode: d.coverMode || null, nocover: d.nocover || undefined, lock: d.lock || null,
      ink: (await INK.read(docKey(id, 'ajanda-ink-v1'))) || '{}', objects, images, imageIds, bookmarks: raw.get(docKey(id, 'ajanda-bookmarks-v1')) || '[]', pagemap: raw.get(docKey(id, 'ajanda-pagemap-v1')) || null
    };
    try { const pm = JSON.parse(payload.pagemap || 'null'); const ci = pm && pm.cover && pm.cover.img; if (ci) await addImg(ci); } catch (_) {}
    const pdf = await getPdf(id);
    if (embedPdf && pdf) payload.pdf = await blobToDataURL(pdf);
    return { payload, pdf };
  }
  async function importPayload(p, pdfBlob, { overwriteId = false } = {}) {
    try { await INK.ready; } catch (_) {}
    if (!p || p.format !== 'ajanda-note') throw new Error('Bu dosya bir Ajanda defteri değil');
    let id = overwriteId && p.id && docById(p.id) ? p.id : (p.id && !docById(p.id) ? p.id : uid());
    if (id === 'default' && !overwriteId) id = uid();
    const d = docById(id) || { id, folder: null, created: p.created || Date.now() };
    Object.assign(d, { title: p.title || 'İçe aktarılan defter', modified: p.modified || Date.now(), color: p.color || COLORS[0], type: p.type || 'pdf', pages: p.pages || 0, coverMode: p.coverMode || null }); if (p.nocover) d.nocover = true; else delete d.nocover; if (p.lock && p.lock.h) d.lock = p.lock;
    if (!docById(id)) lib.docs.push(d);
    raw.set(docKey(id, 'ajanda-ink-v1'), p.ink || '{}');
    raw.set(docKey(id, 'ajanda-studio-objects-v1'), JSON.stringify(p.objects || {}));
    raw.set(docKey(id, 'ajanda-bookmarks-v1'), p.bookmarks || '[]');
    if (p.pagemap) raw.set(docKey(id, 'ajanda-pagemap-v1'), p.pagemap); else raw.del(docKey(id, 'ajanda-pagemap-v1'));
    for (const [iid, url] of Object.entries(p.images || {})) await imgPut(iid, await dataURLToBlob(url));
    let blob = pdfBlob || (p.pdf ? await dataURLToBlob(p.pdf) : null);
    if (blob && id !== 'default') await putPdf(id, blob);
    saveLib(); return id;
  }
  async function importFile(file, folder) {
    const head = await file.slice(0, 5).text();
    if (head === '%PDF-') {
      const id = uid(), name = file.name.replace(/\.pdf$/i, '');
      lib.docs.push({ id, title: name, folder: folder || null, created: Date.now(), modified: Date.now(), pages: 0, color: COLORS[lib.docs.length % COLORS.length], type: 'pdf' });
      await putPdf(id, file); saveLib(); return id;
    }
    let p; try { p = JSON.parse(await file.text()); } catch (_) { throw new Error('Bu dosya bir Efnotes yedeği ya da PDF değil'); }
    if (p.format === 'efnotes-backup' && Array.isArray(p.docs)) { let last = null; for (const x of p.docs) { try { last = await importPayload(x, null); const d = docById(last); if (d && folder) d.folder = folder; } catch (e) { console.warn(e); } } saveLib(); return last; }
    if (p.format === 'ajanda-defter-project') throw new Error('Bu eski bir proje dosyası. PDF içermediği için önce PDF\'yi ekleyip sonra bu dosyayı eski yöntemle aç.');
    const id = await importPayload(p, null); const d = docById(id); if (d && folder) d.folder = folder; saveLib(); return id;
  }

  /* ---------- Klasöre dosya olarak kayıt (File System Access API) ---------- */
  const fsSupported = typeof window.showDirectoryPicker === 'function';
  const sync = { handle: null, state: fsSupported ? 'none' : 'unsupported', last: 0, msg: '', busy: false, timer: 0, pending: new Set() };
  async function initSync() {
    if (!fsSupported) return;
    const h = await dbGet('meta', 'dir'); if (!h) return;
    sync.handle = h; sync.last = Number(raw.get('ajanda-sync-last') || 0);
    await checkPerm(false);
  }
  async function checkPerm(ask) {
    if (!sync.handle) { sync.state = 'none'; return false; }
    try {
      let p = await sync.handle.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted' && ask) p = await sync.handle.requestPermission({ mode: 'readwrite' });
      sync.state = p === 'granted' ? 'ready' : 'needperm'; return p === 'granted';
    } catch (e) { sync.state = 'needperm'; return false; }
  }
  async function dirFor(root, pathNames) { let d = root; for (const n of pathNames) d = await d.getDirectoryHandle(safeName(n), { create: true }); return d; }
  async function writeFile(dir, name, data) { const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(data); await w.close(); }
  async function syncDoc(id) {
    const d = docById(id); if (!d || !sync.handle) return;
    const names = folderPath(d.folder).map(f => f.name), dir = await dirFor(sync.handle, names);
    let base = safeName(d.title);
    const clash = lib.docs.find(x => x.id !== id && x.folder === d.folder && safeName(x.title) === base);
    if (clash) base += ' (' + id.slice(-4) + ')';
    const rel = [...names.map(safeName), base].join('/');
    if (d.syncRel && d.syncRel !== rel) { // yeniden adlandırma / taşıma: eski dosyaları sil
      try { const parts = d.syncRel.split('/'), nm = parts.pop(); let od = sync.handle; for (const p of parts) od = await od.getDirectoryHandle(p); await od.removeEntry(nm + '.ajanda').catch(() => {}); await od.removeEntry(nm + '.pdf').catch(() => {}); } catch (_) {}
    }
    const { payload, pdf } = await exportDoc(id, { embedPdf: false });
    payload.pdfName = base + '.pdf';
    if (pdf && (!d.syncPdf || d.syncRel !== rel)) { await writeFile(dir, base + '.pdf', pdf); d.syncPdf = true; }
    await writeFile(dir, base + '.ajanda', JSON.stringify(payload));
    d.syncRel = rel; d.syncedAt = Date.now();
  }
  async function syncAll(force) {
    if (!sync.handle || sync.busy) return;
    if (!(await checkPerm(false))) return;
    sync.busy = true; sync.msg = 'Kaydediliyor…'; ui.status();
    let n = 0;
    try {
      for (const d of lib.docs) { if (force || !d.syncedAt || d.modified > d.syncedAt) { await syncDoc(d.id); n++; } }
      sync.last = Date.now(); raw.set('ajanda-sync-last', String(sync.last)); saveLib(); sync.msg = n ? `${n} defter kaydedildi` : 'Güncel';
    } catch (e) { sync.msg = 'Kayıt hatası: ' + (e.message || e); }
    sync.busy = false; ui.status();
  }
  function scheduleSync() { if (!sync.handle || sync.state !== 'ready') return; clearTimeout(sync.timer); sync.timer = setTimeout(() => syncAll(false), 5000); }
  async function scanFolder() {
    if (!sync.handle || !(await checkPerm(true))) return 0;
    let n = 0;
    async function walk(dir, parentId) {
      const files = new Map(), dirs = [];
      for await (const [name, h] of dir.entries()) { if (h.kind === 'directory') dirs.push([name, h]); else files.set(name, h); }
      for (const [name, fh] of files) {
        if (!name.endsWith('.ajanda')) continue;
        try {
          const f = await fh.getFile(), p = JSON.parse(await f.text()); if (p.format !== 'ajanda-note') continue;
          const ex = docById(p.id);
          if (ex && (p.modified || 0) <= (ex.modified || 0)) continue;
          let pdfBlob = null; if (p.pdfName && files.has(p.pdfName)) pdfBlob = await files.get(p.pdfName).getFile();
          const id = await importPayload(p, pdfBlob, { overwriteId: true });
          const d = docById(id); d.folder = parentId; d.syncedAt = Date.now(); d.syncPdf = true; n++;
        } catch (_) {}
      }
      for (const [name, h] of dirs) {
        let f = lib.folders.find(x => x.name === name && x.parent === parentId);
        if (!f) { f = { id: uid(), name, parent: parentId, color: COLORS[lib.folders.length % COLORS.length] }; lib.folders.push(f); }
        await walk(h, f.id);
      }
    }
    try { await walk(sync.handle, null); saveLib(); sync.msg = n ? `${n} defter klasörden alındı` : 'Klasörde yeni dosya yok'; } catch (e) { sync.msg = 'Okuma hatası: ' + (e.message || e); }
    return n;
  }
  async function pickFolder() {
    try {
      const h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'ajanda-notes' });
      sync.handle = h; await dbPut('meta', 'dir', h); await checkPerm(true);
      for (const d of lib.docs) { delete d.syncedAt; delete d.syncRel; delete d.syncPdf; }
      await scanFolder(); await syncAll(true);
    } catch (e) { if (e && e.name !== 'AbortError') sync.msg = 'Klasör seçilemedi: ' + e.message; }
    ui.render();
  }
  async function unlinkFolder() { sync.handle = null; sync.state = 'none'; await dbDel('meta', 'dir'); sync.msg = 'Klasör bağlantısı kaldırıldı'; ui.render(); }

  /* ---------- Genel API ---------- */
  const api = {
    docId: DOC, getPdf, putPdf,
    touch(id) { const d = docById(id); if (!d) return; d.modified = Date.now(); saveLib(); scheduleSync(); scheduleAuto(); },
    get lib() { return lib; },
    async putThumb(id, b) { await dbPut('thumbs', id, b); const old = thumbUrls.get(id); if (old) URL.revokeObjectURL(old); thumbUrls.delete(id); },
    refresh() { try { renderAll(); } catch (_) {} },
    // Bulut yedeği (cloud.js) için
    exportDoc: (id, o) => exportDoc(id, o), importPayload: (p, pdf, o) => importPayload(p, pdf, o), save: () => saveLib(), imgGet: id => imgGet(id), imgPut: (id, b) => imgPut(id, b),
    modal: b => modal(b), confirm: (t, x, ok, danger) => askConfirm(t, x, ok, danger), toast: m => toast(m),
    // Android'den gelen dosyalar ve kısayollar (incoming.js) için
    get current() { return DOC; }, importFile: (f, folder) => importFile(f, folder), openDoc: id => openDoc(id), newNotebook: () => { openLib(); return newNotebook(); },
    // Android geri tuşu (geri.js) için: kütüphanede bir adım geri (seçim, arama, klasör). Yapacak bir şey yoksa false.
    canBack() { if (!ui.root || !ui.root.classList.contains('open')) return false; return !!(ui.drw || ui.selMode || ui.q || ui.cwd); },
    back() {
      if (!api.canBack()) return false;
      if (ui.drw) { closeDrawer(); return true; }
      if (ui.selMode) { ui.selMode = false; ui.picked = new Set(); renderAll(); return true; }
      if (ui.q) { const i = ui.root.querySelector('.lb-bar input'); if (i) i.value = ''; ui.q = ''; ui.root.querySelector('.lb-bar').hidden = true; renderBody(); return true; }
      if (ui.cwd) { const f = folderById(ui.cwd); ui.cwd = (f && f.parent) || null; ui.sel = null; renderAll(); return true; }
      return false;
    },
    pagemapOf: id => { try { return JSON.parse(raw.get(docKey(id, 'ajanda-pagemap-v1')) || 'null'); } catch (_) { return null; } },
    // Geri yüklemeden önce: tüm defterler Belgeler/<klasör> içine .ajanda olarak yazılır (parça parça, bellek dostu)
    async localBackup(dir) {
      const FS = nativeFS(); if (!FS) return 0; let n = 0;
      for (const d of lib.docs) {
        if (d.id === 'default') continue;
        try { const { payload, pdf } = await exportDoc(d.id, { embedPdf: false }); await writeBackup(FS, dir + '/' + safeName(d.title) + '-' + String(d.id).slice(-6) + '.ajanda', payload, pdf); n++; } catch (e) { console.warn('yerel yedek', e); }
        await idle();
      }
      return n;
    }
  };
  window.ajandaLib = api;

  /* ---------- Arayüz ---------- */
  const ui = { root: null, cwd: null, sel: null, q: '', filter: 'all', path2: [], status() { const el = document.getElementById('ajLibSync'); if (el) el.innerHTML = syncLabel(); }, render() { renderAll(); } };
  const P = () => lib.prefs;
  const ICON = {
    grid: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>',
    gallery: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="11" rx="2"/><rect x="3.5" y="17.5" width="4" height="3" rx=".8"/><rect x="10" y="17.5" width="4" height="3" rx=".8"/><rect x="16.5" y="17.5" width="4" height="3" rx=".8"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    column: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="5" height="16" rx="1.4"/><rect x="9.5" y="4" width="5" height="16" rx="1.4"/><rect x="15.5" y="4" width="5" height="16" rx="1.4"/></svg>',
    time: '<svg viewBox="0 0 24 24"><path d="M6 3v18"/><circle cx="6" cy="7" r="2"/><circle cx="6" cy="17" r="2"/><path d="M11 7h9M11 17h9"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    lib: '<svg viewBox="0 0 24 24"><path d="M4 4.5h4v15H4zM10 4.5h4v15h-4zM16.2 5.6l3.6-.9 3 14.5-3.7.9z" transform="translate(-1 0)"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.5 2.5 4.5-5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'
  };
  const MIP = {"logout":"<path d=\"M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V11\"/><path d=\"M11 19H5.5a2 2 0 0 1-2-2V7\"/><path d=\"M15 15.5h6M18.5 13l2.5 2.5-2.5 2.5\"/>","lock":"<rect x=\"5\" y=\"10.5\" width=\"14\" height=\"10\" rx=\"2.5\"/><path d=\"M8 10.5V8a4 4 0 0 1 8 0v2.5\"/>","unlock":"<rect x=\"5\" y=\"10.5\" width=\"14\" height=\"10\" rx=\"2.5\"/><path d=\"M8 10.5V8a4 4 0 0 1 7.5-1.9\"/>","sort":"<path d=\"M4 7h16M7 12h10M10 17h4\"/>","check":"<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M8.5 12.2l2.5 2.5 4.5-5\"/>","play": "<path d=\"M8 5.5l11 6.5-11 6.5z\"/>", "edit": "<path d=\"M4 20h4L19 9l-4-4L4 16z\"/><path d=\"M13.5 6.5l4 4\"/>", "folder": "<path d=\"M3 7a2 2 0 0 1 2-2h4l2 2.2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>", "star": "<path d=\"m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z\"/>", "sparkle": "<path d=\"M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7z\"/><path d=\"M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z\"/>", "palette": "<path d=\"M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-1.2-1-1.5-1-2.7 0-.9.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/><circle cx=\"10\" cy=\"7.5\" r=\"1\"/><circle cx=\"14.5\" cy=\"7.5\" r=\"1\"/>", "image": "<rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"15\" rx=\"2.5\"/><circle cx=\"9\" cy=\"10\" r=\"1.6\"/><path d=\"M4 17l5-4.5 4 3.5 3-2.5 4 3.5\"/>", "copy": "<rect x=\"8.5\" y=\"8.5\" width=\"11\" height=\"11\" rx=\"2.2\"/><path d=\"M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8\"/>", "upload": "<path d=\"M12 16V4M7 9l5-5 5 5\"/><path d=\"M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3\"/>", "download": "<path d=\"M12 4v12M7 11l5 5 5-5\"/><path d=\"M5 20h14\"/>", "trash": "<path d=\"M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13\"/><path d=\"M10 11v6M14 11v6\"/>", "down": "<path d=\"M12 5v14M6 13l6 6 6-6\"/>", "up": "<path d=\"M12 19V5M6 11l6-6 6 6\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>", "book": "<rect x=\"5\" y=\"3.5\" width=\"14\" height=\"17\" rx=\"2\"/><path d=\"M9 3.5v17M12 8h4\"/>"};
  const MI = n => '<svg class="mi" viewBox="0 0 24 24">' + MIP[n] + '</svg>';
  const TIP = { hizli: '<path d="M5 19.5h4l10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M14.5 8l3 3M13 19.5h6"/>', ajanda: '<rect x="4" y="5" width="16" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M4 11h16"/><rect x="8" y="14.5" width="3" height="3" rx=".6"/>', gunluk: '<path d="M19 4v16H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M19 16H7a2 2 0 0 0-2 2M9 8h6"/>', defter: '<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M9.5 3v18M13 8h3M13 12h3"/>', klasor: '<path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M12 10v6M9 13h6"/>', pdf: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>' };
  const TI = (n, bg, fg) => `<span class="ajti sm" style="background:${bg};color:${fg}"><svg viewBox="0 0 24 24">${TIP[n]}</svg></span>`;
  Object.assign(TIP, {
    ac: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 1 4 17z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 17z"/>',
    ad: '<path d="M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    tasi: '<path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M10 13h6M13.5 10.5 16 13l-2.5 2.5"/>',
    cikar: '<path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><path d="M14 12h7M18 8.5l3.5 3.5-3.5 3.5"/>',
    fav: '<path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z"/>',
    kapak: '<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    kilit: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    kilitac: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>',
    kopya: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    pdfout: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M11 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v4"/><path d="M15 18h6M18.5 15.5 21 18l-2.5 2.5"/>',
    sil: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    renk: '<path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3 3h-2a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 21z"/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"/>'
  });
  const TIC = { ac: ['#d9e5f6', '#2f4f86'], ad: ['#fde0cf', '#b4541a'], tasi: ['#d9efd4', '#3b7a36'], cikar: ['#d9efd4', '#3b7a36'], fav: ['#fdf0c4', '#9a6a00'], kapak: ['#dfe3fb', '#3d4aa8'], kilit: ['#ebe6f5', '#5e4590'], kilitac: ['#ebe6f5', '#5e4590'], kopya: ['#d6eef2', '#1f6f80'], pdfout: ['#f6d7e2', '#8a2a52'], sil: ['#fbe0dd', '#b3261e'], renk: ['#f6d7e2', '#8a2a52'], klasor: ['#d9efd4', '#3b7a36'] };
  const TJ = n => TI(n, TIC[n][0], TIC[n][1]);
  const RED = t => '<span style="color:#b3261e">' + t + '</span>';
  const SORTS = [['modified', 'Son değiştirme'], ['created', 'Oluşturma tarihi'], ['name', 'Ad'], ['pages', 'Sayfa sayısı'], ['type', 'Tür']];

  const css = `
  #ajLib{inset:0;z-index:99000;background:var(--bg);color:var(--ink);display:none;flex-direction:column;font-family:Inter,system-ui,-apple-system,sans-serif}
  #ajLib.open{display:flex}
  #ajLib svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block}
  #ajLib button{font:inherit}
  #ajLib .lb-top{display:flex;flex-wrap:wrap}
  #ajLib .ib{width:40px;height:40px;padding:0;border-radius:12px;display:grid;place-items:center;border:0;background:transparent;color:var(--ink2)}
  #ajLib .ib.on{background:var(--soft);color:var(--accent)}
  #ajLib .lb-row{display:flex;flex:1;min-height:0}
  #ajLib .lb-col{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0}
  #ajLib .lb-top{flex-direction:column;align-items:stretch;border-bottom:0;background:var(--bg)}
  #ajLib .lb-bar{display:flex;align-items:center;gap:8px;}
  #ajLib .lb-bar .search{max-width:none;flex:1}
  #ajLib .lb-title{margin:6px 0 2px;font:800 34px/1.1 system-ui;letter-spacing:-.5px}
  #ajLib .lb-tools{display:flex;align-items:center;gap:6px}
  #ajLib .lb-tools .sp{flex:1}
  #ajLib .sortb{border:0;background:transparent;color:var(--ink);display:flex;align-items:center;height:40px;padding:0 6px;font-size:15px;min-width:0}
  #ajLib .sortb .sl{display:flex;align-items:center;gap:10px}
  #ajLib .sortb .mi{margin:0;width:22px;height:22px;opacity:1}
  #ajLib .sortb b{font-weight:500;white-space:nowrap}
  #ajLib .selbar{position:absolute;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:5;display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--panel);border-radius:20px;box-shadow:0 8px 30px rgba(20,22,50,.25);border:1px solid var(--line)}
  #ajLib .lb-tabs{flex:0 0 auto;display:flex;background:var(--panel);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
  #ajLib .lb-tabs button{flex:1;height:62px;border:0;background:transparent;color:var(--muted);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:500 12px Inter,system-ui,sans-serif;cursor:pointer;padding:0}
  #ajLib .lb-tabs button.on{color:var(--accent)}
  #ajLib .lb-tabs svg{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajLib .lb-tabs button:active{background:var(--soft)}
  html body.aj-lib-open #ajNav,html body.aj-lib-open #ajZoomBadge{display:none!important}
  body:not(.aj-lib-open) #ajLibSet,body:not(.aj-lib-open) #ajLibSet2{display:none}
  #ajLib .selbar .cnt{flex:1;font-weight:600}
  #ajLib .selbar button{border:0;background:var(--soft);color:var(--ink);padding:10px 16px;border-radius:12px;font-weight:600}
  #ajLib .selbar button.bad{color:#d1344f}#ajLib .selbar button:disabled{opacity:.35}
  #ajLib .picked{outline:3px solid var(--accent);outline-offset:2px;border-radius:12px}
  #ajLib .seg{display:none!important;display:flex;flex-direction:column;gap:4px;padding:10px 6px;background:var(--panel);border-right:1px solid var(--line);align-self:stretch;flex:0 0 auto}
  #ajLib .seg .ib{width:32px;height:32px;border-radius:9px}
  #ajLib .seg .ib svg{width:17px;height:17px}
  body.aj-lib-open #ajRailTab,body.aj-lib-open .rail{display:none!important}
  #ajLib .search{flex:1;min-width:140px;max-width:340px;height:38px;border-radius:12px;padding:0 12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font-size:15px}
  #ajLib .primary{height:38px;padding:0 16px;border-radius:12px;border:0;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;font-weight:600;display:flex;align-items:center;gap:6px}
  #ajLib .primary svg{width:18px;height:18px;stroke-width:2.4}
  #ajLib .crumbs{display:flex;align-items:center;gap:4px;padding:8px 16px;font-size:14px;color:var(--muted);overflow-x:auto;white-space:nowrap}
  #ajLib .crumbs button{border:0;background:transparent;color:var(--ink2);padding:5px 8px;border-radius:8px}
  #ajLib .crumbs button:last-child{color:var(--ink);font-weight:600}
  #ajLib .sync:empty,#ajLib .sync:has(#ajLibSync:empty){display:none}#ajLib .sync{padding:2px 16px 8px;font-size:12.5px;color:var(--muted);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
  #ajLib .sync button{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:4px 10px;border-radius:9px;font-size:12.5px}
  #ajLib .body{flex:1;overflow:auto;padding:6px 16px 40px;-webkit-overflow-scrolling:touch}
  #ajLib .empty{padding:60px 20px;text-align:center;color:var(--muted)}
  #ajLib .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--cs,170px),1fr));gap:18px 16px}
  #ajLib .card{position:relative;display:flex;flex-direction:column;gap:7px;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #ajLib .cover{position:relative;aspect-ratio:3/4;border-radius:10px;overflow:hidden;background:var(--cv,#4f46e5);box-shadow:0 2px 6px rgba(20,22,50,.16),0 10px 22px rgba(20,22,50,.1);display:flex;align-items:flex-end;transition:transform .12s}
  #ajLib .card:active .cover{transform:scale(.97)}
  #ajLib .cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#fff}
  #ajLib .cover .spine{position:absolute;left:0;top:0;bottom:0;width:9px;background:linear-gradient(90deg,rgba(0,0,0,.28),rgba(255,255,255,.12),transparent)}
  #ajLib .cover.nocv{background:#fbf7ea}#ajLib .cover.nocv .spine{width:8px;background:var(--cv);z-index:1}
  #ajLib .cover .ct{position:relative;padding:12px 12px 14px;color:#fff;font:700 16px/1.2 Georgia,serif;text-shadow:0 1px 3px rgba(0,0,0,.35);word-break:break-word}
  #ajLib .fav{position:absolute;top:7px;left:12px;color:#ffd24a}
  #ajLib .fav svg{width:18px;height:18px;fill:#ffd24a;stroke:#b8860b;stroke-width:1.2}
  #ajLib .meta{padding:0 2px}
  #ajLib .meta b{display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajLib .meta small{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajLib .dots{position:absolute;right:2px;top:2px;width:30px;height:30px;border-radius:50%;border:0;padding:0;background:rgba(255,255,255,.88);color:#333;display:grid;place-items:center;opacity:.95}
  #ajLib .dots svg{width:18px;height:18px;fill:currentColor;stroke:none}
  #ajLib .folder .cover{background:transparent;box-shadow:none;align-items:center;justify-content:center;aspect-ratio:4/3}
  #ajLib .folder .fi{width:80%;height:auto;color:var(--cv)}
  #ajLib .folder .fi svg{width:100%;height:auto;fill:currentColor;stroke:rgba(0,0,0,.18);stroke-width:.6;filter:drop-shadow(0 6px 8px rgba(20,22,50,.18))}
  #ajLib .folder .count{position:absolute;color:#fff;font:700 18px system-ui;text-shadow:0 1px 3px rgba(0,0,0,.4);top:46%}
  #ajLib table{width:100%;border-collapse:collapse;font-size:14.5px}
  #ajLib th{position:sticky;top:0;background:var(--bg);text-align:left;color:var(--muted);font:600 12px system-ui;text-transform:uppercase;letter-spacing:.6px;padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line)}
  #ajLib td{padding:var(--rp,10px) 10px;border-bottom:1px solid var(--line);white-space:nowrap}
  #ajLib tr.row{cursor:pointer}#ajLib tr.row:active,#ajLib tr.row.sel{background:var(--soft)}
  #ajLib td.nm{display:flex;align-items:center;gap:10px;max-width:46vw;overflow:hidden;text-overflow:ellipsis;font-weight:600}
  #ajLib .mini{display:block;width:28px;height:36px;border-radius:4px;background:var(--cv);flex:0 0 auto;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.25)}
  #ajLib .mini img{width:100%;height:100%;object-fit:cover}
  #ajLib .mini.f{background:none;box-shadow:none;width:30px;color:var(--cv)}#ajLib .mini.f svg{width:28px;height:28px;fill:currentColor;stroke:none}
  #ajLib .gal{display:flex;flex-direction:column;gap:14px;min-height:100%}
  #ajLib .gal .big{flex:none;padding:6px 0;display:flex;gap:22px;align-items:center;justify-content:center;flex-wrap:wrap}
  #ajLib .gal .big .cover{height:min(46vh,440px);width:auto}
  #ajLib .gal .info{max-width:330px;display:flex;flex-direction:column;gap:8px}
  #ajLib .gal .info h3{margin:0;font:700 24px Georgia,serif}
  #ajLib .gal .info p{margin:0;color:var(--muted);font-size:14px}
  #ajLib .strip{display:flex;gap:12px;overflow-x:auto;padding:6px 2px 10px}
  #ajLib .strip .card{width:92px;flex:0 0 auto}#ajLib .strip .card.on .cover{outline:3px solid var(--accent)}
  #ajLib .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
  #ajLib .acts button{padding:9px 14px;border-radius:11px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
  #ajLib .acts button.pri{background:var(--accent);border-color:var(--accent);color:#fff}
  #ajLib .cols{display:flex;height:100%;gap:0;overflow-x:auto}
  #ajLib .col{flex:0 0 min(260px,70vw);border-right:1px solid var(--line);overflow-y:auto;padding:4px}
  #ajLib .col .it{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:10px;cursor:pointer}
  #ajLib .col .it.sel{background:var(--accent);color:#fff}#ajLib .col .it.sel .mini.f{color:#fff}
  #ajLib .col .it span:not(.mini){flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14.5px}
  #ajLib .col .it i{font-style:normal;opacity:.6}
  #ajLib .pv{flex:1 0 min(300px,80vw);padding:18px;display:flex;flex-direction:column;align-items:center;gap:10px}
  #ajLib .pv .cover{width:min(220px,60%)}
  #ajLib .tl{position:relative;margin-left:8px;padding-left:26px;border-left:2px solid var(--line)}
  #ajLib .tl h4{position:relative;margin:22px 0 10px;font:700 14px system-ui;color:var(--ink2)}
  #ajLib .tl h4::before{content:"";position:absolute;left:-35px;top:3px;width:12px;height:12px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px var(--bg)}
  #ajLib .tl .ev{display:flex;gap:14px;align-items:center;padding:10px;margin-bottom:8px;border-radius:14px;background:var(--panel);border:1px solid var(--line);cursor:pointer}
  #ajLib .tl .ev .mini{width:42px;height:56px}
  #ajLib .tl .ev .t{flex:1;min-width:0}#ajLib .tl .ev b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajLib .tl .ev small{color:var(--muted)}
  #ajLib .body{position:relative;z-index:0}
  #ajLib .menu{-webkit-transform:translateZ(0);transform:translateZ(0);position:fixed;z-index:99500;min-width:210px;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:6px;max-height:80vh;overflow:auto}
  #ajSet #ajAccCard>div:first-child>.srw:first-child::before{display:none}
  html body #ajLib .menu svg.mi{width:26px;height:26px;padding:5px;box-sizing:border-box;border-radius:7px;background:color-mix(in srgb,currentColor 11%,transparent);opacity:1;margin:-4px 11px -4px 0}
  html body #ajLib .menu span.mi{width:26px;height:1px;margin:0 11px 0 0}
  #ajLib .ajti{display:inline-flex;align-items:center;justify-content:center;padding:0;box-sizing:border-box;width:34px;height:34px;border-radius:10px;flex:0 0 34px;margin-right:13px;vertical-align:middle}#ajLib .ajti svg{display:block;flex:0 0 19px;width:19px;height:19px;margin:0!important;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#ajLib .ajti.sm{width:26px;height:26px;flex:0 0 26px;border-radius:7px;margin:-4px 11px -4px 0}#ajLib .ajti.sm svg{width:15px;height:15px;flex-basis:15px}
  #ajLib .mi{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto;margin-right:11px;vertical-align:-4px;opacity:.85}
  #ajLib .menu button span{display:flex;align-items:center}
  #ajLib .menu button{display:flex;width:100%;gap:10px;align-items:center;text-align:left;padding:10px 12px;border:0;border-radius:9px;background:transparent;color:var(--ink);font-size:15px}
  #ajLib .menu button:active{background:var(--soft)}
  #ajLib .menu hr{border:0;border-top:1px solid var(--line);margin:5px 4px}
  #ajLib .menu .lbl{padding:8px 12px 3px;font:600 12.5px system-ui;color:var(--muted)}
  #ajLib .menu .sw{display:flex;gap:7px;padding:6px 12px 8px;flex-wrap:wrap}#ajLib .menu .sw i{width:26px;height:26px;border-radius:50%;background:var(--c);cursor:pointer;border:2px solid var(--panel);box-shadow:0 0 0 1px var(--line)}
  #ajLib .menu .rg{padding:6px 12px 8px;display:flex;align-items:center;gap:8px;font-size:14px}#ajLib .menu .rg input{flex:1;accent-color:var(--accent)}
  #ajLib .menu .chk::after{content:"✓";margin-left:auto;color:var(--accent);opacity:0}#ajLib .menu .chk.on::after{opacity:1}
  #ajModal{position:fixed;inset:0;z-index:99800;background:rgba(10,12,30,.45);display:none;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
  #ajModal.open{display:flex}
  #ajModal .pinbox{width:min(320px,100%);text-align:center;padding:22px 20px 18px}
  #ajModal .pinbox .pin-ic{width:46px;height:46px;margin:0 auto 6px;border-radius:50%;background:var(--soft);color:var(--accent);display:grid;place-items:center}
  #ajModal .pinbox .pin-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajModal .pinbox h3{margin:4px 0 2px}
  #ajModal .pin-sub{margin:0 0 14px;color:var(--muted);font-size:13px;min-height:17px}
  #ajModal .pin-dots{display:flex;justify-content:center;gap:16px;margin:4px 0 18px}
  #ajModal .pin-dots i{width:14px;height:14px;border-radius:50%;border:2px solid var(--accent);transition:background .1s}
  #ajModal .pin-dots i.on{background:var(--accent)}
  #ajModal .pin-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  #ajModal .pin-pad button{height:56px;border-radius:16px;border:0;background:var(--soft);color:var(--ink);font:600 22px system-ui}
  #ajModal .pin-pad button.lt{background:transparent;font-size:15px;color:var(--muted)}
  #ajModal .pin-pad button:active{background:var(--accent);color:#fff}
  #ajModal .pinbox.shake{animation:ajShake .35s}
  @keyframes ajShake{20%,60%{transform:translateX(-9px)}40%,80%{transform:translateX(9px)}}
  #ajLib .card .meta{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:2px;align-items:center}
  #ajLib .card .meta b{display:flex;align-items:center;gap:5px;min-width:0}
  #ajLib .card .meta b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #ajLib .card .meta small{grid-column:1}
  #ajLib .card .meta .lk{width:13px;height:13px;flex:0 0 auto;fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  #ajLib .card .meta .mdots{grid-row:1/3;grid-column:2;width:34px;height:34px;margin-right:-6px;border:0;border-radius:10px;background:transparent;color:var(--ink2);display:grid;place-items:center;padding:0;cursor:pointer}
  #ajLib .card .meta .mdots:active{background:var(--soft)}
  #ajLib .card .meta .mdots svg{width:18px;height:18px;fill:currentColor}
  #ajModal .box{width:min(420px,100%);max-height:88vh;overflow:auto;background:var(--panel);color:var(--ink);border-radius:18px;padding:20px;box-shadow:var(--shadow);font-family:Inter,system-ui,sans-serif}
  #ajModal h3{margin:0 0 12px;font:700 18px system-ui}
  #ajModal input[type=text],#ajModal select{width:100%;height:42px;padding:0 12px;font-size:16px;border:1px solid var(--line);border-radius:11px;background:var(--bg);color:var(--ink);margin:4px 0 10px}
  #ajModal label{font-size:13px;color:var(--muted);display:block}
  #ajModal .chips{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 12px}
  #ajModal .chips button{padding:9px 13px;border-radius:11px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
  #ajModal .chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}
  #ajModal .chips i{width:30px;height:30px;border-radius:50%;background:var(--c);display:inline-block;border:3px solid var(--panel);box-shadow:0 0 0 1px var(--line);cursor:pointer}
  #ajModal .chips i.on{box-shadow:0 0 0 2px var(--ink)}
  #ajModal .btns{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
  #ajModal .btns button{padding:10px 18px;border-radius:11px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:15px}
  #ajModal .btns button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  #ajModal .btns button.danger{background:#d93b4a;border-color:#d93b4a;color:#fff}
  `;

  /* küçük modal yardımcıları */
  function modal(build) {
    return new Promise(resolve => {
      let m = document.getElementById('ajModal');
      if (!m) { m = document.createElement('div'); m.id = 'ajModal'; document.body.appendChild(m); }
      m.innerHTML = '<div class="box"></div>'; const box = m.firstChild;
      const done = v => { m.classList.remove('open'); resolve(v); };
      build(box, done); m.classList.add('open');
      box.insertAdjacentHTML('afterbegin', '<span class="dgrab"></span>');
      m.onpointerdown = e => { if (e.target === m) done(null); };
      // alttan açılan pencere: üst kısımdan aşağı çekince kapanır
      let y0 = null, dy = 0;
      box.addEventListener('pointerdown', e => { if (e.target.closest('button,input,select,textarea,.flist') || e.clientY - box.getBoundingClientRect().top > 56) return; y0 = e.clientY; dy = 0; box.style.transition = 'none'; try { box.setPointerCapture(e.pointerId); } catch (_) {} });
      box.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${dy}px)`; });
      const up = () => { if (y0 == null) return; y0 = null; box.style.transition = 'transform .18s'; if (dy > 90) done(null); else box.style.transform = ''; };
      box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    });
  }
  const X_SVG = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  const askText = (title, val = '', ok = 'Tamam') => modal((box, done) => {
    box.classList.add('dlg');
    box.innerHTML = `<h3>${esc(title)}</h3><div class="dinp"><input type="text" value="${esc(val)}" autocomplete="off"><button type="button" class="dclr" aria-label="Temizle">${X_SVG}</button></div><div class="dbtns"><button type="button" class="sec" data-x>Vazgeç</button><button type="button" class="pri" data-o>${ok}</button></div>`;
    const inp = box.querySelector('input'), clr = box.querySelector('.dclr'); setTimeout(() => { inp.focus(); inp.select(); }, 50);
    const sync = () => clr.style.visibility = inp.value ? '' : 'hidden'; sync(); inp.oninput = sync;
    clr.onclick = () => { inp.value = ''; sync(); inp.focus(); };
    box.querySelector('[data-x]').onclick = () => done(null); box.querySelector('[data-o]').onclick = () => done(inp.value.trim() || null);
    inp.onkeydown = e => { if (e.key === 'Enter') done(inp.value.trim() || null); };
  });
  const TRASH_SVG = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>';
  const askConfirm = (title, text, ok = 'Sil', danger = true) => modal((box, done) => {
    box.classList.add('dlg', 'dc');
    box.innerHTML = `${danger ? `<div class="dic">${TRASH_SVG}</div>` : ''}<h3>${esc(title)}</h3>${text ? `<p class="dtx">${esc(text)}</p>` : ''}<div class="dbtns col"><button type="button" class="${danger ? 'danger' : 'pri'}" data-o>${ok}</button><button type="button" class="sec" data-x>Vazgeç</button></div>`;
    box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true);
  });
  const askFolder = (title, cur, what) => modal((box, done) => {
    // Klasöre taşı: renkli mini klasörler, içerik sayısı, şu anki yer işaretli; yeni klasör oluşturup doğrudan taşır.
    cur = cur || null;
    const rows = [];
    const walk = (parent, depth) => lib.folders.filter(f => (f.parent || null) === parent).sort((a, b) => a.name.localeCompare(b.name, 'tr')).forEach(f => { rows.push({ id: f.id, name: f.name, depth, color: f.color || COLORS[0] }); walk(f.id, depth + 1); });
    walk(null, 0);
    const mini = c => `<span class="fmini" style="--cv:${c}"><i class="t"></i><i class="b"></i><i class="p"></i><i class="f"></i></span>`;
    const check = '<svg class="ck" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const row = (r, i) => `<button type="button" class="frow${r.id === cur ? ' cur' : ''}" data-i="${i}" ${r.id === cur ? 'disabled' : ''} style="padding-left:${12 + r.depth * 18}px">${r.home ? '<span class="fhome"><svg viewBox="0 0 24 24"><path d="M4 11l8-6.5 8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-5h-5v5h-4A1.5 1.5 0 0 1 4 19z"/></svg></span>' : mini(r.color)}<span class="fn"><b>${esc(r.name)}</b><small>${r.home ? 'Klasör dışında' : subCount(r.id) + ' öğe'}</small></span>${r.id === cur ? '<em>Şu an burada</em>' + check : ''}</button>`;
    const all = [{ id: null, name: 'Kütüphane', home: true, depth: 0 }, ...rows];
    box.classList.add('fpick');
    box.innerHTML = `<div class="fh"><h3>${esc(title)}</h3>${what ? `<p>${esc(what)}</p>` : ''}</div><div class="flist">${all.map(row).join('')}</div>
      <button type="button" class="fnew" data-n><span class="pl">+</span>Yeni klasör oluştur ve taşı</button>
      <div class="dbtns" style="margin-top:12px"><button type="button" class="sec" data-x>Vazgeç</button></div>`;
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => done({ id: all[+b.dataset.i].id }));
    box.querySelector('[data-x]').onclick = () => done(null);
    box.querySelector('[data-n]').onclick = async () => { const n = await askText('Yeni klasör adı'); if (!n) return done(null); const f = { id: uid(), name: n, parent: null, color: COLORS[lib.folders.length % COLORS.length] }; lib.folders.push(f); saveLib(); done({ id: f.id }); };
  });
  const toast = msg => { let t = document.getElementById('ajToast'); if (!t) { t = document.createElement('div'); t.id = 'ajToast'; t.style.cssText = 'position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483600;background:#1d2033;color:#fff;padding:10px 18px;border-radius:99px;font:14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.3);width:max-content;max-width:min(90vw,520px);box-sizing:border-box;text-align:center;line-height:1.35'; document.body.appendChild(t); } t.textContent = msg; t.style.display = 'block'; clearTimeout(t._t); t._t = setTimeout(() => t.style.display = 'none', Math.max(3200, String(msg).length * 70)); };
  window.ajandaToast = msg => toast(msg);
  const agoText = t => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'bugün' : d === 1 ? 'dün' : d + ' gün önce'; };
  // Otomatik yedek kapalı: uzun süredir yedek alınmadıysa kütüphanede günde en fazla bir kez hatırlatılır
  function backupNudge() {
    return; // yedek artık klasöre ve Drive'a kendiliğinden alınıyor: hatırlatma gerekmez
    try {
      if (!lib.docs.length) return;
      const lb = +(raw.get('ajanda-last-backup') || 0), last = +(raw.get('ajanda-backup-nudge') || 0), now = Date.now();
      const changed = lib.docs.some(d => (d.modified || 0) > lb);
      if (!changed || now - lb < 14 * 864e5 || now - last < 864e5) return;
      raw.set('ajanda-backup-nudge', String(now));
      setTimeout(() => toast(lb ? 'Son yedeğin ' + agoText(lb) + ' · Ayarlar’dan yedekleyebilirsin' : 'Henüz yedek almadın · Ayarlar’dan yedekleyebilirsin'), 1200);
    } catch (_) {}
  }

  /* yeni 1 yıllık ajanda (planner.js) */
  async function newPlanner() {
    if (!window.ajandaPlanner) return toast('Ajanda modülü yüklenemedi');
    const o = await window.ajandaPlanner.wizard(); if (!o) return;
    const map = window.ajandaPlanner.buildMap(o), th = window.ajandaPlanner.THEMES[o.th] || window.ajandaPlanner.THEMES[0];
    const id = uid(), title = (o.name ? o.name + ' · ' : '') + 'Ajanda ' + o.y;
    lib.docs.push({ id, title, folder: ui.cwd || null, created: Date.now(), modified: Date.now(), pages: map.pages.length, color: th[1], type: 'blank', coverMode: 'preview' });
    raw.set(docKey(id, 'ajanda-pagemap-v1'), JSON.stringify(map));
    await putPdf(id, makePdf(window.ajandaPlanner.W, window.ajandaPlanner.H, 1, 'blank')); saveLib(); scheduleSync();
    openDoc(id);
  }
  async function newJournal() {
    if (!window.ajandaPlanner) return toast('Günlük modülü yüklenemedi');
    const o = await window.ajandaPlanner.jwizard(); if (!o) return;
    const map = window.ajandaPlanner.buildJournal(o), th = window.ajandaPlanner.THEMES[o.th] || window.ajandaPlanner.THEMES[0];
    const id = uid(), title = (o.name ? o.name + ' · ' : '') + 'Günlük ' + map.planner.y;
    lib.docs.push({ id, title, folder: ui.cwd || null, created: Date.now(), modified: Date.now(), pages: map.pages.length, color: th[1], type: 'blank', coverMode: 'preview' });
    raw.set(docKey(id, 'ajanda-pagemap-v1'), JSON.stringify(map));
    await putPdf(id, makePdf(window.ajandaPlanner.W, window.ajandaPlanner.H, 1, 'blank')); saveLib(); scheduleSync();
    openDoc(id);
  }
  /* ajanda/günlük kapağını sonradan düzenle: renk ve ad; ad otomatik başlıktaysa defter adı da güncellenir */
  function plannerCoverOf(id) {
    try { const m = JSON.parse(raw.get(docKey(id, 'ajanda-pagemap-v1')) || 'null'), e = m && m.planner && m.pages && m.pages[0]; return e && (e.v === 'cover' || e.v === 'jcover') ? m : null; } catch (_) { return null; }
  }
  async function editPlannerCover(id) {
    const P = window.ajandaPlanner, d = docById(id), m = plannerCoverOf(id); if (!P || !P.editCover || !d || !m) return;
    if (d.lock && !(await unlockDoc(id))) return;
    const r = await P.editCover(m); if (!r) return;
    const pl = m.planner, jr = !!(m.journal || pl.kind === 'journal'), word = (jr ? 'Günlük ' : 'Ajanda ') + pl.y;
    const auto = n => (n ? n + ' · ' : '') + word;
    if (d.title === auto(pl.name || '')) d.title = auto(r.name || '');
    pl.th = r.th; pl.name = r.name || '';
    raw.set(docKey(id, 'ajanda-pagemap-v1'), JSON.stringify(m));
    const th = P.THEMES[r.th] || P.THEMES[0]; d.color = th[1]; d.modified = Date.now();
    try { const c = document.createElement('canvas'); c.width = 600; c.height = Math.round(600 * P.H / P.W); P.render(c.getContext('2d'), m.pages[0], c.width, c.height, m);
      const b = await new Promise(res => c.toBlob(res, 'image/jpeg', .82)); if (b) { await dbPut('thumbs', id, b); const old = thumbUrls.get(id); if (old) URL.revokeObjectURL(old); thumbUrls.delete(id); } } catch (_) {}
    saveLib(); scheduleSync();
    // açık defterin kapağı değiştiyse sayfa yeniden yüklenir (kütüphane açıksa yine açılır)
    if (id === DOC) { if (!ui.root.classList.contains('open')) raw.set('ajanda-skip-lib', '1'); await new Promise(r2 => setTimeout(r2, 300)); location.reload(); return; }
    renderAll(); toast('Kapak güncellendi');
  }
  window.ajandaEditPlannerCover = id => editPlannerCover(id);
  /* hızlı not: soru sormadan kapaksız kareli not açılır, bulunulan klasöre kaydedilir */
  async function newQuickNote() {
    if (!window.ajandaBuildMap) return newNotebook();
    const title = 'Hızlı not';
    const map = window.ajandaBuildMap({ cover: false, pages: 2, t: 'grid', bg: '#fbf6ea' });
    const id = uid();
    lib.docs.push({ id, title, folder: ui.cwd || null, created: Date.now(), modified: Date.now(), pages: map.pages.length, color: '#7a2b4f', type: 'blank', coverMode: 'preview', nocover: true });
    raw.set(docKey(id, 'ajanda-pagemap-v1'), JSON.stringify(map));
    await putPdf(id, makePdf(420, 595, 1, 'blank')); saveLib(); scheduleSync();
    openDoc(id);
  }
  /* yeni defter */
  async function newNotebook() {
    if (window.ajandaWizard) {
      const w = await window.ajandaWizard({ title: 'Yeni defter' });
      if (!w) return;
      const id = uid(), map = window.ajandaBuildMap(w);
      lib.docs.push({ id, title: w.title, folder: ui.cwd || null, created: Date.now(), modified: Date.now(), pages: map.pages.length, color: w.c1, type: 'blank', coverMode: 'preview', ...(w.cover === false ? { nocover: true } : {}) });
      raw.set(docKey(id, 'ajanda-pagemap-v1'), JSON.stringify(map));
      await putPdf(id, makePdf(w.dims[0], w.dims[1], 1, 'blank')); saveLib(); scheduleSync();
      openDoc(id); return;
    }
    const st = { title: 'Yeni defter', tpl: 'lined', size: 'a5', pages: 40, color: COLORS[lib.docs.length % COLORS.length], folder: ui.cwd };
    const r = await modal((box, done) => {
      const TP = [['blank', 'Boş'], ['lined', 'Çizgili'], ['grid', 'Kareli'], ['dots', 'Noktalı'], ['cornell', 'Cornell']], SZ = [['a5', 'A5 dikey'], ['a4', 'A4 dikey'], ['a4l', 'A4 yatay']];
      const draw = () => {
        box.innerHTML = `<h3>Yeni defter</h3><label>Ad</label><input type="text" id="nn" value="${esc(st.title)}">
        <label>Sayfa düzeni</label><div class="chips">${TP.map(([k, n]) => `<button data-t="${k}" class="${st.tpl === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <label>Boyut</label><div class="chips">${SZ.map(([k, n]) => `<button data-s="${k}" class="${st.size === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <label>Sayfa sayısı</label><input type="text" inputmode="numeric" id="np" value="${st.pages}">
        <label>Kapak rengi</label><div class="chips">${COLORS.map(c => `<i data-c="${c}" style="--c:${c}" class="${st.color === c ? 'on' : ''}"></i>`).join('')}</div>
        <div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o>Oluştur</button></div>`;
        box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.title = box.querySelector('#nn').value; st.pages = box.querySelector('#np').value; st.tpl = b.dataset.t; draw(); });
        box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { st.title = box.querySelector('#nn').value; st.pages = box.querySelector('#np').value; st.size = b.dataset.s; draw(); });
        box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.title = box.querySelector('#nn').value; st.pages = box.querySelector('#np').value; st.color = b.dataset.c; draw(); });
        box.querySelector('[data-x]').onclick = () => done(null);
        box.querySelector('[data-o]').onclick = () => { st.title = box.querySelector('#nn').value.trim() || 'Yeni defter'; st.pages = Math.max(1, Math.min(300, parseInt(box.querySelector('#np').value, 10) || 1)); done(st); };
      };
      draw();
    });
    if (!r) return;
    const dims = { a5: [420, 595], a4: [595, 842], a4l: [842, 595] }[r.size];
    const id = uid();
    lib.docs.push({ id, title: r.title, folder: r.folder || null, created: Date.now(), modified: Date.now(), pages: r.pages, color: r.color, type: 'blank', coverMode: 'color' });
    await putPdf(id, makePdf(dims[0], dims[1], r.pages, r.tpl)); saveLib(); scheduleSync();
    openDoc(id);
  }

  /* belge / klasör işlemleri */
  function bootCover(t, c) {
    try { const cs = getComputedStyle(document.body), v = k => (cs.getPropertyValue(k) || '').trim(); sessionStorage.setItem('ajanda-boot', JSON.stringify({ t: t || '', c: c || '#4f46e5', bg: v('--bg') || cs.backgroundColor || '#e9edf6', ink: v('--ink') || '#1d2033', ac: v('--accent') || '#5b4be0' })); } catch (_) {}
    if (window.ajandaBootShow) window.ajandaBootShow();
  }
  /* ---------- Şifreli defter ---------- */
  const UNL = id => 'aj-unl-' + id;
  async function pinHash(pin, salt) {
    const txt = 'efnotes:' + salt + ':' + pin;
    try { if (crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } } catch (_) {}
    let h = 2166136261; for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
  }
  function askPin(title, sub) {
    return modal((box, done) => {
      let v = '';
      box.classList.add('pinbox');
      box.innerHTML = `<div class="pin-ic">${MI('lock')}</div><h3>${esc(title)}</h3><p class="pin-sub">${esc(sub || '')}</p><div class="pin-dots">${'<i></i>'.repeat(4)}</div>
        <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" data-x class="lt">Vazgeç</button><button type="button" data-n="0">0</button><button type="button" data-b class="lt">⌫</button></div>`;
      const dots = box.querySelectorAll('.pin-dots i');
      const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < v.length));
      box.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { if (v.length >= 4) return; v += b.dataset.n; paint(); if (v.length === 4) setTimeout(() => done(v), 120); });
      box.querySelector('[data-b]').onclick = () => { v = v.slice(0, -1); paint(); };
      box.querySelector('[data-x]').onclick = () => done(null);
      box._shake = () => { v = ''; paint(); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); };
    });
  }
  async function unlockDoc(id) {
    const d = docById(id); if (!d || !d.lock || !d.lock.h) return true;
    try { if (sessionStorage.getItem(UNL(id))) return true; } catch (_) {}
    let sub = esc(d.title) ? d.title : '';
    for (let tries = 0; tries < 8; tries++) {
      if (tries >= 5) { toast('Çok fazla hatalı deneme. 30 saniye sonra tekrar dene.'); return false; }
      const pin = await askPin('Şifreyi gir', tries ? 'Şifre yanlış, tekrar dene' : sub);
      if (pin == null) return false;
      if (await pinHash(pin, d.lock.s) === d.lock.h) { try { sessionStorage.setItem(UNL(id), '1'); } catch (_) {} return true; }
    }
    return false;
  }
  async function setPin(id) {
    const d = docById(id); if (!d) return;
    if (d.lock && !(await unlockDoc(id))) return;
    const a = await askPin(d.lock ? 'Yeni şifre' : 'Şifre belirle', '4 haneli bir şifre seç'); if (a == null) return;
    const b = await askPin('Şifreyi tekrar gir', 'Onaylamak için aynı şifreyi gir'); if (b == null) return;
    if (a !== b) { toast('Şifreler aynı değil, tekrar dene'); return; }
    const salt = Math.random().toString(36).slice(2, 10);
    d.lock = { s: salt, h: await pinHash(a, salt) }; saveLib(); renderAll();
    toast('Defter şifrelendi. Şifreyi unutursan defter açılamaz.');
  }
  async function removePin(id) {
    const d = docById(id); if (!d || !d.lock) return;
    try { sessionStorage.removeItem(UNL(id)); } catch (_) {}
    if (!(await unlockDoc(id))) return;
    delete d.lock; saveLib(); renderAll(); toast('Şifre kaldırıldı');
  }
  function relockAll() { try { Object.keys(sessionStorage).forEach(k => { if (k.startsWith('aj-unl-')) sessionStorage.removeItem(k); }); } catch (_) {} }

  async function openDoc(id) {
    if (!(await unlockDoc(id))) return;
    if (id === DOC) { const d0 = docById(id); if (d0) { d0.opened = Date.now(); saveLib(); } closeLib(); return; }
    const d = docById(id); if (d) { d.opened = Date.now(); saveLib(); } bootCover(d && d.title, d && d.color);
    ui.root.classList.remove('open'); document.body.classList.remove('aj-lib-open');
    try { if (window.ajandaFlushSave) window.ajandaFlushSave(); } catch (_) {}
    await new Promise(r => setTimeout(r, 350)); // bekleyen otomatik kayıtlar tamamlansın
    // yazılar IndexedDB'ye işlensin (büyük defterde 3 sn yetmeyebiliyordu; takılırsa 8 sn sonra kurtarma günlüğüne güvenilir)
    try { await Promise.race([INK.flush(), new Promise(r => setTimeout(r, 8000))]); } catch (_) {}
    raw.set(ACTIVE, id); raw.set('ajanda-skip-lib', '1'); location.reload();
  }
  async function renameDoc(id) { const d = docById(id), n = await askText('Defter adı', d.title); if (n) { d.title = n; d.modified = Date.now(); saveLib(); scheduleSync(); renderAll(); } }
  async function moveDoc(id) { const d = docById(id), r = await askFolder('Klasöre taşı', d.folder, d.title); if (r) { d.folder = r.id; saveLib(); scheduleSync(); renderAll(); const f = r.id && folderById(r.id); toast(f ? '“' + f.name + '” klasörüne taşındı' : 'Kütüphaneye taşındı'); } }
  async function dupDoc(id) {
    if (!(await unlockDoc(id))) return;
    try { await INK.ready; } catch (_) {}
    const d = docById(id), nid = uid(), c = { ...d, id: nid, title: d.title + ' kopyası', created: Date.now(), modified: Date.now(), fav: false }; delete c.syncedAt; delete c.syncRel; delete c.syncPdf;
    for (const k of NS_KEYS) { const key = docKey(id, k), v = INK.isInk(key) ? await INK.read(key) : raw.get(key); if (v != null) raw.set(docKey(nid, k), v); }
    const pdf = await getPdf(id); if (pdf) await dbPut('pdfs', nid, pdf);
    lib.docs.push(c); saveLib(); scheduleSync(); renderAll(); toast('Kopya oluşturuldu');
  }
  async function deleteDoc(id, quiet) {
    const d = docById(id); if (!d) return;
    if (id === 'default') return;
    if (!quiet && !(await askConfirm(`“${d.title}” silinsin mi?`, `Defterdeki tüm sayfalar ve yazılar bu cihazdan kalıcı olarak silinir.${sync.handle ? ' Bağlı klasördeki dosyalar da silinir.' : ''} Bu işlem geri alınamaz.`))) return;
    if (sync.handle && d.syncRel) { try { const parts = d.syncRel.split('/'), nm = parts.pop(); let od = sync.handle; for (const p of parts) od = await od.getDirectoryHandle(p); await od.removeEntry(nm + '.ajanda').catch(() => {}); await od.removeEntry(nm + '.pdf').catch(() => {}); } catch (_) {} }
    try { await INK.ready; } catch (_) {}
    for (const k of NS_KEYS) raw.del(docKey(id, k));
    await dbDel('pdfs', id); await dbDel('thumbs', id); thumbUrls.delete(id);
    lib.docs = lib.docs.filter(x => x.id !== id); saveLib();
    if (id === DOC) { raw.set(ACTIVE, 'default'); location.reload(); return; }
    if (ui.sel === id) ui.sel = null; renderAll();
  }
  async function exportPdfDoc(id) {
    if (!(await unlockDoc(id))) return;
    if (id === DOC && window.ajandaExportPdf) { closeLib(); return window.ajandaExportPdf(); }
    toast('Önce defteri aç, sonra üstteki dışa aktar düğmesine bas'); openDoc(id);
  }
  async function newFolder() { const n = await askText('Yeni klasör adı'); if (!n) return; lib.folders.push({ id: uid(), name: n, parent: ui.cwd || null, color: COLORS[lib.folders.length % COLORS.length] }); saveLib(); scheduleSync(); renderAll(); }
  async function renameFolder(id) { const f = folderById(id), n = await askText('Klasör adı', f.name); if (n) { f.name = n; saveLib(); lib.docs.forEach(d => { delete d.syncedAt; }); scheduleSync(); renderAll(); } }
  async function deleteFolder(id) {
    const f = folderById(id);
    if (!(await askConfirm(`“${f.name}” klasörü silinsin mi?`, 'Yalnızca klasör silinir; içindeki defterler üst klasöre taşınır, silinmez.'))) return;
    lib.docs.forEach(d => { if (d.folder === id) d.folder = f.parent || null; });
    lib.folders.forEach(x => { if (x.parent === id) x.parent = f.parent || null; });
    lib.folders = lib.folders.filter(x => x.id !== id); if (ui.cwd === id) ui.cwd = f.parent || null; lib.docs.forEach(d => { delete d.syncedAt; }); saveLib(); renderAll();
  }

  /* menü */
  function showMenu(anchor, items, evt) {
    closeMenu();
    const m = document.createElement('div'); m.className = 'menu'; m.id = 'ajMenu';
    for (const it of items) {
      if (it === '-') { m.appendChild(document.createElement('hr')); continue; }
      if (it.label && !it.fn && !it.html) { const l = document.createElement('div'); l.className = 'lbl'; l.textContent = it.label; m.appendChild(l); continue; }
      if (it.html) { const d = document.createElement('div'); d.innerHTML = it.html; if (it.bind) it.bind(d); m.appendChild(d); continue; }
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${it.label}</span>`; if (it.chk != null) b.className = 'chk' + (it.chk ? ' on' : '');
      b.onclick = e => { e.stopPropagation(); if (!it.keep) closeMenu(); it.fn(); }; m.appendChild(b);
    }
    ui.root.appendChild(m);
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    let x = Math.min(innerWidth - mw - 8, Math.max(8, r.right - mw)), y = r.bottom + 4; if (y + mh > innerHeight - 8) y = Math.max(8, r.top - mh - 4);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  // Menü açıkken dışarı dokunmak yalnızca menüyü kapatır: aynı dokunuş alttaki karta/butona geçip defteri açmaz.
  const outside = e => { const m = document.getElementById('ajMenu'); if (m && !m.contains(e.target)) { closeMenu(); eatClick(); } };
  function eatClick() {
    const k = ev => { ev.stopPropagation(); ev.preventDefault(); }, off = () => document.removeEventListener('click', k, true);
    document.addEventListener('click', k, true);
    document.addEventListener('pointerup', () => setTimeout(off, 450), { capture: true, once: true });
    setTimeout(off, 4000);
  }
  function closeMenu() { document.getElementById('ajMenu')?.remove(); document.removeEventListener('pointerdown', outside, true); }
  const docMenu = (btn, id) => { const d = docById(id); showMenu(btn, [
    { label: TJ('ac') + 'Aç', fn: () => openDoc(id) }, { label: TJ('ad') + 'Yeniden adlandır', fn: () => renameDoc(id) }, { label: TJ('tasi') + (d.folder ? 'Başka klasöre taşı' : 'Klasöre taşı'), fn: () => moveDoc(id) },
    ...(d.folder ? [{ label: TJ('cikar') + 'Klasörden çıkar', fn: () => { const f = folderById(d.folder); d.folder = (f && f.parent) || null; saveLib(); scheduleSync(); renderAll(); toast((f ? '“' + f.name + '” klasöründen ' : '') + 'çıkarıldı'); } }] : []),
    { label: TJ('fav') + (d.fav ? 'Favoriden çıkar' : 'Favori yap'), fn: () => { d.fav = !d.fav; saveLib(); renderAll(); } },
    ...(plannerCoverOf(id) ? [{ label: TJ('kapak') + 'Kapağı düzenle', fn: () => editPlannerCover(id) }] : raw.get(docKey(id, 'ajanda-pagemap-v1')) && String(raw.get(docKey(id, 'ajanda-pagemap-v1'))).includes('"cover":{') ? [{ label: TJ('kapak') + 'Kapağı düzenle', fn: () => window.ajandaEditCover && window.ajandaEditCover(id) }] : []),
    ...(d.lock ? [{ label: TJ('kilit') + 'Şifreyi değiştir', fn: () => setPin(id) }, { label: TJ('kilitac') + 'Şifreyi kaldır', fn: () => removePin(id) }] : [{ label: TJ('kilit') + 'Şifre koy', fn: () => setPin(id) }]),
    '-', { label: TJ('kopya') + 'Kopyala', fn: () => dupDoc(id) }, { label: TJ('pdfout') + 'PDF olarak dışa aktar', fn: () => exportPdfDoc(id) },
    '-', { label: TJ('sil') + RED('Sil'), fn: () => deleteDoc(id) }]); };
  const folderMenu = (btn, id) => { showMenu(btn, [{ label: TJ('ac') + 'Aç', fn: () => { ui.cwd = id; ui.sel = null; renderAll(); } }, { label: TJ('ad') + 'Yeniden adlandır', fn: () => renameFolder(id) },
    { label: TJ('renk') + 'Renk', fn: () => pickColor(id, true) }, '-', { label: TJ('sil') + RED('Sil'), fn: () => deleteFolder(id) }]); };
  function pickColor(id, isFolder) {
    modal((box, done) => { box.innerHTML = `<h3>Renk seç</h3><div class="chips">${COLORS.map(c => `<i data-c="${c}" style="--c:${c}"></i>`).join('')}</div><div class="btns"><button data-x>Kapat</button></div>`;
      box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { (isFolder ? folderById(id) : docById(id)).color = b.dataset.c; saveLib(); renderAll(); done(1); }); box.querySelector('[data-x]').onclick = () => done(null); });
  }

  /* listeleme */
  function items() {
    const q = ui.q.trim().toLocaleLowerCase('tr'), p = P();
    let docs = lib.docs.filter(d => q ? d.title.toLocaleLowerCase('tr').includes(q) : (d.folder || null) === (ui.cwd || null));
    let folders = q ? lib.folders.filter(f => f.name.toLocaleLowerCase('tr').includes(q)) : lib.folders.filter(f => (f.parent || null) === (ui.cwd || null));
    if (ui.filter === 'fav') { docs = lib.docs.filter(d => d.fav && (!q || d.title.toLocaleLowerCase('tr').includes(q))); folders = []; }
    else if (ui.filter === 'folders') docs = [];
    const key = { name: d => (d.title || d.name || '').toLocaleLowerCase('tr'), modified: d => d.modified || 0, created: d => d.created || 0, pages: d => d.pages || 0, type: d => d.type || '' }[p.sort] || (d => d.modified);
    const cmp = (a, b) => { const x = key(a), y = key(b); const r = typeof x === 'string' ? x.localeCompare(y, 'tr') : x - y; return r * (p.dir || 1); };
    docs.sort((a, b) => ((b.fav ? 1 : 0) - (a.fav ? 1 : 0)) || cmp(a, b));
    folders.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return { docs, folders };
  }
  const subCount = id => lib.docs.filter(d => d.folder === id).length + lib.folders.filter(f => f.parent === id).length;
  const detail = d => [P().dates ? fmtDate(d.modified) : '', P().pages && d.pages ? d.pages + ' sf.' : '', P().where && d.folder ? '' + (folderById(d.folder)?.name || '') : ''].filter(Boolean).join(' · ');
  const coverHtml = (d, th) => {
    const useColor = d.coverMode === 'color' || !th;   // kapaklarda hep sayfa önizlemesi
    // kapaksız defter: ilk kağıt sayfası + solda defter renginde ince şerit
    return `<div class="cover${d.nocover ? ' nocv' : ''}" style="--cv:${d.color || COLORS[0]}">${useColor ? '' : `<img src="${th}" alt="">`}<span class="spine"></span>${d.fav ? '<span class="fav"><svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/></svg></span>' : ''}</div>`;
  };
  const folderCard = f => `<div class="card folder" data-folder="${f.id}"><div class="cover fa" style="--cv:${f.color || COLORS[0]}"><i class="tab"></i><i class="bk"></i><i class="p1"></i><i class="p2"></i><i class="fr"><em>${subCount(f.id)}</em></i></div><div class="meta${P().pages ? '' : ' one'}"><b><span>${esc(f.name)}</span></b>${P().pages ? `<small>${subCount(f.id)} öğe</small>` : ''}${mdots('f', f.id)}</div></div>`;
  const mdots = (kind, id) => `<button class="mdots" data-menu="${kind}" data-id="${id}" aria-label="Seçenekler"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>`;
  async function docCard(d) { const th = await thumbUrl(d.id); return `<div class="card" data-doc="${d.id}">${coverHtml(d, th)}<div class="meta${detail(d) ? '' : ' one'}"><b>${d.lock ? '<svg class="lk" viewBox="0 0 24 24" aria-label="Şifreli"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2"/><path d="M8.5 10.5V8.2a3.5 3.5 0 0 1 7 0v2.3"/></svg>' : ''}<span>${esc(d.title)}</span></b>${detail(d) ? `<small>${esc(detail(d))}</small>` : ''}${mdots('d', d.id)}</div></div>`; }
  async function miniOf(d) { const th = await thumbUrl(d.id); return `<span class="mini" style="--cv:${d.color}">${th && d.coverMode !== 'color' ? `<img src="${th}" alt="">` : ''}</span>`; }

  // boş kütüphane / boş klasör: karşılama ve tek dokunuşla başlama
  function welcomeHtml() {
    const first = !ui.cwd && !lib.docs.length, y = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear();
    const row = (k, ic, t, sub) => `<button type="button" class="wq" data-qs="${k}">${ic}<span><b>${t}</b><small>${sub}</small></span><em>›</em></button>`;
    return `<div class="welc">${first ? `<div class="wil"><i class="w1"><b>${String(y).slice(0, 2)}<br>${String(y).slice(2)}</b></i><i class="w2"></i><i class="w3"></i></div><h2>Hoş geldin!</h2><p>İlk defterini oluşturarak başla.</p>` : '<h2 class="sm">Bu klasör boş</h2><p>Buraya yeni bir defter ekle.</p>'}
      <div class="wqs">${row('hizli', TI('hizli', '#d6f0e6', '#1f7a58'), 'Hızlı not', 'Hemen yazmaya başla')}${row('ajanda', TI('ajanda', '#f6d7e2', '#8a2a52'), 'Ajanda', y + ' yılı, hazır sayfalar')}${row('gunluk', TI('gunluk', '#d9e5f6', '#2f4f86'), 'Günlük', 'Her gün için bir sayfa')}${row('defter', TI('defter', '#fbe7bf', '#8a5a10'), 'Not defteri', 'Kapak ve kâğıt seç')}</div>
      <button type="button" class="wpdf" data-qs="pdf">${TI('pdf', '#ebe6f5', '#5e4590')}PDF içe aktar</button></div>`;
  }
  async function renderBody() {
    const body = ui.root.querySelector('.body'), { docs, folders } = items(), v = P().view;
    body.style.padding = (v === 'column' || v === 'gallery') ? '6px 16px 6px' : '';
    const welc = !docs.length && !folders.length && !ui.q && ui.filter === 'all'; ui.root.classList.toggle('welc-on', welc);
    if (welc) { body.innerHTML = welcomeHtml(); return; }
    if (!docs.length && !folders.length) { body.innerHTML = `<div class="empty">${ui.q ? 'Sonuç yok' : ui.filter === 'fav' ? 'Henüz favori defter yok' : ui.filter === 'folders' ? 'Henüz klasör yok' : 'Henüz defter yok'}</div>`; return; }
    let h = '';
    if (v === 'grid') {
      const cards = await Promise.all(docs.map(docCard));
      h = `<div class="cards" style="--cs:${P().size}px">${folders.map(folderCard).join('')}${cards.join('')}</div>`;
    } else if (v === 'list') {
      const arrow = k => P().sort === k ? (P().dir > 0 ? ' ▲' : ' ▼') : '';
      const rows = [];
      for (const f of folders) rows.push(`<tr class="row" data-folder="${f.id}"><td class="nm"><span class="mini f" style="--cv:${f.color}">${ICON.folder}</span>${esc(f.name)}</td><td>—</td><td>${subCount(f.id)} öğe</td><td>Klasör</td><td><button class="ib" data-menu="f" data-id="${f.id}">${ICON.more}</button></td></tr>`);
      for (const d of docs) rows.push(`<tr class="row" data-doc="${d.id}"><td class="nm">${await miniOf(d)}${d.fav ? '★ ' : ''}${esc(d.title)}</td><td>${fmtDate(d.modified)}</td><td>${d.pages || '—'}</td><td>${d.type === 'blank' ? 'Defter' : 'PDF'}</td><td><button class="ib" data-menu="d" data-id="${d.id}">${ICON.more}</button></td></tr>`);
      h = `<table style="--rp:${P().dense ? 5 : 11}px"><thead><tr><th data-sort="name">Ad${arrow('name')}</th><th data-sort="modified">Değiştirilme${arrow('modified')}</th><th data-sort="pages">Sayfa${arrow('pages')}</th><th data-sort="type">Tür${arrow('type')}</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    } else if (v === 'gallery') {
      const all = docs; if (!ui.sel || !all.find(d => d.id === ui.sel)) ui.sel = all[0]?.id;
      const cur = docById(ui.sel);
      const strip = await Promise.all(all.map(async d => `<div class="card ${d.id === ui.sel ? 'on' : ''}" data-pick="${d.id}">${coverHtml(d, await thumbUrl(d.id))}</div>`));
      h = `<div class="gal">${folders.length ? `<div class="strip">${folders.map(f => `<div class="card folder" data-folder="${f.id}" style="width:92px;flex:0 0 auto"><div class="cover" style="aspect-ratio:1"><span class="fi" style="--cv:${f.color}">${ICON.folder}</span></div><div class="meta"><b style="font-size:12px">${esc(f.name)}</b></div></div>`).join('')}</div>` : ''}
      ${cur ? `<div class="big">${coverHtml(cur, await thumbUrl(cur.id))}<div class="info"><h3>${esc(cur.title)}</h3><p>Son değişiklik: ${new Date(cur.modified).toLocaleString('tr-TR')}</p><p>${cur.pages ? cur.pages + ' sayfa · ' : ''}${cur.type === 'blank' ? 'Defter' : 'PDF belgesi'}${cur.folder ? ' · 📁 ' + esc(folderById(cur.folder)?.name || '') : ''}</p><div class="acts"><button class="pri" data-open="${cur.id}">Aç</button><button data-menu="d" data-id="${cur.id}">Daha fazla…</button></div></div></div>` : ''}
      <div class="strip">${strip.join('')}</div></div>`;
    } else if (v === 'time') {
      const now = new Date(), sod = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), day = 864e5;
      const bucket = t => t >= sod ? 'Bugün' : t >= sod - day ? 'Dün' : t >= sod - 6 * day ? 'Bu hafta' : t >= sod - 29 * day ? 'Bu ay' : new Date(t).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
      const sorted = [...lib.docs.filter(d => !ui.q || d.title.toLocaleLowerCase('tr').includes(ui.q.toLocaleLowerCase('tr')))].sort((a, b) => b.modified - a.modified);
      const groups = []; for (const d of sorted) { const b = bucket(d.modified); let g = groups.find(x => x.b === b); if (!g) groups.push(g = { b, l: [] }); g.l.push(d); }
      let inner = ''; for (const g of groups) { inner += `<h4>${g.b}</h4>`; for (const d of g.l) inner += `<div class="ev" data-doc="${d.id}">${await miniOf(d)}<div class="t"><b>${d.fav ? '★ ' : ''}${esc(d.title)}</b><small>${fmtDate(d.modified)}${d.pages ? ' · ' + d.pages + ' sayfa' : ''}${d.folder ? ' · 📁 ' + esc(folderById(d.folder)?.name || '') : ''}</small></div><button class="ib" data-menu="d" data-id="${d.id}">${ICON.more}</button></div>`; }
      h = `<div class="tl">${inner}</div>`;
    } else if (v === 'column') {
      // yol: kökten ui.cwd'ye kadar sütunlar
      const chain = [null, ...folderPath(ui.cwd).map(f => f.id)]; let html = '';
      for (let i = 0; i < chain.length; i++) {
        const pid = chain[i], next = chain[i + 1];
        const fs = lib.folders.filter(f => (f.parent || null) === pid).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
        const ds = lib.docs.filter(d => (d.folder || null) === pid).sort((a, b) => b.modified - a.modified);
        let col = ''; for (const f of fs) col += `<div class="it ${f.id === next ? 'sel' : ''}" data-folder="${f.id}"><span class="mini f" style="--cv:${f.color}">${ICON.folder}</span><span>${esc(f.name)}</span><i>›</i></div>`;
        for (const d of ds) col += `<div class="it ${d.id === ui.sel && i === chain.length - 1 ? 'sel' : ''}" data-pick="${d.id}">${await miniOf(d)}<span>${d.fav ? '★ ' : ''}${esc(d.title)}</span></div>`;
        html += `<div class="col">${col || '<div class="empty" style="padding:30px 10px">Boş</div>'}</div>`;
      }
      const cur = docById(ui.sel);
      if (cur && (cur.folder || null) === (ui.cwd || null)) html += `<div class="pv">${coverHtml(cur, await thumbUrl(cur.id))}<b style="font-size:18px">${esc(cur.title)}</b><small style="color:var(--muted)">${new Date(cur.modified).toLocaleString('tr-TR')}${cur.pages ? ' · ' + cur.pages + ' sayfa' : ''}</small><div class="acts"><button class="pri" data-open="${cur.id}">Aç</button><button data-menu="d" data-id="${cur.id}">Daha fazla…</button></div></div>`;
      h = `<div class="cols">${html}</div>`;
    }
    body.innerHTML = (await heroHtml()) + h;
    wireHero(body);
  }
  /* ---------- vitrin: son açılan defterler büyük kapakla ---------- */
  const lastPage = id => { const n = parseInt(raw.get(docKey(id, 'ajanda-lastpage-v1')) || '0', 10); return id === DOC && typeof current !== 'undefined' && current > 0 ? current : (n > 0 ? n : 1); };
  const ago = t => { const d = Math.floor((Date.now() - t) / 864e5), td = new Date().toDateString() === new Date(t).toDateString(); return td ? 'bugün düzenlendi' : d < 2 ? 'dün düzenlendi' : d < 7 ? d + ' gün önce' : new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }); };
  async function heroHtml() {
    return '';   // vitrin kaldırıldı: sıralama/görünüm başlıkta, filtreler çiplerde
    const sech = t => `<div class="lb-sech"><b>${t}</b><button class="cb sm" data-act="sort" title="Sırala" aria-label="Sırala">${MI('sort')}</button></div>`;
    if (ui.cwd || ui.q.trim() || ui.selMode) return sech(ui.q.trim() ? 'Arama sonuçları' : ui.cwd ? esc(folderById(ui.cwd)?.name || 'Klasör') : 'Tüm defterler');
    const list = [...lib.docs].sort((a, b) => (b.opened || b.modified || 0) - (a.opened || a.modified || 0)).slice(0, 8);
    if (!list.length) return '';
    const slides = await Promise.all(list.map(async (d, i) => `<div class="hs${i === 0 ? ' on' : ''}" data-hs="${i}" data-id="${d.id}">${coverHtml(d, await thumbUrl(d.id))}</div>`));
    ui.heroList = list;
    return `<section class="hero"><div class="trk">${slides.join('')}</div>
      ${list.length > 1 ? `<div class="hdots">${list.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      <div class="hinfo"><b class="ht"></b><small class="hm"></small></div>
      <button type="button" class="hgo"><svg viewBox="0 0 24 24"><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13"/></svg>Devam et</button></section>
      ${sech('Tüm defterler')}`;
  }
  function wireHero(body) {
    const tr = body.querySelector('.hero .trk'); if (!tr) return;
    const list = ui.heroList || [], dots = [...body.querySelectorAll('.hdots i')], sl = [...tr.children];
    let cur = -1;
    const set = i => {
      if (i === cur || !list[i]) return; cur = i; const d = list[i];
      sl.forEach((x, k) => x.classList.toggle('on', k === i)); dots.forEach((x, k) => x.classList.toggle('on', k === i));
      body.querySelector('.hero .ht').textContent = d.title;
      body.querySelector('.hero .hm').textContent = 'Sayfa ' + lastPage(d.id) + (d.pages ? ' / ' + d.pages : '') + ' · ' + ago(d.modified || Date.now());
      body.querySelector('.hero .hgo').onclick = () => openDoc(d.id);
    };
    const pick = () => { const r = tr.getBoundingClientRect(), cx = r.left + r.width / 2; let best = 0, bd = 1e9; sl.forEach((x, k) => { const q = x.getBoundingClientRect(), dd = Math.abs(q.left + q.width / 2 - cx); if (dd < bd) { bd = dd; best = k; } }); set(best); };
    tr.addEventListener('scroll', () => requestAnimationFrame(pick), { passive: true });
    set(0);
  }
  function syncLabel() {
    return '';
    if (!fsSupported) return '';
    if (false) return `<span>Klasöre otomatik kayıt bu tarayıcıda desteklenmiyor (iPhone/iPad Safari). Defterleri <b>⋯ → Dışa aktar</b> ile Dosyalar uygulamasına kaydedebilirsin.</span>`;
    if (!sync.handle) return `<span>Notlarını kendi klasörüne dosya olarak kaydedebilirsin.</span><button data-act="pickdir">Klasör bağla</button>`;
    const when = sync.last ? ' · son kayıt ' + fmtDate(sync.last) : '';
    if (sync.state === 'needperm') return `<span><b>${esc(sync.handle.name)}</b> klasörü bağlı — erişim izni gerekiyor</span><button data-act="perm">İzni ver</button><button data-act="unlink">Bağlantıyı kaldır</button>`;
    return `<span><b>${esc(sync.handle.name)}</b> klasörüne kaydediliyor${when}${sync.msg ? ' · ' + esc(sync.msg) : ''}</span><button data-act="syncnow">Şimdi kaydet</button><button data-act="scan">Klasörden yenile</button><button data-act="unlink">Bağlantıyı kaldır</button>`;
  }
  async function renderAll() {
    if (!ui.root) return;
    const p = P();
    ui.root.style.setProperty('--cs', p.size + 'px');


    const crumbs = [{ id: null, name: 'Kütüphane' }, ...folderPath(ui.cwd).map(f => ({ id: f.id, name: f.name }))];
    ui.root.querySelector('.crumbs').style.display = ui.cwd ? '' : 'none';
    ui.root.querySelector('.crumbs').innerHTML = crumbs.map((c, i) => `<button data-go="${c.id ?? ''}">${esc(c.name)}</button>${i < crumbs.length - 1 ? '<span>›</span>' : ''}`).join('');
    ui.root.querySelector('.sync').innerHTML = `<div id="ajLibSync" style="display:contents">${syncLabel()}</div>`;
    ui.root.querySelectorAll('.lb-chips [data-filter]').forEach(b => b.classList.toggle('on', b.dataset.filter === (ui.filter || 'all')));
    await renderBody(); markPicked();
  }
  /* ☰ menüsü: Tümü / Favoriler / Klasörler, klasör listesi, bulut yedeği ve ayarlar */
  const DSVG = {
    all: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="7.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="7.5" rx="1.6"/><rect x="4" y="14.5" width="6.5" height="5.5" rx="1.6"/><rect x="13.5" y="14.5" width="6.5" height="5.5" rx="1.6"/></svg>',
    fav: '<svg viewBox="0 0 24 24"><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z"/></svg>',
    fold: '<svg viewBox="0 0 24 24"><path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };
  const DT = (svg, bg, fg) => `<span class="ajti sm" style="background:${bg};color:${fg}">${svg}</span>`;
  function drawerHtml() {
    const f = ui.cwd ? '' : (ui.filter || 'all');
    const row = (k, ic, name, n) => `<button type="button" class="it${f === k ? ' on' : ''}" data-dfilter="${k}">${ic}<span class="nm">${name}</span><span class="n">${n}</span></button>`;
    const top = lib.folders.filter(x => !x.parent).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return `<div class="dh"><b>EFnotes</b></div>
      ${row('all', DT(DSVG.all, '#d9e5f6', '#2f4f86'), 'Tümü', lib.docs.length)}${row('fav', DT(DSVG.fav, '#fdf0c4', '#9a6a00'), 'Favoriler', lib.docs.filter(d => d.fav).length)}${row('folders', DT(DSVG.fold, '#d9efd4', '#3b7a36'), 'Klasörler', lib.folders.length)}
      ${top.length ? `<hr><div class="sm">KLASÖRLER</div>${top.map(x => `<button type="button" class="it fd${ui.cwd === x.id ? ' on' : ''}" data-dfold="${x.id}">${DT(DSVG.fold, `color-mix(in srgb,${x.color || COLORS[0]} 18%,#fff)`, x.color || COLORS[0])}<span class="nm">${esc(x.name)}</span><span class="n">${subCount(x.id)}</span></button>`).join('')}` : ''}
      <hr><button type="button" class="it ajcloud" data-act="cloud">${DT(DSVG.cloud, '#d6eef2', '#1f6f80')}<span class="nm">Bulut yedeği</span><i class="cdot"></i></button><button type="button" class="it" data-act="settings">${DT(DSVG.gear, '#ebe6f5', '#5e4590')}<span class="nm">Ayarlar</span></button>`;
  }
  function openDrawer() { closeMenu(); const d = ui.root.querySelector('.lb-drw'); d.innerHTML = drawerHtml(); ui.root.classList.add('drw-open'); ui.drw = true; }
  function closeDrawer() { if (!ui.root) return; ui.root.classList.remove('drw-open'); ui.drw = false; }
  function markPicked() {
    ui.root.querySelectorAll('[data-doc],[data-open]').forEach(e => e.classList.toggle('picked', !!(ui.picked && ui.picked.has(e.dataset.doc || e.dataset.open))));
    const bar = ui.root.querySelector('.selbar'); bar.style.display = ui.selMode ? 'flex' : 'none'; ui.root.classList.toggle('selm', !!ui.selMode);
    bar.querySelector('.cnt').textContent = (ui.picked ? ui.picked.size : 0) + ' seçili';
    bar.querySelectorAll('[data-act=selDel],[data-act=selMove]').forEach(b => b.disabled = !(ui.picked && ui.picked.size));
  }
  async function delPicked() {
    const ids = [...ui.picked]; if (!ids.length) return;
    if (!(await askConfirm(ids.length + ' defter silinsin mi?', 'Seçili defterlerdeki tüm sayfalar ve yazılar kalıcı olarak silinir. Bu işlem geri alınamaz.'))) return;
    for (const id of ids) { try { await deleteDoc(id, true); } catch (_) {} }
    ui.selMode = false; ui.picked = new Set(); renderAll();
  }
  async function movePicked() {
    const ids = [...ui.picked]; if (!ids.length) return; const r = await askFolder('Klasöre taşı', ui.cwd); if (!r) return;
    ids.forEach(id => { const d = docById(id); if (d) d.folder = r.id; }); saveLib(); scheduleSync(); ui.selMode = false; ui.picked = new Set(); renderAll();
  }
  function mainMenu(btn) {
    const p = P(), vi = s => s.replace('<svg ', '<svg class="mi" '), set = (k, v) => { p[k] = v; saveLib(); renderAll(); };
    if (p.view !== 'grid' && p.view !== 'list') p.view = 'grid';
    showMenu(btn, [{ label: vi(ICON.check).replace('class="mi"', 'class="mi" style="color:#2f5fb0"') + (ui.selMode ? 'Seçimi bitir' : 'Ögeleri seç'), fn: () => { ui.selMode = !ui.selMode; ui.picked = new Set(); renderAll(); } }, '-',
      ...['grid', 'list'].map(k => ({ label: vi(ICON[k]) + (k === 'grid' ? 'Izgara' : 'Liste'), chk: p.view === k, fn: () => set('view', k) })), '-',
      ...SORTS.filter(s => s[0] !== 'pages').map(([k, n]) => ({ label: (p.sort === k ? (p.dir < 0 ? MI('down') : MI('up')) : '<span class="mi" style="margin-right:11px"></span>') + n, chk: p.sort === k, fn: () => { if (p.sort === k) set('dir', -p.dir); else { p.sort = k; p.dir = k === 'name' ? 1 : -1; saveLib(); renderAll(); } } }))]);
  }
  function optionsMenu(btn) {
    const p = P(), set = (k, v) => { p[k] = v; saveLib(); renderAll(); };
    const sortItems = [['modified', 'Değiştirilme tarihi'], ['created', 'Oluşturulma tarihi'], ['name', 'Ad'], ['pages', 'Sayfa sayısı'], ['type', 'Tür']].map(([k, n]) => ({ label: n, chk: p.sort === k, keep: false, fn: () => set('sort', k) }));
    showMenu(btn, [{ label: 'Sırala' }, ...sortItems, { label: (p.dir < 0 ? MI('down') : MI('up')) + (p.dir < 0 ? 'Yeniden eskiye / Z→A' : 'Eskiden yeniye / A→Z'), fn: () => set('dir', -p.dir) }, '-', { label: 'Görünüm özellikleri' },
      { label: 'Kart boyutu', html: `<div class="rg">küçük<input type="range" min="110" max="280" step="10" value="${p.size}">büyük</div>`, bind: d => d.querySelector('input').oninput = e => { p.size = +e.target.value; saveLib(); ui.root.style.setProperty('--cs', p.size + 'px'); const c = ui.root.querySelector('.cards'); if (c) c.style.setProperty('--cs', p.size + 'px'); } },
      { label: 'Tarihi göster', chk: p.dates, keep: true, fn: () => { set('dates', !p.dates); optionsMenu(btn); } }, { label: 'Sayfa sayısını göster', chk: p.pages, keep: true, fn: () => { set('pages', !p.pages); optionsMenu(btn); } },
      { label: 'Klasör adını göster', chk: p.where, keep: true, fn: () => { set('where', !p.where); optionsMenu(btn); } }, { label: 'Sıkışık liste', chk: p.dense, keep: true, fn: () => { set('dense', !p.dense); optionsMenu(btn); } },
      { label: 'Açılışta kütüphane göster', chk: p.startLib, keep: true, fn: () => { set('startLib', !p.startLib); optionsMenu(btn); } }, '-',
      { label: TI('klasor', '#d9efd4', '#3b7a36') + 'Klasör oluştur', fn: newFolder }, { label: TI('pdf', '#ebe6f5', '#5e4590') + 'PDF içe aktar', fn: () => ui.root.querySelector('#ajImp').click() }]);
  }
  /* ---------- Ayarlar: kütüphane bölümü ---------- */
  function libSettings() {
    const sheet = document.querySelector('#ajSet .sheet'); if (!sheet) return;
    const slotL = document.getElementById('ajSlotLib'), slotD = document.getElementById('ajSlotData'); if (!slotL || !slotD) return;
    const p = P(), IC = window.ajandaSetIcon || ((c, x) => ''), sv = x => `<svg viewBox="0 0 24 24">${x}</svg>`, CH = sv('<path d="M9 6l6 6-6 6"/>');
    const SZ = [[130, 'Küçük'], [170, 'Orta'], [230, 'Büyük']];
    const szk = () => SZ.reduce((b, x) => Math.abs(x[0] - p.size) < Math.abs(b[0] - p.size) ? x : b, SZ[1]);
    const under = () => [p.dates && 'Tarih', p.pages && 'Sayfa', p.where && 'Klasör'].filter(Boolean).join(', ') || 'Hiçbiri';
    const swb = (on, attr, lbl) => `<button type="button" class="sw${on ? ' on' : ''}" ${attr} aria-label="${lbl}"></button>`;
    slotL.innerHTML = `<h6 class="sh6">Kütüphane</h6><div class="scard">
      <button type="button" class="srw" data-o="size">${IC('#0b7fd6', '<rect x="4" y="6" width="7" height="12" rx="1.6"/><rect x="13" y="6" width="7" height="12" rx="1.6"/>')}Kapak boyutu<span class="v">${szk()[1]}${CH}</span></button>
      <div class="seg in" data-p="size" hidden>${SZ.map(([v, n]) => `<button type="button" data-sz="${v}" class="${szk()[0] === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <button type="button" class="srw" data-o="under">${IC('#e07b2e', '<path d="M4 7h16M7 12h10M10 17h4"/>')}Kapakların altında<span class="v">${under()}${CH}</span></button>
      <div data-p="under" hidden class="subl">
        <div class="srw sm">Tarih${swb(p.dates, 'data-k="dates"', 'Tarih')}</div>
        <div class="srw sm">Sayfa sayısı${swb(p.pages, 'data-k="pages"', 'Sayfa sayısı')}</div>
        <div class="srw sm">Klasör adı${swb(p.where, 'data-k="where"', 'Klasör adı')}</div>
      </div>
    </div>`;
    slotD.innerHTML = `<button type="button" class="srw" id="ajLsPersist" hidden>${IC('#c48a2c', '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>')}Verileri kalıcı olarak koru<span class="v">${CH}</span></button>`;
    slotL.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const e = slotL.querySelector(`[data-p="${b.dataset.o}"]`); e.hidden = !e.hidden; b.classList.toggle('open', !e.hidden); });
    slotL.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { p.size = +b.dataset.sz; saveLib(); ui.root.style.setProperty('--cs', p.size + 'px'); renderAll(); slotL.querySelectorAll('[data-sz]').forEach(x => x.classList.toggle('on', x === b)); slotL.querySelector('[data-o=size] .v').innerHTML = szk()[1] + CH; });
    slotL.querySelectorAll('.sw[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; p[k] = !p[k]; b.classList.toggle('on', p[k]); saveLib(); renderAll(); slotL.querySelector('[data-o=under] .v').innerHTML = under() + CH; });
    const box = slotD;
    // Hesap ve yedekleme: bulut, tabletteki klasör ve depolama tek kartta
    let wrap = document.getElementById('ajAccWrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.id = 'ajAccWrap'; wrap.innerHTML = '<h6 class="sh6">Yedekleme</h6><div class="scard" id="ajAccCard"></div>'; slotD.parentNode.insertBefore(wrap, slotD); }
    const card = wrap.querySelector('#ajAccCard');
    let slotC = document.getElementById('ajSlotCloud'); if (!slotC) { slotC = document.createElement('div'); slotC.id = 'ajSlotCloud'; }
    let slotK = document.getElementById('ajSlotFolder'); if (!slotK) { slotK = document.createElement('div'); slotK.id = 'ajSlotFolder'; }
    card.append(slotC, slotK, slotD);
    if (window.ajandaCloud) { try { window.ajandaCloud.render(slotC); } catch (e) { console.warn(e); slotC.innerHTML = ''; } } else slotC.innerHTML = '';
    { const sa = document.getElementById('ajSlotAcc'); if (sa && window.ajandaCloud && window.ajandaCloud.renderAcc) { try { window.ajandaCloud.renderAcc(sa); } catch (e) { console.warn(e); } } }
    if (window.ajandaKlasor) { try { window.ajandaKlasor.render(slotK); } catch (e) { console.warn(e); slotK.innerHTML = ''; } } else slotK.innerHTML = '';
    (async () => {
      const el = box.querySelector('#ajLsStore'), pb = box.querySelector('#ajLsPersist');
      const mb = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(0.1, n / 1e6).toFixed(1) + ' MB';
      try {
        const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
        const per = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
        const app = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        if (el) el.textContent = (est ? mb(est.usage || 0) + ' · ' : '') + lib.docs.length + ' defter';
        // APK'da veriler uygulamanın kendi alanında, silinmez: koruma düğmesine gerek yok (Android WebView bu izni hep reddeder).
        if (!app && per === false && navigator.storage.persist) { pb.hidden = false; pb.onclick = async () => { const ok = await navigator.storage.persist(); if (ok) { pb.hidden = true; toast('Veriler artık korunuyor'); } else toast(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'Safari bu izni yalnızca Ana Ekrana eklenen uygulamaya veriyor' : 'Tarayıcı izin vermedi'); }; }
      } catch (_) { if (el) el.textContent = lib.docs.length + ' defter.'; }
    })();
  }
  window.ajandaLibSettings = libSettings;
  const LIBCSS2 = `
  #ajLib .lb-top{padding:calc(10px + env(safe-area-inset-top,0px)) 18px 8px!important;gap:10px!important}
  #ajLib .lb-head{display:flex;align-items:center;}
  #ajLib .lb-head .lb-title{margin:6px auto 0 0!important;font:800 32px/1.1 system-ui!important}
  html body #ajLib .cb{width:40px!important;height:40px!important;border-radius:50%!important;background:var(--card)!important;border:0!important;box-shadow:0 1px 4px rgba(0,0,0,.08)!important;color:var(--ink2)!important;display:grid!important;place-items:center;padding:0!important}
  #ajLib .cb svg,#ajLib .cb .mi{width:21px!important;height:21px!important;margin:0!important}
  #ajLib .lb-ht{margin-right:auto;display:flex;flex-direction:column}
  #ajLib .lb-greet{color:var(--muted);font:600 13.5px system-ui;margin-top:6px}
  #ajLib .lb-head .lb-ht .lb-title{margin:0!important}
  html body #ajLib .lb-head .addb{width:44px!important;height:44px!important;border-radius:50%!important;border:0!important;background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;display:grid!important;place-items:center;padding:0!important;flex:0 0 auto;box-shadow:0 6px 14px color-mix(in srgb,var(--accent) 38%,transparent)!important}
  #ajLib .lb-head .addb svg{width:22px;height:22px;stroke:currentColor;stroke-width:2.4;fill:none;stroke-linecap:round}
  
  #ajLib .lb-bar{position:relative;justify-content:stretch!important}#ajLib .lb-bar[hidden]{display:none!important}
  #ajLib .lb-bar .sic{position:absolute;left:12px;top:50%;transform:translateY(-50%);width:18px;height:18px;fill:none;stroke:var(--muted);stroke-width:2;stroke-linecap:round;pointer-events:none}
  html body #ajLib .lb-bar .search{height:42px!important;border-radius:12px!important;border:0!important;background:color-mix(in srgb,var(--ink) 7%,transparent)!important;padding:0 12px 0 38px!important;font-size:16px!important;max-width:none!important}
  #ajLib .hero{margin:4px -16px 6px;text-align:center}
  #ajLib .hero .trk{display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;padding:14px calc(50% - 100px) 40px;margin-bottom:-18px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  #ajLib .hero .trk::-webkit-scrollbar{display:none}
  #ajLib .hero .hs{flex:0 0 200px;scroll-snap-align:center;transition:transform .25s,opacity .25s;transform:scale(.86);opacity:.55;cursor:pointer}
  #ajLib .hero .hs.on{transform:none;opacity:1}
  #ajLib .hero .hs .cover{width:200px;aspect-ratio:.72;height:auto!important;border-radius:5px 12px 12px 5px!important;box-shadow:0 16px 30px rgba(40,20,35,.28)!important;overflow:hidden}
  #ajLib .hero .hs .cover img{width:100%;height:100%;object-fit:cover}
  #ajLib .hdots{display:flex;justify-content:center;gap:6px;margin:0 0 10px}#ajLib .hdots i{width:6px;height:6px;border-radius:3px;background:color-mix(in srgb,var(--ink) 16%,transparent);transition:width .2s}#ajLib .hdots i.on{width:18px;background:var(--accent)}
  #ajLib .hinfo b{display:block;font:700 21px system-ui;color:var(--ink)}#ajLib .hinfo small{color:var(--muted);font-size:13.5px}
  html body #ajLib .hgo{margin:14px auto 8px;display:inline-flex;align-items:center;gap:8px;height:46px;padding:0 26px;border-radius:14px!important;border:0!important;background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;font:600 15.5px system-ui;box-shadow:0 8px 18px color-mix(in srgb,var(--accent) 35%,transparent)!important}
  #ajLib .hgo svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajLib .lb-sech{display:flex;align-items:center;gap:8px;margin:14px 0 12px}#ajLib .lb-sech b{font:700 18px system-ui;margin-right:auto}
  html body #ajLib .cb.sm{width:36px!important;height:36px!important}
  #ajLib .cb.sm svg,#ajLib .cb.sm .mi{width:18px!important;height:18px!important}
  
  html body #ajLib .lb-tabs{position:absolute;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);gap:6px;padding:6px!important;border:0!important;border-radius:99px;background:color-mix(in srgb,var(--card) 92%,transparent)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);box-shadow:0 8px 26px rgba(0,0,0,.16);z-index:5}
  html body #ajLib .lb-tabs button{flex:0 0 auto!important;height:46px!important;flex-direction:row!important;gap:8px!important;padding:0 20px!important;border-radius:99px!important;font:600 15px system-ui!important;color:var(--muted)!important}
  html body #ajLib .lb-tabs button.on{background:var(--soft)!important;color:var(--accent)!important}
  #ajLib .lb-tabs svg{width:21px!important;height:21px!important}
  #ajLib{position:fixed}
  html body #ajLib .lb-head .cb{box-shadow:0 1px 5px rgba(20,22,50,.08)!important}
  #ajLib .lb-head .cb svg{width:22px!important;height:22px!important;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajLib .lb-bar{margin-top:6px}
  #ajLib .lb-chips{display:flex;align-items:center;gap:7px;margin-top:10px;padding:2px 0 4px;min-width:0}
  html body #ajLib .lb-chips button[data-filter]{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;height:38px;padding:0 13px!important;border-radius:99px!important;border:0!important;background:var(--card)!important;color:var(--ink)!important;font:600 14.5px system-ui!important;white-space:nowrap;box-shadow:0 1px 3px rgba(20,22,50,.07)!important}
  html body #ajLib .lb-chips button[data-filter].on{background:var(--ink)!important;color:var(--card)!important;box-shadow:none!important}
  #ajLib .lb-chips button[data-filter] svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
  html body #ajLib .lb-chips .addb{margin-left:auto;width:42px!important;height:42px!important;border-radius:50%!important;border:0!important;background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;display:grid!important;place-items:center;padding:0!important;flex:0 0 auto;box-shadow:none!important;outline:none}
  #ajLib .lb-chips .addb svg{width:22px;height:22px;stroke:currentColor;stroke-width:2.4;fill:none;stroke-linecap:round}
  #ajLib .body{padding-top:8px!important}
  html body #ajLib .lb-tabs{display:none!important}
  #ajModal .box.fpick{padding:16px 14px 14px!important;max-width:380px}
  #ajModal .fpick .fh h3{margin:0 4px 2px!important}#ajModal .fpick .fh p{margin:0 4px 12px;color:var(--muted);font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajModal .fpick .flist{display:flex;flex-direction:column;gap:2px;max-height:min(52vh,420px);overflow:auto;margin:0 -4px;padding:0 4px}
  #ajModal .fpick .frow{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;border:0!important;background:transparent!important;border-radius:14px!important;padding:6px 12px;text-align:left;color:var(--ink);cursor:pointer}
  #ajModal .fpick .frow:active{background:color-mix(in srgb,var(--ink) 6%,transparent)!important}
  #ajModal .fpick .frow.cur{background:color-mix(in srgb,var(--accent) 10%,transparent)!important;cursor:default;opacity:1}
  #ajModal .fpick .fn{display:flex;flex-direction:column;min-width:0;flex:1}#ajModal .fpick .fn b{font:600 15.5px system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ajModal .fpick .fn small{color:var(--muted);font-size:12.5px}
  #ajModal .fpick em{font-style:normal;font-size:12px;color:var(--accent);font-weight:600;white-space:nowrap}
  #ajModal .fpick .ck{width:20px;height:20px;fill:none;stroke:var(--accent);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto}
  #ajModal .fpick .fhome{width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--ink) 7%,transparent);display:grid;place-items:center;flex:0 0 auto}
  #ajModal .fpick .fhome svg{width:20px;height:20px;fill:none;stroke:var(--ink2);stroke-width:1.8;stroke-linejoin:round}
  #ajModal .fpick .fmini{position:relative;width:34px;height:30px;flex:0 0 auto}
  #ajModal .fpick .fmini i{position:absolute;display:block}
  #ajModal .fpick .fmini .t{left:2px;top:1px;width:14px;height:6px;border-radius:3px 3px 0 0;background:var(--cv);filter:brightness(.8)}
  #ajModal .fpick .fmini .b{left:2px;right:2px;top:4px;bottom:0;border-radius:5px;background:var(--cv);filter:brightness(.8)}
  #ajModal .fpick .fmini .p{left:6px;right:6px;top:7px;height:12px;border-radius:2px;background:#fff}
  #ajModal .fpick .fmini .f{left:2px;right:2px;top:12px;bottom:0;border-radius:5px;background:linear-gradient(170deg,color-mix(in srgb,var(--cv) 78%,#fff),var(--cv))}
  html body #ajModal .fpick .fnew{display:flex;align-items:center;gap:12px;width:100%;margin-top:8px;min-height:50px;border:1.5px dashed color-mix(in srgb,var(--ink) 18%,transparent)!important;background:transparent!important;border-radius:14px!important;padding:0 12px;font:600 15px system-ui;color:var(--accent);cursor:pointer}
  #ajModal .fpick .fnew .pl{width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--accent) 12%,transparent);display:grid;place-items:center;font:500 22px system-ui}
  #ajModal .fpick .btns{margin-top:10px}
  html body #ajLib .folder .cover.fa{aspect-ratio:.72!important;background:transparent!important;box-shadow:none!important;position:relative;display:block;overflow:visible;border-radius:0!important}
  #ajLib .folder .fa i{position:absolute;display:block}
  #ajLib .folder .fa .tab{left:4%;top:9%;width:42%;height:12%;background:var(--cv);filter:brightness(.8);border-radius:9px 9px 0 0}
  #ajLib .folder .fa .bk{left:4%;right:4%;top:14%;bottom:0;background:var(--cv);filter:brightness(.8);border-radius:10px}
  #ajLib .folder .fa .p1{left:12%;right:16%;top:20%;height:50%;background:#fff;border-radius:5px;transform:rotate(-4deg);box-shadow:0 1px 3px rgba(0,0,0,.15)}
  #ajLib .folder .fa .p2{left:18%;right:10%;top:24%;height:50%;background:#fbf6ef;border-radius:5px;transform:rotate(3deg);box-shadow:0 1px 3px rgba(0,0,0,.15)}
  #ajLib .folder .fa .fr{left:4%;right:4%;top:36%;bottom:0;border-radius:10px;background:linear-gradient(170deg,color-mix(in srgb,var(--cv) 78%,#fff),var(--cv));box-shadow:0 8px 16px color-mix(in srgb,var(--cv) 35%,transparent)}
  #ajLib .folder .fa .fr em{position:absolute;right:9%;bottom:7%;color:#fff;font:700 13px system-ui;font-style:normal;background:rgba(255,255,255,.24);padding:2px 9px;border-radius:9px}
  #ajLib .folder .fi,#ajLib .folder .count{display:none}
  #ajLib .body{padding-bottom:40px!important}
  html body #ajLib .lb-head .cb{width:42px!important;height:42px!important}
  #ajLib .lb-chips{gap:10px!important}
  #ajLib .lb-seg{flex:1;min-width:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:3px;border-radius:13px;background:color-mix(in srgb,var(--ink) 7%,transparent)}
  html body #ajLib .lb-seg button[data-filter]{height:36px!important;justify-content:center;border-radius:10px!important;background:transparent!important;color:color-mix(in srgb,var(--ink) 65%,transparent)!important;font:500 14px system-ui!important;padding:0 4px!important;box-shadow:none!important;min-width:0;overflow:hidden}
  html body #ajLib .lb-seg button[data-filter].on{background:var(--card)!important;color:var(--ink)!important;font-weight:600!important;box-shadow:0 1px 3px rgba(0,0,0,.08)!important}
  html body #ajLib .lb-seg button[data-filter]:active{background:color-mix(in srgb,var(--ink) 5%,transparent)!important;color:var(--ink)!important}
  #ajLib .lb-seg button[data-filter] svg{display:none}
  #ajLib .lb-head{gap:8px!important}
  `;
  /* 2.9.18 kütüphane görünümü: tek satır başlık, ☰ menüsü, sağ altta yüzen +, ortalı kart yazıları */
  const LIBCSS3 = `
  /* küçük pencereler: alttan açılan, büyük düğmeli pencere (Ajanda/Günlük penceresiyle aynı aile) */
  html body #ajModal{align-items:flex-end;padding:0}
  html body #ajModal .box{position:relative;width:100%;max-width:560px;max-height:calc(100dvh - 44px - env(safe-area-inset-top,0px));border-radius:26px 26px 0 0;padding:26px 18px calc(20px + env(safe-area-inset-bottom,0px));background:color-mix(in srgb,var(--ink) 2.5%,var(--panel));box-shadow:0 -10px 40px rgba(0,0,0,.2);animation:ajDlgUp .26s cubic-bezier(.2,.8,.2,1);box-sizing:border-box}
  html[data-theme=dark] body #ajModal .box{background:var(--panel)}
  @keyframes ajDlgUp{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}
  @media (min-width:700px) and (min-height:600px){html body #ajModal{align-items:center;padding:16px}html body #ajModal .box{max-width:440px;border-radius:26px;padding-bottom:20px}}
  #ajModal .dgrab{position:absolute;left:50%;top:8px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:var(--ink);opacity:.18}
  html body #ajModal .box.dlg h3{margin:0 0 14px;text-align:center;font:700 19px/1.3 Inter,system-ui,sans-serif;color:var(--ink)}
  #ajModal .dinp{display:flex;align-items:center;background:var(--panel);border-radius:16px;box-shadow:inset 0 0 0 2px var(--accent);padding:0 8px 0 16px;margin-bottom:14px}
  [data-theme=dark] #ajModal .dinp{background:color-mix(in srgb,var(--ink) 7%,var(--panel))}
  html body #ajModal .dinp input[type=text]{flex:1;min-width:0;height:54px;margin:0;padding:0;border:0;background:transparent;font:600 17px Inter,system-ui,sans-serif;color:var(--ink);outline:0}
  html body #ajModal .dclr,html body #ajModal .dclr:active{flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:color-mix(in srgb,var(--ink) 14%,transparent)!important;color:var(--ink)!important;cursor:pointer}
  #ajModal .dclr svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}
  #ajModal .dbtns{display:flex;gap:10px}#ajModal .dbtns.col{flex-direction:column}
  html body #ajModal .dbtns button{flex:1;height:52px;border:0;border-radius:16px;font:700 16.5px Inter,system-ui,sans-serif;cursor:pointer;padding:0}
  html body #ajModal .dbtns.col button{flex:0 0 52px}
  html body #ajModal .dbtns button.sec,html body #ajModal .dbtns button.sec:active{background:color-mix(in srgb,var(--ink) 8%,transparent)!important;color:var(--ink)!important;border-color:transparent!important}
  html body #ajModal .dbtns button.pri,html body #ajModal .dbtns button.pri:active{background:var(--accent)!important;color:#fff!important;border-color:transparent!important}
  html body #ajModal .dbtns button.danger,html body #ajModal .dbtns button.danger:active{background:#d93b4a!important;color:#fff!important;border-color:transparent!important}
  html body #ajModal .dbtns button:active{filter:brightness(.93)}
  #ajModal .box.dc{text-align:center}
  #ajModal .dic{width:58px;height:58px;margin:0 auto 12px;border-radius:50%;background:#fde3e3;color:#c8343f;display:grid;place-items:center}
  [data-theme=dark] #ajModal .dic{background:rgba(217,59,74,.18);color:#ff8a94}
  #ajModal .dic svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
  #ajModal .box.dc h3{margin-bottom:8px!important}
  #ajModal .dtx{margin:0 6px 18px;color:var(--muted);font:500 15px/1.45 Inter,system-ui,sans-serif}
  html body #ajModal .pinbox{width:100%;max-width:560px}
  html body #ajModal .pinbox .pin-pad{max-width:320px;margin:0 auto}
  html body #ajModal .box.fpick{max-width:560px;padding-top:26px!important}
  @media (min-width:700px) and (min-height:600px){html body #ajModal .pinbox,html body #ajModal .box.fpick{max-width:440px}}
  html body #ajLib.welc-on .lb-fab{display:none!important}
  #ajLib .welc{display:flex;flex-direction:column;align-items:center;max-width:420px;margin:0 auto;padding:18px 4px 40px;text-align:center}
  #ajLib .wil{position:relative;width:240px;height:186px;margin-bottom:6px}
  #ajLib .wil i{position:absolute;width:92px;height:134px;border-radius:4px 10px 10px 4px;box-shadow:0 10px 22px rgba(0,0,0,.18)}
  #ajLib .wil .w1{left:22px;top:30px;transform:rotate(-10deg);background:linear-gradient(135deg,#5d8f5c,#2f4f2e);display:flex;align-items:flex-end;padding:0 0 12px 10px;box-sizing:border-box}
  #ajLib .wil .w1 b{font:900 30px/.9 Inter,system-ui,sans-serif;color:#fff;text-align:left}
  #ajLib .wil .w2{left:74px;top:8px;z-index:1;background:linear-gradient(160deg,#8a3b62,#d27fa2)}
  #ajLib .wil .w3{left:128px;top:30px;transform:rotate(10deg);border-radius:6px;background-color:#fbf6ea;background-image:linear-gradient(rgba(60,80,90,.13) 1px,transparent 1px),linear-gradient(90deg,rgba(60,80,90,.13) 1px,transparent 1px);background-size:9px 9px}
  #ajLib .welc h2{margin:6px 0 4px;font:800 26px/1.2 Inter,system-ui,sans-serif;color:var(--ink)}#ajLib .welc h2.sm{margin-top:24px;font-size:22px}
  #ajLib .welc>p{margin:0 0 18px;color:var(--muted);font:500 15px Inter,system-ui,sans-serif}
  #ajLib .wqs{width:100%;background:var(--panel);border-radius:22px;padding:4px 14px;box-sizing:border-box;box-shadow:0 2px 10px rgba(20,30,40,.05)}
  html body #ajLib .wq{display:flex;align-items:center;gap:0;width:100%;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent!important;padding:12px 0;text-align:left;color:var(--ink)!important;cursor:pointer}
  html body #ajLib .wq:last-child{border-bottom:0}html body #ajLib .wq:active{background:transparent!important;color:var(--ink)!important;border-color:var(--line)!important;opacity:.7}
  #ajLib .wq>span:not(.ajti){flex:1;display:flex;flex-direction:column}#ajLib .wq b{font:650 16px Inter,system-ui,sans-serif}#ajLib .wq small{font:500 13px Inter,system-ui,sans-serif;color:var(--muted);margin-top:2px}
  #ajLib .wq em{font-style:normal;color:var(--muted);font-size:22px;opacity:.6}
  html body #ajLib .wpdf{margin-top:16px;display:flex;align-items:center;border:0;background:transparent!important;color:var(--muted)!important;font:600 15px Inter,system-ui,sans-serif;padding:8px 12px;border-radius:12px;cursor:pointer}
  html body #ajLib .wpdf:active{background:var(--soft)!important;color:var(--ink)!important;border-color:transparent!important}
  #ajLib .wpdf .ajti{width:28px;height:28px;flex:0 0 28px;margin-right:10px}
  /* yazılara basılı tutunca Kopyala/Araştır/Çeviri çıkmasın; yazı alanları seçilebilir kalır */
  html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  input,textarea,select,[contenteditable]:not([contenteditable=false]),[contenteditable]:not([contenteditable=false]) *{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}
  #ajLib .lb-top{padding:calc(6px + env(safe-area-inset-top,0px)) 10px 4px!important;gap:6px!important}
  #ajLib .lb-head{position:relative;gap:2px!important;min-height:48px}
  html body #ajLib .lb-head .lb-title{position:absolute;left:100px;right:100px;margin:0!important;text-align:center;font:700 22px/1.2 system-ui!important;letter-spacing:-.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
  html body #ajLib .lb-head .cb.hb{width:44px!important;height:44px!important;background:transparent!important;box-shadow:none!important;color:var(--ink)!important}
  html body #ajLib .lb-head .cb.hb:active{background:color-mix(in srgb,var(--ink) 8%,transparent)!important}
  #ajLib .lb-head [data-act=srch]{margin-left:auto}
  #ajLib .lb-head .cb.hb svg,#ajLib .lb-head .cb.hb .mi{width:23px!important;height:23px!important;stroke-width:1.9}
  #ajLib .lb-bar{margin:2px 8px 4px!important}
  html body #ajLib .lb-chips{display:none!important}
  #ajLib .body{padding-top:4px!important;padding-bottom:110px!important}
  html body #ajLib .lb-fab{position:absolute;right:20px;bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:5;width:58px!important;height:58px!important;border-radius:50%!important;border:0!important;background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;display:grid!important;place-items:center;padding:0!important;box-shadow:0 10px 22px color-mix(in srgb,var(--accent) 38%,transparent)!important;cursor:pointer}
  #ajLib .lb-fab svg{width:25px;height:25px;stroke:currentColor;stroke-width:2.5;fill:none;stroke-linecap:round}
  #ajLib .lb-fab:active{transform:scale(.94)}
  #ajLib.selm .lb-fab{display:none!important}
  #ajLib .lb-dim{position:absolute;inset:0;z-index:20;background:rgba(0,0,0,.32);opacity:0;pointer-events:none;transition:opacity .22s}
  #ajLib .lb-drw{position:absolute;left:0;top:0;bottom:0;z-index:21;width:min(300px,82vw);background:var(--panel);border-radius:0 26px 26px 0;padding:calc(18px + env(safe-area-inset-top,0px)) 12px calc(16px + env(safe-area-inset-bottom,0px));overflow-y:auto;transform:translateX(-105%);transition:transform .25s cubic-bezier(.2,.8,.2,1);box-shadow:8px 0 30px rgba(0,0,0,.12)}
  #ajLib.drw-open .lb-dim{opacity:1;pointer-events:auto}
  #ajLib.drw-open .lb-drw{transform:none}
  #ajLib .lb-drw .dh{padding:6px 10px 14px}#ajLib .lb-drw .dh b{font:800 22px system-ui;color:var(--ink)}
  html body #ajLib .lb-drw .it{display:flex;align-items:center;width:100%;min-height:52px;border:0!important;background:transparent!important;border-radius:16px!important;padding:0 10px!important;color:var(--ink)!important;font:600 16px system-ui!important;text-align:left;cursor:pointer;position:relative}
  html body #ajLib .lb-drw .it.on{background:color-mix(in srgb,var(--ink) 7%,transparent)!important}
  html body #ajLib .lb-drw .it:active{background:color-mix(in srgb,var(--ink) 10%,transparent)!important}
  #ajLib .lb-drw .it.fd{font-weight:500!important}
  #ajLib .lb-drw .it .nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajLib .lb-drw .it .n{color:var(--muted);font:500 14px system-ui;margin-left:8px}
  #ajLib .lb-drw .ajti{margin-right:14px}
  #ajLib .lb-drw hr{border:0;border-top:1px solid var(--line);margin:10px 10px}
  #ajLib .lb-drw .sm{padding:4px 10px 6px;font:700 12.5px system-ui;letter-spacing:.05em;color:var(--muted)}
  html body #ajLib .lb-drw .ajcloud{display:none!important}html.ajc-app body #ajLib .lb-drw .ajcloud{display:flex!important}
  #ajLib .lb-drw .ajcloud .cdot{position:absolute;left:36px;top:12px;width:10px;height:10px;border-radius:50%;border:2px solid var(--panel);display:none}
  html.ajc-ok #ajLib .lb-drw .ajcloud .cdot{display:block;background:#2fb36d}html.ajc-bad #ajLib .lb-drw .ajcloud .cdot{display:block;background:#d0424f}html.ajc-busy #ajLib .lb-drw .ajcloud .cdot{display:block;background:#5b4ce0}
  [data-theme=dark] #ajLib .lb-drw .ajti{filter:saturate(.9) brightness(.92)}
  #ajLib .card .cover{border-radius:14px!important;box-shadow:0 0 0 1px rgba(0,0,0,.05),0 4px 12px rgba(20,22,50,.08)!important}
  #ajLib .card .meta{grid-template-columns:30px minmax(0,1fr) 30px!important;text-align:center;padding-top:2px!important}
  #ajLib .card .meta b{grid-column:2;justify-content:center;font-size:15px!important}
  #ajLib .card .meta small{grid-column:2!important;font-size:12.5px!important}
  #ajLib .card .meta.one .mdots{grid-row:1!important}
  #ajLib .card .meta .mdots{grid-column:3!important;margin-right:-4px!important;width:30px!important;color:var(--muted)!important}
  `;
  function build() {
    const st = document.createElement('style'); st.textContent = css + LIBCSS2 + LIBCSS3; document.head.appendChild(st);
    const r = document.createElement('div'); r.id = 'ajLib';
    const CI = { star: '<svg viewBox="0 0 24 24"><path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg>', folder: '<svg viewBox="0 0 24 24"><path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>' };
    r.innerHTML = `<div class="lb-top">
      <div class="lb-head"><button class="cb hb" data-act="drawer" title="Menü" aria-label="Menü"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><h1 class="lb-title">Kütüphane</h1><button class="cb hb" data-act="srch" title="Ara" aria-label="Ara"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg></button><button class="cb hb" data-act="sort" title="Sırala" aria-label="Sırala">${MI('sort')}</button></div>
      <div class="lb-bar"><svg class="sic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input class="search" type="search" placeholder="Defterlerde ara" aria-label="Defterlerde ara"></div>
      <div class="lb-chips"><button type="button" data-filter="all" class="on">Tümü</button><button type="button" data-filter="fav"><svg viewBox="0 0 24 24"><path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg>Favoriler</button><button type="button" data-filter="folders"><svg viewBox="0 0 24 24"><path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>Klasörler</button><button type="button" class="addb" data-act="new" title="Yeni" aria-label="Yeni defter, klasör veya PDF">${ICON.plus}</button></div></div>
      <div class="lb-row"><div class="lb-col"><div class="crumbs"></div><div class="sync"></div><div class="body"></div></div></div>
      <div class="selbar" style="display:none"><span class="cnt">0 seçili</span><button data-act="selMove" disabled>Taşı</button><button data-act="selDel" class="bad" disabled>Sil</button><button data-act="selEnd">Bitti</button></div>
      <nav class="lb-tabs"><button type="button" class="on" data-tab="lib"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg><span>Kütüphane</span></button><button type="button" data-tab="set"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><span>Ayarlar</span></button></nav>
      <input type="file" id="ajImp" accept="application/pdf,.pdf" multiple hidden>`;
    document.body.appendChild(r); ui.root = r;
    { const fab = r.querySelector('.lb-chips .addb'); if (fab) { fab.classList.add('lb-fab'); r.appendChild(fab); } r.querySelector('.lb-bar').hidden = true;
      const dim = document.createElement('div'); dim.className = 'lb-dim'; dim.dataset.act = 'drawerx'; r.appendChild(dim);
      const dr = document.createElement('div'); dr.className = 'lb-drw'; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-label', 'Menü'); r.appendChild(dr); }
    { const ch = r.querySelector('.lb-chips'), sg = document.createElement('div'); sg.className = 'lb-seg'; ch.querySelectorAll('[data-filter]').forEach(b => sg.appendChild(b)); ch.insertBefore(sg, ch.firstChild); }
    r.querySelector('.lb-tabs [data-tab=lib]').onclick = () => { const b = r.querySelector('.body'); if (b) b.scrollTo({ top: 0, behavior: 'smooth' }); };
    r.querySelector('.lb-tabs [data-tab=set]').onclick = () => { const g = document.getElementById('ajSetBtn'); if (g) g.click(); libSettings(); };
    r.addEventListener('click', async e => {
      const t = e.target, q = s => t.closest(s);
      const mb = q('[data-menu]'); if (mb) { e.stopPropagation(); const id = mb.dataset.id; mb.dataset.menu === 'f' ? folderMenu(mb, id) : docMenu(mb, id); return; }
      const v = q('[data-view]'); if (v) { P().view = v.dataset.view; saveLib(); return renderAll(); }
      const df = q('[data-dfilter]'); if (df) { closeDrawer(); ui.filter = df.dataset.dfilter; ui.cwd = null; ui.sel = null; return renderAll(); }
      const dfo = q('[data-dfold]'); if (dfo) { closeDrawer(); ui.filter = 'all'; ui.cwd = dfo.dataset.dfold; ui.sel = null; return renderAll(); }
      const fl = q('.lb-chips [data-filter]'); if (fl) { ui.filter = fl.dataset.filter; ui.cwd = null; ui.sel = null; r.querySelectorAll('.lb-chips [data-filter]').forEach(b => b.classList.toggle('on', b === fl)); return renderAll(); }
      const wq = q('[data-qs]'); if (wq) { const k = wq.dataset.qs; return k === 'hizli' ? newQuickNote() : k === 'ajanda' ? newPlanner() : k === 'gunluk' ? newJournal() : k === 'defter' ? newNotebook() : r.querySelector('#ajImp').click(); }
      const a = q('[data-act]');
      if (a) {
        const k = a.dataset.act;
        if (k === 'drawer') { openDrawer(); return; }
        if (k === 'drawerx') { closeDrawer(); return; }
        if (a.closest('.lb-drw')) closeDrawer();
        if (k === 'cloud' && window.ajandaCloud && window.ajandaCloud.panel) { window.ajandaCloud.panel(r.querySelector('[data-act=drawer]') || a); return; }
        if (k === 'settings' || k === 'cloud') { const g = document.getElementById('ajSetBtn'); if (g) g.click(); libSettings(); if (k === 'cloud') setTimeout(() => { const c = document.getElementById('ajSlotCloud'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 250); return; }
        if (k === 'srch') { const bar = r.querySelector('.lb-bar'), i = bar.querySelector('input'); bar.hidden = !bar.hidden; if (!bar.hidden) setTimeout(() => i.focus(), 30); else if (ui.q) { i.value = ''; ui.q = ''; renderBody(); } return; }
        if (k === 'close') closeLib(); else if (k === 'new') showMenu(a, [{ label: TI('hizli', '#d6f0e6', '#1f7a58') + 'Hızlı not', fn: newQuickNote }, '-', { label: TI('ajanda', '#f6d7e2', '#8a2a52') + 'Ajanda', fn: newPlanner }, { label: TI('gunluk', '#d9e5f6', '#2f4f86') + 'Günlük', fn: newJournal }, { label: TI('defter', '#fbe7bf', '#8a5a10') + 'Yeni defter', fn: newNotebook }, '-', { label: TI('klasor', '#d9efd4', '#3b7a36') + 'Yeni klasör', fn: newFolder }, { label: TI('pdf', '#ebe6f5', '#5e4590') + 'PDF içe aktar', fn: () => r.querySelector('#ajImp').click() }]);
        else if (k === 'opts') optionsMenu(a); else if (k === 'sort' || k === 'view') mainMenu(a); else if (k === 'selDel') delPicked(); else if (k === 'selMove') movePicked(); else if (k === 'selEnd') { ui.selMode = false; ui.picked = new Set(); renderAll(); } else if (k === 'pickdir') pickFolder();
        else if (k === 'perm') { await checkPerm(true); if (sync.state === 'ready') { await scanFolder(); await syncAll(false); } renderAll(); }
        else if (k === 'syncnow') { await syncAll(true); renderAll(); } else if (k === 'scan') { await scanFolder(); await syncAll(false); renderAll(); } else if (k === 'unlink') unlinkFolder();
        return;
      }
      const hs = q('[data-hs]'); if (hs) { const i = +hs.dataset.hs, tr = ui.root.querySelector('.hero .trk'); if (tr && tr.children[i] && !hs.classList.contains('on')) { tr.children[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); return; } return openDoc(hs.dataset.id); }
      const go = q('[data-go]'); if (go) { ui.cwd = go.dataset.go || null; ui.sel = null; return renderAll(); }
      const sort = q('[data-sort]'); if (sort) { const k = sort.dataset.sort; if (P().sort === k) P().dir = -P().dir; else { P().sort = k; P().dir = k === 'name' ? 1 : -1; } saveLib(); return renderAll(); }
      if (ui.selMode) { const t2 = q('[data-doc],[data-open]'); if (t2) { const id = t2.dataset.doc || t2.dataset.open; ui.picked.has(id) ? ui.picked.delete(id) : ui.picked.add(id); return markPicked(); } }
      const op = q('[data-open]'); if (op) return openDoc(op.dataset.open);
      const pk = q('[data-pick]'); if (pk) { ui.sel = pk.dataset.pick; return renderAll(); }
      const fo = q('[data-folder]'); if (fo) { ui.cwd = fo.dataset.folder; ui.sel = null; return renderAll(); }
      const dc = q('[data-doc]'); if (dc) return openDoc(dc.dataset.doc);
    });
    initGestures(r);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && r.classList.contains('open') && !document.getElementById('ajMenu')) closeLib(); });
    r.querySelector('.search').addEventListener('input', e => { ui.q = e.target.value; renderBody(); });
    r.querySelector('#ajImp').addEventListener('change', async e => {
      let n = 0; for (const f of e.target.files) { try { await importFile(f, ui.cwd); n++; } catch (err) { toast(err.message); } }
      e.target.value = ''; if (n) { toast(n + ' dosya eklendi'); scheduleSync(); } renderAll();
    });
    // üst çubuğa kütüphane düğmesi
    const bar = document.querySelector('.appbar');
    if (bar && !document.getElementById('ajLibBtn')) {
      const b = document.createElement('button'); b.id = 'ajLibBtn'; b.className = 'hbtn'; b.type = 'button'; b.title = 'Kütüphane'; b.setAttribute('aria-label', 'Kütüphane');
      b.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>';
      b.onclick = openLib; bar.insertBefore(b, bar.firstChild);
    }
  }
  /* ===== Kütüphane parmak hareketleri =====
     Uzun bas: menü · uzun bas + sürükle: klasöre taşı · seçim modunda parmakla tara · yana kaydır: sekme değiştir
     iki parmakla sıkıştır: kart boyutu · klasörde sol kenardan sağa: üst klasöre dön */
  function initGestures(r) {
    const css = document.createElement('style');
    css.textContent = `
    #ajLib .body{overscroll-behavior-y:contain}
    #ajLib .card,#ajLib [data-open],#ajLib [data-pick]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
    #ajLib .g-lift{transform:scale(.95);transition:transform .15s}
    #ajLib .g-src{opacity:.35}
    #ajLib .g-drop .cover,#ajLib .g-drop.crumb,#ajLib [data-go].g-drop{outline:3px solid var(--accent,#5b4be0);outline-offset:3px;border-radius:10px}
    .aj-gghost{position:fixed;z-index:100003;pointer-events:none;width:96px;opacity:.9;transform:translate(-50%,-60%) scale(1.03);box-shadow:0 14px 32px rgba(0,0,0,.3);border-radius:10px;overflow:hidden}
    .aj-gghost .cover{width:100%!important;height:auto!important}
    .aj-gghost .meta,.aj-gghost .mdots{display:none}
    .aj-ptr{position:absolute;left:50%;top:6px;z-index:6;width:38px;height:38px;margin-left:-19px;border-radius:50%;background:var(--panel,#fff);box-shadow:0 3px 12px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;transform:translateY(-50px)}
    .aj-ptr svg{width:20px;height:20px;fill:none;stroke:var(--accent,#5b4be0);stroke-width:2.2;stroke-linecap:round}
    .aj-ptr.spin svg{animation:ajPtr .8s linear infinite}@keyframes ajPtr{to{transform:rotate(360deg)}}`;
    document.head.appendChild(css);
    const LONG = 450, SLOP = 10, DRAG_SLOP = 18;   // basılı tutarken parmak titremesi sürükleme başlatmasın
    const itemOf = el => { const c = el && el.closest && el.closest('[data-doc],[data-open],[data-pick],[data-folder],.hs[data-id]'); if (!c || !r.contains(c)) return null; return c.dataset.folder ? { kind: 'f', id: c.dataset.folder, el: c } : { kind: 'd', id: c.dataset.doc || c.dataset.open || c.dataset.pick || c.dataset.id, el: c }; };
    const at = (x, y) => document.elementFromPoint(x, y);
    const buzz = () => { try { navigator.vibrate && navigator.vibrate(12); } catch (_) {} };
    const body = () => r.querySelector('.body');
    const isAncestor = (a, f) => { for (let x = folderById(f), n = 0; x && n < 50; x = folderById(x.parent), n++) if (x.id === a) return true; return false; };
    let G = null, swallow = 0, ptr = null;
    // dokunma sonrası gelen tıklama (menü/sürükleme/tarama bitince kart açılmasın)
    r.addEventListener('click', e => { if (Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
    r.addEventListener('contextmenu', e => { if (itemOf(e.target)) e.preventDefault(); });
    const clearLong = () => { if (G && G.timer) { clearTimeout(G.timer); G.timer = 0; } };
    const dropTarget = (x, y) => {
      const el = at(x, y); if (!el) return null;
      const go = el.closest('[data-go]'); if (go && r.contains(go)) return { el: go, folder: go.dataset.go || null };
      const it = itemOf(el); if (it && it.kind === 'f') return { el: it.el, folder: it.id };
      return null;
    };
    const canDrop = (src, t) => { if (!t) return false; if (src.kind === 'd') { const d = docById(src.id); return d && (d.folder || null) !== t.folder; } const f = folderById(src.id); return f && t.folder !== src.id && (f.parent || null) !== t.folder && !(t.folder && isAncestor(src.id, t.folder)); };
    function startDrag(t) {
      closeMenu(); G.mode = 'drag'; buzz();
      G.it.el.classList.remove('g-lift'); G.it.el.classList.add('g-src');
      const gh = document.createElement('div'); gh.className = 'aj-gghost'; gh.innerHTML = (G.it.el.querySelector('.cover') || G.it.el).outerHTML; r.appendChild(gh); G.ghost = gh;   // #ajLib içinde: kapak stilleri uygulansın
      moveDrag(t);
    }
    function moveDrag(t) {
      G.ghost.style.left = t.clientX + 'px'; G.ghost.style.top = t.clientY + 'px';
      const d = dropTarget(t.clientX, t.clientY), ok = canDrop(G.it, d) ? d : null;
      if ((G.over && G.over.el) !== (ok && ok.el)) { if (G.over) G.over.el.classList.remove('g-drop'); G.over = ok; if (ok) ok.el.classList.add('g-drop'); }
      autoScroll(t.clientY);
    }
    function endDrag() {
      const it = G.it, o = G.over;
      try { G.ghost.remove(); } catch (_) {} it.el.classList.remove('g-src'); if (o) o.el.classList.remove('g-drop'); stopAuto();
      if (!o) return;
      const name = o.folder ? (folderById(o.folder) || {}).name : '';
      if (it.kind === 'd') { const d = docById(it.id); if (!d) return; d.folder = o.folder; d.modified = d.modified || Date.now(); }
      else { const f = folderById(it.id); if (!f) return; f.parent = o.folder; }
      saveLib(); scheduleSync(); renderAll(); toast(o.folder ? '“' + name + '” klasörüne taşındı' : 'Kütüphaneye taşındı');
    }
    // sürükleme/taramada kenara gelince liste kendiliğinden kayar
    let autoRaf = 0, autoY = 0;
    function autoScroll(y) { autoY = y; if (!autoRaf) autoRaf = requestAnimationFrame(stepAuto); }
    function stepAuto() { autoRaf = 0; const b = body(); if (!b || !G || (G.mode !== 'drag' && G.mode !== 'scrub')) return; const rc = b.getBoundingClientRect(), e = 70; let v = 0; if (autoY < rc.top + e) v = -(rc.top + e - autoY) / 4; else if (autoY > rc.bottom - e) v = (autoY - rc.bottom + e) / 4; if (v) { b.scrollTop += v; if (G.mode === 'scrub' && G.lastT) scrubAt(G.lastT.clientX, G.lastT.clientY); autoRaf = requestAnimationFrame(stepAuto); } }
    function stopAuto() { if (autoRaf) cancelAnimationFrame(autoRaf); autoRaf = 0; }
    function scrubAt(x, y) { const it = itemOf(at(x, y)); if (!it || it.kind !== 'd' || G.seen.has(it.id)) return; G.seen.add(it.id); if (G.val) ui.picked.add(it.id); else ui.picked.delete(it.id); markPicked(); }
    const tabs = ['all', 'fav', 'folders'];
    function switchTab(dir) {
      const i = tabs.indexOf(ui.filter || 'all'), n = i + dir; if (n < 0 || n >= tabs.length) return;
      ui.filter = tabs[n]; ui.cwd = null; ui.sel = null; renderAll();
      const b = body(); if (b && b.animate) b.animate([{ transform: `translateX(${dir * 40}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    function goUp() {
      if (!ui.cwd) return false; const f = folderById(ui.cwd); ui.cwd = (f && f.parent) || null; ui.sel = null; renderAll();
      const b = body(); if (b && b.animate) b.animate([{ transform: 'translateX(-40px)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
      return true;
    }
    function ptrEl() { if (ptr && ptr.isConnected) return ptr; const col = r.querySelector('.lb-col') || r; ptr = document.createElement('div'); ptr.className = 'aj-ptr'; ptr.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/></svg>'; if (getComputedStyle(col).position === 'static') col.style.position = 'relative'; col.appendChild(ptr); return ptr; }
    function pullShow(d) { const p = ptrEl(), k = Math.min(1, d / 80); p.style.transition = 'none'; p.style.opacity = String(k); p.style.transform = `translateY(${Math.min(d, 100) * .7 - 40}px) rotate(${d * 3}deg)`; }
    function pullHide() { const p = ptrEl(); p.style.transition = 'transform .25s,opacity .25s'; p.style.transform = 'translateY(-50px)'; p.style.opacity = '0'; p.classList.remove('spin'); }
    async function pullSync() {
      const p = ptrEl(); p.classList.add('spin'); p.style.transition = 'transform .2s'; p.style.transform = 'translateY(22px)'; p.style.opacity = '1';
      let did = false;
      try {
        const C = window.ajandaCloud, cs = C && C.state && C.state();
        if (C && cs && cs.on) { did = true; await C.run(); }
        if (sync.state === 'ready') { did = true; await syncAll(true); }
        if (!did) toast('Eşitleme için önce Ayarlar’dan bulut ya da klasör bağlayın');
      } catch (_) { toast('Eşitlenemedi'); }
      renderAll(); pullHide();
    }
    r.addEventListener('touchstart', e => {
      if (document.getElementById('ajMenu') || e.target.closest('input,textarea,select,.menu,.lb-tabs,.selbar')) { G = null; return; }
      const b = body();
      if (e.touches.length === 2) {
        clearLong(); if (G && G.mode === 'drag') { endDragCancel(); }
        const [a, c] = e.touches, cards = r.querySelector('.cards');
        G = cards ? { mode: 'pinch', d0: Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY), s0: P().size, cards } : null; return;
      }
      if (e.touches.length > 2) { G = null; return; }
      const t = e.touches[0], it = itemOf(e.target);
      G = { mode: 'wait', x0: t.clientX, y0: t.clientY, t0: Date.now(), it, top: b ? b.scrollTop <= 0 : false, inBody: !!(b && b.contains(e.target)), hscroll: !!e.target.closest('.trk,.strip,.hs'), edge: t.clientX < 28 && !!ui.cwd };
      if (it && !ui.selMode) G.timer = setTimeout(() => { if (!G || G.mode !== 'wait') return; G.mode = 'held'; G.timer = 0; it.el.classList.add('g-lift'); buzz(); }, LONG);
    }, { passive: true });
    r.addEventListener('touchmove', e => {
      if (!G) return;
      if (G.mode === 'pinch') {
        if (e.touches.length < 2) return; e.preventDefault();
        const [a, c] = e.touches, k = Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY) / Math.max(1, G.d0);
        const s = Math.max(110, Math.min(280, Math.round(G.s0 * k / 10) * 10)); if (s !== P().size) { P().size = s; G.cards.style.setProperty('--cs', s + 'px'); ui.root.style.setProperty('--cs', s + 'px'); G.changed = true; }
        return;
      }
      const t = e.touches[0], dx = t.clientX - G.x0, dy = t.clientY - G.y0, ad = Math.abs(dx), av = Math.abs(dy);
      G.lastT = t;
      if (G.mode === 'wait') {
        if (ad < SLOP && av < SLOP) return;
        clearLong();
        if (G.edge && dx > 0 && ad > av) G.mode = 'edge';
        else if (ui.selMode && G.it && G.it.kind === 'd' && ad > av) { G.mode = 'scrub'; G.val = !ui.picked.has(G.it.id); G.seen = new Set(); scrubAt(G.x0, G.y0); }
        // en üstte aşağı çekince yedekleme kapatıldı: normal kaydırma gibi davranır
        else if (G.inBody && !G.hscroll && ad > av * 1.5) G.mode = 'swipe';
        else { G.mode = 'scroll'; return; }
      }
      if (G.mode === 'held') { if (ad < DRAG_SLOP && av < DRAG_SLOP) return; startDrag(t); }
      if (G.mode === 'drag') { e.preventDefault(); moveDrag(t); return; }
      if (G.mode === 'scrub') { e.preventDefault(); scrubAt(t.clientX, t.clientY); autoScroll(t.clientY); return; }
      if (G.mode === 'pull') { if (dy <= 0) { pullHide(); G.mode = 'scroll'; return; } e.preventDefault(); G.pd = dy; pullShow(dy); return; }
      if (G.mode === 'swipe' || G.mode === 'edge') { e.preventDefault(); G.dx = dx; G.dy = dy; }
    }, { passive: false });
    function endDragCancel() { try { G.ghost && G.ghost.remove(); } catch (_) {} if (G.it) G.it.el.classList.remove('g-src', 'g-lift'); if (G.over) G.over.el.classList.remove('g-drop'); G.over = null; stopAuto(); }
    const finish = cancel => e => {
      if (!G) return;
      if (G.mode === 'pinch') { if (e.touches.length) return; if (G.changed) saveLib(); G = null; return; }
      clearLong();
      const g = G; G = null;
      // Basılı tutup bırakınca menü açılmaz (menü ••• butonunda); bırakış defteri de açmaz. Basılı tutup sürüklemek klasöre taşır.
      if (g.mode === 'held') { g.it.el.classList.remove('g-lift'); swallow = Date.now() + 500; return; }
      if (g.mode === 'drag') { G = g; if (cancel) endDragCancel(); else endDrag(); G = null; swallow = Date.now() + 500; return; }
      if (g.mode === 'scrub') { stopAuto(); swallow = Date.now() + 500; return; }
      if (g.mode === 'pull') { if (!cancel && g.pd > 80) pullSync(); else pullHide(); return; }
      if ((g.mode === 'swipe' || g.mode === 'edge') && !cancel) {
        const fast = Date.now() - g.t0 < 700, far = Math.abs(g.dx || 0) > 70 && Math.abs(g.dx) > Math.abs(g.dy || 0) * 1.5;
        if (far && fast) { swallow = Date.now() + 400; if (g.mode === 'edge') goUp(); else switchTab(g.dx < 0 ? 1 : -1); }
      }
    };
    r.addEventListener('touchend', finish(false));
    r.addEventListener('touchcancel', finish(true));
  }
  /* küçük önizleme üret (açık belge) */
  async function makeThumb() {
    try {
      if (typeof pdf === 'undefined' || !pdf) return;
      const d = docById(DOC); if (!d) return;
      if (d.pages !== pdf.numPages) { d.pages = pdf.numPages; saveLib(); }
      const page = await pdf.getPage(1), v0 = page.getViewport({ scale: 1 }), sc = 600 / v0.width, vp = page.getViewport({ scale: sc });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(page, 1);
      try { const list = (typeof strokes !== 'undefined' && strokes[1]) || []; if (list.length && typeof paintStrokes === 'function') { const x = c.getContext('2d'); x.save(); paintStrokes(x, list, c.width, c.height); x.restore(); } } catch (_) {}
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (b) { await dbPut('thumbs', DOC, b); const old = thumbUrls.get(DOC); if (old) URL.revokeObjectURL(old); thumbUrls.delete(DOC); }
    } catch (_) {}
  }
  // ajanda/günlük kapakları değişince eski küçük resimler bir kez yeniden çizilir
  async function plannerThumbs() {
    const KEY = 'efnotes-thumb-modern1';
    try { if (localStorage.getItem(KEY)) return; } catch (_) { return; }
    const P = window.ajandaPlanner; if (!P || !P.render) return;
    for (const d of lib.docs || []) {
      try {
        if (d.lock) continue;
        const m = JSON.parse(raw.get(docKey(d.id, 'ajanda-pagemap-v1')) || 'null'), e = m && m.pages && m.pages[0];
        if (!e || (e.v !== 'cover' && e.v !== 'jcover')) continue;
        const c = document.createElement('canvas'); c.width = 600; c.height = Math.round(600 * P.H / P.W);
        P.render(c.getContext('2d'), e, c.width, c.height, m);
        const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (b) { await dbPut('thumbs', d.id, b); const old = thumbUrls.get(d.id); if (old) URL.revokeObjectURL(old); thumbUrls.delete(d.id); }
      } catch (_) {}
    }
    try { localStorage.setItem(KEY, '1'); } catch (_) {}
  }
  async function openLib() { relockAll(); document.body.classList.add('aj-lib-open'); ui.root.classList.add('open'); ui.cwd = ui.cwd || null; renderAll(); backupNudge(); await makeThumb(); await plannerThumbs(); renderBody(); }
  function closeLib() { closeMenu(); document.body.classList.remove('aj-lib-open'); ui.root.classList.remove('open'); }
  api.open = openLib; api.close = closeLib;

  function init() {
    build(); initSync().then(() => { if (sync.state === 'ready') scheduleSync(); });
    // belge açıldıktan sonra sayfa sayısı + kapak önizlemesi
    let tries = 0; const iv = setInterval(() => { tries++; if (typeof pdf !== 'undefined' && pdf) { clearInterval(iv); setTimeout(makeThumb, 2500); } else if (tries > 60) clearInterval(iv); }, 800);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { makeThumb(); } });
    const skip = raw.get('ajanda-skip-lib'); raw.del('ajanda-skip-lib');
    if (DOC === 'default' || !skip) openLib();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

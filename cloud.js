/* Efnotes bulut yedeği — Google Drive
   - Android uygulamasında Google izni yerel DriveAuth eklentisiyle, web sürümünde (Chrome / kurulu web uygulaması) Google
     Identity Services ile alınır. Yedekler ikisinde de aynı "Efnotes" klasörüne, aynı biçimde gider (biri ötekinin yedeğini açar).
   - İzin: drive.file — uygulama Drive'da yalnızca kendi oluşturduğu "Efnotes" klasörünü ve içindeki dosyaları görür.
   - Her defter: <id>.json.gz (yazılar, nesneler, sayfa düzeni; sıkıştırılmış) ve <id>.pdf (yalnızca PDF değişince yüklenir).
   - Fotoğraf ve stickerlar img-<kimlik> dosyaları olarak bir kez yüklenir (resimler değişmez, düzenlenen resim yeni kimlik alır).
   - Otomatik yedek günde bir kez çalışır; "Şimdi yedekle" her zaman.
   - efnotes-index.json: defter listesi. Başka cihazdan/kurulumdan gelen kayıtlar korunur; silinen defter 30 gün bulutta kalır.
   - Geri yükleme tabletteki defterleri silmez: yalnızca eksik olanlar eklenir, aynı defterin yalnızca yenisi alınır. */
(function () {
  'use strict';
  const C = window.Capacitor;
  const NATIVE = !!(C && C.isNativePlatform && C.isNativePlatform());
  // Web: yalnızca yayın adresinde (Google'a kayıtlı JavaScript kaynağı) açılır
  const WEB_CLIENT = '436594739538-o3s8bmjgrlp3oa5423sdr2sijvh7vgf0.apps.googleusercontent.com';
  const WEB = !NATIVE && (location.hostname === 'fatihegeli64-blip.github.io' || !!window.__ajWebDriveTest);
  const AVAIL = () => !!(NATIVE || WEB || window.__ajDriveAuthMock);
  const HAS_PLUGIN = () => !!(window.__ajDriveAuthMock || WEB || (NATIVE && C.isPluginAvailable && C.isPluginAvailable('DriveAuth')));
  // eklenti açılışta değil kullanılırken bulunur (bazı açılışlarda köprü henüz hazır olmuyordu)
  const plug = name => { const C = window.Capacitor; if (!C) return null; try { if (C.Plugins && C.Plugins[name] && C.isPluginAvailable && C.isPluginAvailable(name)) return C.Plugins[name]; } catch (_) {} try { if (C.registerPlugin && C.isPluginAvailable && C.isPluginAvailable(name)) return C.registerPlugin(name); } catch (e) { window.__ajRegErr = name + ': ' + (e && e.message || e); } return null; };
  let DA0 = window.__ajDriveAuthMock || null;
  const getDA = () => DA0 || (DA0 = WEB ? WebDA : plug('DriveAuth'));
  // Web izni: Google'ın açılır penceresi (yalnızca bir dokunuşla açılabilir). Erişim anahtarı ~1 saat geçerli ve sunucu olmadığı için
  // sessizce yenilenemez; saklanır (yeniden açılışta da geçerli), süresi dolunca otomatik yedek bir dokunuş bekler ("Yedeklemeyi sürdür").
  const TOKK = 'efnotes-cloud-tok';
  let gisP = null;
  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return gisP || (gisP = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = () => res(); sc.onerror = () => { gisP = null; const e = new Error('Google girişi yüklenemedi'); e.code = '7'; rej(e); }; document.head.appendChild(sc); }));
  }
  const webTok = () => { try { const t = JSON.parse(localStorage.getItem(TOKK) || 'null'); if (t && t.t && t.exp > Date.now() + 60e3) return t.t; } catch (_) {} return null; };
  const webTokDrop = () => { try { localStorage.removeItem(TOKK); } catch (_) {} };
  const WebDA = {
    async authorize(o) {
      const c = webTok(); if (c) return { accessToken: c };
      if (!o || !o.interactive) { const e = new Error('Drive yedeği için bir kez dokun'); e.code = 'WEB_TAP'; throw e; }
      await loadGis();
      return new Promise((res, rej) => {
        const fail = (m, code) => { const e = new Error(m); e.code = code; rej(e); };
        const cl = google.accounts.oauth2.initTokenClient({ client_id: WEB_CLIENT, scope: 'https://www.googleapis.com/auth/drive.file', prompt: '',
          login_hint: (st.user && st.user.emailAddress) || undefined,
          callback: r => { if (r && r.access_token) { try { localStorage.setItem(TOKK, JSON.stringify({ t: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 })); } catch (_) {} res({ accessToken: r.access_token }); }
            else fail((r && (r.error_description || r.error)) || 'Google izni alınamadı', r && r.error === 'access_denied' ? 'CANCELED' : 'NO_TOKEN'); },
          error_callback: e => fail(e && e.type === 'popup_failed_to_open' ? 'Google penceresi açılamadı (açılır pencere engellendi)' : 'Google penceresi kapandı', e && e.type === 'popup_closed' ? 'CANCELED' : 'POPUP') });
        cl.requestAccessToken();
      });
    }
  };

  const KEY = 'efnotes-cloud-v1', API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER = 'Efnotes', INDEX = 'efnotes-index.json', KEEP_DELETED = 30 * 864e5, DAY = 864e5, DELAY = 60000;
  const st = load();
  function load() {
    const d = { on: false, wifi: true, auto: true, files: {}, deleted: {}, imgs: {} };
    try { return Object.assign(d, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { return d; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {} }
  const L = () => window.ajandaLib;
  const toast = m => { try { L().toast(m); } catch (_) {} };
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 500 }) : setTimeout(r, 30)));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Hata metinleri ---------- */
  function msg(e) {
    const c = e && e.code != null ? String(e.code) : '';
    if (c === 'CANCELED' || c === '16' || c === '12501') return 'Giriş iptal edildi';
    if (c === 'NEEDS_CONSENT') return 'Google izni sona ermiş, yeniden giriş yap';
    if (c === '10') return 'Google ayarı eşleşmiyor (paket adı veya SHA-1)';
    if (c === '7' || (e && e.name === 'TypeError')) return 'İnternet bağlantısı yok';
    if (e && e.reason === 'storageQuotaExceeded') return 'Google Drive alanı dolu';
    return String((e && e.message) || e || 'Bilinmeyen hata').slice(0, 140);
  }

  /* ---------- Google erişim anahtarı ---------- */
  let token = null, tokenAt = 0;
  async function getToken(interactive) {
    if (WEB) { const c = webTok(); if (c) return (token = c); token = null; }   // web: geçerlilik saklanan bitiş zamanından
    else if (token && Date.now() - tokenAt < 40 * 60e3) return token;
    const DA = getDA();
    if (!DA || !HAS_PLUGIN()) { const e = new Error(WEB ? 'Google girişi kullanılamıyor' : 'Bulut yedeği için güncel APK gerekli' + (window.__ajRegErr ? ' (' + window.__ajRegErr + ')' : '')); e.code = 'NO_PLUGIN'; throw e; }
    const r = await DA.authorize({ interactive: !!interactive });
    token = r && r.accessToken; tokenAt = Date.now();
    if (!token) { const e = new Error('Google erişim anahtarı alınamadı'); e.code = 'NO_TOKEN'; throw e; }
    return token;
  }
  async function httpErr(r) {
    let m = '', reason = '';
    try { const j = await r.json(); m = j.error && j.error.message || ''; reason = j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason || ''; } catch (_) {}
    const e = new Error(m || ('Drive hatası ' + r.status)); e.status = r.status; e.reason = reason; return e;
  }
  async function req(url, opt = {}, again = true) {
    const t = await getToken(false);
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({}, opt.headers || {}, { Authorization: 'Bearer ' + t }) }));
    if (r.status === 401 && again) { token = null; if (WEB) webTokDrop(); return req(url, opt, false); }
    if (!r.ok) throw await httpErr(r);
    return r;
  }

  /* ---------- Drive: klasör, yükleme, indirme ---------- */
  async function folderId() {
    if (st.folder) {
      try { const f = await (await req(`${API}/files/${st.folder}?fields=id,trashed`)).json(); if (!f.trashed) return st.folder; }
      catch (e) { if (e.status !== 404) throw e; }
      st.folder = null; st.index = null;
    }
    const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const l = await (await req(`${API}/files?q=${q}&fields=files(id)&spaces=drive`)).json();
    if (l.files && l.files[0]) st.folder = l.files[0].id;
    else st.folder = (await (await req(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    save(); return st.folder;
  }
  async function uploadOnce(name, blob, mime, id) {
    const meta = id ? { name } : { name, parents: [await folderId()] };
    const path = `${UP}/files${id ? '/' + id : ''}`, method = id ? 'PATCH' : 'POST';
    // Büyük dosyalar için "devam ettirilebilir" yükleme; oturum adresi okunamazsa tek parça (multipart) yükleme
    const init = await req(`${path}?uploadType=resumable&fields=id`, { method, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify(meta) });
    const loc = init.headers.get('Location');
    if (loc) {
      const r = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': mime }, body: blob });
      if (!r.ok) throw await httpErr(r);
      return (await r.json()).id;
    }
    const bd = 'efnotes' + Math.random().toString(36).slice(2);
    const body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${bd}--`]);
    return (await (await req(`${path}?uploadType=multipart&fields=id`, { method, headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body })).json()).id;
  }
  async function upload(name, blob, mime, id) {
    try { return await uploadOnce(name, blob, mime, id); }
    catch (e) { if (id && e.status === 404) return uploadOnce(name, blob, mime, null); throw e; } // bulutta silinmişse yeniden oluştur
  }
  // Defter dosyaları sıkıştırılarak (gzip) yüklenir; PDF ve görseller zaten sıkıştırılmış olduğundan olduğu gibi kalır.
  // Sıkıştırma olmazsa dosya düz yüklenir. İndirirken ilk baytlara bakılır: eski düz yedekler de açılır.
  async function gzip(blob) {
    try { if (typeof CompressionStream === 'undefined') return null; const g = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob(); return g && g.size ? g : null; } catch (_) { return null; }
  }
  async function readJson(blob) {
    const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (h[0] === 0x1f && h[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Bu cihaz sıkıştırılmış yedeği açamıyor');
      return JSON.parse(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text());
    }
    return JSON.parse(await blob.text());
  }
  const download = async (id, kind) => { const r = await req(`${API}/files/${id}?alt=media`); return kind === 'json' ? readJson(await r.blob()) : r.blob(); };
  async function pdfSig(b) {
    const n = b.size, a = new Uint8Array(await b.slice(0, 65536).arrayBuffer()), z = new Uint8Array(await b.slice(Math.max(0, n - 65536)).arrayBuffer());
    let h = 2166136261; for (const x of [a, z]) for (let i = 0; i < x.length; i += 5) { h ^= x[i]; h = Math.imul(h, 16777619); }
    return n + ':' + (h >>> 0).toString(36);
  }
  async function readIndex() {
    if (!st.index) {
      const q = encodeURIComponent(`name='${INDEX}' and '${await folderId()}' in parents and trashed=false`);
      const l = await (await req(`${API}/files?q=${q}&fields=files(id)&spaces=drive`)).json();
      if (!l.files || !l.files[0]) return null;
      st.index = l.files[0].id; save();
    }
    try { return await download(st.index, 'json'); }
    catch (e) { if (e.status === 404) { st.index = null; save(); return null; } throw e; }
  }
  async function quota() {
    try {
      const a = await (await req(`${API}/about?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage)`)).json();
      st.user = a.user || st.user; st.quota = a.storageQuota || null; save();
    } catch (e) { console.warn('drive about', e); }
  }

  /* ---------- Yedekleme ---------- */
  let busy = false, timer = 0, timerAt = 0, prog = null, status = '';
  const wifiOk = () => { if (!st.wifi) return true; const c = navigator.connection; if (!c || !c.type || c.type === 'unknown' || c.type === 'none') return true; return c.type === 'wifi' || c.type === 'ethernet'; };
  // defter açıkken (yazarken) otomatik yazma yapılmaz: kütüphaneye dönünce ya da uygulama arka plana geçince yapılır
  const busyNow = () => { try { return (typeof turning !== 'undefined' && turning) || (typeof pointers !== 'undefined' && pointers.size > 0) || (!document.hidden && !document.body.classList.contains('aj-lib-open')); } catch (_) { return false; } };
  const due = () => !st.last || Date.now() - st.last >= DAY;
  const nextAt = () => (st.last || 0) + DAY;
  // Otomatik yedek günde bir: son yedekten 24 saat geçmeden çalışmaz; geçtiyse değişiklikten 1 dk sonra çalışır
  function schedule(ms) {
    if (!st.on || !st.auto || !HAS_PLUGIN()) return;
    const wait = due() ? (ms == null ? DELAY : ms) : Math.max(DELAY, nextAt() - Date.now());
    if (timer && timerAt && timerAt <= Date.now() + wait) return; // daha erken kurulmuş zamanlayıcı ertelenmez
    clearTimeout(timer); timerAt = Date.now() + wait;
    timer = setTimeout(() => { timer = 0; timerAt = 0; if (due() && pending()) run(false); else schedule(); }, Math.min(wait, 2147e6));
  }
  const pending = () => { const l = L(); if (!l) return 0; return l.lib.docs.filter(d => d.id !== 'default' && (!st.files[d.id] || !st.files[d.id].json || (st.files[d.id].at || 0) < (d.modified || 0))).length; };

  async function run(manual) {
    if (!st.on || busy || !L()) return 0;
    if (!navigator.onLine) { status = 'offline'; paint(); if (manual) toast('İnternet bağlantısı yok'); return 0; }
    if (!manual && !wifiOk()) { status = 'wifi'; paint(); return 0; }
    if (!manual && busyNow()) { schedule(20000); return 0; }
    if (manual && WEB) { try { await getToken(true); } catch (e) { if (e && e.code !== 'CANCELED') toast('Google izni alınamadı: ' + msg(e)); return 0; } }
    busy = true; status = ''; let n = 0;
    try {
      await folderId();
      const lib = L().lib, docs = lib.docs.filter(d => d.id !== 'default');
      const todo = docs.filter(d => !st.files[d.id] || !st.files[d.id].json || (st.files[d.id].at || 0) < (d.modified || 0));
      prog = { done: 0, total: todo.length }; paint();
      for (const d of todo) {
        const stamp = d.modified || Date.now();
        const { payload, pdf } = await L().exportDoc(d.id, { embedPdf: false, embedImages: false });
        for (const iid of payload.imageIds || []) {
          if (st.imgs[iid]) continue;
          const b = await L().imgGet(iid); if (!b) continue;
          st.imgs[iid] = await upload('img-' + iid, b, b.type || 'image/png', null); save();
        }
        const f = st.files[d.id] = Object.assign({}, st.files[d.id] || {});
        const raw = new Blob([JSON.stringify(payload)], { type: 'application/json' }), gz = await gzip(raw), jb = gz || raw;
        f.json = await upload(d.id + (gz ? '.json.gz' : '.json'), jb, gz ? 'application/gzip' : 'application/json', f.json);
        if (pdf) { const sig = await pdfSig(pdf); if (sig !== f.sig || !f.pdf) { f.pdf = await upload(d.id + '.pdf', pdf, 'application/pdf', f.pdf); f.sig = sig; } }
        f.at = stamp; f.imgs = (payload.imageIds || []).slice();
        let isz = 0; for (const iid of f.imgs) { const b = await L().imgGet(iid); if (b) isz += b.size; }
        f.size = jb.size + (pdf ? pdf.size : 0) + isz;
        delete st.deleted[d.id]; save(); n++; prog.done++; paint(); await idle();
      }
      // Bu cihazda silinen defterler: önce "silindi" işaretlenir, 30 gün sonra buluttan da kaldırılır
      const ids = new Set(docs.map(d => d.id)), purged = [];
      for (const id of Object.keys(st.files)) if (!ids.has(id)) { st.deleted[id] = { at: Date.now(), f: st.files[id] }; delete st.files[id]; }
      for (const [id, x] of Object.entries(st.deleted)) {
        if (Date.now() - x.at < KEEP_DELETED) continue;
        for (const fid of [x.f && x.f.json, x.f && x.f.pdf]) if (fid) { try { await req(`${API}/files/${fid}`, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; } }
        delete st.deleted[id]; purged.push(id);
      }
      if (n || purged.length || !st.index || manual) await writeIndex(docs, purged);
      st.last = Date.now(); st.err = ''; save();
      if (manual || !st.quota) await quota();
      if (manual) toast(n ? n + ' defter buluta yedeklendi' : 'Bulut yedeği güncel');
    } catch (e) {
      if (e && e.code === 'WEB_TAP') { status = 'tap'; schedule(10 * 60000); return n; }   // web: izin süresi doldu, bir dokunuş bekleniyor (hata değil)
      console.warn('bulut yedeği', e); st.err = msg(e); save();
      if (e && e.code === 'NEEDS_CONSENT') status = 'consent';
      if (manual) toast('Yedeklenemedi: ' + st.err); else schedule(5 * 60000);
    } finally { busy = false; prog = null; paint(); }
    return n;
  }
  async function writeIndex(docs, purged) {
    const old = (await readIndex()) || { docs: {}, folders: [] };
    const out = { format: 'efnotes-cloud', v: 1, updated: Date.now(), docs: Object.assign({}, old.docs || {}), folders: (old.folders || []).slice(), images: Object.assign({}, old.images || {}, st.imgs) };
    const lib = L().lib;
    for (const f of lib.folders || []) { const i = out.folders.findIndex(x => x.id === f.id); if (i < 0) out.folders.push(f); else out.folders[i] = f; }
    for (const d of docs) {
      const f = st.files[d.id]; if (!f || !f.json) continue;
      out.docs[d.id] = { title: d.title, modified: f.at, json: f.json, pdf: f.pdf || null, size: f.size || 0, folder: d.folder || null, imgs: f.imgs || [] };
    }
    for (const [id, x] of Object.entries(st.deleted)) if (out.docs[id]) out.docs[id].deleted = x.at;
    for (const id of purged || []) delete out.docs[id];
    // Hiçbir defterin (silinmiş ama henüz kaldırılmamış olanlar dahil) kullanmadığı resimler buluttan da kaldırılır
    const used = new Set(); for (const x of Object.values(out.docs)) for (const iid of x.imgs || []) used.add(iid);
    const known = Object.values(out.docs).every(x => Array.isArray(x.imgs));
    if (known) for (const [iid, fid] of Object.entries(out.images)) {
      if (used.has(iid)) continue;
      try { await req(`${API}/files/${fid}`, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; }
      delete out.images[iid]; delete st.imgs[iid];
    }
    st.index = await upload(INDEX, new Blob([JSON.stringify(out)], { type: 'application/json' }), 'application/json', st.index);
    save();
  }

  /* ---------- Geri yükleme ---------- */
  function restorePlan(idx) {
    const lib = L().lib, local = new Map(lib.docs.map(d => [d.id, d]));
    const list = Object.entries((idx && idx.docs) || {}).filter(([, x]) => !x.deleted && x.json);
    return { list, todo: list.filter(([id, x]) => !local.has(id) || (local.get(id).modified || 0) < (x.modified || 0)) };
  }
  // Google Drive ile aynı birimler (15 GB = 15 × 1024³ bayt)
  const mb = n => { const G = 1073741824, M = 1048576, f = x => (Math.round(x * 10) / 10).toString().replace('.', ','); return n >= G ? f(n / G) + ' GB' : f(Math.max(0.1, n / M)) + ' MB'; };
  const when = t => { const d = new Date(t); return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); };

  async function restore() {
    if (busy) return toast('Bulut işlemi sürüyor, biraz bekle');
    if (WEB) { try { await getToken(true); } catch (e) { if (e && e.code !== 'CANCELED') toast('Google izni alınamadı: ' + msg(e)); return; } }
    let idx;
    try { busy = true; paint(); idx = await readIndex(); } catch (e) { toast('Bulut okunamadı: ' + msg(e)); return; } finally { busy = false; paint(); }
    const { list, todo } = restorePlan(idx);
    if (!list.length) return toast('Bulutta yedek bulunamadı');
    const size = todo.reduce((s, [, x]) => s + (x.size || 0), 0);
    const ok = await L().modal((box, done) => {
      box.innerHTML = `<h3>Buluttan geri yükle</h3><p style="margin:0 0 10px;color:var(--ink2)">Google Drive'daki yedek bulundu.</p>
        <div class="ajcr"><span>Yedek tarihi</span><b>${esc(when(idx.updated || Date.now()))}</b></div>
        <div class="ajcr"><span>Buluttaki defter</span><b>${list.length}</b></div>
        <div class="ajcr"><span>Gelecek defter</span><b>${todo.length}${todo.length ? ' · ' + mb(size) : ''}</b></div>
        <p style="margin:12px 0 14px;color:var(--ink2);font-size:13.5px">${todo.length ? 'Tabletteki defterlere dokunulmaz; yedekte olup burada olmayanlar eklenir, aynı defterin yalnızca yeni olanı tutulur. Önce tabletine otomatik yedek alınır.' : 'Tabletteki defterlerin hepsi buluttakiyle aynı ya da daha yeni.'}</p>
        <div class="btns"><button data-x>${todo.length ? 'Vazgeç' : 'Tamam'}</button>${todo.length ? '<button class="pri" data-o>Geri yükle</button>' : ''}</div>`;
      box.querySelector('[data-x]').onclick = () => done(false); const o = box.querySelector('[data-o]'); if (o) o.onclick = () => done(true);
    });
    if (!ok) return;
    busy = true; prog = { done: 0, total: todo.length, restore: true }; paint();
    let n = 0;
    try {
      const lib = L().lib;
      if (lib.docs.some(d => d.id !== 'default')) { toast('Önce tabletine yedek alınıyor…'); await L().localBackup('Efnotes/geri-yukleme-oncesi-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')); }
      for (const f of idx.folders || []) if (!lib.folders.find(x => x.id === f.id)) lib.folders.push(f);
      for (const [id, x] of todo) {
        toast('Geri yükleniyor · ' + (prog.done + 1) + '/' + todo.length + ' defter');
        const p = await download(x.json, 'json'); const pdf = x.pdf ? await download(x.pdf, 'blob') : null;
        for (const iid of p.imageIds || x.imgs || []) {
          const fid = (idx.images || {})[iid]; if (!fid || await L().imgGet(iid)) continue;
          await L().imgPut(iid, await download(fid, 'blob')); st.imgs[iid] = fid;
        }
        const nid = await L().importPayload(p, pdf, { overwriteId: true });
        const d = lib.docs.find(z => z.id === nid);
        if (d && x.folder && lib.folders.find(f => f.id === x.folder)) d.folder = x.folder;
        st.files[nid] = { json: x.json, pdf: x.pdf || null, sig: pdf ? await pdfSig(pdf) : null, at: d ? d.modified : x.modified, size: x.size || 0, imgs: (p.imageIds || x.imgs || []).slice() };
        save(); n++; prog.done++; paint(); await idle();
      }
      L().save(); L().refresh();
      toast(n + ' defter geri yüklendi');
    } catch (e) { console.warn('geri yükleme', e); toast('Geri yükleme durdu: ' + msg(e) + (n ? ' (' + n + ' defter geldi)' : '')); L().save(); L().refresh(); }
    finally { busy = false; prog = null; paint(); }
  }

  /* ---------- Giriş / çıkış ---------- */
  async function signIn() {
    if (!HAS_PLUGIN()) return toast('Bulut yedeği için güncel APK gerekli');
    try {
      token = null; if (WEB) webTokDrop(); await getToken(true);
      const prev = st.user && st.user.emailAddress;
      await quota();
      if (prev && st.user && st.user.emailAddress && prev !== st.user.emailAddress) Object.assign(st, { files: {}, deleted: {}, imgs: {}, folder: null, index: null, last: 0 });
      st.on = true; st.err = ''; status = ''; save(); paint();
      toast('Google hesabı bağlandı');
      let idx = null; try { idx = await readIndex(); } catch (_) {}
      if (idx && restorePlan(idx).todo.length) await restore();
      schedule(3000);
    } catch (e) { if (e && (e.code === 'CANCELED' || e.code === '16' || e.code === '12501')) return; toast('Giriş yapılamadı: ' + msg(e)); }
  }
  async function signOut() {
    const ok = await L().confirm('Çıkış yapılsın mı?', 'Bulut yedeği durur. Drive\'daki yedeklerin silinmez; yeniden giriş yapınca kaldığı yerden devam eder.', 'Çıkış yap', true);
    if (!ok) return;
    const t = token;
    clearTimeout(timer); timer = 0; timerAt = 0; token = null; if (WEB) webTokDrop();
    Object.assign(st, { on: false, user: null, quota: null, files: {}, deleted: {}, imgs: {}, folder: null, index: null, last: 0, err: '' }); save();
    if (t) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); } catch (_) {} }
    paint(); toast('Çıkış yapıldı');
  }

  /* ---------- Arayüz ---------- */
  let slot = null;
  const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return 'az önce'; if (s < 3600) return Math.floor(s / 60) + ' dk önce'; if (s < 86400) return Math.floor(s / 3600) + ' sa önce'; return Math.floor(s / 86400) + ' gün önce'; };
  const GLOGO = '<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.5-9.5 6.5-16.1z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.6-3.9-12.3-9.1H4.4v5.7A22 22 0 0 0 24 46z"/><path fill="#FBBC05" d="M11.7 28.1a13 13 0 0 1 0-8.2v-5.7H4.4a22 22 0 0 0 0 19.6z"/><path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3A22 22 0 0 0 4.4 14.2l7.3 5.7c1.7-5.2 6.6-9.1 12.3-9.1z"/></svg>';
  function lastLine() {
    if (busy && prog) return `<span class="ajc-busy">${prog.restore ? 'Geri yükleniyor' : 'Yedekleniyor'} · ${prog.done}/${prog.total} defter</span>`;
    if (busy) return '<span class="ajc-busy">Bulutla bağlantı kuruluyor…</span>';
    if (status === 'consent') return '<span class="ajc-err">Google izni sona ermiş · yeniden giriş yap</span>';
    if (status === 'tap') return '<span class="ajc-wait">Yedeklemek için dokun</span>' + (pending() ? ' · ' + pending() + ' defter bekliyor' : '');
    if (st.err) return `<span class="ajc-err">${esc(st.err)}</span>`;
    if (status === 'offline') return 'İnternet bekleniyor';
    if (status === 'wifi' && pending()) return 'Wi‑Fi bekleniyor · ' + pending() + ' defter';
    const lib = L() && L().lib, n = lib ? lib.docs.filter(d => d.id !== 'default').length : 0;
    const size = Object.values(st.files).reduce((s, f) => s + (f.size || 0), 0);
    if (!st.last) return 'Henüz yedek alınmadı';
    const p = pending(), nx = new Date(nextAt()), today = new Date().toDateString() === nx.toDateString();
    const nextTxt = st.auto ? ' · sonraki yedek ' + (due() ? 'birazdan' : (today ? 'bugün ' : 'yarın ') + nx.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })) : '';
    return (p ? `<span class="ajc-wait">${p} defter bekliyor</span>${nextTxt}` : '<span class="ajc-ok">Güncel</span>') + ' · ' + ago(st.last) + ' · ' + n + ' defter · ' + mb(size);
  }
  const CHV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  const avatar = (u, cls) => { const nm = (u && u.displayName) || 'Google hesabı', ini = (nm.trim()[0] || 'G').toUpperCase(); return u && u.photoLink ? `<img class="${cls}" src="${esc(u.photoLink)}" alt="" referrerpolicy="no-referrer">` : `<i class="${cls}">${esc(ini)}</i>`; };
  const CLOUDP = '<path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>';
  // Ayarlar → Yedekleme: "Bulut yedeği" satırı (ayrıntılar bulut penceresinde)
  function render(el) {
    slot = el || slot; if (!slot) return;
    const IC = window.ajandaSetIcon || (() => '');
    let h;
    if (!AVAIL()) h = `<div class="srw ajc-note">${IC('#3b82d6', CLOUDP)}Bulut yedeği<span class="v">Android uygulamasında</span></div>`;
    else h = `<button type="button" class="srw ajc-row" id="ajcOpen">${IC('#3b82d6', CLOUDP)}<span class="ajc-t">Bulut yedeği<small id="ajcLast">${st.on ? lastLine() : 'Kapalı · Google ile giriş yapılmadı'}</small></span><span class="v">${CHV}</span></button>`;
    slot.innerHTML = h;
    const $ = s => slot.querySelector(s);
    if ($('#ajcOpen')) $('#ajcOpen').onclick = e => panel(e.currentTarget);
  }
  // Ayarlar en üstü: hesap kartı
  let accSlot = null;
  function renderAcc(el) {
    accSlot = el || accSlot; if (!accSlot) return;
    if (!AVAIL()) { accSlot.innerHTML = ''; return; }
    if (!st.on) {
      accSlot.innerHTML = HAS_PLUGIN() ? `<div class="scard ajc-accard"><div class="ajc-inbox"><button type="button" class="ajc-g" id="ajaIn">${GLOGO}<span>Google ile giriş yap</span></button><small>Defterlerin kendi Google Drive'ına yedeklenir</small></div></div>` : '';
    } else {
      const u = st.user || {};
      let k = null; try { k = window.ajandaKlasor && window.ajandaKlasor.state(); } catch (_) {}
      const cOk = !busy && !st.err && status !== 'consent' && !!st.last && !pending();
      const kOk = !!(k && k.on && !k.err && !k.izin && window.ajandaKlasor.pending && !window.ajandaKlasor.pending());
      const sub = status === 'tap' ? '<span class="ajc-wait">Yedeklemek için dokun</span>' : cOk && kOk ? '<span class="ajc-ok">Bulut ve cihaz yedeği güncel</span>' : cOk ? '<span class="ajc-ok">Bulut yedeği güncel</span>' : esc(u.emailAddress || '');
      accSlot.innerHTML = `<div class="scard ajc-accard"><button type="button" class="srw ajc-acc2" id="ajaOpen">${avatar(u, 'ajc-av2')}<span class="ajc-t"><b>${esc(u.displayName || 'Google hesabı')}</b><small>${sub}</small></span><span class="v">${CHV}</span></button></div>`;
    }
    const $ = s => accSlot.querySelector(s);
    if ($('#ajaIn')) $('#ajaIn').onclick = signIn;
    if ($('#ajaOpen')) $('#ajaOpen').onclick = e => panel(e.currentTarget);
  }

  /* ---------- Bulut penceresi: kütüphanedeki bulut düğmesinden ya da ayarlardaki hesap satırından açılır ---------- */
  let pop = null, popAnchor = null;
  function closePanel() { if (pop) { pop.remove(); pop = null; popAnchor = null; document.removeEventListener('pointerdown', outside, true); } }
  function outside(e) { if (pop && !pop.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePanel(); }
  function panelHtml() {
    const sw = (on, id, lbl) => `<button type="button" class="ajp-sw${on ? ' on' : ''}" id="${id}" aria-label="${lbl}"></button>`;
    const ti = (bg, fg, p) => `<span class="ajp-ti" style="background:${bg};color:${fg}"><svg viewBox="0 0 24 24">${p}</svg></span>`;
    if (!AVAIL()) return `<div class="ajp-hd">${ti('#e3edfb', '#2f5fb0', '<path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>')}<div><b>Bulut yedeği</b><small>Android uygulamasında kullanılabilir</small></div></div>`;
    if (!st.on) return `<div class="ajp-hd">${ti('#e3edfb', '#2f5fb0', '<path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>')}<div><b>Bulut yedeği</b><small>Defterlerin kendi Google Drive'ına yedeklenir</small></div></div>
      ${HAS_PLUGIN() ? `<button type="button" class="ajc-g" id="ajpIn">${GLOGO}<span>Google ile devam et</span></button>` : '<small class="ajp-err">Bulut yedeği için güncel APK gerekli</small>'}`;
    const u = st.user || {}, q = st.quota, used = q && +q.usage, lim = q && +q.limit;
    return `<div class="ajp-hd">${avatar(u, 'ajp-av')}<div><b>${esc(u.displayName || 'Google hesabı')}</b><small>${esc(u.emailAddress || '')}</small></div></div>
      <div class="ajp-rw">${ti('#d9efd4', '#3b7a36', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>')}<span class="ajp-t">Son yedek<small id="ajpLast">${lastLine()}</small></span></div>
      <div class="ajp-rw">${ti('#e3edfb', '#2f5fb0', '<path d="M20 11a8 8 0 0 0-14.9-4M4 4v4h4M4 13a8 8 0 0 0 14.9 4M20 20v-4h-4"/>')}<span class="ajp-t">Otomatik yedek<small>Günde bir kez</small></span>${sw(st.auto, 'ajpAuto', 'Otomatik yedek')}</div>
      <div class="ajp-rw">${ti('#ebe6f5', '#5e4590', '<path d="M5 10a10 10 0 0 1 14 0M8 13.5a5.5 5.5 0 0 1 8 0"/><circle cx="12" cy="17" r="1.2"/>')}<span class="ajp-t">Sadece Wi‑Fi ile</span>${sw(st.wifi, 'ajpWifi', 'Sadece Wi-Fi ile')}</div>
      ${lim ? `<div class="ajp-rw">${ti('#fdf0c4', '#9a6a00', '<ellipse cx="12" cy="6.5" rx="7" ry="2.5"/><path d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11"/>')}<span class="ajp-t">Drive alanı<small>${mb(used)} / ${mb(lim)}</small></span></div>` : ''}
      ${status === 'consent' ? `<button type="button" class="ajc-g" id="ajpIn">${GLOGO}<span>Yeniden giriş yap</span></button>` : ''}
      ${status === 'tap' ? `<button type="button" class="ajc-g" id="ajpTap">${GLOGO}<span>Yedeklemeyi sürdür</span></button>` : ''}
      ${WEB ? '<small class="ajp-webn">Web sürümünde Google izni yaklaşık 1 saat geçerli; süresi dolunca yedek için bir dokunuş yeter.</small>' : ''}
      <div class="ajp-btns"><button type="button" class="ajp-b pri" id="ajpNow"${busy ? ' disabled' : ''}>Şimdi yedekle</button><button type="button" class="ajp-b" id="ajpRes"${busy ? ' disabled' : ''}>Geri yükle</button></div>
      <button type="button" class="ajp-out" id="ajpOut">Çıkış yap</button>`;
  }
  function fillPanel() {
    if (!pop) return;
    pop.innerHTML = panelHtml();
    const $ = s => pop.querySelector(s);
    if ($('#ajpIn')) $('#ajpIn').onclick = () => signIn();
    if ($('#ajpOut')) $('#ajpOut').onclick = () => { closePanel(); signOut(); };
    if ($('#ajpTap')) $('#ajpTap').onclick = () => run(true);
    if ($('#ajpNow')) $('#ajpNow').onclick = () => run(true);
    if ($('#ajpRes')) $('#ajpRes').onclick = () => { closePanel(); restore(); };
    if ($('#ajpAuto')) $('#ajpAuto').onclick = () => { st.auto = !st.auto; save(); if (st.auto) schedule(3000); else { clearTimeout(timer); timer = 0; timerAt = 0; } paint(); };
    if ($('#ajpWifi')) $('#ajpWifi').onclick = () => { st.wifi = !st.wifi; save(); if (!st.wifi) schedule(3000); paint(); };
  }
  function placePanel() {
    if (!pop || !popAnchor) return;
    const r = popAnchor.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
    let x = Math.min(innerWidth - w - 10, Math.max(10, r.right - w)), y = r.bottom + 8;
    if (y + hh > innerHeight - 10) y = Math.max(10, r.top - hh - 8);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  }
  function panel(anchor) {
    if (pop && popAnchor === anchor) { closePanel(); return; }
    closePanel(); try { window.ajandaKlasor && window.ajandaKlasor.closePanel && window.ajandaKlasor.closePanel(); } catch (_) {}
    pop = document.createElement('div'); pop.id = 'ajCloudPop'; popAnchor = anchor || null;
    document.body.appendChild(pop); fillPanel();
    if (!popAnchor) { pop.style.left = Math.max(10, (innerWidth - pop.offsetWidth) / 2) + 'px'; pop.style.top = '80px'; } else placePanel();
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  function paint() {
    if (slot && slot.isConnected) render(slot);
    if (accSlot && accSlot.isConnected) renderAcc(accSlot);
    if (pop && pop.isConnected) { fillPanel(); placePanel(); }
    // Durum <html> sınıflarında tutulur: kütüphane üst çubuğu yeniden çizilse de düğme doğru görünür
    const h = document.documentElement.classList;
    h.toggle('ajc-app', AVAIL());
    h.toggle('ajc-on', !!st.on);
    h.toggle('ajc-busy', busy);
    h.toggle('ajc-bad', !!st.on && !!(st.err || status === 'consent'));
    h.toggle('ajc-ok', !!st.on && !busy && !st.err && status !== 'consent' && !!st.last && !pending());
  }

  const css = document.createElement('style'); css.id = 'ajCloudCss';
  css.textContent = `
  #ajSlotCloud .ajc-inbox,#ajSlotAcc .ajc-inbox{padding:14px 14px 12px;text-align:center}
  #ajSlotAcc .ajc-accard{margin-bottom:4px}
  html body #ajSlotAcc .ajc-g{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;height:48px;border-radius:24px!important;border:1px solid #dadce0!important;background:#fff!important;color:#1f1f1f!important;font:500 15.5px system-ui;box-shadow:0 1px 2px rgba(60,64,67,.12)!important;padding:0 16px}
  #ajSlotAcc .ajc-g svg{width:20px;height:20px;flex:0 0 20px}
  #ajSlotAcc .ajc-inbox small{display:block;margin-top:8px;font-size:12.5px;color:var(--muted,#8a8ba6)}
  html body #ajSet #ajSlotAcc .ajc-acc2{min-height:64px}
  #ajSlotAcc .ajc-av2{width:42px;height:42px;border-radius:50%;flex:0 0 42px;object-fit:cover;background:#3b82d6;color:#fff;display:grid;place-items:center;font:600 18px system-ui;font-style:normal}
  #ajSlotAcc .ajc-t{flex:1;display:flex;flex-direction:column;min-width:0}#ajSlotAcc .ajc-t b{font:600 16px system-ui}
  #ajSlotAcc .ajc-t small{font-size:12.5px;color:var(--muted,#8a8ba6);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ajSlotAcc .ajc-ok{color:#23985c;font-weight:600}
  #ajSlotAcc .srw::before{display:none}
  html body #ajSlotCloud .ajc-g,html body :is(#ajCloudPop,#ajKlasorPop) .ajc-g{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;height:48px;border-radius:24px!important;border:1px solid #dadce0!important;background:#fff!important;color:#1f1f1f!important;font:500 15.5px system-ui;box-shadow:0 1px 2px rgba(60,64,67,.12)!important;padding:0 16px}
  #ajSlotCloud .ajc-g svg,:is(#ajCloudPop,#ajKlasorPop) .ajc-g svg{width:20px;height:20px;flex:0 0 20px}
  html body #ajSlotCloud .ajc-g:active,html body :is(#ajCloudPop,#ajKlasorPop) .ajc-g:active{background:#f3f4f6!important;color:#1f1f1f!important}
  #ajSlotCloud .ajc-inbox small{display:block;margin-top:8px;font-size:12.5px;color:var(--muted,#8a8ba6)}
  #ajSlotCloud .ajc-av{width:30px;height:30px;border-radius:50%;flex:0 0 30px;object-fit:cover;background:#3b82d6;color:#fff;display:grid;place-items:center;font:600 14px system-ui;font-style:normal}
  #ajSlotCloud .ajc-t small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  :is(#ajCloudPop,#ajKlasorPop){position:fixed;z-index:2147483600;width:min(320px,calc(100vw - 20px));box-sizing:border-box;background:var(--card,#fff);color:var(--ink,#2a2233);border-radius:18px;padding:14px;box-shadow:0 12px 36px rgba(30,32,70,.22),0 0 0 1px rgba(30,32,70,.06);font:14px system-ui;-webkit-tap-highlight-color:transparent}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-hd{display:flex;align-items:center;gap:11px;margin-bottom:8px}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-hd b{display:block;font:600 15px system-ui}:is(#ajCloudPop,#ajKlasorPop) .ajp-hd small{display:block;font-size:12.5px;color:var(--muted,#8a8ba6);overflow:hidden;text-overflow:ellipsis}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-hd>div{min-width:0}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-hd .ajp-ti{width:40px;height:40px;flex-basis:40px;border-radius:12px}:is(#ajCloudPop,#ajKlasorPop) .ajp-hd .ajp-ti svg{width:22px;height:22px}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-av{width:40px;height:40px;border-radius:50%;flex:0 0 40px;object-fit:cover;background:#3b82d6;color:#fff;display:grid;place-items:center;font:600 17px system-ui;font-style:normal}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-rw{display:flex;align-items:center;gap:11px;padding:8px 0;border-top:1px solid var(--line,#f0eaf1)}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-ti{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:0 0 28px}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-ti svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-t{flex:1;min-width:0}:is(#ajCloudPop,#ajKlasorPop) .ajp-t small{display:block;font-size:12px;color:var(--muted,#8a8ba6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  :is(#ajCloudPop,#ajKlasorPop) .ajc-ok{color:#23985c;font-weight:600}:is(#ajCloudPop,#ajKlasorPop) .ajc-err,:is(#ajCloudPop,#ajKlasorPop) .ajp-err{color:#d0424f}:is(#ajCloudPop,#ajKlasorPop) .ajc-wait{color:#b7791f;font-weight:600}:is(#ajCloudPop,#ajKlasorPop) .ajc-busy{color:#5b4ce0;font-weight:600}
  html body :is(#ajCloudPop,#ajKlasorPop) .ajp-sw{position:relative;width:40px;height:24px;border-radius:12px;background:#d9d2dd!important;border:0!important;padding:0!important;flex:0 0 40px;min-height:0!important}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-sw::after{content:"";position:absolute;left:2px;top:2px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s}
  html body :is(#ajCloudPop,#ajKlasorPop) .ajp-sw.on{background:var(--accent,#5b4ce0)!important}:is(#ajCloudPop,#ajKlasorPop) .ajp-sw.on::after{transform:translateX(16px)}
  :is(#ajCloudPop,#ajKlasorPop) .ajp-btns{display:flex;gap:8px;margin-top:10px}
  html body :is(#ajCloudPop,#ajKlasorPop) .ajp-b{flex:1;height:42px;border-radius:12px;border:0!important;background:#f1eef3!important;color:#2a2233!important;font:600 14px system-ui;min-height:0!important}
  html body :is(#ajCloudPop,#ajKlasorPop) .ajp-b.pri{background:var(--accent,#5b4ce0)!important;color:#fff!important}html body :is(#ajCloudPop,#ajKlasorPop) .ajp-b:disabled{opacity:.5}
  html body :is(#ajCloudPop,#ajKlasorPop) .ajp-out{display:block;width:100%;height:36px;margin-top:6px;border:0!important;background:none!important;color:#d0424f!important;font:600 13.5px system-ui;min-height:0!important}
  :is(#ajCloudPop,#ajKlasorPop) .ajc-g{margin-top:6px}
  #ajCloudPop .ajp-webn{display:block;margin-top:8px;font-size:11.5px;line-height:1.35;color:var(--muted,#8a8ba6)}
  #ajCloudHint{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483300;width:min(440px,calc(100vw - 24px));box-sizing:border-box;background:var(--card,#fff);color:var(--ink,#2a2233);border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px rgba(20,15,40,.18);display:flex;gap:10px;align-items:center;font:14px/1.35 system-ui}
  #ajCloudHint p{flex:1;margin:0}#ajCloudHint button{border:0;border-radius:12px;padding:9px 12px;font:600 13.5px system-ui;cursor:pointer}
  #ajCloudHint .go{background:var(--accent,#5b4ce0);color:#fff}#ajCloudHint .x{background:none;color:var(--muted,#8a8ba6);padding:6px}
  html body #ajLib .lb-head .ajcloud{display:none!important;position:relative}
  html.ajc-app body #ajLib .lb-head .ajcloud{display:grid!important}
  #ajLib .lb-head .ajcloud .off{display:inline}html.ajc-on #ajLib .lb-head .ajcloud .off{display:none}
  #ajLib .lb-head .ajcloud .cdot{position:absolute;right:5px;bottom:5px;width:10px;height:10px;border-radius:50%;border:2px solid var(--card,#fff);display:none}
  html.ajc-ok #ajLib .lb-head .ajcloud .cdot{display:block;background:#2fb36d}
  html.ajc-bad #ajLib .lb-head .ajcloud .cdot{display:block;background:#d0424f}
  html.ajc-busy #ajLib .lb-head .ajcloud .cdot{display:block;background:#5b4ce0;animation:ajcp 1s ease-in-out infinite alternate}
  @keyframes ajcp{from{opacity:.35}to{opacity:1}}
  #ajSlotCloud .scard{margin-bottom:10px}
  #ajSlotCloud .ajc-p{margin:4px 2px 12px;font-size:14px;line-height:1.45;color:var(--ink2,#5d5f7a)}
  #ajSlotCloud .ajc-note{color:var(--ink2,#5d5f7a);font-size:14px}
  #ajSlotCloud .ajc-g{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;height:50px;border-radius:14px;border:1.5px solid #dcdbea;background:#fff;color:#1b1d33;font:600 16px system-ui;margin:2px 0 4px}
  #ajSlotCloud .ajc-acc{display:flex;align-items:center;gap:12px;padding:4px 2px}
  #ajSlotCloud .ajc-acc i,#ajSlotCloud .ajc-acc img{width:42px;height:42px;border-radius:50%;flex:0 0 auto}
  #ajSlotCloud .ajc-acc i{background:#6a5ae0;color:#fff;display:grid;place-items:center;font:700 18px system-ui;font-style:normal}
  #ajSlotCloud .ajc-acc b{display:block;font:600 15.5px system-ui}#ajSlotCloud .ajc-acc span{font-size:13px;color:var(--muted,#8a8ba6)}
  #ajSlotCloud .ajc-t{flex:1;display:flex;flex-direction:column;min-width:0}
  #ajSlotCloud .ajc-t small{font-size:12.5px;color:var(--muted,#8a8ba6);margin-top:2px;font-weight:400}
  #ajSlotCloud .ajc-ok{color:#23985c;font-weight:600}#ajSlotCloud .ajc-err{color:#d0424f}#ajSlotCloud .ajc-wait{color:#b7791f;font-weight:600}#ajSlotCloud .ajc-busy{color:#5b4ce0;font-weight:600}
  #ajSlotCloud .ajc-bar{display:block;height:7px;border-radius:4px;background:#ecebf6;overflow:hidden;margin:6px 0 2px}#ajSlotCloud .ajc-bar i{display:block;height:100%;background:#5b4ce0}
  #ajSlotCloud .ajc-btns{display:flex;gap:10px;margin:2px 0 10px}
  #ajSlotCloud .ajc-b{flex:1;height:46px;border-radius:13px;border:0;background:#efeefa;color:#3b3d63;font:600 15px system-ui}
  #ajSlotCloud .ajc-b.pri{background:#5b4ce0;color:#fff}#ajSlotCloud .ajc-b:disabled{opacity:.5}
  #ajSlotCloud .ajc-out{display:block;width:100%;height:42px;border:0;background:none;color:#d0424f;font:600 15px system-ui;margin-bottom:6px}
  .ajcr{display:flex;justify-content:space-between;padding:9px 0;border-top:1px solid rgba(0,0,0,.07);font-size:14px}.ajcr span{color:var(--ink2,#5d5f7a)}`;
  document.head.appendChild(css);

  /* ---------- Tetikleyiciler ---------- */
  function hook() {
    const l = L(); if (!l || l.__cloudHooked) return !!l;
    const t0 = l.touch; l.touch = function (id) { const r = t0.apply(this, arguments); schedule(); return r; };
    l.__cloudHooked = true; return true;
  }
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.on && st.auto && due() && pending()) { clearTimeout(timer); timer = 0; timerAt = 0; window.ajandaBgRun ? window.ajandaBgRun(() => run(false)) : run(false); } });
  window.addEventListener('online', () => { if (st.on) schedule(5000); });
  if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', () => { if (st.on && wifiOk()) schedule(5000); });
  paint();
  setTimeout(() => { hook(); paint(); if (st.on && pending()) schedule(30000); }, 4000);
  // web: Google girişi önceden yüklenir (pencere dokunuşla hemen açılabilsin). Kütüphane boşsa ve giriş yapılmamışsa (ör. Chrome
  // verisi silindi) Drive'daki yedeği geri yüklemek için bir kez önerilir; giriş, bulutta yedek varsa geri yüklemeyi kendisi başlatır.
  if (WEB) setTimeout(() => {
    if (navigator.onLine) loadGis().catch(() => {});
    try {
      const l = L(), n = l ? l.lib.docs.filter(d => d.id !== 'default').length : -1;
      if (st.on || n !== 0 || localStorage.getItem('efnotes-cloud-hint-x') === '1' || document.getElementById('ajCloudHint')) return;
      const b = document.createElement('div'); b.id = 'ajCloudHint';
      b.innerHTML = '<p>Defterlerini Google Drive\'a yedeklediysen buraya geri yükleyebilirsin.</p><button type="button" class="go">Google ile giriş</button><button type="button" class="x" aria-label="Kapat">✕</button>';
      b.querySelector('.go').onclick = () => { b.remove(); signIn(); };
      b.querySelector('.x').onclick = () => { b.remove(); try { localStorage.setItem('efnotes-cloud-hint-x', '1'); } catch (_) {} };
      document.body.appendChild(b);
    } catch (_) {}
  }, 5000);
  setInterval(() => { const e = slot && slot.isConnected && slot.querySelector('#ajcLast'); if (e && !busy) e.innerHTML = lastLine(); const f = pop && pop.querySelector('#ajpLast'); if (f && !busy) f.innerHTML = lastLine(); }, 30000);

  window.ajandaCloud = { render, renderAcc, panel, closePanel, run: () => run(true), auto: () => run(false), status: () => status, restore, signIn, signOut, state: () => JSON.parse(JSON.stringify(st)), pending, paint };
})();

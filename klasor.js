/* Efnotes: defterleri tabletteki bir klasörde dosya olarak tutma
   - Web sürümünde: elle yedek (tek .ajanda dosyası indirilir, dosyadan geri açılır).
   - Android uygulamasında: Kendiliğinden açıktır: dosyalar Belgeler/Efnotes/Defterler klasörüne yazılır.
   - Uygulama silinip yeniden kurulunca Android eski dosyalara izin sormadan dokundurmaz: o zaman kullanıcıdan
     klasör seçicide (doğrudan o klasörde açılır) "Bu klasörü kullan" demesi istenir, defterler geri yüklenir.
     Bundan sonra yazma o izinle (Klasor eklentisi) sürer. İstenirse başka bir klasör de seçilebilir.
   - Her defter: <id>.json (yazılar, nesneler, sayfa düzeni) ve <id>.pdf (yalnızca PDF değişince yazılır).
   - Fotoğraf ve stickerlar img-<kimlik> dosyalarına bir kez yazılır.
   - efnotes-klasor.json: defter listesi (adlar, klasörler, tarih).
   - Değişiklikten 2 dakika sonra (yazarken beklenir) ve uygulama arka plana geçince yalnızca değişen defterler yazılır.
   - Her dosya önce ".yaziliyor" adıyla yazılır, bitince asıl adını alır: yarıda kesilen yazma eski dosyayı bozmaz.
   - Uygulama silinip kurulsa da dosyalar klasörde kalır; klasör yeniden seçilince defterler geri yüklenir.
   - Silinen defterin dosyaları 30 gün daha tutulur. */
(function () {
  'use strict';
  const C = window.Capacitor;
  const NATIVE = !!(C && C.isNativePlatform && C.isNativePlatform());
  const HASK = () => !!(window.__ajKlasorMock || (NATIVE && C.isPluginAvailable && C.isPluginAvailable('Klasor')));
  const HAS = () => (st.mode === 'agac' ? HASK() : !!FS());
  const plug = name => { const C = window.Capacitor; if (!C) return null; try { if (C.Plugins && C.Plugins[name] && C.isPluginAvailable && C.isPluginAvailable(name)) return C.Plugins[name]; } catch (_) {} try { if (C.registerPlugin && C.isPluginAvailable && C.isPluginAvailable(name)) return C.registerPlugin(name); } catch (e) { window.__ajRegErr = name + ': ' + (e && e.message || e); } return null; };
  let K0 = window.__ajKlasorMock || null;
  const getK = () => K0 || (K0 = plug('Klasor'));

  const FS = () => (NATIVE && C.Plugins && C.Plugins.Filesystem) || window.__ajFsMock || null;
  const ODIR = 'Efnotes/Defterler', OAD = 'Belgeler/Efnotes/Defterler';
  const INIT_URI = 'content://com.android.externalstorage.documents/document/primary%3ADocuments%2FEfnotes%2FDefterler';
  const KEY = 'efnotes-klasor-v1', INDEX = 'efnotes-klasor.json', DELAY = 120000, KEEP_DELETED = 30 * 864e5;
  const CH = 512 * 1024, SL = 3 * 128 * 1024, RD = 768 * 1024;
  const st = load();
  function load() {
    const d = { on: false, mode: null, stopped: false, ad: '', files: {}, imgs: {}, deleted: {}, last: 0, err: '', izin: false };
    try { return Object.assign(d, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { return d; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {} }
  // İlk açılışta kendiliğinden başlar (kullanıcı daha önce durdurmadıysa)
  if (!st.mode && !st.stopped && FS() && (NATIVE || window.__ajFsMock)) { st.on = true; st.mode = 'oto'; st.ad = OAD; save(); }
  const L = () => window.ajandaLib;
  const toast = m => { try { L().toast(m); } catch (_) {} };
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 500 }) : setTimeout(r, 30)));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msg = e => String((e && (e.message || e.errorMessage)) || e || 'bilinmeyen hata').slice(0, 140);
  const safeId = id => String(id).replace(/[^\w.-]/g, '_');

  /* ---------- Dosya işlemleri (parça parça; köprü büyük veriyle tıkanmasın) ---------- */
  // İki yol: "oto" Belgeler/Efnotes/Defterler'e doğrudan yazar; "agac" kullanıcının izin verdiği klasöre (Klasor eklentisi)
  const OTO = {
    async yaz(a) { const f = FS(), o = { path: ODIR + '/' + a.ad, data: a.veri || '', directory: 'DOCUMENTS' }; if (!a.b64) o.encoding = 'utf8';
      if (a.ekle) await f.appendFile(o); else { o.recursive = true; await f.writeFile(o); } },
    async tasi(a) { const f = FS(); try { await f.deleteFile({ path: ODIR + '/' + a.hedef, directory: 'DOCUMENTS' }); } catch (_) {} await f.rename({ from: ODIR + '/' + a.kaynak, to: ODIR + '/' + a.hedef, directory: 'DOCUMENTS', toDirectory: 'DOCUMENTS' }); },
    async sil(a) { await FS().deleteFile({ path: ODIR + '/' + a.ad, directory: 'DOCUMENTS' }); },
    async liste() { try { const r = await FS().readdir({ path: ODIR, directory: 'DOCUMENTS' }); return { dosyalar: (r.files || []).map(x => ({ ad: typeof x === 'string' ? x : x.name })) }; } catch (_) { return { dosyalar: [] }; } },
    async oku() { const e = new Error('Klasör izni gerekli'); e.code = 'IZIN'; throw e; }
  };
  const B = () => (st.mode === 'agac' ? getK() : OTO);
  const sliceB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const u = String(r.result); res(u.slice(u.indexOf(',') + 1)); }; r.onerror = rej; r.readAsDataURL(b); });
  async function writeText(name, text) {
    const tmp = name + '.yaziliyor';
    await B().yaz({ ad: tmp, veri: text.slice(0, CH), ekle: false });
    for (let i = CH; i < text.length; i += CH) { await B().yaz({ ad: tmp, veri: text.slice(i, i + CH), ekle: true }); await idle(); }
    await B().tasi({ kaynak: tmp, hedef: name });
  }
  async function writeBlob(name, blob) {
    const tmp = name + '.yaziliyor';
    await B().yaz({ ad: tmp, veri: '', ekle: false });
    for (let o = 0; o < blob.size; o += SL) { await B().yaz({ ad: tmp, veri: await sliceB64(blob.slice(o, o + SL)), b64: true, ekle: true }); await idle(); }
    await B().tasi({ kaynak: tmp, hedef: name });
  }
  const b64bytes = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  async function readBlob(name, type) {
    const parts = []; let at = 0;
    for (;;) {
      const r = await B().oku({ ad: name, konum: at, uzunluk: RD });
      const n = +r.n || 0; if (n > 0) parts.push(b64bytes(r.veri || ''));
      at += n; if (n < RD) break;
      await idle();
    }
    return new Blob(parts, { type: type || 'application/octet-stream' });
  }
  async function readJson(name) { return JSON.parse(await (await readBlob(name, 'application/json')).text()); }
  async function exists(name) { try { const l = await B().liste(); return (l.dosyalar || []).some(f => f.ad === name); } catch (_) { return false; } }
  async function pdfSig(b) {
    const n = b.size, a = new Uint8Array(await b.slice(0, 65536).arrayBuffer()), z = new Uint8Array(await b.slice(Math.max(0, n - 65536)).arrayBuffer());
    let h = 2166136261; for (const x of [a, z]) for (let i = 0; i < x.length; i += 5) { h ^= x[i]; h = Math.imul(h, 16777619); }
    return n + ':' + (h >>> 0).toString(36);
  }

  /* ---------- Klasöre yazma ---------- */
  let busy = false, timer = 0, prog = null, asked = false;
  // defter açıkken (yazarken) otomatik yazma yapılmaz: kütüphaneye dönünce ya da uygulama arka plana geçince yapılır
  const busyNow = () => { try { return (typeof turning !== 'undefined' && turning) || (typeof pointers !== 'undefined' && pointers.size > 0) || (!document.hidden && !document.body.classList.contains('aj-lib-open')); } catch (_) { return false; } };
  const docs = () => { const l = L(); return l ? l.lib.docs.filter(d => d.id !== 'default') : []; };
  const pending = () => docs().filter(d => !st.files[d.id] || (st.files[d.id].at || 0) < (d.modified || 0)).length;
  function schedule(ms) {
    if (!st.on || !HAS()) return;
    clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (pending() || deletedPending()) run(false); }, ms == null ? DELAY : ms);
  }
  const deletedPending = () => { const ids = new Set(docs().map(d => d.id)); return Object.keys(st.files).some(id => !ids.has(id)); };

  async function run(manual) {
    if (!st.on || !HAS()) return 0;
    if (busy) { if (!manual) schedule(30000); return 0; }
    if (!manual && busyNow()) { schedule(20000); return 0; }
    busy = true; let n = 0;
    try {
      const all = docs(), todo = all.filter(d => !st.files[d.id] || (st.files[d.id].at || 0) < (d.modified || 0));
      prog = { done: 0, total: todo.length }; paint();
      for (const d of todo) {
        if (!manual && busyNow()) { schedule(20000); break; }
        const stamp = d.modified || Date.now(), base = safeId(d.id);
        const { payload, pdf } = await L().exportDoc(d.id, { embedPdf: false, embedImages: false });
        for (const iid of payload.imageIds || []) {
          if (st.imgs[iid]) continue;
          const b = await L().imgGet(iid); if (!b) continue;
          await writeBlob('img-' + safeId(iid), b); st.imgs[iid] = b.type || 'image/png'; save();
        }
        const f = st.files[d.id] = Object.assign({}, st.files[d.id] || {});
        await writeText(base + '.json', JSON.stringify(payload));
        if (pdf) { const sig = await pdfSig(pdf); if (sig !== f.sig) { await writeBlob(base + '.pdf', pdf); f.sig = sig; } }
        else if (f.sig) { try { await B().sil({ ad: base + '.pdf' }); } catch (_) {} f.sig = null; }
        f.at = stamp; f.imgs = (payload.imageIds || []).slice(); f.pdf = !!pdf;
        delete st.deleted[d.id]; save(); n++; prog.done++; paint(); await idle();
      }
      // Bu cihazda silinen defterler 30 gün sonra klasörden de kaldırılır
      const ids = new Set(all.map(d => d.id));
      for (const id of Object.keys(st.files)) if (!ids.has(id)) { st.deleted[id] = { at: Date.now(), f: st.files[id] }; delete st.files[id]; }
      for (const [id, x] of Object.entries(st.deleted)) {
        if (Date.now() - x.at < KEEP_DELETED) continue;
        for (const nm of [safeId(id) + '.json', safeId(id) + '.pdf']) { try { await B().sil({ ad: nm }); } catch (_) {} }
        delete st.deleted[id];
      }
      await writeIndex(all);
      st.last = Date.now(); st.err = ''; save();
      if (manual) toast(n ? n + ' defter klasöre yazıldı' : 'Klasör güncel');
    } catch (e) {
      console.warn('klasör', e);
      // Doğrudan yazmada hata: çoğunlukla uygulama yeniden kurulduğu için eski dosyalara izin yoktur
      if (st.mode !== 'agac') { st.izin = true; st.err = 'Klasöre izin gerekiyor'; } else st.err = msg(e);
      save();
      if (st.izin && !asked) { asked = true; askPermission(); }
      else if (manual) toast('Klasöre yazılamadı: ' + st.err); else schedule(5 * 60000);
    } finally { busy = false; prog = null; paint(); }
    return n;
  }
  async function writeIndex(all) {
    const lib = L().lib, out = { format: 'efnotes-folder', v: 1, updated: Date.now(), docs: {}, folders: (lib.folders || []).slice(), images: Object.assign({}, st.imgs) };
    for (const d of all) {
      const f = st.files[d.id]; if (!f) continue;
      out.docs[d.id] = { file: safeId(d.id), title: d.title, modified: f.at, pdf: !!f.pdf, folder: d.folder || null, imgs: f.imgs || [] };
    }
    for (const [id, x] of Object.entries(st.deleted)) { const f = x.f || {}; out.docs[id] = { file: safeId(id), title: (f.title || ''), modified: f.at || 0, pdf: !!f.pdf, imgs: f.imgs || [], deleted: x.at }; }
    // Hiçbir defterin kullanmadığı resim dosyaları kaldırılır
    const used = new Set(); for (const x of Object.values(out.docs)) for (const iid of x.imgs || []) used.add(iid);
    for (const iid of Object.keys(out.images)) {
      if (used.has(iid)) continue;
      try { await B().sil({ ad: 'img-' + safeId(iid) }); } catch (_) {}
      delete out.images[iid]; delete st.imgs[iid];
    }
    await writeText(INDEX, JSON.stringify(out));
  }

  /* ---------- Klasörden geri yükleme ---------- */
  async function readIndex() { if (!(await exists(INDEX))) return null; return readJson(INDEX); }
  function restorePlan(idx) {
    const local = new Map(docs().map(d => [d.id, d]));
    const list = Object.entries((idx && idx.docs) || {}).filter(([, x]) => !x.deleted);
    return { list, todo: list.filter(([id, x]) => !local.has(id) || (local.get(id).modified || 0) < (x.modified || 0)) };
  }
  const when = t => { const d = new Date(t); return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); };
  async function restore(idx) {
    if (busy) return toast('Klasör işlemi sürüyor, biraz bekle');
    if (st.mode !== 'agac') return pick();   // eski dosyaları okumak için klasör izni gerekir; seçimden sonra geri yükleme sorulur
    if (!idx) { try { idx = await readIndex(); } catch (e) { return toast('Klasör okunamadı: ' + msg(e)); } }
    if (!idx) return toast('Bu klasörde Efnotes defteri bulunamadı');
    const { list, todo } = restorePlan(idx);
    if (!list.length) return toast('Bu klasörde Efnotes defteri bulunamadı');
    const ok = await L().modal((box, done) => {
      box.innerHTML = `<h3>Klasörden geri yükle</h3><p style="margin:0 0 10px;color:var(--ink2)">Seçtiğin klasörde Efnotes defterleri bulundu.</p>
        <div class="ajcr"><span>Son kayıt</span><b>${esc(when(idx.updated || Date.now()))}</b></div>
        <div class="ajcr"><span>Klasördeki defter</span><b>${list.length}</b></div>
        <div class="ajcr"><span>Gelecek defter</span><b>${todo.length}</b></div>
        <p style="margin:12px 0 14px;color:var(--ink2);font-size:13.5px">${todo.length ? 'Tabletteki defterlere dokunulmaz; klasörde olup burada olmayanlar eklenir, aynı defterin yalnızca yeni olanı tutulur.' : 'Klasördeki bütün defterler zaten tablette.'}</p>
        <div class="btns"><button data-x>${todo.length ? 'Vazgeç' : 'Tamam'}</button>${todo.length ? '<button class="pri" data-o>Geri yükle</button>' : ''}</div>`;
      box.querySelector('[data-x]').onclick = () => done(false); const o = box.querySelector('[data-o]'); if (o) o.onclick = () => done(true);
    });
    if (!ok) return;
    busy = true; prog = { done: 0, total: todo.length, restore: true }; paint();
    let n = 0;
    try {
      const lib = L().lib;
      for (const f of idx.folders || []) if (!lib.folders.find(x => x.id === f.id)) lib.folders.push(f);
      for (const [id, x] of todo) {
        toast('Geri yükleniyor · ' + (prog.done + 1) + '/' + todo.length + ' defter');
        const base = x.file || safeId(id);
        const p = await readJson(base + '.json');
        const pdf = x.pdf ? await readBlob(base + '.pdf', 'application/pdf') : null;
        for (const iid of p.imageIds || x.imgs || []) {
          if (await L().imgGet(iid)) continue;
          try { await L().imgPut(iid, await readBlob('img-' + safeId(iid), (idx.images || {})[iid] || 'image/png')); st.imgs[iid] = (idx.images || {})[iid] || 'image/png'; } catch (e) { console.warn('resim', iid, e); }
        }
        const nid = await L().importPayload(p, pdf, { overwriteId: true });
        const d = lib.docs.find(z => z.id === nid);
        if (d && x.folder && lib.folders.find(f => f.id === x.folder)) d.folder = x.folder;
        st.files[nid] = { at: d ? d.modified : x.modified, sig: pdf ? await pdfSig(pdf) : null, imgs: (p.imageIds || x.imgs || []).slice(), pdf: !!pdf };
        save(); n++; prog.done++; paint(); await idle();
      }
      L().save(); L().refresh();
      toast(n + ' defter geri yüklendi');
    } catch (e) { console.warn('klasörden geri yükleme', e); toast('Geri yükleme durdu: ' + msg(e) + (n ? ' (' + n + ' defter geldi)' : '')); L().save(); L().refresh(); }
    finally { busy = false; prog = null; paint(); }
  }

  /* ---------- Klasör seçme / bırakma ---------- */
  async function pick(other) {
    if (!HASK()) return toast('Bu özellik için güncel APK gerekli');
    let r;
    try { r = await getK().sec({ baslangic: INIT_URI }); } catch (e) { if (e && e.code === 'CANCELED') return; return toast('Klasör seçilemedi: ' + msg(e) + (window.__ajRegErr ? ' (' + window.__ajRegErr + ')' : '')); }
    const was = st.mode, prevAd = st.ad, ad = (r && r.ad) || 'Klasör';
    st.on = true; st.stopped = false; st.mode = 'agac'; st.ad = ad; st.err = ''; st.izin = false;
    // Başka bir klasöre geçilince her şey baştan yazılır (resimler dahil); aynı Defterler klasörüne izin verilince yazılanlar korunur
    const same = was === 'oto' ? ad === 'Defterler' : prevAd === ad;
    if (other === true || !same || !st.last) { st.files = {}; st.imgs = {}; st.deleted = {}; }
    save(); paint();
    let idx = null; try { idx = await readIndex(); } catch (_) {}
    if (idx) { for (const [iid, t] of Object.entries(idx.images || {})) if (!st.imgs[iid]) st.imgs[iid] = t; save(); }
    if (idx && restorePlan(idx).todo.length) await restore(idx);
    toast('Defterler "' + st.ad + '" klasörüne yazılacak');
    run(false);
  }
  // Yeniden kurulumdan sonra eski dosyalara yazılamıyorsa: kullanıcıya bir kez sorulur
  async function askPermission() {
    const l = L(); if (!l || !HASK()) return;
    const ok = await l.modal((box, done) => {
      box.innerHTML = `<h3>Defter klasörüne izin ver</h3><p style="margin:0 0 14px;color:var(--ink2);font-size:14px;line-height:1.45">Belgeler/Efnotes/Defterler klasöründe daha önceki kurulumdan kalan defterler var. Android bu dosyalar için bir kez izin istiyor.<br><br>Açılan ekranda hiçbir şeyi değiştirmeden alttaki <b>Bu klasörü kullan</b> düğmesine, sonra <b>İzin ver</b>'e bas. Eski defterlerin varsa geri yüklemen de sorulur.</p>
        <div class="btns"><button data-x>Sonra</button><button class="pri" data-o>Devam</button></div>`;
      box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true);
    });
    if (ok) pick();
  }
  async function stop() {
    const ok = await L().confirm('Klasöre yazma durdurulsun mu?', 'Klasördeki dosyalar silinmez; yalnızca bundan sonraki değişiklikler yazılmaz.', 'Durdur', true);
    if (!ok) return;
    clearTimeout(timer); timer = 0;
    if (st.mode === 'agac') { try { await getK().birak(); } catch (_) {} }
    Object.assign(st, { on: false, mode: null, stopped: true, ad: '', files: {}, imgs: {}, deleted: {}, last: 0, err: '', izin: false }); save(); paint();
    toast('Klasöre yazma durduruldu');
  }
  function enable() { Object.assign(st, { on: true, mode: 'oto', stopped: false, ad: OAD, files: {}, imgs: {}, deleted: {}, last: 0, err: '', izin: false }); save(); paint(); run(true); }
  // Uygulama açılırken izin hâlâ duruyor mu (klasör silinmiş ya da izin geri alınmış olabilir)
  async function check() {
    if (!st.on || st.mode !== 'agac' || !HASK()) return;
    try { const d = await getK().durum(); if (!d || !d.var) { st.err = 'Klasöre erişilemiyor · klasörü yeniden seç'; save(); paint(); } else if (d.ad && d.ad !== st.ad) { st.ad = d.ad; save(); paint(); } } catch (_) {}
  }

  /* ---------- Arayüz ---------- */
  let slot = null;
  const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return 'az önce'; if (s < 3600) return Math.floor(s / 60) + ' dk önce'; if (s < 86400) return Math.floor(s / 3600) + ' sa önce'; return Math.floor(s / 86400) + ' gün önce'; };
  function lastLine() {
    if (busy && prog) return `<span class="ajk-busy">${prog.restore ? 'Geri yükleniyor' : 'Yazılıyor'} · ${prog.done}/${prog.total} defter</span>`;
    if (st.err) return `<span class="ajk-err">${esc(st.err)}</span>`;
    if (!st.last) return 'Henüz yazılmadı';
    const p = pending();
    return (p ? `<span class="ajk-wait">${p} defter birazdan yazılacak</span>` : '<span class="ajk-ok">Güncel</span>') + ' · ' + ago(st.last);
  }
  const TAB = '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M11 17.5h2"/>';
  // Ayarlar → Hesap ve yedekleme: tek satır; basınca küçük pencere açılır
  function render(el) {
    slot = el || slot; if (!slot) return;
    const IC = window.ajandaSetIcon || (() => '');
    const CHV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
    let h = '';
    if (WEB()) h = `<button type="button" class="srw ajk-row" id="ajkOpen">${IC('#c48a2c', TAB)}<span class="ajk-t">Cihaz yedeği<small id="ajkLast">${wLine()}</small></span><span class="v">${CHV}</span></button>`;
    else if (!st.on) h = `<div class="srw">${IC('#c48a2c', TAB)}<span class="ajk-t">Cihaz yedeği<small>Defterler tabletteki klasöre kaydedilsin</small></span><button type="button" class="ajk-mini" id="ajkOn">Aç</button></div>`;
    else h = `<button type="button" class="srw ajk-row" id="ajkOpen">${IC('#c48a2c', TAB)}<span class="ajk-t">Cihaz yedeği<small id="ajkLast">${lastLine()}</small></span><span class="v">${CHV}</span></button>`;
    slot.innerHTML = h;
    const $ = s => slot.querySelector(s);
    if ($('#ajkOn')) $('#ajkOn').onclick = enable;
    if ($('#ajkOpen')) $('#ajkOpen').onclick = e => panel(e.currentTarget);
  }

  /* ---------- Web sürümü: elle cihaz yedeği ----------
     Tarayıcı tabletteki bir klasöre kendiliğinden yazamaz. "Yedeği kaydet" bütün defterleri (PDF, yazılar, resimler)
     tek bir .ajanda dosyası olarak İndirilenler'e kaydeder; "Yedekten aç" o dosyayı (ya da tek defter/PDF) geri açar.
     Geri açarken tabletteki daha yeni defterlere dokunulmaz; yedekte olup burada olmayanlar eklenir. */
  const WEBK = 'efnotes-webyedek-v1';
  const WEB = () => !NATIVE && !window.__ajKlasorMock && !window.__ajFsMock;
  let wbusy = false, wprog = '';
  function wLine() {
    if (wbusy) return `<span class="ajk-busy">${esc(wprog || 'Hazırlanıyor')}</span>`;
    const t = Number(localStorage.getItem(WEBK) || 0);
    return t ? 'Son kayıt · ' + ago(t) : 'Henüz kaydedilmedi';
  }
  function webFill() {
    const ti = (bg, fg, p) => `<span class="ajp-ti" style="background:${bg};color:${fg}"><svg viewBox="0 0 24 24">${p}</svg></span>`;
    pop.innerHTML = `<div class="ajp-hd">${ti('#fbe7bf', '#8a5a10', TAB)}<div><b>Cihaz yedeği</b><small>Bütün defterler tek dosya olarak İndirilenler klasörüne kaydedilir</small></div></div>
      <div class="ajp-rw">${ti('#d9efd4', '#3b7a36', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>')}<span class="ajp-t">Son kayıt<small id="ajqLast">${wLine()}</small></span></div>
      <div class="ajp-btns"><button type="button" class="ajp-b pri" id="ajqNow"${wbusy ? ' disabled' : ''}>Yedeği kaydet</button><button type="button" class="ajp-b" id="ajqRes"${wbusy ? ' disabled' : ''}>Yedekten aç</button></div>`;
    const $ = s => pop.querySelector(s);
    $('#ajqNow').onclick = () => webSave();
    $('#ajqRes').onclick = () => webPick();
  }
  async function webSave() {
    if (wbusy || !L()) return;
    const lib = L().lib, docs = lib.docs.filter(d => d.id !== 'default');
    if (!docs.length) { toast('Yedeklenecek defter yok'); return; }
    wbusy = true; paint();
    let n = 0;
    try {
      // defterler tek tek dışa aktarılıp parça parça birleştirilir (hepsi aynı anda tek metinde tutulmaz)
      const where = {}; for (const d of docs) if (d.folder) where[d.id] = d.folder;
      const parts = ['{"format":"efnotes-backup","v":1,"created":' + Date.now() + ',"folders":' + JSON.stringify(lib.folders || []) + ',"where":' + JSON.stringify(where) + ',"docs":['];
      for (const d of docs) {
        wprog = 'Hazırlanıyor · ' + (n + 1) + '/' + docs.length + ' defter'; paint();
        try { const { payload } = await L().exportDoc(d.id, { embedPdf: true, embedImages: true }); parts.push((n ? ',' : '') + JSON.stringify(payload)); n++; }
        catch (e) { console.warn('yedek', d.id, e); }
        await idle();
      }
      parts.push(']}');
      const blob = new Blob(parts, { type: 'application/octet-stream' }); parts.length = 0;
      const dt = new Date(), pad = x => String(x).padStart(2, '0');
      const name = 'Efnotes-yedek-' + dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) + '.ajanda';
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      window.__ajWebBackup = { name, size: blob.size, n };
      try { localStorage.setItem(WEBK, String(Date.now())); } catch (_) {}
      toast(n + ' defter kaydedildi · ' + name + (n < docs.length ? ' (' + (docs.length - n) + ' defter alınamadı)' : ''));
    } catch (e) { console.warn('yedek', e); toast('Yedek kaydedilemedi: ' + msg(e)); }
    finally { wbusy = false; wprog = ''; paint(); }
  }
  function webPick() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.id = 'ajkWebFile';
    inp.accept = '.ajanda,.json,.pdf,application/json,application/pdf,application/octet-stream'; inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) webImport(f); };
    document.body.appendChild(inp); inp.click();
  }
  async function webImport(file) {
    if (wbusy || !L()) return;
    wbusy = true; wprog = 'Açılıyor'; paint();
    try {
      const head = await file.slice(0, 64).text();
      if (/^\s*\{\s*"format"\s*:\s*"efnotes-backup"/.test(head)) {
        const p = JSON.parse(await file.text()), lib = L().lib, list = Array.isArray(p.docs) ? p.docs : [];
        for (const f of p.folders || []) if (f && f.id && !lib.folders.find(x => x.id === f.id)) lib.folders.push(f);
        let add = 0, upd = 0, skip = 0;
        for (let i = 0; i < list.length; i++) {
          const x = list[i]; list[i] = null;
          wprog = 'Geri açılıyor · ' + (i + 1) + '/' + list.length + ' defter'; paint();
          const cur = x && x.id ? lib.docs.find(d => d.id === x.id) : null;
          if (cur && (cur.modified || 0) >= (x.modified || 0)) { skip++; continue; }
          try {
            const id = await L().importPayload(x, null, { overwriteId: true });
            const d = lib.docs.find(z => z.id === id), fo = (p.where || {})[x.id];
            if (d && !cur && fo && lib.folders.find(f => f.id === fo)) d.folder = fo;
            cur ? upd++ : add++;
          } catch (e) { console.warn('geri açma', e); }
          await idle();
        }
        L().save(); L().refresh();
        window.__ajWebRestore = { add, upd, skip };
        toast(add + upd ? (add ? add + ' defter eklendi' : '') + (add && upd ? ', ' : '') + (upd ? upd + ' defter güncellendi' : '') + (skip ? ' · ' + skip + ' defter zaten güncel' : '') : 'Defterlerin hepsi zaten güncel');
      } else {
        await L().importFile(file); L().save(); L().refresh();
        window.__ajWebRestore = { add: 1, upd: 0, skip: 0 };
        toast('Defter eklendi');
      }
    } catch (e) { console.warn('geri açma', e); toast('Açılamadı: ' + msg(e)); }
    finally { wbusy = false; wprog = ''; paint(); }
  }

  /* ---------- Cihaz yedeği penceresi ---------- */
  let pop = null, popAnchor = null;
  function closePanel() { if (pop) { pop.remove(); pop = null; popAnchor = null; document.removeEventListener('pointerdown', outside, true); } }
  function outside(e) { if (pop && !pop.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePanel(); }
  function fillPanel() {
    if (!pop) return;
    if (WEB()) return webFill();
    const ti = (bg, fg, p) => `<span class="ajp-ti" style="background:${bg};color:${fg}"><svg viewBox="0 0 24 24">${p}</svg></span>`;
    const FOLD = '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
    pop.innerHTML = `<div class="ajp-hd">${ti('#fbe7bf', '#8a5a10', TAB)}<div><b>Cihaz yedeği</b><small>Defterler tabletteki klasöre dosya olarak kaydedilir</small></div></div>
      ${st.izin && HASK() ? `<button type="button" class="ajp-b pri ajp-wide" id="ajqPerm">Klasöre izin ver</button>` : ''}
      <div class="ajp-rw">${ti('#fbe7bf', '#8a5a10', FOLD)}<span class="ajp-t">Klasör<small>${esc(st.ad || 'Klasör')} · değişenler 2 dk içinde yazılır</small></span></div>
      <div class="ajp-rw">${ti('#d9efd4', '#3b7a36', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>')}<span class="ajp-t">Son kayıt<small id="ajqLast">${lastLine()}</small></span></div>
      <div class="ajp-btns"><button type="button" class="ajp-b pri" id="ajqNow"${busy ? ' disabled' : ''}>Şimdi yedekle</button>${HASK() ? `<button type="button" class="ajp-b" id="ajqRes"${busy ? ' disabled' : ''}>Geri yükle</button>` : ''}</div>
      <div class="ajp-foot">${HASK() ? `<button type="button" id="ajqPick"${busy ? ' disabled' : ''}>Başka klasör seç</button>` : '<span></span>'}<button type="button" class="red" id="ajqStop"${busy ? ' disabled' : ''}>Durdur</button></div>`;
    const $ = s => pop.querySelector(s);
    if ($('#ajqPerm')) $('#ajqPerm').onclick = () => { closePanel(); pick(); };
    if ($('#ajqPick')) $('#ajqPick').onclick = () => { closePanel(); pick(true); };
    if ($('#ajqNow')) $('#ajqNow').onclick = () => run(true);
    if ($('#ajqRes')) $('#ajqRes').onclick = () => { closePanel(); restore(); };
    if ($('#ajqStop')) $('#ajqStop').onclick = () => { closePanel(); stop(); };
  }
  function placePanel() {
    if (!pop || !popAnchor) return;
    const r = popAnchor.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
    let x = Math.min(innerWidth - w - 10, Math.max(10, r.right - w)), y = r.bottom + 6;
    if (y + hh > innerHeight - 10) y = Math.max(10, r.top - hh - 6);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  }
  function panel(anchor) {
    if (pop && popAnchor === anchor) { closePanel(); return; }
    closePanel(); try { window.ajandaCloud && window.ajandaCloud.closePanel && window.ajandaCloud.closePanel(); } catch (_) {}
    pop = document.createElement('div'); pop.id = 'ajKlasorPop'; popAnchor = anchor || null;
    document.body.appendChild(pop); fillPanel(); placePanel();
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  function paint() { if (slot && slot.isConnected) render(slot); if (pop && pop.isConnected) { fillPanel(); placePanel(); } try { const sa = document.getElementById('ajSlotAcc'); if (sa && sa.isConnected && window.ajandaCloud && window.ajandaCloud.renderAcc) window.ajandaCloud.renderAcc(sa); } catch (_) {} }

  const css = document.createElement('style'); css.id = 'ajKlasorCss';
  css.textContent = `
  #ajSlotFolder .scard{margin-bottom:10px}
  #ajKlasorPop .ajk-ok{color:#23985c;font-weight:600}#ajKlasorPop .ajk-err{color:#d0424f}#ajKlasorPop .ajk-wait{color:#b7791f;font-weight:600}#ajKlasorPop .ajk-busy{color:#5b4ce0;font-weight:600}
  html body #ajKlasorPop .ajp-wide{display:block;width:100%;flex:none;margin:2px 0 8px}
  #ajKlasorPop .ajp-foot{display:flex;justify-content:space-between;margin-top:6px}
  html body #ajKlasorPop .ajp-foot button{border:0!important;background:none!important;color:var(--ink2,#4a4458)!important;font:600 13px system-ui;padding:8px 4px;min-height:0!important}
  html body #ajKlasorPop .ajp-foot button.red{color:#d0424f!important}html body #ajKlasorPop .ajp-foot button:disabled{opacity:.5}
  #ajSlotFolder .ajk-det{padding:2px 14px 12px}
  #ajSlotFolder .ajk-info{font-size:12.5px;color:var(--muted,#8a8ba6);margin:0 0 10px 40px;line-height:1.4}
  #ajSlotFolder .ajk-pick{margin-bottom:10px}
  #ajSlotFolder .ajk-btns{margin:0 0 8px}
  #ajSlotFolder .ajk-t small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  html body #ajSlotFolder .ajk-mini{margin-left:auto;height:32px;padding:0 16px;border-radius:16px;border:0!important;background:var(--accent,#5b4ce0)!important;color:#fff!important;font:600 13.5px system-ui;min-height:0!important;flex:0 0 auto}
  #ajSlotFolder .ajk-p{margin:4px 2px 12px;font-size:14px;line-height:1.45;color:var(--ink2,#5d5f7a)}
  #ajSlotFolder .ajk-note{color:var(--ink2,#5d5f7a);font-size:14px}
  #ajSlotFolder .ajk-pick{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;border-radius:14px;border:1.5px solid #e6dcc6;background:#fffaf0;color:#5a3f10;font:600 16px system-ui}
  #ajSlotFolder .ajk-t{flex:1;display:flex;flex-direction:column;min-width:0}
  #ajSlotFolder .ajk-t small{font-size:12.5px;color:var(--muted,#8a8ba6);margin-top:2px;font-weight:400}
  #ajSlotFolder .ajk-ok{color:#23985c;font-weight:600}#ajSlotFolder .ajk-err{color:#d0424f}#ajSlotFolder .ajk-wait{color:#b7791f;font-weight:600}#ajSlotFolder .ajk-busy{color:#5b4ce0;font-weight:600}
  #ajSlotFolder .ajk-btns{display:flex;gap:10px;margin:2px 0 10px}
  #ajSlotFolder .ajk-b{flex:1;height:46px;border-radius:13px;border:0;background:#efeefa;color:#3b3d63;font:600 15px system-ui}
  #ajSlotFolder .ajk-b.pri{background:#5b4ce0;color:#fff}#ajSlotFolder .ajk-b:disabled{opacity:.5}
  #ajSlotFolder .ajk-stop{background:#fbeef0;color:#d0424f}`;
  document.head.appendChild(css);

  /* ---------- Tetikleyiciler ---------- */
  function hook() {
    const l = L(); if (!l || l.__klasorHooked) return !!l;
    const t0 = l.touch; l.touch = function () { const r = t0.apply(this, arguments); schedule(); return r; };
    l.__klasorHooked = true; return true;
  }
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.on && (pending() || deletedPending())) { clearTimeout(timer); timer = 0; window.ajandaBgRun ? window.ajandaBgRun(() => run(false)) : run(false); } });
  setTimeout(() => { hook(); check(); if (st.on && (pending() || deletedPending())) schedule(45000); }, 5000);
  setInterval(() => { const e = slot && slot.isConnected && slot.querySelector('#ajkLast'); if (e && !busy) e.innerHTML = WEB() ? wLine() : lastLine(); const f = pop && pop.querySelector('#ajqLast'); if (f && !busy) f.innerHTML = WEB() ? wLine() : lastLine(); }, 30000);

  window.ajandaKlasor = { render, panel, closePanel, run: () => run(true), restore: () => restore(), pick, stop, enable, state: () => JSON.parse(JSON.stringify(st)), pending, webSave, webImport };
})();

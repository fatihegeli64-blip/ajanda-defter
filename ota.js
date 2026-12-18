/* Efnotes — APK içi güncelleme.
   Uygulama tamamen internetsiz çalışır. İnternet varken GitHub'daki version.json kontrol edilir;
   yeni sürüm varsa ekranda "Güncelleme hazır" bildirimi çıkar. "Güncelle"ye basınca yeni dosyalar
   indirilip telefona kaydedilir ve uygulama bu dosyalardan açılır — APK'yı yeniden kurmak gerekmez.
   Notlar, defterler ve ayarlar aynı yerde kalır (uygulamanın adresi değişmez). */
(() => {
  'use strict';
  const C = window.Capacitor;
  const P = (C && C.Plugins) || {};
  const FS = P.Filesystem;
  let WV = P.WebView;
  try { if (C && C.isNativePlatform && C.isNativePlatform() && !WV && C.registerPlugin) WV = C.registerPlugin('WebView'); } catch (_) {}
  // APK: dosyalar indirilip telefona yazılır. Web/Safari: sayfa her açılışta zaten en yeni dosyaları alır, yenilemek yeterli.
  const NATIVE = !!(C && C.isNativePlatform && C.isNativePlatform() && FS && WV);

  const REMOTES = ['https://fatihegeli64-blip.github.io/ajanda-defter/', 'https://fatihegeli64-blip.github.io/'];
  const DIR = 'DATA', ROOT = 'live';
  let local = null, remote = null, base = null, busy = false, lastCheck = 0;

  // APK derlemesinde yapılan değişikliklerin aynısı indirilen dosyalara da uygulanır (PDF.js yerel, servis çalışanı yok).
  const PATCH = {
    'index.html': t => t.split('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js').join('pdf.min.js'),
    'app.js': t => t.split('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js').join('pdf.worker.min.js'),
    'modern.js': t => t.split("navigator.serviceWorker.register('sw.js')").join('Promise.resolve()')
  };

  /* ---------- arayüz ---------- */
  const css = document.createElement('style');
  css.textContent = `#ajOta{position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));transform:translate(-50%,20px);z-index:2147483200;width:min(420px,calc(100vw - 24px));box-sizing:border-box;background:rgba(255,255,255,.96);color:#1d2033;border-radius:18px;box-shadow:0 12px 36px rgba(30,32,70,.25);padding:14px 14px 12px;font:14px/1.35 system-ui,-apple-system,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s}
#ajOta.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#ajOta .t{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px}
#ajOta .t svg{width:22px;height:22px;flex:0 0 auto;color:var(--accent,#b0577f)}
#ajOta .s{margin:4px 0 10px 32px;color:#5c6075;font-size:13px}
#ajOta .b{display:flex;gap:8px;justify-content:flex-end}
#ajOta button{border:0;border-radius:12px;padding:9px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}
#ajOta .no{background:#f1f2f8;color:#1d2033}#ajOta .ok{background:var(--accent,#b0577f);color:#fff}
#ajOta .bar{height:6px;border-radius:3px;background:#eceef5;overflow:hidden;margin:2px 0 4px 32px}#ajOta .bar i{display:block;height:100%;width:0;background:var(--accent,#b0577f);transition:width .2s}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'ajOta'; document.body.appendChild(box);
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>';
  const show = html => { box.innerHTML = html; box.classList.add('on'); };
  const hide = () => box.classList.remove('on');
  const esc = v => String(v == null ? '' : v).replace(/[<>&"]/g, '');

  /* ---------- Ayarlar > Güncelleme bölümü ---------- */
  // st.phase: idle | checking | latest | available | downloading | done | error | offline
  const st = { phase: 'idle', msg: '', frac: 0, at: 0 };
  try { st.at = Number(localStorage.getItem('ajanda-ota-at') || 0); } catch (_) {}
  const css2 = document.createElement('style');
  css2.textContent = `#ajUpd .ucard{padding:4px 14px 14px}
.ufoot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:18px 8px 6px;font:13px system-ui;color:var(--muted,#8a8ba6)}
html body .ufoot button{border:0!important;background:none!important;color:var(--accent,#5b4ce0)!important;font:600 13.5px system-ui;padding:6px 0;min-height:0!important;box-shadow:none!important}
html body .ufoot button:disabled{opacity:.5}#ajUpd .uv{display:flex;align-items:center;gap:12px;padding:10px 0 6px}
#ajUpd .uv b{font-size:15px}#ajUpd .uv small{opacity:.65;font-size:12.5px}
#ajUpd .pill{margin-left:auto;font:600 12px system-ui,sans-serif;padding:4px 10px;border-radius:99px;background:rgba(120,125,150,.14);color:inherit;white-space:nowrap}
#ajUpd .pill.ok{background:rgba(46,160,90,.15);color:#23854a}#ajUpd .pill.new{background:color-mix(in srgb,var(--accent,#b0577f) 15%,transparent);color:var(--accent,#b0577f)}#ajUpd .pill.err{background:rgba(210,60,60,.13);color:#c03a3a}
#ajUpd .pill.run{background:rgba(70,110,220,.13);color:#3d63c9}
#ajUpd .ubar{height:6px;border-radius:3px;background:rgba(120,125,150,.18);overflow:hidden;margin:6px 0 2px}#ajUpd .ubar i{display:block;height:100%;width:0;background:var(--accent,#b0577f);transition:width .2s}
#ajUpd .unote{margin:4px 0 8px;padding:9px 11px;border-radius:12px;background:rgba(176,87,127,.08);font-size:13px}
#ajUpd .ubtns{display:flex;gap:8px;margin-top:6px}#ajUpd .ubtns .act{flex:1;margin:0;text-align:center;border-radius:12px;padding:11px;background:color-mix(in srgb,var(--ink) 6%,transparent)!important;border:0!important;color:var(--ink)!important;font:600 14.5px system-ui}
#ajUpd .act.pri{background:var(--accent,#b0577f)!important;color:#fff!important;border-color:transparent!important}
#ajUpd .act[disabled]{opacity:.55}
#ajUpd .spin{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;vertical-align:-2px;margin-right:6px;animation:ajspin .8s linear infinite}@keyframes ajspin{to{transform:rotate(360deg)}}`;
  document.head.appendChild(css2);
  const fmtAt = t => t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'henüz yok';
  function section() {
    const sheet = document.querySelector('#ajSet .sheet'); if (!sheet) return null;
    let sec = document.getElementById('ajUpd');
    if (!sec) { sec = document.createElement('div'); sec.id = 'ajUpd'; }
    if (sec.parentNode !== sheet || sheet.lastElementChild !== sec) sheet.appendChild(sec);
    return sec;
  }
  function paint() {
    const sec = section(); if (!sec) return;
    const cur = local && local.name ? local.name : '—';
    const P_ = {
      idle: ['', 'Denetlenmedi'], checking: ['run', '<span class="spin"></span>Denetleniyor'], latest: ['ok', 'Güncel'],
      available: ['new', 'Güncelleme var'], downloading: ['run', '<span class="spin"></span>İndiriliyor'], done: ['ok', 'Yüklendi'],
      error: ['err', 'Hata'], offline: ['err', 'İnternet yok']
    }[st.phase] || ['', ''];
    let body = '';
    if (st.phase === 'available' && remote) body = `<div class="unote"><b>Yeni sürüm ${esc(remote.name || remote.v)}</b><br>${esc(remote.note || 'Yeni özellikler ve düzeltmeler var')}</div>`;
    if (st.phase === 'downloading') body = `<div class="ubar"><i style="width:${Math.round(st.frac * 100)}%"></i></div><p class="tip" style="margin:2px 0 6px">${esc(st.msg)} · %${Math.round(st.frac * 100)}</p>`;
    if (st.phase === 'done') body = `<p class="tip">${esc(st.msg || 'Güncelleme yüklendi')}</p>`;
    if (st.phase === 'error' || st.phase === 'offline') body = `<p class="tip">${esc(st.msg)}</p>`;
    const busyNow = st.phase === 'checking' || st.phase === 'downloading';
    const btns = st.phase === 'available'
      ? `<button type="button" class="act" data-u="check">Tekrar denetle</button><button type="button" class="act pri" data-u="go">${NATIVE ? 'İndir ve yükle' : 'Yenile'}</button>`
      : st.phase === 'error' && remote && Number(remote.v) > Number((local || {}).v || 0)
      ? `<button type="button" class="act" data-u="check">Denetle</button><button type="button" class="act pri" data-u="go">Tekrar dene</button>`
      : `<button type="button" class="act" data-u="check"${busyNow ? ' disabled' : ''}>Güncellemeleri denetle</button>`;
    // Sakin durumlarda yalnızca en altta tek satır; güncelleme varken / inerken / hata varken kart gösterilir
    if (!['available', 'downloading', 'error', 'offline'].includes(st.phase)) {
      const lbl = { idle: '', checking: 'denetleniyor…', latest: 'Güncel', done: 'Yüklendi' }[st.phase] || '';
      sec.innerHTML = `<div class="ufoot"><span>Efnotes ${esc(cur)}${lbl ? ' · ' + lbl : ''}</span><button type="button" data-u="check"${busyNow ? ' disabled' : ''}>Güncellemeleri denetle</button></div><div class="ufoot" style="margin-top:0"><span></span><button type="button" data-u="mem">Bellek durumu</button></div>`;
      sec.querySelectorAll('[data-u=check]').forEach(b => b.onclick = () => { if (!busy) check(true, true); });
      sec.querySelectorAll('[data-u=mem]').forEach(b => b.onclick = () => {
        if (!window.ajandaMemReport || !window.ajandaInfo) return;
        window.ajandaInfo('Bellek durumu', window.ajandaMemReport());
        setTimeout(() => { const d = [...document.querySelectorAll('.dtx')].pop(); if (d) d.style.whiteSpace = 'pre-line'; }, 0);
      });
      return;
    }
    sec.innerHTML = `<h6 class="sh6">Güncelleme</h6><div class="scard ucard">
      <div class="uv"><span class="ic" style="background:var(--accent,#b0577f)"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5"/></svg></span><div><b>Efnotes ${esc(cur)}</b><br><small>Son denetim: ${fmtAt(st.at)}</small></div><span class="pill ${P_[0]}">${P_[1]}</span></div>
      ${body}<div class="ubtns">${btns}</div></div>`;
    sec.querySelectorAll('[data-u=check]').forEach(b => b.onclick = () => { if (!busy) check(true, true); });
    sec.querySelectorAll('[data-u=go]').forEach(b => b.onclick = () => { if (NATIVE) update(); else location.reload(); });
  }
  const setSt = (phase, msg, frac) => { st.phase = phase; st.msg = msg || ''; if (frac != null) st.frac = frac; paint(); };
  // Ayarlar açıldıkça bölüm en altta yeniden çizilir (kütüphane ayarları da araya bölüm ekliyor).
  const hook = () => {
    const w = document.getElementById('ajSet'); if (!w) return setTimeout(hook, 500);
    new MutationObserver(() => { if (w.classList.contains('open')) setTimeout(paint, 0); }).observe(w, { attributes: true, attributeFilter: ['class'] });
    paint();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();

  function offer() {
    const note = remote.note ? String(remote.note).replace(/[<>&]/g, '') : 'Yeni özellikler ve düzeltmeler var';
    show(`<div class="t">${ICON}<span>Güncelleme hazır${remote.name ? ' · ' + String(remote.name).replace(/[<>&]/g, '') : ''}</span></div><div class="s">${note}</div><div class="b"><button class="no" type="button">Sonra</button><button class="ok" type="button">Güncelle</button></div>`);
    box.querySelector('.no').onclick = () => { hide(); try { localStorage.setItem('ajanda-ota-later', String(remote.v)); } catch (_) {} };
    box.querySelector('.ok').onclick = () => update();
  }
  function progress(txt, f) {
    setSt('downloading', txt, f);
    if (!box.querySelector('.bar')) show(`<div class="t">${ICON}<span>Güncelleniyor…</span></div><div class="bar"><i></i></div><div class="s" style="margin-bottom:0"></div>`);
    box.querySelector('.bar i').style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%';
    box.querySelector('.s').textContent = txt;
  }
  function fail(msg) {
    setSt('error', msg);
    show(`<div class="t">${ICON}<span>Güncellenemedi</span></div><div class="s">${msg}</div><div class="b"><button class="no" type="button">Kapat</button><button class="ok" type="button">Tekrar dene</button></div>`);
    box.querySelector('.no').onclick = hide; box.querySelector('.ok').onclick = () => update();
  }

  /* ---------- kontrol ---------- */
  async function getJSON(u) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); }
  // GitHub'dan okuma: önce normal istek, olmazsa uygulamanın kendi bağlantısı (tarayıcı kısıtlamasına takılmaz).
  async function remoteGet(u, blob) {
    try { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return blob ? r.blob() : r.json(); }
    catch (e) {
      const H = P.CapacitorHttp; if (!H) throw e;
      const r = await H.get({ url: u, responseType: blob ? 'blob' : 'json', headers: { 'Cache-Control': 'no-cache' } });
      if (r.status >= 400) throw new Error(r.status);
      if (!blob) return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
      const bin = atob(String(r.data)), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return new Blob([a]);
    }
  }
  async function check(force, manual) {
    if (busy || st.phase === 'checking') return;
    if (!navigator.onLine) { if (manual) setSt('offline', 'Güncellemeyi denetlemek için internete bağlan'); return; }
    const now = Date.now(); if (!force && now - lastCheck < 20 * 60 * 1000) return; lastCheck = now;
    try {
      if (!local) local = await getJSON('version.json?t=' + now);
    } catch (_) { local = { v: 0 }; }
    const prev = st.phase, prevMsg = st.msg; setSt('checking');
    let found = null;
    const list = NATIVE ? REMOTES : [new URL('./', location.href).href];
    for (const r of list) {
      try {
        const j = NATIVE ? await remoteGet(r + 'version.json?t=' + now, false) : await getJSON(r + 'version.json?t=' + now);
        if (j && j.app === 'efnotes' && Number(j.v) > 0) { found = j; base = r; break; }
      } catch (_) {}
    }
    st.at = Date.now(); try { localStorage.setItem('ajanda-ota-at', String(st.at)); } catch (_) {}
    if (!found) { setSt('error', 'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.'); return; }
    remote = found;
    if (Number(remote.v) <= Number(local.v || 0)) { if (prev === 'done' && !manual) setSt('done', prevMsg); else setSt('latest'); return; }
    setSt('available');
    if (!NATIVE) return; // web: bildirim yok, ayarlarda "Yenile" görünür
    let later = 0; try { later = Number(localStorage.getItem('ajanda-ota-later') || 0); } catch (_) {}
    if (!force && later === Number(remote.v)) return; // "Sonra" denen sürüm bir sonraki açılışa kadar tekrar sorulmaz
    if (!manual) offer();
  }
  window.ajandaCheckUpdate = () => { lastCheck = 0; try { localStorage.removeItem('ajanda-ota-later'); } catch (_) {} return check(true, true); };

  /* ---------- indirme ve yazma ---------- */
  const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
  async function writeBlob(path, blob) {
    const CH = 3 * 1024 * 1024; // 3 MB parçalar (büyük model dosyaları belleği taşırmasın)
    if (blob.size <= CH) { await FS.writeFile({ path: ROOT + '/' + path, data: await b64(blob), directory: DIR, recursive: true }); return; }
    for (let i = 0, first = true; i < blob.size; i += CH, first = false) {
      const data = await b64(blob.slice(i, i + CH));
      if (first) await FS.writeFile({ path: ROOT + '/' + path, data, directory: DIR, recursive: true });
      else await FS.appendFile({ path: ROOT + '/' + path, data, directory: DIR });
    }
  }
  async function exists(path) { try { await FS.stat({ path: ROOT + '/' + path, directory: DIR }); return true; } catch (_) { return false; } }
  // PDF.js ve yapay zekâ dosyaları GitHub'da yok, APK'nın içinde: ilk güncellemede bir kez telefona kopyalanır.
  // Uygulamaya gömülü yazı tipleri (fonts/): güncellenmiş dosyalar klasörüne bir kez kopyalanır.
  async function fontList() { try { const m = await getJSON('fonts/manifest.json'); return (m.files || []).map(f => 'fonts/' + f).concat('fonts/manifest.json'); } catch (_) { return []; } }
  async function heavyList() {
    const list = ['pdf.min.js', 'pdf.worker.min.js'];
    try { const m = await getJSON('tjs/manifest.json'); (m.files || []).forEach(f => list.push('tjs/' + f)); list.push('tjs/manifest.json'); } catch (_) {}
    list.push(...await fontList());
    ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'].forEach(f => list.push('models/briaai/RMBG-1.4/' + f));
    return list;
  }
  async function update() {
    if (busy || !remote) return; busy = true;
    try {
      const files = (remote.files || []).filter(f => typeof f === 'string' && !/\.\.|^\//.test(f));
      if (!files.includes('index.html')) throw new Error('liste');
      const heavy = (await exists('pdf.min.js')) ? ((await exists('fonts/fonts.css')) ? [] : await fontList()) : await heavyList();
      const total = files.length + heavy.length; let done = 0;
      for (const f of files) {
        progress('Yeni dosyalar indiriliyor (' + (done + 1) + '/' + total + ')', done / total);
        let blob = await remoteGet(base + f + '?v=' + remote.v + '&t=' + Date.now(), true);
        if (PATCH[f]) blob = new Blob([PATCH[f](await blob.text())], { type: blob.type || 'text/plain' });
        await writeBlob(f, blob); done++;
      }
      for (const f of heavy) {
        progress('Uygulama dosyaları hazırlanıyor (yalnızca ilk sefer)', done / total);
        try { const r = await fetch(f); if (r.ok) await writeBlob(f, await r.blob()); } catch (_) {}
        done++;
      }
      await writeBlob('version.json', new Blob([JSON.stringify(remote)], { type: 'application/json' }));
      progress('Tamamlandı, uygulama yeniden açılıyor…', 1);
      const u = await FS.getUri({ path: ROOT, directory: DIR });
      const path = decodeURIComponent(String(u.uri).replace(/^file:\/\//, ''));
      try { localStorage.removeItem('ajanda-ota-later'); localStorage.setItem('ajanda-ota-done', JSON.stringify({ v: remote.v, name: remote.name || '', t: Date.now() })); } catch (_) {}
      await new Promise(r => setTimeout(r, 400));
      await WV.setServerBasePath({ path });
      try { await WV.persistServerBasePath(); } catch (_) {}
    } catch (e) {
      console.warn('güncelleme', e);
      fail('İnternet bağlantını kontrol edip tekrar dene. Notların ve defterlerin etkilenmedi.');
    } finally { busy = false; }
  }

  // Yeni sürüm açıldıktan sonra bir kez "yüklendi" gösterilir.
  (async () => {
    let d = null; try { d = JSON.parse(localStorage.getItem('ajanda-ota-done') || 'null'); } catch (_) {}
    try { local = await getJSON('version.json?t=' + Date.now()); } catch (_) { local = local || { v: 0 }; }
    if (d && Number(d.v) === Number(local.v)) {
      try { localStorage.removeItem('ajanda-ota-done'); } catch (_) {}
      setSt('done', 'Sürüm ' + (d.name || d.v) + ' yüklendi ve kullanılıyor.');
      if (NATIVE) { show(`<div class="t">${ICON}<span>Güncelleme yüklendi · ${esc(d.name || d.v)}</span></div><div class="s" style="margin-bottom:0">Yeni sürüm kullanımda</div>`); setTimeout(hide, 3500); }
    } else paint();
  })();
  if (!NATIVE) return;
  // Güncellenmiş dosyalardan açıldıysa bu konum kalıcı kaydedilir (uygulama kapanıp açılınca da yeni sürüm açılır).
  try { Promise.resolve(WV.getServerBasePath()).then(r => { if (r && /\/live\/?$/.test(String(r.path || ''))) WV.persistServerBasePath(); }).catch(() => {}); } catch (_) {}
  setTimeout(() => check(true), 4000);
  window.addEventListener('online', () => setTimeout(() => check(true), 1500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(false); });
})();

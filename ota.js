/* Efnotes — APK içi güncelleme.
   Uygulama tamamen internetsiz çalışır. İnternet varken GitHub'daki version.json kontrol edilir;
   yeni sürüm varsa ekranda "Güncelleme hazır" bildirimi çıkar. "Güncelle"ye basınca yeni dosyalar
   indirilip telefona kaydedilir ve uygulama bu dosyalardan açılır — APK'yı yeniden kurmak gerekmez.
   Notlar, defterler ve ayarlar aynı yerde kalır (uygulamanın adresi değişmez). */
(() => {
  'use strict';
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.Plugins || {};
  const FS = P.Filesystem;
  let WV = P.WebView;
  try { if (!WV && C.registerPlugin) WV = C.registerPlugin('WebView'); } catch (_) {}
  if (!FS || !WV) return;

  const REMOTES = ['https://fatihegeli64-blip.github.io/ajanda-defter/', 'https://fatihegeli64-blip.github.io/'];
  const DIR = 'DATA', ROOT = 'live';
  const LAST = 'ajanda-ota-check';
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
#ajOta .t svg{width:22px;height:22px;flex:0 0 auto;color:#b0577f}
#ajOta .s{margin:4px 0 10px 32px;color:#5c6075;font-size:13px}
#ajOta .b{display:flex;gap:8px;justify-content:flex-end}
#ajOta button{border:0;border-radius:12px;padding:9px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}
#ajOta .no{background:#f1f2f8;color:#1d2033}#ajOta .ok{background:#b0577f;color:#fff}
#ajOta .bar{height:6px;border-radius:3px;background:#eceef5;overflow:hidden;margin:2px 0 4px 32px}#ajOta .bar i{display:block;height:100%;width:0;background:#b0577f;transition:width .2s}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'ajOta'; document.body.appendChild(box);
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>';
  const show = html => { box.innerHTML = html; box.classList.add('on'); };
  const hide = () => box.classList.remove('on');
  function offer() {
    const note = remote.note ? String(remote.note).replace(/[<>&]/g, '') : 'Yeni özellikler ve düzeltmeler var.';
    show(`<div class="t">${ICON}<span>Güncelleme hazır${remote.name ? ' · ' + String(remote.name).replace(/[<>&]/g, '') : ''}</span></div><div class="s">${note}</div><div class="b"><button class="no" type="button">Sonra</button><button class="ok" type="button">Güncelle</button></div>`);
    box.querySelector('.no').onclick = () => { hide(); try { localStorage.setItem('ajanda-ota-later', String(remote.v)); } catch (_) {} };
    box.querySelector('.ok').onclick = () => update();
  }
  function progress(txt, f) {
    if (!box.querySelector('.bar')) show(`<div class="t">${ICON}<span>Güncelleniyor…</span></div><div class="bar"><i></i></div><div class="s" style="margin-bottom:0"></div>`);
    box.querySelector('.bar i').style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%';
    box.querySelector('.s').textContent = txt;
  }
  function fail(msg) {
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
  async function check(force) {
    if (busy || !navigator.onLine) return;
    const now = Date.now(); if (!force && now - lastCheck < 20 * 60 * 1000) return; lastCheck = now;
    try {
      if (!local) local = await getJSON('version.json?t=' + now);
    } catch (_) { local = { v: 0 }; }
    for (const r of REMOTES) {
      try {
        const j = await remoteGet(r + 'version.json?t=' + now, false);
        if (j && j.app === 'efnotes' && Number(j.v) > 0) { remote = j; base = r; break; }
      } catch (_) {}
    }
    if (!remote || Number(remote.v) <= Number(local.v || 0)) return;
    let later = 0; try { later = Number(localStorage.getItem('ajanda-ota-later') || 0); } catch (_) {}
    if (!force && later === Number(remote.v)) return; // "Sonra" denen sürüm bir sonraki açılışa kadar tekrar sorulmaz
    offer();
  }
  window.ajandaCheckUpdate = () => { lastCheck = 0; try { localStorage.removeItem('ajanda-ota-later'); } catch (_) {} return check(true); };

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
  async function heavyList() {
    const list = ['pdf.min.js', 'pdf.worker.min.js'];
    try { const m = await getJSON('tjs/manifest.json'); (m.files || []).forEach(f => list.push('tjs/' + f)); list.push('tjs/manifest.json'); } catch (_) {}
    ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'].forEach(f => list.push('models/briaai/RMBG-1.4/' + f));
    return list;
  }
  async function update() {
    if (busy || !remote) return; busy = true;
    try {
      const files = (remote.files || []).filter(f => typeof f === 'string' && !/\.\.|^\//.test(f));
      if (!files.includes('index.html')) throw new Error('liste');
      const heavy = (await exists('pdf.min.js')) ? [] : await heavyList();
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
      try { localStorage.removeItem('ajanda-ota-later'); } catch (_) {}
      await new Promise(r => setTimeout(r, 400));
      await WV.setServerBasePath({ path });
      try { await WV.persistServerBasePath(); } catch (_) {}
    } catch (e) {
      console.warn('güncelleme', e);
      fail('İnternet bağlantını kontrol edip tekrar dene. Notların ve defterlerin etkilenmedi.');
    } finally { busy = false; }
  }

  // Güncellenmiş dosyalardan açıldıysa bu konum kalıcı kaydedilir (uygulama kapanıp açılınca da yeni sürüm açılır).
  try { Promise.resolve(WV.getServerBasePath()).then(r => { if (r && /\/live\/?$/.test(String(r.path || ''))) WV.persistServerBasePath(); }).catch(() => {}); } catch (_) {}
  setTimeout(() => check(true), 4000);
  window.addEventListener('online', () => setTimeout(() => check(true), 1500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(false); });
})();

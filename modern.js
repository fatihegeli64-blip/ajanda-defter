/* Ajanda Studio — modern.js
   Tema, gerçekçi kalem çizimleri, ayarlar paneli, tam ekran/odak modu ve PWA kaydı. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'ajanda-settings-v1';
  const defaults = { theme: 'indigo', dark: false, pressure: 1, smooth: 0, focus: false, snap: true };
  let S = { ...defaults };
  try { S = { ...defaults, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (_) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} };

  /* ---------- Stil ---------- */
  const css = `
  html{color-scheme:light}
  html[data-theme=dark]{color-scheme:dark}
  body{background:var(--bg)!important;color:var(--ink)}
  .appbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important;box-shadow:0 1px 0 rgba(0,0,0,.02)}
  .brandmark{background:linear-gradient(135deg,var(--accent),var(--accent2))!important;box-shadow:0 4px 12px color-mix(in srgb,var(--accent) 40%,transparent)}
  .brand,.docname{color:var(--ink)!important}
  .rail{background:var(--panel)!important;border-right:1px solid var(--line)!important}
  .rail button{color:var(--muted)!important}
  .rail button.active{background:var(--soft)!important;color:var(--accent)!important}
  .toolbar,.notein-toolbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important}
  .notein-toolbar .pen.active{background:var(--soft)!important}
  .notein-toolbar .pen:active{background:var(--soft)!important}
  .notein-toolbar .tbtn,.hbtn{color:var(--ink2)!important}
  .notein-toolbar .tbtn:active,.hbtn:active,.notein-toolbar .tbtn.active{background:var(--soft)!important;color:var(--accent)!important}
  .vsep{background:var(--line)!important}
  button{background:var(--card);color:var(--ink);border-color:var(--line)}
  button:active,button.active{background:var(--accent)!important;border-color:var(--accent)!important;color:#fff!important}
  .fileButton,.bigButton{background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;border:0!important;box-shadow:0 6px 16px color-mix(in srgb,var(--accent) 35%,transparent)}
  .bookViewport,.reader,.center{background:var(--stage)!important}
  .book{filter:drop-shadow(0 14px 30px rgba(20,22,50,.22))}
  .welcome{background:var(--bg)!important;color:var(--ink)!important}
  .pen-pop,.aj-dlg,.aj-sheet,.panel,aside{background:var(--panel)!important;color:var(--ink)!important;border-color:var(--line)!important}
  .palette button,.dotbtn{box-shadow:0 0 0 1px var(--line)!important}
  .book{background:var(--stage)!important}
  input,select,textarea{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px}
  input[type=range]{accent-color:var(--accent)}
  html[data-theme=dark] .notein-toolbar .pen svg{filter:brightness(.95)}
  html[data-theme=dark] .book .page{box-shadow:0 0 0 1px rgba(255,255,255,.04)}
  /* kalem çizimleri */
  .notein-toolbar .pen svg{stroke:none!important;fill:none!important;overflow:visible}
  .notein-toolbar .pen{border-radius:12px 12px 0 0}
  .notein-toolbar .pen.active svg{filter:drop-shadow(0 -2px 3px rgba(0,0,0,.18))}
  /* ayarlar */
  #ajSet{position:fixed;inset:0;z-index:99990;display:none;background:rgba(10,12,30,.38);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
  #ajSet.open{display:block}
  #ajSet .sheet{position:absolute;right:0;top:0;bottom:0;width:min(380px,100%);background:var(--panel);color:var(--ink);padding:18px 18px 28px;overflow:auto;box-shadow:var(--shadow);animation:ajIn .18s ease}
  @keyframes ajIn{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
  #ajSet h3{margin:0 0 14px;font:600 18px system-ui;display:flex;align-items:center;justify-content:space-between}
  #ajSet h4{margin:20px 0 8px;font:600 12px system-ui;letter-spacing:.8px;text-transform:uppercase;color:var(--muted)}
  #ajSet .row{display:flex;align-items:center;gap:10px;justify-content:space-between;margin:10px 0;font-size:14px}
  #ajSet .row input[type=range]{flex:1;max-width:190px}
  #ajSet .chips{display:flex;flex-wrap:wrap;gap:8px}
  #ajSet .chip{width:44px;height:44px;border-radius:14px;border:2px solid transparent!important;padding:0;display:grid;place-items:center;color:#fff;font-size:11px;background:var(--c)!important}
  #ajSet .chip.on{border-color:var(--ink)!important;box-shadow:0 0 0 2px var(--panel) inset}
  #ajSet .sw{position:relative;width:46px;height:28px;border-radius:99px;background:var(--line);border:0;padding:0;flex:0 0 auto}
  #ajSet .sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transition:transform .15s}
  #ajSet .sw.on{background:var(--accent)!important}#ajSet .sw.on::after{transform:translateX(18px)}
  #ajSet .tip{font-size:12.5px;color:var(--muted);line-height:1.5;margin:6px 0}
  #ajSet .act{width:100%;margin:6px 0;padding:11px;border-radius:12px;text-align:left}
  body.focus .appbar{display:none!important}
  body.focus .workspace{height:100dvh!important}
  #ajFocusExit{position:fixed;top:8px;right:8px;z-index:99980;display:none;width:38px;height:38px;border-radius:50%;padding:0;opacity:.55;font-size:16px}
  body.focus #ajFocusExit{display:block}
  body.standalone .workspace{height:calc(100dvh - 58px - env(safe-area-inset-bottom))}
  body.standalone.focus .workspace{height:calc(100dvh - env(safe-area-inset-bottom))!important}
  `;
  const st = document.createElement('style'); st.id = 'ajModernCss'; st.textContent = css; document.head.appendChild(st);

  /* ---------- Tema ---------- */
  const THEMES = [
    ['indigo', 'Gece mavisi', '#4f46e5'], ['ocean', 'Okyanus', '#0b7fd6'], ['emerald', 'Zümrüt', '#0f9d74'],
    ['rose', 'Gül', '#e0457b'], ['classic', 'Klasik', '#876b55']
  ];
  function applyTheme() {
    const root = document.documentElement;
    if (S.dark) root.setAttribute('data-theme', 'dark');
    else if (S.theme === 'indigo') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', S.theme);
    if (S.dark && S.theme !== 'indigo') root.style.setProperty('--accent', THEMES.find(t => t[0] === S.theme)?.[2] || '');
    else root.style.removeProperty('--accent');
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = S.dark ? '#12131a' : '#ffffff';
    document.body.classList.toggle('focus', !!S.focus);
  }
  function applyInk() {
    window.ajandaInk = window.ajandaInk || {};
    window.ajandaInk.pressure = S.pressure;
    window.ajandaInk.smooth = S.smooth;
    window.ajandaInk.snap = S.snap;
  }

  /* ---------- Gerçekçi kalemler ---------- */
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="ajCyl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".22" stop-color="#fff" stop-opacity=".42"/><stop offset=".4" stop-color="#fff" stop-opacity=".08"/><stop offset=".75" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
    <linearGradient id="ajGold" x1="0" x2="1"><stop offset="0" stop-color="#8a6a1f"/><stop offset=".3" stop-color="#f6e08a"/><stop offset=".55" stop-color="#d4a62e"/><stop offset="1" stop-color="#7a5a14"/></linearGradient>
    <linearGradient id="ajSteel" x1="0" x2="1"><stop offset="0" stop-color="#7d8190"/><stop offset=".35" stop-color="#f4f5f9"/><stop offset=".6" stop-color="#b8bcc9"/><stop offset="1" stop-color="#686c7a"/></linearGradient>
    <linearGradient id="ajWood" x1="0" x2="1"><stop offset="0" stop-color="#c79a62"/><stop offset=".4" stop-color="#f3d9ae"/><stop offset="1" stop-color="#b98a52"/></linearGradient>
    <linearGradient id="ajRubber" x1="0" x2="1"><stop offset="0" stop-color="#e8708a"/><stop offset=".35" stop-color="#ffb3c2"/><stop offset="1" stop-color="#d4506f"/></linearGradient>
    <linearGradient id="ajPaper" x1="0" x2="1"><stop offset="0" stop-color="#cfd3e0"/><stop offset=".3" stop-color="#ffffff"/><stop offset="1" stop-color="#b8bdcf"/></linearGradient>
  </defs></svg>`;
  const O = 'stroke="rgba(0,0,0,.28)" stroke-width=".55" stroke-linejoin="round"';
  const cyl = (x, y, w, h, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#ajCyl)"/>`;
  const PENS = {
    fountain: `
      <path d="M12 1.2 18.2 14.5 16 21H8l-2.2-6.5z" fill="url(#ajGold)" ${O}/>
      <path d="M12 6.5v9.5" stroke="rgba(60,40,0,.55)" stroke-width=".7" fill="none"/>
      <circle cx="12" cy="16.6" r="1.25" fill="#2a2118"/>
      <rect x="7" y="21" width="10" height="8" rx="1" fill="#26262e" ${O}/>${cyl(7, 21, 10, 8, 1)}
      <rect x="6.6" y="28.4" width="10.8" height="2.2" rx=".8" fill="url(#ajGold)" ${O}/>
      <rect x="6.6" y="30.6" width="10.8" height="13.4" fill="var(--pc)" ${O}/>${cyl(6.6, 30.6, 10.8, 13.4)}`,
    ballpoint: `
      <path d="M11.1 1.2h1.8l.9 4.6h-3.6z" fill="url(#ajSteel)" ${O}/>
      <path d="M9.4 5.8h5.2L16.6 17H7.4z" fill="url(#ajSteel)" ${O}/>
      <rect x="7.2" y="17" width="9.6" height="9" rx="1.2" fill="#2b2d36" ${O}/>${cyl(7.2, 17, 9.6, 9, 1.2)}
      <rect x="7" y="26" width="10" height="18" fill="var(--pc)" ${O}/>${cyl(7, 26, 10, 18)}
      <rect x="7.4" y="27.6" width="9.2" height="1.4" fill="url(#ajSteel)"/>`,
    pencil: `
      <path d="M12 1.6 14.4 8.6H9.6z" fill="#34343b" ${O}/>
      <path d="M9.6 8.6h4.8L17 16H7z" fill="url(#ajWood)" ${O}/>
      <path d="M10.2 10.3h3.6" stroke="rgba(120,80,30,.35)" stroke-width=".6"/>
      <rect x="7" y="16" width="10" height="28" fill="var(--pc)" ${O}/>${cyl(7, 16, 10, 28)}
      <path d="M12 16v28" stroke="rgba(0,0,0,.14)" stroke-width=".6"/>
      <rect x="7" y="16" width="10" height="2" fill="rgba(255,255,255,.35)"/>`,
    marker: `
      <path d="M10.3 1.4h3.4l1.1 7.4H9.2z" fill="var(--pc)" ${O}/><path d="M10.3 1.4h3.4l.5 3.4H9.8z" fill="rgba(0,0,0,.22)"/>
      <path d="M8.6 8.8h6.8l1.7 6.4H6.9z" fill="url(#ajPaper)" ${O}/>
      <rect x="6.9" y="15.2" width="10.2" height="28.8" rx="1.4" fill="var(--pc)" ${O}/>${cyl(6.9, 15.2, 10.2, 28.8, 1.4)}
      <rect x="6.9" y="24" width="10.2" height="8" fill="rgba(255,255,255,.78)"/><rect x="6.9" y="24" width="10.2" height="8" fill="url(#ajCyl)" opacity=".55"/>`,
    highlighter: `
      <path d="M6.8 11.8 9.4 3.2 16.2 1.4 17.2 11.8z" fill="var(--pc)" opacity=".92" ${O}/>
      <path d="M9.4 3.2 16.2 1.4l.3 3.2-7.1.7z" fill="rgba(255,255,255,.35)"/>
      <path d="M6 11.8h12l1.4 7.6H4.6z" fill="url(#ajPaper)" ${O}/>
      <rect x="4.6" y="19.4" width="14.8" height="24.6" rx="1.8" fill="var(--pc)" ${O}/>${cyl(4.6, 19.4, 14.8, 24.6, 1.8)}
      <rect x="4.6" y="19.4" width="14.8" height="3" fill="rgba(255,255,255,.45)"/>`,
    eraser: `
      <path d="M6.6 6.4a4 4 0 0 1 4-4h2.8a4 4 0 0 1 4 4V17H6.6z" fill="url(#ajRubber)" ${O}/>
      <rect x="6.4" y="17" width="11.2" height="27" fill="url(#ajPaper)" ${O}/>
      <rect x="6.4" y="22" width="11.2" height="3" fill="#4f6ee0" opacity=".85"/>${cyl(6.4, 17, 11.2, 27)}`
  };
  function drawPens() {
    if (!$('ajPenDefs')) { const d = document.createElement('div'); d.id = 'ajPenDefs'; d.innerHTML = DEFS; document.body.appendChild(d); }
    document.querySelectorAll('.pens .pen').forEach(b => {
      const k = b.dataset.kind || b.dataset.preset;
      const body = PENS[k]; if (!body) return;
      const svg = b.querySelector('svg'); if (!svg) return;
      svg.setAttribute('viewBox', '0 0 24 44'); svg.innerHTML = body;
    });
  }

  /* ---------- Ayarlar paneli ---------- */
  function build() {
    const wrap = document.createElement('div'); wrap.id = 'ajSet';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-label="Ayarlar">
      <h3>Ayarlar <button type="button" id="ajSetClose" style="width:36px;height:36px;padding:0;border-radius:50%">✕</button></h3>
      <h4>Görünüm</h4>
      <div class="chips" id="ajThemes"></div>
      <div class="row"><span>Koyu mod</span><button type="button" class="sw" id="ajDark" aria-label="Koyu mod"></button></div>
      <h4>Kalem hissi</h4>
      <div class="row"><span>Basınç duyarlılığı</span><input type="range" id="ajPress" min="0" max="150" step="5"><b id="ajPressV" style="min-width:42px;text-align:right"></b></div>
      <div class="row"><span>Çizgi stabilizasyonu</span><input type="range" id="ajSmooth" min="0" max="70" step="5"><b id="ajSmoothV" style="min-width:42px;text-align:right"></b></div>
      <p class="tip">Basınç duyarlılığı: dolma kalemde en belirgin, tükenmezde hafif, fosforlu kalemde yoktur. Stabilizasyon titrek elleri yumuşatır; yüksek değerde çizgi kalemi biraz geriden takip eder.</p>
      <div class="row"><span>Basılı tutunca şekli düzelt</span><button type="button" class="sw" id="ajSnap" aria-label="Şekil düzeltme"></button></div>
      <p class="tip">Çizgiyi bitirmeden kalemi ~yarım saniye sabit tut: eğri çizgi düzleşir, el çizimi daire/elips olur. İki parmakla kısa dokunuş = geri al.</p>
      <h4>Paylaş</h4>
      <button type="button" class="act" id="ajPdf">Notlarıyla birlikte PDF olarak paylaş</button>
      <h4>Ekran</h4>
      <button type="button" class="act" id="ajFocus">Odak modu: üst çubuğu gizle</button>
      <button type="button" class="act" id="ajFull">Tam ekran yap</button>
      <p class="tip" id="ajInstallTip"></p>
    </div>`;
    document.body.appendChild(wrap);
    const x = document.createElement('button'); x.id = 'ajFocusExit'; x.type = 'button'; x.title = 'Odak modundan çık'; x.textContent = '⤢';
    x.onclick = () => { S.focus = false; store(); applyTheme(); }; document.body.appendChild(x);
    const chips = $('ajThemes');
    THEMES.forEach(([id, name, col]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.title = name; b.style.setProperty('--c', col); b.dataset.id = id;
      b.onclick = () => { S.theme = id; store(); applyTheme(); sync(); }; chips.appendChild(b);
    });
    const sync = () => {
      chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.id === S.theme));
      $('ajDark').classList.toggle('on', S.dark); $('ajSnap').classList.toggle('on', S.snap);
      $('ajPress').value = Math.round(S.pressure * 100); $('ajPressV').textContent = Math.round(S.pressure * 100) + '%';
      $('ajSmooth').value = Math.round(S.smooth * 100); $('ajSmoothV').textContent = Math.round(S.smooth * 100) + '%';
    };
    $('ajDark').onclick = () => { S.dark = !S.dark; store(); applyTheme(); sync(); };
    $('ajPress').oninput = e => { S.pressure = e.target.value / 100; store(); applyInk(); sync(); };
    $('ajSmooth').oninput = e => { S.smooth = e.target.value / 100; store(); applyInk(); sync(); };
    $('ajSnap').onclick = () => { S.snap = !S.snap; store(); applyInk(); sync(); };
    $('ajPdf').onclick = () => { close(); window.ajandaExportPdf && window.ajandaExportPdf((document.title || 'Ajanda').replace(/ — .*/, '')); };
    $('ajFocus').onclick = () => { S.focus = true; store(); applyTheme(); close(); };
    const fsOk = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (!fsOk) $('ajFull').style.display = 'none';
    $('ajFull').onclick = () => {
      const d = document, el = d.documentElement;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch?.(() => {});
      close();
    };
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    $('ajInstallTip').textContent = standalone ? 'Uygulama ana ekran modunda çalışıyor; tarayıcı çubuğu yok.' :
      ios ? 'Safari adres çubuğunu kalıcı kaldırmak için: Paylaş ⎙ → "Ana Ekrana Ekle". Oradan açtığında çubuk hiç görünmez.' :
      'Tarayıcı çubuğunu kalıcı kaldırmak için: Chrome menüsü ⋮ → "Uygulamayı yükle" / "Ana ekrana ekle". Oradan açtığında çubuk görünmez.';
    const close = () => wrap.classList.remove('open');
    $('ajSetClose').onclick = close; wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
    // Üst çubuğa dişli düğmesi
    const bar = document.querySelector('.appbar'), anchor = $('projectSaveBtn');
    if (bar && !$('ajSetBtn')) {
      const g = document.createElement('button'); g.className = 'hbtn'; g.id = 'ajSetBtn'; g.type = 'button'; g.title = 'Ayarlar'; g.setAttribute('aria-label', 'Ayarlar');
      g.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      g.onclick = () => { sync(); wrap.classList.add('open'); };
      (anchor ? anchor.parentNode : bar).insertBefore(g, anchor || null);
    }
    sync();
  }

  /* ---------- PWA ---------- */
  function pwa() {
    const sa = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
    document.body.classList.toggle('standalone', !!sa);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  function init() { build(); drawPens(); applyTheme(); applyInk(); pwa(); window.ajandaSettings = { get: () => ({ ...S }), set: (k, v) => { S[k] = v; store(); applyTheme(); applyInk(); } }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Tema, ilk boyamadan önce uygulansın (kısa titreme olmasın)
  try { if (S.dark) document.documentElement.setAttribute('data-theme', 'dark'); else if (S.theme !== 'indigo') document.documentElement.setAttribute('data-theme', S.theme); } catch (_) {}
})();

/* Ajanda Studio — sanal sayfa modeli, kağıt türleri, kapaklar, sayfa işlemleri, yeni defter sihirbazı.
   Hiç sayfa haritası olmayan (düz PDF) belgelerde hiçbir şey değişmez. */
(() => {
  'use strict';
  const MAPKEY = 'ajanda-pagemap-v1';
  const AUDIOKEY = 'ajanda-audio-v1';

  /* ---------------------------------------------------------------- kağıt türleri */
  const PAPERS = [
    ['blank', 'Boş'], ['lined', 'Çizgili'], ['lined2', 'Geniş çizgi'], ['lined3', 'Dar çizgi'], ['margin', 'Kenar çizgili'],
    ['grid', 'Kareli'], ['grid2', 'İnce kareli'], ['dots', 'Noktalı'], ['iso', 'İzometrik'], ['cornell', 'Cornell'],
    ['todo', 'Yapılacaklar'], ['weekly', 'Haftalık'], ['month', 'Aylık'], ['music', 'Nota'], ['calli', 'Kaligrafi'], ['story', 'Storyboard']
  ];
  const PCOLORS = ['#ffffff', '#fbf6ea', '#fdf0f3', '#eef7f1', '#eaf1fb', '#f3effa', '#23262f', '#0f1013'];
  const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

  function drawPaper(ctx, e, w, h) {
    const bg = e.bg || '#ffffff', t = e.t || 'blank', dark = lum(bg) < 0.45;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const lc = dark ? 'rgba(255,255,255,.16)' : 'rgba(86,98,140,.30)', ac = dark ? 'rgba(255,140,160,.55)' : 'rgba(228,108,128,.6)', tx = dark ? 'rgba(255,255,255,.5)' : 'rgba(70,76,100,.6)';
    ctx.lineWidth = .7; ctx.strokeStyle = lc; ctx.fillStyle = lc; ctx.font = '600 9px system-ui,sans-serif';
    const hl = (y, x1 = 36, x2 = w - 36) => { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); };
    const vl = (x, y1 = 30, y2 = h - 30) => { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); };
    const rows = (gap, top = 72, bot = 40) => { for (let y = top; y < h - bot; y += gap) hl(y); };
    const dotsAt = (x, y, r = 1.1) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
    if (t === 'lined') rows(24);
    else if (t === 'lined2') rows(32);
    else if (t === 'lined3') rows(17, 56, 36);
    else if (t === 'margin') { rows(24); ctx.strokeStyle = ac; vl(62, 0, h); ctx.strokeStyle = lc; }
    else if (t === 'grid') { for (let x = 30; x <= w - 30; x += 20) vl(x); for (let y = 30; y <= h - 30; y += 20) hl(y, 30, w - 30); }
    else if (t === 'grid2') { for (let x = 30; x <= w - 30; x += 12) vl(x); for (let y = 30; y <= h - 30; y += 12) hl(y, 30, w - 30); }
    else if (t === 'dots') { for (let x = 36; x <= w - 30; x += 20) for (let y = 36; y <= h - 30; y += 20) dotsAt(x, y); }
    else if (t === 'iso') { let r = 0; for (let y = 36; y <= h - 30; y += 17.3, r++) for (let x = 36 + (r % 2 ? 10 : 0); x <= w - 30; x += 20) dotsAt(x, y); }
    else if (t === 'cornell') {
      const cx = w * .3; vl(cx, 70, h - 120); hl(h - 120, 30, w - 30); hl(70, 30, w - 30);
      for (let y = 96; y < h - 130; y += 24) hl(y, cx + 8, w - 30);
      ctx.fillStyle = tx; ctx.fillText('İPUÇLARI', 34, 84); ctx.fillText('NOTLAR', cx + 12, 84); ctx.fillText('ÖZET', 34, h - 106); ctx.fillStyle = lc;
    } else if (t === 'todo') {
      ctx.fillStyle = tx; ctx.font = '700 15px system-ui,sans-serif'; ctx.fillText('Yapılacaklar', 36, 50); ctx.fillStyle = lc;
      for (let y = 84; y < h - 40; y += 28) { ctx.strokeRect(38, y - 13, 13, 13); hl(y, 62, w - 36); }
    } else if (t === 'weekly') {
      const names = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'], top = 50, bh = (h - top - 30) / 7;
      ctx.fillStyle = tx;
      names.forEach((n, i) => { const y = top + i * bh; hl(y, 30, w - 30); ctx.fillText(n, 36, y + 14); });
      hl(h - 30, 30, w - 30); ctx.fillStyle = lc;
    } else if (t === 'month') {
      const L = 30, T = 70, cw = (w - 60) / 7, ch = (h - T - 40) / 6, n = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
      ctx.fillStyle = tx; n.forEach((s, i) => ctx.fillText(s, L + i * cw + cw / 2 - 6, T - 8)); ctx.fillStyle = lc;
      for (let i = 0; i <= 7; i++) vl(L + i * cw, T, T + 6 * ch); for (let j = 0; j <= 6; j++) hl(T + j * ch, L, L + 7 * cw);
    } else if (t === 'music') {
      for (let y = 60; y < h - 70; y += 62) for (let k = 0; k < 5; k++) hl(y + k * 8, 30, w - 30);
    } else if (t === 'calli') {
      for (let y = 60; y < h - 70; y += 54) { hl(y); ctx.strokeStyle = ac; hl(y + 12); hl(y + 24); ctx.strokeStyle = lc; hl(y + 36); }
    } else if (t === 'story') {
      const cw = (w - 84) / 2, ch = (h - 120) / 3;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const x = 30 + c * (cw + 24), y = 40 + r * (ch + 20); ctx.strokeRect(x, y, cw, ch * .66); hl(y + ch * .66 + 14, x, x + cw); hl(y + ch * .66 + 28, x, x + cw); }
    }
  }

  /* ---------------------------------------------------------------- kapaklar */
  const CSTYLES = [['solid', 'Düz'], ['gradient', 'Geçişli'], ['stripes', 'Çizgili'], ['dots', 'Puantiye'], ['waves', 'Dalga'], ['grid', 'Kareli'], ['spots', 'Benekli'], ['image', 'Kendi görselim']];
  const CCOLORS = [['#7a2b4f', '#e58bb0'], ['#2b3a7a', '#7aa2f0'], ['#1f6f5c', '#8fe0c0'], ['#8a4b1f', '#f0b97a'], ['#3b2f57', '#c4a5f0'], ['#a8324a', '#ffb3b3'], ['#2c2f36', '#8a93a6'], ['#d9a441', '#fff1c4'], ['#e87aa3', '#ffd6e5'], ['#4aa3c9', '#d8f1ff']];
  const rnd = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  async function loadBmp(id) {
    try { const b = await imgGet(id); if (!b) return null; return await createImageBitmap(b); } catch (_) { return null; }
  }
  async function drawCover(ctx, w, h, cv) {
    const c1 = cv.c1 || '#7a2b4f', c2 = cv.c2 || '#e58bb0', st = cv.style || 'solid';
    ctx.save(); ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    if (st === 'gradient') { const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
    else if (st === 'stripes') { ctx.fillStyle = c2; ctx.globalAlpha = .28; for (let x = -h; x < w + h; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 12, 0); ctx.lineTo(x + 12 + h, h); ctx.lineTo(x + h, h); ctx.fill(); } }
    else if (st === 'dots') { ctx.fillStyle = c2; ctx.globalAlpha = .35; for (let y = 14, r = 0; y < h; y += 22, r++) for (let x = 14 + (r % 2 ? 11 : 0); x < w; x += 22) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.2832); ctx.fill(); } }
    else if (st === 'waves') { ctx.strokeStyle = c2; ctx.globalAlpha = .4; ctx.lineWidth = 3; for (let y = 20; y < h + 20; y += 22) { ctx.beginPath(); for (let x = 0; x <= w; x += 6) ctx.lineTo(x, y + Math.sin(x / 22 + y / 30) * 8); ctx.stroke(); } }
    else if (st === 'grid') { ctx.strokeStyle = c2; ctx.globalAlpha = .3; ctx.lineWidth = 1; for (let x = 0; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } for (let y = 0; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); } }
    else if (st === 'spots') { const R = rnd(7); ctx.fillStyle = c2; ctx.globalAlpha = .4; for (let i = 0; i < 70; i++) { const x = R() * w, y = R() * h, r = 8 + R() * 18; ctx.beginPath(); ctx.ellipse(x, y, r, r * (.6 + R() * .5), R() * 3, 0, 6.2832); ctx.fill(); } }
    else if (st === 'image' && cv.img) {
      const bm = await loadBmp(cv.img);
      if (bm) { const s = Math.max(w / bm.width, h / bm.height), dw = bm.width * s, dh = bm.height * s; ctx.drawImage(bm, (w - dw) / 2, (h - dh) / 2, dw, dh); }
    }
    ctx.restore();
    // hafif ışık
    const sh = ctx.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(0,0,0,.22)'); sh.addColorStop(.06, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.08)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
    if (cv.spiral !== false) {
      for (let y = 22; y < h - 10; y += 19) {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(26, y, 3.2, 0, 6.2832); ctx.fill();
        const g = ctx.createLinearGradient(0, y - 3, 0, y + 3); g.addColorStop(0, '#f2f2f6'); g.addColorStop(.5, '#9ca0ad'); g.addColorStop(1, '#595c68');
        ctx.fillStyle = g; ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(8, y - 2.4, 36, 4.8, 2.4) : ctx.rect(8, y - 2.4, 36, 4.8)); ctx.fill();
      }
    }
    if (cv.title) {
      const tc = cv.tcolor || (lum(c1) < .55 || st === 'image' ? '#ffffff' : '#2a2430');
      ctx.fillStyle = tc; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (st === 'image') { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; }
      let fs = Math.min(46, w * .13); ctx.font = `800 ${fs}px "Inter",system-ui,sans-serif`;
      while (ctx.measureText(cv.title).width > w - 90 && fs > 14) { fs -= 2; ctx.font = `800 ${fs}px "Inter",system-ui,sans-serif`; }
      ctx.fillText(cv.title, w / 2 + 14, h * .42);
      if (cv.sub) { ctx.font = `600 ${Math.max(12, fs * .42)}px "Inter",system-ui,sans-serif`; ctx.globalAlpha = .85; ctx.fillText(cv.sub, w / 2 + 14, h * .42 + fs * .85); ctx.globalAlpha = 1; }
      ctx.shadowBlur = 0; ctx.textAlign = 'start';
    }
  }

  /* ---------------------------------------------------------------- görsel deposu (studio ile aynı IDB) */
  const imgDb = () => new Promise((res, rej) => { const r = indexedDB.open('ajanda-images-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('images'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function imgGet(id) { try { const d = await imgDb(); return await new Promise(res => { const q = d.transaction('images').objectStore('images').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (_) { return null; } }
  async function imgPut(id, blob) { const d = await imgDb(); return new Promise((res, rej) => { const tx = d.transaction('images', 'readwrite'); tx.objectStore('images').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
  async function shrinkImage(file, max = 1400) {
    const bm = await createImageBitmap(file), s = Math.min(1, max / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
  }
  const newImgId = () => 'cv-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------------------------------------------------------------- sayfa haritası + sanal belge */
  const loadMap = () => { try { const m = JSON.parse(localStorage.getItem(MAPKEY) || 'null'); return m && Array.isArray(m.pages) ? m : null; } catch (_) { return null; } };

  window.ajandaWrapPdf = async function (inner) {
    const map = loadMap(); if (!map) { window.ajandaPageMap = null; return inner; }
    let base = { width: 420, height: 595 };
    try { const p1 = await inner.getPage(1), v = p1.getViewport({ scale: 1 }); base = { width: v.width, height: v.height }; } catch (_) {}
    window.ajandaPageMap = map;
    document.documentElement.style.setProperty('--pg-ar', (base.width / base.height).toFixed(5)); document.body.classList.add('aj-ar');
    const fake = e => ({
      getViewport: ({ scale = 1 } = {}) => ({ width: base.width * scale, height: base.height * scale, scale, rotation: 0, viewBox: [0, 0, base.width, base.height] }),
      getAnnotations: async () => [],
      render({ canvasContext: ctx, viewport, transform }) {
        let dead = false;
        const promise = (async () => {
          ctx.save();
          if (transform) ctx.transform(transform[0], transform[1], transform[2], transform[3], transform[4], transform[5]);
          ctx.beginPath(); ctx.rect(0, 0, viewport.width, viewport.height); ctx.clip();
          ctx.scale(viewport.scale, viewport.scale);
          if (e.k === 'c') await drawCover(ctx, base.width, base.height, map.cover || {});
          else drawPaper(ctx, e, base.width, base.height);
          ctx.restore();
          if (dead) { const err = new Error('iptal'); err.name = 'RenderingCancelledException'; throw err; }
        })();
        return { promise, cancel() { dead = true; } };
      }
    });
    const doc = new Proxy(inner, {
      get(t, p) {
        if (p === 'numPages') return map.pages.length;
        if (p === 'getPage') return async n => { const e = map.pages[n - 1]; if (!e) throw new Error('sayfa yok'); return e.k === 'p' ? inner.getPage(e.n) : fake(e); };
        if (p === 'getPageIndex') return async ref => { const i = await inner.getPageIndex(ref); const k = map.pages.findIndex(e => e.k === 'p' && e.n === i + 1); return k < 0 ? 0 : k; };
        const v = t[p]; return typeof v === 'function' ? v.bind(t) : v;
      }
    });
    const go = Number(sessionStorage.getItem('ajanda-goto') || 0);
    if (go) { sessionStorage.removeItem('ajanda-goto'); const iv = setInterval(() => { if (window.ajandaGoTo) { clearInterval(iv); setTimeout(() => window.ajandaGoTo(go), 300); } }, 250); setTimeout(() => clearInterval(iv), 8000); }
    return doc;
  };

  /* ---------------------------------------------------------------- yardımcılar: arayüz */
  const css = `
  #ajPg{position:fixed;inset:0;z-index:100001;background:rgba(30,24,34,.46);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,sans-serif}
  #ajPg.open{display:flex}
  #ajPg .sheet{width:min(520px,100%);max-height:88vh;overflow:auto;background:var(--panel,#fff);color:var(--ink,#222);border-radius:22px 22px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.25)}
  #ajPg h3{margin:2px 0 12px;font-size:17px}
  #ajPg .it{display:flex;align-items:center;gap:10px;width:100%;padding:13px 12px;border:0;background:transparent;color:inherit;font:600 15px inherit;text-align:left;border-radius:12px;cursor:pointer}
  #ajPg .it:active,#ajPg .it:hover{background:rgba(120,110,160,.12)}
  #ajPg .it.bad{color:#d1344f}
  #ajPg .it[disabled]{opacity:.35;pointer-events:none}
  .pgw label{display:block;margin:14px 0 6px;font:700 12px inherit;letter-spacing:.04em;text-transform:uppercase;opacity:.65}
  .pgw .row{display:flex;flex-wrap:wrap;gap:8px}
  .pgw .pv{display:flex;gap:12px;align-items:flex-start}
  .pgw canvas.pvc{border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);background:#fff}
  .pgw .chip{padding:8px 12px;border-radius:99px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:inherit;font:600 13px inherit;cursor:pointer}
  .pgw .chip.on{background:var(--accent,#5b4be0);color:#fff;border-color:transparent}
  .pgw .sw{width:30px;height:30px;border-radius:50%;border:2px solid transparent;box-shadow:0 0 0 1px rgba(0,0,0,.18);cursor:pointer}
  .pgw .sw.on{border-color:var(--accent,#5b4be0);box-shadow:0 0 0 2px var(--accent,#5b4be0)}
  .pgw .pp{width:78px;cursor:pointer;text-align:center;font:600 11px inherit}
  .pgw .pp canvas{width:78px;border-radius:6px;border:2px solid transparent;box-shadow:0 2px 8px rgba(0,0,0,.2);display:block;margin-bottom:4px}
  .pgw .pp.on canvas{border-color:var(--accent,#5b4be0)}
  .pgw input[type=text]{width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:inherit;font:600 15px inherit;box-sizing:border-box}
  .pgw .btns{display:flex;gap:10px;margin-top:18px;position:sticky;bottom:-18px;padding:12px 0 4px;background:var(--panel,#fff)}.pgw .btns button{flex:1;padding:13px;border-radius:14px;border:0;font:700 15px inherit;cursor:pointer;background:rgba(120,110,160,.14);color:inherit}
  .pgw .btns .pri{background:var(--accent,#5b4be0);color:#fff}
  .aj-cell .pgm{position:absolute;bottom:22px;right:2px;width:30px;height:30px;border:0;border-radius:50%;background:rgba(255,253,249,.92);font-size:17px;line-height:30px;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25);color:#333}
  `;
  const arcss = 'body.aj-ar .page{aspect-ratio:var(--pg-ar)!important}body.aj-ar .book.cover .page:first-child{aspect-ratio:var(--pg-ar)!important}.aj-cell .th{aspect-ratio:var(--pg-ar,800/1280)!important}.pgw .mi{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto;vertical-align:-4px}.pgw .it .mi{margin-right:2px}.aj-selbar .mi{width:16px;height:16px;vertical-align:-3px;margin-right:4px}';
  const st = document.createElement('style'); st.textContent = css + arcss; document.head.appendChild(st);

  const PI_P = {
    plus: '<path d="M12 5v14M5 12h14"/>', before: '<path d="M4 5v14"/><path d="M9 12h11M13 8l-4 4 4 4"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', paper: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4M9 13h6M9 16.5h6"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>', palette: '<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-1.2-1-1.5-1-2.7 0-.9.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', check: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.5 2.5 4.5-5"/>',
    tostart: '<path d="M5 5v14M19 12H9M13 8l-4 4 4 4"/>', toend: '<path d="M19 5v14M5 12h10M11 8l4 4-4 4"/>', moveto: '<path d="M4 12h13M13 7l5 5-5 5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', all: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8M12 8v8"/>'
  };
  const EMO = { '➕': 'plus', '⬅️': 'before', '⬅': 'before', '⎘': 'copy', '◀': 'left', '▶': 'right', '📄': 'paper', '🗑': 'trash', '🎨': 'palette', '🎙': 'mic', '🔍': 'search', '☑': 'check', '⇤': 'tostart', '⇥': 'toend', '↦': 'moveto', '✕': 'close' };
  const PI = n => '<svg class="mi" viewBox="0 0 24 24">' + PI_P[n] + '</svg>';
  function fixEmoji(root) {
    root.querySelectorAll('button').forEach(b => {
      const t = b.firstChild; if (!t || t.nodeType !== 3) return;
      const m = Object.keys(EMO).find(k => t.nodeValue.trimStart().startsWith(k)); if (!m) return;
      const rest = t.nodeValue.trimStart().slice(m.length).trim(); const span = document.createElement('span'); span.innerHTML = PI(EMO[m]);
      b.insertBefore(span.firstChild, t); t.nodeValue = rest ? ' ' + rest : '';
      if (b.classList.contains('it')) b.style.gap = '10px';
    });
  }
  let host = null;
  function sheet(build) {
    return new Promise(resolve => {
      if (!host) { host = document.createElement('div'); host.id = 'ajPg'; document.body.appendChild(host); }
      host.innerHTML = '<div class="sheet pgw"></div>'; const box = host.firstChild;
      const done = v => { host.classList.remove('open'); resolve(v); };
      host.onclick = e => { if (e.target === host) done(null); };
      build(box, done); fixEmoji(box); host.classList.add('open');
    });
  }
  const el = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function miniPaper(e, wpx = 78) {
    const c = document.createElement('canvas'), W = 420, H = 595, k = 2; c.width = wpx * k; c.height = Math.round(wpx * k * H / W);
    const x = c.getContext('2d'); x.scale(c.width / W, c.width / W); drawPaper(x, e, W, H); return c;
  }

  /* paper seçici bileşeni: container'a çizer, st.t / st.bg günceller */
  function paperPicker(box, state, onChange) {
    const mk = () => {
      box.innerHTML = `<div class="row" data-pp>${PAPERS.map(([k, n]) => `<div class="pp ${state.t === k ? 'on' : ''}" data-k="${k}"><span></span>${n}</div>`).join('')}</div>
      <label>Kağıt rengi</label><div class="row">${PCOLORS.map(c => `<i class="sw ${state.bg === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></i>`).join('')}</div>`;
      box.querySelectorAll('.pp').forEach(p => { p.firstChild.replaceWith(miniPaper({ t: p.dataset.k, bg: state.bg })); p.onclick = () => { state.t = p.dataset.k; mk(); onChange && onChange(); }; });
      box.querySelectorAll('.sw').forEach(s => s.onclick = () => { state.bg = s.dataset.c; mk(); onChange && onChange(); });
    };
    mk();
  }

  /* ---------------------------------------------------------------- sayfa işlemleri */
  async function currentList() {
    // [{from:n, e:entry}] — haritası olmayan belgede kimlik haritası kurar
    const m = loadMap();
    if (m) return m.pages.map((e, i) => ({ from: i + 1, e }));
    const n = (typeof pdf !== 'undefined' && pdf) ? pdf.numPages : 0;
    return Array.from({ length: n }, (_, i) => ({ from: i + 1, e: { k: 'p', n: i + 1 } }));
  }
  async function commit(list, goto) {
    // bekleyen otomatik kayıtlar bitsin
    await new Promise(r => setTimeout(r, 1000));
    const J = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (_) { return d; } };
    const aud = J(AUDIOKEY, {}), na = {};
    const ink = J('ajanda-ink-v1', {}), objs = J('ajanda-studio-objects-v1', {}), marks = J('ajanda-bookmarks-v1', []);
    const ni = {}, no = {}, nm = [], clone = v => JSON.parse(JSON.stringify(v));
    const used = new Set();
    list.forEach((it, i) => {
      const n = i + 1; if (!it.from) return;
      if (ink[it.from]) ni[n] = clone(ink[it.from]);
      if (objs[it.from]) no[n] = clone(objs[it.from]);
      if (aud[it.from]) na[n] = clone(aud[it.from]);
      if (!used.has(it.from) && marks.includes(it.from)) nm.push(n);
      used.add(it.from);
    });
    const old = loadMap() || {};
    localStorage.setItem(MAPKEY, JSON.stringify({ v: 1, pages: list.map(x => x.e), cover: old.cover || null }));
    localStorage.setItem('ajanda-ink-v1', JSON.stringify(ni));
    localStorage.setItem('ajanda-studio-objects-v1', JSON.stringify(no));
    localStorage.setItem('ajanda-bookmarks-v1', JSON.stringify(nm));
    localStorage.setItem(AUDIOKEY, JSON.stringify(na));
    if (goto) sessionStorage.setItem('ajanda-goto', String(goto));
    localStorage.setItem('ajanda-skip-lib', '1');
    location.reload();
  }
  const baseSize = () => { try { const p = document.querySelector('.pdfPage'); return null; } catch (_) { return null; } };

  async function pickPaper(title, init) {
    const state = { t: init?.t || 'lined', bg: init?.bg || '#ffffff' };
    return sheet((box, done) => {
      box.innerHTML = `<h3>${esc(title)}</h3><div data-pk></div><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o>Tamam</button></div>`;
      paperPicker(box.querySelector('[data-pk]'), state);
      box.querySelector('[data-x]').onclick = () => done(null); box.querySelector('[data-o]').onclick = () => done(state);
    });
  }

  window.ajandaPageMenu = async function (n, anchor) {
    const list = await currentList(); if (!list.length) return;
    const e = list[n - 1]?.e; if (!e) return;
    const isCover = e.k === 'c', last = list.length;
    const act = await sheet((box, done) => {
      box.innerHTML = `<h3>Sayfa ${n}</h3>
      ${isCover ? '<button class="it" data-a="cover">🎨 Kapağı düzenle</button>' : ''}
      <button class="it" data-a="add">➕ Sonrasına boş sayfa ekle</button>
      <button class="it" data-a="addb">⬅️ Öncesine boş sayfa ekle</button>
      <button class="it" data-a="dup" ${isCover ? 'disabled' : ''}>⎘ Çoğalt</button>
      <button class="it" data-a="left" ${n <= (list[0].e.k === 'c' ? 2 : 1) || isCover ? 'disabled' : ''}>◀ Öne taşı</button>
      <button class="it" data-a="right" ${n >= last || isCover ? 'disabled' : ''}>▶ Arkaya taşı</button>
      <button class="it" data-a="paper" ${e.k === 'b' ? '' : 'disabled'}>📄 Kağıt türünü değiştir</button>
      <button class="it bad" data-a="del" ${isCover || last <= 1 ? 'disabled' : ''}>🗑 Sayfayı sil</button>`;
      box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => done(b.dataset.a));
    });
    if (!act) return;
    if (act === 'cover') { host && host.classList.remove('open'); return window.ajandaEditCover(window.ajandaLib ? window.ajandaLib.docId : 'default'); }
    const L = list.slice();
    const toBlank = p => ({ k: 'b', t: p.t, bg: p.bg });
    if (act === 'add' || act === 'addb') {
      const p = await pickPaper('Yeni sayfa kağıdı', e.k === 'b' ? e : null); if (!p) return;
      const at = act === 'add' ? n : n - 1; L.splice(at, 0, { from: null, e: toBlank(p) }); return commit(L, at + 1);
    }
    if (act === 'dup') { L.splice(n, 0, { from: L[n - 1].from, e: { ...e } }); return commit(L, n + 1); }
    if (act === 'left') { [L[n - 2], L[n - 1]] = [L[n - 1], L[n - 2]]; return commit(L, n - 1); }
    if (act === 'right') { [L[n], L[n - 1]] = [L[n - 1], L[n]]; return commit(L, n + 1); }
    if (act === 'paper') { const p = await pickPaper('Kağıt türü', e); if (!p) return; L[n - 1] = { from: L[n - 1].from, e: toBlank(p) }; return commit(L, n); }
    if (act === 'del') {
      const ok = await sheet((box, done) => { box.innerHTML = `<h3>Sayfa ${n} silinsin mi?</h3><p style="opacity:.75;margin:0 0 6px">Bu sayfadaki notlar da silinir.</p><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o style="background:#d1344f">Sil</button></div>`; box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true); });
      if (!ok) return; L.splice(n - 1, 1); return commit(L, Math.max(1, n - 1));
    }
  };

  /* ---------------------------------------------------------------- yeni defter sihirbazı */
  const SIZES = [['std', 'Standart (A5)', 420, 595], ['a3', 'A3', 842, 1191], ['a4', 'A4', 595, 842], ['a5', 'A5', 420, 595], ['a6', 'A6', 298, 420], ['a7', 'A7 (iPhone)', 210, 298], ['letter', 'Mektup', 612, 792], ['tabloid', 'Tabloid', 792, 1224], ['custom', 'Özel', 0, 0]];
  const CNAMES = ['Bordo', 'Mavi', 'Yeşil', 'Kahve', 'Mor', 'Kırmızı', 'Gri', 'Altın', 'Pembe', 'Turkuaz'];
  const PNAMES = ['Beyaz', 'Krem', 'Pembe', 'Yeşil', 'Mavi', 'Mor', 'Koyu gri', 'Siyah'];
  const wzcss = `
  #ajPg .sheet.wz{height:96vh;max-height:96vh;padding:0;background:#f4f4f6;color:#111;border-radius:26px 26px 0 0;display:flex;flex-direction:column;overflow:hidden}
  .wz .wh{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 6px}
  .wz .wh b{font:700 18px system-ui}
  .wz .rb{width:44px;height:44px;border-radius:50%;border:1px solid rgba(0,0,0,.1);background:#fff;display:grid;place-items:center;color:#111;box-shadow:0 2px 8px rgba(0,0,0,.08);cursor:pointer;padding:0}
  .wz .rb.pri{background:#3b7bc6;color:#fff;border:0}.wz .rb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .wz .wbody{flex:1;overflow:auto;padding:0 16px 24px;-webkit-overflow-scrolling:touch}
  .wz .tabs{display:flex;justify-content:center;gap:26px;padding:6px 0 14px}
  .wz .tab{width:132px;border-radius:24px;padding:12px 0 10px;text-align:center;cursor:pointer;position:relative;font:600 12px system-ui;color:#777;letter-spacing:.04em}
  .wz .tab.on{background:#fff;color:#111;box-shadow:0 2px 12px rgba(0,0,0,.06)}
  .wz .tab canvas{display:block;margin:10px auto 8px;width:84px;border-radius:6px;box-shadow:0 3px 10px rgba(0,0,0,.18)}
  .wz .tab small{display:block;font:500 15px system-ui;letter-spacing:0;text-transform:none}
  .wz .tab.on::after{content:"";position:absolute;left:50%;bottom:4px;width:60px;height:4px;margin-left:-30px;border-radius:2px;background:#3b7bc6}
  .wz .card{background:#fff;border-radius:22px;padding:0 18px;margin:10px 0}
  .wz .rw{display:flex;align-items:center;gap:12px;min-height:56px;border-bottom:1px solid rgba(0,0,0,.08);font:500 17px system-ui}
  .wz .rw:last-child{border-bottom:0}.wz .rw>span:first-child{min-width:64px}
  .wz .rw input[type=text]{flex:1;border:0;background:transparent;font:500 17px system-ui;color:#111;outline:0;padding:12px 0;min-width:0;text-align:left;box-sizing:border-box}
  .wz .rw .val{margin-left:auto;color:#6b6f78;display:flex;align-items:center;gap:8px;cursor:pointer;min-width:0}
  .wz .rw .val svg{width:18px;height:18px;fill:none;stroke:#999;stroke-width:2}
  .wz .rw .dot{width:30px;height:30px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
  .wz .sw2{display:flex;gap:10px;flex-wrap:wrap;padding:4px 0 14px}.wz .sw2 i{width:34px;height:34px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15);cursor:pointer;border:3px solid #fff;outline:2px solid transparent}.wz .sw2 i.on{outline-color:#3b7bc6}
  .wz .tg{margin-left:auto;width:52px;height:32px;border-radius:16px;background:#d6d6db;position:relative;cursor:pointer;flex:0 0 auto}.wz .tg::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:left .15s}.wz .tg.on{background:#34c759}.wz .tg.on::after{left:22px}
  .wz h4{margin:22px 4px 8px;font:700 13px system-ui;letter-spacing:.05em;color:#777;text-transform:uppercase}
  .wz .tpl{background:#fff;margin:14px -16px 0;padding:16px 16px 20px;border-radius:24px 24px 0 0}
  .wz .tpl h2{margin:0 0 12px;font:800 24px system-ui}
  .wz .hs{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 8px;-webkit-overflow-scrolling:touch}
  .wz .it2{flex:0 0 auto;width:96px;text-align:center;font:500 13px system-ui;color:#333;cursor:pointer;position:relative}
  .wz .it2 canvas{width:96px;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.18);margin-bottom:6px;border:2px solid transparent;box-sizing:border-box}
  .wz .it2.on canvas{border-color:#3b7bc6}.wz .it2.on::after{content:"✓";position:absolute;left:50%;top:60px;margin-left:-16px;width:32px;height:32px;border-radius:50%;background:#3b7bc6;color:#fff;font:700 17px/32px system-ui;box-shadow:0 0 0 3px #fff}
  .wz .chips2{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.wz .chips2 button{padding:8px 13px;border-radius:99px;border:1px solid rgba(0,0,0,.12);background:#fff;font:600 13px system-ui;cursor:pointer;color:#222}
  .wz .seg2{display:flex;background:#fff;border-radius:99px;padding:4px;border:1px solid rgba(0,0,0,.1);box-shadow:0 2px 8px rgba(0,0,0,.06)}.wz .seg2 button{border:0;background:transparent;padding:10px 16px;border-radius:99px;font:600 17px system-ui;cursor:pointer;color:#111}.wz .seg2 button.on{background:#e4e4e8}
  .wz .lst button{display:flex;justify-content:space-between;align-items:center;width:100%;border:0;background:transparent;padding:0;min-height:58px;font:500 18px system-ui;color:#111;border-bottom:1px solid rgba(0,0,0,.08);text-align:left;cursor:pointer}.wz .lst button:last-child{border:0}.wz .lst .ck{color:#3b7bc6}
  .wz .lst svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2}
  `;
  const wzst = document.createElement('style'); wzst.textContent = wzcss; document.head.appendChild(wzst);
  const WI = { x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>', dn: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>', rt: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>' };

  window.ajandaWizard = function (defaults) {
    const S = Object.assign({ title: '', sub: '', cstyle: 'gradient', ci: 0, c1: CCOLORS[0][0], c2: CCOLORS[0][1], spiral: true, img: null, t: 'lined', bg: '#fbf6ea', size: 'std', land: false, cw: 148, ch: 210, pages: 40, showTitle: true, cover: true, tab: 'cover' }, defaults || {});
    const COV = !!S.coverOnly, PK = 'ajanda-wiz-presets', U = { ci: false, bg: false };
    if (COV) S.cover = true; if (!S.cover) S.tab = 'paper'; if (COV) S.tab = 'cover';
    const presets = () => { try { return JSON.parse(localStorage.getItem(PK) || '[]'); } catch (_) { return []; } };
    const dimsOf = () => { let w, h; if (S.size === 'custom') { w = 595; h = Math.round(595 * Math.max(40, S.ch) / Math.max(40, S.cw)); h = Math.max(240, Math.min(1500, h)); } else { const z = SIZES.find(x => x[0] === S.size) || SIZES[0]; w = z[2]; h = z[3]; } return S.land ? [h, w] : [w, h]; };
    const sizeName = () => { const z = SIZES.find(x => x[0] === S.size) || SIZES[0]; return (S.size === 'custom' ? `Özel ${S.cw}×${S.ch} mm` : z[1]) + ', ' + (S.land ? 'Yatay' : 'Portre'); };
    const cvOf = () => ({ style: S.cstyle, c1: S.c1, c2: S.c2, spiral: S.spiral, img: S.img, title: S.showTitle ? S.title : '', sub: S.sub });
    return sheet((box, done) => {
      box.classList.add('wz');
      const thumb = (w, cw, ch, fn) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = Math.round(w * 2 * ch / cw); const x = c.getContext('2d'); x.scale(c.width / cw, c.width / cw); fn(x, cw, ch); return c; };
      const grab = () => { const t = box.querySelector('#wt'); if (t) S.title = t.value; const s = box.querySelector('#ws'); if (s) S.sub = s.value; const p = box.querySelector('#wp'); if (p) S.pages = p.value; };
      const sizeScreen = () => {
        const mk = () => {
          box.innerHTML = `<div class="wh"><button class="rb" data-back>${WI.x}</button><div class="seg2"><button data-l="0" class="${S.land ? '' : 'on'}">Portre</button><button data-l="1" class="${S.land ? 'on' : ''}">Yatay</button></div><span style="width:44px"></span></div>
          <div class="wbody"><div class="card lst" style="padding:0 18px">${SIZES.map(([k, n]) => `<button data-z="${k}"><span>${n}</span>${S.size === k ? `<span class="ck">${WI.ok}</span>` : k === 'custom' ? WI.rt : ''}</button>`).join('')}</div>
          ${S.size === 'custom' ? `<div class="card"><div class="rw"><span>Genişlik</span><input type="text" inputmode="numeric" id="cw" value="${S.cw}" style="text-align:right"><span style="min-width:0;color:#777">mm</span></div><div class="rw"><span>Yükseklik</span><input type="text" inputmode="numeric" id="ch" value="${S.ch}" style="text-align:right"><span style="min-width:0;color:#777">mm</span></div></div>` : ''}</div>`;
          box.querySelector('[data-back]').onclick = () => { const a = box.querySelector('#cw'); if (a) { S.cw = Math.max(40, Math.min(1000, +a.value || 148)); S.ch = Math.max(40, Math.min(1500, +box.querySelector('#ch').value || 210)); } draw(); };
          box.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { S.land = b.dataset.l === '1'; mk(); });
          box.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { S.size = b.dataset.z; if (S.size !== 'custom') draw(); else mk(); });
        };
        mk();
      };
      const draw = () => {
        const sc = box.querySelector('.wbody'), st = sc ? sc.scrollTop : 0;
        const [bw, bh] = dimsOf(), ps = COV ? [] : presets();
        const tabs = `${S.cover ? `<div class="tab ${S.tab === 'cover' ? 'on' : ''}" data-tab="cover">KAPAK<span class="tc"></span><small>${(CSTYLES.find(c => c[0] === S.cstyle) || [0, ''])[1]}</small></div>` : ''}${COV ? '' : `<div class="tab ${S.tab === 'paper' ? 'on' : ''}" data-tab="paper">KAĞIT<span class="tp"></span><small>${(PAPERS.find(p => p[0] === S.t) || [0, ''])[1]}</small></div>`}`;
        const sizeRow = COV ? '' : `<div class="rw"><span>Boyut</span><span class="val" data-szrow>${esc(sizeName())}${WI.dn}</span></div>`;
        let tpl = '';
        if (S.tab === 'cover') {
          tpl = `<h4>Kapak şablonları</h4><div class="card">${sizeRow}<div class="rw"><span>Renk</span><span class="val" data-ci><i class="dot" style="background:linear-gradient(135deg,${S.c1},${S.c2})"></i>${CNAMES[S.ci] || ''}${WI.dn}</span></div>${U.ci ? `<div class="sw2">${CCOLORS.map((c, i) => `<i class="${S.ci === i ? 'on' : ''}" data-cc="${i}" style="background:linear-gradient(135deg,${c[0]},${c[1]})"></i>`).join('')}</div>` : ''}
          <div class="rw"><span>Alt başlık</span><input type="text" id="ws" value="${esc(S.sub)}" placeholder="örn. 2027"></div>
          <div class="rw"><span>Başlık yaz</span><i class="tg ${S.showTitle ? 'on' : ''}" id="wst"></i></div><div class="rw"><span>Spiral</span><i class="tg ${S.spiral ? 'on' : ''}" id="wsp"></i></div></div>
          <div class="tpl"><h2>Kapak Şablonları</h2><div class="hs" data-cs>${CSTYLES.map(([k, n]) => `<div class="it2 ${S.cstyle === k ? 'on' : ''}" data-s="${k}"><span class="cv"></span>${n}</div>`).join('')}</div></div><input type="file" id="wfile" accept="image/*" hidden>`;
        } else {
          tpl = `<h4>Kağıt şablonları</h4><div class="card">${sizeRow}<div class="rw"><span>Renk</span><span class="val" data-bg><i class="dot" style="background:${S.bg}"></i>${PNAMES[PCOLORS.indexOf(S.bg)] || ''}${WI.dn}</span></div>${U.bg ? `<div class="sw2">${PCOLORS.map(c => `<i class="${S.bg === c ? 'on' : ''}" data-pc="${c}" style="background:${c}"></i>`).join('')}</div>` : ''}<div class="rw"><span>Sayfa</span><input type="text" inputmode="numeric" id="wp" value="${S.pages}" style="text-align:right"></div></div>
          <div class="tpl"><h2>Kağıt Şablonları</h2><div class="hs">${PAPERS.map(([k, n]) => `<div class="it2 ${S.t === k ? 'on' : ''}" data-p="${k}"><span class="pv"></span>${n}</div>`).join('')}</div></div>`;
        }
        box.innerHTML = `<div class="wh"><button class="rb" data-x>${WI.x}</button><b>${COV ? 'Kapağı Düzenle' : 'Yeni Not Defteri'}</b><button class="rb pri" data-o>${WI.ok}</button></div>
        <div class="wbody">${ps.length ? `<div class="chips2">${ps.map((p, i) => `<button data-ps="${i}">${esc(p.name)}</button>`).join('')}</div>` : ''}<div class="tabs">${tabs}</div>
        <div class="card"><div class="rw"><span>Ad</span><input type="text" id="wt" value="${esc(S.title)}" placeholder="Adsız Not Defteri"></div>${COV ? '' : `<div class="rw"><span>Kapak</span><i class="tg ${S.cover ? 'on' : ''}" id="wcv"></i></div>`}</div>
        ${tpl}${COV ? '' : `<div class="chips2" style="margin-top:14px"><button id="wsave">Şablon olarak kaydet</button></div>`}</div>`;
        const nb = box.querySelector('.wbody'); nb.scrollTop = st;
        // önizlemeler
        const tc = box.querySelector('.tc'); if (tc) { const c = thumb(84, 420, 595, () => { }); tc.replaceWith(c); drawCover(c.getContext('2d'), 420, 595, cvOf()); }
        const tp = box.querySelector('.tp'); if (tp) tp.replaceWith(miniPaper({ t: S.t, bg: S.bg }, 84));
        box.querySelectorAll('[data-p] .pv').forEach(el => el.replaceWith(miniPaper({ t: el.parentNode.dataset.p, bg: S.bg }, 96)));
        box.querySelectorAll('[data-s] .cv').forEach(el => { const k = el.parentNode.dataset.s; if (k === 'image') { const c = thumb(96, 420, 595, () => { }); const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#e8e8ee'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#8a8fa0'; x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round'; const m = c.width / 2, n = c.height / 2; x.strokeRect(m - 36, n - 30, 72, 60); x.beginPath(); x.moveTo(m - 30, n + 22); x.lineTo(m - 8, n); x.lineTo(m + 6, n + 14); x.lineTo(m + 16, n + 6); x.lineTo(m + 32, n + 22); x.stroke(); x.beginPath(); x.arc(m + 14, n - 12, 6, 0, 7); x.stroke(); el.replaceWith(c); } else { const c = thumb(96, 420, 595, () => { }); const x = c.getContext('2d'); drawCover(x, 420, 595, { style: k, c1: S.c1, c2: S.c2, spiral: S.spiral, img: S.img, title: '', sub: '' }); el.replaceWith(c); } });
        // olaylar
        box.querySelector('[data-x]').onclick = () => done(null);
        box.querySelector('[data-o]').onclick = () => { grab(); S.title = S.title.trim() || (COV ? 'Defter' : 'Yeni defter'); S.pages = Math.max(1, Math.min(300, parseInt(S.pages, 10) || 1)); done(S); };
        box.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { grab(); S.tab = b.dataset.tab; draw(); });
        const cv = box.querySelector('#wcv'); if (cv) cv.onclick = () => { grab(); S.cover = !S.cover; if (!S.cover) S.tab = 'paper'; else S.tab = 'cover'; draw(); };
        const sz = box.querySelector("[data-szrow]"); if (sz) sz.onclick = () => { grab(); sizeScreen(); };
        const ci = box.querySelector('[data-ci]'); if (ci) ci.onclick = () => { grab(); U.ci = !U.ci; draw(); };
        box.querySelectorAll('[data-cc]').forEach(b => b.onclick = () => { grab(); S.ci = +b.dataset.cc; S.c1 = CCOLORS[S.ci][0]; S.c2 = CCOLORS[S.ci][1]; draw(); });
        const bg = box.querySelector('[data-bg]'); if (bg) bg.onclick = () => { grab(); U.bg = !U.bg; draw(); };
        box.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { grab(); S.bg = b.dataset.pc; draw(); });
        box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { grab(); S.t = b.dataset.p; draw(); });
        box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { grab(); const k = b.dataset.s; if (k === 'image') { S.cstyle = 'image'; const f = box.querySelector('#wfile'); f.onchange = async () => { const file = f.files[0]; if (!file) return; try { const bl = await shrinkImage(file); const id = newImgId(); await imgPut(id, bl); S.img = id; } catch (_) { } draw(); }; if (S.img) draw(); f.click(); } else { S.cstyle = k; draw(); } });
        const wst = box.querySelector('#wst'); if (wst) wst.onclick = () => { grab(); S.showTitle = !S.showTitle; draw(); };
        const wsp = box.querySelector('#wsp'); if (wsp) wsp.onclick = () => { grab(); S.spiral = !S.spiral; draw(); };
        box.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => { grab(); const p = presets()[+b.dataset.ps]; if (p) { Object.assign(S, p.s, { title: S.title, sub: S.sub }); draw(); } });
        const sv = box.querySelector('#wsave'); if (sv) sv.onclick = () => { grab(); const name = (prompt('Şablon adı', 'Şablonum') || '').trim(); if (!name) return; const { title, sub, ...rest } = S; const list = presets(); list.push({ name, s: rest }); localStorage.setItem(PK, JSON.stringify(list.slice(-8))); draw(); };
        ['#wt', '#ws'].forEach(q => { const el = box.querySelector(q); if (el) el.oninput = () => { grab(); const t = box.querySelector('.tc'); if (t && t.tagName === 'CANVAS') { const x = t.getContext('2d'); drawCover(x, 420, 595, cvOf()); } }; });
      };
      draw();
    }).then(r => r && Object.assign(r, { dims: (() => { const S2 = r; let w, h; if (S2.size === 'custom') { w = 595; h = Math.max(240, Math.min(1500, Math.round(595 * Math.max(40, S2.ch) / Math.max(40, S2.cw)))); } else { const z = SIZES.find(x => x[0] === S2.size) || SIZES[0]; w = z[2]; h = z[3]; } return S2.land ? [h, w] : [w, h]; })() }));
  };
  window.ajandaBuildMap = function (r) {
    const pages = r.cover === false ? [] : [{ k: 'c' }]; for (let i = 0; i < r.pages; i++) pages.push({ k: 'b', t: r.t, bg: r.bg });
    const m = { v: 1, pages };
    if (r.cover !== false) m.cover = { style: r.cstyle, c1: r.c1, c2: r.c2, spiral: r.spiral, img: r.img, title: r.showTitle ? r.title : '', sub: r.sub };
    return m;
  };

  /* ---------------------------------------------------------------- sayfalar ekranı: çoklu seçim + sürükleyip sıralama + arama */
  const gcss = `
  .aj-pages .aj-cell,.aj-pages .aj-grid{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  .aj-pages .aj-cell .th{touch-action:pan-y}
  .aj-pages.selmode .star,.aj-pages.selmode .pgm{display:none}
  .aj-pages .aj-cell.sel .th{border-color:var(--accent,#5b4be0);box-shadow:0 0 0 3px var(--accent,#5b4be0);opacity:.8}
  .aj-pages .aj-cell.sel::after{content:"✓";position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:var(--accent,#5b4be0);color:#fff;font:700 15px/24px system-ui;text-align:center;z-index:3}
  .aj-pages .aj-cell.dropb .th{box-shadow:-5px 0 0 0 var(--accent,#5b4be0)}
  .aj-pages .aj-cell.dropa .th{box-shadow:5px 0 0 0 var(--accent,#5b4be0)}
  .aj-pages .aj-cell.dragsrc{opacity:.35}
  .aj-ghost{position:fixed;z-index:100002;width:92px;pointer-events:none;opacity:.88;transform:scale(1.04);box-shadow:0 12px 30px rgba(0,0,0,.35);border-radius:8px;overflow:hidden;background:#fff}
  .aj-ghost canvas{width:100%;display:block}
  .aj-selbar{position:absolute;left:0;right:0;bottom:0;display:none;gap:6px;flex-wrap:wrap;justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom));background:var(--panel,#fff);border-top:1px solid var(--line,#ddd);box-shadow:0 -6px 20px rgba(0,0,0,.12);z-index:5}
  .aj-pages.selmode .aj-selbar{display:flex}
  .aj-selbar button{padding:9px 12px;border-radius:12px;border:0;background:rgba(120,110,160,.15);color:inherit;font:700 13px system-ui;cursor:pointer}
  .aj-selbar button.bad{color:#d1344f}.aj-selbar .cnt{width:100%;text-align:center;font:700 12px system-ui;opacity:.7}
  .aj-selbar button[disabled]{opacity:.35;pointer-events:none}
  `;
  const gst = document.createElement('style'); gst.textContent = gcss; document.head.appendChild(gst);

  async function movePages(sel, beforeN) {
    const L = await currentList(), S = new Set(sel);
    const moved = L.filter((_, i) => S.has(i + 1)), rest = L.filter((_, i) => !S.has(i + 1));
    const keep = L.filter((_, i) => !S.has(i + 1) && i + 1 < beforeN).length;
    rest.splice(keep, 0, ...moved);
    return commit(rest, keep + 1);
  }
  const hasCover = async () => { const L = await currentList(); return !!(L[0] && L[0].e.k === 'c'); };

  async function searchSheet() {
    if (typeof pdf === 'undefined' || !pdf) return;
    const L = await currentList();
    const q = await sheet((box, done) => {
      box.innerHTML = `<h3>Sayfalarda ara</h3><input type="text" id="sq" placeholder="Aranacak kelime…" autocomplete="off"><div id="sr" style="margin-top:12px;max-height:50vh;overflow:auto"></div><div class="btns"><button data-x>Kapat</button></div>`;
      const inp = box.querySelector('#sq'), out = box.querySelector('#sr'); let tok = 0;
      box.querySelector('[data-x]').onclick = () => done(null);
      inp.oninput = async () => {
        const my = ++tok, term = inp.value.trim().toLocaleLowerCase('tr'); out.innerHTML = '';
        if (term.length < 2) return;
        out.innerHTML = '<div style="opacity:.6;padding:6px">Aranıyor…</div>'; let found = 0;
        const rows = [];
        for (let i = 0; i < L.length && my === tok; i++) {
          const e = L[i].e; if (e.k !== 'p') continue;
          try {
            const pg = await pdf.getPage(i + 1), tc = await pg.getTextContent(), txt = tc.items.map(t => t.str).join(' ');
            const at = txt.toLocaleLowerCase('tr').indexOf(term);
            if (at >= 0) { found++; const sn = txt.slice(Math.max(0, at - 24), at + 48).replace(/\s+/g, ' '); rows.push(`<button class="it" data-n="${i + 1}"><b>${i + 1}</b><span style="opacity:.75;font-weight:500;font-size:13px">…${esc(sn)}…</span></button>`); if (found >= 40) break; }
          } catch (_) {}
          if (i % 12 === 0 && my === tok) out.innerHTML = rows.join('') || '<div style="opacity:.6;padding:6px">Aranıyor…</div>';
        }
        if (my !== tok) return;
        out.innerHTML = rows.join('') || '<div style="opacity:.6;padding:6px">Sonuç yok. (Yalnızca PDF metni aranır; el yazısı aranamaz.)</div>';
        out.querySelectorAll('[data-n]').forEach(b => b.onclick = () => done(+b.dataset.n));
      };
      setTimeout(() => inp.focus(), 100);
    });
    if (q) { const g = document.querySelector('.aj-pages'); if (g) g.hidden = true; if (window.ajandaGoTo) window.ajandaGoTo(q); }
  }

  window.ajandaGridEnhance = function (gridEl) {
    if (gridEl._ajEnh) return; gridEl._ajEnh = true;
    const header = gridEl.querySelector('header'), closeBtn = header && header.querySelector('[data-close]');
    const mkChip = (txt, fn) => { const b = document.createElement('button'); b.className = 'aj-chip'; b.type = 'button'; b.textContent = txt; b.addEventListener('click', fn); header.insertBefore(b, closeBtn); return b; };
    let selMode = false; const sel = new Set();
    const bar = document.createElement('div'); bar.className = 'aj-selbar'; gridEl.appendChild(bar);
    const cells = () => [...gridEl.querySelectorAll('.aj-cell')];
    const paint = () => { cells().forEach(c => c.classList.toggle('sel', sel.has(+c.dataset.n))); renderBar(); };
    async function renderBar() {
      const L = await currentList(), arr = [...sel].sort((a, b) => a - b), n = arr.length;
      const allBlank = n > 0 && arr.every(i => L[i - 1] && L[i - 1].e.k === 'b');
      bar.innerHTML = `<div class="cnt">${n} sayfa seçili</div>
        <button data-a="all">Tümü</button><button data-a="dup" ${n ? '' : 'disabled'}>⎘ Çoğalt</button><button data-a="start" ${n ? '' : 'disabled'}>⇤ Başa</button><button data-a="end" ${n ? '' : 'disabled'}>⇥ Sona</button><button data-a="to" ${n ? '' : 'disabled'}>↦ Şuraya…</button><button data-a="paper" ${allBlank ? '' : 'disabled'}>📄 Kağıt</button><button class="bad" data-a="del" ${n && n < L.length ? '' : 'disabled'}>🗑 Sil</button>`;
      fixEmoji(bar); bar.querySelectorAll('[data-a]').forEach(b => b.onclick = () => run(b.dataset.a, arr, L));
    }
    async function run(a, arr, L) {
      const cov = L[0] && L[0].e.k === 'c', minDest = cov ? 2 : 1;
      if (a === 'all') { const total = L.length; const from = cov ? 2 : 1; if (sel.size >= total - (cov ? 1 : 0)) sel.clear(); else for (let i = from; i <= total; i++) sel.add(i); return paint(); }
      if (!arr.length) return;
      if (a === 'dup') { const out = []; L.forEach((it, i) => { out.push(it); if (arr.includes(i + 1)) out.push({ from: it.from, e: { ...it.e } }); }); return commit(out, arr[0] + 1); }
      if (a === 'start') return movePages(arr, minDest);
      if (a === 'end') return movePages(arr, L.length + 1);
      if (a === 'to') { const v = parseInt(prompt('Hangi sayfanın önüne taşınsın? (1–' + (L.length + 1) + ', sona taşımak için ' + (L.length + 1) + ')', String(L.length + 1)), 10); if (!v) return; return movePages(arr, Math.max(minDest, Math.min(L.length + 1, v))); }
      if (a === 'paper') { const p = await pickPaper('Seçili sayfaların kağıdı', L[arr[0] - 1].e); if (!p) return; const out = L.map((it, i) => arr.includes(i + 1) ? { from: it.from, e: { k: 'b', t: p.t, bg: p.bg } } : it); return commit(out, arr[0]); }
      if (a === 'del') {
        const ok = await sheet((box, done) => { box.innerHTML = `<h3>${arr.length} sayfa silinsin mi?</h3><p style="opacity:.75;margin:0 0 6px">Bu sayfalardaki notlar da silinir.</p><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o style="background:#d1344f">Sil</button></div>`; box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true); });
        if (!ok) return; return commit(L.filter((_, i) => !arr.includes(i + 1)), Math.max(1, arr[0] - 1));
      }
    }
    const sch = mkChip('🔍', searchSheet); sch.setAttribute('aria-label', 'Ara'); fixEmoji(header);
    const selChip = mkChip('☑ Seç', () => { selMode = !selMode; sel.clear(); gridEl.classList.toggle('selmode', selMode); selChip.classList.toggle('on', selMode); selChip.textContent = selMode ? '✕ Bitti' : '☑ Seç'; fixEmoji(header); paint(); });
    fixEmoji(header);
    // seçim modunda dokunma
    gridEl.addEventListener('click', async e => {
      if (!selMode) return; const c = e.target.closest('.aj-cell'); if (!c) return;
      e.preventDefault(); e.stopPropagation();
      const n = +c.dataset.n, L = await currentList(); if (L[n - 1] && L[n - 1].e.k === 'c') return;
      sel.has(n) ? sel.delete(n) : sel.add(n); paint();
    }, true);
    // uzun basıp sürükleyerek sıralama
    let drag = null;
    gridEl.addEventListener('pointerdown', e => {
      if (selMode || e.button > 0) return; const th = e.target.closest('.th'); if (!th) return; const cell = th.closest('.aj-cell'); const n = +cell.dataset.n;
      const sx = e.clientX, sy = e.clientY; let timer = setTimeout(async () => {
        const L = await currentList(); if (L[n - 1] && L[n - 1].e.k === 'c') return;
        const g = document.createElement('div'); g.className = 'aj-ghost'; const cv = th.querySelector('canvas'); if (cv) { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; c2.getContext('2d').drawImage(cv, 0, 0); g.appendChild(c2); } else g.style.height = '130px';
        document.body.appendChild(g); cell.classList.add('dragsrc'); drag = { n, g, cell, target: null, before: true, cov: !!(L[0] && L[0].e.k === 'c') };
        g.style.left = (sx - 46) + 'px'; g.style.top = (sy - 60) + 'px'; if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
      }, 380);
      const cancel = () => { clearTimeout(timer); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); document.removeEventListener('touchmove', tm); };
      const mv = ev => {
        if (!drag) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) cancel(); return; }
        drag.g.style.left = (ev.clientX - 46) + 'px'; drag.g.style.top = (ev.clientY - 60) + 'px';
        gridEl.querySelectorAll('.dropb,.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
        const t = document.elementFromPoint(ev.clientX, ev.clientY), tc = t && t.closest && t.closest('.aj-cell');
        if (tc && tc !== drag.cell) { const r = tc.getBoundingClientRect(); drag.target = +tc.dataset.n; drag.before = ev.clientX < r.left + r.width / 2; tc.classList.add(drag.before ? 'dropb' : 'dropa'); } else drag.target = null;
        const gr = gridEl.querySelector('.aj-grid').getBoundingClientRect(); const grid = gridEl.querySelector('.aj-grid');
        if (ev.clientY < gr.top + 60) grid.scrollTop -= 14; else if (ev.clientY > gr.bottom - 60) grid.scrollTop += 14;
      };
      const tm = ev => { if (drag) ev.preventDefault(); };
      const up = async () => {
        const d = drag; drag = null; cancel(); if (!d) return;
        d.g.remove(); d.cell.classList.remove('dragsrc'); gridEl.querySelectorAll('.dropb,.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
        if (!d.target) return; let dest = d.before ? d.target : d.target + 1; if (d.cov) dest = Math.max(2, dest);
        if (dest === d.n || dest === d.n + 1) return; movePages([d.n], dest);
      };
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      document.addEventListener('touchmove', tm, { passive: false });
    });
  };


  /* ---------------------------------------------------------------- ses kaydı (sayfaya bağlı) */
  const audGet = () => { try { return JSON.parse(localStorage.getItem(AUDIOKEY) || '{}'); } catch (_) { return {}; } };
  const audSet = o => localStorage.setItem(AUDIOKEY, JSON.stringify(o));
  const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  async function audioSheet() {
    const cur = (typeof current !== 'undefined' ? current : 1);
    const target = cur, nums = [cur];
    let rec = null, chunks = [], t0 = 0, timer = 0, stream = null;
    await sheet((box, done) => {
      const urls = [];
      const draw = async () => {
        const all = audGet(), pages = Object.keys(all).map(Number).filter(n => (all[n] || []).length).sort((a, b) => a - b);
        const mine = pages.sort((a, b) => (a === target ? -1 : b === target ? 1 : a - b));
        box.innerHTML = `<h3>🎙 Ses kaydı</h3>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><button class="chip ${rec ? 'on' : ''}" id="arec" style="padding:12px 16px;font-size:15px;${rec ? 'background:#d1344f' : ''}">${rec ? '■ Durdur' : '● Kaydet'}</button><span id="atime" style="font:700 15px system-ui;opacity:.8">${rec ? '0:00' : 'Sayfa ' + target + ' için'}</span></div>
        <div id="alist">${mine.length ? '' : '<p style="opacity:.6;margin:14px 0">Henüz kayıt yok.</p>'}</div><div class="btns"><button data-x>Kapat</button></div>`;
        const list = box.querySelector('#alist');
        for (const n of mine) for (const r of all[n]) {
          const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line,#ddd)';
          row.innerHTML = `<b style="min-width:54px">Sayfa ${n}</b><audio controls preload="none" style="flex:1;min-width:0;height:34px"></audio><span style="opacity:.6;font-size:12px">${fmtT(r.dur || 0)}</span><button class="chip" data-d style="padding:6px 10px">🗑</button>`;
          const au = row.querySelector('audio');
          au.addEventListener('play', async () => { if (au.src) return; const b = await imgGet(r.id); if (b) { const u = URL.createObjectURL(b); urls.push(u); au.src = u; au.play(); } }, { once: false });
          row.querySelector('[data-d]').onclick = async () => { const a2 = audGet(); a2[n] = (a2[n] || []).filter(x => x.id !== r.id); if (!a2[n].length) delete a2[n]; audSet(a2); draw(); };
          list.appendChild(row);
        }
        box.querySelector('[data-x]').onclick = () => { if (rec) { try { rec.stop(); } catch (_) {} } urls.forEach(u => URL.revokeObjectURL(u)); done(null); };
        box.querySelector('#arec').onclick = async () => {
          if (rec) { rec.stop(); return; }
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m));
            rec = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined); chunks = []; t0 = Date.now();
            rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
            rec.onstop = async () => {
              clearInterval(timer); stream.getTracks().forEach(t => t.stop());
              const blob = new Blob(chunks, { type: rec.mimeType || 'audio/mp4' }), dur = (Date.now() - t0) / 1000; rec = null;
              if (blob.size > 200) { const id = 'au-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await imgPut(id, blob); const a2 = audGet(); (a2[target] = a2[target] || []).push({ id, t: Date.now(), dur }); audSet(a2); }
              draw();
            };
            rec.start(); draw(); const tt = box.querySelector('#atime'); timer = setInterval(() => { const el2 = box.querySelector('#atime'); if (el2) el2.textContent = fmtT((Date.now() - t0) / 1000); }, 500);
          } catch (e) { rec = null; alert('Mikrofona erişilemedi. Tarayıcı izin verdi mi?'); }
        };
      };
      draw();
    });
  }
  function addAudioButton() {
    const iv = setInterval(() => {
      const box = document.getElementById('ajToolsBox'); if (!box) return;
      clearInterval(iv); if (document.getElementById('ajAudioBtn')) return;
      const b = document.createElement('button'); b.id = 'ajAudioBtn'; b.type = 'button'; b.innerHTML = PI('mic') + '<span>Ses kaydı</span>';
      b.onclick = () => { const set = document.getElementById('ajSet'); if (set) set.classList.remove('open'); audioSheet(); };
      box.appendChild(b);
    }, 400); setTimeout(() => clearInterval(iv), 12000);
  }
  addAudioButton();

  window.ajandaEditCover = async function (id) {
    const lib = window.ajandaLib; if (!lib) return;
    const key = id === 'default' ? MAPKEY : `d:${id}:${MAPKEY}`;
    let map = null; try { map = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
    if (!map || !map.cover) { alert('Bu defterde ayrı bir kapak sayfası yok.'); return; }
    const c = map.cover, ci = CCOLORS.findIndex(x => x[0] === c.c1 && x[1] === c.c2);
    const r = await window.ajandaWizard({ coverOnly: true, cstyle: c.style || 'solid', c1: c.c1, c2: c.c2, ci: Math.max(0, ci), spiral: c.spiral !== false, img: c.img || null, title: c.title || (lib.lib.docs.find(d => d.id === id) || {}).title || '', sub: c.sub || '', showTitle: !!c.title });
    if (!r) return;
    map.cover = { style: r.cstyle, c1: r.c1, c2: r.c2, spiral: r.spiral, img: r.img, title: r.showTitle ? r.title : '', sub: r.sub };
    localStorage.setItem(key, JSON.stringify(map));
    // kütüphane önizlemesi
    try {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = Math.round(320 * 595 / 420); const x = cv.getContext('2d'); x.scale(320 / 420, 320 / 420);
      await drawCover(x, 420, 595, map.cover);
      const b = await new Promise(res => cv.toBlob(res, 'image/jpeg', .85)); if (b && lib.putThumb) await lib.putThumb(id, b);
      const d = lib.lib.docs.find(d => d.id === id); if (d) { d.color = r.c1; d.coverMode = 'preview'; lib.touch(id); }
    } catch (_) {}
    if (id === lib.docId) { await new Promise(r2 => setTimeout(r2, 600)); localStorage.setItem('ajanda-skip-lib', '1'); location.reload(); }
    else if (lib.refresh) lib.refresh();
  };
  window.ajandaPapers = { PAPERS, PCOLORS, drawPaper, drawCover };
})();

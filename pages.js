/* Ajanda Studio — sanal sayfa modeli, kağıt türleri, kapaklar, sayfa işlemleri, yeni defter sihirbazı.
   Hiç sayfa haritası olmayan (düz PDF) belgelerde hiçbir şey değişmez. */
(() => {
  'use strict';
  const MAPKEY = 'ajanda-pagemap-v1';
  const NSK = ['ajanda-ink-v1', 'ajanda-studio-objects-v1', 'ajanda-bookmarks-v1'];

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
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  let host = null;
  function sheet(build) {
    return new Promise(resolve => {
      if (!host) { host = document.createElement('div'); host.id = 'ajPg'; document.body.appendChild(host); }
      host.innerHTML = '<div class="sheet pgw"></div>'; const box = host.firstChild;
      const done = v => { host.classList.remove('open'); resolve(v); };
      host.onclick = e => { if (e.target === host) done(null); };
      build(box, done); host.classList.add('open');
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
    const ink = J('ajanda-ink-v1', {}), objs = J('ajanda-studio-objects-v1', {}), marks = J('ajanda-bookmarks-v1', []);
    const ni = {}, no = {}, nm = [], clone = v => JSON.parse(JSON.stringify(v));
    const used = new Set();
    list.forEach((it, i) => {
      const n = i + 1; if (!it.from) return;
      if (ink[it.from]) ni[n] = clone(ink[it.from]);
      if (objs[it.from]) no[n] = clone(objs[it.from]);
      if (!used.has(it.from) && marks.includes(it.from)) nm.push(n);
      used.add(it.from);
    });
    const old = loadMap() || {};
    localStorage.setItem(MAPKEY, JSON.stringify({ v: 1, pages: list.map(x => x.e), cover: old.cover || null }));
    localStorage.setItem('ajanda-ink-v1', JSON.stringify(ni));
    localStorage.setItem('ajanda-studio-objects-v1', JSON.stringify(no));
    localStorage.setItem('ajanda-bookmarks-v1', JSON.stringify(nm));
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
  window.ajandaWizard = function (defaults) {
    const S = Object.assign({ title: 'Yeni defter', sub: '', cstyle: 'gradient', ci: 0, c1: CCOLORS[0][0], c2: CCOLORS[0][1], spiral: true, img: null, imgUrl: null, t: 'lined', bg: '#ffffff', size: 'a5', pages: 40, showTitle: true }, defaults || {});
    const SZ = [['a5', 'A5 dikey'], ['a4', 'A4 dikey'], ['a4l', 'A4 yatay'], ['sq', 'Kare']];
    return sheet((box, done) => {
      const dims = () => ({ a5: [420, 595], a4: [595, 842], a4l: [842, 595], sq: [595, 595] }[S.size]);
      const cvOf = () => ({ style: S.cstyle, c1: S.c1, c2: S.c2, spiral: S.spiral, img: S.img, title: S.showTitle ? S.title : '', sub: S.sub });
      const paintCover = async () => {
        const cv = box.querySelector('canvas.pvc'); if (!cv) return; const [w, h] = [420, 595], k = cv.width / w;
        const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); await drawCover(x, w, h, cvOf());
      };
      const draw = () => {
        box.innerHTML = `<h3>Yeni defter</h3>
        <div class="pv"><canvas class="pvc" width="220" height="311" style="width:110px"></canvas><div style="flex:1;min-width:0">
          <label style="margin-top:0">Defter adı</label><input type="text" id="wt" value="${esc(S.title)}">
          <label>Alt başlık (isteğe bağlı)</label><input type="text" id="ws" value="${esc(S.sub)}" placeholder="örn. 2027"></div></div>
        <label>Kapak biçimi</label><div class="row">${CSTYLES.map(([k, n]) => `<button class="chip ${S.cstyle === k ? 'on' : ''}" data-cs="${k}">${n}</button>`).join('')}</div>
        ${S.cstyle === 'image' ? `<div style="margin-top:10px"><button class="chip" id="wimg">📷 Görsel seç…</button> <span style="opacity:.7;font-size:12px">${S.img ? 'Görsel seçildi' : 'Henüz görsel seçilmedi'}</span><input type="file" id="wfile" accept="image/*" hidden></div>` : `<label>Kapak rengi</label><div class="row">${CCOLORS.map((c, i) => `<i class="sw ${S.ci === i ? 'on' : ''}" data-ci="${i}" style="background:linear-gradient(135deg,${c[0]},${c[1]})"></i>`).join('')}</div>`}
        <div class="row" style="margin-top:12px"><button class="chip ${S.showTitle ? 'on' : ''}" id="wst">Kapakta başlık</button><button class="chip ${S.spiral ? 'on' : ''}" id="wsp">Spiral halkalar</button></div>
        <label>Kağıt türü</label><div data-pk></div>
        <label>Boyut</label><div class="row">${SZ.map(([k, n]) => `<button class="chip ${S.size === k ? 'on' : ''}" data-sz="${k}">${n}</button>`).join('')}</div>
        <label>Sayfa sayısı</label><input type="text" inputmode="numeric" id="wp" value="${S.pages}">
        <div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o>Oluştur</button></div>`;
        const grab = () => { S.title = box.querySelector('#wt').value; S.sub = box.querySelector('#ws').value; S.pages = box.querySelector('#wp').value; };
        paperPicker(box.querySelector('[data-pk]'), S, () => grab());
        box.querySelectorAll('[data-cs]').forEach(b => b.onclick = () => { grab(); S.cstyle = b.dataset.cs; draw(); });
        box.querySelectorAll('[data-ci]').forEach(b => b.onclick = () => { grab(); S.ci = +b.dataset.ci; S.c1 = CCOLORS[S.ci][0]; S.c2 = CCOLORS[S.ci][1]; draw(); });
        box.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { grab(); S.size = b.dataset.sz; draw(); });
        box.querySelector('#wst').onclick = () => { grab(); S.showTitle = !S.showTitle; draw(); };
        box.querySelector('#wsp').onclick = () => { grab(); S.spiral = !S.spiral; draw(); };
        const wimg = box.querySelector('#wimg');
        if (wimg) { const f = box.querySelector('#wfile'); wimg.onclick = () => f.click(); f.onchange = async () => { const file = f.files[0]; if (!file) return; grab(); try { const b = await shrinkImage(file); const id = newImgId(); await imgPut(id, b); S.img = id; } catch (_) {} draw(); }; }
        ['#wt', '#ws'].forEach(q => box.querySelector(q).oninput = () => { grab(); paintCover(); });
        box.querySelector('[data-x]').onclick = () => done(null);
        box.querySelector('[data-o]').onclick = () => { grab(); S.title = S.title.trim() || 'Yeni defter'; S.pages = Math.max(1, Math.min(300, parseInt(S.pages, 10) || 1)); done(S); };
        paintCover();
      };
      draw();
    }).then(r => r && Object.assign(r, { dims: ({ a5: [420, 595], a4: [595, 842], a4l: [842, 595], sq: [595, 595] }[r.size]) }));
  };
  window.ajandaBuildMap = function (r) {
    const pages = [{ k: 'c' }]; for (let i = 0; i < r.pages; i++) pages.push({ k: 'b', t: r.t, bg: r.bg });
    return { v: 1, pages, cover: { style: r.cstyle, c1: r.c1, c2: r.c2, spiral: r.spiral, img: r.img, title: r.showTitle ? r.title : '', sub: r.sub } };
  };
  window.ajandaPapers = { PAPERS, PCOLORS, drawPaper, drawCover };
})();

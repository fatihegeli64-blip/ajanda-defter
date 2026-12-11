/* Efnotes — karo (tile) tabanlı keskin görüntü.
   Yakınlaşınca sayfa 512 piksellik karolara bölünür; karolar birkaç keskinlik seviyesinde (2×, 4×, 8×, 16×)
   hazırlanıp bellekte tutulur ve sayfanın içinde (defterle birlikte hareket eden) tuvaller olarak gösterilir.
   Zoom/kaydırma sırasında eldeki karolar ekran kartıyla ölçeklenir: görüntü kaybolmaz, bulanık ara kare olmaz;
   yeni seviyenin karoları arka planda hazırlanıp sessizce üstüne gelir.
   Her karo: PDF zemini (base) + nesneler + el yazısı (en üstte). Yeni çizgi yalnızca üstüne eklenir;
   silme/geri alma/nesne değişiminde karo zemininden yeniden birleştirilir (PDF yeniden çizilmez).
   app.js'in globallerini kullanır: pdf, current, pages, pdfC, strokes, zoom, pageFit, pageSize, paintStrokes, active. */
(() => {
  'use strict';
  const T = 512;                                   // karo kenarı (cihaz pikseli)
  const LEVELS = [1.5, 2, 2.83, 4, 5.66, 8, 11.3, 16];   // √2 aralıklı: her seviye gerekene yakın, bellek az
  const MEM = navigator.deviceMemory || 4;
  const BUDGET = (MEM >= 6 ? 300 : MEM >= 4 ? 180 : 110) * 1048576;   // karo belleği (bayt)
  const MAX_RENDER_PX = 12e6;                      // tek seferde PDF'ten çizilen en büyük alan

  const q = () => Math.min(window.devicePixelRatio || 1, 3);
  const cache = new Map();                         // karo anahtarı -> parça
  const patches = new Set();
  let readyL = 0, readyT = 0;
  let used = 0, docRef = null, busy = false, again = false, timer = 0, gen = 0;
  const layers = [null, null];
  const scratch = document.createElement('canvas'); scratch.width = scratch.height = 1;
  const bboxes = new WeakMap();
  const pageObjs = new Map();                      // n -> PDFPageProxy

  const css = document.createElement('style');
  css.textContent = `
    .aj-tiles{position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden;contain:strict}
    .aj-tiles>canvas{position:absolute;display:block;image-rendering:auto}
    .book:not(.tl-on) .aj-tiles{display:none}
    .book.tl-on .page.tl-has>.ink{opacity:0}
    .book.tl-on .page.tl-has .studio-object:not(.selected)>img,.book.tl-on .page.tl-has .studio-object:not(.selected)>svg,.book.tl-on .page.tl-has .studio-object:not(.selected)>.sticker-text{visibility:hidden}
  `;
  document.head.appendChild(css);

  function layer(i) {
    let l = layers[i];
    if (!l || !l.isConnected) {
      l = document.createElement('div'); l.className = 'aj-tiles';
      pdfC[i].insertAdjacentElement('afterend', l); layers[i] = l;
    }
    return l;
  }
  function pageCss(i) {
    const cs = getComputedStyle(pages[i]);
    return { w: parseFloat(cs.width) || pageSize(i).width, h: parseFloat(cs.height) || pageSize(i).height };
  }
  function levelFor(z) {
    // gereken yoğunluğu karşılayan en küçük seviye (biraz pay bırakılır: %10 fazlası için bir üst seviyeye geçilmez)
    for (const L of LEVELS) if (z <= L * 1.02) return L;
    return LEVELS[LEVELS.length - 1];
  }
  // Sayfadaki PDF yerleşimi (app.js'teki gerçek sayfa ile aynı geometri: kenarda 1px taşma)
  function pdfRect(i, P) {
    const fr = pageFit[i], s0 = pageSize(i);
    if (!fr || !fr.w) return null;
    const rx = P.w / Math.max(1, s0.width), ry = P.h / Math.max(1, s0.height);
    const bl = typeof pdfBleed === 'function' && pdfBleed(fr.x, fr.w, s0);
    return bl ? { x: -1, y: fr.y * ry, w: P.w + 2, h: fr.h * ry + 1 } : { x: fr.x * rx, y: fr.y * ry, w: fr.w * rx, h: fr.h * ry };
  }
  function sigOf(i, P) {
    const r = pdfRect(i, P);
    return [P.w.toFixed(2), P.h.toFixed(2), q(), r ? [r.x, r.y, r.w, r.h].map(v => v.toFixed(2)).join(',') : '-'].join('|');
  }
  const keyOf = (n, L, sig, tx, ty) => n + '|' + L + '|' + sig + '|' + tx + '|' + ty;

  function strokeBox(st) {
    let b = bboxes.get(st);
    if (b) return b;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const p of st.points) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    b = { x0, y0, x1, y1, pad: (Math.max(0.5, Number(st.width) || 2) * (st.erase ? 4 : 2) + 4) };
    bboxes.set(st, b); return b;
  }
  function inkFor(t, list, P) {
    // karoyla kesişen çizgiler (çizilmekte olan çizgi hariç: o canlı katmanda)
    const x0 = t.cx, y0 = t.cy, x1 = t.cx + t.pw, y1 = t.cy + t.ph, out = [];
    for (const st of list) {
      if (!st || !st.points || !st.points.length || st === active) continue;
      const b = strokeBox(st), pad = b.pad;
      if (b.x1 * P.w + pad < x0 || b.x0 * P.w - pad > x1 || b.y1 * P.h + pad < y0 || b.y0 * P.h - pad > y1) continue;
      out.push(st);
    }
    return out;
  }
  function objSig(n) {
    const sel = window.studioSelectedId ? window.studioSelectedId() : '';
    let pend = 0; try { pend = window.studioPendingImages ? window.studioPendingImages(n).length : 0; } catch (_) {}
    return (window.studioPageSig ? window.studioPageSig(n) : '') + '#' + sel + '#' + pend;
  }

  // Parça (patch): bir seferde PDF'ten çizilen dikdörtgen karo grubu. Zemin (yalnız PDF) + görünen tuval.
  // Karo haritası yalnızca "bu karo hangi parçada" bilgisini tutar; kopyalama/bölme yapılmaz.
  function paintLayers(x, t, P, ink) {
    const k = t.k;
    if (window.studioPaintObjects && window.studioPageHasObjects && window.studioPageHasObjects(t.n)) {
      x.save(); x.setTransform(k, 0, 0, k, -t.cx * k, -t.cy * k);
      try { window.studioPaintObjects(x, t.n, P.w, P.h, window.studioSelectedId ? window.studioSelectedId() : null); } catch (_) {}
      x.restore();
    }
    if (ink.length) paintInk(x, t, ink, P);
  }
  function compose(t, i, P, osig) {
    const x = t.cv.getContext('2d'), list = (strokes[t.n] || []);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, t.cv.width, t.cv.height); x.drawImage(t.base, 0, 0);
    paintLayers(x, t, P, inkFor(t, list, P));
    markInk(t, list); t.objSig = osig;
    t.dirty = false; t.cv.style.visibility = '';
  }
  // karoya işlenmiş çizgi sayısı: çizilmekte olan çizgi (ve sonrası) sayılmaz, kalem kalkınca eklenir
  function markInk(t, list) {
    const ai = active ? list.indexOf(active) : -1, nn = ai >= 0 ? ai : list.length;
    t.inkArr = list; t.inkN = nn; t.inkLast = nn ? list[nn - 1] : null;
  }
  function paintInk(x, t, ink, P) {
    // silgi izleri yalnız yazıyı silsin diye ayrı tuvalde çizilip üstüne konur
    const W = t.cv.width, H = t.cv.height;
    if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(scratch.width, W); scratch.height = Math.max(scratch.height, H); }
    const s = scratch.getContext('2d'), k = t.k;
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, W, H);
    s.setTransform(k, 0, 0, k, -t.cx * k, -t.cy * k);
    try { paintStrokes(s, ink, P.w, P.h); } catch (_) {}
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(scratch, 0, 0, W, H, 0, 0, W, H); x.restore();
  }
  // İçerik değiştiğinde: yalnız yeni çizgi eklendiyse üstüne çizilir, değilse zeminden birleştirilir
  function refreshTile(t, i, P, osig) {
    const list = strokes[t.n] || [];
    if (t.objSig === osig && t.inkArr === list && list.length >= t.inkN && (t.inkN === 0 || list[t.inkN - 1] === t.inkLast)) {
      if (list.length === t.inkN && !(active && list.includes(active))) { t.dirty = false; t.cv.style.visibility = ''; return; }
      const ai = active ? list.indexOf(active) : -1, add = list.slice(t.inkN, ai >= t.inkN ? ai : list.length);
      if (!add.some(s => s && s.erase)) {
        const ink = inkFor(t, add, P);
        if (ink.length) paintInk(t.cv.getContext('2d'), t, ink, P);
        markInk(t, list); t.dirty = false; t.cv.style.visibility = ''; return;
      }
    }
    compose(t, i, P, osig);
  }

  function visibleRect(i, P, margin) {
    const vp = book.parentElement.getBoundingClientRect(), r = pages[i].getBoundingClientRect();
    if (!r.width) return null;
    const z = r.width / P.w, mx = vp.width * margin, my = vp.height * margin;
    const x0 = Math.max(0, (vp.left - mx - r.left) / z), y0 = Math.max(0, (vp.top - my - r.top) / z);
    const x1 = Math.min(P.w, (vp.right + mx - r.left) / z), y1 = Math.min(P.h, (vp.bottom + my - r.top) / z);
    if (x1 <= x0 || y1 <= y0) return null;
    return { x0, y0, x1, y1 };
  }

  function evict(keep) {
    if (used <= BUDGET) return;
    const arr = [...patches].filter(t => !keep.has(t)).sort((a, b) => a.used - b.used);
    for (const t of arr) { if (used <= BUDGET * 0.85) break; drop(t); }
  }
  function drop(t) {
    if (!patches.has(t)) return;
    patches.delete(t); used -= t.bytes;
    for (const key of t.keys) if (cache.get(key) === t) cache.delete(key);
    if (t.cv.parentNode) t.cv.remove();
    t.cv.width = t.cv.height = 1; t.base.width = t.base.height = 1;
  }
  function clearAll() { for (const t of [...patches]) drop(t); cache.clear(); patches.clear(); used = 0; pageObjs.clear(); }

  async function getPage(n) {
    let p = pageObjs.get(n);
    if (!p) { p = await pdf.getPage(n); pageObjs.set(n, p); if (pageObjs.size > 8) pageObjs.delete(pageObjs.keys().next().value); }
    return p;
  }

  // Eksik karoları tek PDF çizimiyle (bantlar hâlinde) hazırlar
  async function renderMissing(i, n, L, P, sig, tx0, ty0, tx1, ty1, myGen) {
    const k = L * q(), cw = Math.max(8, Math.round(T / k)), R = pdfRect(i, P);
    const need = [];
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (!cache.has(keyOf(n, L, sig, tx, ty))) need.push([tx, ty]);
    if (!need.length) return 0;
    // eksik karolar satır satır gruplanır; aynı aralıktaki ardışık satırlar tek bantta çizilir
    const rowsMap = new Map();
    for (const [tx, ty] of need) { const r = rowsMap.get(ty); if (r) { r[0] = Math.min(r[0], tx); r[1] = Math.max(r[1], tx); } else rowsMap.set(ty, [tx, tx]); }
    const ys = [...rowsMap.keys()].sort((a, b) => a - b), bands = [];
    for (const y of ys) {
      const [x0, x1] = rowsMap.get(y), b = bands[bands.length - 1];
      const per = Math.max(1, Math.floor(MAX_RENDER_PX / ((x1 - x0 + 1) * T * T)));   // yaklaşık
      if (b && b.x0 === x0 && b.x1 === x1 && b.y1 === y - 1 && b.y1 - b.y0 + 1 < per) b.y1 = y;
      else bands.push({ x0, x1, y0: y, y1: y });
    }
        const page = R ? await getPage(n) : null;
    const osig = objSig(n);
    let made = 0;
    for (const b of bands) {
      if (myGen !== gen || !pdf || pdf !== docRef) return made;
      const cols = b.x1 - b.x0 + 1, rows = b.y1 - b.y0 + 1, ax0 = b.x0, by = b.y0;
      const st = document.createElement('canvas'); st.width = Math.round(cols * cw * k); st.height = Math.round(rows * cw * k);
      if (page && R) {
        const unit = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: R.w * k / unit.width });
        const task = page.render({ canvasContext: st.getContext('2d'), viewport: vp, transform: [1, 0, 0, (R.h * k) / Math.max(1, vp.height), (R.x - ax0 * cw) * k, (R.y - by * cw) * k] });
        try { await task.promise; } catch (e) { st.width = st.height = 1; if (!(e && e.name === 'RenderingCancelledException')) console.warn('Karo çizilemedi', e); return made; }
      }
      if (myGen !== gen || pdf !== docRef) { st.width = st.height = 1; return made; }
      const lay = layer(i), P2 = pageCss(i);
      if (Math.abs(P2.w - P.w) > 0.01 || current + i !== n) { st.width = st.height = 1; return made; }
      const cv = document.createElement('canvas'); cv.width = st.width; cv.height = st.height;
      cv.style.cssText = `left:${ax0 * cw}px;top:${by * cw}px;width:${cols * cw}px;height:${rows * cw}px;z-index:${Math.round(L * 10)}`;
      const t = { n, L, sig, k, cx: ax0 * cw, cy: by * cw, pw: cols * cw, ph: rows * cw, base: st, cv, keys: [], used: performance.now(), dirty: true, bytes: st.width * st.height * 8 };
      compose(t, i, P, osig);
      for (let ty = by; ty < by + rows; ty++) for (let tx = ax0; tx <= b.x1; tx++) { const key = keyOf(n, L, sig, tx, ty); if (!cache.has(key)) { cache.set(key, t); t.keys.push(key); } }
      patches.add(t); used += t.bytes; made++;
      lay.appendChild(cv);
      // bantlar arasında ana iş parçacığına nefes aldır (parmak hareketi takılmasın)
      await new Promise(r => setTimeout(r, 0));
    }
    return made;
  }

  // Görünen sayfalar için karoları gösterir/hazırlar
  async function update() {
    if (busy) { again = true; return; }
    if (!pdf) return;
    if (pdf !== docRef) { clearAll(); docRef = pdf; }
    book.classList.toggle('tl-on', zoom > 1.01);
    if (zoom <= 1.01) return;
    busy = true; const myGen = gen;
    try {
      const L = levelFor(zoom), keep = new Set();
      for (const margin of [0, 0.2]) {
        for (let i = 0; i < 2; i++) {
          if (pages[i].hidden) continue;
          const n = current + i, P = pageCss(i), sig = sigOf(i, P), vr = visibleRect(i, P, margin);
          syncLayer(i, n, sig);
          if (!vr) continue;
          const k = L * q(), cw = Math.max(8, Math.round(T / k));
          const tx0 = Math.floor(vr.x0 / cw), ty0 = Math.floor(vr.y0 / cw), tx1 = Math.floor((vr.x1 - 0.01) / cw), ty1 = Math.floor((vr.y1 - 0.01) / cw);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = cache.get(keyOf(n, L, sig, tx, ty)); if (t) { t.used = performance.now(); keep.add(t); } }
          // önce görünen alandaki eski (kirli) karolar güncellenir
          freshen(i, n, P, keep);
          await renderMissing(i, n, L, P, sig, tx0, ty0, tx1, ty1, myGen);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = cache.get(keyOf(n, L, sig, tx, ty)); if (t) keep.add(t); }
          if (myGen !== gen) return;
        }
        if (margin === 0) { pages.forEach((p, i) => p.classList.toggle('tl-has', !p.hidden)); readyL = L; readyT = performance.now(); }
      }
      // yakınlaşma seviyesi düşükken (ör. 2×) üst seviyelerin gereksiz karoları bellekte bırakılmaz
      for (const t of [...patches]) if ((t.L > L * 2.1 || t.L < L / 2.1) && !keep.has(t)) drop(t);
      evict(keep);
    } finally {
      busy = false;
      if (again) { again = false; schedule(30); }
    }
  }
  // Sayfadaki katman yalnızca bu sayfanın karolarını içersin
  function syncLayer(i, n, sig) {
    const lay = layer(i);
    if (lay.__n === n && lay.__sig === sig) return;
    lay.__n = n; lay.__sig = sig;
    lay.replaceChildren();
    for (const t of patches) if (t.n === n && t.sig === sig) lay.appendChild(t.cv);
    pages[i].classList.remove('tl-has');
  }
  function freshen(i, n, P, only) {
    const osig = objSig(n);
    for (const t of patches) {
      if (t.n !== n) continue;
      if (only && !only.has(t)) { if (t.dirty) t.cv.style.visibility = 'hidden'; continue; }
      if (t.dirty) refreshTile(t, i, P, osig);
    }
  }

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = 0; update(); }, ms == null ? 90 : ms); }

  // Sayfa içeriği değişti (yazı, silme, sticker, seçim): görünen karolar hemen, diğerleri gösterilmeden önce güncellenir
  function contentChanged(i) {
    if (!patches.size || pages[i].hidden) return;
    const n = current + i, P = pageCss(i), osig = objSig(n), vr = zoom > 1.01 ? visibleRect(i, P, 0) : null;
    for (const t of patches) {
      if (t.n !== n) continue;
      const vis = vr && t.cx < vr.x1 && t.cx + t.pw > vr.x0 && t.cy < vr.y1 && t.cy + t.ph > vr.y0;
      if (vis) refreshTile(t, i, P, osig);
      else { t.dirty = true; t.cv.style.visibility = 'hidden'; }
    }
    if (zoom > 1.01) schedule(120);
  }

  window.ajandaTiles = {
    update, schedule, contentChanged,
    active: () => zoom > 1.01,
    reset: () => { gen++; clearAll(); for (const l of layers) if (l) { l.replaceChildren(); l.__n = null; } pages.forEach(p => p.classList.remove('tl-has')); },
    onSpread: () => { gen++; for (let i = 0; i < 2; i++) { const l = layers[i]; if (l) { l.replaceChildren(); l.__n = null; } pages[i].classList.remove('tl-has'); } },
    onTransform: () => { const on = zoom > 1.01; if (book.classList.contains('tl-on') !== on) book.classList.toggle('tl-on', on); },
    stats: () => ({ tiles: cache.size, patches: patches.size, mb: Math.round(used / 1048576), level: levelFor(zoom), readyL, readyT })
  };
})();

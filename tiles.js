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
  // Bellek: tek merkezi bütçe. Karo parçaları (zemin+görünen = 8 bayt/piksel), geçici tuval ve canlı kalem tuvali
  // birlikte sayılır. Yeni tuval açılmadan ÖNCE yer açılır (görünen parçalar hiç silinmez).
  // navigator.deviceMemory kaba bir değerdir (8'e yuvarlanır); ayrıca ekran boyutu da hesaba katılır.
  // iPad/iPhone Safari bellek bilgisini vermez ve tuvaller için toplam üst sınır uygular: orada daha temkinli.
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MEM = navigator.deviceMemory || (IOS ? 3 : 4);
  let BUDGET = (IOS ? 130 : MEM >= 6 ? 280 : MEM >= 4 ? 170 : 100) * 1048576;
  const MIN_BUDGET = 48 * 1048576;
  // Tek bant: her bant PDF'in tüm çizim komutlarını yeniden çalıştırır (yoğun sayfada pahalı), o yüzden bant sayısı az,
  // ama ani bellek sıçraması da sınırlı olsun: Android'de en çok ~7 MP (zemin+görünen ≈ 56 MB), iOS/az bellekte ~4 MP.
  const MAX_RENDER_PX = IOS || MEM < 4 ? 4e6 : 7e6;
  const MAX_FAILS = 3;                             // art arda bu kadar hata olursa karo sistemi bu oturumda kapanır (eski keskin katmana dönülür)
  const PAD = 2;                                   // komşu parçalar 2 cihaz pikseli üst üste biner: sınırda dikiş çizgisi olmaz

  const q = () => Math.min(window.devicePixelRatio || 1, 3);
  const cache = new Map();                         // karo anahtarı -> parça
  const patches = new Set();
  let readyL = 0, readyT = 0;
  let used = 0, docRef = null, busy = false, again = false, timer = 0, gen = 0;
  let busyL = 0, curTask = null, stat = { hit: 0, miss: 0, renders: 0, cancels: 0, bands: 0, lastMs: 0 };
  let liveBytes = 0;                               // canlı kalem tuvali (app.js bildirir)
  let errors = 0, fails = 0, lastErr = '', disabled = false, offPending = false;
  const layers = [null, null];
  const scratch = document.createElement('canvas'); scratch.width = scratch.height = 1;
  let scratchUsed = false;
  // geçici tuval iş bitince küçültülür (en büyük boyutta bellekte kalmaz)
  function releaseScratch() { if (scratch.width > 1) { scratch.width = scratch.height = 1; } scratchUsed = false; }
  const scratchBytes = () => scratch.width * scratch.height * 4;
  const total = () => used + scratchBytes() + liveBytes;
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

  // Çizgi imzası: kement ile taşınan/büyütülen yazı aynı nesne üzerinde değiştirilir; imza bunu yakalar.
  function strokeHash(st) {
    const p = st.points || [], f = p[0], m = p[p.length >> 1], l = p[p.length - 1], c = st.color || '';
    if (!f) return p.length;
    return (p.length * 2654435761 + Math.round((f.x * 7 + f.y * 13 + m.x * 17 + m.y * 19 + l.x * 23 + l.y * 29) * 1e5) * 31 + Math.round((Number(st.width) || 0) * 100) * 7 + (st.erase ? 13 : 0) + (c.length ? c.charCodeAt(c.length - 1) : 0) + (st.cut ? 101 : 0)) | 0;
  }
  // sayfadaki ilk i çizginin birikimli imzası (H[i]); aynı çağrı içinde bir kez hesaplanır
  let hashMemo = new Map();
  function prefixHashes(list) {
    let H = hashMemo.get(list);
    if (H && H.length === list.length + 1) return H;
    H = new Int32Array(list.length + 1); let h = 0;
    for (let i = 0; i < list.length; i++) { const st = list[i]; h = (h * 31 + (st ? strokeHash(st) : 0)) | 0; H[i + 1] = h; }
    hashMemo.set(list, H); return H;
  }
  function strokeBox(st) {
    const hh = strokeHash(st);
    let b = bboxes.get(st);
    if (b && b.h === hh) return b;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const p of st.points) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    b = { x0, y0, x1, y1, h: hh, pad: (Math.max(0.5, Number(st.width) || 2) * (st.erase ? 4 : 2) + 4) };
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
    const x = ctx2d(t.cv), list = (strokes[t.n] || []);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, t.cv.width, t.cv.height); x.drawImage(t.base, 0, 0);
    paintLayers(x, t, P, inkFor(t, list, P));
    markInk(t, list); t.objSig = osig;
    t.dirty = false; t.cv.style.visibility = '';
  }
  // karoya işlenmiş çizgi sayısı: çizilmekte olan çizgi (ve sonrası) sayılmaz, kalem kalkınca eklenir
  function markInk(t, list) {
    const ai = active ? list.indexOf(active) : -1, nn = ai >= 0 ? ai : list.length;
    t.inkArr = list; t.inkN = nn; t.inkLast = nn ? list[nn - 1] : null; t.inkH = prefixHashes(list)[nn];
  }
  function paintInk(x, t, ink, P) {
    // silgi yoksa doğrudan parçaya çizilir (aynı sonuç; büyük yardımcı tuval gerekmez)
    if (!ink.some(st => st && st.erase)) {
      const k = t.k; x.save(); x.setTransform(k, 0, 0, k, -t.cx * k, -t.cy * k);
      try { paintStrokes(x, ink, P.w, P.h); } catch (_) {}
      x.restore(); return;
    }
    // silgi izleri yalnız yazıyı silsin diye ayrı tuvalde çizilip üstüne konur
    const W = t.cv.width, H = t.cv.height;
    if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(scratch.width, W); scratch.height = Math.max(scratch.height, H); }
    scratchUsed = true;
    const s = ctx2d(scratch), k = t.k;
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, W, H);
    s.setTransform(k, 0, 0, k, -t.cx * k, -t.cy * k);
    try { paintStrokes(s, ink, P.w, P.h); } catch (_) {}
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(scratch, 0, 0, W, H, 0, 0, W, H); x.restore();
  }
  // İçerik değiştiğinde: yalnız yeni çizgi eklendiyse üstüne çizilir, değilse zeminden birleştirilir
  function refreshTile(t, i, P, osig) {
    const list = strokes[t.n] || [];
    if (t.objSig === osig && t.inkArr === list && list.length >= t.inkN && (t.inkN === 0 || list[t.inkN - 1] === t.inkLast) && prefixHashes(list)[t.inkN] === t.inkH) {
      if (list.length === t.inkN && !(active && list.includes(active))) { t.dirty = false; t.cv.style.visibility = ''; return; }
      const ai = active ? list.indexOf(active) : -1, add = list.slice(t.inkN, ai >= t.inkN ? ai : list.length);
      if (!add.some(s => s && s.erase)) {
        const ink = inkFor(t, add, P);
        if (ink.length) paintInk(ctx2d(t.cv), t, ink, P);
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

  // need bayt yer açar: en uzun süredir kullanılmayan, görünmeyen parçalar silinir
  function makeRoom(need, keep) {
    if (total() + need <= BUDGET) return true;
    const arr = [...patches].filter(t => !keep.has(t)).sort((a, b) => a.used - b.used);
    for (const t of arr) { if (total() + need <= BUDGET * 0.9) break; drop(t); }
    return total() + need <= BUDGET;
  }
  function evict(keep) { makeRoom(0, keep); }
  // Tuval bağlamı alınamazsa (toplam tuval belleği dolunca null döner) bellek hatası sayılır.
  function ctx2d(c) { const x = c.getContext('2d'); if (!x) { const e = new Error('tuval belleği yetmedi'); e.name = 'TileMemoryError'; throw e; } return x; }
  function fail(e) {
    errors++; fails++; lastErr = String(e && e.message || e).slice(0, 60);
    window.__tileErr = 'karo: ' + lastErr;
    console.warn('Karo hatası', e);
    // bellek yetmediyse: ekranda olmayanlar atılır, sınır daraltılır
    if (e && e.name === 'TileMemoryError') { BUDGET = Math.max(MIN_BUDGET, Math.round(BUDGET * 0.7)); releaseScratch(); makeRoom(0, new Set()); }
    if (fails >= MAX_FAILS) offPending = true;
  }
  function resetAll() { cancelRun(); clearAll(); for (const l of layers) if (l) { l.replaceChildren(); l.__n = null; } pages.forEach(p => p.classList.remove('tl-has')); }
  // Karo sistemi kapatılır: app.js eski tek parça keskin katmana döner (tilesOK())
  function turnOff() {
    if (disabled) return;
    disabled = true; offPending = false; resetAll(); book.classList.remove('tl-on');
    console.warn('Karo zoom kapatıldı (art arda hata): ' + lastErr);
    if (typeof scheduleTileRender === 'function') scheduleTileRender(200);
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
    if (!p) {
      p = await pdf.getPage(n); pageObjs.set(n, p);
      if (pageObjs.size > 6) {
        const old = pageObjs.keys().next().value, op = pageObjs.get(old); pageObjs.delete(old);
        // uzak sayfanın PDF.js çizim verisi bırakılır
        if (old < current - 2 || old > current + 3) { try { op.cleanup(); } catch (_) {} }
      }
    }
    return p;
  }

  // Eksik karoları tek PDF çizimiyle (bantlar hâlinde) hazırlar
  async function renderMissing(i, n, L, P, sig, tx0, ty0, tx1, ty1, myGen, keep, ring) {
    const k = L * q(), cw = Math.max(8, Math.round(T / k)), R = pdfRect(i, P);
    const need = [];
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { if (!cache.has(keyOf(n, L, sig, tx, ty))) { need.push([tx, ty]); stat.miss++; } else stat.hit++; }
    if (!need.length) return 0;
    // eksik karolar satır satır gruplanır; aynı aralıktaki ardışık satırlar tek bantta çizilir
    const rowsMap = new Map();
    // satırın ortası zaten hazırsa yeniden çizilmez: satırlar kesintisiz parçalara bölünür
    for (const [tx, ty] of need) { const r = rowsMap.get(ty); if (r) r.push(tx); else rowsMap.set(ty, [tx]); }
    const ys = [...rowsMap.keys()].sort((a, b) => a - b), bands = [], open = new Map();
    for (const y of ys) {
      const xs = rowsMap.get(y).sort((a, b) => a - b), runs = [];
      for (const x of xs) { const r = runs[runs.length - 1]; if (r && r[1] === x - 1) r[1] = x; else runs.push([x, x]); }
      for (const [x0, x1] of runs) {
        const key = x0 + '|' + x1, b = open.get(key);
        const per = Math.max(1, Math.floor(MAX_RENDER_PX / ((x1 - x0 + 1) * T * T)));   // yaklaşık
        if (b && b.y1 === y - 1 && b.y1 - b.y0 + 1 < per) b.y1 = y;
        else { const nb = { x0, x1, y0: y, y1: y }; bands.push(nb); open.set(key, nb); }
      }
    }
        const page = R ? await getPage(n) : null;
    const osig = objSig(n);
    let made = 0;
    for (const b of bands) {
      if (myGen !== gen || !pdf || pdf !== docRef) return made;
      const cols = b.x1 - b.x0 + 1, rows = b.y1 - b.y0 + 1, ax0 = b.x0, by = b.y0;
      const pw = Math.round(cols * cw * k) + PAD, ph = Math.round(rows * cw * k) + PAD;
      // tahsisten önce yer açılır; çevre (ön yükleme) için yer yoksa çizilmez, görünen alan her durumda çizilir
      if (!makeRoom(pw * ph * 8, keep) && ring) return made;
      const st = document.createElement('canvas'); st.width = pw; st.height = ph;
      if (page && R) {
        const unit = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: R.w * k / unit.width });
        let sx; try { sx = ctx2d(st); } catch (e) { st.width = st.height = 1; throw e; }
        const task = page.render({ canvasContext: sx, viewport: vp, transform: [1, 0, 0, (R.h * k) / Math.max(1, vp.height), (R.x - ax0 * cw) * k, (R.y - by * cw) * k] });
        curTask = task; stat.renders++;
        try { await task.promise; } catch (e) { st.width = st.height = 1; if (!(e && e.name === 'RenderingCancelledException')) fail(e); else stat.cancels++; return made; }
        finally { if (curTask === task) curTask = null; }
      }
      if (myGen !== gen || pdf !== docRef) { st.width = st.height = 1; return made; }
      const lay = layer(i), P2 = pageCss(i);
      if (Math.abs(P2.w - P.w) > 0.01 || current + i !== n) { st.width = st.height = 1; return made; }
      const cv = document.createElement('canvas'); cv.width = st.width; cv.height = st.height;
      cv.style.cssText = `left:${ax0 * cw}px;top:${by * cw}px;width:${pw / k}px;height:${ph / k}px;z-index:${Math.round(L * 10)}`;
      const t = { n, L, sig, k, cx: ax0 * cw, cy: by * cw, pw: cols * cw, ph: rows * cw, base: st, cv, keys: [], used: performance.now(), dirty: true, bytes: st.width * st.height * 8 };
      hashMemo = new Map();
      try { compose(t, i, P, osig); } catch (e) { cv.width = cv.height = 1; st.width = st.height = 1; throw e; }
      fails = 0;
      for (let ty = by; ty < by + rows; ty++) for (let tx = ax0; tx <= b.x1; tx++) { const key = keyOf(n, L, sig, tx, ty); if (!cache.has(key)) { cache.set(key, t); t.keys.push(key); } }
      patches.add(t); used += t.bytes; made++; stat.bands++;
      keep.add(t);
      lay.appendChild(cv);
      // bantlar arasında ana iş parçacığına nefes aldır (parmak hareketi takılmasın)
      await new Promise(r => setTimeout(r, 0));
    }
    return made;
  }

  // Görünen sayfalar için karoları gösterir/hazırlar
  async function update() {
    if (busy) {
      // zoom seviyesi değiştiyse eski seviyenin çizimi iptal edilir (boşa iş yapılmaz)
      if (zoom > 1.01 && levelFor(zoom) !== busyL) cancelRun();
      again = true; return;
    }
    if (disabled || !pdf) return;
    if (pdf !== docRef) { clearAll(); docRef = pdf; }
    if (offPending && !active) { turnOff(); return; }
    book.classList.toggle('tl-on', zoom > 1.01);
    if (zoom <= 1.01) { idle(); return; }
    busy = true; const myGen = gen, t0 = performance.now(), f0 = fails;
    const L = levelFor(zoom); busyL = L;
    try {
      const keep = new Set();
      // öncelik: 1) iki sayfanın görünen alanı  2) görünen alanın çevresi
      // bellek azsa ekran dışı pay küçük tutulur
      for (const margin of [0, BUDGET >= 150 * 1048576 ? 0.2 : 0.1]) {
        for (let i = 0; i < 2; i++) {
          if (pages[i].hidden) continue;
          const n = current + i, P = pageCss(i), sig = sigOf(i, P), vr = visibleRect(i, P, margin);
          syncLayer(i, n, sig);
          if (!vr) continue;
          const k = L * q(), cw = Math.max(8, Math.round(T / k));
          const tx0 = Math.floor(vr.x0 / cw), ty0 = Math.floor(vr.y0 / cw), tx1 = Math.floor((vr.x1 - 0.01) / cw), ty1 = Math.floor((vr.y1 - 0.01) / cw);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = cache.get(keyOf(n, L, sig, tx, ty)); if (t) { t.used = performance.now(); keep.add(t); } }
          // görünen alandaki daha düşük/yüksek seviyeli parçalar da korunur (yeni seviye gelene kadar ekranda kalırlar)
          if (margin === 0) for (const t of patches) if (t.n === n && t.cx < vr.x1 && t.cx + t.pw > vr.x0 && t.cy < vr.y1 && t.cy + t.ph > vr.y0) keep.add(t);
          freshen(i, n, P, keep);
          await renderMissing(i, n, L, P, sig, tx0, ty0, tx1, ty1, myGen, keep, margin > 0);
          if (myGen !== gen) return;
        }
        if (margin === 0) { pages.forEach((p) => p.classList.toggle('tl-has', !p.hidden)); readyL = L; readyT = performance.now(); stat.lastMs = Math.round(readyT - t0); }
      }
      // çok uzak seviyelerin görünmeyen parçaları bırakılır; yakın seviyeler hızlı geri dönüş için bütçe elverdikçe kalır
      for (const t of [...patches]) if ((t.L > L * 2.1 || t.L < L / 2.1) && !keep.has(t)) drop(t);
      evict(keep);
    } catch (e) {
      fail(e);
    } finally {
      busy = false; busyL = 0; releaseScratch();
      if (offPending && !active) turnOff();
      else if (again) { again = false; schedule(30); }
      else if (fails > f0 && !disabled) schedule(600);   // hata sonrası daha az bellekle bir kez daha denenir (en çok MAX_FAILS kez)
      if (fails === f0) fails = 0;
    }
  }
  // Yakınlaşma kapandı: önbelleğin çoğu bırakılır (sayfa çevirme ve diğer işler için bellek açılır)
  function idle() { releaseScratch(); const lim = BUDGET * 0.25; if (used > lim) { const arr = [...patches].sort((a, b) => a.used - b.used); for (const t of arr) { if (used <= lim) break; drop(t); } } }
  function cancelRun() { gen++; if (curTask) { try { curTask.cancel(); } catch (_) {} } }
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
    hashMemo = new Map();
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
    if (disabled || !patches.size || pages[i].hidden) return;
    hashMemo = new Map();
    const n = current + i, P = pageCss(i), osig = objSig(n), vr = zoom > 1.01 ? visibleRect(i, P, 0) : null;
    for (const t of patches) {
      if (t.n !== n) continue;
      const vis = vr && t.cx < vr.x1 && t.cx + t.pw > vr.x0 && t.cy < vr.y1 && t.cy + t.ph > vr.y0;
      if (vis) { try { refreshTile(t, i, P, osig); } catch (e) { t.dirty = true; t.cv.style.visibility = 'hidden'; fail(e); } }
      else { t.dirty = true; t.cv.style.visibility = 'hidden'; }
    }
    releaseScratch();
    if (zoom > 1.01) schedule(120);
  }

  // Arka plana geçince karo belleği tamamen bırakılır (Android/iOS arka plandaki büyük sekmeyi kapatabiliyor).
  // Geri dönünce app.js görünen bölgeyi yeniden ister.
  function onHide() { if (patches.size || scratch.width > 1) resetAll(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') onHide(); });
  window.addEventListener('pagehide', onHide);

  window.ajandaTiles = {
    update, schedule, contentChanged, idle,
    get disabled() { return disabled; },
    active: () => !disabled && zoom > 1.01,
    // arka plana geçince / bellek baskısında: yalnızca ekranda görünen parçalar kalır
    trim: () => { const keep = new Set(); for (let i = 0; i < 2; i++) { if (pages[i].hidden || zoom <= 1.01) continue; const P = pageCss(i), vr = visibleRect(i, P, 0); if (vr) for (const t of patches) if (t.n === current + i && t.cx < vr.x1 && t.cx + t.pw > vr.x0 && t.cy < vr.y1 && t.cy + t.ph > vr.y0) keep.add(t); } for (const t of [...patches]) if (!keep.has(t)) drop(t); releaseScratch(); },
    setLiveBytes: b => { liveBytes = b || 0; },
    reset: resetAll,
    onSpread: () => {
      cancelRun(); for (let i = 0; i < 2; i++) { const l = layers[i]; if (l) { l.replaceChildren(); l.__n = null; } pages[i].classList.remove('tl-has'); }
      // uzak sayfaların karoları tutulmaz (sayfa çevirme animasyonu da bellek istiyor)
      for (const t of [...patches]) if (t.n < current - 2 || t.n > current + 3) drop(t);
    },
    onTransform: () => { const on = !disabled && zoom > 1.01; if (book.classList.contains('tl-on') !== on) book.classList.toggle('tl-on', on); },
    stats: () => ({ tiles: cache.size, patches: patches.size, mb: Math.round(used / 1048576), scratchMb: +(scratchBytes() / 1048576).toFixed(1), liveMb: +(liveBytes / 1048576).toFixed(1), totalMb: Math.round(total() / 1048576), budgetMb: Math.round(BUDGET / 1048576), budget: Math.round(BUDGET / 1048576), errors, lastErr, disabled, level: levelFor(zoom), readyL, readyT, busy, busyL, rendering: !!curTask, again, ...stat })
  };
  /* ---------- Geliştirici performans paneli ----------
     Normal kullanımda görünmez. Ayarlar > "Depolama" satırına art arda 5 kez dokununca açılır/kapanır
     (ya da localStorage 'ef-debug' = '1'). Ekrana dokunmayı engellemez. */
  (() => {
    let el = null, raf = 0, iv = 0, frames = 0, lastF = 0, lastDt = 0, maxDt = 0, fps = 0, sumDt = 0, nDt = 0, o17 = 0, o33 = 0;
    const cvBytes = c => (c && c.width > 1 ? c.width * c.height * 4 : 0);
    function loop(t) { if (lastF) { lastDt = t - lastF; if (lastDt > maxDt) maxDt = lastDt; sumDt += lastDt; nDt++; if (lastDt > 17.5) o17++; if (lastDt > 33.8) o33++; } lastF = t; frames++; raf = requestAnimationFrame(loop); }
    function tick() {
      fps = frames; frames = 0;
      const s = window.ajandaTiles.stats(), mb = b => Math.round(b / 1048576);
      // Tuval belleği (tahmini, piksel × 4 bayt). Her tuval yalnızca bir kalemde sayılır:
      // karo parçaları ve canlı kalem tuvali karo satırında; diğer ekrandaki tuvaller "sayfa tuvalleri"nde.
      let dom = 0, domN = 0; document.querySelectorAll('canvas').forEach(c => { if (c.closest('.aj-tiles') || (typeof tlLiveC !== 'undefined' && c === tlLiveC)) return; dom += cvBytes(c); domN++; });
      let app = 0; try { for (const c of [...(typeof pdfBase !== 'undefined' ? pdfBase : []), ...(typeof objLayer !== 'undefined' ? objLayer : [])]) app += cvBytes(c); } catch (_) {}
      const pc = (window.ajandaPcStats && window.ajandaPcStats()) || { pages: 0, mb: 0, maxMb: 0 };
      const t = window.ajandaTurnStats || {};
      const cpu = mb(dom) + mb(app) + s.totalMb + pc.mb + (t.imageMb || 0);
      const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : 'ölçülemiyor';
      const hr = s.hit + s.miss ? Math.round(s.hit / (s.hit + s.miss) * 100) + '%' : '—';
      el.textContent = [
        `FPS ${fps}  ort. kare ${nDt ? (sumDt / nDt).toFixed(1) : '-'} ms  en uzun ${maxDt.toFixed(0)} ms  >17ms ${o17}  >33ms ${o33}`,
        `zoom ${zoom.toFixed(2)}  seviye ${s.level}  hazır ${s.readyL || '-'} (${s.lastMs} ms)`,
        `PDF çizimi ${s.rendering ? 'sürüyor' : 'yok'}  kuyruk ${s.busy ? 'çalışıyor' : 'boş'}${s.again ? ' +bekleyen' : ''}  çizim ${s.renders}  iptal ${s.cancels}  isabet ${hr}`,
        `— bellek (tahmini) —`,
        `CPU tuval toplam ${cpu} MB:`,
        `  sayfa tuvalleri ${mb(dom)} MB (${domN})  zemin/nesne ${mb(app)} MB`,
        `  karo ${s.mb}/${s.budgetMb} MB (${s.patches} parça)  geçici ${s.scratchMb}  canlı kalem ${s.liveMb} MB`,
        `  PDF sayfa önbelleği ${pc.mb}/${pc.maxMb} MB (${pc.pages} sayfa)`,
        `  çevirme görüntüleri ${t.imageMb || 0}/${t.imageMaxMb || '-'} MB (${t.images || 0})`,
        `GPU doku ~${t.gpuMb || 0}/${t.gpuMaxMb || '-'} MB (${t.textures || 0}, mipmap dahil)  bağlantı kaybı ${t.glLosses || 0}`,
        `JS heap ${heap}`,
        (() => { if (!t.n) return 'sayfa çevirme: henüz yok';
          return `çevirme #${t.n}${t.drag ? ' (parmakla)' : ''}: başlama ${t.startMs} ms  süre ${t.animMs || '-'} ms  toplam ${t.totalMs} ms\n` +
                 `  kare ${t.frames}  ort. ${t.avg || '-'} ms  >16,7ms ${t.over17}  >33,3ms ${t.over33}  en uzun ${Math.round(t.worst)} ms\n` +
                 `  sayfa kurma ${t.spreadMs} ms (en uzun adım ${t.chunkMs || 0} ms ${t.chunk || ''})  yaprak sınırı ${t.turnMaxMp || '-'} MP`; })(),
        `karo hata ${s.errors}${s.lastErr ? ' (' + s.lastErr + ')' : ''}${s.disabled ? '  KAPALI' : ''}`
      ].join('\n');
      maxDt = 0; sumDt = 0; nDt = 0; o17 = 0; o33 = 0;
    }
    function on() {
      if (el) return;
      el = document.createElement('pre');
      el.style.cssText = 'position:fixed;right:6px;top:6px;z-index:2147483647;margin:0;padding:6px 8px;border-radius:8px;background:rgba(10,12,20,.78);color:#b6f5c8;font:11px/1.35 ui-monospace,monospace;pointer-events:none;white-space:pre';
      document.body.appendChild(el); raf = requestAnimationFrame(loop); iv = setInterval(tick, 1000); tick();
    }
    function off() { if (!el) return; cancelAnimationFrame(raf); clearInterval(iv); el.remove(); el = null; }
    window.ajandaDebug = { toggle: () => { const v = !el; try { localStorage.setItem('ef-debug', v ? '1' : '0'); } catch (_) {} v ? on() : off(); return v; } };
    try { if (localStorage.getItem('ef-debug') === '1') setTimeout(on, 1500); } catch (_) {}
  })();
})();

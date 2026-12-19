/* EFnotes — yazı görüntüsü yaması (inkpatch.js). app.js'den hemen sonra yüklenir; app.js'in genel işlevlerini sarar.
   Silme / undo / redo / kement sonrası sayfanın yazı görüntüsü (INKC) baştan çizilmez: yalnızca değişen çizgilerin kutuları
   kırpmasız geçici tuvalde yeniden çizilip tam cihaz pikseli dikdörtgenlerle kopyalanır (sonuç tam çizimle piksel piksel aynı).
   Büyük işler parçalara bölünür (asenkron), komşu sayfa hazırlığı dilimlenir. Veri modeli ve kayıt yoluna dokunmaz.
   Kapatma: localStorage 'efnotes-inkpatch' = '0' (ya da AF.set(false)) → uygulamanın eski yolu aynen çalışır. */
(() => {
  if (window.AF) return;   // iki kez yüklenmesin (ölçüm kiti de aynı kodu taşır)
  const AF = window.AF = { on: true, st: { patch: [], patchFull: 0, patchMiss: 0, sliced: [], slicedAbort: 0, fullPaint: 0 } };
  AF.rec = (a, v) => { a.push(v); if (a.length > 40) a.splice(0, a.length - 40); };   // uzun kullanımda istatistik birikmesin
  const SN = new Map();   // n → { list, revs, h }  (INKC görüntüsünün karşılık geldiği çizgi listesi)
  const marginCss = s => Math.max(.5, Number(s.width) || 3) * (s.erase ? 4 : 1) * (window.__MK || 3) + (window.__MA || 6);
  const boxCss = (s, w, h) => { const p = s.points; if (!p || !p.length) return null; const b = strokeBox(s, p), m = marginCss(s); return [b[0] * w - m, b[1] * h - m, b[2] * w + m, b[3] * h + m]; };
  // çizginin uç noktaları (strokeTouched çağrılmadan yerinde değişen çizgiyi yakalamak için)
  const ends = p => { if (!Array.isArray(p) || !p.length) return 0; const a = p[0], z = p[p.length - 1]; return (Math.imul((a.x * 1e5) | 0, 31) + ((a.y * 1e5) | 0) * 7 + Math.imul((z.x * 1e5) | 0, 17) + ((z.y * 1e5) | 0)) | 0; };
  function snap(n) { if (SN.size > INKC.size + 4) for (const k of [...SN.keys()]) if (!INKC.has(k)) SN.delete(k);   // bellekten çıkan sayfaların anlık görüntüsü bırakılır
    const e = INKC.get(n); if (!e) { SN.delete(n); return; } const list = strokes[n] || []; SN.set(n, { list: list.slice(), revs: list.map(s => strokeRev.get(s) || 0), pts: list.map(s => s.points), pn: list.map(s => Array.isArray(s.points) ? s.points.length : -1), pe: list.map(s => ends(s.points)), h: e.h });
    // çizilen konumların kutuları önbellekte dursun: kement noktaları yerinde değiştirip sonra haber verir; eski konum ancak böyle bilinir
    for (const s of list) { const q = s.points; if (q && q.length) strokeBox(s, q); } }
  // inkLayer sarılır: önbellek görüntüsü güncel olduğunda (ör. tam çizim, ekleme) anlık görüntü alınır
  const origInkLayer = window.inkLayer;
  let needSync = 0, noLayer = 0;   // noLayer: redrawHistoryPage yaması zaten denendi ve olmadı → inkLayer'da tekrar denenmez
  const origAjInk = window.ajandaInkLayer;   // yaprak/çevirme görüntüsü: sonuç hemen gerekir
  window.ajandaInkLayer = function () { needSync++; try { return origAjInk.apply(this, arguments); } finally { needSync--; } };
  window.inkLayer = function (n, w, h, force) {
    if (!AF.on) return origInkLayer.apply(this, arguments);
    if (!needSync && !turning && n !== current && n !== current + 1 && !force) {
      const a = strokes[n] || []; if (a.length >= INKC_MIN) { const s = { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }, r = inkRatio(s), hit = inkcGet(n, Math.max(1, Math.round(s.width * r)), Math.max(1, Math.round(s.height * r))); if (hit) return hit; AF.st.deferred = (AF.st.deferred || 0) + 1; buildSliced(n, w, h); return null; }
    }
    // Görünen sayfa, önbellek eski: yeni çizgi eklenmesi dışındaki değişikliklerde (kement sürükleme her karede drawInk çağırır)
    // tüm sayfayı yeniden çizmek yerine önce yamalanır. Ekleme yolunu (yalnızca yeni çizgiler) uygulama zaten kendisi yapıyor.
    { const e = INKC.get(n), a = strokes[n] || [];
      if (e && a.length >= INKC_MIN && !force && !noLayer) { const h1 = inkHash(n);
        if (e.h !== h1 && !(e.len != null && a.length > e.len && inkHash(n, e.len) === e.h)) {
          const sw = Math.max(1, Math.round(w)), sh = Math.max(1, Math.round(h)), r0 = inkRatio({ width: sw, height: sh });
          if (e.c.width === Math.max(1, Math.round(sw * r0)) && e.c.height === Math.max(1, Math.round(sh * r0))) {
            let ok = false; try { ok = patch(n, true) === true; } catch (err) { console.warn('yama', err); } AF.prevBox = new WeakMap();
            if (ok) { INKC.delete(n); INKC.set(n, e); e.t = performance.now(); AF.st.viaLayer = (AF.st.viaLayer || 0) + 1; return e.c; } } } } }
    const before = INKC.get(n), bh = before && before.h;
    const r = origInkLayer.apply(this, arguments);
    const e = INKC.get(n); if (e && (e !== before || e.h !== bh)) { if (e !== before) { AF.st.fullPaint++; AF.rec(AF.st.fullPages = AF.st.fullPages || [], [n, Math.round(w), Math.round(h), turning ? 'çevirme' : '']); } snap(n); } else if (e && !SN.has(n)) snap(n);
    return r;
  };
  // cihaz pikseline oturtulmuş kutular
  const devRects = (R, ratio, CW, CH) => R.map(r => { const a = Math.max(0, Math.floor(r[0] * ratio)), b = Math.max(0, Math.floor(r[1] * ratio)); return [a, b, Math.min(CW, Math.ceil(r[2] * ratio)) - a, Math.min(CH, Math.ceil(r[3] * ratio)) - b]; }).filter(r => r[2] > 0 && r[3] > 0);
  // önbellekle aynı boyutta, yeniden kullanılan geçici tuval (kullanım bitince kısa süre sonra bırakılır)
  let TMP = null, tmpT = 0;
  const tmpFull = (w, h) => { clearTimeout(tmpT); if (!TMP) TMP = document.createElement('canvas'); if (TMP.width !== w || TMP.height !== h) { TMP.width = w; TMP.height = h; } else { const c = TMP.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); } return TMP; };
  const tmpDone = () => { clearTimeout(tmpT); tmpT = setTimeout(() => { if (TMP) { TMP.width = TMP.height = 0; TMP = null; } }, 1500); };
  AF.tmpPix = () => TMP ? TMP.width * TMP.height : 0;
  // P1: redrawHistoryPage öncesi INKC görüntüsünü yerinde yamala
  function patch(n, forceSync) {
    const t0 = performance.now(), e = INKC.get(n), sn = SN.get(n);
    if (!e || !sn || sn.h !== e.h) { AF.st.patchMiss++; return false; }
    const now = strokes[n] || [], old = sn.list;
    const oldSet = new Map(); for (let k = 0; k < old.length; k++) oldSet.set(old[k], k);
    const nowSet = new Set(now);
    const changed = [];   // kutusu kirlenen çizgiler (eski veya yeni hâli)
    // eski listede olup artık olmayan ya da hâli değişen (rev) çizgiler
    for (let k = 0; k < old.length; k++) { const s = old[k]; if (!nowSet.has(s)) changed.push({ s, old: true }); }
    // yeni eklenenler + sırası korunuyor mu?
    let last = -1, ordered = true;
    for (const s of now) { const k = oldSet.get(s); if (k === undefined) { changed.push({ s }); continue; } if ((strokeRev.get(s) || 0) !== sn.revs[k]) changed.push({ s, rev: true }); else if (s.points !== sn.pts[k] || (Array.isArray(s.points) ? s.points.length : -1) !== sn.pn[k] || ends(s.points) !== sn.pe[k]) { AF.st.patchFull++; AF.st.why = 'duyurusuz değişiklik'; return false; } if (k < last) ordered = false; last = k; }
    const ps = { width: Math.round(e.c.width / inkRatioOf(e)), height: Math.round(e.c.height / inkRatioOf(e)) };
    if (!ordered) { AF.st.patchFull++; AF.st.why = 'sıra'; return false; }
    const W = ps.width, H = ps.height, rects = [], jp = pend.get(n)?.prev, pvMap = new Map();
    for (const c of changed) {
      // bekleyen asenkron iş varsa önbellek görüntüsü hâlâ o işten ÖNCEKİ hâli gösterir: eski kutu önce işin kaydından alınır
      if (c.rev) { const pv = (jp && jp.get(c.s)) || AF.prevBox.get(c.s); if (!pv) { AF.st.patchFull++; AF.st.why = 'eski kutu yok'; return false; } rects.push(pv); pvMap.set(c.s, pv); }   // kement: eski konum (bilinmiyorsa güvenli yol: tam çizim)
      const b = boxCss(c.s, W, H); if (b) rects.push(b);
    }
    if (!rects.length) { e.h = inkHash(n); e.len = now.length; snap(n); AF.rec(AF.st.patch, { ms: performance.now() - t0, rects: 0, strokes: 0 }); return true; }
    // kutular: çok sayıda kutu birleştirilir (en fazla 24); toplam alan sayfanın %45'ini geçerse tam çizime bırakılır
    let R = rects.map(r => [Math.max(0, r[0]), Math.max(0, r[1]), Math.min(W, r[2]), Math.min(H, r[3])]).filter(r => r[2] > r[0] && r[3] > r[1]);
    while (R.length > 24) { R.sort((a, b) => a[0] - b[0]); const out = []; for (let i = 0; i < R.length; i += 2) { const a = R[i], b = R[i + 1]; out.push(b ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : a); } R = out; }
    // kirli alan: kutuların birleşimi (üst üste binenler bir kez sayılır; kaba ızgara). Eskiden toplam alınıyordu: 30 çizgilik kement "%107" görünüp tam çizime düşüyordu.
    const area = unionArea(rects.map(r => [Math.max(0, r[0]), Math.max(0, r[1]), Math.min(W, r[2]), Math.min(H, r[3])]), W, H);
    if (area > W * H * .45 && (!AF.async || forceSync)) { AF.st.patchFull++; AF.st.why = 'alan ' + Math.round(100 * area / (W * H)); return false; }
    if (area > W * H * .45) R = [[0, 0, W, H]];
    const hits = b => R.some(r => b[2] >= r[0] && b[0] <= r[2] && b[3] >= r[1] && b[1] <= r[3]);
    const list = []; for (const s of now) { const b = boxCss(s, W, H); if (b && hits(b)) list.push(s); }
    if (!forceSync && AF.async && list.length > AF.asyncMin) return patchAsync(n, e, R, list, W, H, now, t0, jp ? new Map([...pvMap, ...jp]) : pvMap);
    AF.lastR = R; AF.lastList = list; const ratio = inkRatioOf(e);
    // Kırpma (clip) kullanılmaz: kırpma açıkken ya da tuval boyutu farklıyken tuval aynı çizgiyi biraz farklı kenar
    // yumuşatmayla çiziyordu (1–11 belirgin piksel). Çizgiler, önbellekle aynı boyutta geçici bir tuvale kırpmasız çizilir;
    // yalnızca kutuların pikselleri kopyalanır. Böylece sonuç tam çizimle piksel piksel aynıdır.
    const D = devRects(R, ratio, e.c.width, e.c.height), t = tmpFull(e.c.width, e.c.height), tx = t.getContext('2d');
    tx.setTransform(ratio, 0, 0, ratio, 0, 0); paintStrokes(tx, list, W, H);
    const x = e.c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); 
    // kutular üst üste binebilir: tek seferde kopyalanır (tam piksel kutulu kırpma + tam piksel görüntü kopyası kesindir, kenar yumuşatma yok)
    x.beginPath(); for (const r of D) x.rect(r[0], r[1], r[2], r[3]); x.clip(); for (const r of D) x.clearRect(r[0], r[1], r[2], r[3]); x.drawImage(t, 0, 0);
    x.restore(); tmpDone();
    e.h = inkHash(n); e.len = now.length; e.t = performance.now(); snap(n); pend.delete(n);
    AF.rec(AF.st.patch, { ms: Math.round((performance.now() - t0) * 10) / 10, rects: R.length, strokes: list.length, area: Math.round(100 * area / (W * H)) });
    return true;
  }
  function unionArea(rs, W, H) { const G = 64, cw = W / G, rows = Math.max(1, Math.ceil(H / cw)), m = new Uint8Array(G * rows); let n = 0;
    for (const r of rs) { if (r[2] <= r[0] || r[3] <= r[1]) continue; const x0 = Math.max(0, Math.floor(r[0] / cw)), x1 = Math.min(G - 1, Math.floor((r[2] - 1e-6) / cw)), y0 = Math.max(0, Math.floor(r[1] / cw)), y1 = Math.min(rows - 1, Math.floor((r[3] - 1e-6) / cw));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * G + x; if (!m[k]) { m[k] = 1; n++; } } }
    return n * cw * cw; }
  function inkRatioOf(e) { if (e.__r) return e.__r; for (const i of [0, 1]) { const s = pageSize(i); const r = inkRatio(s); if (Math.round(s.width * r) === e.c.width) return (e.__r = r); } return dpr(); }
  // kement: değişmeden önceki kutular (ajandaStrokeTouched çağrısında eski kutu henüz önbellekte)
  AF.prevBox = new WeakMap();
  const origTouched = window.ajandaStrokeTouched;
  if (origTouched) window.ajandaStrokeTouched = function (arg) { try { const S = pageSize(0), W = Math.round(S.width), H = Math.round(S.height);
    for (const st of Array.isArray(arg) ? arg : [arg]) { if (!st || AF.prevBox.has(st)) continue; const c = boxCache.get(st); if (c) { const m = marginCss(st); AF.prevBox.set(st, [c.b[0] * W - m, c.b[1] * H - m, c.b[2] * W + m, c.b[3] * H + m]); } } } catch (_) {} return origTouched.apply(this, arguments); };
  AF.async = true; AF.asyncMin = +(window.__AFMIN || 400);   // bu sayıdan çok çizgi yeniden çizilecekse iş parçalara bölünür
  const pend = new Map();   // n → { gen }
  function patchAsync(n, e, R, list, W, H, now, t0, prev) {
    // eski görüntü ekranda kalır; yama kopyada parça parça yapılır, bitince yer değiştirilir ve sayfa çizilir
    const job = { gen: (pend.get(n)?.gen || 0) + 1, h: inkHash(n), prev }; pend.set(n, job);
    // kırpmasız: çizgiler boş, aynı boyutlu bir tuvale çizilir (bkz. patch); bitince ya tuval değiştirilir (tam sayfa) ya da kutular kopyalanır
    const ratio = inkRatioOf(e), c = document.createElement('canvas'); c.width = e.c.width; c.height = e.c.height; const x = c.getContext('2d');
    const D = devRects(R, ratio, c.width, c.height), whole = D.length === 1 && D[0][0] === 0 && D[0][1] === 0 && D[0][2] === c.width && D[0][3] === c.height;
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    (async () => {
      let k = 0, t = performance.now(), slices = 0;
      while (k < list.length) { paintStrokes(x, [list[k++]], W, H); if (performance.now() - t > 6 && k < list.length) { await new Promise(r => setTimeout(r, 0)); slices++; if (pend.get(n) !== job) { c.width = c.height = 0; return; } t = performance.now(); } }   // başka iş yerini aldı (kaydı o tutar)
      if (pend.get(n) !== job || inkHash(n) !== job.h || INKC.get(n) !== e || e.c.width !== c.width || e.c.height !== c.height) { c.width = c.height = 0; AF.st.slicedAbort++; if (pend.get(n) === job) { pend.delete(n); const i = n - current; if (INKC.get(n) === e && i >= 0 && i < 2 && !pages[i].hidden) drawInk(i, n); } return; }
      if (whole) { const old = e.c; e.c = c; c.__cached = true; old.width = old.height = 0; }
      else { const y = e.c.getContext('2d'); y.save(); y.setTransform(1, 0, 0, 1, 0, 0); y.beginPath(); for (const r of D) y.rect(r[0], r[1], r[2], r[3]); y.clip(); for (const r of D) y.clearRect(r[0], r[1], r[2], r[3]); y.drawImage(c, 0, 0); y.restore(); c.width = c.height = 0; }
      e.h = job.h; e.len = (strokes[n] || []).length; e.t = performance.now(); snap(n); pend.delete(n);
      AF.rec(AF.st.patch, { ms: Math.round(performance.now() - t0), async: true, slices, strokes: list.length });
      const i = n - current; if (i >= 0 && i < 2 && !pages[i].hidden) drawInk(i, n);
    })();
    return 'async';
  }
  const origRedraw = window.redrawHistoryPage;
  window.redrawHistoryPage = function (number, keepHD) {
    if (!AF.on) return origRedraw.apply(this, arguments);
    let r = false; try { r = patch(number); } catch (err) { console.warn('yama', err); } AF.prevBox = new WeakMap();
    if (r === 'async') { // sayfa yazı görüntüsü sonra gelecek; keskin katman/karo yolu yine çalışsın ama tam çizim yapılmasın
      if (hdState) { if (keepHD && hdInkOK()) scheduleTileRender(0); else { dropHD(); scheduleTileRender(450); } } return; }
    if (r === false) { noLayer++; try { return origRedraw.apply(this, arguments); } finally { noLayer--; } }
    return origRedraw.apply(this, arguments);
  };
  // P2: dilimli hazırlık
  const building = new Set();
  async function buildSliced(n, w, h) {
    if (building.has(n)) return; building.add(n); try { return await buildSliced0(n, w, h); } finally { building.delete(n); }
  }
  async function buildSliced0(n, w, h) {
    const a = strokes[n] || []; if (a.length < INKC_MIN) return;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const s = { width: w, height: h }, ratio = inkRatio(s), cw = Math.max(1, Math.round(w * ratio)), ch = Math.max(1, Math.round(h * ratio));
    if (inkcGet(n, cw, ch)) return;
    // sayfa işçisi açıksa (karo.js, ?sayfaisci=1) görüntü arka planda çizilir; olmazsa aşağıdaki dilimli yol
    if (window.TE && TE.pageInkOn && TE.pageInkOn()) {
      const t0 = performance.now(), list = a.slice(), h0 = inkHash(n); let bm = null;
      try { bm = await TE.pageInk(list, w, h, ratio, cw, ch); } catch (_) { bm = null; }
      if (bm) {
        if (inkHash(n) !== h0 || inkcGet(n, cw, ch)) { bm.close(); AF.st.slicedAbort++; return; }   // bu arada değişti ya da başka yoldan hazırlandı
        const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d', { alpha: true }).drawImage(bm, 0, 0); bm.close();
        inkcPut(n, c); snap(n); AF.rec(AF.st.sliced, { n, ms: Math.round(performance.now() - t0), worker: true }); return;
      }
    }
    const t0 = performance.now(), c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d', { alpha: true }); x.setTransform(ratio, 0, 0, ratio, 0, 0);
    const list = a.slice(), h0 = inkHash(n); let t = performance.now(), slices = 0;
    for (let k = 0; k < list.length;) {
      let j = k + 1; paintStrokes(x, [list[k]], w, h); k++;
      while (k < list.length && performance.now() - t < 6) { paintStrokes(x, [list[k]], w, h); k++; }
      if (k < list.length) { await new Promise(r => setTimeout(r, 0)); slices++; if (turning || pointers.size || inkHash(n) !== h0) { c.width = c.height = 0; AF.st.slicedAbort++; return; } t = performance.now(); }
    }
    if (inkHash(n) !== h0) { c.width = c.height = 0; return; }
    inkcPut(n, c); snap(n); AF.rec(AF.st.sliced, { n, ms: Math.round(performance.now() - t0), slices });
  }
  AF.buildSliced = buildSliced;
  AF.building = () => building.size;   // süren hazırlık sayısı (test/tanılama)
  AF.pending = () => pend.size;
  // aç/kapat (ölçüm kiti: aynı oturumda mevcut ve yamalı sistem sırayla ölçülür). Kapatınca bekleyen işler iptal edilir.
  AF.set = on => { AF.on = !!on; if (!on) { pend.clear(); SN.clear(); } else for (const i of [0, 1]) { const n = current + i, e = INKC.get(n); if (e && e.h === inkHash(n)) snap(n); } };
  // P3: komşu sayfaların yazı görüntüsü bellek dengelemesinde en son bırakılır (yeniden çizimi en pahalı görüntü)
  { const y = memCaches.find(c => c.name === 'yazi');
    if (y) { const near = k => k >= current - 2 && k <= current + 3; const free = k => inkcFree(k);
      const pin = k => false;   // komşular sabitlenmez: bütçe aşılırsa onlar da bırakılır (yalnızca sıralamada en sona kalırlar)
      y.oldest = () => { let best = Infinity; for (const [k, e] of INKC) if (free(k) && !pin(k)) { const t = (e.t || 0) + INKC_KEEP_MS + (AF.on && near(k) ? 6e4 : 0); if (t < best) best = t; } return best; };
      y.evict = () => { let bk = null, bt = Infinity; for (const [k, e] of INKC) if (free(k) && !pin(k)) { const t = (e.t || 0) + (AF.on && near(k) ? 6e4 : 0); if (t < bt) { bt = t; bk = k; } } if (bk != null) inkcDrop(bk); }; } }
  for (const i of [0, 1]) { const n = current + i, e = INKC.get(n); if (e && e.h === inkHash(n)) snap(n); }
  const origPrewarm = window.ajandaTurnPrewarm;
  let busy = false;
  window.ajandaTurnPrewarm = async function () {
    if (!AF.on) return origPrewarm && origPrewarm.apply(this, arguments);
    if (busy) return;   // hazırlık sürüyor: asıl (senkron) hazırlık ikinci kez başlatılmaz
    if (!busy && typeof pdf !== 'undefined' && pdf && !turning && zoom <= 1.01 && !pages[1].hidden) {
      busy = true;
      try {
        const R = pages[1].getBoundingClientRect(), jobs = [];
        for (const n of [current + 2, current + 3, current - 1, current - 2]) if (n >= 1 && n <= pdf.numPages) jobs.push(n);
        for (const n of jobs) { if (turning || zoom > 1.01) break; await buildSliced(n, R.width, R.height); }
      } finally { busy = false; }
    }
    return origPrewarm && origPrewarm.apply(this, arguments);
  };
  try { if (localStorage.getItem('efnotes-inkpatch') === '0') AF.set(false); } catch (_) {}
})();

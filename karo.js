/* EFnotes — hibrit karo motoru (karo.js). VARSAYILAN AÇIK: uygulamanın keskin katmanı (HD şerit sistemi) yerine geçer;
   HD yolu yedek olarak durur (?karo=0, güvenli kip). 256 px karolar, 32 px taşma payı, PDF ve yazı karoları ayrı, ortak LRU bütçesi, görünür karolar
   önce, dokunuşta bekleyen işler iptal (nesil sayacı), uzun yazı çizimleri dilimlenir.
   Kapatma: web sürümünde adrese ?karo=0 (yeniden açmak için ?karo=1) — tercih localStorage 'efnotes-karo' olarak saklanır.
   Çökme sertleştirmesi (crash-hardening):
   - PDF.js RenderTask saklanır; yakınlık seviyesi / sayfa / defter değişince ya da önden hazırlık işi bir hareketle bölününce iptal edilir.
   - Geçici bölge tuvali en çok cfg.maxRegionPx piksel ve cfg.maxRegionDim kenar; görünür alan tek dev tuvale çizilmez (parçalanır).
     Geçici tuvaller sayılır (tmpPix) ve iptal/hata dahil her durumda finally ile bırakılır. Aynı anda en çok bir PDF çizimi.
   - Yeni dokunuşta süren iş iptal edilir; hareket bitince aynı seviye/sayfadaki süren iş (programatik kaydırma) sürer ve sonucu
     geçerlidir (karolar dünya koordinatında). Aynı karo için aynı anda iki iş olmaz.
   - Yeni karo, eşi (PDF ↔ yazı) hazır olunca birlikte gösterilir; değişen yazı karosu yenisi gelene kadar eskisiyle kalır;
     yakınlık değişince eski seviyenin karoları yenileri tamamlanana kadar altta (ölçekli) kalır. Böylece görüntü boşalmaz/titremez.
   - Önden hazırlık yalnızca bellek rahatken; bütçe uygulamanın ortak bütçesinden pay alır (ajandaMemState).
   - Tuval bağlamı kaybolursa (GPU) karo atılıp yeniden çizilir; kapatınca (detach) uygulamanın HD sistemi eksiksiz geri gelir. */
(() => {
  if (window.TE) return;
  const TE = window.TE = {};
  let cfg = { T: 256, levels: 'exact', split: false, budgetMB: 64, frameMs: 8, pad: 32, bleed: 1, pdfMode: 'region', inkMode: 'auto', regionMin: 12, prefetch: 1, flushEach: true, flushMs: 25, flushHow: 'gid',
    maxRegionPx: 2048 * 2048, maxRegionDim: 4096, prefetchMemFrac: .7, keepOld: 'snap', workers: (() => { try { const q = /[?&]karoisci=(\d)/.exec(location.search); if (q) localStorage.setItem('efnotes-karo-isci', q[1]); const k = localStorage.getItem('efnotes-karo-isci'); if (k == null) return 4; const v = +k || 0; return v === 1 ? 3 : v; } catch (_) { return 0; } })(), derive: true, snapScale: .5, opaque: true, allBaseFrac: .75 };
  const tiles = new Map();   // anahtar → karo {k, kind, lv, tx, ty, c, t, vis, used, held, stale, dirty}
  let upd0 = 0, firstDone = false, visDone = false, visLeft = 0;
  let pix = 0, clock = 0, layer = null, on = false, view = null, queue = [], pumping = false, gen = 0;
  let job = null;   // süren bölge işi {keys, lv, cur, doc, pre, task, cancelled, idx}
  let tmpPix = 0, tmpPeak = 0, tmpN = 0;   // geçici (bölge) tuvalleri
  const st = TE.stats = { cancels: 0, taskCancels: 0, kept: 0, discarded: 0, errors: 0, ctxLost: 0, bandMs: [], sliceMs: [], prefetched: 0, firstMs: [], visMs: [], hit: 0, miss: 0, rendered: 0, evicted: 0, invalid: 0, appended: 0, eraseSep: 0, snaps: 0, ratioDrops: 0, wkJobs: 0, wkFail: 0, derived: 0, opaque: 0, snapMs: [], tileMs: [], pdfMs: [], inkMs: [], maxTask: 0, diffMs: [], idxMs: [] };
  const cap = (a, v) => { a.push(v); if (a.length > 200) a.splice(0, a.length - 200); };   // uzun kullanımda istatistik birikmesin
  TE.resetStats = () => { for (const k of Object.keys(st)) st[k] = Array.isArray(st[k]) ? [] : 0; tmpPeak = tmpPix; };
  TE.config = c => { if ('workers' in c && c.workers !== cfg.workers) { wkStop(); WK.dead = false; } Object.assign(cfg, c); TE.clear(); };
  TE.cfg = () => cfg;
  const q = () => hdRatioFor(book.parentElement.getBoundingClientRect());
  // ---- dünya koordinatı: kitap içi (dönüşümsüz) CSS px × seviye yakınlığı × cihaz oranı
  function geom() {
    const vr = book.parentElement.getBoundingClientRect(), br = book.getBoundingClientRect(), r = q();
    const pg = [0, 1].map(i => { if (pages[i].hidden) return null; const pr = pages[i].getBoundingClientRect(); return { i, n: current + i, bx: (pr.left - br.left) / zoom, by: (pr.top - br.top) / zoom, w: pr.width / zoom, h: pr.height / zoom, ps: pageSize(i) }; });
    return { vr, br, r, pg, ox: (br.left - vr.left) * r, oy: (br.top - vr.top) * r };
  }
  const levelFor = z => cfg.levels === 'quant' ? Math.pow(Math.SQRT2, Math.ceil(Math.log(z) / Math.log(Math.SQRT2) - 1e-9)) : z;
  const key = (kind, lv, tx, ty) => kind + '|' + lv.toFixed(5) + '|' + tx + '|' + ty + '|' + current;
  // ---- uzamsal dizin (sayfa başına 64×64 kova, çizgi sırası korunur)
  const IDX = new Map();   // n → {list, bins, boxes(Float32Array), revs}
  const G = 64;
  function margin(s, ps) { return (Math.max(.5, Number(s.width) || 3) * (s.erase ? 4 : 1) * 3 + 6); }
  function boxOf(s, ps) { const p = s.points; if (!p || !p.length) return null; const b = strokeBox(s, p), m = margin(s, ps); return [b[0] - m / ps.width, b[1] - m / ps.height, b[2] + m / ps.width, b[3] + m / ps.height]; }
  function buildIdx(n, ps) {
    const t0 = performance.now(), list = strokes[n] || [], bins = Array.from({ length: G * G }, () => []), boxes = new Array(list.length), revs = new Array(list.length);
    for (let k = 0; k < list.length; k++) { const s = list[k], b = boxOf(s, ps); boxes[k] = b; revs[k] = strokeRev.get(s) || 0; if (!b) continue;
      const x0 = Math.max(0, Math.floor(b[0] * G)), x1 = Math.min(G - 1, Math.floor(b[2] * G)), y0 = Math.max(0, Math.floor(b[1] * G)), y1 = Math.min(G - 1, Math.floor(b[3] * G));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) bins[y * G + x].push(k); }
    const e = { list: list.slice(), arr: list, bins, boxes, revs, stamp: new Uint32Array(list.length), sv: 0 };
    IDX.set(n, e); cap(st.idxMs, performance.now() - t0); return e;
  }
  // sona eklenen çizgiler dizine eklenir (yoğun sayfada her kalem darbesinde 20K çizgilik yeniden kurulum yok).
  // Dizin nesnesi yenilenir: süren işlerin sonucu (eski dizinle) geçersiz sayılır
  function idxAppend(n, ps, add) {
    const e = IDX.get(n), list = strokes[n] || []; if (!e) return;
    if (e.list.length + add.length !== list.length) { buildIdx(n, ps); return; }
    const t0 = performance.now(), base = e.list.length, stamp = new Uint32Array(list.length); stamp.set(e.stamp);
    for (let i = 0; i < add.length; i++) { const k = base + i, s = add[i], b = boxOf(s, ps); e.list.push(s); e.boxes[k] = b; e.revs[k] = strokeRev.get(s) || 0; if (!b) continue;
      const x0 = Math.max(0, Math.floor(b[0] * G)), x1 = Math.min(G - 1, Math.floor(b[2] * G)), y0 = Math.max(0, Math.floor(b[1] * G)), y1 = Math.min(G - 1, Math.floor(b[3] * G));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) e.bins[y * G + x].push(k); }
    IDX.set(n, { ...e, arr: list, stamp }); cap(st.idxMs, performance.now() - t0);
  }
  function query(e, x0, y0, x1, y1) {
    const out = [], bx0 = Math.max(0, Math.floor(x0 * G)), bx1 = Math.min(G - 1, Math.floor(x1 * G)), by0 = Math.max(0, Math.floor(y0 * G)), by1 = Math.min(G - 1, Math.floor(y1 * G));
    if (bx1 < bx0 || by1 < by0) return out; const sv = ++e.sv;
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) for (const k of e.bins[y * G + x]) { if (e.stamp[k] === sv) continue; e.stamp[k] = sv; const b = e.boxes[k]; if (b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1) out.push(k); }
    return out.sort((a, b) => a - b);
  }
  // Çizgi listesi değiştiyse kirli bölgeler (sayfa 0–1 koordinatında). Yalnızca sona ekleme ise 'append'.
  function diff(n, ps) {
    const e = IDX.get(n), list = strokes[n] || [];
    if (!e) { buildIdx(n, ps); return { all: true }; }
    const t0 = performance.now(), old = e.list; let i = 0; const L = Math.min(old.length, list.length);
    while (i < L && old[i] === list[i] && (strokeRev.get(list[i]) || 0) === e.revs[i]) i++;
    if (i === old.length && i === list.length) { cap(st.diffMs, performance.now() - t0); return null; }
    if (i === old.length) { const add = list.slice(i); cap(st.diffMs, performance.now() - t0); return { append: add }; }
    // genel değişiklik: eski ve yeni listede farklı olanların kutuları
    const so = new Set(old), sn = new Set(list), rects = [];
    for (let k = 0; k < old.length; k++) { const s = old[k]; if (!sn.has(s) || (strokeRev.get(s) || 0) !== e.revs[k]) { if (e.boxes[k]) rects.push(e.boxes[k]); } }
    for (const s of list) if (!so.has(s) || (sn.has(s) && false)) { const b = boxOf(s, ps); if (b) rects.push(b); }
    for (let k = 0; k < old.length; k++) { const s = old[k]; if (sn.has(s) && (strokeRev.get(s) || 0) !== e.revs[k]) { const b = boxOf(s, ps); if (b) rects.push(b); } }
    cap(st.diffMs, performance.now() - t0); buildIdx(n, ps);
    return { rects };
  }
  // ---- geçici tuvaller (sayılır; her yolda bırakılır)
  function tmpNew(w, h) { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); const c = document.createElement('canvas'); c.width = w; c.height = h; c.__tp = w * h; tmpPix += c.__tp; tmpN++; if (tmpPix > tmpPeak) tmpPeak = tmpPix; return c; }
  function tmpFree(c) { if (!c || !c.__tp) return; tmpPix -= c.__tp; tmpN--; c.__tp = 0; c.width = c.height = 0; }
  // ---- bellek: uygulamanın ortak bütçesi
  const memState = () => { try { return window.ajandaMemState ? window.ajandaMemState() : null; } catch (_) { return null; } };
  function memOK() { const s = memState(); if (!s) return true; return s.total + s.tmp + tmpPix < s.budget * cfg.prefetchMemFrac && s.budget >= s.base * .9; }
  // kritik bellek: yerel bellek darlığı (bütçe tabanın %75'inin altına indi) ya da ortak toplam bütçeyi %20 aştı
  function memCrit() { const s = memState(); if (!s) return false; return s.budget < s.base * .75 || s.total + s.tmp + tmpPix > s.budget * 1.2; }
  function budget(visPix) { let B = cfg.budgetMB * 1048576 / 4; const s = memState(); if (s) B = Math.min(B, Math.max(visPix * (memOK() ? 1.25 : 1), s.budget - (s.total - pix))); return B; }   // bellek darken pay yok: yalnızca görünenler
  // ---- karo önbelleği (LRU, ortak bütçe)
  function drawTile(x, t, dx, dy, S) { const b = t.b || 0; x.drawImage(t.c, b, b, t.c.width - 2 * b, t.c.height - 2 * b, dx, dy, S, S); }   // taşma payı hariç iç T×T
  function drop(k) { const t = tiles.get(k); if (!t) return; tiles.delete(k); pix -= t.c.width * t.c.height; t.c.width = t.c.height = 0; if (t.c.parentNode) t.c.remove(); }
  function visPixNow() { let p = 0; for (const t of tiles.values()) if (t.vis) p += t.c.width * t.c.height; return p; }
  // önce eski seviye (stale), sonra görünmeyen, en eskiden başlayarak; görünenler ve keep bırakılmaz
  function evict(keep) { const B = budget(visPixNow()); if (pix <= B) return; const arr = [...tiles.values()].sort((a, b) => (!!b.stale - !!a.stale) || (!!a.vis - !!b.vis) || (a.t - b.t)); const crit = memCrit(); if (crit && snap) { snapDrop(); st.evicted++; } for (const t of arr) { if (pix <= B) break; if (keep.has(t.k) || (t.vis && !t.stale) || (t.stale && !crit)) continue; drop(t.k); st.evicted++; } }
  function dropStale() { for (const t of [...tiles.values()]) if (t.stale) drop(t.k); snapDrop(); }
  // ---- eski seviye anlık görüntüsü (keepOld 'snap'): eski karolar görünür alan kadar TEK tuvale birleştirilir (tek katman),
  // yeni seviyenin görünen karoları tamamlanınca bırakılır
  let snap = null;   // { c, lv, X0, Y0, cur }
  function snapDrop() { if (!snap) return; pix -= snap.c.width * snap.c.height; snap.c.width = snap.c.height = 0; if (snap.c.parentNode) snap.c.remove(); snap = null; }
  function snapBuild(g, lv, olds) {
    const T = cfg.T, f = lv / zoom, vw = g.vr.width * g.r, vh = g.vr.height * g.r;
    const X0 = Math.floor((0 - g.ox) * f), Y0 = Math.floor((0 - g.oy) * f), W = Math.ceil(vw * f) + 1, H = Math.ceil(vh * f) + 1;
    const ss = Math.min(1, Math.max(.25, +cfg.snapScale || 1)), Wp = Math.ceil(W * ss), Hp = Math.ceil(H * ss);   // ara görüntü çözünürlüğü (bellek ve bileşim ss²)
    if (!(W > 0 && H > 0) || Wp * Hp > cfg.maxRegionPx * 1.25) { snapDrop(); return; }
    const t0 = performance.now(), c = document.createElement('canvas'); c.width = Wp; c.height = Hp; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.setTransform(Wp / W, 0, 0, Hp / H, 0, 0);
    if (snap && snap.cur === current) { const k = lv / snap.lv; x.drawImage(snap.c, snap.X0 * k - X0, snap.Y0 * k - Y0, snap.W * k, snap.H * k); }
    for (const t of olds) { const k = lv / t.lv, L = t.tx * T * k - X0, Tp = t.ty * T * k - Y0, S = T * k; if (L >= W || Tp >= H || L + S <= 0 || Tp + S <= 0) continue; drawTile(x, t, L, Tp, S); }
    snapDrop(); snap = { c, lv, X0, Y0, W, H, cur: current }; pix += Wp * Hp; st.snaps++; cap(st.snapMs, performance.now() - t0);
    const sc = 1 / (lv * g.r); c.style.cssText = `position:absolute;left:0;top:0;width:${Wp}px;height:${Hp}px;transform:translate(${X0 * sc}px,${Y0 * sc}px) scale(${W * sc / Wp},${H * sc / Hp});transform-origin:0 0;pointer-events:none;z-index:3`;
    c.addEventListener('contextlost', () => snapDrop()); layer.appendChild(c);
  }
  TE.snap = () => snap ? { w: snap.c.width, h: snap.c.height, lv: snap.lv } : null;
  TE.clear = () => { snapDrop(); cancelJob(); for (const k of [...tiles.keys()]) drop(k); IDX.clear(); queue = []; if (typeof OBJ !== 'undefined') { OBJ.clear(); objReloads.clear(); } };
  TE.pix = () => pix; TE.count = () => tiles.size; TE.gen = () => gen; TE.on = () => on;
  function cancelJob() { if (!job) return; job.cancelled = true; if (job.task) { try { job.task.cancel(); } catch (_) {} st.taskCancels++; } }
  // ---- karo çizimi: dünya bölgesi (X0,Y0, Wc×Hc cihaz px) → geçici tuval (iptalde null; tuval finally ile bırakılır)
  async function renderRegion(t, j, tx0, ty0, Wc, Hc) {
    const g = view.g, lv = t.lv, f = lv / zoom, c = tmpNew(Wc, Hc), ctx = c.getContext('2d'), vr = g.vr; let ok = false;
    try {
      for (const p of g.pg) { if (!p) continue;
        const px0 = p.bx * lv * g.r - tx0, py0 = p.by * lv * g.r - ty0, pw = p.w * lv * g.r, ph = p.h * lv * g.r;
        if (px0 >= Wc || py0 >= Hc || px0 + pw <= 0 || py0 + ph <= 0) continue;
        if (t.kind !== 'ink') {
          const page = await pdf.getPage(p.n); if (j.cancelled) return null;
          const t1 = performance.now(), gm = hdPageGeom(p.i, vr, g.r, 0, 0); if (!gm) continue;
          // sayfa konumu (hdPageGeom) canlı okunur; kitap kökeni de aynı anda canlı okunmalı: iş sürerken kaydırılırsa
          // (momentum) işin başındaki köken PDF'i kaydırılan miktar kadar kaydırıyordu
          const brL = book.getBoundingClientRect(), oxL = (brL.left - vr.left) * g.r, oyL = (brL.top - vr.top) * g.r;
          const X = v => (v - oxL) * f - tx0, Y = v => (v - oyL) * f - ty0;
          const w = gm.w * f, h = gm.h * f, vp = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width });
          ctx.save(); ctx.beginPath(); ctx.rect(X(gm.c[0]), Y(gm.c[1]), gm.c[2] * f, gm.c[3] * f); ctx.clip();
          const task = page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, h / Math.max(1, vp.height), X(gm.x), Y(gm.y)] }); j.task = task;
          try { await task.promise; } catch (e) { if (e && e.name === 'RenderingCancelledException') return null; throw e; } finally { j.task = null; ctx.restore(); }
          (j.op || (j.op = [])).push([X(gm.c[0]), Y(gm.c[1]), X(gm.c[0]) + gm.c[2] * f, Y(gm.c[1]) + gm.c[3] * f]);   // pdf.js kırpma içini beyaza boyar: burası opak
          cap(st.pdfMs, performance.now() - t1); if (j.cancelled) return null;
        }
      }
      ok = true; return c;
    } finally { if (!ok) tmpFree(c); }
  }

  const FL = document.createElement('canvas'); FL.width = FL.height = 1; const FLX = FL.getContext('2d');
  const yieldF = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });   // olay döngüsüne hemen dön (kare/girdi araya girer), kare beklenmez
  let sliceN = 40;   // dilim başına çizgi (uyarlanır). Not: bir dilim (senkron çizim) yarıda kesilemez; iptal dilim sonunda görülür
  // dst verilirse yazı o tuvalin üstüne çizilir (birleşik karo; dst'yi çağıran bırakır)
  async function inkBand(row, j, X0, Y0, Wc, Hc, dst) {
    const g = view.g, lv = row[0].lv, own = !dst, c = dst || tmpNew(Wc, Hc), ctx = c.getContext('2d'); let recAcc = 0, ok = false;
    try {
      for (const p of g.pg) { if (!p) continue;
        const px0 = p.bx * lv * g.r - X0, py0 = p.by * lv * g.r - Y0, pw = p.w * lv * g.r, ph = p.h * lv * g.r;
        if (px0 >= Wc || py0 >= Hc || px0 + pw <= 0 || py0 + ph <= 0) continue;
        const e = IDX.get(p.n) || buildIdx(p.n, p.ps), ids = query(e, -px0 / pw, -py0 / ph, (Wc - px0) / pw, (Hc - py0) / ph), list = ids.map(i => e.arr[i]); j.idx.set(p.n, e);
        ctx.save(); ctx.beginPath(); ctx.rect(px0, py0, pw, ph); ctx.clip(); ctx.translate(px0, py0); ctx.scale(pw / p.ps.width, ph / p.ps.height);
        try {
          for (let k = 0; k < list.length;) {
            const t1 = performance.now(), end = Math.min(list.length, k + sliceN);
            paintStrokes(ctx, list.slice(k, end), p.ps.width, p.ps.height); k = end;
            recAcc += performance.now() - t1;
            if (cfg.flushEach && recAcc >= cfg.flushMs) { recAcc = 0; if (cfg.flushHow === 'gid') ctx.getImageData(0, 0, 1, 1); else FLX.drawImage(c, 0, 0, 1, 1, 0, 0, 1, 1); }   // biriken çizimler şimdi rasterlansın
            const dt = performance.now() - t1; cap(st.sliceMs, dt);
            sliceN = Math.max(4, Math.min(400, Math.round(sliceN * Math.min(2, Math.max(.5, cfg.frameMs / Math.max(.5, dt))))));
            if (k < list.length || performance.now() - pumpT0 > cfg.frameMs) { await yieldF(); pumpT0 = performance.now(); if (j.cancelled || !on) return null; }
          }
        } finally { ctx.restore(); }
      }
      ok = true; return c;
    } finally { if (!ok && own) tmpFree(c); }
  }
  // bölgede yazı var mı / silgi var mı (yalnızca dizin sorgusu, çizim yok)
  function regionInk(lv, X0, Y0, Wc, Hc) {
    const g = view.g; let any = false, er = false;
    for (const p of g.pg) { if (!p) continue;
      const px0 = p.bx * lv * g.r - X0, py0 = p.by * lv * g.r - Y0, pw = p.w * lv * g.r, ph = p.h * lv * g.r;
      if (px0 >= Wc || py0 >= Hc || px0 + pw <= 0 || py0 + ph <= 0) continue;
      const e = IDX.get(p.n) || buildIdx(p.n, p.ps), ids = query(e, -px0 / pw, -py0 / ph, (Wc - px0) / pw, (Hc - py0) / ph);
      if (ids.length) any = true; for (const i of ids) if (e.arr[i].erase) { er = true; break; } if (er) break; }
    return { any, er };
  }
  // birleşik karo (kind 'all'): konum başına tek tuval = tek GPU katmanı. PDF bölgeye çizilir; yazı silgisizse doğrudan üstüne,
  // silgi varsa ayrı geçici tuvalde çizilip üstüne bindirilir (silgi PDF'i silmez)
  // ---- yazı işçileri (arka plan iş parçacıkları): yazı katmanı OffscreenCanvas'ta, ana iş parçacığı dışında çizilir.
  // İşçiye uygulamanın KENDİ çizim işlevlerinin kaynağı verilir (kod kopyası yok, çizim aynı). Çizgiler bir kez, sıkıştırılmış
  // (Float32Array) gönderilir; sonra yalnızca yeni/değişen çizgiler. Herhangi bir hata → kalıcı olarak ana iş parçacığı yoluna dönülür.
  const WK = { tried: false, ok: false, list: [], id: new WeakMap(), pack: new WeakMap(), nextId: 1, jid: 0, wait: new Map() };
  function wkMain() {   // işçi içinde çalışır
    const S = new Map(), cancelled = new Set();
    const unpack = m => { const a = m.p, pts = new Array(a.length / 3); for (let i = 0, k = 0; k < a.length; i++, k += 3) { const q = { x: a[k], y: a[k + 1] }; if (a[k + 2] === a[k + 2]) q.pr = a[k + 2]; pts[i] = q; } return Object.assign({}, m.m, { points: pts }); };
    const yieldW = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
    onmessage = async ev => { const m = ev.data;
      if (m.t === 'put') { for (const [id, v] of m.s) S.set(id, v); return; }
      if (m.t === 'clear') { S.clear(); return; }
      if (m.t === 'cancel') { cancelled.add(m.jid); return; }
      if (m.t !== 'job') return;
      try {
        const c = new OffscreenCanvas(m.W, m.H), ctx = c.getContext('2d'); let t = performance.now();
        for (const op of m.ops) {
          ctx.save(); if (!op.noclip) { ctx.beginPath(); ctx.rect(op.px0, op.py0, op.pw, op.ph); ctx.clip(); } ctx.translate(op.px0, op.py0); ctx.scale(op.pw / op.w, op.ph / op.h);
          try {
            for (let k = 0; k < op.ids.length;) { const list = [], end = Math.min(op.ids.length, k + 200);
              for (; k < end; k++) { const v = S.get(op.ids[k]); if (!v) throw new Error('eksik çizgi ' + op.ids[k]); list.push(unpack(v)); }
              paintStrokes(ctx, list, op.w, op.h);
              if (performance.now() - t > 30) { await yieldW(); t = performance.now(); if (cancelled.has(m.jid)) { cancelled.delete(m.jid); postMessage({ t: 'done', jid: m.jid, cancelled: true }); return; } }
            }
          } finally { ctx.restore(); }
        }
        const bm = c.transferToImageBitmap(); postMessage({ t: 'done', jid: m.jid, bm }, [bm]);
      } catch (e) { postMessage({ t: 'done', jid: m.jid, err: String(e && e.message || e) }); }
    };
  }
  let wkUrl = null;
  function wkURL() { if (wkUrl) return wkUrl;
    const fns = [isRoundPen, pressF, newSegState, nextSegs, tailSeg, drawSegs, paintRoundStroke, tmpInkRelease, paintStrokes, tipSegment, tipPolyAdder, paintTipStroke].map(f => f.toString()).join('\n');
    return (wkUrl = URL.createObjectURL(new Blob(['const tmpInk=new OffscreenCanvas(1,1);let tmpInkT=0;const TMP_M=64;\n' + fns + '\n(' + wkMain.toString() + ')();'], { type: 'text/javascript' }))); }
  function wkFail(why) { WK.dead = true; if (WK.ok) console.warn('karo: yazı işçileri kapatıldı, ana iş parçacığında çiziliyor —', why); st.wkFail++; WK.ok = false; for (const x of WK.list) { try { x.w.terminate(); } catch (_) {} } WK.list = []; for (const [, f] of WK.wait) f({ err: 'kapandı' }); WK.wait.clear(); }
  function wkInit() {
    if (WK.dead) return false;   // bir kez arızalanan işçiler bu oturumda yeniden kurulmaz (TE.config({workers}) ile elle açılabilir)
    if (WK.tried) return WK.ok; WK.tried = true;
    try {
      const n = Math.max(1, Math.min(cfg.workers | 0, (navigator.hardwareConcurrency || 2) - 1));
      if (!(cfg.workers > 0) || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !OffscreenCanvas.prototype.transferToImageBitmap) return false;
      const url = wkURL();
      for (let i = 0; i < n; i++) { const w = new Worker(url); w.onmessage = e => { const f = WK.wait.get(e.data.jid); if (f) { WK.wait.delete(e.data.jid); f(e.data); } }; w.onerror = e => wkFail(e.message || 'işçi hatası'); WK.list.push({ w, sent: new Map(), cur: null }); }
      WK.ok = true;
    } catch (e) { wkFail(e && e.message || e); }
    return WK.ok;
  }
  TE.wk = () => ({ on: WK.ok, dead: !!WK.dead, n: WK.list.length, jobs: st.wkJobs, fail: st.wkFail });
  // yalnızca test: işçi deposunu ana iş parçacığıyla uyumsuz bırakır (sonraki işte işçi 'eksik çizgi' hatası verir → eski yola dönüş)
  TE._wkBreak = () => { WK.breakNext = true; };
  function wkStop() { for (const x of WK.list) { try { x.w.terminate(); } catch (_) {} } for (const [, f] of WK.wait) f({ cancelled: true }); WK.wait.clear(); WK.list = []; WK.tried = WK.ok = false; }
  // paket geçerliliği: sürüm + nokta dizisi + öznitelikler (silgi 'cut', renk…) + uç/orta noktalar. Silgi ve kement çizgiyi
  // yerinde değiştirebiliyor (sürüm artmadan); yalnızca sürüme bakılınca işçi eski kopyayı çiziyordu (uygulamanın inkHash denetimiyle aynı).
  const wkSig = s => { const p = s.points, n = p.length; let g = strokeSig(s); if (n) { const a = p[0], q = p[n >> 1], z = p[n - 1]; g += '|' + a.x + ',' + a.y + ',' + a.pr + ',' + q.x + ',' + q.y + ',' + q.pr + ',' + z.x + ',' + z.y + ',' + z.pr; } return g; };
  function wkPack(s) { const rv = strokeRev.get(s) || 0, pts = s.points, sg = wkSig(s); let c = WK.pack.get(s); if (c && c.rv === rv && c.n === pts.length && c.pts === pts && c.sg === sg) return c;
    const a = new Float32Array(pts.length * 3); for (let i = 0, k = 0; i < pts.length; i++, k += 3) { const q = pts[i]; a[k] = q.x; a[k + 1] = q.y; a[k + 2] = q.pr == null ? NaN : q.pr; }
    const m = {}; for (const key in s) { if (key === 'points') continue; const v = s[key]; if (v == null || typeof v !== 'object' && typeof v !== 'function') m[key] = v; }
    c = { rv, n: pts.length, pts, sg, v: { m, p: a } }; WK.pack.set(s, c); return c; }
  const wkId = s => { let id = WK.id.get(s); if (!id) { id = WK.nextId++; WK.id.set(s, id); } return id; };
  // işçinin deposunu sayfaya göre tutar (sayfa/defter değişince temizlenir); eksik ve değişen çizgileri gönderir
  function wkSync(x, lists) {
    const key = current + '|' + (pdf && pdf.fingerprints && pdf.fingerprints[0] || ''), put = [];
    let tot = 0; for (const n of [current, current + 1]) tot += (strokes[n] || []).length;
    // sayfa/defter değişti ya da silinen çizgiler birikti: depo baştan
    if (x.cur !== key || x.sent.size > tot * 2 + 2000) { x.w.postMessage({ t: 'clear' }); x.sent.clear(); x.cur = key; }
    for (const list of lists) for (const s of list) { const id = wkId(s), c = wkPack(s); if (x.sent.get(id) !== c) { put.push([id, c.v]); x.sent.set(id, c); } }
    if (put.length) x.w.postMessage({ t: 'put', s: put });
    if (WK.breakNext) { WK.breakNext = false; x.w.postMessage({ t: 'clear' }); }   // yalnızca test (TE._wkBreak)
  }
  // ---- sayfa işçisi: sayfa çevirme hazırlığında komşu sayfaların TAM yazı görüntüsü (yazı önbelleği INKC) arka planda çizilir.
  // Ana iş parçacığının dilimli hazırlığı (inkpatch buildSliced) dolu sayfada saniyeler sürüp parmak değince ya da çevirmede
  // yarıda kalıyordu; işçi bunu paralel ve kesintisiz yapar. Varsayılan açık: ?sayfaisci=0 kapatır (localStorage 'efnotes-sayfa-isci').
  // Herhangi bir hata → bu oturumda kalıcı olarak dilimli hazırlığa dönülür (null döner).
  const PW = { tried: false, ok: false, dead: false, list: [], wait: new Map(), jid: 0, rr: 0, want: (() => { try { const q = /[?&]sayfaisci=([01])/.exec(location.search); if (q) localStorage.setItem('efnotes-sayfa-isci', q[1]); return localStorage.getItem('efnotes-sayfa-isci') !== '0'; } catch (_) { return false; } })() };
  function pwFail(why) { if (PW.ok) console.warn('sayfa işçisi kapatıldı, ana iş parçacığında hazırlanıyor —', why); PW.dead = true; PW.ok = false; st.pwFail = (st.pwFail || 0) + 1; for (const x of PW.list) { try { x.w.terminate(); } catch (_) {} } PW.list = []; for (const [, f] of PW.wait) f({ err: 'kapandı' }); PW.wait.clear(); }
  function pwInit() {
    if (PW.dead || !PW.want) return false; if (PW.tried) return PW.ok; PW.tried = true;
    try {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !OffscreenCanvas.prototype.transferToImageBitmap) return false;
      const n = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 2)), url = wkURL();
      for (let i = 0; i < n; i++) { const w = new Worker(url); w.onmessage = e => { const f = PW.wait.get(e.data.jid); if (f) { PW.wait.delete(e.data.jid); f(e.data); } }; w.onerror = e => pwFail(e.message || 'işçi hatası'); PW.list.push({ w, sent: new Map(), busy: 0 }); }
      PW.ok = true;
    } catch (e) { pwFail(e && e.message || e); }
    return PW.ok;
  }
  const pwYield = () => new Promise(r => setTimeout(r, 0));
  // işçi deposu: çizgiler bir kez gönderilir (2000'lik parçalar, aralarda ana iş parçacığı serbest); yakın sayfalarda olmayanlar birikince depo baştan
  async function pwSync(x, list) {
    let near = 0; for (let n = current - 2; n <= current + 3; n++) near += (strokes[n] || []).length;
    if (x.busy === 1 && x.sent.size > near * 1.5 + 4000) { x.w.postMessage({ t: 'clear' }); x.sent.clear(); }
    let put = [], t = performance.now();
    for (const s of list) { const id = wkId(s), c = wkPack(s); if (x.sent.get(id) !== c) { put.push([id, c.v]); x.sent.set(id, c); }
      if (put.length >= 2000 || performance.now() - t > 8) { if (put.length) x.w.postMessage({ t: 'put', s: put }); put = []; await pwYield(); t = performance.now(); } }
    if (put.length) x.w.postMessage({ t: 'put', s: put });
    if (PW.breakNext) { PW.breakNext = false; x.w.postMessage({ t: 'clear' }); }   // yalnızca test (TE._pwBreak)
  }
  TE._pwBreak = () => { PW.breakNext = true; };
  TE.pageInkOn = () => PW.want && !PW.dead;
  TE.pw = () => ({ want: PW.want, on: PW.ok, dead: PW.dead, n: PW.list.length, jobs: st.pwJobs || 0, fail: st.pwFail || 0 });
  TE.pwConfig = on => { PW.want = !!on; for (const x of PW.list) { try { x.w.terminate(); } catch (_) {} } PW.list = []; PW.tried = PW.ok = false; PW.dead = false; };
  // list: sayfanın çizgileri (sırası korunur); w×h css boyutu, ratio ölçek, cw×ch tuval. Sonuç ImageBitmap (çağıran kapatır) ya da null.
  TE.pageInk = async (list, w, h, ratio, cw, ch) => {
    if (!pwInit()) return null;
    const x = PW.list.reduce((a, b) => b.busy < a.busy ? b : a); x.busy++;
    try {
      await pwSync(x, list); if (!PW.ok) return null;
      const jid = ++PW.jid, ids = list.map(s => WK.id.get(s));
      const r = await new Promise(res => { PW.wait.set(jid, res); x.w.postMessage({ t: 'job', jid, W: cw, H: ch, ops: [{ px0: 0, py0: 0, pw: w * ratio, ph: h * ratio, w, h, ids, noclip: true }] }); });
      if (r.err) { pwFail(r.err); return null; }
      st.pwJobs = (st.pwJobs || 0) + 1; return r.bm || null;
    } finally { x.busy--; }
  };
  // birleşik bölgenin yazısı: şeritlere bölünüp işçilere dağıtılır, sonuçlar PDF tabanının üstüne bindirilir.
  // true: tamam, null: iptal, dizi: işçi arızası — tabana henüz bindirilmemiş şeritler [y, h] (ana iş parçacığı yalnızca bunları çizer)
  async function inkWorkers(grp, j, X0, Y0, Wc, Hc, base, er) {
    const g = view.g, lv = grp[0].lv, N = WK.list.length; if (!N) return false;
    const room = Math.max(Wc * 64, cfg.maxRegionPx - Wc * Hc), hs = Math.max(64, Math.min(Hc, Math.floor(room / N / Wc)));   // işçi başına şerit: geçici toplam ≤ maxRegionPx
    const strips = []; for (let y = 0; y < Hc; y += hs) strips.push([y, Math.min(hs, Hc - y)]); const done = strips.map(() => false);
    const x = base.getContext('2d'), t1 = performance.now(); let si = 0, fail = false, cancel = false;
    const runOne = async wi => {
      const w = WK.list[wi];
      while (si < strips.length && !fail && !cancel) {
        const sk = si++, [y, h] = strips[sk], ops = [], lists = [];
        for (const p of g.pg) { if (!p) continue;
          const px0 = p.bx * lv * g.r - X0, py0 = p.by * lv * g.r - Y0 - y, pw = p.w * lv * g.r, ph = p.h * lv * g.r;
          if (px0 >= Wc || py0 >= h || px0 + pw <= 0 || py0 + ph <= 0) continue;
          const e = IDX.get(p.n) || buildIdx(p.n, p.ps), ids = query(e, -px0 / pw, -py0 / ph, (Wc - px0) / pw, (h - py0) / ph); j.idx.set(p.n, e); if (!ids.length) continue;
          const list = ids.map(i => e.arr[i]); lists.push(list); ops.push({ px0, py0, pw, ph, w: p.ps.width, h: p.ps.height, ids: list.map(wkId) });
        }
        if (!ops.length) { done[sk] = true; continue; }
        wkSync(w, lists); const tp = Wc * h; tmpPix += tp; if (tmpPix > tmpPeak) tmpPeak = tmpPix;   // işçideki tuval de geçici bellek sayılır
        let r; try { const msg = { t: 'job', W: Wc, H: h, ops, jid: ++WK.jid }, pr = new Promise(res => WK.wait.set(msg.jid, res)); w.w.postMessage(msg); let sentC = false; const iv = setInterval(() => { if (j.cancelled && !sentC) { sentC = true; w.w.postMessage({ t: 'cancel', jid: msg.jid }); } }, 30); try { r = await pr; } finally { clearInterval(iv); } }
        finally { tmpPix -= tp; }
        if (r.cancelled || j.cancelled) { if (r.bm) r.bm.close(); cancel = true; break; }
        if (r.err || !r.bm) { fail = true; wkFail(r.err || 'sonuç yok'); break; }
        try { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(r.bm, 0, y); x.restore(); done[sk] = true; } finally { r.bm.close(); }   // yazı şeridi PDF tabanının üstüne
      }
    };
    await Promise.all(WK.list.map((_, i) => runOne(i)));
    cap(st.inkMs, performance.now() - t1); st.wkJobs++;
    if (cancel || j.cancelled) return null; return fail ? strips.filter((_, i) => !done[i]) : true;
  }
  // ---- nesneler (sticker, fotoğraf, metin, şekil): birleşik karoda PDF'in üstüne, yazının altına çizilir (uygulamanın sayfa
  // birleştirmesi ve HD katmanıyla aynı sıra). Seçili nesne karoya çizilmez; kendi öğesiyle karoların üstünde görünür (te-on).
  // Değişiklik: nesne kutuları + imzaları karşılaştırılır, yalnızca değişen nesnenin karoları yenilenir. Resim henüz yüklenmediyse
  // yüklenince o sayfadaki resimlerin karoları yenilenir.
  const OBJ = new Map(), objForce = new Set(), objWaiting = new Set(), objReloads = new Map();
  const objSel = () => { try { return window.studioSelectedId ? window.studioSelectedId() : null; } catch (_) { return null; } };
  function objState(n) { const sel = objSel(), m = new Map(); try { if (window.studioObjBoxes) for (const o of window.studioObjBoxes(n)) m.set(o.id, { sig: o.sig + (o.id === sel ? '*' : ''), b: o.b, img: o.img }); } catch (_) {} return m; }
  const objKey = () => { let k = String(objSel()); for (const n of [current, current + 1]) { try { k += '#' + (window.studioPageSig ? window.studioPageSig(n) : ''); } catch (_) {} } return k; };
  function objDiff(n) {
    const now = objState(n), old = OBJ.get(n); OBJ.set(n, now); const rects = [];
    if (old) { for (const [id, o] of old) { const q = now.get(id); if (!q || q.sig !== o.sig) { rects.push(o.b); if (q) rects.push(q.b); } } for (const [id, q] of now) if (!old.has(id)) rects.push(q.b); }
    if (objForce.has(n)) { objForce.delete(n); for (const q of now.values()) if (q.img) rects.push(q.b); }
    return rects.length ? rects : null;
  }
  function objWait(n, pend) {
    if (objWaiting.has(n) || (objReloads.get(n) || 0) >= 4) return; objWaiting.add(n); let left = pend.length;
    for (const im of pend) im.addEventListener('load', () => { if (--left > 0) return; objWaiting.delete(n); objReloads.set(n, (objReloads.get(n) || 0) + 1); objForce.add(n); st.objReload = (st.objReload || 0) + 1; if (on) window.scheduleTileRender(30); });
  }
  function paintObjs(c, lv, X0, Y0, Wc, Hc) {
    if (!window.studioPaintObjects || !window.studioPageHasObjects) return;
    const g = view.g, sel = objSel(), x = c.getContext('2d');
    for (const p of g.pg) { if (!p) continue; let has = false; try { has = window.studioPageHasObjects(p.n); } catch (_) {} if (!has) continue;
      const px0 = p.bx * lv * g.r - X0, py0 = p.by * lv * g.r - Y0, pw = p.w * lv * g.r, ph = p.h * lv * g.r;
      if (px0 >= Wc || py0 >= Hc || px0 + pw <= 0 || py0 + ph <= 0) continue;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.beginPath(); x.rect(px0, py0, pw, ph); x.clip(); x.translate(px0, py0); x.scale(pw / p.ps.width, ph / p.ps.height);
      try { window.studioPaintObjects(x, p.n, p.ps.width, p.ps.height, sel); st.objPaint = (st.objPaint || 0) + 1; } catch (e) { st.objErr = (st.objErr || 0) + 1; } finally { x.restore(); }
      try { const pend = window.studioPendingImages ? window.studioPendingImages(p.n, p.ps.width, p.ps.height, pw / p.ps.width) : []; if (pend && pend.length) objWait(p.n, pend); } catch (_) {}
    }
  }
  TE.objStats = () => ({ paint: st.objPaint || 0, err: st.objErr || 0, reload: st.objReload || 0, waiting: objWaiting.size });
  // tanı (diag.js): ana iş parçacığında uzun süren karo adımları adıyla kaydedilir (takılma günlüğünde görünür)
  const dg = (name, t0) => { const d = performance.now() - t0; if (d >= 80 && window.ajDiag) window.ajDiag.slow(name, d); };
  async function allRegion(grp, j, X0, Y0, Wc, Hc) {
    const lv = grp[0].lv, base = await renderRegion({ kind: 'pdf', lv }, j, X0, Y0, Wc, Hc); if (!base) return null; let ok = false;
    try {
      let t0 = performance.now(); paintObjs(base, lv, X0, Y0, Wc, Hc);   // nesneler PDF'in üstüne, yazının altına
      dg('karo-nesne', t0); t0 = performance.now();
      const r = regionInk(lv, X0, Y0, Wc, Hc); dg('karo-yazı-dizin', t0);
      if (r.any && wkInit()) { const w = await inkWorkers(grp, j, X0, Y0, Wc, Hc, base, r.er); if (w === null) return null;
        if (w !== true) {   // işçi arızası: kalan şeritler ana iş parçacığında ayrı katmanda çizilip bindirilir (bindirilmiş şeritler ikinci kez çizilmez)
          const x = base.getContext('2d');
          for (const [y, h] of w) { const ic = await inkBand(grp, j, X0, Y0 + y, Wc, h); if (!ic) return null;
            try { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(ic, 0, y); x.restore(); } finally { tmpFree(ic); } } }
        ok = true; return base; }
      if (r.any && !r.er) { if (!await inkBand(grp, j, X0, Y0, Wc, Hc, base)) return null; }
      else if (r.any) { st.eraseSep++;   // yazı katmanı şeritler halinde (geçici piksel toplamı cfg.maxRegionPx'i aşmaz)
        const hs = Math.max(64, Math.min(Hc, Math.floor((cfg.maxRegionPx - Wc * Hc) / Wc))), x = base.getContext('2d');
        for (let y = 0; y < Hc; y += hs) { const h = Math.min(hs, Hc - y), ic = await inkBand(grp, j, X0, Y0 + y, Wc, h); if (!ic) return null;
          try { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(ic, 0, y); x.restore(); } finally { tmpFree(ic); } } }
      ok = true; return base;
    } finally { if (!ok) tmpFree(base); }
  }
  let pumpT0 = 0;
  // ---- yerleşim: karo canvas'ları kitabın içinde (kitap dönüşümüyle birlikte hareket eder, hareket sırasında JS yok)
  // ekran pikseli hizası: karo kenarları tam cihaz pikseline oturtulur. Karo adımı (T·dpr/oran) çoğu zaman kesirli; kesirli kenarı
  // bileşici yarı saydam (kenar yumuşatma) çizer ve iki karo arasında arka plan ince bir çizgi olarak görünür (iPhone DPR 3'te ızgara)
  let pxO = null;   // { x, y, k }: kitap kökeninin cihaz pikseli konumu ve kitap CSS px başına cihaz pikseli
  function pxOrigin() { const br = book.getBoundingClientRect(), d = window.devicePixelRatio || 1; return { x: br.left * d, y: br.top * d, k: zoom * d }; }
  function place(t) {
    const T = cfg.T, g = view.g, s = 1 / (t.lv * g.r);   // dünya px → kitap içi CSS px
    const c = t.c; // boyut tam sayı (T px), ölçek dönüşümde: kesirli CSS boyutu bazı tarayıcılarda (Safari) piksele yuvarlanıp karo içeriğini ölçekliyordu
    const o = pxO || (pxO = pxOrigin()), e = v => (Math.round(o.x + v * o.k) - o.x) / o.k, f = v => (Math.round(o.y + v * o.k) - o.y) / o.k;
    const L = e(t.tx * T * s), R = e((t.tx + 1) * T * s), U = f(t.ty * T * s), D = f((t.ty + 1) * T * s), sx = (R - L) / T, sy = (D - U) / T, b = t.b || 0;
    c.style.cssText = `position:absolute;left:0;top:0;width:${T + 2 * b}px;height:${T + 2 * b}px;transform:translate(${L - b * sx}px,${U - b * sy}px) scale(${sx},${sy});transform-origin:0 0;pointer-events:none;z-index:${(t.kind === 'ink' ? 6 : 5) - (t.stale ? 2 : 0)}`;
    if (c.parentNode !== layer) layer.appendChild(c);
  }
  // kitap kökeni ya da yakınlık değiştiyse görünen karolar yeniden hizalanır (yalnızca stil yazımı)
  function realign() { const o = pxOrigin(); if (pxO && Math.abs(o.x - pxO.x) < 1e-3 && Math.abs(o.y - pxO.y) < 1e-3 && Math.abs(o.k - pxO.k) < 1e-9) return; pxO = o; for (const t of tiles.values()) if (t.c.parentNode === layer) place(t); }
  const partnerKey = k => k.startsWith('pdf|') ? 'ink' + k.slice(3) : k.startsWith('ink|') ? 'pdf' + k.slice(3) : null;
  function show(t) { t.held = false; place(t); t.c.style.display = ''; }
  // PDF ve yazı karosu birlikte görünür (yalnızca PDF: sayfanın düşük çözünürlüklü yazısı örtülür; yalnızca yazı: çift yazı görünür)
  function commit(t) {
    const pk = partnerKey(t.k); if (!pk) { show(t); return; }
    const q = tiles.get(pk); if (q && !q.stale) { show(t); if (q.held) show(q); } else { t.held = true; t.c.style.display = 'none'; }
  }
  function onLost(e) { const c = e.target; for (const t of tiles.values()) if (t.c === c) { st.ctxLost++; drop(t.k); break; } if (on) window.scheduleTileRender(120); }
  let panDir = [0, 0], panLast = null;
  function need() {
    // görünen karolar (geçerli yakınlık seviyesinde)
    const g = geom(), lv = levelFor(zoom), T = cfg.T, vw = g.vr.width * g.r, vh = g.vr.height * g.r, f = lv / zoom;
    const x0 = Math.floor((0 - g.ox) * f / T), x1 = Math.floor((vw - 1 - g.ox) * f / T), y0 = Math.floor((0 - g.oy) * f / T), y1 = Math.floor((vh - 1 - g.oy) * f / T);
    const out = [];
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      // karo bir sayfaya değiyor mu?
      let hit = false; for (const p of g.pg) { if (!p) continue; const px0 = p.bx * lv * g.r, py0 = p.by * lv * g.r, pw = p.w * lv * g.r, ph = p.h * lv * g.r; if (tx * T < px0 + pw && (tx + 1) * T > px0 && ty * T < py0 + ph && (ty + 1) * T > py0) hit = true; }
      if (!hit) continue;
      for (const kind of cfg.split ? ['pdf', 'ink'] : ['all']) out.push({ kind, lv, tx, ty, k: key(kind, lv, tx, ty) });
    }
    // merkezden dışa doğru sıra (önce ekranın ortası)
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; out.sort((a, b) => Math.hypot(a.tx - cx, a.ty - cy) - Math.hypot(b.tx - cx, b.ty - cy) || (a.kind === 'pdf' ? -1 : 1));
    // komşu halkası (önceden hazırlama): yalnızca görünürler bittikten sonra ve bütçe izin verirse
    const pre = []; const R = cfg.prefetch | 0;
    if (R > 0) for (let ty = y0 - R; ty <= y1 + R; ty++) for (let tx = x0 - R; tx <= x1 + R; tx++) { if (tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) continue;
      let hit = false; for (const p of g.pg) { if (!p) continue; const px0 = p.bx * lv * g.r, py0 = p.by * lv * g.r, pw = p.w * lv * g.r, ph = p.h * lv * g.r; if (tx * T < px0 + pw && (tx + 1) * T > px0 && ty * T < py0 + ph && (ty + 1) * T > py0) hit = true; }
      if (hit) for (const kind of cfg.split ? ['pdf', 'ink'] : ['all']) pre.push({ kind, lv, tx, ty, k: key(kind, lv, tx, ty), pre: true }); }
    // kaydırma yönündeki komşular önce (içerik sola kayıyorsa sağdaki karolar ekrana girecek)
    const dx = -panDir[0], dy = -panDir[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const sc = o => { const r = Math.hypot(o.tx - cx, o.ty - cy); return r - 2 * ((o.tx - cx) * ux + (o.ty - cy) * uy) / Math.max(1, r); };
    pre.sort((a, b) => sc(a) - sc(b));
    return { g, lv, out, pre };
  }
  // ---- güncelleme: kirli karolar, görünür liste, eksikleri kuyruğa
  // karolar görünürken (te-on) nesneler karoya da çizilir. Seçim yokken nesne katmanı karoların altında kalır: karo henüz
  // gelmemiş yerde öğeler görünmeye devam eder (eskiden gizleniyordu, yoğun stickerlı sayfada karo dışı stickerlar yok oluyordu).
  // Bir nesne seçiliyken seçili nesne (ve tutamaçları) görünsün diye katman karoların (z 7) üstüne alınır; diğerleri karodadır.
  function teOn(v) { if (!document.getElementById('teCss')) { const c = document.createElement('style'); c.id = 'teCss';
      const L = '.book.te-on .sticker-layer:has(.studio-object.selected)'; c.textContent = L + '{z-index:8}' + L + ' .studio-object:not(.selected)>img,' + L + ' .studio-object:not(.selected)>svg,' + L + ' .studio-object:not(.selected)>.sticker-text{visibility:hidden}'; document.head.appendChild(c); }
    if (typeof book !== 'undefined' && book) book.classList.toggle('te-on', !!v); }
  // nesne değişiklikleri (seçme, taşıma, ekleme, silme): uygulama HD katmanı yokken bunları karoya bildirmez; sarılıp karo güncellemesi istenir
  for (const nm of ['ajandaHDChange', 'ajandaCompose']) { const f = window[nm]; if (typeof f !== 'function' || f.__te) continue;
    const w = window[nm] = function () { const r = f.apply(this, arguments); try { if (on && zoom > TILE_FROM_ZOOM) window.scheduleTileRender(120); } catch (_) {} return r; }; w.__te = true; }
  TE.update = () => {
    if (!on || !pdf) return; if (pdf !== lastDoc) { lastDoc = pdf; gen++; TE.clear(); }   // başka defter açıldı: eski karolar ve dizin geçersiz
    { const r0 = q(); if (lastR != null && Math.abs(r0 - lastR) > 1e-6) { gen++; cancelJob(); queue = []; snapDrop(); for (const k of [...tiles.keys()]) drop(k); st.ratioDrops++; } lastR = r0; }   // ekran oranı değişti (görünüm boyutu): karolar eski orana göre çizilmişti
    if (zoom <= TILE_FROM_ZOOM) { teOn(false); gen++; cancelJob(); queue = []; snapDrop(); for (const k of [...tiles.keys()]) drop(k); for (const n of [...IDX.keys()]) if (n < current - 2 || n > current + 3) IDX.delete(n); if (window.ajandaMemCheck) window.ajandaMemCheck(); TE.lastV = [current, zoom, panX, panY].join(); return; }
    if (lastCur !== current) { lastCur = current; for (const n of [...IDX.keys()]) if (n < current - 2 || n > current + 3) IDX.delete(n); OBJ.clear(); objReloads.clear(); }
    teOn(true);
    for (const t of [...tiles.values()]) if (!t.k.endsWith('|' + current)) drop(t.k);
    gen++;
    // piksel hizası: dünya kökeni tam cihaz pikselinde olsun (exact seviyede bulanıklık olmasın)
    { const g = geom(), dx = Math.round(g.ox) - g.ox, dy = Math.round(g.oy) - g.oy; if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6) { panX += dx / g.r; panY += dy / g.r; applyTransform(true); } }
    realign();
    // yazı değişiklikleri → yalnızca etkilenen yazı karoları (görünen karo yenisi gelene kadar eskisiyle kalır: dirty)
    const g0 = geom(); let changed = false;
    const inval = t => { st.invalid++; if (t.vis && !t.stale && !t.held) t.dirty = true; else drop(t.k); };
    for (const p of g0.pg) { if (!p) continue;
      const orects = objDiff(p.n); if (orects) { changed = true;   // nesne değişti: kutusuna değen birleşik karolar yenilenir (eskisi yenisi gelene kadar görünür)
        for (const t of [...tiles.values()]) { if (t.kind !== 'all') continue; const lv = t.lv, T = cfg.T, b = t.b || 0, px0 = p.bx * lv * g0.r, py0 = p.by * lv * g0.r, pw = p.w * lv * g0.r, ph = p.h * lv * g0.r;
          const tr = [(t.tx * T - b - px0) / pw, (t.ty * T - b - py0) / ph, ((t.tx + 1) * T + b - px0) / pw, ((t.ty + 1) * T + b - py0) / ph];
          if (orects.some(r => r[2] >= tr[0] && r[0] <= tr[2] && r[3] >= tr[1] && r[1] <= tr[3])) { inval(t); st.objInval = (st.objInval || 0) + 1; } } }
      const d = diff(p.n, p.ps); if (!d) continue; changed = true;
      for (const t of [...tiles.values()]) { if (t.kind === 'pdf') continue;
        const lv = t.lv, T = cfg.T, b = t.b || 0, px0 = p.bx * lv * g0.r, py0 = p.by * lv * g0.r, pw = p.w * lv * g0.r, ph = p.h * lv * g0.r;
        const tr = [(t.tx * T - b - px0) / pw, (t.ty * T - b - py0) / ph, ((t.tx + 1) * T + b - px0) / pw, ((t.ty + 1) * T + b - py0) / ph];   // taşma payı dahil
        if (tr[2] < 0 || tr[0] > 1 || tr[3] < 0 || tr[1] > 1) continue;
        const hitR = b => b[2] >= tr[0] && b[0] <= tr[2] && b[3] >= tr[1] && b[1] <= tr[3];
        if (d.all) { inval(t); continue; }
        if (d.append) { const add = d.append.filter(s => { const b = boxOf(s, p.ps); return b && hitR(b); }); if (!add.length) continue;
          if (t.stale || t.dirty) { inval(t); continue; }
          if (t.kind === 'all' && add.some(s => s.erase)) { inval(t); continue; }   // birleşik karoda silgi PDF'i silerdi: yeniden çiz (eskisi yenisi gelene kadar görünür)
          if (t.kind === 'all' || t.kind === 'ink') { const ctx = t.c.getContext('2d'); ctx.save(); ctx.beginPath(); ctx.rect(px0 - t.tx * T + b, py0 - t.ty * T + b, pw, ph); ctx.clip(); ctx.translate(px0 - t.tx * T + b, py0 - t.ty * T + b); ctx.scale(pw / p.ps.width, ph / p.ps.height); paintStrokes(ctx, add, p.ps.width, p.ps.height); ctx.restore(); st.appended++; }
          continue; }
        if (d.rects.some(hitR)) inval(t);
      }
      if (d.append) idxAppend(p.n, p.ps, d.append);
    }
    if (panLast && panLast[2] === zoom) { const ddx = panX - panLast[0], ddy = panY - panLast[1]; if (Math.hypot(ddx, ddy) > 2) panDir = [ddx, ddy]; } else panDir = [0, 0]; panLast = [panX, panY, zoom];
    const { g, lv, out, pre } = need(); view = { g, lv }; TE.lastV = [current, zoom, panX, panY].join(); upd0 = performance.now(); firstDone = false; visDone = false;
    const visKeys = new Set(out.map(o => o.k)), keep = new Set(out.map(o => o.k).concat(memOK() ? pre.filter(o => tiles.has(o.k)).map(o => o.k) : []));   // bellek darken komşu halka korunmaz
    // uzaklaşırken: elde yüksek seviyeli karolar varsa yeni karo onlardan küçültülerek hemen oluşturulur (gerçek çözünürlükten
    // küçültme: bulanık değil). Kirli işaretlenir: kesin çizim gelene kadar görünür, sonra yenisiyle değiştirilir (sonuç birebir aynı kalır)
    if (cfg.derive && cfg.levels === 'exact' && !changed) {
      const t0 = performance.now(), T = cfg.T, byLv = new Map();
      for (const t of tiles.values()) { if (t.lv <= lv * 1.01 || t.held || t.dirty || t.kind === 'ink') continue; const kk = t.lv.toFixed(5); let m = byLv.get(kk); if (!m) byLv.set(kk, m = new Map()); m.set(t.kind + '|' + t.tx + '|' + t.ty, t); }
      let best = null; for (const m of byLv.values()) if (!best || m.size > best.size) best = m;
      if (best) { const lo = best.values().next().value.lv, k = lo / lv;
        for (const o of out) { if (performance.now() - t0 > cfg.frameMs) break; if (tiles.has(o.k) || k > 4) continue;
          const x0 = Math.floor(o.tx * k), x1 = Math.floor((o.tx + 1) * k - 1e-6), y0 = Math.floor(o.ty * k), y1 = Math.floor((o.ty + 1) * k - 1e-6), src = [];
          let full = true; for (let ty = y0; ty <= y1 && full; ty++) for (let tx = x0; tx <= x1; tx++) { const t = best.get(o.kind + '|' + tx + '|' + ty); if (!t) { full = false; break; } src.push(t); }
          if (!full) continue;
          const B = Math.max(0, Math.min(cfg.bleed | 0, cfg.pad || 0)), c = document.createElement('canvas'); c.width = c.height = T + 2 * B; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
          for (const t of src) { const b = t.b || 0; x.drawImage(t.c, B + (t.tx * T - b) / k - o.tx * T, B + (t.ty * T - b) / k - o.ty * T, t.c.width / k, t.c.height / k); }
          c.addEventListener('contextlost', onLost);
          tiles.set(o.k, { ...o, c, b: B, t: ++clock, vis: true, used: performance.now(), dirty: true }); pix += c.width * c.height; st.derived++; } } }
    // süren iş: aynı seviye/sayfa/defter ve yazı değişmediyse sürer (sonucu geçerli); değilse iptal
    if (job && !job.cancelled && (job.lv !== lv || job.cur !== current || job.doc !== pdf || (changed && job.kind !== 'pdf') || (job.pre && !memOK()))) cancelJob();
    const inJob = new Set(job && !job.cancelled ? job.keys : []);
    // eski seviyenin karoları: yenileri tamamlanana kadar altta ölçekli görünür (yalnızca eşi tam olanlar ve bellek rahatsa)
    const ok = cfg.keepOld && !memCrit();   // eski görüntü yenisi hazır olana kadar korunur; yalnızca kritik bellekte bırakılır
    if (snap && (!ok || changed || snap.cur !== current)) snapDrop();
    if (cfg.keepOld === 'snap') { const olds = [...tiles.values()].filter(t => t.lv !== lv && !t.held && t.c.style.display !== 'none' && (t.vis || t.stale));
      if (ok && !changed && (olds.length || (snap && snap.lv !== lv))) snapBuild(g, lv, olds);
      for (const t of [...tiles.values()]) if (t.lv !== lv) drop(t.k); }
    else for (const t of [...tiles.values()]) { if (t.lv === lv) continue;
      if (cfg.levels !== 'exact') continue;
      const pk = partnerKey(t.k), q = pk && tiles.get(pk);
      if (ok && !t.held && !t.dirty && (!pk || (q && !q.held && !q.dirty))) { t.stale = true; t.vis = false; place(t); t.c.style.display = ''; } else drop(t.k);
    }
    { // eski seviye en çok görünür alan kadar tutulur (art arda hızlı yakınlaştırmada birikmesin)
      const lim = out.length * cfg.T * cfg.T; let sp = 0; const arr = [...tiles.values()].filter(t => t.stale).sort((a, b) => b.t - a.t); for (const t of arr) { sp += t.c.width * t.c.height; if (sp > lim) drop(t.k); } }
    for (const t of tiles.values()) { if (t.stale) continue; const vis = keep.has(t.k); t.vis = visKeys.has(t.k); if (vis) { t.used = performance.now(); t.t = ++clock; commit(t); } else t.c.style.display = 'none'; }
    queue = [];
    for (const o of out) { const t = tiles.get(o.k); if (t && !t.dirty) { st.hit++; continue; } if (inJob.has(o.k)) continue; st.miss++; queue.push({ ...o, gen }); }
    visLeft = queue.length + [...inJob].filter(k => visKeys.has(k)).length; if (!visLeft) { visDone = true; dropStale(); }
    const B = budget(out.length * cfg.T * cfg.T), visPix = out.length * cfg.T * cfg.T; if (visPix * 1.4 < B && memOK()) for (const o of pre) if (!tiles.has(o.k) && !inJob.has(o.k)) queue.push({ ...o, gen });
    if (scrState && !queue.some(o => o.kind !== 'pdf') && !inJob.size) { try { scrClear(); } catch (_) {} }
    evict(keep); pump();
  };
  // Grup, en çok cfg.maxRegionPx / cfg.maxRegionDim boyutlu, o'yu ortalayan bir dikdörtgene kırpılır (dev geçici tuval yok)
  function clampGroup(grp, o, maxPx = cfg.maxRegionPx) {
    const T = cfg.T, P = cfg.pad || 0, xs = grp.map(x => x.tx), ys = grp.map(x => x.ty), gx0 = Math.min(...xs), gx1 = Math.max(...xs), gy0 = Math.min(...ys), gy1 = Math.max(...ys);
    const cw = Math.max(1, Math.min(gx1 - gx0 + 1, Math.floor((cfg.maxRegionDim - 2 * P) / T)));
    const ch = Math.max(1, Math.min(gy1 - gy0 + 1, Math.floor((cfg.maxRegionDim - 2 * P) / T), Math.floor(maxPx / ((cw * T + 2 * P) * T) - 2 * P / T)));
    const ax = Math.max(gx0, Math.min(o.tx - (cw >> 1), gx1 - cw + 1)), ay = Math.max(gy0, Math.min(o.ty - (ch >> 1), gy1 - ch + 1));
    return grp.filter(x => x.tx >= ax && x.tx < ax + cw && x.ty >= ay && x.ty < ay + ch);
  }
  // kare başına cfg.frameMs JS bütçesi; tek seferde tek bölge işi (en çok bir PDF çizimi)
  function pump() {
    if (pumping) return; pumping = true;
    yieldF().then(async () => {
      pumpT0 = performance.now(); const t0 = pumpT0;
      try {
        while (queue.length && on) {
          if (typeof pointers !== 'undefined' && pointers.size) break;   // parmak ekrandayken yeni iş başlatılmaz
          const o = queue[0]; if (o.gen !== gen || (tiles.has(o.k) && !tiles.get(o.k).dirty)) { queue.shift(); continue; }
          const T0 = cfg.T, P = cfg.pad || 0;
          let grp;
          if (o.kind === 'all') grp = queue.filter(x => x.kind === 'all' && x.gen === o.gen && !!x.pre === !!o.pre && !(tiles.has(x.k) && !tiles.get(x.k).dirty));
          else if (o.kind === 'pdf' && cfg.pdfMode === 'region') grp = queue.filter(x => x.kind === 'pdf' && x.gen === o.gen && !!x.pre === !!o.pre && !(tiles.has(x.k) && !tiles.get(x.k).dirty));
          else if (o.kind === 'pdf' && cfg.pdfMode === 'rows2') { const r0 = o.ty - (((o.ty % 2) + 2) % 2); grp = queue.filter(x => x.kind === 'pdf' && x.gen === o.gen && !!x.pre === !!o.pre && !tiles.has(x.k) && x.ty >= r0 && x.ty <= r0 + 1); }
          else if (o.kind === 'ink' && (cfg.inkMode === 'region' || cfg.inkMode === 'auto' && queue.filter(x => x.kind === 'ink' && !x.pre && x.gen === o.gen).length >= cfg.regionMin)) grp = queue.filter(x => x.kind === 'ink' && x.gen === o.gen && !!x.pre === !!o.pre);
          else if (o.kind === 'ink' && cfg.inkMode !== 'tile') { grp = queue.filter(x => x.kind === 'ink' && x.gen === o.gen && x.ty === o.ty && !!x.pre === !!o.pre).sort((a, b) => a.tx - b.tx);
            const i = grp.indexOf(o); let lo = i, hi = i; while (lo > 0 && grp[lo - 1].tx === grp[lo].tx - 1) lo--; while (hi < grp.length - 1 && grp[hi + 1].tx === grp[hi].tx + 1) hi++; grp = grp.slice(lo, hi + 1); }
          else grp = [o];
          grp = clampGroup(grp, o, o.kind === 'all' ? cfg.maxRegionPx * cfg.allBaseFrac : cfg.maxRegionPx);   // birleşik: silgili bölgede yazı şeridine yer kalsın
          queue = queue.filter(x => !grp.includes(x));
          const ax = Math.min(...grp.map(x => x.tx)), bx = Math.max(...grp.map(x => x.tx)), ay = Math.min(...grp.map(x => x.ty)), by = Math.max(...grp.map(x => x.ty));
          const X0 = ax * T0 - P, Y0 = ay * T0 - P, Wc = (bx - ax + 1) * T0 + 2 * P, Hc = (by - ay + 1) * T0 + 2 * P;
          const j = job = { keys: grp.map(x => x.k), kind: o.kind, lv: o.lv, r: view.g.r, cur: current, doc: pdf, pre: !!o.pre, task: null, cancelled: false, idx: new Map(), ok0: o.kind === 'all' ? objKey() : null };
          const ts = performance.now(); let reg = null;
          try {
            reg = o.kind === 'all' ? await allRegion(grp, j, X0, Y0, Wc, Hc) : o.kind === 'ink' && cfg.inkMode !== 'tile' ? await inkBand(grp, j, X0, Y0, Wc, Hc) : await renderRegion(o, j, X0, Y0, Wc, Hc);
            cap(st.bandMs, performance.now() - ts);
            // sonuç geçerli mi? (seviye/sayfa/defter aynı, yazı dizini değişmedi) — kaydırma sonucu geçersiz kılmaz
            const valid = reg && !j.cancelled && on && view && j.lv === view.lv && j.r === view.g.r && j.cur === current && j.doc === pdf && [...j.idx].every(([n, e]) => IDX.get(n) === e) && (j.ok0 == null || j.ok0 === objKey());
            if (!valid) { if (reg) st.discarded++; st.cancels++; break; }
            if (j.pre !== !!o.pre || o.gen !== gen) st.kept++;
            let tsl = performance.now();
            for (const x of grp) { if (performance.now() - tsl > cfg.frameMs) { await yieldF(); tsl = performance.now(); if (!on || j.lv !== (view && view.lv)) break; }
              // taşma payı B: karo kenarında komşu içeriğinden B px daha alınır, ekranda komşuyla üst üste biner (kenar yumuşatma boşluğu kalmaz)
              const B = Math.max(0, Math.min(cfg.bleed | 0, P)), TB = T0 + 2 * B, L0 = (x.tx - ax) * T0 + P - B, T1 = (x.ty - ay) * T0 + P - B, opq = cfg.opaque && o.kind !== 'ink' && (j.op || []).some(r => r[0] <= L0 && r[1] <= T1 && r[2] >= L0 + TB && r[3] >= T1 + TB);
              const c = document.createElement('canvas'); c.width = c.height = TB; if (opq) st.opaque++; c.getContext('2d', opq ? { alpha: false } : undefined).drawImage(reg, L0, T1, TB, TB, 0, 0, TB, TB); c.addEventListener('contextlost', onLost);
              const old = tiles.get(x.k); if (old) drop(x.k);
              const t = { ...x, c, b: B, t: ++clock, vis: !x.pre, used: performance.now() }; tiles.set(x.k, t); pix += TB * TB; st.rendered++; if (x.pre) st.prefetched++;
              if (x.pre) { place(t); c.style.display = 'none'; } else commit(t);
              if (!x.pre) visLeft--; }
          } finally { tmpFree(reg); if (job === j) job = null; }
          if (!firstDone && !grp[0].pre) { firstDone = true; cap(st.firstMs, performance.now() - upd0); }
          if (visLeft <= 0 && !visDone) { visDone = true; cap(st.visMs, performance.now() - upd0); dropStale(); }
          evict(new Set(queue.filter(x => !x.pre).map(x => x.k).concat(grp.map(x => x.k)).concat(view ? [...tiles.values()].filter(t => t.lv === view.lv && t.vis).map(t => t.k) : [])));
          if (window.ajandaMemCheck) window.ajandaMemCheck();
          if (performance.now() - pumpT0 > cfg.frameMs) break;
        }
      } catch (e) { st.errors++; console.warn('karo çizilemedi', e); }
      finally {
        st.maxTask = Math.max(st.maxTask, performance.now() - t0);
        pumping = false; const busy = typeof pointers !== 'undefined' && pointers.size;
        if (queue.length && on && !busy) pump(); else if (queue.length && on && busy) setTimeout(() => { if (!pumping && queue.length && on) pump(); }, 200); else if (!queue.length && !job) { if (scrState) { try { scrClear(); } catch (_) {} } }
      }
    });
  }
  TE.pending = () => queue.length + (pumping ? 1 : 0);
  TE.ready = () => on && !queue.length && !pumping && TE.lastV === [current, zoom, panX, panY].join();
  TE.metrics = () => { let held = 0, stale = 0, dirty = 0; for (const t of tiles.values()) { if (t.held) held++; if (t.stale) stale++; if (t.dirty) dirty++; }
    return { on, active: job && job.task ? 1 : 0, job: !!job, pending: queue.length, cancels: st.cancels, taskCancels: st.taskCancels, kept: st.kept, discarded: st.discarded, errors: st.errors, ctxLost: st.ctxLost,
      tmpPx: tmpPix, tmpN, tmpPeakPx: tmpPeak, tilePx: pix, tileMB: +(pix * 4 / 1048576).toFixed(1), tiles: tiles.size, held, stale, dirty,
      firstMs: st.firstMs.length ? Math.round(st.firstMs[st.firstMs.length - 1]) : null, visMs: st.visMs.length ? Math.round(st.visMs[st.visMs.length - 1]) : null, maxTask: Math.round(st.maxTask) }; };
  // ---- bağlama: uygulamanın keskin katmanı kapatılır, scheduleTileRender bu motora yönlenir
  let orig = null, tmr = 0, lastDoc = null, lastCur = null, lowTmr = 0, lastR = null;
  let memReg = false, vp = null;
  const lsn = [['pointerdown', { capture: true }], ['wheel', { capture: true, passive: true }], ['touchstart', { capture: true, passive: true }]];
  // yeni hareket: bekleyen kuyruk temizlenir, süren iş iptal edilir (PDF görevi hemen; yazı dilimi biter bitmez). Hareket sırasında
  // ana iş parçacığı ve bellek harekete kalır; hareket bitince görünür karolar yeniden istenir (aynı anda iki iş hiç olmaz).
  TE._cancel = () => { if (queue.length || job) { queue = []; st.cancels++; cancelJob(); } };
  // düşük yakınlıkta (karo yok) uygulamanın kendi sayfa keskinleştirmesi: renderSharpPage + yazı boyutu (HD karo yolu çalıştırılmaz)
  async function lowZoom() {
    if (!pdf || turning) return; const version = ++renderVersion; cancelTiles(); tileFailed = false;
    try { scrClear(); document.querySelectorAll('.pdfTiles').forEach(n => n.remove());
      for (let i = 0; i < 2; i++) { if (pages[i].hidden) continue; await renderSharpPage(i, current + i, version); if (version !== renderVersion) return; }
      inkResizeIfNeeded();
    } finally { if (version === renderVersion && !pointers.size && !settleRaf) requestAnimationFrame(() => { if (!pointers.size && !settleRaf) writeTransform(); }); }
  }
  TE.attach = () => {
    if (on) return; on = true;
    // eski keskin katman yöneticisi durdurulur: bekleyen zamanlayıcı ve süren PDF çizimleri iptal, HD katmanı bırakılır
    try { clearTimeout(renderTimer); renderVersion++; cancelTiles(); } catch (_) {}
    dropHD();
    if (!memReg && window.ajandaMemRegister) { memReg = true;   // pikseller "ekran" kaleminde zaten sayılıyor; burada yalnızca bırakma sırası verilir
      window.ajandaMemRegister('karo', () => 0, () => { let m = Infinity; for (const t of tiles.values()) if ((!t.vis || t.stale) && !(t.stale && !memCrit()) && (t.used || 0) < m) m = t.used || 0; return m; },
        () => { let bk = null, m = Infinity; for (const t of tiles.values()) if ((!t.vis || t.stale) && !(t.stale && !memCrit()) && (t.used || 0) < m) { m = t.used || 0; bk = t.k; } if (bk) { drop(bk); st.evicted++; } }); }
    layer = document.createElement('div'); layer.id = 'teLayer'; layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:7';
    book.appendChild(layer);
    vp = book.parentElement; for (const [ev, o] of lsn) vp.addEventListener(ev, TE._cancel, o);
    orig = window.scheduleTileRender;
    window.scheduleTileRender = (d = 320) => { clearTimeout(tmr); tmr = setTimeout(() => {
      if (pointers.size || active || settleRaf || turning) { TE.waits = (TE.waits || 0) + 1; window.scheduleTileRender(120); return; }
      TE.update();
      if (zoom <= TILE_FROM_ZOOM) { clearTimeout(lowTmr); lowTmr = setTimeout(lowZoom, 0); }
      else if (!pointers.size && !settleRaf) requestAnimationFrame(() => { if (!pointers.size && !settleRaf) writeTransform(); });   // will-change kapanır
    }, Math.min(d, 120)); };
  };
  TE.detach = () => {
    if (!on) return; on = false; clearTimeout(tmr); clearTimeout(lowTmr); wkStop();
    TE.clear(); teOn(false); if (layer) layer.remove(); layer = null;
    if (vp) for (const [ev, o] of lsn) vp.removeEventListener(ev, TE._cancel, o); vp = null;
    window.scheduleTileRender = orig; orig = null;
    try { window.scheduleTileRender(0); } catch (_) {}   // uygulamanın HD sistemi bu görünümü baştan çizer
  };
  // test: görünür karoları görünüm tuvaline birleştir (karşılaştırma için; uygulamada yok)
  TE.snapshot = () => {
    const g = geom(), W = Math.ceil(g.vr.width * g.r), H = Math.ceil(g.vr.height * g.r), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), T = cfg.T, lv = levelFor(zoom), f = zoom / lv;
    for (const kind of ['pdf', 'all', 'ink']) for (const t of tiles.values()) { if (t.kind !== kind || Math.abs(t.lv - lv) > 1e-9 || t.held || t.c.style.display === 'none') continue; drawTile(x, t, g.ox + t.tx * T * f, g.oy + t.ty * T * f, T * f); }
    return c;
  };
  // etkinleştirme tercihi (varsayılan açık; 'efnotes-karo' = '0' kapatır). Güvenli kipte (art arda çökme şüphesi) karo açılmaz.
  try { const m = /[?&]karo=([01])\b/.exec(location.search); if (m) localStorage.setItem('efnotes-karo', m[1]); } catch (_) {}
  let want = true; try { want = localStorage.getItem('efnotes-karo') !== '0'; } catch (_) {}
  if (window.__ajSafe) want = false;
  TE.enabled = want;
  if (want) { const iv = setInterval(() => { if (typeof pdf !== 'undefined' && pdf && typeof book !== 'undefined') { clearInterval(iv); try { TE.attach(); } catch (e) { console.warn('karo motoru açılamadı', e); } } }, 1000); }   // defter sonradan açılabilir: bağlanana kadar seyrek yokla
})();

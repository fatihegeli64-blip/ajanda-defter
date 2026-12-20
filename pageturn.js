/* AJANDA STUDIO - Gerçek sayfa çevirme animasyonu (sürüm 3: WebGL kâğıt modeli)
   app.js'teki animatePageTurn işlevinin yerini alır.
   - Yaprak gerçek bir ağ (mesh) olarak bükülür: alt köşe önde kalkar, cilt tarafı biraz geride kalır.
   - Işık, parlaklık, cilt gölgesi ve alttaki sayfaya düşen yumuşak gölge hesaplanır.
   - WebGL yoksa aynı animasyon dilimlerle 2B tuvalde (yedek yol) oynatılır.
   - Hiçbir CSS kuralına bağlı değildir. Kapaktan açılış ve kapağa dönüş de dahildir.
   - Sticker/metin/şekiller studio.js'in sunduğu studioPaintObjects ile yaprağa işlenir. */
(() => {
  "use strict";

  const PAPER = "#fffdf8";
  const BOOK_BG = "#e2d9cc";
  const DURATION = Number(window.AJANDA_TURN_MS) || 950;
  const MAX_RATIO = Number(window.AJ_MAXR) || 3;   // ekran yoğunluğu kadar keskin: bitişte netleşme sıçraması olmasın   // iPhone (3x) ekranda yaprak da sayfa kadar keskin olsun
  const COLS = 44, ROWS = 14;      // yaprak ağı
  const ROW_LEAD = 0.10;           // alt köşe önde kalkar (el gibi)
  const HINGE_LAG = 0.20;          // cilt tarafı biraz gecikir, kâğıt kavislenir
  const STRIPS = 44;               // yedek yol: dilim sayısı

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth5 = k => k * k * k * (k * (6 * k - 15) + 10);
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  const reduceMotion = () =>
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const rectOf = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const lerpRect = (a, b, t) => ({ left: lerp(a.left, b.left, t), top: lerp(a.top, b.top, t), width: lerp(a.width, b.width, t), height: lerp(a.height, b.height, t) });

  function newCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /* ================= Yerleşim ölçümü ================= */
  const coverShadow = () => { try { return book.classList.contains("cover") ? getComputedStyle(pages[0]).boxShadow : "none"; } catch (_) { return "none"; } };
  function layoutFrom(cover, r0, r1, bookRect) {
    return cover
      ? { cover, book: bookRect, R: r0, L: { ...r0, left: r0.left - r0.width } }   // kapakta sol sayfa sanal
      : { cover, book: bookRect, L: r0, R: r1 };
  }
  function layoutNow() {
    const cover = book.classList.contains("cover") || pages[1].hidden;
    const L = layoutFrom(cover, rectOf(pages[0]), cover ? null : rectOf(pages[1]), rectOf(book)); L.psh = coverShadow(); return L;
  }
  /* Hedef yerleşimi, sınıfı bir an değiştirip ölçerek bulur (boyama olmadan, eşzamanlı). */
  function layoutIf(toCover) {
    const wasCover = book.classList.contains("cover"), wasHidden = pages[1].hidden;
    // Küçültme modunda kitap dönüşümsüz ölçülür, sonra çevirme sonunda uygulanacak ortalanmış küçültme hesaplanır
    // (afterSpread ile aynı formül). Böylece animasyonun son karesi gerçek kitapla aynı yerde biter.
    const z = (typeof zoom === "number" && zoom < 0.99) ? zoom : 0, tf = book.style.transform;
    if (z) book.style.transform = "none";
    book.classList.toggle("cover", toCover);
    pages[1].hidden = toCover;
    let r0 = rectOf(pages[0]), r1 = toCover ? null : rectOf(pages[1]), b = rectOf(book);
    const psh = coverShadow();
    book.classList.toggle("cover", wasCover);
    pages[1].hidden = wasHidden;
    if (z) {
      book.style.transform = tf;
      const px = (1 - z) * b.width / 2, py = (1 - z) * b.height / 2;
      const map = r => r && ({ left: b.left + px + (r.left - b.left) * z, top: b.top + py + (r.top - b.top) * z, width: r.width * z, height: r.height * z });
      r0 = map(r0); r1 = map(r1); b = map(b);
    }
    const L = layoutFrom(toCover, r0, r1, b); L.psh = psh; return L;
  }

  /* ================= Sayfa görüntüleri ================= */

  function paintObjects(canvas, number, cssW, cssH, onlyId) {
    const fn = window.studioPaintObjects;
    if (typeof fn !== "function") return;
    const x = canvas.getContext("2d");
    x.save();
    x.setTransform(canvas.width / cssW, 0, 0, canvas.height / cssH, 0, 0);
    try { fn(x, number, cssW, cssH, null, onlyId || null); } catch (e) { console.warn("Nesneler çizilemedi:", e); }
    x.restore();
  }

  function strokesLayer(number, w, h, ratio) {
    // Dolu sayfa: app.js'in sakladığı yazı görüntüsü kullanılır (aynı yazı tekrar tekrar çizilmez; sayfayla birebir aynı görünür)
    if (typeof window.ajandaInkLayer === "function") { const L = window.ajandaInkLayer(number, w, h); if (L) return L; }
    const c = newCanvas(w * ratio, h * ratio);
    const ctx = c.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const st of (strokes[number] || [])) {
      if (!st.points || !st.points.length) continue;
      ctx.save();
      ctx.globalCompositeOperation = st.erase ? "destination-out" : "source-over";
      ctx.globalAlpha = st.opacity != null ? st.opacity : 1;
      ctx.strokeStyle = st.color || "#29202a";
      ctx.fillStyle = st.color || "#29202a";
      ctx.lineWidth = Math.max(0.5, Number(st.width) || 3) * (st.erase ? 4 : 1);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const first = st.points[0];
      if (st.points.length === 1) {
        ctx.beginPath();
        ctx.arc(first.x * w, first.y * h, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(first.x * w, first.y * h);
        for (let k = 1; k < st.points.length; k++) ctx.lineTo(st.points[k].x * w, st.points[k].y * h);
        ctx.stroke();
      }
      ctx.restore();
    }
    return c;
  }

  /* Ekranda olmayan sayfa: PDF + el yazısı + nesneler */

  function sceneRatio() {
    let ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    if (ratio > 2 && window.innerWidth * window.innerHeight * ratio * ratio > 4.2e6) ratio = 2;
    // Tablet gibi büyük ekranlarda animasyon tuvali en çok ~3,6 milyon piksel olur (iki tam ekran tuval GPU'yu kasıyordu)
    // APK'da ekran 90 Hz'de çalışıyor (tarayıcı 60 Hz): her karede daha az piksel çizilir ki kare atlanmasın
    const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()), CAP = Number(window.AJ_TURNPX) || (NATIVE ? 2.5e6 : 3.6e6);
    { const px = window.innerWidth * window.innerHeight; if (px * ratio * ratio > CAP) ratio = Math.max(1, Math.sqrt(CAP / px)); }
    return ratio;
  }

  /* Sayfa görüntüsü önbelleği: sonraki/önceki çevirmenin yeni sayfaları boşta önceden hazırlanır, çevirme hemen başlar.
     Anahtar; sayfa, boyut, yazılar ve nesnelerle değişir (değişiklikte eski görüntü kullanılmaz). */
  const IMGC = new Map(), TEXC = new Map(), COVF = new WeakMap();   // TEXC: önceden GPU'ya yüklenmiş yaprak dokuları (görüntü → doku)
  const dropTex = c => { const e = TEXC.get(c); if (e) { TEXC.delete(c); try { if (!e.gl.isContextLost()) e.gl.deleteTexture(e.tex); } catch (_) {} } };
  (window.__ajMem = window.__ajMem || {}).yaprak = () => { let p = 0; for (const c of IMGC.values()) if (c && c.width) p += c.width * c.height; return p * 4 / 1048576; };
  window.__ajMem.yaprakGPU = () => { let p = 0; for (const c of TEXC.keys()) if (c && c.width) p += c.width * c.height; return p * 4 / 1048576; };
  const IMGC_MAX = 6;   // açık yaprak + ileri/geri komşular
  // Bellek: çıkarılan yaprak görüntüsünün pikselleri çöp toplamayı beklemeden bırakılır (kısa gecikme: o an süren çizim bitsin)
  const zeroLater = c => { const go = () => { if (typeof turning !== "undefined" && turning) return setTimeout(go, 300); if (![...IMGC.values()].includes(c) && ![...COVF_LIVE()].includes(c)) c.width = c.height = 0; }; setTimeout(go, 600); };   // çevirme sürmüyorsa ~0,6 sn sonra (eskiden 6 sn: bu sürede bellek bütçenin üstüne çıkıyordu)
  const COVF_LIVE = () => { const o = []; for (const c of IMGC.values()) if (c && COVF.has(c)) o.push(COVF.get(c)); return o; };
  const imgcFree = c => { if (!c || !c.getContext) return; dropTex(c); if (COVF.has(c)) { const f = COVF.get(c); dropTex(f); COVF.delete(c); if (f && f !== c) zeroLater(f); } zeroLater(c); };
  const IMGT = new Map();   // anahtar → son kullanım zamanı (merkezi bellek bütçesi için)
  function imgcTrim() { while (IMGC.size > IMGC_MAX) { const k0 = IMGC.keys().next().value, c0 = IMGC.get(k0); IMGC.delete(k0); IMGT.delete(k0); imgcFree(c0); } if (window.ajandaMemCheck) window.ajandaMemCheck(); }
  const imgcPix = () => { let p = 0; for (const c of IMGC.values()) if (c && c.width) p += c.width * c.height * (COVF.has(c) ? 2 : 1); return p; };
  if (window.ajandaMemRegister) window.ajandaMemRegister("yaprak", imgcPix,
    () => { for (const k of IMGC.keys()) return IMGT.get(k) || 0; return Infinity; },
    () => { const k0 = IMGC.keys().next().value; if (k0 === undefined) return; const c0 = IMGC.get(k0); IMGC.delete(k0); IMGT.delete(k0); imgcFree(c0); });
  // GPU'ya yüklenmiş yaprak dokuları da bütçede sayılır (görüntüleriyle birlikte, "yaprak" bırakılınca bırakılır)
  // Çevirme WebGL tuvali (ekran boyutunda; çevirmeden 1,5 sn sonra küçülür) bırakılamaz ama sayılır
  if (window.ajandaMemRegister) window.ajandaMemRegister("yaprakGL", () => { try { return GLS && GLS.canvas && GLS.canvas.width > 1 ? GLS.canvas.width * GLS.canvas.height : 0; } catch (_) { return 0; } }, () => Infinity, () => {});
  if (window.ajandaMemRegister) window.ajandaMemRegister("yaprakGPU", () => { let p = 0; for (const c of TEXC.keys()) if (c && c.width) p += c.width * c.height; return p; }, () => Infinity, () => {});
  // Bellek: uygulama arka plandayken hazır yaprak görüntüleri ve GPU dokuları bırakılır (çevirme sürerken dokunulmaz)
  window.ajandaTurnCacheTrim = () => { try { if (typeof turning !== "undefined" && turning) return; const all = [...IMGC.values()]; IMGC.clear(); IMGT.clear(); for (const c of all) imgcFree(c); } catch (_) {} };
  function pageSig(n) {
    let s = "";
    try { const a = (typeof strokes !== "undefined" && strokes[n]) || []; s += a.length; if (a.length) { const l = a[a.length - 1]; s += ":" + ((l.points && l.points.length) || 0) + (l.color || "") + (l.erase ? "e" : ""); } } catch (_) {}
    try { if (window.studioPageSig) s += "|" + window.studioPageSig(n); } catch (_) {}
    return s;
  }
  function imgKey(n, w, h, ratio, css, side) {
    return [n, w.toFixed(2), h.toFixed(2), ratio.toFixed(3), css ? css.width + "x" + css.height : "", side || "", document.body.classList.contains("pg-details") ? 1 : 0, pageSig(n)].join("|");
  }
  async function cachedPageImage(n, w, h, ratio, css, side) {
    const k = imgKey(n, w, h, ratio, css, side);
    const hit = IMGC.get(k);
    if (hit) { IMGC.delete(k); IMGC.set(k, hit); IMGT.set(k, performance.now()); return hit; }
    const c = await renderPageImage(n, w, h, ratio, css, side);
    IMGC.set(k, c); IMGT.set(k, performance.now());
    imgcTrim();
    return c;
  }

  // Ekrandaki sayfanın görüntüsü (dönen yaprağın ön yüzü); boşta önceden hazırlanıp GPU'ya yüklenebilir
  function frontKey(i, n) { const s = pageSize(i); return ["F", n, i, s.width, s.height, Math.min(window.devicePixelRatio || 1, 3), document.body.classList.contains("pg-details") ? 1 : 0, pageSig(n), (window.__ajRenderGen || 0)].join("|"); }
  function frontImage(i, n) {
    const k = frontKey(i, n), hit = IMGC.get(k);
    if (hit) { IMGC.delete(k); IMGC.set(k, hit); IMGT.set(k, performance.now()); return hit; }
    const c = compositePage(i, PAPER), s = pageSize(i);
    // Sayfa tek yüzey olarak işlenmişse yazı ve nesneler zaten görüntüde; yalnızca seçili nesne eklenir
    if (c.__baked) { const sel = window.studioSelectedId && window.studioSelectedId(); if (sel) paintObjects(c, n, s.width, s.height, sel); }
    else paintObjects(c, n, s.width, s.height);
    IMGC.set(k, c); IMGT.set(k, performance.now());
    imgcTrim();
    return c;
  }
    // Kapak sayfası gerçek kitapta %0,7 büyütülerek gösteriliyor (kenardaki açık çizgi görünmesin); yaprakta da aynısı.
  function coverFix(c, n) {
    if (n !== 1 || !c || c.__k || (typeof ajNC === "function" && ajNC())) return c;
    if (COVF.has(c)) return COVF.get(c);
    const k = 1.007, o = newCanvas(c.width, c.height), x = o.getContext("2d");
    x.drawImage(c, -c.width * (k - 1) / 2, -c.height * (k - 1) / 2, c.width * k, c.height * k);
    COVF.set(c, o);
    return o;
  };
  let pwBusy = false;
  // Hazırlık parmak/kalem ekrandayken (yakınlaşma, kaydırma, yazma) bekler; yakınlaşınca bırakılır. Cihaz ölçümünde
  // hazırlığın boşta çalışan bir adımı (63 ms) yakınlaşma hareketine denk gelip kare atlatıyordu.
  const touching = () => { try { return (typeof pointers !== "undefined" && pointers.size > 0) || (typeof pinchSession !== "undefined" && pinchSession); } catch (_) { return false; } };
  const hold = async () => { for (let i = 0; i < 60 && !turning && touching(); i++) await new Promise(r => setTimeout(r, 120));   // en çok ~7 sn (takılı kalan dokunma kaydı hazırlığı sonsuza dek durdurmasın)
    return turning || (typeof zoom === "number" && zoom > 1.01); };

  // Kapak geçişleri: kapaktan açarken 2-3. sayfalar, 2. sayfadan kapağa dönerken kapak önceden hazırlanır
  async function prewarmCover() {
    pwBusy = true;
    try {
      await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 800 }) : setTimeout(r, 60)));
      if (turning || (typeof zoom === "number" && zoom > 1.01)) return;
      const S = window.__ajSizes || {}, ratio = sceneRatio();
      const jobs = [];
      if (current === 1 && S.l && S.r && pdf.numPages >= 2) {
        const N = layoutIf(false);
        jobs.push([2, N, S.l, "L"]); if (pdf.numPages >= 3) jobs.push([3, N, S.r, "R"]);
      } else if (current === 2 && S.c) {
        const N = layoutIf(true);
        jobs.push([1, N, S.c, null]);
      }
      const up = img => { if (img && !TEXC.has(img)) { const g = initGL(); if (g) TEXC.set(img, { gl: g.gl, tex: makeTexture(g, img) }); } };
      for (const [n, N, css, side] of jobs) {
        if (turning) break;
        await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 40)));
        if (await hold()) break;
        try {
          if (typeof window.studioPrepare === "function") await window.studioPrepare([n]); if (turning) break;
          const img = coverFix(await cachedPageImage(n, N.R.width, N.R.height, ratio, css, side), n);
          if ((current === 1 && n === 2) || (current === 2 && n === 1)) { await new Promise(r => setTimeout(r, 0)); if (!turning) up(img); }
        } catch (_) {}
      }
      // kapaktan açarken dönen yaprağın ön yüzü kapağın kendisi
      if (current === 1 && !turning) { try { await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 40))); if (!turning && book.classList.contains("cover")) up(coverFix(frontImage(0, 1), 1)); } catch (_) {} }
    } finally { pwBusy = false; }
  }
  window.ajandaTurnPrewarm = async function () {
    if (pwBusy || typeof pdf === "undefined" || !pdf || turning || (typeof zoom === "number" && zoom > 1.01)) return;
    if (reduceMotion()) return;
    if (book.classList.contains("cover") || pages[1].hidden) return prewarmCover();
    const NC = (typeof ajNC === "function" && ajNC());
    if (current === 2 && !NC) { await prewarmCover(); if (turning) return; }
    pwBusy = true;
    try {
      const R = rectOf(pages[1]), ratio = sceneRatio(), cssOf = i => ({ width: pages[i].clientWidth, height: pages[i].clientHeight });
      const jobs = [];
      if (current + 2 <= pdf.numPages) { jobs.push([current + 2, cssOf(0), "L"]); if (current + 3 <= pdf.numPages) jobs.push([current + 3, cssOf(1), "R"]); }
      if (current - 2 >= (NC ? 1 : 2)) { jobs.push([current - 1, cssOf(1), "R"]); jobs.push([current - 2, cssOf(0), "L"]); }
      // ön yüzler: ileri çevirmede sağ sayfa, geri çevirmede sol sayfa
      for (const [i, n] of [[1, current + 1], [0, current]]) {
        if (turning || (i === 1 && current + 2 > pdf.numPages) || (i === 0 && current - 2 < (NC ? 1 : 2) && (current !== 2 || NC))) continue;
        await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 40)));
        if (await hold() || book.classList.contains("cover")) break;
        try { if (typeof window.studioPrepare === "function") await window.studioPrepare([n]); const img = frontImage(i, n); if (img && !TEXC.has(img)) { const g = initGL(); if (g) TEXC.set(img, { gl: g.gl, tex: makeTexture(g, img) }); } } catch (_) {}
      }
      for (const [n, css, side] of jobs) {
        if (turning) break;
        await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 40)));
        if (await hold()) break;
        try {
          if (typeof window.studioPrepare === "function") await window.studioPrepare([n]); if (turning) break;
          const img = await cachedPageImage(n, R.width, R.height, ratio, css, side);
          // dönen yaprağın arka yüzü olacak sayfa GPU'ya da önceden yüklenir (çevirme başında doku yükleme beklemesi olmasın)
          if (img && !TEXC.has(img) && (n === current + 2 || n === current - 1)) { await new Promise(r => setTimeout(r, 0)); if (turning) break; const g = initGL(); if (g) TEXC.set(img, { gl: g.gl, tex: makeTexture(g, img) }); }
        } catch (_) {}
      }
    } finally { pwBusy = false; }
  };
  async function renderPageImage(number, w, h, ratio, css, side) {
    const c = newCanvas(w * ratio, h * ratio);
    const x = c.getContext("2d");
    x.fillStyle = PAPER;
    x.fillRect(0, 0, c.width, c.height);
    if (!pdf || number < 1 || number > pdf.numPages) return c;
    // Önbellekteki keskin sayfa (app.js) kullanılır: hem hızlı hem de çevirme bitince gerçek sayfayla birebir aynı
    if (css && css.width && typeof window.ajandaPageBitmap === "function") {
      try {
        const b = await window.ajandaPageBitmap(number, css);
        if (b) {
          const sx = w / css.width, sy = h / css.height;
          x.imageSmoothingQuality = "high";
          // Kapak: gerçek kitaptaki %0,7 büyütme burada tek seferde uygulanır (iki kez örnekleme bulanıklaştırıyordu)
          const k = number === 1 && !(typeof ajNC === "function" && ajNC()) ? 1.007 : 1, dx = (w * ratio) * (k - 1) / 2, dy = (h * ratio) * (k - 1) / 2;
          // Sayfa detaylarında gerçek kitap PDF'i 1px taşırır (sol sayfa sola, sağ sayfa sağa; kenarda açık çizgi kalmasın): yaprak da birebir aynısını çizer
          if (side && (number !== 1 || (typeof ajNC === "function" && ajNC())) && window.ajandaPdfBleed && window.ajandaPdfBleed(b.fx, b.fw, css.width)) {
            try { const ec = window.ajandaEdgeColor && window.ajandaEdgeColor(b.canvas, side === "L" ? "R" : "L"); if (ec) { x.fillStyle = ec; x.fillRect(0, 0, c.width, c.height); } } catch (_) {}
            x.drawImage(b.canvas, -1 * ratio, b.fy * sy * ratio, (w + 2) * ratio, (b.fh * sy + 1) * ratio);
          } else
          x.drawImage(b.canvas, b.fx * sx * ratio * k - dx, b.fy * sy * ratio * k - dy, b.fw * sx * ratio * k, b.fh * sy * ratio * k);
          c.__k = k;
          paintObjects(c, number, w, h);
          { const sl = strokesLayer(number, w, h, ratio); x.drawImage(sl, 0, 0, c.width, c.height); if (!sl.__cached) sl.width = sl.height = 0; }
          return c;
        }
      } catch (_) {}
    }
    const page = await pdf.getPage(number);
    const v0 = page.getViewport({ scale: 1 });
    const fit = Math.min(w / v0.width, h / v0.height);
    const vp = page.getViewport({ scale: fit * ratio });
    const tmp = newCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    await page.render({ canvasContext: tmp.getContext("2d"), viewport: vp }).promise;
    if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(page, number);
    const fw = v0.width * fit, fh = v0.height * fit;
    x.drawImage(tmp, ((w - fw) / 2) * ratio, ((h - fh) / 2) * ratio, fw * ratio, fh * ratio);
    tmp.width = tmp.height = 0;
    paintObjects(c, number, w, h);
    { const sl = strokesLayer(number, w, h, ratio); x.drawImage(sl, 0, 0, c.width, c.height); if (!sl.__cached) sl.width = sl.height = 0; }
    return c;
  }

  /* ================= WebGL ================= */
  let GLS = null;   // null: denenmedi, false: kullanılamıyor, nesne: hazır

  const VS_LEAF = `
attribute vec2 aPos; attribute vec2 aST; attribute vec2 aN;
uniform vec4 uArea;
varying vec2 vST; varying vec2 vN;
void main(){
  vec2 p=(aPos-uArea.xy)/uArea.zw;
  gl_Position=vec4(p.x*2.0-1.0, 1.0-p.y*2.0, 0.0, 1.0);
  vST=aST; vN=aN;
}`;
  const FS_LEAF = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vST; varying vec2 vN;
uniform sampler2D uFront; uniform sampler2D uBack;
uniform float uMirror; uniform float uAO; uniform float uEdge; uniform float uShade;
void main(){
  bool front=gl_FrontFacing;
  float s=vST.x, t=vST.y;
  vec3 col;
  if(front){ float u=(uMirror<0.5)?s:1.0-s; col=texture2D(uFront,vec2(u,t)).rgb; }
  else     { float u=(uMirror<0.5)?1.0-s:s; col=texture2D(uBack ,vec2(u,t)).rgb; }
  vec3 n=normalize(vec3(vN.x,0.0,vN.y)); if(!front) n=-n;
  vec3 L=normalize(vec3(-0.50,0.0,0.87));
  float d=max(dot(n,L),0.0);
  float flatLight=0.64+0.38*L.z;
  float shade=mix(1.0,min((0.64+0.38*d)/flatLight,1.0),uShade);
  vec3 H=normalize(L+vec3(0.0,0.0,1.0));
  float sp=max(pow(max(dot(n,H),0.0),28.0)-pow(H.z,28.0),0.0)*0.04;
  float ao=1.0-uAO*exp(-s*9.0);
  col=col*shade*ao+vec3(sp,sp*0.97,sp*0.9);
  float e=max(smoothstep(0.988,1.0,s),max(1.0-smoothstep(0.0,0.006,t),smoothstep(0.994,1.0,t)));
  col=mix(col,vec3(0.97,0.95,0.90),e*0.5*uEdge);
  gl_FragColor=vec4(col,1.0);
}`;
  const VS_SH = `
attribute vec2 aPos; attribute float aH;
uniform vec4 uArea; uniform vec2 uShift; uniform float uW; uniform float uAlpha;
varying float vA;
void main(){
  vec2 q=aPos+uShift*aH;
  vec2 p=(q-uArea.xy)/uArea.zw;
  gl_Position=vec4(p.x*2.0-1.0, 1.0-p.y*2.0, 0.0, 1.0);
  float near=smoothstep(0.0,0.05*uW,aH);
  float far=1.0-0.85*smoothstep(0.15*uW,1.0*uW,aH);
  vA=uAlpha*near*far;
}`;
  const FS_SH = `
precision mediump float;
varying float vA;
void main(){ gl_FragColor=vec4(vec3(0.14,0.08,0.04)*vA, vA); }`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
    return sh;
  }
  function program(gl, vs, fs) {
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(pr, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || "link");
    return pr;
  }

  window.__ajTurn2D = false; try { localStorage.removeItem('efnotes-turn2d'); } catch (_) {}
  function initGL() {
    if (window.__ajTurn2D) return null;   // Ayarlar → Basit sayfa çevirme: yaprak ekran kartı (WebGL) olmadan çizilir
    if (GLS === false) return null;
    if (GLS && GLS.gl && !GLS.gl.isContextLost()) return GLS;
    try {
      const canvas = document.createElement("canvas");
      // Büyük ekranlı tablette çoklu örnekleme (antialias) GPU'yu çok yoruyordu; orada kapalı, telefonda açık
      const big = (window.innerWidth * window.innerHeight * Math.pow(Math.min(window.devicePixelRatio || 1, MAX_RATIO), 2)) > 2.6e6;
      const opts = { alpha: true, premultipliedAlpha: true, antialias: !big, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "high-performance" };
      let gl = canvas.getContext("webgl2", opts), v2 = true;
      if (!gl) { gl = canvas.getContext("webgl", opts); v2 = false; }
      if (!gl) { GLS = false; return null; }
      const leaf = program(gl, VS_LEAF, FS_LEAF);
      const sh = program(gl, VS_SH, FS_SH);
      const vbo = gl.createBuffer();
      const ibo = gl.createBuffer();
      const idx = new Uint16Array(COLS * ROWS * 6);
      let k = 0;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const a = r * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = d;
        idx[k++] = b; idx[k++] = e; idx[k++] = d;
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      GLS = {
        canvas, gl, v2, leaf, sh, vbo, ibo,
        verts: new Float32Array((COLS + 1) * (ROWS + 1) * 7),
        loc: {
          leaf: { aPos: gl.getAttribLocation(leaf, "aPos"), aST: gl.getAttribLocation(leaf, "aST"), aN: gl.getAttribLocation(leaf, "aN"),
                  uArea: gl.getUniformLocation(leaf, "uArea"), uFront: gl.getUniformLocation(leaf, "uFront"), uBack: gl.getUniformLocation(leaf, "uBack"),
                  uMirror: gl.getUniformLocation(leaf, "uMirror"), uAO: gl.getUniformLocation(leaf, "uAO"), uEdge: gl.getUniformLocation(leaf, "uEdge"), uShade: gl.getUniformLocation(leaf, "uShade") },
          sh: { aPos: gl.getAttribLocation(sh, "aPos"), aH: gl.getAttribLocation(sh, "aH"),
                uArea: gl.getUniformLocation(sh, "uArea"), uShift: gl.getUniformLocation(sh, "uShift"),
                uW: gl.getUniformLocation(sh, "uW"), uAlpha: gl.getUniformLocation(sh, "uAlpha") }
        }
      };
      canvas.addEventListener("webglcontextlost", () => { GLS = null; });
      return GLS;
    } catch (err) {
      console.warn("WebGL kullanılamadı, yedek animasyon kullanılacak:", err);
      GLS = false;
      return null;
    }
  }

  function makeTexture(g, img) {
    const { gl, v2 } = g;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const src = img || (() => { const c = newCanvas(2, 2); const x = c.getContext("2d"); x.fillStyle = PAPER; x.fillRect(0, 0, 2, 2); return c; })();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (v2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return tex;
  }

  /* Yaprağın bükülmüş ağını hesaplar. tau: 0..1 doğrusal zaman. */
  function fillMesh(S, tau, geo) {
    const g = GLS, V = g.verts;
    const { W, H, cx, cy, ty } = geo, off = geo.off || 0;
    const dir = S.next ? 1 : -1;
    // Perspektif büyütmesi yok: yaprak dönerken defterin sayfa sınırlarının (yatay ve dikey) dışına hiç taşmaz
    const ds = W / COLS;
    let o = 0;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS;
      const tauRow = clamp(tau * (1 + ROW_LEAD) - ROW_LEAD * (1 - t), 0, 1);   // alt satır (t=1) önde
      const thOuter = Math.PI * smooth5(tauRow);
      const thHinge = Math.PI * smooth5(clamp(tauRow * (1 + HINGE_LAG) - HINGE_LAG, 0, 1));
      let X = 0, Z = 0;
      for (let c = 0; c <= COLS; c++) {
        const s = c / COLS;
        if (c > 0) {
          const sm = (c - 0.5) / COLS;
          const thm = thHinge + (thOuter - thHinge) * Math.pow(sm, 1.5);
          X += ds * Math.cos(thm);
          Z += ds * Math.sin(thm);
        }
        const th = thHinge + (thOuter - thHinge) * Math.pow(s, 1.5);
        V[o++] = cx + dir * (X + off * Math.cos(thHinge));
        V[o++] = ty + t * H;
        V[o++] = s; V[o++] = t;
        V[o++] = -dir * Math.sin(th);
        V[o++] = Math.cos(th);
        V[o++] = Z;
      }
    }
    return V;
  }

  function drawLeafGL(S, tau, geo) {
    const g = GLS, gl = g.gl, G = S.gl;
    const cvs = g.canvas;
    gl.viewport(0, 0, cvs.width, cvs.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    const V = fillMesh(S, tau, geo);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, V, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibo);
    const A = S.area, area = [A.left, A.top, A.width, A.height];
    const stride = 28, count = COLS * ROWS * 6;

    // 1) Yaprağın alttaki sayfaya düşen yumuşak gölgesi (iki geçiş: geniş + dar)
    gl.useProgram(g.sh);
    const ls = g.loc.sh;
    gl.enableVertexAttribArray(ls.aPos); gl.vertexAttribPointer(ls.aPos, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(ls.aH);   gl.vertexAttribPointer(ls.aH, 1, gl.FLOAT, false, stride, 24);
    if (g.loc.leaf.aST >= 0) gl.disableVertexAttribArray(g.loc.leaf.aST);
    if (g.loc.leaf.aN >= 0) gl.disableVertexAttribArray(g.loc.leaf.aN);
    gl.uniform4f(ls.uArea, area[0], area[1], area[2], area[3]);
    gl.uniform1f(ls.uW, geo.W);
    gl.frontFace(S.next ? gl.CW : gl.CCW);
    gl.disable(gl.CULL_FACE);
    const pass = [[0.95, 0.045], [0.55, 0.06], [0.22, 0.09]];       // [kayma çarpanı, alfa]
    // Gölge yalnızca sayfaların üstüne düşsün (kapağa / arka plana taşmasın)
    const Lq = geo.Lr, Rq = geo.Rr, rt = S.ratio || 1;
    let scissor = false;
    try {
      const x0 = Math.min(Lq.left, Rq.left), x1 = Math.max(Lq.left + Lq.width, Rq.left + Rq.width), y0 = Rq.top, h0 = Rq.height;
      const sx = Math.round((x0 - A.left) * rt), sw = Math.round((x1 - x0) * rt), sh = Math.round(h0 * rt), sy = Math.round(cvs.height - (y0 - A.top) * rt - sh);
      if (sw > 0 && sh > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, sw, sh); scissor = true; }
    } catch (_) {}
    for (const [shift, alpha] of pass) {
      gl.uniform2f(ls.uShift, shift * 0.55, shift * 0.40);
      gl.uniform1f(ls.uAlpha, alpha * landing(S, S.tau == null ? 1 : S.tau));
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    if (scissor) gl.disable(gl.SCISSOR_TEST);
    gl.disableVertexAttribArray(ls.aH);

    // 2) Yaprağın kendisi
    gl.useProgram(g.leaf);
    const ll = g.loc.leaf;
    gl.enableVertexAttribArray(ll.aPos); gl.vertexAttribPointer(ll.aPos, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(ll.aST);  gl.vertexAttribPointer(ll.aST, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(ll.aN);   gl.vertexAttribPointer(ll.aN, 2, gl.FLOAT, false, stride, 16);
    gl.uniform4f(ll.uArea, area[0], area[1], area[2], area[3]);
    gl.uniform1f(ll.uMirror, S.next ? 0 : 1);
    // Kapak açılıp kapanırken yaprak yere inerken gölgeler son çeyrekte tamamen kaybolur (ortadaki çizgide koyu şerit kalmasın)
    const land = landing(S, tau);
    gl.uniform1f(ll.uAO, 0.22 * Math.sin(Math.PI * clamp(tau, 0, 1)) * land);
    gl.uniform1f(ll.uShade, land);
    // Kâğıt kenarındaki açık çizgi yalnızca yaprak kalkınca görünür (başta/sonda sayfa düz ve gerçek sayfayla aynı kalsın)
    { const k = clamp(tau, 0, 1); gl.uniform1f(ll.uEdge, Math.min(1, k / 0.08) * Math.min(1, (1 - k) / 0.08)); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.front); gl.uniform1i(ll.uFront, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.back);  gl.uniform1i(ll.uBack, 1);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(ll.aST); gl.disableVertexAttribArray(ll.aN);
  }

  /* ================= 2B yedek yol ================= */
  function roundRectPath(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath(); ctx.rect(x, y, w, h);
  }

  function geometryAt(S, e) {
    const Lr = lerpRect(S.O.L, S.N.L, e), Rr = lerpRect(S.O.R, S.N.R, e);
    const bk = lerpRect(S.O.book, S.N.book, e);
    const W = Rr.width, H = Rr.height;
    const cx = (Lr.left + Lr.width + Rr.left) / 2;
    // Yaprak menteşesi orta birleşim çizgisi (cx); yaprağın iç kenarı gerçek sayfanın iç kenarından başlar (sayfalar 1px üst üste)
    const off = S.next ? Rr.left - cx : cx - (Lr.left + Lr.width);
    return { Lr, Rr, bk, W, H, e, cx, off, cy: Rr.top + H / 2, ty: Rr.top };
  }

  /* Kitap zemini + altta kalan sayfalar + cilt gölgesi (2B tuvale) */
  function drawBase(S, geo) {
    const { base, ratio, area } = S;
    const ctx = base.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, base.width, base.height);
    ctx.setTransform(ratio, 0, 0, ratio, -area.left * ratio, -area.top * ratio);
    const { Lr, Rr, bk, W, H, cx, ty } = geo;
    if (S.keep) {
      // Gerçek kitapta zaten aynısı görünen sayfa çizilmez (o taraf animasyon boyunca da tam keskin kalır)
      // Kenarlar tam CSS pikseline içeri yuvarlanarak kırpılır (tarayıcı sayfa kutusunu yuvarlar): yarım piksel taşma çerçevede ince çizgi gibi görünmesin
      const inner = (img, r) => {
        const l = Math.ceil(r.left), t = Math.ceil(r.top), R = Math.floor(r.left + r.width), B = Math.floor(r.top + r.height);
        ctx.save(); ctx.beginPath(); ctx.rect(l, t, R - l, B - t); ctx.clip(); ctx.drawImage(img, r.left, r.top, r.width, r.height); ctx.restore();
      };
      if (S.underLImg && !S.sameL) inner(S.underLImg, Lr);
      if (S.underRImg && !S.sameR) inner(S.underRImg, Rr);
      return;
    }
    ctx.save();
    // Gölge, gerçek kitabın CSS gölgesinden okunur (tuval gölgesi ekran pikseliyle çalışır: oran ve ölçekle çarpılır)
    const shadows = [];
    if (!document.body.classList.contains("pg-details")) {
      try {
        const bs = getComputedStyle(book).boxShadow || "";
        const re = /((?:rgba?|color|hsla?)\([^)]*\)|#[0-9a-fA-F]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px(?:\s+(-?[\d.]+)px)?(\s+inset)?/g;
        let m; while ((m = re.exec(bs))) if (!m[6]) shadows.push({ c: m[1], x: +m[2], y: +m[3], b: +m[4], s: +(m[5] || 0) });
      } catch (_) {}
    }
    const sc = S.sc || 1;
    const rad = (function () { try { return parseFloat(getComputedStyle(book).borderTopLeftRadius) || 8; } catch (_) { return 8; } })() * sc;
    // Kitabın ekrandaki ölçeği (küçültme modunda <1): çerçeve kalınlığı ve köşeler gerçek kitapla aynı ölçekte çizilir

    ctx.fillStyle = (function () { try { return getComputedStyle(document.querySelector('.book') || document.body).backgroundColor || BOOK_BG; } catch (_) { return BOOK_BG; } })();
    if (shadows.length) {
      for (const sh of shadows) {
        ctx.save();
        ctx.shadowColor = sh.c; ctx.shadowBlur = sh.b * sc * ratio; ctx.shadowOffsetX = sh.x * sc * ratio; ctx.shadowOffsetY = sh.y * sc * ratio;
        const sp = sh.s * sc;
        roundRectPath(ctx, bk.left - sp, bk.top - sp, bk.width + 2 * sp, bk.height + 2 * sp, rad + sp); ctx.fill();
        ctx.restore();
      }
    }
    roundRectPath(ctx, bk.left, bk.top, bk.width, bk.height, rad);
    ctx.fill();
    ctx.restore();
    try {
      if (document.body.classList.contains('pg-details')) {
        ctx.save();
        ctx.strokeStyle = '#3a2f55';
        try { const c = window.ajandaCover && window.ajandaCover(); if (c) ctx.strokeStyle = c; } catch (_) {}
        ctx.fillStyle = ctx.strokeStyle; roundRectPath(ctx, bk.left - 7 * sc, bk.top - 7 * sc, bk.width + 14 * sc, bk.height + 14 * sc, 17 * sc); ctx.fill(); roundRectPath(ctx, bk.left, bk.top, bk.width, bk.height, 10 * sc); ctx.fill();
        ctx.restore();
        const layer = (r, dir) => { for (let i = 3; i >= 1; i--) { ctx.fillStyle = i === 2 ? '#cfc6b3' : '#f7f3ea'; ctx.fillRect(r.left + dir * i, r.top + i, r.width, r.height); } };
      }
    } catch (_) {}
    // Kapak sayfasının kendi gölgesi (gerçek kitapta kapakta var): kapak yerleşimine yaklaştıkça belirir
    try {
      const e = geo.e == null ? 0 : geo.e;
      for (const [str, w] of [[S.O.psh, 1 - e], [S.N.psh, e]]) {
        if (!str || str === "none" || w <= 0.01) continue;
        const re = /((?:rgba?|color|hsla?)\([^)]*\)|#[0-9a-fA-F]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px(?:\s+(-?[\d.]+)px)?(\s+inset)?/g;
        let m; const sc = S.sc || 1;
        while ((m = re.exec(str))) {
          if (m[6]) continue;
          // Gölge sol sayfanın üstüne düşmez: kapak açılırken sol sayfada (ortadaki çizgi boyunca) koyu şerit bırakıyordu
          ctx.save(); roundRectPath(ctx, bk.left, bk.top, bk.width, bk.height, 8 * sc); if (!S.O.cover || !S.N.cover) ctx.rect(Lr.left, Lr.top, Lr.width, Lr.height); ctx.clip('evenodd'); ctx.globalAlpha = w; ctx.fillStyle = PAPER;
          ctx.shadowColor = m[1]; ctx.shadowBlur = +m[4] * sc * ratio; ctx.shadowOffsetX = +m[2] * sc * ratio; ctx.shadowOffsetY = +m[3] * sc * ratio;
          ctx.fillRect(Rr.left, Rr.top, Rr.width, Rr.height); ctx.restore();
        }
      }
    } catch (_) {}
    // İki sayfanın birleştiği çizgide yarım piksellik aralıktan koyu kitap zemini görünmesin (kapak açılırken ortada titreyen çizgi)
    try {
      const ee = geo.e == null ? 1 : geo.e;
      const spread = S.O.cover === S.N.cover ? !S.N.cover : (S.N.cover ? ee < 0.5 : ee > 0.5);
      if (spread && Rr && Rr.width) { ctx.fillStyle = PAPER; ctx.fillRect(Rr.left - 2, Rr.top, 4, Rr.height); }
    } catch (_) {}
    if (S.underLImg) ctx.drawImage(S.underLImg, Lr.left, Lr.top, Lr.width, Lr.height);
    if (S.underRImg) ctx.drawImage(S.underRImg, Rr.left, Rr.top, Rr.width, Rr.height);
    const g = Math.max(14, W * 0.05);
    return;   // gerçek kitapta cilt gölgesi yok; bitişte fark titreme gibi görünüyordu
    if (S.underLImg) {
      const gl = ctx.createLinearGradient(cx - g, 0, cx, 0);
      gl.addColorStop(0, "rgba(70,45,30,0)"); gl.addColorStop(1, "rgba(70,45,30,0.13)");
      ctx.fillStyle = gl; ctx.fillRect(cx - g, ty, g, H);
    }
    if (S.underRImg) {
      const gr = ctx.createLinearGradient(cx, 0, cx + g, 0);
      gr.addColorStop(0, "rgba(70,45,30,0.13)"); gr.addColorStop(1, "rgba(70,45,30,0)");
      ctx.fillStyle = gr; ctx.fillRect(cx, ty, g, H);
    }
  }

  /* Yedek yaprak: perspektifli dilimler, aynı tuvale çizilir. theta: 0..PI */
  function drawLeafStrips(S, theta, geo) {
    const { base, ratio, next, area } = S;
    const ctx = base.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, -area.left * ratio, -area.top * ratio);
    const { Lr, Rr, W, H, cx, cy, ty } = geo;
    const s = next ? 1 : -1;
    const N = STRIPS, du = W / N, D = W * 5;
    const lam = 0.5 * (1 - theta / Math.PI);
    const persp = z => 1;   // perspektif büyütmesi yok: sayfa sınırları dışına taşmaz
    const P = [{ X: 0, Z: 0 }], phis = [];
    let X = 0, Z = 0;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const phi = theta * (1 - lam * t);
      phis.push(phi);
      X += du * Math.cos(phi);
      Z += du * Math.sin(phi);
      P.push({ X, Z });
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(Lr.left, ty, Lr.width, H);
    ctx.rect(Rr.left, ty, Rr.width, H);
    ctx.clip();
    const fade = 1 - clamp((theta - 2.5) / (Math.PI - 2.5), 0, 1);
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[i + 1];
      const a = 0.2 * clamp(((p.Z + q.Z) / 2) / (W * 0.45), 0, 1) * fade;
      if (a < 0.008) continue;
      const x0 = cx + s * (p.X + p.Z * 0.38), x1 = cx + s * (q.X + q.Z * 0.38);
      ctx.fillStyle = "rgba(40,24,14," + a.toFixed(3) + ")";
      ctx.fillRect(Math.min(x0, x1), ty + H * 0.015, Math.abs(x1 - x0), H * 0.97);
    }
    ctx.restore();
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[i + 1];
      const kp = persp(p.Z), kq = persp(q.Z);
      const oh = (geo.off || 0) * Math.cos(theta), xa = cx + s * (p.X * kp + oh), xb = cx + s * (q.X * kq + oh);
      const hAvg = H * (kp + kq) / 2;
      const top = cy - hAvg / 2;
      const facingFront = Math.cos(phis[i]) >= 0;
      const img = facingFront ? S.frontImg : S.backImg;
      const u0 = i * du, u1 = (i + 1) * du;
      const srcFrom = facingFront ? (next ? u0 : W - u1) : (next ? W - u1 : u0);
      const dl = Math.min(xa, xb), dw = Math.abs(xb - xa) + 0.7;
      if (img) {
        const k = img.width / W;
        const sx0 = Math.round(srcFrom * k), sx1 = Math.round((srcFrom + du) * k);
        ctx.drawImage(img, sx0, 0, Math.max(1, sx1 - sx0), img.height, dl, top, dw, hAvg);
      } else {
        ctx.fillStyle = PAPER;
        ctx.fillRect(dl, top, dw, hAvg);
      }
      const flat = Math.abs(Math.cos(phis[i]));
      const shade = ((facingFront ? 0 : 0.05) + 0.2 * (1 - flat)) * landing(S, S.tau == null ? 1 : S.tau);
      if (shade > 0.004) {
        ctx.fillStyle = "rgba(55,35,22," + shade.toFixed(3) + ")";
        ctx.fillRect(dl, top, Math.abs(xb - xa), hAvg);
      }
    }
    if (theta > 0.02 && theta < Math.PI - 0.02) {
      const q = P[N], k = persp(q.Z), xe = cx + s * q.X * k, hE = H * k;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(xe - 0.5, cy - hE / 2, 1, hE);
    }
  }

  /* ================= Sahne ================= */
  // Sayfa çevrilirken araç çubuğunun buzlu cam bulanıklığı kapatılır: altındaki sayfa her karede değiştiği için
  // bulanıklık her karede yeniden hesaplanıyordu (APK'da kare atlamasının sebebi). Çevirme bitince geri gelir.
  let blurT = 0;
  function turnBlurOff(on) {
    if (!document.getElementById('ajTurnBlurCss')) { const st = document.createElement('style'); st.id = 'ajTurnBlurCss'; st.textContent = 'html body.aj-turning *:not(#ajx1):not(#ajx2):not(#ajx3):not(#ajx4){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'; document.head.appendChild(st); }
    clearTimeout(blurT);
    if (on) { document.body.classList.add('aj-turning'); blurT = setTimeout(() => document.body.classList.remove('aj-turning'), 4000); }
    else blurT = setTimeout(() => document.body.classList.remove('aj-turning'), 120);
  }
  async function buildScene(direction, destination) {
    const __T = window.__ajTS = { t0: performance.now(), f: 0, gaps: [], work: 0, last: 0 };
    turnBlurOff(true);
    if (FADING) { try { FADING.wrap.remove(); disposeScene(FADING); } catch (_) {} FADING = null; }
    const next = direction === "next";
    const NC = (typeof ajNC === "function" && ajNC());   // kapaksız defter: 1. sayfa sol sayfadır, kapak geçişi yok
    const cover = current === 1 && !NC;
    const toCover = destination === 1 && !NC;
    const O = layoutNow();
    const N = (cover === toCover) ? O : layoutIf(toCover);
    // 3x keskinlik yalnızca tuval makul boyuttaysa (telefon); büyük ekranda 2x yeterli ve akıcı
    const ratio = sceneRatio();

    const lOld = cover ? 0 : current;
    const rOld = cover ? 1 : current + 1;
    const lNew = toCover ? 0 : destination;
    const rNew = toCover ? 1 : destination + 1;

    const front  = next ? rOld : lOld;     // dönen yaprağın ön yüzü
    const back   = next ? lNew : rNew;     // dönen yaprağın arka yüzü
    const underL = next ? lOld : lNew;     // sol tarafta altta kalan sayfa
    const underR = next ? rNew : rOld;     // sağ tarafta altta kalan sayfa

    const need = [front, back, underL, underR].filter(Boolean);
    { const a = performance.now(); if (typeof window.studioPrepare === "function") { try { await window.studioPrepare(need); } catch (_) {} } __T.sp = performance.now() - a; }

    const existingIndex = n => {
      if (!n) return -1;
      if (O.cover) return n === 1 ? 0 : -1;
      if (n === current) return 0;
      if (n === current + 1) return 1;
      return -1;
    };
    // Hedef sayfanın CSS boyutu (önbellek anahtarı gerçek sayfayla aynı olsun)
    const scrScale = (typeof zoom === "number" && zoom < 0.99) ? zoom : 1;
    const cssFor = n => {
      if (cover === toCover) { const slot = toCover ? 0 : (((n - destination) % 2 + 2) % 2 === 0 ? 0 : 1); if (n === lNew || n === rNew) return { width: pages[slot].clientWidth, height: pages[slot].clientHeight }; const slot2 = (((n - current) % 2 + 2) % 2 === 0 ? 0 : 1); return { width: pages[slot2].clientWidth, height: pages[slot2].clientHeight }; }
      const S = window.__ajSizes || {};
      if (toCover && n === 1 && S.c) return S.c;
      if (!toCover && n === lNew && S.l) return S.l;
      if (!toCover && n === rNew && S.r) return S.r;
      // İlk kapak açılışında iki sayfa düzeninin ölçüleri henüz kaydedilmemiştir: sol sayfa için sağ sayfanın ölçüsü kullanılıyordu.
      // Sol sayfa farklı boyuttaysa görüntü kenarında boşluk kalıyor, ortadaki çizgide koyu şerit görünüyordu.
      if (!toCover && n === lNew && N.L && N.L.width) return { width: Math.round(N.L.width / scrScale), height: Math.round(N.L.height / scrScale) };
      return { width: Math.round(N.R.width / scrScale), height: Math.round(N.R.height / scrScale) };
    };
    const getImage = async n => {
      if (!n) return null;
      const i = existingIndex(n);
      if (i >= 0) return frontImage(i, n);
      const side = (toCover && n === 1) ? null : ((n === lNew || n === lOld) ? "L" : "R");
      return cachedPageImage(n, N.R.width, N.R.height, ratio, cssFor(n), side);
    };

    const __ia = performance.now();
    const [frontImg, backImg, underLImg, underRImg] = (await Promise.all([
      getImage(front), getImage(back), getImage(underL), getImage(underR)
    ])).map((c, k) => coverFix(c, [front, back, underL, underR][k]));
    __T.img = performance.now() - __ia;

    // Tuval alanı: eski ve yeni kitap kutusu + perspektif payı, kitabın bulunduğu alanla sınırlı
    const vw = window.innerWidth, vh = window.innerHeight;
    const ub = {
      left: Math.min(O.book.left, N.book.left, O.L.left, N.L.left),
      top: Math.min(O.book.top, N.book.top),
      right: Math.max(O.book.left + O.book.width, N.book.left + N.book.width),
      bottom: Math.max(O.book.top + O.book.height, N.book.top + N.book.height)
    };
    const padX = Math.round(N.R.width * 0.12), padY = Math.round(N.R.height * 0.16);
    const area = {
      left: Math.max(0, Math.floor(ub.left - padX)),
      top: Math.max(0, Math.floor(ub.top - padY)),
      right: Math.min(vw, Math.ceil(ub.right + padX)),
      bottom: Math.min(vh, Math.ceil(ub.bottom + padY))
    };
    const vr = book.parentElement ? rectOf(book.parentElement) : null;
    if (vr) {
      area.left = Math.max(area.left, Math.floor(vr.left));
      area.top = Math.max(area.top, Math.floor(vr.top));
      area.right = Math.min(area.right, Math.ceil(vr.left + vr.width));
      area.bottom = Math.min(area.bottom, Math.ceil(vr.top + vr.height));
    }
    area.width = Math.max(1, area.right - area.left);
    area.height = Math.max(1, area.bottom - area.top);

    const wrap = document.createElement("div");
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.cssText =
      "position:fixed;left:" + area.left + "px;top:" + area.top + "px;width:" + area.width +
      "px;height:" + area.height + "px;z-index:2147483000;pointer-events:none;opacity:1;transition:opacity .16s ease;";
    const baseCanvas = newCanvas(area.width * ratio, area.height * ratio);
    baseCanvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;";
    wrap.appendChild(baseCanvas);

    const S = { wrap, base: baseCanvas, ratio, next, area, O, N, frontImg, backImg, underLImg, underRImg, gl: null, useGL: false };
    // Yerleşim değişmiyorsa (kapak dışı çevirme) gerçek kitap görünür kalır: çerçeve, gölge, cilt gerçek DOM'dan gelir;
    // tuvale yalnızca sayfalar ve yaprak çizilir. Başta ve sonda taklit edilen hiçbir şey olmadığından sıçrama olmaz.
    S.keep = O.cover === N.cover && !O.cover;
    if (S.keep) { wrap.dataset.keep = '1'; S.sameL = next; S.sameR = !next; }   // ileri: sol sayfa değişmeden kalır; geri: sağ
    S.sc = (typeof zoom === "number" && zoom < 0.99) ? zoom : 1;   // kitabın ekran ölçeği (küçültme modu)
    // Gerçek kitaptaki CSS filtresi (okuma modu tonları, gölge) tuvale de uygulanır; yoksa yaprak farklı renkte görünür.
    try {
      let f = getComputedStyle(book).filter || "none";
      if (f !== "none") {
        const parts = f.match(/[a-z-]+\((?:[^()]|\([^()]*\))*\)/g) || [];
        const out = parts.filter(p => !(S.keep && p.startsWith("drop-shadow"))).map(p => p.startsWith("drop-shadow") ? p.replace(/(-?[\d.]+)px/g, (m, v) => (v * S.sc) + "px") : p);
        if (out.length) { if (S.keep) wrap.style.filter = out.join(" "); else baseCanvas.style.filter = out.filter(p => p.startsWith("drop-shadow")).join(" ") || "none", wrap.style.filter = out.filter(p => !p.startsWith("drop-shadow")).join(" ") || "none"; }
      }
    } catch (_) {}

    // WebGL hazırlığı (olmazsa yedek yol kullanılır)
    const g = initGL();
    if (g) {
      try {
        g.canvas.width = baseCanvas.width;
        g.canvas.height = baseCanvas.height;
        g.canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;";
        wrap.appendChild(g.canvas);
        const ef = TEXC.get(frontImg), eb = TEXC.get(backImg), tf = ef && ef.gl === g.gl ? ef.tex : null, tb = eb && eb.gl === g.gl ? eb.tex : null;
        S.gl = { front: tf || makeTexture(g, frontImg), back: tb || makeTexture(g, backImg), ownF: !tf, ownB: !tb };
        S.useGL = true;
      } catch (err) {
        console.warn("WebGL sahnesi kurulamadı, yedek yol:", err);
        S.useGL = false;
        if (g.canvas.parentNode === wrap) wrap.removeChild(g.canvas);
      }
    }
    try { __T.tex = (S.gl ? (S.gl.ownF ? 1 : 0) + (S.gl.ownB ? 1 : 0) : 0); __T.prep = performance.now() - __T.t0; __T.gl = !!S.useGL; __T.w = S.base.width; __T.h = S.base.height; } catch (_) {}
    return S;
  }

  let glShrinkT = 0;
  function disposeScene(S) {
    turnBlurOff(false);
    // Bellek: çevirme bittikten bir süre sonra WebGL tuvalinin (ekran boyutunda) belleği bırakılır; sonraki çevirmede yeniden boyutlanır
    clearTimeout(glShrinkT); glShrinkT = setTimeout(() => { try { if ((typeof turning !== "undefined" && turning) || FADING) return; if (GLS && GLS.canvas && GLS.canvas.width > 1) { GLS.canvas.width = 1; GLS.canvas.height = 1; } } catch (_) {} }, 1500);
    // sahnenin ekran boyutundaki zemin tuvali de hemen bırakılır (çöp toplamayı beklemeden)
    try { if (S && S.base && !S.base.isConnected) { S.base.width = 0; S.base.height = 0; } } catch (_) {}
    try {
      const T = window.__ajTS;
      if (T && T.f > 3) {
        const g = T.gaps.slice().sort((a, b) => a - b), med = g[Math.floor(g.length / 2)] || 16;
        window.__ajTurnLast = { gl: T.gl, fps: Math.round(1000 / med), worst: Math.round(g[g.length - 1] || 0), slow: g.filter(x => x > 34).length, frames: T.f, prep: Math.round(T.prep || 0), sp: Math.round(T.sp || 0), img: Math.round(T.img || 0), tex: T.tex || 0, at: T.gaps.map((x, k) => x > 34 ? k : -1).filter(k => k >= 0).slice(0, 6).join(','), work: Math.round(T.work / T.f * 10) / 10, w: T.w, h: T.h };
      }
      window.__ajTS = null;
    } catch (_) {}
    try {
      if (S.gl && GLS && GLS.gl && !GLS.gl.isContextLost()) {
        if (S.gl.ownF !== false) GLS.gl.deleteTexture(S.gl.front);
        if (S.gl.ownB !== false) GLS.gl.deleteTexture(S.gl.back);
      }
    } catch (_) {}
  }

  function landing(S, tau) {
    if (!S || !S.O || !S.N || S.O.cover === S.N.cover) return 1;
    const k = clamp((tau - 0.5) / 0.35, 0, 1); return 1 - k * k * (3 - 2 * k);
  }
  /* tau: 0..1 doğrusal zaman. */
  // ölçüm: son sayfa çevirmenin kare aralıkları (Ayarlar → Sayfa çevirme ölçümü)
  function renderFrame(S, tau) {
    const T = window.__ajTS, n = performance.now();
    if (T) { if (T.last) T.gaps.push(n - T.last); T.last = n; }
    try { return renderFrame0(S, tau); } finally { if (T) { T.work += performance.now() - n; T.f++; } }
  }
  function renderFrame0(S, tau) {
    S.tau = tau;
    // Son %10'da yaprak yavaşça kaybolur ve altındaki gerçek sayfa (zaten yeni sayfa) görünür:
    // tuval ile tarayıcının sayfa kenarını piksele oturtması arasındaki yarım piksellik fark bitişte sıçrama yapmaz.
    if (S.keep && S.realNew) {
      const FO = 0.9;
      if (tau >= FO) {
        if (!S.fadeOut) { S.fadeOut = true; S.sameL = true; S.sameR = true; S.baseDrawn = false; }
        S.wrap.style.opacity = String(clamp((1 - tau) / (1 - FO), 0, 1));
      }
    }
    const e = smooth5(tau);                          // kapak ↔ iki sayfa yerleşim geçişi
    const geo = geometryAt(S, e);
    // WebGL yolunda yerleşim sabitse zemin yalnızca bir kez çizilir
    if (!S.useGL || S.O.cover !== S.N.cover || !S.baseDrawn) { drawBase(S, geo); S.baseDrawn = true; }
    if (S.useGL) drawLeafGL(S, tau, geo);
    else drawLeafStrips(S, Math.PI * smooth5(tau), geo);
  }

  /* Son kare: yaprak (WebGL ağı) yerine sayfalar tam yerlerine düz çizilir; gerçek kitaba geçişte 1 piksel bile kayma olmaz. */
  function renderSettled(S, done) {
    try {
      if (S.fadeOut && done) {
        // Gerçek kitap yeni sayfaları zaten gösteriyor: tuval tamamen boşalır, kaldırılması ekranda hiçbir şey değiştirmez
        const x = S.base.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S.base.width, S.base.height);
        if (S.useGL && GLS && GLS.canvas) GLS.canvas.style.visibility = "hidden";
        return;
      }
      const geo = geometryAt(S, done ? 1 : 0);
      const L0 = S.underLImg, R0 = S.underRImg;
      const sL = S.sameL, sR = S.sameR;
      if (done) { if (S.next) { S.underLImg = S.backImg; S.sameL = false; } else { S.underRImg = S.backImg; S.sameR = false; } }
      else { if (S.next) { S.underRImg = S.frontImg; S.sameR = true; } else { S.underLImg = S.frontImg; S.sameL = true; } }
      drawBase(S, geo);
      S.sameL = sL; S.sameR = sR;
      S.underLImg = L0; S.underRImg = R0;
      if (S.useGL && GLS && GLS.canvas) GLS.canvas.style.visibility = "hidden";
    } catch (_) {}
  }

  function play(S) {
    return new Promise(resolve => {
      // Sanal saat: bir kare gecikirse (doku yükleme vb.) yaprak ileri sıçramaz, kaldığı yerden devam eder.
      let t = 0, last = 0;
      const step = now => {
        if (!last) last = now;
        t += Math.min(now - last, 100); last = now;
        const k = clamp(t / DURATION, 0, 1);
        if (k < 1) { renderFrame(S, k); requestAnimationFrame(step); } else { renderSettled(S, true); S.done = true; resolve(); }
      };
      renderFrame(S, 0);
      requestAnimationFrame(() => requestAnimationFrame(step));
    });
  }

  /* Yakınlaşmışken çevirmeden önce kitap yumuşakça tam görünüme döner (ani sıçrama yerine ~0,22 sn) */
  function zoomOutSmooth() {
    return new Promise(res => {
      try { if (typeof dropHD === "function") dropHD(); } catch (_) {}
      const z0 = zoom, x0 = panX, y0 = panY, T = 220; let t0 = 0;
      const step = now => {
        if (!t0) t0 = now;
        const k = clamp((now - t0) / T, 0, 1), e = 1 - Math.pow(1 - k, 3);
        zoom = lerp(z0, 1, e); panX = lerp(x0, 0, e); panY = lerp(y0, 0, e);
        try { writeTransform(); } catch (_) {}
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
  }

  /* app.js'teki işlevin yerine geçer; düğmeler ve parmak kaydırma bunu adıyla çağırır. */
  /* Küçültme modunda (zoom<1) sayfa çevirince mod korunur */
  const smallZ = () => (typeof zoom === "number" && zoom < 0.99) ? zoom : 0;
  const afterSpread = z => { if (!z) return; try { zoom = z; panX = (1 - z) * baseRect.width / 2; panY = (1 - z) * baseRect.height / 2; applyTransform(true); } catch (_) {} };

  /* Aynı düzende çevirmede gerçek kitap animasyon sürerken yeni sayfalara geçirilir; tuval eski sayfayı onun üstüne çizer.
     Böylece animasyon bittiğinde ekrandaki görüntü zaten gerçek kitaptır: bitişte çizgi/oturma sıçraması olmaz. */
  async function swapEarly(S, dest, getTau) {
    // Gerçek kitap yenilenirken (sayfalar tek tek değişir) tuval iki alt sayfayı da kendisi çizer: yarım değişim görünmez.
    S.sameL = false; S.sameR = false; S.baseDrawn = false;
    if (!S.done) renderFrame(S, getTau());
    current = dest;
    await spread();
    // Gerçek kitap artık yeni sayfaları gösteriyor: tuval yalnızca hâlâ eski görünmesi gereken tarafı çizer.
    S.realNew = true;
    S.sameL = !S.next; S.sameR = S.next; S.baseDrawn = false;
    if (!S.done) renderFrame(S, getTau());
  }

  window.animatePageTurn = async function animatePageTurn(direction) {
    if (!pdf || turning || active) return;
    const destination = direction === "next" ? nextNumber() : previousNumber();
    if (destination < 1 || destination > pdf.numPages) return;
    const KZ = smallZ();
    turning = true;
    clearTimeout(renderTimer);
    cancelTiles();
    let scene = null, early = null;
    try {
      if (zoom > 1.01) { await zoomOutSmooth(); resetZoom(); await nextFrame(); await nextFrame(); }
      if (!reduceMotion()) {
        scene = await buildScene(direction, destination);
        document.body.appendChild(scene.wrap);
        renderFrame(scene, 0);
        if (!scene.keep) book.style.opacity = "0";              // kapak geçişinde gerçek kitap tuvalle değiştirilir
        if (scene.keep) { const sc0 = scene; early = swapEarly(sc0, destination, () => sc0.tau || 0).then(() => true, e => { console.error(e); return false; }); }
        await play(scene);
        if (early) early = await early;
      }
    } catch (e) {
      console.error("Sayfa geçişi animasyonu çalışmadı, sayfa doğrudan değiştiriliyor:", e);
    } finally {
      try {
        if (early && typeof early.then === "function") early = await early;
        current = destination;
        if (early !== true) { if (!KZ) resetZoom(); await spread(); }
        afterSpread(KZ);
      } catch (e) {
        console.error("Sayfa açılamadı:", e);
      }
      book.style.opacity = "";
      turning = false;
      if (scene) {
        // Gerçek sayfa ekrana çizildikten sonra tuval bir anda kaldırılır (yarı saydam geçiş çift görüntü/titreme yapıyordu)
        // Sayfalar önbellekten zaten çizili: tuval aynı karede kaldırılır (kapak geçişinde gerçek kitap ile tuval
        // bir an üst üste gelip gölge koyulaşmasın).
        dropScene(scene, !scene.fadeOut);
      }
    }
  };


  /* Aynı düzende (kitap altta görünürken) tuval kısa bir geçişle kaybolur: tuval ile gerçek sayfanın
     piksel örneklemesindeki çok küçük fark anlık "titreme" yerine fark edilmeden kaybolur. */
  let FADING = null;
  function dropScene(scene, fade) {
    if (FADING) { try { FADING.wrap.remove(); disposeScene(FADING); } catch (_) {} FADING = null; }
    if (!fade || !scene.keep) { scene.wrap.remove(); disposeScene(scene); return; }
    FADING = scene;
    scene.wrap.style.pointerEvents = "none";
    scene.wrap.style.transition = "opacity 150ms linear";
    requestAnimationFrame(() => { scene.wrap.style.opacity = "0"; });
    setTimeout(() => { if (FADING === scene) { scene.wrap.remove(); disposeScene(scene); FADING = null; } }, 190);
  }
  /* ===== Parmakla sürükleyerek sayfa çevirme: yaprak parmağı izler ===== */
  let DR = null;   // {scene, dest, p}
  const settlePage = async dest => {
    try { const KZ = smallZ(); current = dest; if (!KZ) resetZoom(); await spread(); afterSpread(KZ); } catch (e) { console.error("Sayfa açılamadı:", e); }
  };
  window.ajandaTurnDrag = {
    async begin(direction) {
      if (!pdf || turning || active || reduceMotion() || window.__ajNoDrag) return false;
      const dest = direction === "next" ? nextNumber() : previousNumber();
      if (dest < 1 || dest > pdf.numPages) return false;
      turning = true; clearTimeout(renderTimer); cancelTiles();
      try {
        const scene = await buildScene(direction, dest);
        scene.wrap.style.visibility = "hidden";
        document.body.appendChild(scene.wrap);
        renderFrame(scene, 0);
        await nextFrame(); await nextFrame();          // ilk kare tuvale işlensin, siyah kare görünmesin
        renderFrame(scene, 0);
        // Yaprak ilk karede siyah çıkıyorsa (bazı cihazlarda WebGL dokusu) sürüklemeyi hiç başlatma.
        if (scene.useGL && GLS && GLS.gl && !window.__ajGLok) {
          try {
            const gl = GLS.gl, px = new Uint8Array(4), r = scene.O.R || scene.O.L;
            const cx = Math.round((r.left + r.width * 0.5 - scene.area.left) * scene.ratio), cy = Math.round(GLS.canvas.height - (r.top + r.height * 0.5 - scene.area.top) * scene.ratio);
            renderFrame(scene, 0); gl.readPixels(clamp(cx, 0, GLS.canvas.width - 1), clamp(cy, 0, GLS.canvas.height - 1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            if (!(px[3] > 200 && px[0] + px[1] + px[2] < 60)) window.__ajGLok = true;
            if (px[3] > 200 && px[0] + px[1] + px[2] < 60) { scene.wrap.remove(); disposeScene(scene); turning = false; window.__ajNoDrag = true; return false; }
          } catch (_) {}
        }
        scene.wrap.style.visibility = "";
        if (!scene.keep) book.style.opacity = "0";
        DR = { scene, dest, p: 0 };
        return true;
      } catch (e) { console.error(e); turning = false; book.style.opacity = ""; return false; }
    },
    // Parmak hareketi yumuşak takip edilir (ilk karede ve hızlı kaydırmada yaprak sıçramaz)
    set(p) {
      if (!DR) return;
      DR.target = clamp(p, 0, 0.985);
      if (DR.raf) return;
      const d = DR;
      const tick = () => {
        if (DR !== d) { d.raf = 0; return; }
        const diff = d.target - d.p;
        d.p = Math.abs(diff) < 0.002 ? d.target : d.p + diff * 0.38;
        renderFrame(d.scene, d.p);
        d.raf = d.p === d.target ? 0 : requestAnimationFrame(tick);
      };
      d.raf = requestAnimationFrame(tick);
    },
    async end(commit) {
      const d = DR; if (!d) return; DR = null; if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
      const from = d.p, to = commit ? 1 : 0, dur = Math.max(260, DURATION * Math.abs(to - from) * (commit ? 0.85 : 0.6));
      let early = null;
      const KZd = smallZ();
      if (commit && d.scene.keep) early = swapEarly(d.scene, d.dest, () => d.scene.tau || 0).then(() => true, e => { console.error(e); return false; });
      await new Promise(res => {
        const t0 = performance.now();
        const step = now => { const k = clamp((now - t0) / dur, 0, 1), e = k * (2 - k); if (k < 1) { renderFrame(d.scene, lerp(from, to, e)); requestAnimationFrame(step); } else { renderSettled(d.scene, !!commit); d.scene.done = true; res(); } };
        requestAnimationFrame(step);
      });
      if (early) early = await early;
      if (commit && early !== true) await settlePage(d.dest);
      else if (commit) afterSpread(KZd);
      book.style.opacity = "";
      turning = false;
      dropScene(d.scene, !!commit && !d.scene.fadeOut);
    }
  };
})();

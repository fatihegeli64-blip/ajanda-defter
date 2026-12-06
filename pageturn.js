/* AJANDA STUDIO - Gerçek sayfa çevirme animasyonu (sürüm 2)
   app.js'teki animatePageTurn işlevinin yerini alır. Tüm görünüm tek bir tuvalde çizilir;
   hiçbir CSS kuralına bağlı değildir. Kapaktan açılış ve kapağa dönüş de dahil.
   Sticker/metin/şekiller studio.js'in sunduğu studioPaintObjects ile yaprağa işlenir. */
(() => {
  "use strict";

  const PAPER = "#fffdf8";
  const BOOK_BG = "#e2d9cc";
  const STRIPS = 44;                                  // dilim sayısı: çoksa bükülme yumuşar
  const DURATION = Number(window.AJANDA_TURN_MS) || 780;
  const MAX_RATIO = 2;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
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

  /* ---------- Yerleşim ölçümü ---------- */
  function layoutFrom(cover, r0, r1, bookRect) {
    return cover
      ? { cover, book: bookRect, R: r0, L: { ...r0, left: r0.left - r0.width } }   // kapakta sol sayfa sanal
      : { cover, book: bookRect, L: r0, R: r1 };
  }
  function layoutNow() {
    const cover = book.classList.contains("cover") || pages[1].hidden;
    return layoutFrom(cover, rectOf(pages[0]), cover ? null : rectOf(pages[1]), rectOf(book));
  }
  /* Hedef yerleşimi, sınıfı bir an değiştirip ölçerek bulur (boyama olmadan, eşzamanlı). */
  function layoutIf(toCover) {
    const wasCover = book.classList.contains("cover"), wasHidden = pages[1].hidden;
    book.classList.toggle("cover", toCover);
    pages[1].hidden = toCover;
    const r0 = rectOf(pages[0]), r1 = toCover ? null : rectOf(pages[1]), b = rectOf(book);
    book.classList.toggle("cover", wasCover);
    pages[1].hidden = wasHidden;
    return layoutFrom(toCover, r0, r1, b);
  }

  /* ---------- Sayfa görüntüleri ---------- */
  function withPaper(source) {
    const c = newCanvas(source.width, source.height);
    const x = c.getContext("2d");
    x.fillStyle = PAPER;
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(source, 0, 0, c.width, c.height);
    return c;
  }

  function paintObjects(canvas, number, cssW, cssH) {
    const fn = window.studioPaintObjects;
    if (typeof fn !== "function") return;
    const x = canvas.getContext("2d");
    x.save();
    x.setTransform(canvas.width / cssW, 0, 0, canvas.height / cssH, 0, 0);
    try { fn(x, number, cssW, cssH); } catch (e) { console.warn("Nesneler çizilemedi:", e); }
    x.restore();
  }

  function strokesLayer(number, w, h, ratio) {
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
  async function renderPageImage(number, w, h, ratio) {
    const c = newCanvas(w * ratio, h * ratio);
    const x = c.getContext("2d");
    x.fillStyle = PAPER;
    x.fillRect(0, 0, c.width, c.height);
    if (!pdf || number < 1 || number > pdf.numPages) return c;
    const page = await pdf.getPage(number);
    const v0 = page.getViewport({ scale: 1 });
    const fit = Math.min(w / v0.width, h / v0.height);
    const vp = page.getViewport({ scale: fit * ratio });
    const tmp = newCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    await page.render({ canvasContext: tmp.getContext("2d"), viewport: vp }).promise;
    const fw = v0.width * fit, fh = v0.height * fit;
    x.drawImage(tmp, ((w - fw) / 2) * ratio, ((h - fh) / 2) * ratio, fw * ratio, fh * ratio);
    x.drawImage(strokesLayer(number, w, h, ratio), 0, 0, c.width, c.height);
    paintObjects(c, number, w, h);
    return c;
  }

  /* ---------- Sahne ---------- */
  async function buildScene(direction, destination) {
    const next = direction === "next";
    const cover = current === 1;
    const toCover = destination === 1;
    const O = layoutNow();
    const N = (cover === toCover) ? O : layoutIf(toCover);
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);

    // Eski ve yeni yayılımdaki sayfa numaraları (0 = sayfa yok)
    const lOld = current >= 2 ? current : 0;
    const rOld = current === 1 ? 1 : current + 1;
    const lNew = destination >= 2 ? destination : 0;
    const rNew = destination === 1 ? 1 : destination + 1;

    const front  = next ? rOld : lOld;     // dönen yaprağın ön yüzü
    const back   = next ? lNew : rNew;     // dönen yaprağın arka yüzü
    const underL = next ? lOld : lNew;     // sol tarafta altta kalan sayfa
    const underR = next ? rNew : rOld;     // sağ tarafta altta kalan sayfa

    const need = [front, back, underL, underR].filter(Boolean);
    if (typeof window.studioPrepare === "function") { try { await window.studioPrepare(need); } catch (_) {} }

    const existingIndex = n => {
      if (!n) return -1;
      if (O.cover) return n === 1 ? 0 : -1;
      if (n === current) return 0;
      if (n === current + 1) return 1;
      return -1;
    };
    const getImage = async n => {
      if (!n) return null;
      const i = existingIndex(n);
      if (i >= 0) {
        const c = withPaper(compositePage(i));
        const s = pageSize(i);
        paintObjects(c, n, s.width, s.height);
        return c;
      }
      return renderPageImage(n, N.R.width, N.R.height, ratio);
    };
    const [frontImg, backImg, underLImg, underRImg] = await Promise.all([
      getImage(front), getImage(back), getImage(underL), getImage(underR)
    ]);

    // Tuval alanı: eski ve yeni kitap kutusu + perspektif payı
    const vw = window.innerWidth, vh = window.innerHeight;
    const ub = {
      left: Math.min(O.book.left, N.book.left, O.L.left, N.L.left),
      top: Math.min(O.book.top, N.book.top),
      right: Math.max(O.book.left + O.book.width, N.book.left + N.book.width),
      bottom: Math.max(O.book.top + O.book.height, N.book.top + N.book.height)
    };
    const padX = Math.round(N.R.width * 0.12), padY = Math.round(N.R.height * 0.14);
    const area = {
      left: Math.max(0, Math.floor(ub.left - padX)),
      top: Math.max(0, Math.floor(ub.top - padY)),
      right: Math.min(vw, Math.ceil(ub.right + padX)),
      bottom: Math.min(vh, Math.ceil(ub.bottom + padY))
    };
    // Tuval, kitabın içinde durduğu alanın dışına taşmasın (sol araç şeridi ve üst çubuk üstünde kalmasın)
    const vr = book.parentElement ? rectOf(book.parentElement) : null;
    if (vr) {
      area.left = Math.max(area.left, Math.floor(vr.left));
      area.top = Math.max(area.top, Math.floor(vr.top));
      area.right = Math.min(area.right, Math.ceil(vr.left + vr.width));
      area.bottom = Math.min(area.bottom, Math.ceil(vr.top + vr.height));
    }
    area.width = Math.max(1, area.right - area.left);
    area.height = Math.max(1, area.bottom - area.top);

    const overlay = document.createElement("canvas");
    overlay.width = Math.max(1, Math.round(area.width * ratio));
    overlay.height = Math.max(1, Math.round(area.height * ratio));
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText =
      "position:fixed;left:" + area.left + "px;top:" + area.top + "px;width:" + area.width +
      "px;height:" + area.height + "px;z-index:2147483000;pointer-events:none;opacity:1;transition:opacity .16s ease;";

    return { overlay, ratio, next, area, O, N, frontImg, backImg, underLImg, underRImg };
  }

  /* ---------- Çizim ---------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath(); ctx.rect(x, y, w, h);
  }

  /* theta: 0 (düz) .. PI (karşıya geçmiş). e: yerleşim geçişi 0..1 (kapak ↔ iki sayfa). */
  function drawFrame(S, theta, e) {
    const { overlay, ratio, next, area } = S;
    const ctx = overlay.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.setTransform(ratio, 0, 0, ratio, -area.left * ratio, -area.top * ratio);

    const Lr = lerpRect(S.O.L, S.N.L, e), Rr = lerpRect(S.O.R, S.N.R, e);
    const bk = lerpRect(S.O.book, S.N.book, e);
    const W = Rr.width, H = Rr.height;
    const cx = (Lr.left + Lr.width + Rr.left) / 2;     // cilt çizgisi
    const cy = Rr.top + H / 2;
    const ty = Rr.top;

    // 1) Kitap zemini (gerçek kitap animasyon boyunca gizlidir)
    ctx.save();
    ctx.shadowColor = "rgba(81,67,51,0.12)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = BOOK_BG;
    roundRectPath(ctx, bk.left, bk.top, bk.width, bk.height, 8);
    ctx.fill();
    ctx.restore();

    // 2) Altta kalan sayfalar ve cilt gölgesi
    if (S.underLImg) ctx.drawImage(S.underLImg, Lr.left, Lr.top, Lr.width, Lr.height);
    if (S.underRImg) ctx.drawImage(S.underRImg, Rr.left, Rr.top, Rr.width, Rr.height);
    const g = Math.max(14, W * 0.05);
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

    // 3) Yaprağın bükülmüş kesiti
    const s = next ? 1 : -1;
    const N = STRIPS, du = W / N, D = W * 5;
    const lam = 0.5 * (1 - theta / Math.PI);          // dış kenar başta geride kalır, sonda düzelir
    const persp = z => D / (D - z);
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

    // 3a) Yaprağın alttaki sayfaya düşen gölgesi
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

    // 3b) Yaprağın kendisi: perspektifli dilimler
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[i + 1];
      const kp = persp(p.Z), kq = persp(q.Z);
      const xa = cx + s * p.X * kp, xb = cx + s * q.X * kq;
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
      const shade = (facingFront ? 0 : 0.05) + 0.2 * (1 - flat);
      if (shade > 0.004) {
        ctx.fillStyle = "rgba(55,35,22," + shade.toFixed(3) + ")";
        ctx.fillRect(dl, top, Math.abs(xb - xa), hAvg);
      }
    }

    // 3c) Serbest kenarda ince parlak çizgi (kâğıt kalınlığı)
    if (theta > 0.02 && theta < Math.PI - 0.02) {
      const q = P[N], k = persp(q.Z), xe = cx + s * q.X * k, hE = H * k;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(xe - 0.5, cy - hE / 2, 1, hE);
    }
  }

  function play(S) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const step = now => {
        const k = clamp((now - t0) / DURATION, 0, 1), p = ease(k);
        drawFrame(S, p * Math.PI, p);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      drawFrame(S, 0, 0);
      requestAnimationFrame(step);
    });
  }

  /* app.js'teki işlevin yerine geçer; düğmeler ve parmak kaydırma bunu adıyla çağırır. */
  window.animatePageTurn = async function animatePageTurn(direction) {
    if (!pdf || turning || active) return;
    const destination = direction === "next" ? nextNumber() : previousNumber();
    if (destination < 1 || destination > pdf.numPages) return;
    turning = true;
    clearTimeout(renderTimer);
    cancelTiles();
    let scene = null;
    try {
      if (zoom > 1.01) { resetZoom(); await nextFrame(); await nextFrame(); }
      if (!reduceMotion()) {
        scene = await buildScene(direction, destination);
        document.body.appendChild(scene.overlay);
        drawFrame(scene, 0, 0);
        book.style.opacity = "0";               // gerçek kitap, animasyon boyunca tuvalle değiştirilir (visibility, PDF tuvalinin kendi ayarıyla ezilir)
        await play(scene);
      }
    } catch (e) {
      console.error("Sayfa geçişi animasyonu çalışmadı, sayfa doğrudan değiştiriliyor:", e);
    } finally {
      try {
        current = destination;
        resetZoom();
        await spread();
      } catch (e) {
        console.error("Sayfa açılamadı:", e);
      }
      book.style.opacity = "";
      turning = false;
      if (scene) {
        const o = scene.overlay;
        o.style.opacity = "0";
        setTimeout(() => o.remove(), 220);
      }
    }
  };
})();

/* AJANDA STUDIO - Gerçek sayfa çevirme animasyonu
   app.js'teki animatePageTurn işlevinin yerini alır. Tüm görünüm kodu bu dosyada;
   style.css veya başka bir CSS kuralına ihtiyaç duymaz. */
(() => {
  "use strict";

  const PAPER = "#fffdf8";
  const BOOK_BG = "#e2d9cc";
  const STRIPS = 44;          // sayfa dilim sayısı: ne kadar çoksa bükülme o kadar yumuşak
  const DURATION = 780;       // milisaniye
  const MAX_RATIO = 2;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const reduceMotion = () =>
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function newCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /* Kâğıt rengi zemin üstüne verilen tuvali koyar (saydam kenarlar kalmasın). */
  function withPaper(source) {
    const c = newCanvas(source.width, source.height);
    const x = c.getContext("2d");
    x.fillStyle = PAPER;
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(source, 0, 0, c.width, c.height);
    return c;
  }

  /* Bir sayfanın el yazısı çizgileri (drawInk ile aynı mantık, ayrı tuvalde). */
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

  /* Ekranda olmayan bir sayfayı (PDF + el yazısı) görüntü olarak hazırlar. */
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
    return c;
  }

  /* Çevirme sahnesini hazırlar: sayfa görüntüleri ve ekran konumları. */
  async function buildScene(direction, destination) {
    const next = direction === "next";
    const cover = current === 1;
    let L, R;
    if (cover) {
      R = rectOf(pages[0]);
      L = { left: R.left - R.width, top: R.top, width: R.width, height: R.height };
    } else {
      L = rectOf(pages[0]);
      R = rectOf(pages[1]);
    }
    const W = R.width, H = R.height;
    const spineX = cover ? R.left : (L.left + L.width + R.left) / 2;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);

    // Eski ve yeni yayılımdaki sayfa numaraları (0 = sayfa yok)
    const lOld = current >= 2 ? current : 0;
    const rOld = current === 1 ? 1 : current + 1;
    const lNew = destination >= 2 ? destination : 0;
    const rNew = destination === 1 ? 1 : destination + 1;

    const front  = next ? rOld : lOld;   // dönen yaprağın ön yüzü
    const back   = next ? lNew : rNew;   // dönen yaprağın arka yüzü
    const underL = next ? lOld : lNew;   // sol tarafta altta kalan sayfa
    const underR = next ? rNew : rOld;   // sağ tarafta altta kalan sayfa

    const existingIndex = n => {
      if (cover) return n === 1 ? 0 : -1;
      if (n === current) return 0;
      if (n === current + 1) return 1;
      return -1;
    };
    const getImage = async n => {
      if (!n) return null;
      const i = existingIndex(n);
      if (i >= 0) return withPaper(compositePage(i));
      return renderPageImage(n, W, H, ratio);
    };
    const [frontImg, backImg, underLImg, underRImg] = await Promise.all([
      getImage(front), getImage(back), getImage(underL), getImage(underR)
    ]);

    // Tuval alanı: iki sayfa + perspektif için pay
    const padX = Math.round(W * 0.14), padY = Math.round(H * 0.12);
    const vw = window.innerWidth, vh = window.innerHeight;
    const area = {
      left: Math.max(0, Math.floor(Math.min(L.left, R.left) - padX)),
      top: Math.max(0, Math.floor(R.top - padY)),
      right: Math.min(vw, Math.ceil(Math.max(L.left + L.width, R.left + R.width) + padX)),
      bottom: Math.min(vh, Math.ceil(R.top + H + padY))
    };
    area.width = area.right - area.left;
    area.height = area.bottom - area.top;

    const overlay = document.createElement("canvas");
    overlay.width = Math.max(1, Math.round(area.width * ratio));
    overlay.height = Math.max(1, Math.round(area.height * ratio));
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText =
      "position:fixed;left:" + area.left + "px;top:" + area.top + "px;width:" + area.width +
      "px;height:" + area.height + "px;z-index:2147483000;pointer-events:none;opacity:1;" +
      "transition:opacity .2s ease;";
    document.body.appendChild(overlay);

    // Altta kalan sayfalar tek seferde "taban" tuvaline çizilir
    const base = newCanvas(overlay.width, overlay.height);
    const bx = base.getContext("2d");
    bx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const lx = L.left - area.left, rx = R.left - area.left;
    const ty = R.top - area.top;
    const drawUnder = (img, x) => {
      if (img) bx.drawImage(img, x, ty, W, H);
      else { bx.fillStyle = BOOK_BG; bx.fillRect(x, ty, W, H); }
    };
    drawUnder(underLImg, lx);
    drawUnder(underRImg, rx);
    // Cilt payı gölgesi
    const sx = spineX - area.left, g = Math.max(14, W * 0.05);
    if (underLImg) {
      const gl = bx.createLinearGradient(sx - g, 0, sx, 0);
      gl.addColorStop(0, "rgba(70,45,30,0)"); gl.addColorStop(1, "rgba(70,45,30,0.13)");
      bx.fillStyle = gl; bx.fillRect(sx - g, ty, g, H);
    }
    if (underRImg) {
      const gr = bx.createLinearGradient(sx, 0, sx + g, 0);
      gr.addColorStop(0, "rgba(70,45,30,0.13)"); gr.addColorStop(1, "rgba(70,45,30,0)");
      bx.fillStyle = gr; bx.fillRect(sx, ty, g, H);
    }

    return {
      overlay, base, ratio, next, W, H, area, lx, rx, ty, sx,
      cx: sx, cy: ty + H / 2,
      frontImg, backImg
    };
  }

  /* Tek kare çizer. theta: 0 (düz, sağda/solda) ile PI (tamamen karşıya geçmiş) arası. */
  function drawFrame(S, theta) {
    const { overlay, base, ratio, next, W, H, cx, cy, ty, lx, rx } = S;
    const ctx = overlay.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const s = next ? 1 : -1;
    const N = STRIPS, du = W / N, D = W * 5;
    const lam = 0.5 * (1 - theta / Math.PI);   // dış kenar başta geride kalır, sonda tamamen düzelir
    const persp = z => D / (D - z);

    // Dilim uç noktaları (yaprağın bükülmüş kesiti)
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

    // 1) Yaprağın alttaki sayfaya düşen gölgesi
    ctx.save();
    ctx.beginPath();
    ctx.rect(lx, ty, W, H);
    ctx.rect(rx, ty, W, H);
    ctx.clip();
    const fade = 1 - clamp((theta - 2.5) / (Math.PI - 2.5), 0, 1);
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[i + 1];
      const zMid = (p.Z + q.Z) / 2;
      const a = 0.2 * clamp(zMid / (W * 0.45), 0, 1) * fade;
      if (a < 0.008) continue;
      const x0 = cx + s * (p.X + p.Z * 0.38), x1 = cx + s * (q.X + q.Z * 0.38);
      ctx.fillStyle = "rgba(40,24,14," + a.toFixed(3) + ")";
      ctx.fillRect(Math.min(x0, x1), ty + H * 0.015, Math.abs(x1 - x0), H * 0.97);
    }
    ctx.restore();

    // 2) Yaprağın kendisi: perspektifli dilimler
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[i + 1];
      const kp = persp(p.Z), kq = persp(q.Z);
      const xa = cx + s * p.X * kp, xb = cx + s * q.X * kq;
      const hAvg = H * (kp + kq) / 2;
      const top = cy - hAvg / 2;
      const facingFront = Math.cos(phis[i]) >= 0;
      const img = facingFront ? S.frontImg : S.backImg;
      const u0 = i * du, u1 = (i + 1) * du;
      let srcFrom;
      if (facingFront) srcFrom = next ? u0 : W - u1;
      else srcFrom = next ? W - u1 : u0;
      const dl = Math.min(xa, xb), dw = Math.abs(xb - xa) + 0.7;
      if (img) {
        const k = img.width / W;
        const sx0 = Math.round(srcFrom * k), sx1 = Math.round((srcFrom + du) * k);
        ctx.drawImage(img, sx0, 0, Math.max(1, sx1 - sx0), img.height, dl, top, dw, hAvg);
      } else {
        ctx.fillStyle = PAPER;
        ctx.fillRect(dl, top, dw, hAvg);
      }
      // Işık: yüzey ekrana ne kadar dik bakıyorsa o kadar açık (dilimler çakışmasın diye tam genişlikte)
      const flat = Math.abs(Math.cos(phis[i]));
      const shade = (facingFront ? 0 : 0.05) + 0.2 * (1 - flat);
      if (shade > 0.004) {
        ctx.fillStyle = "rgba(55,35,22," + shade.toFixed(3) + ")";
        ctx.fillRect(dl, top, Math.abs(xb - xa), hAvg);
      }
    }

    // 3) Serbest kenarda ince parlak çizgi (kâğıt kalınlığı hissi)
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
        const k = clamp((now - t0) / DURATION, 0, 1);
        drawFrame(S, ease(k) * Math.PI);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      drawFrame(S, 0);
      requestAnimationFrame(step);
    });
  }

  /* app.js'teki eski işlevin yerine geçer; düğmeler ve parmak kaydırma bunu adıyla çağırır. */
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
      turning = false;
      if (scene) {
        const o = scene.overlay;
        o.style.opacity = "0";
        setTimeout(() => o.remove(), 260);
      }
    }
  };
})();

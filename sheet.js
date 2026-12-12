/* Efnotes — Sticker sayfasından paket: çok sayıda sticker içeren tek bir görseli (sticker kâğıdı, Pinterest sayfası…)
   otomatik olarak tek tek stickerlara ayırır. Arka plan rengini kenarlardan bulur, ondan ayrılan her parçayı ayrı sticker yapar.
   window.ajandaStickerSheet.open(blob) → Promise<{ pack, blobs } | null>  (tamamen cihazda çalışır) */
(() => {
  'use strict';
  const MAXW = 1600;
  const CSS = `
  .aj-sh{position:fixed;inset:0;z-index:2147483300;background:var(--bg,#eef0f6);color:var(--ink,#1d2033);display:flex;flex-direction:column;font:14px system-ui,-apple-system,sans-serif}
  .aj-sh header{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:var(--panel,#fff);border-bottom:1px solid var(--line,#e3e6f0)}
  .aj-sh header b{flex:1;font-size:16px}
  .aj-sh header button{height:38px;padding:0 14px;border-radius:12px;border:1px solid var(--line,#e3e6f0);background:var(--card,#fff);color:var(--ink,#1d2033);font:600 14px system-ui}
  .aj-sh header .go{background:var(--accent,#5b4be0);border-color:var(--accent,#5b4be0);color:#fff}
  .aj-sh header .go:disabled{opacity:.45}
  .aj-sh .top{padding:12px 14px 6px;display:flex;flex-direction:column;gap:10px;background:var(--panel,#fff);border-bottom:1px solid var(--line,#e3e6f0)}
  .aj-sh .top input[type=text]{height:42px;border:1px solid var(--line,#e3e6f0);border-radius:12px;padding:0 12px;font-size:15px;background:var(--bg,#f4f5fa);color:var(--ink,#1d2033)}
  .aj-sh .row{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--ink2,#4a5068)}
  .aj-sh .row input[type=range]{flex:1;accent-color:var(--accent,#5b4be0)}
  .aj-sh .row .sel{border:0;background:none;color:var(--accent,#5b4be0);font:600 13px system-ui;padding:6px 0}
  .aj-sh .info{font-size:13px;color:var(--muted,#8b90a6)}
  .aj-sh .grid{flex:1;min-height:0;overflow:auto;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;align-content:start;-webkit-overflow-scrolling:touch}
  .aj-sh .it{position:relative;aspect-ratio:1;border-radius:14px;background:var(--panel,#fff);border:2px solid transparent;display:grid;place-items:center;padding:8px;cursor:pointer;background-image:linear-gradient(45deg,#f3f3f6 25%,transparent 25%,transparent 75%,#f3f3f6 75%),linear-gradient(45deg,#f3f3f6 25%,transparent 25%,transparent 75%,#f3f3f6 75%);background-size:14px 14px;background-position:0 0,7px 7px}
  .aj-sh .it img{max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 1px 2px rgba(0,0,0,.18))}
  .aj-sh .it.on{border-color:var(--accent,#5b4be0)}
  .aj-sh .it i{position:absolute;right:6px;top:6px;width:22px;height:22px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.25);box-shadow:0 1px 3px rgba(0,0,0,.25)}
  .aj-sh .it.on i{background:var(--accent,#5b4be0)}
  .aj-sh .it.on i::after{content:"";position:absolute;left:6px;top:2.5px;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
  .aj-sh .busy{grid-column:1/-1;text-align:center;color:var(--muted,#8b90a6);padding:40px 0}
  `;
  let cssDone = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }

  // Arka plan rengi: kenar piksellerinin ortancası
  function bgColor(d, W, H) {
    const rs = [], gs = [], bs = [], as = [];
    const take = (x, y) => { const p = (y * W + x) * 4; rs.push(d[p]); gs.push(d[p + 1]); bs.push(d[p + 2]); as.push(d[p + 3]); };
    const step = Math.max(1, Math.floor((W + H) / 600));
    for (let x = 0; x < W; x += step) { take(x, 0); take(x, H - 1); }
    for (let y = 0; y < H; y += step) { take(0, y); take(W - 1, y); }
    const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    return [med(rs), med(gs), med(bs), med(as)];
  }

  // 1) Arka plan: kenarlardan başlayıp yumuşak renk geçişleriyle yayılır (sticker çevresindeki ince çizgide durur).
  // 2) Birbirine değen stickerlar R piksel aşındırılıp ayrılır, sonra her parça kendi alanına geri büyütülür.
  function detect(d, W, H, R) {
    const N = W * H, bg = bgColor(d, W, H), transparentBg = bg[3] < 40;
    const dist2 = i => { const p = i * 4, dr = d[p] - bg[0], dg = d[p + 1] - bg[1], db = d[p + 2] - bg[2]; return dr * dr + dg * dg + db * db; };
    const isBg = new Uint8Array(N), q = new Int32Array(N);
    let qh = 0, qt = 0;
    const ok = (i, from) => {
      const p = i * 4;
      if (d[p + 3] < 40) return true;
      if (transparentBg) return false;
      if (dist2(i) > 35 * 35) return false;
      if (from < 0) return true;
      const f = from * 4; return Math.abs(d[p] - d[f]) <= 5 && Math.abs(d[p + 1] - d[f + 1]) <= 5 && Math.abs(d[p + 2] - d[f + 2]) <= 5;
    };
    const seed = i => { if (!isBg[i] && ok(i, -1)) { isBg[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
    while (qh < qt) {
      const i = q[qh++], x = i % W;
      if (x > 0 && !isBg[i - 1] && ok(i - 1, i)) { isBg[i - 1] = 1; q[qt++] = i - 1; }
      if (x < W - 1 && !isBg[i + 1] && ok(i + 1, i)) { isBg[i + 1] = 1; q[qt++] = i + 1; }
      if (i >= W && !isBg[i - W] && ok(i - W, i)) { isBg[i - W] = 1; q[qt++] = i - W; }
      if (i < N - W && !isBg[i + W] && ok(i + W, i)) { isBg[i + W] = 1; q[qt++] = i + W; }
    }
    // aşındır
    let cur = new Uint8Array(N); for (let i = 0; i < N; i++) cur[i] = isBg[i] ? 0 : 1;
    const fg = cur.slice();
    for (let r = 0; r < R; r++) {
      const nx = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; nx[i] = cur[i] && cur[i - 1] && cur[i + 1] && cur[i - W] && cur[i + W] ? 1 : 0; }
      cur = nx;
    }
    // parçaları etiketle
    const lab = new Int32Array(N); let n = 0; const comps = [];
    for (let s = 0; s < N; s++) {
      if (!cur[s] || lab[s]) continue;
      n++; let area = 0; qh = 0; qt = 0; q[qt++] = s; lab[s] = n;
      while (qh < qt) {
        const i = q[qh++], x = i % W; area++;
        if (x > 0 && cur[i - 1] && !lab[i - 1]) { lab[i - 1] = n; q[qt++] = i - 1; }
        if (x < W - 1 && cur[i + 1] && !lab[i + 1]) { lab[i + 1] = n; q[qt++] = i + 1; }
        if (i >= W && cur[i - W] && !lab[i - W]) { lab[i - W] = n; q[qt++] = i - W; }
        if (i < N - W && cur[i + W] && !lab[i + W]) { lab[i + W] = n; q[qt++] = i + W; }
      }
      comps.push({ id: n, area });
    }
    const minA = Math.max(40, N * 0.0002), keep = new Set(comps.filter(c => c.area >= minA).map(c => c.id));
    for (let i = 0; i < N; i++) if (lab[i] && !keep.has(lab[i])) lab[i] = 0;
    // geri büyüt (en yakın parçaya, yalnızca ön plan pikselleri üzerinden)
    qh = 0; qt = 0; const step = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (lab[i]) q[qt++] = i;
    while (qh < qt) {
      const i = q[qh++], x = i % W, s2 = step[i] + 1; if (s2 > R + 2) continue;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < N - W ? i + W : -1];
      for (const j of nb) if (j >= 0 && fg[j] && !lab[j]) { lab[j] = lab[i]; step[j] = s2; q[qt++] = j; }
    }
    // kutular
    const box = new Map();
    for (let i = 0; i < N; i++) { const l = lab[i]; if (!l) continue; const x = i % W, y = (i / W) | 0; let b = box.get(l); if (!b) { b = { id: l, x0: x, y0: y, x1: x, y1: y, kids: [] }; box.set(l, b); } if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
    // görselin kenarına yapışık, renksiz parçalar (ekran görüntüsü kenarı vb.) atılır
    const out = [...box.values()].filter(b => !((b.x0 <= 0 || b.y0 <= 0 || b.x1 >= W - 1 || b.y1 >= H - 1) && (b.x1 - b.x0) * (b.y1 - b.y0) > N * 0.5));
    out.sort((a, b) => (Math.round(a.y0 / (H / 14)) - Math.round(b.y0 / (H / 14))) || (a.x0 - b.x0));
    return { lab, comps: out };
  }

  function cut(src, d, W, lab, c) {
    const pad = 3, x0 = Math.max(0, c.x0 - pad), y0 = Math.max(0, c.y0 - pad), w = Math.min(W, c.x1 + pad + 1) - x0, H = d.length / 4 / W, h = Math.min(H, c.y1 + pad + 1) - y0;
    const ids = new Set([c.id, ...c.kids]);
    const a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * W + x + x0; a[y * w + x] = ids.has(lab[i]) ? 255 : 0; }
    // kenarı 1 piksel yumuşat
    const s = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let t = 0, k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w) { t += a[yy * w + xx]; k++; } }
      s[y * w + x] = a[y * w + x] ? Math.max(a[y * w + x] * 0.6, t / k) : (t / k) * 0.35;
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'), im = cx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sp = ((y + y0) * W + x + x0) * 4, dp = (y * w + x) * 4;
      im.data[dp] = d[sp]; im.data[dp + 1] = d[sp + 1]; im.data[dp + 2] = d[sp + 2]; im.data[dp + 3] = Math.min(d[sp + 3], s[y * w + x]);
    }
    cx.putImageData(im, 0, 0);
    const k = Math.min(1, 640 / Math.max(w, h));
    if (k >= 1) return cv;
    const o = document.createElement('canvas'); o.width = Math.round(w * k); o.height = Math.round(h * k);
    o.getContext('2d').drawImage(cv, 0, 0, o.width, o.height); return o;
  }

  function open(blob, name) {
    return new Promise(async resolve => {
      if (!cssDone) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }
      let img; try { img = await decode(blob); } catch (e) { resolve(null); return; }
      const k = Math.min(1, MAXW / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
      const src = document.createElement('canvas'); src.width = W; src.height = H;
      const sx = src.getContext('2d', { willReadFrequently: true }); sx.drawImage(img, 0, 0, W, H);
      const data = sx.getImageData(0, 0, W, H).data;

      const root = document.createElement('div'); root.className = 'aj-sh';
      root.innerHTML = `<header><button type="button" data-x>Vazgeç</button><b>Sticker paketi</b><button type="button" class="go" data-ok disabled>Kaydet</button></header>
        <div class="top"><input type="text" data-name maxlength="40" placeholder="Paket adı">
          <div class="row"><span>Ayırma</span><small style="color:var(--muted,#8b90a6)">birleşik</small><input type="range" min="1" max="7" value="3" data-tol><small style="color:var(--muted,#8b90a6)">ayrık</small></div>
          <div class="row"><span class="info" data-info>Stickerlar aranıyor…</span><span style="flex:1"></span><button type="button" class="sel" data-all>Tümünü kaldır</button></div></div>
        <div class="grid"><div class="busy">Stickerlar aranıyor…</div></div>`;
      document.body.appendChild(root);
      const q = s => root.querySelector(s), grid = q('.grid'), okB = q('[data-ok]'), info = q('[data-info]'), allB = q('[data-all]');
      q('[data-name]').value = (name || 'Sticker paketi').replace(/\.[a-z0-9]+$/i, '').slice(0, 40);
      let items = [], urls = [];
      const paint = () => {
        const n = items.filter(x => x.on).length;
        okB.disabled = !n; okB.textContent = n ? `Kaydet (${n})` : 'Kaydet';
        info.textContent = items.length ? `${items.length} sticker bulundu · ${n} seçili` : 'Sticker bulunamadı. Ayırma ayarını değiştirip dene.';
        allB.textContent = n === items.length ? 'Tümünü kaldır' : 'Tümünü seç'; allB.hidden = !items.length;
      };
      async function run() {
        urls.forEach(u => URL.revokeObjectURL(u)); urls = []; items = [];
        grid.innerHTML = '<div class="busy">Stickerlar aranıyor…</div>'; okB.disabled = true;
        await new Promise(r => setTimeout(r, 40));
        const tol = +q('[data-tol]').value;
        const { lab, comps } = detect(data, W, H, tol);
        grid.innerHTML = '';
        for (const c of comps.slice(0, 300)) {
          const cv = cut(src, data, W, lab, c);
          const b = await new Promise(r => cv.toBlob(r, 'image/png')); if (!b) continue;
          const u = URL.createObjectURL(b); urls.push(u);
          const it = { blob: b, on: true, aspect: cv.width / cv.height };
          const el = document.createElement('div'); el.className = 'it on'; el.innerHTML = `<img src="${u}" alt=""><i></i>`;
          el.onclick = () => { it.on = !it.on; el.classList.toggle('on', it.on); paint(); };
          it.el = el; items.push(it); grid.appendChild(el);
        }
        paint();
      }
      let tm = 0; q('[data-tol]').oninput = () => { clearTimeout(tm); tm = setTimeout(run, 350); };
      allB.onclick = () => { const on = items.some(x => !x.on); items.forEach(x => { x.on = on; x.el.classList.toggle('on', on); }); paint(); };
      const close = v => { urls.forEach(u => URL.revokeObjectURL(u)); root.remove(); resolve(v); };
      q('[data-x]').onclick = () => close(null);
      okB.onclick = () => close({ pack: q('[data-name]').value.trim() || 'Sticker paketi', blobs: items.filter(x => x.on).map(x => x.blob) });
      run();
    });
  }
  window.ajandaStickerSheet = { open, detect };
})();

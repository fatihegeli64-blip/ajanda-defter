/* Efnotes — Resim düzenleyici: kırp, döndür, aynala, ışık/renk ayarları, filtreler, köşe yuvarlama ve çerçeve.
   Tamamen cihazda çalışır. window.ajandaImageEditor.open(blob) → Promise<{blob, aspect} | null> */
(() => {
  'use strict';
  const FULL = 2000, PREV = 900;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FILTERS = [
    ['none', 'Orijinal', {}],
    ['bw', 'S/B', { gray: 1, c: 10 }],
    ['sepia', 'Sepya', { sepia: 1 }],
    ['vintage', 'Vintage', { sepia: .35, c: -12, s: -20, b: 6, w: 18 }],
    ['fade', 'Soluk', { c: -28, b: 10, s: -25 }],
    ['vivid', 'Canlı', { s: 45, c: 14 }],
    ['cool', 'Soğuk', { w: -35, s: 8 }],
    ['warm', 'Sıcak', { w: 35, s: 8 }]
  ];
  const CSS = `
  .aj-ie{position:fixed;inset:0;z-index:2147483300;background:#12131a;color:#fff;display:flex;flex-direction:column;font:14px system-ui,sans-serif;user-select:none;-webkit-user-select:none}
  .aj-ie header{display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 10px}
  .aj-ie header b{font-size:16px}
  .aj-ie header button{height:38px;padding:0 16px;border-radius:12px;border:0;background:rgba(255,255,255,.1);color:#fff;font:600 14px system-ui}
  .aj-ie header .go{background:var(--accent,#5b4be0)}
  .aj-ie .stage{flex:1;min-height:0;display:grid;place-items:center;padding:14px;overflow:hidden;touch-action:none}
  .aj-ie .wrap{position:relative;line-height:0}
  .aj-ie canvas{max-width:100%;max-height:100%;display:block;background-image:conic-gradient(#2a2b35 25%,#34353f 0 50%,#2a2b35 0 75%,#34353f 0);background-size:16px 16px}
  .aj-ie .crop{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.55);touch-action:none}
  .aj-ie .crop::before,.aj-ie .crop::after{content:"";position:absolute;inset:33.3% 0;border-top:1px solid rgba(255,255,255,.35);border-bottom:1px solid rgba(255,255,255,.35);pointer-events:none}
  .aj-ie .crop::after{inset:0 33.3%;border:0;border-left:1px solid rgba(255,255,255,.35);border-right:1px solid rgba(255,255,255,.35)}
  .aj-ie .crop i{position:absolute;width:26px;height:26px;border:4px solid #fff;touch-action:none}
  .aj-ie .crop i[data-h=nw]{left:-5px;top:-5px;border-right:0;border-bottom:0}
  .aj-ie .crop i[data-h=ne]{right:-5px;top:-5px;border-left:0;border-bottom:0}
  .aj-ie .crop i[data-h=sw]{left:-5px;bottom:-5px;border-right:0;border-top:0}
  .aj-ie .crop i[data-h=se]{right:-5px;bottom:-5px;border-left:0;border-top:0}
  .aj-ie .wrap.nocrop .crop{display:none}
  .aj-ie .iepanel{background:#1b1d27;padding:10px 12px calc(12px + env(safe-area-inset-bottom));border-top:1px solid rgba(255,255,255,.08)}
  .aj-ie button{-webkit-appearance:none;appearance:none;box-shadow:none!important;min-height:0!important;min-width:0!important;margin:0!important;line-height:1.2!important}
  .aj-ie .iepanel{background:#1b1d27!important;color:#fff!important}
  .aj-ie .tabs button{background:transparent!important;color:#aab!important;border:0!important}
  .aj-ie .tabs button.on{background:rgba(255,255,255,.12)!important;color:#fff!important}
  .aj-ie .chips button{background:transparent!important;color:#fff!important;border:1px solid rgba(255,255,255,.2)!important}
  .aj-ie .chips button.on{background:#fff!important;color:#12131a!important;border-color:#fff!important}
  .aj-ie .row button{background:rgba(255,255,255,.1)!important;color:#fff!important;border:0!important}
  .aj-ie .fl,.aj-ie .chips .fl{background:transparent!important;border:0!important;height:auto!important;padding:0!important;color:#ccd!important}
  .aj-ie .chips .fl.on{background:transparent!important;color:#fff!important;border:0!important}
  .aj-ie .fl canvas{width:58px!important;height:58px!important;max-width:none!important;max-height:none!important;background:none!important}
  .aj-ie .sl span{color:#ccd!important}
  .aj-ie .tabs{display:flex;gap:6px;margin-bottom:10px}
  .aj-ie .tabs button{flex:1;height:36px;border-radius:11px;border:0;background:transparent;color:#aab;font:600 13px system-ui}
  .aj-ie .tabs button.on{background:rgba(255,255,255,.12);color:#fff}
  .aj-ie .pane{display:none;min-height:96px}
  .aj-ie .pane.on{display:block}
  .aj-ie .chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
  .aj-ie .chips::-webkit-scrollbar{display:none}
  .aj-ie .chips button{flex:0 0 auto;height:36px;padding:0 14px;border-radius:18px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#fff;font:13px system-ui}
  .aj-ie .chips button.on{background:#fff;color:#12131a;border-color:#fff}
  .aj-ie .row{display:flex;gap:8px;margin-top:10px}
  .aj-ie .row button{flex:1;height:40px;border-radius:12px;border:0;background:rgba(255,255,255,.1);color:#fff;font:13px system-ui}
  .aj-ie .sl{display:flex;align-items:center;gap:10px;margin:7px 0}
  .aj-ie .sl span{width:88px;color:#ccd;font-size:13px}
  .aj-ie .sl input{flex:1}
  .aj-ie .sl b{width:34px;text-align:right;font-weight:500;color:#aab;font-size:12px}
  .aj-ie .fl{display:flex;flex-direction:column;align-items:center;gap:5px;flex:0 0 auto;border:0;background:transparent;color:#ccd;font:12px system-ui;padding:0}
  .aj-ie .fl canvas{width:58px;height:58px;border-radius:10px;border:2px solid transparent;object-fit:cover}
  .aj-ie .fl.on{color:#fff}.aj-ie .fl.on canvas{border-color:#fff}
  `;
  let cssDone = false;
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  function scaled(img, max) {
    const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  function oriented(src, rot, flip) {
    const sw = src.width, sh = src.height, swap = rot % 180 !== 0;
    const c = document.createElement('canvas'); c.width = swap ? sh : sw; c.height = swap ? sw : sh;
    const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); if (flip) x.scale(-1, 1);
    x.drawImage(src, -sw / 2, -sh / 2); return c;
  }
  // Işık/renk: parlaklık b, kontrast c, doygunluk s, sıcaklık w (−100…100), gri/sepya (0…1)
  function applyColor(ctx, w, h, p) {
    const b = (p.b || 0) * 1.28, c = (p.c || 0), s = 1 + (p.s || 0) / 100, wm = (p.w || 0) * .5, gray = p.gray || 0, sep = p.sepia || 0;
    if (!b && !c && s === 1 && !wm && !gray && !sep) return;
    const cf = (259 * (c * 1.28 + 255)) / (255 * (259 - c * 1.28));
    const im = ctx.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], bl = d[i + 2];
      r += b; g += b; bl += b;
      r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; bl = cf * (bl - 128) + 128;
      const l = .299 * r + .587 * g + .114 * bl;
      r = l + (r - l) * s; g = l + (g - l) * s; bl = l + (bl - l) * s;
      r += wm; bl -= wm;
      if (gray) { const y = .299 * r + .587 * g + .114 * bl; r += (y - r) * gray; g += (y - g) * gray; bl += (y - bl) * gray; }
      if (sep) { const sr = .393 * r + .769 * g + .189 * bl, sg = .349 * r + .686 * g + .168 * bl, sb = .272 * r + .534 * g + .131 * bl; r += (sr - r) * sep; g += (sg - g) * sep; bl += (sb - bl) * sep; }
      d[i] = r < 0 ? 0 : r > 255 ? 255 : r; d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g; d[i + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl;
    }
    ctx.putImageData(im, 0, 0);
  }
  const mix = (adj, f) => ({ b: (adj.b || 0) + (f.b || 0), c: (adj.c || 0) + (f.c || 0), s: (adj.s || 0) + (f.s || 0), w: (adj.w || 0) + (f.w || 0), gray: f.gray || 0, sepia: f.sepia || 0 });
  function roundRect(x, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath(); }

  function open(blob) {
    return new Promise(async resolve => {
      if (!cssDone) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }
      // Bellek: fotoğraf düzenleme boyutuna küçültülerek açılır (olmazsa eski yöntem)
      let img; try { img = (window.ajandaDecodeScaled && await window.ajandaDecodeScaled(blob, FULL)) || await decode(blob); } catch (e) { console.warn(e); resolve(null); return; }
      const fullSrc = scaled(img, FULL), prevSrc = scaled(img, PREV);
      if (img.close) { try { img.close(); } catch (_) {} }
      const S = { rot: 0, flip: false, crop: { x: 0, y: 0, w: 1, h: 1 }, ratio: 0, adj: { b: 0, c: 0, s: 0, w: 0 }, filter: 'none', radius: 0, border: 0 };

      const root = el('div', 'aj-ie');
      root.innerHTML = `<header><button type="button" data-x>Vazgeç</button><b>Fotoğrafı düzenle</b><button type="button" class="go" data-ok>Bitti</button></header>
        <div class="stage"><div class="wrap"><canvas></canvas><div class="crop"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div>
        <div class="iepanel"><div class="tabs"><button type="button" data-t="crop" class="on">Kırp</button><button type="button" data-t="adj">Ayarla</button><button type="button" data-t="fx">Filtre</button><button type="button" data-t="frame">Köşe</button></div>
          <div class="pane on" data-p="crop"><div class="chips">${[['Serbest', 0], ['Kare', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]].map(([n, r], i) => `<button type="button" data-r="${r}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
            <div class="row"><button type="button" data-rot>↻ Döndür</button><button type="button" data-flip>⇋ Aynala</button><button type="button" data-reset>Sıfırla</button></div></div>
          <div class="pane" data-p="adj">${[['b', 'Parlaklık'], ['c', 'Kontrast'], ['s', 'Doygunluk'], ['w', 'Sıcaklık']].map(([k, n]) => `<div class="sl"><span>${n}</span><input type="range" min="-100" max="100" value="0" data-a="${k}"><b data-v="${k}">0</b></div>`).join('')}</div>
          <div class="pane" data-p="fx"><div class="chips" data-fx></div></div>
          <div class="pane" data-p="frame"><div class="sl"><span>Köşe</span><input type="range" min="0" max="50" value="0" data-rad><b data-v="rad">0</b></div><div class="sl"><span>Beyaz kenar</span><input type="range" min="0" max="12" value="0" data-bor><b data-v="bor">0</b></div></div>
        </div>`;
      document.body.appendChild(root);
      const q = s => root.querySelector(s), qa = s => root.querySelectorAll(s);
      const cv = q('canvas'), wrap = q('.wrap'), cropEl = q('.crop'), stage = q('.stage');
      let base = null, tab = 'crop', raf = 0;

      function rebuildBase() { base = oriented(prevSrc, S.rot, S.flip); }
      function fit() {
        const r = stage.getBoundingClientRect(), mw = r.width - 28, mh = r.height - 28;
        const iw = tab === 'crop' ? base.width : Math.round(base.width * S.crop.w), ih = tab === 'crop' ? base.height : Math.round(base.height * S.crop.h);
        const k = Math.min(mw / iw, mh / ih); cv.style.width = Math.round(iw * k) + 'px'; cv.style.height = Math.round(ih * k) + 'px';
      }
      function draw() {
        raf = 0;
        const showCrop = tab === 'crop';
        const sx = showCrop ? 0 : Math.round(base.width * S.crop.x), sy = showCrop ? 0 : Math.round(base.height * S.crop.y);
        const w = showCrop ? base.width : Math.max(1, Math.round(base.width * S.crop.w)), h = showCrop ? base.height : Math.max(1, Math.round(base.height * S.crop.h));
        const bor = showCrop ? 0 : Math.round(Math.max(w, h) * S.border / 100);
        cv.width = w + bor * 2; cv.height = h + bor * 2;
        const x = cv.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, cv.width, cv.height);
        x.save();
        if (!showCrop && S.radius) { roundRect(x, cv.width, cv.height, Math.min(cv.width, cv.height) * S.radius / 100); x.clip(); }
        if (bor) { x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); }
        x.drawImage(base, sx, sy, w, h, bor, bor, w, h);
        x.restore();
        if (bor || (!showCrop && S.radius)) { /* renkler yalnız resme uygulanır */ const t = document.createElement('canvas'); t.width = w; t.height = h; const tx = t.getContext('2d', { willReadFrequently: true }); tx.drawImage(base, sx, sy, w, h, 0, 0, w, h); applyColor(tx, w, h, mix(S.adj, fxp())); x.save(); if (!showCrop && S.radius) { roundRect(x, cv.width, cv.height, Math.min(cv.width, cv.height) * S.radius / 100); x.clip(); } x.drawImage(t, bor, bor); x.restore(); }
        else applyColor(x, cv.width, cv.height, mix(S.adj, fxp()));
        wrap.classList.toggle('nocrop', !showCrop);
        fit(); placeCrop();
      }
      const fxp = () => (FILTERS.find(f => f[0] === S.filter) || FILTERS[0])[2];
      const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
      function placeCrop() {
        if (tab !== 'crop') return;
        const c = S.crop; cropEl.style.left = c.x * 100 + '%'; cropEl.style.top = c.y * 100 + '%'; cropEl.style.width = c.w * 100 + '%'; cropEl.style.height = c.h * 100 + '%';
      }
      function setRatio(r) {
        S.ratio = r; if (!r) { placeCrop(); return; }
        const ar = base.width / base.height; let w = 1, h = ar / r; if (h > 1) { h = 1; w = r / ar; }
        S.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; placeCrop();
      }
      // kırpma çerçevesi sürükleme
      let drag = null;
      cropEl.addEventListener('pointerdown', e => {
        e.preventDefault(); cropEl.setPointerCapture(e.pointerId);
        const r = wrap.getBoundingClientRect(); drag = { h: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, c: { ...S.crop }, W: r.width, H: r.height };
      });
      cropEl.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = (e.clientX - drag.x) / drag.W, dy = (e.clientY - drag.y) / drag.H, c0 = drag.c, MIN = .06;
        let { x, y, w, h } = c0;
        if (drag.h === 'move') { x = clamp(c0.x + dx, 0, 1 - c0.w); y = clamp(c0.y + dy, 0, 1 - c0.h); }
        else {
          let x2 = c0.x + c0.w, y2 = c0.y + c0.h;
          if (drag.h.includes('w')) x = clamp(c0.x + dx, 0, x2 - MIN); if (drag.h.includes('e')) x2 = clamp(x2 + dx, x + MIN, 1);
          if (drag.h.includes('n')) y = clamp(c0.y + dy, 0, y2 - MIN); if (drag.h.includes('s')) y2 = clamp(y2 + dy, y + MIN, 1);
          w = x2 - x; h = y2 - y;
          if (S.ratio) { const ar = base.width / base.height, want = S.ratio / ar; // w/h (normalize) oranı
            if (w / h > want) { const nw = h * want; if (drag.h.includes('w')) x += w - nw; w = nw; } else { const nh = w / want; if (drag.h.includes('n')) y += h - nh; h = nh; } }
        }
        S.crop = { x, y, w, h }; placeCrop();
      });
      const endDrag = () => { drag = null; };
      cropEl.addEventListener('pointerup', endDrag); cropEl.addEventListener('pointercancel', endDrag);

      // filtre önizlemeleri
      const fxBox = q('[data-fx]'), thumb = scaled(prevSrc, 120);
      FILTERS.forEach(([id, name, p]) => {
        const b = el('button', 'fl' + (id === 'none' ? ' on' : '')); b.type = 'button'; b.dataset.f = id;
        const c = document.createElement('canvas'); const s = Math.min(thumb.width, thumb.height); c.width = c.height = 116;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(thumb, (thumb.width - s) / 2, (thumb.height - s) / 2, s, s, 0, 0, 116, 116); applyColor(cx, 116, 116, mix({}, p));
        b.appendChild(c); b.appendChild(el('span', null, name)); b.onclick = () => { S.filter = id; qa('.fl').forEach(x => x.classList.toggle('on', x === b)); redraw(); };
        fxBox.appendChild(b);
      });

      qa('.tabs [data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; qa('.tabs [data-t]').forEach(x => x.classList.toggle('on', x === b)); qa('.pane').forEach(p => p.classList.toggle('on', p.dataset.p === tab)); redraw(); });
      qa('[data-r]').forEach(b => b.onclick = () => { qa('[data-r]').forEach(x => x.classList.toggle('on', x === b)); setRatio(+b.dataset.r); });
      q('[data-rot]').onclick = () => { S.rot = (S.rot + 90) % 360; const c = S.crop; S.crop = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w }; rebuildBase(); if (S.ratio) setRatio(S.ratio); redraw(); };
      q('[data-flip]').onclick = () => { S.flip = !S.flip; const c = S.crop; S.crop = { ...c, x: 1 - c.x - c.w }; rebuildBase(); redraw(); };
      q('[data-reset]').onclick = () => { S.rot = 0; S.flip = false; S.crop = { x: 0, y: 0, w: 1, h: 1 }; S.ratio = 0; qa('[data-r]').forEach((x, i) => x.classList.toggle('on', !i)); rebuildBase(); redraw(); };
      qa('[data-a]').forEach(i => i.oninput = () => { S.adj[i.dataset.a] = +i.value; q(`[data-v="${i.dataset.a}"]`).textContent = i.value; redraw(); });
      q('[data-rad]').oninput = e => { S.radius = +e.target.value; q('[data-v="rad"]').textContent = e.target.value; redraw(); };
      q('[data-bor]').oninput = e => { S.border = +e.target.value; q('[data-v="bor"]').textContent = e.target.value; redraw(); };

      // Bellek: düzenleyici kapanınca büyük ara tuvaller hemen bırakılır (sonuç zaten dosyaya çevrildi)
      const close = v => { root.remove(); window.removeEventListener('resize', redraw); resolve(v); for (const c of [fullSrc, prevSrc, cv]) { try { c.width = c.height = 0; } catch (_) {} } };
      q('[data-x]').onclick = () => close(null);
      q('[data-ok]').onclick = async () => {
        const ob = oriented(fullSrc, S.rot, S.flip), c = S.crop;
        const sx = Math.round(ob.width * c.x), sy = Math.round(ob.height * c.y), w = Math.max(1, Math.round(ob.width * c.w)), h = Math.max(1, Math.round(ob.height * c.h));
        const t = document.createElement('canvas'); t.width = w; t.height = h; const tx = t.getContext('2d', { willReadFrequently: true });
        tx.drawImage(ob, sx, sy, w, h, 0, 0, w, h); applyColor(tx, w, h, mix(S.adj, fxp()));
        const bor = Math.round(Math.max(w, h) * S.border / 100), out = document.createElement('canvas'); out.width = w + bor * 2; out.height = h + bor * 2;
        const ox = out.getContext('2d');
        if (S.radius) { roundRect(ox, out.width, out.height, Math.min(out.width, out.height) * S.radius / 100); ox.clip(); }
        if (bor) { ox.fillStyle = '#fff'; ox.fillRect(0, 0, out.width, out.height); }
        ox.drawImage(t, bor, bor);
        const png = await new Promise(r => out.toBlob(r, 'image/png'));
        close(png ? { blob: png, aspect: out.width / out.height } : null);
      };
      window.addEventListener('resize', redraw);
      rebuildBase(); draw();
    });
  }
  window.ajandaImageEditor = { open };
})();

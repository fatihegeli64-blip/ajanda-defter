/* Ajanda Studio — Sticker yapıcı: fotoğraftan arka planı silip sticker üretir (tamamen cihazda, internet gerekmez).
   Araçlar: sihirli değnek, otomatik (kenarlardan), kement, silgi/geri getirme fırçası, beyaz kenar ve gölge. */
(() => {
  'use strict';
  const WORK = 1600;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); return im; }
    finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }

  function open(blob) {
    return new Promise(async resolve => {
      let img;
      try { img = await decode(blob); } catch (e) { console.warn(e); resolve(null); return; }
      const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
      const octx = oc.getContext('2d', { willReadFrequently: true }); octx.drawImage(img, 0, 0, w, h);
      const od = octx.getImageData(0, 0, w, h).data;
      let mask = new Uint8Array(w * h).fill(255);
      const hist = [];
      const pushHist = () => { hist.push(mask.slice()); if (hist.length > 12) hist.shift(); undoBtn.disabled = false; };

      /* ------------------------------------------------------------ arayüz */
      const root = el('div', 'aj-sm');
      root.innerHTML = '<header><button type="button" data-x>İptal</button><b>Sticker yap</b><button type="button" class="go" data-ok>Bitti ✓</button></header>' +
        '<div class="stage"><div class="cv"><canvas></canvas><svg class="ov" viewBox="0 0 1 1" preserveAspectRatio="none"><polyline points=""/></svg><img alt="" style="display:none;max-width:100%;max-height:calc(100dvh - 330px)"></div></div>' +
        '<div class="panel"><div class="hint"></div>' +
        '<div class="modes"><button type="button" data-m="obj">🎯 Nesne</button><button type="button" data-m="objn">➖ Çıkar</button><button type="button" data-m="wand">🪄 Değnek</button><button type="button" data-m="lasso">✂ Kement</button><button type="button" data-m="erase">🧽 Sil</button><button type="button" data-m="restore">↺ Geri getir</button></div>' +
        '<div class="sl" data-for="wand"><span>Hassasiyet</span><input type="range" min="6" max="90" value="30" data-tol></div>' +
        '<div class="sl" data-for="brush" hidden><span>Fırça</span><input type="range" min="1" max="14" value="4" data-br></div>' +
        '<div class="sl"><span>Beyaz kenar</span><input type="range" min="0" max="12" value="5" data-ol></div>' +
        '<div class="acts"><button type="button" data-auto>⚡ Otomatik</button><button type="button" data-undo disabled>↶ Geri al</button><button type="button" data-reset>Sıfırla</button><button type="button" data-shadow class="on">Gölge</button><button type="button" data-prev>👁 Önizle</button></div></div>';
      document.body.appendChild(root);
      const q = s => root.querySelector(s);
      const canvas = q('canvas'), ctx = canvas.getContext('2d'), poly = q('polyline'), pimg = q('img'), hint = q('.hint');
      const undoBtn = q('[data-undo]'), tolEl = q('[data-tol]'), brEl = q('[data-br]'), olEl = q('[data-ol]'), shBtn = q('[data-shadow]'), prevBtn = q('[data-prev]');
      canvas.width = w; canvas.height = h;
      const frame = ctx.createImageData(w, h);
      const fd = frame.data;
      let raf = 0;
      const render = () => {
        for (let i = 0, p = 0; i < w * h; i++, p += 4) {
          fd[p] = od[p]; fd[p + 1] = od[p + 1]; fd[p + 2] = od[p + 2];
          fd[p + 3] = (od[p + 3] * mask[i] + 127) / 255 | 0;
        }
        ctx.putImageData(frame, 0, 0);
      };
      const renderSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
      render();

      let mode = 'obj', previewUrl = null, finished = false;
      const HINTS = {
        obj: 'Sticker olacak nesneye dokun; yapay zekâ nesneyi seçer. Eksik kalan parçalara tekrar dokunarak ekleyebilirsin.',
        objn: 'Seçime yanlışlıkla dahil olan yere dokun; o parça çıkarılır.',
        wand: 'Silinecek arka plana dokun. Sonuç yetmiyorsa hassasiyeti artır.',
        lasso: 'Korumak istediğin nesnenin etrafını çiz; dışarısı silinir.',
        erase: 'Silinecek yerleri parmağınla boya.',
        restore: 'Yanlışlıkla silinen yerleri boyayarak geri getir.'
      };
      function setMode(m) {
        mode = m; showCanvas();
        root.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
        root.querySelector('[data-for=wand]').hidden = m !== 'wand';
        root.querySelector('[data-for=brush]').hidden = !(m === 'erase' || m === 'restore');
        hint.textContent = HINTS[m];
      }
      function showCanvas() { if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; } pimg.style.display = 'none'; canvas.style.visibility = 'visible'; prevBtn.classList.remove('on'); }
      root.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));

      /* ------------------------------------------------------- sihirli değnek */
      function wand(sx, sy, tol) {
        sx = clamp(Math.round(sx), 0, w - 1); sy = clamp(Math.round(sy), 0, h - 1);
        if (mask[sy * w + sx] !== 255) return 0;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = clamp(sx + dx, 0, w - 1), y = clamp(sy + dy, 0, h - 1), p = (y * w + x) * 4;
          r += od[p]; g += od[p + 1]; b += od[p + 2]; n++;
        }
        r /= n; g /= n; b /= n;
        const thr = (tol * 4.4) ** 2, seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
        let sp = 0, cleared = 0;
        const tryPush = (x, y) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const i = y * w + x; if (seen[i] || mask[i] !== 255) return; seen[i] = 1;
          const p = i * 4, dr = od[p] - r, dg = od[p + 1] - g, db = od[p + 2] - b;
          if (od[p + 3] > 8 && dr * dr + dg * dg + db * db > thr) return;
          stack[sp++] = i;
        };
        tryPush(sx, sy);
        while (sp) {
          const i = stack[--sp]; mask[i] = 0; cleared++;
          const x = i % w, y = (i / w) | 0;
          tryPush(x + 1, y); tryPush(x - 1, y); tryPush(x, y + 1); tryPush(x, y - 1);
        }
        return cleared;
      }
      q('[data-auto]').addEventListener('click', () => {
        showCanvas(); pushHist();
        const tol = Number(tolEl.value), pts = [];
        for (let t = 0; t <= 4; t++) { const x = Math.round((w - 1) * t / 4), y = Math.round((h - 1) * t / 4); pts.push([x, 0], [x, h - 1], [0, y], [w - 1, y]); }
        let total = 0; for (const [x, y] of pts) total += wand(x, y, tol);
        render(); hint.textContent = total ? 'Arka plan silindi. Kalan yerler için değnek veya kement kullan.' : 'Kenarlarda silinecek tek renkli arka plan bulunamadı; kement ile nesnenin etrafını çiz.';
      });

      /* ------------------------------------------------ yapay zekâ nesne seçimi (MediaPipe, cihazda çalışır) */
      const objStrokes = []; let segBusy = false, segImageSet = false;
      async function getSegmenter() {
        if (window.__ajSegP) return window.__ajSegP;
        window.__ajSegP = (async () => {
          const mod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs');
          const vision = await mod.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm');
          const urls = ['https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch/resolve/main/interactive_segmentation.task', 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter_v2/magic_touch/int8/latest/interactive_segmentation.task'];
          let last;
          for (const u of urls) for (const delegate of ['GPU', 'CPU']) {
            try { return await mod.InteractiveSegmenter.createFromOptions(vision, { baseOptions: { modelAssetPath: u, delegate }, outputConfidenceMasks: true, outputCategoryMask: false }); } catch (e) { last = e; }
          }
          throw last || new Error('model');
        })();
        window.__ajSegP.catch(() => { window.__ajSegP = null; });
        return window.__ajSegP;
      }
      async function objTap(nx, ny, positive) {
        if (segBusy) return; segBusy = true;
        hint.textContent = window.__ajSegP ? 'Nesne seçiliyor…' : 'Yapay zekâ modeli yükleniyor… (ilk seferde internet gerekir, sonra tarayıcı hatırlar)';
        try {
          const seg = await getSegmenter();
          if (!segImageSet) { seg.setImage(oc); segImageSet = true; }
          objStrokes.push({ brushMode: positive ? 1 : 2, point: [{ x: nx, y: ny }], isCompleted: true });
          let res;
          try { res = seg.segment(objStrokes); } catch (e1) {
            res = seg.segment(objStrokes.map(s => ({ brushMode: s.brushMode, points: s.point, isCompleted: true })));
          }
          const m = res && (res.confidenceMasks ? res.confidenceMasks[0] : res);
          const arr = m.getAsFloat32Array(), mw = m.width, mh = m.height;
          pushHist();
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const sx = Math.min(mw - 1, (x * mw / w) | 0), sy = Math.min(mh - 1, (y * mh / h) | 0);
            const v = arr[sy * mw + sx]; mask[y * w + x] = clamp(Math.round((v - 0.35) / 0.3 * 255), 0, 255);
          }
          try { m.close && m.close(); if (res.confidenceMasks) res.confidenceMasks.slice(1).forEach(z => z.close && z.close()); } catch (_) {}
          render(); hint.textContent = 'Nesne seçildi. Eksik/fazla yerler için "Nesne" veya "Çıkar" ile tekrar dokun, sonra Bitti de.';
        } catch (e) {
          console.warn(e); objStrokes.pop();
          hint.textContent = 'Yapay zekâ modeli yüklenemedi (internet gerekir). Değnek veya Kement ile devam edebilirsin.';
          setMode('lasso'); hint.textContent = 'Yapay zekâ modeli yüklenemedi (internet gerekir). Kement ile nesnenin etrafını çiz.';
        } finally { segBusy = false; }
      }

      /* ---------------------------------------------- işaretçi (değnek/kement/fırça) */
      const toImg = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * w, y: (e.clientY - r.top) / r.height * h, nx: clamp((e.clientX - r.left) / r.width, 0, 1), ny: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
      let drag = null;
      const dab = (cx, cy, rad, val) => {
        const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(w - 1, Math.ceil(cx + rad)), y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(h - 1, Math.ceil(cy + rad)), r2 = rad * rad;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= r2) mask[y * w + x] = val; }
      };
      const radius = () => Number(brEl.value) / 100 * Math.max(w, h) / 2;
      canvas.addEventListener('pointerdown', e => {
        if (previewUrl) return;
        e.preventDefault(); canvas.setPointerCapture(e.pointerId);
        const p = toImg(e);
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, last: p, pts: [p], moved: false };
        if (mode === 'erase' || mode === 'restore') { pushHist(); dab(p.x, p.y, radius(), mode === 'erase' ? 0 : 255); renderSoon(); }
      });
      canvas.addEventListener('pointermove', e => {
        if (!drag || drag.id !== e.pointerId) return;
        e.preventDefault();
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
        const p = toImg(e);
        if (mode === 'lasso') { drag.pts.push(p); poly.setAttribute('points', drag.pts.map(a => a.nx.toFixed(4) + ',' + a.ny.toFixed(4)).join(' ')); }
        else if (mode === 'erase' || mode === 'restore') {
          const d = Math.hypot(p.x - drag.last.x, p.y - drag.last.y), step = Math.max(1, radius() / 3), n = Math.max(1, Math.ceil(d / step));
          for (let i = 1; i <= n; i++) dab(drag.last.x + (p.x - drag.last.x) * i / n, drag.last.y + (p.y - drag.last.y) * i / n, radius(), mode === 'erase' ? 0 : 255);
          renderSoon();
        }
        drag.last = p;
      });
      const up = e => {
        if (!drag || drag.id !== e.pointerId) return;
        const d = drag; drag = null; poly.setAttribute('points', '');
        if (e.type === 'pointercancel') return;
        if ((mode === 'obj' || mode === 'objn') && !d.moved) { objTap(d.last.nx, d.last.ny, mode === 'obj'); }
        else if (mode === 'wand' && !d.moved) {
          pushHist(); const n = wand(d.last.x, d.last.y, Number(tolEl.value));
          if (!n) { hist.pop(); undoBtn.disabled = !hist.length; hint.textContent = 'Burası zaten silinmiş. Başka bir yere dokun.'; } else render();
        } else if (mode === 'lasso' && d.pts.length > 5) {
          pushHist();
          const m = document.createElement('canvas'); m.width = w; m.height = h; const mc = m.getContext('2d', { willReadFrequently: true });
          mc.fillStyle = '#fff'; mc.beginPath(); d.pts.forEach((p, i) => i ? mc.lineTo(p.x, p.y) : mc.moveTo(p.x, p.y)); mc.closePath(); mc.fill();
          const md = mc.getImageData(0, 0, w, h).data;
          for (let i = 0; i < w * h; i++) if (md[i * 4 + 3] < 128) mask[i] = 0;
          render();
        }
      };
      canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

      q('[data-undo]').addEventListener('click', () => { showCanvas(); if (hist.length) { mask = hist.pop(); render(); } undoBtn.disabled = !hist.length; });
      q('[data-reset]').addEventListener('click', () => { showCanvas(); pushHist(); mask.fill(255); render(); });
      shBtn.addEventListener('click', () => shBtn.classList.toggle('on'));

      /* ------------------------------------------------------------- çıktı */
      function build() {
        // 1) kenarı yumuşat: [1 2 1] süzgeç + kontrast
        const a = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) a[i] = (od[i * 4 + 3] * mask[i] + 127) / 255 | 0;
        const t = new Uint8Array(w * h), s2 = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (a[y * w + Math.max(0, x - 1)] + 2 * a[i] + a[y * w + Math.min(w - 1, x + 1)]) >> 2; }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; s2[i] = clamp(((t[Math.max(0, y - 1) * w + x] + 2 * t[i] + t[Math.min(h - 1, y + 1) * w + x]) >> 2) * 1.0, 0, 255); }
        for (let i = 0; i < w * h; i++) s2[i] = clamp((s2[i] - 60) * 1.45, 0, 255);
        // 2) kırp
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (s2[y * w + x] > 14) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) return null;
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        const cut = document.createElement('canvas'); cut.width = bw; cut.height = bh;
        const cc = cut.getContext('2d'), cimg = cc.createImageData(bw, bh);
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          const si = (y + y0) * w + (x + x0), sp = si * 4, dp = (y * bw + x) * 4;
          cimg.data[dp] = od[sp]; cimg.data[dp + 1] = od[sp + 1]; cimg.data[dp + 2] = od[sp + 2]; cimg.data[dp + 3] = s2[si];
        }
        cc.putImageData(cimg, 0, 0);
        // 3) beyaz kenar + gölge
        const r = Number(olEl.value) * Math.max(bw, bh) / 300, shadow = shBtn.classList.contains('on');
        if (r < 0.5 && !shadow) return { canvas: cut };
        const pad = Math.ceil(r + (shadow ? Math.max(8, r * .9 + 8) : 0) + 3);
        const out = document.createElement('canvas'); out.width = bw + pad * 2; out.height = bh + pad * 2;
        const oc2 = out.getContext('2d');
        const sil = document.createElement('canvas'); sil.width = bw; sil.height = bh;
        const sc = sil.getContext('2d'); sc.drawImage(cut, 0, 0); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = '#fff'; sc.fillRect(0, 0, bw, bh);
        const union = document.createElement('canvas'); union.width = out.width; union.height = out.height;
        const uc = union.getContext('2d');
        if (r >= .5) { for (const rr of [r, r * .66, r * .33]) for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; uc.drawImage(sil, pad + Math.cos(an) * rr, pad + Math.sin(an) * rr); } }
        uc.drawImage(sil, pad, pad);
        if (shadow) { oc2.save(); oc2.shadowColor = 'rgba(40,25,20,.38)'; oc2.shadowBlur = Math.max(6, r * .8 + 6); oc2.shadowOffsetY = Math.max(2, r * .35 + 2); oc2.drawImage(union, 0, 0); oc2.restore(); }
        oc2.drawImage(union, 0, 0);
        oc2.drawImage(cut, pad, pad);
        return { canvas: out };
      }
      const toBlob = c => new Promise(r => c.toBlob(b => r(b), 'image/png'));

      q('[data-prev]').addEventListener('click', async () => {
        if (previewUrl) { showCanvas(); return; }
        const res = build(); if (!res) { hint.textContent = 'Önizlenecek bir şey kalmadı.'; return; }
        const b = await toBlob(res.canvas); previewUrl = URL.createObjectURL(b);
        pimg.src = previewUrl; pimg.style.display = 'block'; canvas.style.visibility = 'hidden'; prevBtn.classList.add('on');
        hint.textContent = 'Önizleme: sticker böyle görünecek. Düzenlemeye dönmek için tekrar dokun.';
      });

      const done = v => { if (finished) return; finished = true; if (previewUrl) URL.revokeObjectURL(previewUrl); document.removeEventListener('keydown', onKey, true); root.remove(); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', onKey, true);
      q('[data-x]').addEventListener('click', () => done(null));
      q('[data-ok]').addEventListener('click', async () => {
        const res = build();
        if (!res) { hint.textContent = 'Görselin tamamı silinmiş. "Geri al" veya "Sıfırla" ile düzelt.'; return; }
        const b = await toBlob(res.canvas);
        try { window.ajandaSaveSticker && window.ajandaSaveSticker(b); } catch (_) {}
        done({ blob: b, aspect: res.canvas.width / res.canvas.height });
      });
      setMode('obj');
    });
  }

  window.ajandaStickerMaker = { open };
})();

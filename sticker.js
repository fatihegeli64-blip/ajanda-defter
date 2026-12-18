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

  function open(blob, opts) {
    return new Promise(async resolve => {
      let img;
      // Bellek: fotoğraf çalışma boyutuna küçültülerek açılır (olmazsa eski yöntem)
      try { img = (window.ajandaDecodeScaled && await window.ajandaDecodeScaled(blob, WORK)) || await decode(blob); } catch (e) { console.warn(e); resolve(null); return; }
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const k = Math.min(1, WORK / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
      const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
      const octx = oc.getContext('2d', { willReadFrequently: true }); octx.drawImage(img, 0, 0, w, h); if (img.close) { try { img.close(); } catch (_) {} }
      const od = octx.getImageData(0, 0, w, h).data;
      let mask = new Uint8Array(w * h).fill(255);
      const hist = [];
      const pushHist = () => { hist.push(mask.slice()); if (hist.length > 12) hist.shift(); undoBtn.disabled = false; };

      /* ------------------------------------------------------------ arayüz */
      const root = el('div', 'aj-sm');
      root.classList.add('v2');
      root.innerHTML = '<header><button type="button" data-x>Vazgeç</button><b>Sticker yap</b><button type="button" class="hb" data-prev title="Önizle" aria-label="Önizle"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg></button><button type="button" class="go" data-ok><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Bitti</button></header>' +
        '<div class="stage"><div class="cv"><canvas></canvas><svg class="ov" viewBox="0 0 1 1" preserveAspectRatio="none"><polyline points=""/></svg><img alt="" style="display:none;max-width:100%;max-height:calc(100dvh - 300px)"></div></div>' +
        '<div class="panel"><div class="hint"></div>' +
        '<div class="tools"><button type="button" data-ai class="ai"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l1.7 4.6 4.6 1.7-4.6 1.7L12 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg><span>Otomatik</span></button><button type="button" data-m="wand"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 19.5l10-10"/><path d="M13 8l3 3"/><path d="M16 3.5v2.5M14.75 4.75h2.5M20 8v2.5M18.75 9.25h2.5M19.5 3.5l.01"/></svg><span>Değnek</span></button><button type="button" data-m="lasso"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="9.5" rx="7.5" ry="5" stroke-dasharray="2.6 2.6"/><path d="M8.2 13.9c-1.1 1.3-.9 3.1.8 3.8 1.3.5 2.6-.3 2.3-1.7"/></svg><span>Kement</span></button><button type="button" data-m="erase"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19.5h10.5"/><path d="M4.7 14.7l8.6-8.6a2 2 0 0 1 2.8 0l2.3 2.3a2 2 0 0 1 0 2.8L10 19.5H9.4z"/><path d="M9 10.4l5.1 5.1"/></svg><span>Sil</span></button><button type="button" data-m="restore"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.5 3.5l2 2-9.2 9.2-2-2z"/><path d="M9.3 12.7c-2.2-.3-3.8 1.2-3.8 3.3 0 1.3-.7 2.2-2 2.5 3.3 2 7.8.8 7.8-3.4"/></svg><span>Geri getir</span></button></div>' +
        '<div class="sl" data-for="wand"><span>Hassasiyet</span><input type="range" min="6" max="90" value="30" data-tol></div>' +
        '<div class="sl" data-for="brush" hidden><span>Fırça</span><input type="range" min="1" max="14" value="4" data-br></div>' +
        '<div class="foot"><button type="button" class="ib" data-undo disabled title="Geri al" aria-label="Geri al"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6.5L4.5 11 9 15.5"/><path d="M4.5 11h10a5 5 0 0 1 0 10H12"/></svg></button><button type="button" class="ib" data-reset title="Baştan başla" aria-label="Baştan başla"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/></svg></button><span class="sep"></span><label class="ol"><span>Kenar</span><input type="range" min="0" max="12" value="5" data-ol></label><button type="button" class="ib on" data-shadow title="Gölge" aria-label="Gölge"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="11" height="11" rx="2.5"/><path d="M18.5 8.5v8a2 2 0 0 1-2 2h-8"/></svg></button><button type="button" data-auto hidden></button></div></div>';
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

      let mode = 'wand', previewUrl = null, finished = false;
      const HINTS = {
        wand: 'Silmek istediğin arka plana dokun',
        lasso: 'Nesnenin etrafını parmağınla çiz, dışı silinir',
        erase: 'Silmek istediğin yerleri boya',
        restore: 'Yanlışlıkla silinen yerleri boyayarak geri getir'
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
        if (mode === 'wand' && !d.moved) {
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
        const res = build(); if (!res) { hint.textContent = 'Önizlenecek bir şey kalmadı'; return; }
        const b = await toBlob(res.canvas); previewUrl = URL.createObjectURL(b);
        pimg.src = previewUrl; pimg.style.display = 'block'; canvas.style.visibility = 'hidden'; prevBtn.classList.add('on');
        hint.textContent = 'Önizleme: sticker böyle görünecek. Düzenlemeye dönmek için tekrar dokun.';
      });

      const done = v => { if (finished) return; finished = true; if (previewUrl) URL.revokeObjectURL(previewUrl); document.removeEventListener('keydown', onKey, true); root.remove(); resolve(v); for (const c of [oc, canvas]) { try { c.width = c.height = 0; } catch (_) {} } hist.length = 0; };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', onKey, true);
      q('[data-x]').addEventListener('click', () => done(null));
      q('[data-ok]').addEventListener('click', async () => {
        const res = build();
        if (!res) { hint.textContent = 'Fotoğrafın tamamı silinmiş. "Geri al" veya "Sıfırla" ile düzelt.'; return; }
        const b = await toBlob(res.canvas);
        try { window.ajandaSaveSticker && window.ajandaSaveSticker(b); } catch (_) {}
        done({ blob: b, aspect: res.canvas.width / res.canvas.height });
      });
      setMode('wand');
      /* yapay zekâ ile otomatik ayırma */
      const aiBtn = q('[data-ai]');
      async function runAI() {
        if (!window.ajandaAICut) { hint.textContent = 'Yapay zekâ modülü yüklenmedi'; return; }
        showCanvas(); aiBtn.disabled = true; root.classList.add('busy');
        hint.textContent = 'Yapay zekâ hazırlanıyor…';
        try {
          await window.ajandaAICut.load((f, t) => { hint.textContent = 'Model indiriliyor (yalnızca ilk seferde, ~' + Math.max(1, Math.round((t || 45e6) / 1e6)) + ' MB): %' + Math.round(f * 100); });
          hint.textContent = 'Nesne ayrılıyor…';
          await new Promise(r => setTimeout(r, 30));
          const a = await window.ajandaAICut.alpha(oc);
          pushHist(); for (let i = 0; i < w * h; i++) mask[i] = a[i]; render();
          let any = 0; for (let i = 0; i < w * h; i += 97) if (a[i] > 128) { any = 1; break; }
          hint.textContent = any ? 'Hazır! Eksik ya da fazla yer varsa Sil / Geri getir ile düzelt.' : 'Belirgin bir nesne bulunamadı. Kement veya değnek ile dene.';
        } catch (e) {
          console.warn('yapay zekâ', e);
          q('[data-auto]').click();
          hint.textContent = 'Yapay zekâ için ilk seferde internet gerekiyor. Şimdilik kenarlardan otomatik silindi.';
        } finally { aiBtn.disabled = false; root.classList.remove('busy'); }
      }
      aiBtn.addEventListener('click', runAI);
      if (opts && opts.ai) setTimeout(runAI, 60);
    });
  }

  window.ajandaStickerMaker = { open };
})();

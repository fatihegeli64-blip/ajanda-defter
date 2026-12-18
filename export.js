/* Ajanda Studio — export.js: notlar ve çıkartmalar dahil PDF dışa aktarma (sayfalar JPEG olarak gömülür). */
(() => {
  'use strict';
  const toast = msg => { let t = document.getElementById('ajExpToast'); if (!t) { t = document.createElement('div'); t.id = 'ajExpToast'; t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;background:#1d2033;color:#fff;padding:10px 18px;border-radius:99px;font:14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.3)'; document.body.appendChild(t); } t.textContent = msg; t.style.display = msg ? 'block' : 'none'; };
  const enc = new TextEncoder();
  function buildPdf(pages) { // pages: [{jpeg:Uint8Array,w,h (piksel)}]
    const parts = [], offs = []; let len = 0;
    const push = d => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); push(body); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const N = pages.length;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    pages.forEach((p, i) => {
      const pg = 3 + i * 3, im = pg + 1, ct = pg + 2, W = +(p.w * .75).toFixed(2), H = +(p.h * .75).toFixed(2);
      obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
      offs[im] = len; push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream\nendobj\n');
      const c = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
      obj(ct, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    });
    const xr = len, total = 3 + N * 3;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let n = 1; n < total; n++) push(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  const safeName = t => (t || 'Efnotes').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim() || 'Efnotes';
  // Sayfa aralığı: "1-3, 5" → [1,2,3,5]
  function parseRange(txt, total) {
    const out = new Set();
    String(txt || '').split(/[,;\s]+/).forEach(p => {
      const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) return;
      let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
      for (let i = Math.max(1, a); i <= Math.min(total, b); i++) out.add(i);
    });
    return [...out].sort((x, y) => x - y);
  }
  async function renderPage(n, o) {
    const S = pageSize(0), page = await pdf.getPage(n), v0 = page.getViewport({ scale: 1 });
    const fit = Math.min(S.width / v0.width, S.height / v0.height), fw = v0.width * fit, fh = v0.height * fit, fx = (S.width - fw) / 2, fy = (S.height - fh) / 2;
    const k = Math.min(2.2, 1700 / fw), c = document.createElement('canvas');
    c.width = Math.round(fw * k); c.height = Math.round(fh * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    if (o.bg) await page.render({ canvasContext: x, viewport: page.getViewport({ scale: fit * k }) }).promise;
    if (o.objs && window.studioPrepare) await window.studioPrepare([n], { scale: k, full: true });
    x.save(); x.translate(-fx * k, -fy * k); x.scale(k, k);
    if (o.objs && window.studioPaintObjects) window.studioPaintObjects(x, n, S.width, S.height, null);
    if (o.ink) paintStrokes(x, (strokes[n] || []).filter(s => s && !s.cut), S.width, S.height);
    x.restore();
    if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(page, n);
    return c;
  }
  async function shareFiles(files) { // [{name, blob}]
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      const P = C.Plugins || {}, FS = P.Filesystem, SH = P.Share;
      if (FS && SH) {
        const uris = [];
        for (const f of files) {
          let w;
          if (window.ajandaWriteBlobNative) w = await window.ajandaWriteBlobNative(FS, f.name, f.blob, 'CACHE');
          else { const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f.blob); }); w = await FS.writeFile({ path: f.name, data, directory: 'CACHE' }); }
          uris.push(w.uri);
        }
        await SH.share(uris.length === 1 ? { title: files[0].name, url: uris[0], dialogTitle: files[0].name } : { title: 'Efnotes', files: uris, dialogTitle: 'Dışa aktar' });
        return;
      }
    }
    try { const fl = files.map(f => new File([f.blob], f.name, { type: f.blob.type })); if (navigator.canShare && navigator.canShare({ files: fl })) { await navigator.share({ files: fl, title: files[0].name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); await new Promise(r => setTimeout(r, 300)); }
  }
  async function runExport(o) {
    if (typeof pdf === 'undefined' || !pdf) { toast('Önce bir defter aç'); setTimeout(() => toast(''), 2000); return; }
    const list = o.pages && o.pages.length ? o.pages : Array.from({ length: pdf.numPages }, (_, i) => i + 1);
    const name = safeName(o.name);
    try {
      const out = [], files = [];
      for (let i = 0; i < list.length; i++) {
        toast(`Hazırlanıyor… ${i + 1}/${list.length}`);
        const c = await renderPage(list[i], o);
        if (o.fmt === 'png') files.push({ name: name + (list.length > 1 ? ' - ' + list[i] : '') + '.png', blob: await new Promise(r => c.toBlob(r, 'image/png')) });
        else { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); out.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height }); }
        c.width = c.height = 0;   // bellek: sayfa tuvali dosyaya yazıldı, pikselleri hemen bırakılır
        await new Promise(r => setTimeout(r, 0));
      }
      if (o.fmt !== 'png') files.push({ name: name + '.pdf', blob: buildPdf(out) });
      toast('');
      await shareFiles(files);
    } catch (e) { console.error(e); toast('Dışa aktarılamadı: ' + (e.message || e)); setTimeout(() => toast(''), 3500); }
  }
  // Eski çağrı (kütüphaneden): tüm sayfalar, notlarıyla PDF
  async function exportPdf(title) { return runExport({ fmt: 'pdf', name: (title || 'Efnotes') + ' (notlu)', bg: true, ink: true, objs: true }); }

  /* ---------- Dışa aktar ekranı ---------- */
  const css = `#ajExp{--x:0;position:fixed;inset:0;z-index:100060;background:rgba(20,22,40,.35);display:none;align-items:flex-end;justify-content:center}
  #ajExp.open{display:flex}
  #ajExp .sh{width:min(560px,100vw);max-height:calc(100dvh - 24px);overflow:auto;background:#f2f2f6;color:#1d2033;border-radius:26px 26px 0 0;padding:14px 16px calc(22px + env(safe-area-inset-bottom));box-sizing:border-box;font:16px system-ui,-apple-system,sans-serif;animation:ajexin .22s ease-out;-webkit-overflow-scrolling:touch}
  @media(min-width:700px){#ajExp{align-items:center}#ajExp .sh{border-radius:26px}}
  @keyframes ajexin{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}
  #ajExp .hd{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;margin-bottom:8px}
  #ajExp .hd b{text-align:center;font:700 18px system-ui}
  #ajExp .hd button{border:1px solid rgba(29,32,51,.1);background:#fff;border-radius:99px;padding:10px 18px;font:600 15px system-ui;color:#1d2033;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.06)}
  #ajExp .hd .go{background:var(--accent,#b0577f);color:#fff;border-color:transparent}
  #ajExp h6{margin:18px 6px 8px;font:500 14px system-ui;color:#6b6f82}
  #ajExp .card{background:#fff;border-radius:18px;overflow:hidden}
  #ajExp .rw{display:flex;align-items:center;gap:12px;min-height:54px;padding:0 16px;position:relative;cursor:pointer}
  #ajExp .rw+.rw::before{content:"";position:absolute;left:16px;right:0;top:0;height:1px;background:rgba(29,32,51,.08)}
  #ajExp .rw .v{margin-left:auto;color:#6b6f82;display:flex;align-items:center;gap:6px}
  #ajExp .rw svg{width:16px;height:16px;fill:none;stroke:#a0a3b1;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  #ajExp .rw .ck{width:20px;height:20px;stroke:var(--accent,#b0577f);stroke-width:2.6;margin-left:auto}
  #ajExp .rw.sub{padding-left:28px;min-height:48px;font-size:15px}
  #ajExp input[type=text]{flex:1;border:0;outline:0;background:transparent;font:16px system-ui;color:#1d2033;padding:16px 0;min-width:0}
  #ajExp .rng{flex:1;text-align:right;border:0;outline:0;background:#f2f2f6;border-radius:10px;padding:8px 10px;font:15px system-ui;max-width:150px}
  #ajExp .tip{margin:8px 6px 0;font:13px system-ui;color:#8a5370}
  #ajExp .sw{margin-left:auto;width:50px;height:30px;border-radius:15px;background:#d6d6dc;position:relative;flex:0 0 auto;transition:background .15s}
  #ajExp .sw::after{content:"";position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .15s}
  #ajExp .sw.on{background:var(--accent,#b0577f)}#ajExp .sw.on::after{left:22px}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const CH = '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>', CK = '<svg class="ck" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const FMT = { pdf: ['PDF', 'Notlar, stickerlar ve sayfalar tek PDF dosyasında.'], png: ['Görüntü (PNG)', 'Her sayfa ayrı bir resim dosyası olur.'] };
  const RNG = { all: 'Tüm sayfalar', cur: 'Açık sayfa', custom: 'Özel aralık' };
  let host = null;
  function openExport(title, preset) {
    if (typeof pdf === 'undefined' || !pdf) { toast('Önce bir defter aç'); setTimeout(() => toast(''), 2000); return; }
    const O = { fmt: 'pdf', name: safeName(title), rng: 'all', custom: '', bg: true, ink: true, objs: true, openF: false, openR: false };
    try { Object.assign(O, JSON.parse(localStorage.getItem('ajanda-export-opts') || '{}'), { name: safeName(title), openF: false, openR: false }, preset || {}); delete O.anchor; } catch (_) {}
    if (!host) { host = document.createElement('div'); host.id = 'ajExp'; document.body.appendChild(host); host.addEventListener('pointerdown', e => { if (e.target === host) host.classList.remove('open'); }); }
    const total = pdf.numPages, curPages = () => { const a = [Math.max(1, current)]; try { if (pages[1] && !pages[1].hidden && current + 1 <= total) a.push(current + 1); } catch (_) {} return a; };
    const paint = () => {
      const nm = host.querySelector('#exN'); if (nm) O.name = nm.value;
      const rg = host.querySelector('#exR'); if (rg) O.custom = rg.value;
      const sw = (k, t) => `<div class="rw" data-t="${k}"><span>${t}</span><i class="sw${O[k] ? ' on' : ''}"></i></div>`;
      host.innerHTML = `<div class="sh" role="dialog" aria-label="Dışa aktar">
        <div class="hd"><button type="button" data-x>Vazgeç</button><b>Dışa aktar</b><button type="button" class="go" data-go>Aktar</button></div>
        <h6>Biçim</h6><div class="card"><div class="rw" data-f><span>${FMT[O.fmt][0]}</span><span class="v">${CH}</span></div>
        ${O.openF ? Object.keys(FMT).map(k => `<div class="rw sub" data-fk="${k}"><span>${FMT[k][0]}</span>${O.fmt === k ? CK : ''}</div>`).join('') : ''}</div>
        <h6>Dosya adı</h6><div class="card"><div class="rw"><input type="text" id="exN" value="${O.name.replace(/"/g, '&quot;')}" aria-label="Dosya adı"></div></div>
        <h6>Seçenekler</h6><div class="card">
          <div class="rw" data-r><span>Sayfa aralığı</span><span class="v">${RNG[O.rng]}${O.rng === 'cur' ? ' (' + curPages().join('–') + ')' : ''} ${CH}</span></div>
          ${O.openR ? Object.keys(RNG).map(k => `<div class="rw sub" data-rk="${k}"><span>${RNG[k]}</span>${O.rng === k ? CK : ''}</div>`).join('') : ''}
          ${O.rng === 'custom' ? `<div class="rw sub"><span>Sayfalar</span><input class="rng" id="exR" type="text" inputmode="numeric" placeholder="ör. 1-3, 5" value="${O.custom}"></div>` : ''}
        </div>
        <div class="card" style="margin-top:12px">${sw('bg', 'Sayfa arka planı')}${sw('ink', 'Kalem notları')}${sw('objs', 'Sticker, fotoğraf ve metin')}</div>
      </div>`;
      host.querySelector('[data-x]').onclick = () => host.classList.remove('open');
      host.querySelector('[data-f]').onclick = () => { O.openF = !O.openF; paint(); };
      host.querySelectorAll('[data-fk]').forEach(r => r.onclick = () => { O.fmt = r.dataset.fk; O.openF = false; paint(); });
      host.querySelector('[data-r]').onclick = () => { O.openR = !O.openR; paint(); };
      host.querySelectorAll('[data-rk]').forEach(r => r.onclick = () => { O.rng = r.dataset.rk; O.openR = false; paint(); if (O.rng === 'custom') setTimeout(() => { const i = host.querySelector('#exR'); i && i.focus(); }, 50); });
      host.querySelectorAll('[data-t]').forEach(r => r.onclick = () => { O[r.dataset.t] = !O[r.dataset.t]; paint(); });
      host.querySelector('[data-go]').onclick = () => {
        const nm = host.querySelector('#exN'); if (nm) O.name = nm.value;
        const rg = host.querySelector('#exR'); if (rg) O.custom = rg.value;
        let list = null;
        if (O.rng === 'cur') list = curPages();
        if (O.rng === 'custom') { list = parseRange(O.custom, total); if (!list.length) { toast('Sayfa aralığını yaz: ör. 1-3, 5'); setTimeout(() => toast(''), 2200); return; } }
        try { const { fmt, rng, custom, bg, ink, objs } = O; localStorage.setItem('ajanda-export-opts', JSON.stringify({ fmt, rng: rng === 'custom' ? 'all' : rng, bg, ink, objs })); } catch (_) {}
        host.classList.remove('open');
        runExport({ fmt: O.fmt, name: O.name, pages: list, bg: O.bg, ink: O.ink, objs: O.objs });
      };
      if (host.classList.contains('open')) window.ajandaAnchorPop(host.querySelector('.sh'), preset && preset.anchor, 320);
    };
    paint(); host.classList.add('open'); window.ajandaAnchorPop(host.querySelector('.sh'), preset && preset.anchor, 320);
  }
  window.ajandaExportDialog = openExport;
  // Açılır kutuyu (Sayfa ekle gibi) bir düğmenin altına yerleştirir.
  window.ajandaAnchorPop = function (card, anchor, maxW) {
    const vis = b => b && b.getBoundingClientRect && b.getBoundingClientRect().width > 0;
    const a = vis(anchor) ? anchor : [document.getElementById('ajMoreBtn'), document.getElementById('toolNav')].find(vis);
    const r = a ? a.getBoundingClientRect() : { left: innerWidth / 2, width: 0, bottom: 70 };
    const W = Math.min(maxW || 380, innerWidth - 16), cx = r.left + r.width / 2, left = Math.max(8, Math.min(innerWidth - W - 8, cx - W / 2)), top = r.bottom + 12;
    card.style.width = W + 'px'; card.style.left = left + 'px'; card.style.top = top + 'px';
    card.style.maxHeight = (innerHeight - top - 16) + 'px';
    card.style.setProperty('--c', Math.max(20, Math.min(W - 34, cx - left - 7)) + 'px');
  };
  window.ajandaExportPdf = exportPdf;
})();

(() => {
  const st = document.createElement('style');
  st.textContent = `
  html body #ajExp{background:transparent!important;display:none;align-items:initial!important}
  html body #ajExp.open{display:block!important}
  html body #ajExp .sh{position:absolute!important;border-radius:22px!important;background:#f5f5f8!important;box-shadow:0 16px 44px rgba(30,32,70,.25)!important;padding:10px 10px 12px!important;animation:ajapin .18s ease-out!important;overflow:auto;font-size:15px!important}
  html body #ajExp .sh::before{content:"";position:fixed;display:none}
  html body #ajExp .hd{margin-bottom:2px!important}
  html body #ajExp .hd b{font:700 15px system-ui!important}
  html body #ajExp .hd button{padding:6px 12px!important;font:600 13px system-ui!important}
  html body #ajExp h6{margin:10px 4px 5px!important;font-size:12px!important}
  html body #ajExp .rw{min-height:40px!important;padding:0 12px!important;font-size:13.5px!important}
  html body #ajExp .rw.sub{min-height:36px!important}
  html body #ajExp .card{border-radius:14px!important}
  html body #ajExp input[type=text]{padding:9px 0!important;font-size:14px!important}
  html body #ajExp .sw{width:40px!important;height:24px!important}html body #ajExp .sw::after{width:20px!important;height:20px!important}html body #ajExp .sw.on::after{left:18px!important}
  `;
  document.head.appendChild(st);
})();

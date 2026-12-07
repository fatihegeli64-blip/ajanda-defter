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
  async function exportPdf(title) {
    if (typeof pdf === 'undefined' || !pdf) { toast('Önce bir defter aç'); setTimeout(() => toast(''), 2000); return; }
    const out = [], S = pageSize(0), total = pdf.numPages;
    try {
      for (let n = 1; n <= total; n++) {
        toast(`PDF hazırlanıyor… ${n}/${total}`);
        const page = await pdf.getPage(n), v0 = page.getViewport({ scale: 1 });
        const fit = Math.min(S.width / v0.width, S.height / v0.height), fw = v0.width * fit, fh = v0.height * fit, fx = (S.width - fw) / 2, fy = (S.height - fh) / 2;
        const k = Math.min(2.2, 1700 / fw), c = document.createElement('canvas');
        c.width = Math.round(fw * k); c.height = Math.round(fh * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        const vp = page.getViewport({ scale: fit * k });
        await page.render({ canvasContext: x, viewport: vp }).promise;
        if (window.studioPrepare) await window.studioPrepare([n]);
        x.save(); x.translate(-fx * k, -fy * k); x.scale(k, k);
        paintStrokes(x, strokes[n] || [], S.width, S.height);
        if (window.studioPaintObjects) window.studioPaintObjects(x, n, S.width, S.height, null);
        x.restore();
        const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
        out.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
        await new Promise(r => setTimeout(r, 0));
      }
      const blob = buildPdf(out), name = (title || 'Efnotes').replace(/[^\p{L}\p{N} ._-]/gu, ' ').trim() + ' (notlu).pdf';
      toast('');
      try { if (window.ajandaNativeShare && await window.ajandaNativeShare(name, blob)) return; } catch (err) { console.warn(err); }
      try { const f = new File([blob], name, { type: 'application/pdf' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    } catch (e) { console.error(e); toast('PDF oluşturulamadı: ' + (e.message || e)); setTimeout(() => toast(''), 3500); }
  }
  window.ajandaExportPdf = exportPdf;
})();

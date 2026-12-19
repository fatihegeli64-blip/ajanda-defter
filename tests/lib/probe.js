// Render/bellek sondası (yalnızca testler): PDF.js render görevleri, tuval pikselleri, uzun görevler.
// install(ctx)  → sayfa açılmadan önce (addInitScript): tuval kaydı + uzun görev gözlemcisi
// hookPdf(p)    → defter açıldıktan sonra: PDFPageProxy.render sarılır (etkin / en çok eşzamanlı / iptal / bayat bitiş)
// read(p)       → anlık değerler; reset(p) → sayaçları sıfırla
module.exports.install = ctx => ctx.addInitScript(() => {
  const P = window.__probe = { cv: [], lt: [], maxCanvas: 0, maxCanvasWH: '', created: 0 };
  const ce = Document.prototype.createElement;
  Document.prototype.createElement = function (t, ...a) { const e = ce.call(this, t, ...a); if (String(t).toLowerCase() === 'canvas') { P.created++; P.cv.push(new WeakRef(e)); if (P.cv.length > 4000) P.cv = P.cv.filter(r => r.deref()); } return e; };
  // tek tuvalin ulaştığı en büyük boyut (genişlik/yükseklik atamalarında)
  for (const prop of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, prop);
    Object.defineProperty(HTMLCanvasElement.prototype, prop, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); const px = d.get.call(this) * (prop === 'width' ? this.height : this.width); if (px > P.maxCanvas) { P.maxCanvas = px; P.maxCanvasWH = this.width + 'x' + this.height; } } }); }
  P.canvas = () => { let dom = 0, off = 0, n = 0; for (const r of P.cv) { const c = r.deref(); if (!c) continue; const px = c.width * c.height; if (px <= 4) continue; n++; if (c.isConnected) dom += px; else off += px; } return { dom, off, n }; };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch (_) {}
});
module.exports.hookPdf = p => p.evaluate(async () => {
  const P = window.__probe; if (P.pdfHooked) return; const page = await pdf.getPage(1), proto = Object.getPrototypeOf(page); P.pdfHooked = true;
  Object.assign(P, { active: 0, maxActive: 0, started: 0, done: 0, cancelled: 0, cancelCalls: 0, stale: 0, staleMs: 0, gestureMs: 0, errors: 0 });
  const orig = proto.render; const ver = () => [typeof renderVersion !== 'undefined' ? renderVersion : 0, window.TE && TE.gen ? TE.gen() : 0].join();
  proto.render = function (...a) {
    const task = orig.apply(this, a), t0 = performance.now(), v0 = ver(); P.active++; P.started++; if (P.active > P.maxActive) P.maxActive = P.active;
    const c0 = task.cancel.bind(task); task.cancel = (...x) => { P.cancelCalls++; return c0(...x); };
    task.promise.then(() => { P.done++; if (ver() !== v0) { P.stale++; P.staleMs += performance.now() - t0; } }, e => { if (e && e.name === 'RenderingCancelledException') P.cancelled++; else P.errors++; }).finally(() => { P.active--; });
    return task;
  };
  // hareket sürerken (parmak ekranda) çalışmaya devam eden PDF çizimi süresi
  let last = performance.now(); const tick = () => { const now = performance.now(); if (P.active > 0 && typeof pointers !== 'undefined' && pointers.size > 0) P.gestureMs += now - last; last = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
});
module.exports.read = p => p.evaluate(() => { const P = window.__probe, c = P.canvas(); return { active: P.active, maxActive: P.maxActive, started: P.started, done: P.done, cancelled: P.cancelled, cancelCalls: P.cancelCalls, stale: P.stale, staleMs: Math.round(P.staleMs), gestureMs: Math.round(P.gestureMs), errors: P.errors, canvasDomMB: +(c.dom * 4 / 1048576).toFixed(1), canvasOffMB: +(c.off * 4 / 1048576).toFixed(1), canvasN: c.n, maxCanvasMB: +(P.maxCanvas * 4 / 1048576).toFixed(1), maxCanvasWH: P.maxCanvasWH, longMax: Math.max(0, ...P.lt), longN: P.lt.length,
  te: window.TE && TE.metrics ? TE.metrics() : null }; });
module.exports.reset = p => p.evaluate(() => { const P = window.__probe; P.lt = []; P.maxCanvas = 0; P.maxCanvasWH = ''; for (const k of ['maxActive', 'started', 'done', 'cancelled', 'cancelCalls', 'stale', 'staleMs', 'gestureMs', 'errors']) if (k in P) P[k] = 0; P.maxActive = P.active || 0; });

// Takılma / kapanma günlüğü (cihazda tanı). Cihazdaki donmalar ("Efnotes yanıt vermiyor") ve kapanmalar test ortamında
// oluşmuyor; neyin takıldığını tahmin etmek yerine cihazın kendisi kaydeder, Ayarlar → Bellek durumu'nda gösterilir.
//  - uzun görev (ana iş parçacığı ≥ 300 ms meşgul): süresi, o sırada yavaş çalışan işler (adıyla), yakınlık/sayfa/karo durumu
//  - beklenmedik kapanma: uygulama ekrandayken kapandıysa (çökme, sistemin kapatması) bir sonraki açılışta son durumuyla kaydedilir
// Yazı verisine, kayıt biçimine dokunmaz; yalnızca kendi küçük localStorage anahtarlarını kullanır.
(function () {
  const KEY = 'efnotes-diag', HB = 'efnotes-diag-hb', MAX_LT = 15, MAX_CR = 8;
  let D; try { D = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {} if (!D || typeof D !== 'object') D = {};
  D.lt = Array.isArray(D.lt) ? D.lt : []; D.cr = Array.isArray(D.cr) ? D.cr : [];
  let dirty = false; const save = () => { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (_) {} };
  const r1 = v => Math.round(v * 10) / 10;
  const state = () => { const s = {}; try { s.z = r1(zoom); } catch (_) {} try { s.p = current; } catch (_) {}
    try { s.k = !!(window.TE && TE.on && TE.on()); } catch (_) {}
    try { let n = 0; for (const q of [current, current + 1]) n += (strokes[q] || []).length; s.c = n; } catch (_) {}
    try { const m = window.ajandaMemStats && window.ajandaMemStats(); if (m) s.mb = Math.round(m.toplam); } catch (_) {}
    try { if (performance.memory) s.js = Math.round(performance.memory.usedJSHeapSize / 1048576); } catch (_) {}
    try { if (typeof memNative !== 'undefined' && memNative) s.av = r1(memNative.avail / 1073741824); } catch (_) {}
    return s; };

  // yavaş işler: üst düzey işlevler sarılır (yalnızca süreleri ölçülür; ≥ 80 ms olanlar kısa bir halkada tutulur).
  // Dikkat: yazı işçilerine kaynağı kopyalanan çizim işlevleri (paintStrokes vb.) sarılmaz.
  const slow = [], stack = [];
  // uzun kareler (long-animation-frame): sarılmamış işler de adıyla görünür (işlev adı, dosya:karakter konumu)
  const LF = [];
  const scName = x => { const f = (x.sourceURL || '').split('/').pop().split('?')[0]; const fn = x.sourceFunctionName || (x.invoker || '').replace(/^.*\./, '') || x.invokerType || '?';
    return fn + (f ? ' ' + f + (x.sourceCharPosition >= 0 ? ':' + x.sourceCharPosition : '') : ''); };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) { if (e.duration < 50) continue; const sc = [];
      for (const x of (e.scripts || [])) if (x.duration >= 5) sc.push([scName(x), Math.round(x.duration)]);
      LF.push([e.startTime, e.duration, sc]); if (LF.length > 120) LF.shift(); } }).observe({ type: 'long-animation-frame', buffered: false }); } catch (_) {}
  const lfTop = (t0, t1, k) => { const m = new Map(); for (const [st, d, sc] of LF) if (st + d >= t0 && st <= t1) for (const [n, v] of sc) m.set(n, (m.get(n) || 0) + v);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, v]) => n + ' ' + v); };
  const ajDiag = window.ajDiag = { slow(name, ms) { slow.push([name, Math.round(ms), performance.now()]); if (slow.length > 60) slow.shift(); } };
  function wrap(nm) { const f = window[nm]; if (typeof f !== 'function' || f.__dg) return;
    const w = window[nm] = function () { const t = performance.now(); stack.push(nm);
      try { return f.apply(this, arguments); } finally { stack.pop(); const d = performance.now() - t; if (d >= 30) ajDiag.slow(stack.length ? stack.join('>') + '>' + nm : nm, d); } };
    w.__dg = true; for (const k of Object.keys(f)) { try { w[k] = f[k]; } catch (_) {} } }
  const NAMES = ['spread', 'animatePageTurn', 'redrawHistoryPage', 'inkLayer', 'drawInk', 'composePage', 'renderBase', 'renderVisibleTiles', 'renderSharpPage',
    'hdPaintSliced', 'hdCompose', 'ajandaTurnPrewarm', 'ajandaInkLayer', 'studioPaintObjects', 'studioPrepare', 'scheduleTileRender', 'ajandaMemCheck', 'save', 'flushSave'];
  const wrapAll = () => { for (const nm of NAMES) { try { wrap(nm); } catch (_) {} } };

  function addLT(ms, t0) {
    const t1 = t0 + ms + 20, agg = new Map();
    for (const [n, d, end] of slow) if (end >= t0 && end <= t1) agg.set(n, (agg.get(n) || 0) + d);
    let by = [...agg].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, d]) => n + ' ' + d);
    if (by.length < 2) by = by.concat(lfTop(t0 - 5, t1, 3 - by.length));
    D.lt.push(Object.assign({ t: Date.now(), ms: Math.round(ms), by }, state())); if (D.lt.length > MAX_LT) D.lt.splice(0, D.lt.length - MAX_LT);
    dirty = true; if (ms >= 2000) save();
  }
  // uzun görevler: Android (Chromium) PerformanceObserver; desteklenmezse (iPhone) zamanlayıcı gecikmesinden
  let lto = false;
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration >= 300) addLT(e.duration, e.startTime); }).observe({ type: 'longtask', buffered: false }); lto = true; } catch (_) {}
  if (!lto) { let last = performance.now(); setInterval(() => { const n = performance.now(), late = n - last - 250; last = n; if (late >= 300 && document.visibilityState === 'visible') addLT(late, n - late); }, 250); }

  // beklenmedik kapanma: ekrandayken düzenli "yaşıyorum" kaydı; gizlenince / sayfa kapanırken temiz kapanış işareti
  try { const h = JSON.parse(localStorage.getItem(HB) || 'null');
    if (h && h.vis === 1) { const lastLT = D.lt.length ? D.lt[D.lt.length - 1] : null;
      D.cr.push(Object.assign({}, h, { vis: undefined, lt: lastLT && Math.abs(lastLT.t - h.t) < 15000 ? lastLT.ms + ' ms ' + (lastLT.by[0] || '') : '' }));
      if (D.cr.length > MAX_CR) D.cr.splice(0, D.cr.length - MAX_CR); dirty = true; save(); } } catch (_) {}
  const beat = vis => { try { localStorage.setItem(HB, JSON.stringify(Object.assign({ t: Date.now(), vis }, state()))); } catch (_) {} };
  setInterval(() => { if (document.visibilityState === 'visible') beat(1); save(); }, 3000);
  document.addEventListener('visibilitychange', () => { beat(document.visibilityState === 'visible' ? 1 : 0); save(); });
  addEventListener('pagehide', () => { beat(0); save(); });
  beat(document.visibilityState === 'visible' ? 1 : 0);

  // Bellek durumu ekranına ekle
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'az önce' : m < 60 ? m + ' dk önce' : m < 1440 ? Math.round(m / 60) + ' sa önce' : Math.round(m / 1440) + ' gün önce'; };
  const st = e => [e.z != null ? 'yakınlık ' + e.z : '', e.p != null ? 'sayfa ' + e.p : '', e.k ? 'karo' : '', e.c != null ? e.c + ' çizgi' : '', e.mb != null ? 'önbellek ' + e.mb + ' MB' : '', e.js != null ? 'JS ' + e.js + ' MB' : '', e.av != null ? 'boş ' + e.av + ' GB' : ''].filter(Boolean).join(', ');
  // akıcılık ölçümü: sayfa çevirme / yakınlaşma / yakınken kaydırma sırasında kare süreleri. Uzun karelerde betik (JS) süresi de
  // ölçülür (long-animation-frame): kareler uzun ama betik kısaysa takılma çizim/ekran kartı tarafında, betik uzunsa JS tarafında.
  D.ep = D.ep && typeof D.ep === 'object' ? D.ep : {};
  let ep = null; const loaf = [];
  try { new PerformanceObserver(l => { if (!ep) return; for (const e of l.getEntries()) { let sc = 0; for (const x of (e.scripts || [])) sc += x.duration; loaf.push([e.duration, sc, e.blockingDuration || 0]); } }).observe({ type: 'long-animation-frame', buffered: false }); } catch (_) {}
  const kind = () => { try { if (turning) return 'çevirme'; if (pinchSession || (pointers && pointers.size >= 2)) return 'yakınlaşma'; if (typeof settleRaf !== 'undefined' && settleRaf) return 'yakınlaşma'; if (zoom > 1.01 && pointers && pointers.size === 1) return 'kaydırma'; } catch (_) {} return null; };
  function epEnd() { const e = ep; ep = null; if (!e || e.d.length < 5) { loaf.length = 0; return; }
    const d = e.d, tot = d.reduce((a, b) => a + b, 0), jank = d.filter(x => x > 25).length;
    let lf = 0, ls = 0; for (const [a, b] of loaf) { lf += a; ls += b; } loaf.length = 0;
    const r = { t: Date.now(), n: d.length, fps: Math.round(d.length * 1000 / tot), j: jank, mx: Math.round(Math.max(...d)), lf: Math.round(lf), ls: Math.round(ls), z: (() => { try { return r1(zoom); } catch (_) { return null; } })() };
    r.top = lfTop(e.t0, performance.now(), 3);
    (D.ep[e.k] = D.ep[e.k] || []).push(r); if (D.ep[e.k].length > 3) D.ep[e.k].shift(); dirty = true; }
  function epFrame(t) { if (!ep) return; if (ep.last) ep.d.push(t - ep.last); ep.last = t; const k = kind(); if (k) ep.idle = 0; else if (++ep.idle > 12) return epEnd(); requestAnimationFrame(epFrame); }
  setInterval(() => { if (ep || document.visibilityState !== 'visible') return; const k = kind(); if (!k) return; ep = { k, d: [], last: 0, idle: 0, t0: performance.now() }; loaf.length = 0; requestAnimationFrame(epFrame); }, 100);

  // ortam: tarayıcı ile uygulama (WebView) arasındaki farkı görmek için (sürüm, ekran yenileme hızı, kip)
  let hz = 0; const measureHz = () => { let n = 0, t0 = 0; const f = t => { if (!t0) t0 = t; n++; if (t - t0 < 1000) requestAnimationFrame(f); else hz = Math.max(hz, Math.round((n - 1) * 1000 / (t - t0))); }; requestAnimationFrame(f); };
  setInterval(() => { if (document.visibilityState === 'visible' && !ep) measureHz(); }, 30000);
  if (document.visibilityState === 'visible') setTimeout(measureHz, 4000); else document.addEventListener('visibilitychange', function v() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', v); setTimeout(measureHz, 1500); } });
  const env = () => { const a = []; try { const native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); a.push(native ? 'uygulama (WebView)' : 'tarayıcı'); } catch (_) {}
    const m = /Chrome\/(\d+)/.exec(navigator.userAgent) || /Version\/([\d.]+).*Safari/.exec(navigator.userAgent); if (m) a.push((/Chrome/.test(m[0]) ? 'Chromium ' : 'Safari ') + m[1]);
    if (hz) a.push(hz + ' Hz'); a.push('ekran ' + innerWidth + '×' + innerHeight + ' @' + (Math.round((devicePixelRatio || 1) * 100) / 100));
    try { a.push(window.TE && TE.on && TE.on() ? 'karo açık' : 'karo kapalı'); } catch (_) {}
    try { const w = window.TE && TE.wk && TE.wk(), q = window.TE && TE.pw && TE.pw(); if (w) a.push('yazı işçisi ' + w.n + (w.dead ? ' (arızalı)' : '')); if (q) a.push('sayfa işçisi ' + (q.dead ? 'arızalı' : q.want ? 'açık' : 'kapalı')); } catch (_) {}
    try { if (window.ajandaSafeMode && window.ajandaSafeMode()) a.push('DÜŞÜK BELLEK KİPİ'); } catch (_) {}
    try { const k = Object.keys(strokes || {}).reduce((t, n) => t + (strokes[n] || []).length, 0); a.push('defterde ' + k + ' çizgi'); } catch (_) {}
    return a.join(', '); };
  window.ajandaDiagReport = () => { const L = ['Ortam: ' + env()];
    for (const k of ['çevirme', 'yakınlaşma', 'kaydırma']) { const a = D.ep[k]; if (!a || !a.length) continue; const e = a[a.length - 1];
      L.push('Son ' + k + ': ' + e.fps + ' kare/sn, ' + e.n + ' kare, takılan ' + e.j + ' (en uzun ' + e.mx + ' ms)' + (e.lf ? ', uzun karelerde ' + e.lf + ' ms, bunun ' + e.ls + ' ms\'si JS' : '') + ' (' + ago(e.t) + ')' + (e.top && e.top.length ? '\n   en çok: ' + e.top.join(', ') : '')); }
    const lt = D.lt.slice(-6).reverse(); L.push('Takılmalar (≥0,3 sn): ' + (lt.length ? '' : 'yok'));
    for (const e of lt) L.push('• ' + ago(e.t) + ': ' + (e.ms / 1000).toFixed(1) + ' sn' + (e.by && e.by.length ? ' — ' + e.by.join(', ') : '') + ' (' + st(e) + ')');
    const cr = D.cr.slice(-4).reverse(); L.push('Beklenmedik kapanmalar: ' + (cr.length ? '' : 'yok'));
    for (const e of cr) L.push('• ' + ago(e.t) + ' (' + st(e) + ')' + (e.lt ? ' son takılma: ' + e.lt : ''));
    return L.join('\n'); };
  window.ajandaDiagClear = () => { D.lt = []; D.cr = []; dirty = true; save(); };
  const wrapReport = () => { const f = window.ajandaMemReport; if (typeof f !== 'function' || f.__dg) return;
    const w = window.ajandaMemReport = function () { let s = f.apply(this, arguments); try { s += '\n\n' + window.ajandaDiagReport(); } catch (_) {} return s; }; w.__dg = true; };
  wrapAll(); wrapReport();
  // geç tanımlananlar için (bazı modüller işlevlerini açılıştan sonra kurar)
  addEventListener('load', () => setTimeout(() => { wrapAll(); wrapReport(); }, 0));
})();

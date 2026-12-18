/* Efnotes — Yapay zekâ ile otomatik nesne ayırma (iPhone'daki "konuyu arka plandan ayır" gibi).
   BRIA RMBG-1.4 modeli Transformers.js ile tamamen cihazda çalışır. Model ilk kullanımda bir kez indirilir
   (yaklaşık 45 MB) ve tarayıcı önbelleğinde saklanır; sonraki kullanımlar internetsiz de çalışır.
   window.ajandaAICut.alpha(canvas, onProgress) → Promise<Uint8Array> (genişlik×yükseklik, 0–255 saydamlık)

   Bellek: model ve çalışma ortamı (ONNX/WASM) eskiden sayfanın içinde yüklenip uygulama kapanana kadar bellekte
   kalıyordu (WASM belleği küçülemez; yüzlerce MB). Artık ayrı bir iş parçacığında (Worker) çalışır; bir süre
   kullanılmayınca iş parçacığı kapatılır ve belleğin tamamı sisteme geri verilir. Sonuç ve kalite aynıdır. */
(() => {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
  const MODEL = 'briaai/RMBG-1.4';
  const IDLE_MS = 60000;   // son kullanımdan bu kadar sonra iş parçacığı kapatılır (art arda kesimlerde model yeniden yüklenmez)

  // İş parçacığının kodu (ayrı dosya yerine buradan oluşturulur: uygulama güncellemesinin dosya listesi değişmesin)
  const WORKER_SRC = `
    let T = null, model = null, processor = null, loading = null;
    function load(base, id) {
      if (loading) return loading;
      loading = (async () => {
        const has = async u => { try { const r = await fetch(base + u, { cache: 'no-store' }); return r.ok; } catch (_) { return false; } };
        const localLib = await has('tjs/manifest.json'), localModel = await has('models/briaai/RMBG-1.4/config.json');
        let usedLocal = false;
        if (localLib) { try { T = await import(base + 'tjs/transformers.js'); usedLocal = !!(T && T.AutoModel); } catch (e) { T = null; } }
        if (!usedLocal) T = await import(${JSON.stringify(LIB)});
        if (usedLocal && T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.wasmPaths = base + 'tjs/';
        T.env.allowLocalModels = localModel;
        if (localModel) T.env.localModelPath = base + 'models/';
        T.env.allowRemoteModels = true;
        T.env.useBrowserCache = typeof caches !== 'undefined';   // güvenli olmayan adreste önbellek yok
        // Tablette bellek taşmasını önlemek için tek iş parçacığı
        try { T.env.backends.onnx.wasm.numThreads = 1; T.env.backends.onnx.wasm.proxy = false; } catch (_) {}
        const files = {};
        const cb = p => {
          if (!p || !p.file) return;
          if (p.status === 'progress' || p.status === 'done') {
            const f = files[p.file] || (files[p.file] = [0, 0]);
            if (p.total) f[1] = p.total; f[0] = p.status === 'done' ? (f[1] || f[0]) : (p.loaded || 0);
            let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; }
            postMessage({ id, progress: t ? l / t : 0, total: t });
          }
        };
        model = await T.AutoModel.from_pretrained(${JSON.stringify(MODEL)}, { config: { model_type: 'custom' }, device: 'wasm', dtype: 'q8', progress_callback: cb });
        processor = await T.AutoProcessor.from_pretrained(${JSON.stringify(MODEL)}, { progress_callback: cb });
        return { offline: usedLocal && localModel };
      })();
      loading.catch(() => { loading = null; });
      return loading;
    }
    onmessage = async e => {
      const { id, cmd, base, blob } = e.data || {};
      try {
        const info = await load(base, id);
        if (cmd === 'load') { postMessage({ id, ok: true, offline: info.offline }); return; }
        const image = await T.RawImage.fromBlob(blob);
        const { pixel_values } = await processor(image);
        const { output } = await model({ input: pixel_values });
        const t8 = output[0].mul(255).to('uint8');
        const m = await T.RawImage.fromTensor(t8).resize(image.width, image.height);
        try { pixel_values.dispose && pixel_values.dispose(); output.dispose && output.dispose(); t8.dispose && t8.dispose(); } catch (_) {}
        const data = new Uint8Array(m.data);
        postMessage({ id, ok: true, offline: info.offline, data, ch: m.channels || 1, w: image.width, h: image.height }, [data.buffer]);
      } catch (err) { postMessage({ id, ok: false, err: String(err && err.message || err) }); }
    };`;

  let worker = null, workerUrl = null, idleT = 0, seq = 0, loaded = false;
  const waiting = new Map();   // id → { resolve, reject, onProgress }
  function stop() {
    clearTimeout(idleT); idleT = 0;
    if (worker) { try { worker.terminate(); } catch (_) {} worker = null; }
    loaded = false;
    for (const w of waiting.values()) w.reject(new Error('Yapay zekâ işlemi durduruldu'));
    waiting.clear();
  }
  function idleLater() { clearTimeout(idleT); idleT = setTimeout(() => { if (!waiting.size) stop(); else idleLater(); }, IDLE_MS); }
  function getWorker() {
    if (worker) return worker;
    if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    worker = new Worker(workerUrl, { type: 'module' });
    worker.onmessage = e => {
      const m = e.data || {}, w = waiting.get(m.id); if (!w) return;
      if (m.progress != null) { if (w.onProgress) try { w.onProgress(m.progress, m.total); } catch (_) {} return; }
      waiting.delete(m.id); idleLater();
      if (m.ok) { loaded = true; if (m.offline != null) window.ajandaAICut.offline = !!m.offline; w.resolve(m); }
      else w.reject(new Error(m.err || 'Yapay zekâ hatası'));
    };
    worker.onerror = e => { const err = new Error((e && e.message) || 'Yapay zekâ iş parçacığı açılamadı'); try { e.preventDefault(); } catch (_) {} for (const w of waiting.values()) w.reject(err); waiting.clear(); stop(); };
    return worker;
  }
  function call(msg, onProgress, transfer) {
    return new Promise((resolve, reject) => {
      const id = ++seq; waiting.set(id, { resolve, reject, onProgress });
      clearTimeout(idleT);
      try { getWorker().postMessage({ ...msg, id, base: new URL('./', location.href).href }, transfer || []); }
      catch (e) { waiting.delete(id); reject(e); }
    });
  }

  const load = onProgress => call({ cmd: 'load' }, onProgress);

  async function alpha(canvas, onProgress) {
    // Model zaten 1024 px ile çalışır; büyük fotoğraf küçültülerek verilir (bellek ve hız), maske sonra büyütülür.
    const W = canvas.width, H = canvas.height, sc = Math.min(1, 1024 / Math.max(W, H));
    let src = canvas;
    if (sc < 1) { src = document.createElement('canvas'); src.width = Math.max(1, Math.round(W * sc)); src.height = Math.max(1, Math.round(H * sc)); src.getContext('2d').drawImage(canvas, 0, 0, src.width, src.height); }
    const blob = await new Promise(r => src.toBlob(r, 'image/png'));
    if (src !== canvas) src.width = src.height = 0;
    const r = await call({ cmd: 'run', blob }, onProgress);
    const ch = r.ch || 1, sw = r.w, sh = r.h, md = r.data;
    const small = document.createElement('canvas'); small.width = sw; small.height = sh;
    const sx = small.getContext('2d'), id = sx.createImageData(sw, sh);
    for (let i = 0; i < sw * sh; i++) { id.data[i * 4 + 3] = md[i * ch]; }
    sx.putImageData(id, 0, 0);
    const big = document.createElement('canvas'); big.width = W; big.height = H;
    const bx = big.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(small, 0, 0, W, H);
    const bd = bx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) out[i] = bd[i * 4 + 3];
    small.width = small.height = 0; big.width = big.height = 0;   // ara tuvallerin belleği hemen bırakılır
    return out;
  }

  // idleStop: iş yoksa hemen kapatır (uygulama arka plana geçince / bellek darlığında app.js çağırır)
  window.ajandaAICut = { alpha, load, ready: () => loaded, stop, idleStop: () => { if (!waiting.size && worker) stop(); } };
})();

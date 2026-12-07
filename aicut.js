/* Efnotes — Yapay zekâ ile otomatik nesne ayırma (iPhone'daki "konuyu arka plandan ayır" gibi).
   BRIA RMBG-1.4 modeli Transformers.js ile tamamen cihazda çalışır. Model ilk kullanımda bir kez indirilir
   (yaklaşık 45 MB) ve tarayıcı önbelleğinde saklanır; sonraki kullanımlar internetsiz de çalışır.
   window.ajandaAICut.alpha(canvas, onProgress) → Promise<Uint8Array> (genişlik×yükseklik, 0–255 saydamlık) */
(() => {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
  const MODEL = 'briaai/RMBG-1.4';
  let loading = null;

  function load(onProgress) {
    if (loading) return loading;
    loading = (async () => {
      // APK'da model ve kütüphane uygulamanın içine gömülü (tjs/, models/): önce onlar denenir, yoksa internetten.
      const base = new URL('./', location.href).href;
      const has = async u => { try { const r = await fetch(base + u, { cache: 'no-store' }); return r.ok; } catch (_) { return false; } };
      const localLib = await has('tjs/manifest.json'), localModel = await has('models/briaai/RMBG-1.4/config.json');
      let T = null, usedLocal = false;
      if (localLib) { try { T = await import(base + 'tjs/transformers.js'); usedLocal = !!(T && T.AutoModel); } catch (e) { console.warn('gömülü kütüphane açılamadı', e); T = null; } }
      if (!usedLocal) T = await import(LIB);
      if (usedLocal && T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.wasmPaths = base + 'tjs/';
      T.env.allowLocalModels = localModel;
      if (localModel) T.env.localModelPath = base + 'models/';
      T.env.allowRemoteModels = true;
      T.env.useBrowserCache = true;
      window.ajandaAICut.offline = usedLocal && localModel;
      const files = {};
      const cb = p => {
        if (!onProgress || !p || !p.file) return;
        if (p.status === 'progress' || p.status === 'done') {
          const f = files[p.file] || (files[p.file] = [0, 0]);
          if (p.total) f[1] = p.total; f[0] = p.status === 'done' ? (f[1] || f[0]) : (p.loaded || 0);
          let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; }
          onProgress(t ? l / t : 0, t);
        }
      };
      const model = await T.AutoModel.from_pretrained(MODEL, { config: { model_type: 'custom' }, device: 'wasm', dtype: 'q8', progress_callback: cb });
      const processor = await T.AutoProcessor.from_pretrained(MODEL, { progress_callback: cb });
      return { T, model, processor };
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }

  async function alpha(canvas, onProgress) {
    const { T, model, processor } = await load(onProgress);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const image = await T.RawImage.fromBlob(blob);
    const { pixel_values } = await processor(image);
    const { output } = await model({ input: pixel_values });
    const m = await T.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(image.width, image.height);
    const ch = m.channels || 1, n = image.width * image.height, out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = m.data[i * ch];
    return out;
  }

  window.ajandaAICut = { alpha, load, ready: () => !!loading };
})();

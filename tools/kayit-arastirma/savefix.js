/* EFnotes — Aşama 2 kayıt prototipi (YALNIZCA TEST; uygulama dosyası değiştirilmez).
   Kayıt BİÇİMİ DEĞİŞMEZ: localStorage.setItem(STORAGE_KEY, ...) ile yazılan dize inkJSON() çıktısıyla birebir aynıdır.
   SF.opt: { warm: boşta paket önbelleği ısıtma (A), page: sayfa dizesi önbelleği (B), chunk: dilimli serileştirme (C),
             chunkBroken: günlük bozulduğunda (yoğun sayfada silme) da dilimli yol } */
(() => {
  if (window.SF) return;
  const SF = window.SF = { opt: Object.assign({ warm: true, page: false, chunk: true, chunkBroken: false }, window.__SFOPT || {}), st: { warmMs: 0, warmSlices: 0, warmMax: 0, jobs: 0, commits: 0, restarts: 0, aborts: 0, slices: [], commitMs: [], syncFlush: 0, verifyFail: 0 } };
  SF.origInk = window.inkJSON;
  const origSave = window.save, origFlush = window.flushSave, origJFS = window.jFlushSoon, origST = window.strokeTouched;
  let epoch = 0;
  // Yerinde değişiklik sayacı (iç çağrılar da global bağlamadan geçtiği için yakalanır)
  window.strokeTouched = function (st) { epoch++; return origST.apply(this, arguments); };
  const idle = (f, t) => window.requestIdleCallback ? requestIdleCallback(f, { timeout: t || 1000 }) : setTimeout(() => f({ timeRemaining: () => 8, didTimeout: true }), 16);
  const busy = () => { try { return !!(active || pointers.size); } catch (_) { return false; } };
  const SLICE = +(window.__SFSLICE || 8);   // test: küçük dilim (iş birçok parçaya yayılır)

  // ---- B: sayfa dizesi önbelleği. Geçerlilik: aynı dizi, aynı uzunluk ve HER çizginin packedJSON'u aynı dize nesnesi.
  // (packedJSON'un kendi doğrulaması — nokta dizisi, sayı, sürüm, özellik imzası, uç noktalar — korunur; yalnızca birleştirme atlanır.)
  const pageMemo = new Map();   // k -> { a, len, strs: [], v }
  function pageJSON(k, a, from, deadline, state) {
    // state: { out, i } — dilimli kullanımda kaldığı yerden sürer. Dönüş: bitti mi
    const m = SF.opt.page ? pageMemo.get(k) : null;
    let same = state.same != null ? state.same : !!(m && m.a === a && m.len === a.length);
    for (let i = state.i; i < a.length; i++) {
      const st = a[i];
      if (!st.cut) { const s = packedJSON(st); if (same && m.strs[state.out.length] !== s) same = false; state.out.push(s); }
      state.i = i + 1;
      if (deadline && (i & 7) === 7 && performance.now() > deadline) { state.same = same; return false; }
    }
    if (same && m && m.strs.length === state.out.length) state.v = m.v;
    else { state.v = '[' + state.out.join(',') + ']'; if (SF.opt.page) pageMemo.set(k, { a, len: a.length, strs: state.out, v: state.v }); }
    return true;
  }
  function inkJSON2() {
    const parts = [];
    for (const k in strokes) {
      const a = strokes[k]; let v;
      if (Array.isArray(a)) { const s = { out: [], i: 0 }; pageJSON(k, a, 0, 0, s); v = s.v; } else v = JSON.stringify(a);
      if (v !== undefined) parts.push(JSON.stringify(k) + ':' + v);
    }
    for (const k of [...pageMemo.keys()]) if (!(k in strokes)) pageMemo.delete(k);
    return '{' + parts.join(',') + '}';
  }
  if (SF.opt.page) window.inkJSON = inkJSON2;   // eşzamanlı flushSave de sayfa önbelleğinden yararlanır

  // ---- A: açılıştan sonra boşta, paket önbelleği ısıtılır (ilk kayıttaki soğuk paketleme bloğu kalkar)
  function warm() {
    const keys = Object.keys(strokes); let ki = 0, i = 0; const t0 = performance.now();
    const step = dl => {
      if (busy()) { idle(step, 2000); return; }
      const t = performance.now(), end = t + Math.min(SLICE, Math.max(2, dl && dl.timeRemaining ? dl.timeRemaining() : SLICE));
      while (ki < keys.length) {
        const a = strokes[keys[ki]]; if (!Array.isArray(a) || i >= a.length) { ki++; i = 0; continue; }
        const st = a[i++]; if (!st.cut) packedJSON(st);
        if ((i & 31) === 0 && performance.now() > end) break;
      }
      const d = performance.now() - t; SF.st.warmMs += d; SF.st.warmSlices++; if (d > SF.st.warmMax) SF.st.warmMax = d;
      if (ki < keys.length) idle(step, 2000); else { SF.st.warmDone = Math.round(performance.now() - t0); if (SF.opt.page) warmPages(); }
    };
    idle(step, 2000);
  }
  // sayfa dizeleri de boşta hazırlanır (ilk kayıtta birleştirme maliyeti de kalkar)
  function warmPages() { const keys = Object.keys(strokes); let ki = 0, s = null;
    const step = () => { if (busy()) { idle(step, 2000); return; } const end = performance.now() + SLICE;
      while (ki < keys.length) { const k = keys[ki], a = strokes[k]; if (!Array.isArray(a)) { ki++; continue; } s = s || { out: [], i: 0 }; if (!pageJSON(k, a, 0, end, s)) { idle(step, 2000); return; } ki++; s = null; if (performance.now() > end) { idle(step, 2000); return; } }
      SF.st.warmPagesDone = true; };
    idle(step, 2000); }
  SF.warm = warm;

  // ---- C: dilimli serileştirme. saveTimer iş bitene kadar dolu kalır: arka plana alma / kapatma / ajandaFlushSave
  // her zaman ESKİ eşzamanlı flushSave'i çağırır (bekleyen kayıt hemen ve tam yazılır).
  // Güvenli yol: dilimli kayıt YALNIZCA kurtarma günlüğü bu değişiklikleri tutuyorsa kullanılır.
  // Günlük yok / hazır değil / taşmış (bozuk) / doğrudan kayıt kipindeyse eski eşzamanlı kayıt hemen yazılır.
  const jOK = () => { try { if (jDirect || !jr || !jApi()) return false; const g = jr.segs[jr.segs.length - 1]; return !!(g && !g.broken); } catch (_) { return false; } };
  SF.jOK = jOK;
  let job = null;
  function cancelJob(why) { if (job) { job.dead = true; job = null; if (why) SF.st[why]++; } }
  function startJob() {
    cancelJob('restarts'); const marker = saveTimer;
    const J = job = { ep: epoch, marker, keys: Object.keys(strokes), ki: 0, parts: [], refs: [], cur: null, t0: performance.now(), sl: 0 };
    SF.st.jobs++;
    const step = dl => {
      if (J.dead) return;
      if (saveTimer !== J.marker) { cancelJob('aborts'); return; }   // başka yol (eşzamanlı) zaten yazdı
      if (busy()) { idle(step, 1500); return; }
      const t = performance.now(), end = t + SLICE;
      while (J.ki < J.keys.length) {
        const k = J.keys[J.ki], a = strokes[k];
        if (!Array.isArray(a)) { const v = JSON.stringify(a); if (v !== undefined) J.parts.push(JSON.stringify(k) + ':' + v); J.refs.push([k, a, -1]); J.ki++; continue; }
        J.cur = J.cur || { out: [], i: 0 };
        if (!pageJSON(k, a, 0, end, J.cur)) break;
        J.parts.push(JSON.stringify(k) + ':' + J.cur.v); J.refs.push([k, a, a.length]); J.cur = null; J.ki++;
        if (performance.now() > end) break;
      }
      const d = performance.now() - t; J.sl = Math.max(J.sl, d);
      if (J.ki < J.keys.length) { idle(step, 1500); return; }
      // tutarlılık: iş sırasında hiçbir değişiklik olmamalı (aksi hâlde baştan)
      let ok = J.ep === epoch && Object.keys(strokes).length === J.keys.length;
      if (ok) for (const [k, a, len] of J.refs) { const b = strokes[k]; if (b !== a || (len >= 0 && b.length !== len)) { ok = false; break; } }
      if (!ok) { SF.st.verifyFail++; job = null; startJob(); return; }
      if (!jOK()) { job = null; SF.st.safeSync = (SF.st.safeSync || 0) + 1; origFlush(); return; }
      const tc = performance.now();
      saveTimer = null; job = null;
      try { localStorage.setItem(STORAGE_KEY, '{' + J.parts.join(',') + '}'); try { jSegment(); } catch (_) {} }
      catch (e) { console.error('Notlar kaydedilemedi', e); }
      for (const k of [...pageMemo.keys()]) if (!(k in strokes)) pageMemo.delete(k);
      SF.st.commits++; SF.st.commitMs.push(Math.round(performance.now() - tc)); SF.st.slices.push(Math.round(Math.max(J.sl, performance.now() - tc)));
      SF.st.lastJobWall = Math.round(performance.now() - J.t0);
    };
    idle(step, 1500);
  }
  if (SF.opt.chunk) {
    window.save = function () {
      if (window.__ajFreeze) return;
      epoch++; cancelJob();
      try { jRecord(); } catch (e) { console.warn('kurtarma günlüğü', e); }
      clearTimeout(saveTimer);
      if (!jDirect) jCheckAvail();
      saveTimer = setTimeout(() => { if (busy()) { save(); return; } if (!jOK()) { SF.st.safeSync = (SF.st.safeSync || 0) + 1; origFlush(); return; } startJob(); }, jDirect ? 0 : 1200);
    };
    window.flushSave = function () { cancelJob(); SF.st.syncFlush++; return origFlush.apply(this, arguments); };
    if (SF.opt.chunkBroken) window.jFlushSoon = function () { clearTimeout(jFlushT); jFlushT = setTimeout(() => { if (busy()) { jFlushSoon(); return; } if (!saveTimer) saveTimer = -1; startJob(); }, 300); };
  }
  SF.pending = () => !!job;
  SF.off = () => { cancelJob(); window.save = origSave; window.flushSave = origFlush; window.jFlushSoon = origJFS; window.strokeTouched = origST; };
  if (SF.opt.warm) warm();
})();

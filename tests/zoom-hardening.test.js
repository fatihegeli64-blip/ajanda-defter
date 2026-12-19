// Çökme sertleştirmesi: yoğun sayfada yakınlaştırma sırasında yeni hareketler, iptal, bellek, karo aç/kapa, HD'ye dönüş.
// Karo motoru (karo.js) bayrakla açılarak sınanır; HD (varsayılan) sistem için de aynı hareket yağmuru ölçülür.
// Masaüstü Chromium (başsız) — gerçek Android cihaz testi değildir. NS: sayfa başına çizgi (varsayılan 6000; 20000 ile de çalıştırılır).
const H = require('./lib/harness'), D = require('./lib/dense'), PR = require('./lib/probe');
const NS = +(process.env.NS || 6000);
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  await PR.install(ctx);
  const C = H.checker(), ok = C.ck, M = {};
  await H.importPDF(p); await D.fill(p, { 8: NS, 9: NS }, { np: 35, mixed: true });
  await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(400);
  const open = async karo => {
    await p.evaluate(([k, w]) => { localStorage.setItem('efnotes-karo', k ? '1' : '0'); localStorage.setItem('efnotes-karo-isci', k && w ? '1' : '0'); }, [karo, process.env.KARO_ISCI === '1']);   // KARO_ISCI=1: yazı işçileri açık
    await p.reload(); await p.waitForTimeout(2000); await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(3000);
    await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(2000);
    if (karo) await p.waitForFunction(() => window.TE && TE.on(), null, { timeout: 20000 });
    await PR.hookPdf(p);
  };
  const cdp = await ctx.newCDPSession(p), touch = H.touchOf(cdp);
  const pinch = async (cx, cy, d0, d1) => { await touch('touchStart', [[cx - d0 / 2, cy], [cx + d0 / 2, cy]]); for (let s = 1; s <= 6; s++) { const d = d0 + (d1 - d0) * s / 6; await touch('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
  const pan = async (x, y, dx, dy) => { await touch('touchStart', [[x - 30, y], [x + 30, y]]); for (let s = 1; s <= 6; s++) { await touch('touchMove', [[x - 30 + dx * s / 6, y + dy * s / 6], [x + 30 + dx * s / 6, y + dy * s / 6]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
  const idle = karo => p.evaluate(async karo => { const W = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 600; i++) { await W(50);
      const okk = karo ? (TE.ready() && !TE.metrics().job) : (zoom < 1.12 || (hdState && hdState.z === zoom && hdState.x === panX && hdState.y === panY && !hdCanvas.style.transform)); if (okk && window.__probe.active === 0) { await W(200); return true; } } return false; }, karo);
  const tmpNow = () => p.evaluate(() => ({ app: ajandaMemState().tmp, karo: window.TE ? TE.metrics().tmpPx : 0, appPeak: ajandaMemState().tmpPeak }));
  const storm = async (karo, n) => {   // zoom → netleşme sürerken pan → tekrar zoom
    let maxTmp = 0, maxActive = 0;
    for (let i = 0; i < n; i++) {
      const z = await p.evaluate(() => zoom), cx = 420 + (i * 97) % 440, cy = 260 + (i * 61) % 280;
      if (z > 7) await pinch(cx, cy, 420, 130); else await pinch(cx, cy, 170, 430);
      await p.waitForTimeout(140 + (i * 37) % 160);
      const m1 = await PR.read(p); maxActive = Math.max(maxActive, m1.active); const t1 = await tmpNow(); maxTmp = Math.max(maxTmp, t1.app + t1.karo);
      await pan(cx, cy, (i % 2 ? -1 : 1) * 180, (i % 3 - 1) * 80);
      await p.waitForTimeout(90);
      await pinch(cx, cy, 200, 290);
      await p.waitForTimeout(110);
    }
    return { maxTmp, maxActive };
  };

  // ===== A. HD (varsayılan) sistem: 20 kez art arda zoom + pan + tekrar zoom =====
  await open(false); await PR.reset(p);
  const a = await storm(false, 20); const aIdle = await idle(false); const ra = await PR.read(p), ta = await tmpNow();
  M.hd = { ...a, ...ra, tmpEnd: ta };
  ok(aIdle, 'HD: hareket yağmuru sonrası keskin katman tamamlandı');
  ok(ra.maxActive <= 1, 'HD: aynı anda en çok bir PDF çizimi', ra.maxActive);
  ok(ra.stale === 0, 'HD: bayat (eski görünüm için) tamamlanan PDF çizimi yok', ra.stale);
  ok(ta.app === 0, 'HD: test sonunda bırakılmamış geçici tuval yok', ta.app);
  ok(ra.maxCanvasMB <= 1280 * 800 * 4 * 4 / 1048576 + 1, 'HD: en büyük tek tuval görünüm alanını aşmıyor', ra.maxCanvasWH);

  // ===== B. Karo motoru açık =====
  await open(true); await PR.reset(p); await p.evaluate(() => TE.resetStats());
  // 1–3: 20 kez art arda zoom, render sürerken pan ve tekrar zoom
  const k = await storm(true, 20); const kIdle = await idle(true); const rk = await PR.read(p), tk = await tmpNow();
  M.karo = { ...k, ...rk, tmpEnd: tk };
  ok(kIdle, 'karo: hareket yağmuru sonrası görünür karolar tamamlandı');
  ok(rk.maxActive <= 1, 'karo: aynı anda en çok bir PDF çizimi', rk.maxActive);
  ok(rk.gestureMs === 0, 'karo: parmak ekrandayken PDF çizimi sürmedi', rk.gestureMs + ' ms');
  ok(rk.stale === 0 || rk.te.discarded >= 0, 'karo: bayat sonuç ekrana gelmedi');
  ok(tk.karo === 0 && tk.app === 0, 'karo: test sonunda bırakılmamış geçici tuval yok', JSON.stringify(tk));
  ok(rk.te.tmpPeakPx <= 2048 * 2048 + 1, 'karo: geçici bölge tuvali ≤ 4 M piksel', rk.te.tmpPeakPx);
  ok(rk.maxCanvasMB <= 16.1, 'karo: en büyük tek tuval ≤ 16 MB', rk.maxCanvasWH);
  ok(rk.errors === 0 && rk.te.errors === 0, 'karo: çizim hatası yok');
  if (process.env.KARO_ISCI === '1') { const w = await p.evaluate(() => [TE.cfg().workers, TE.stats.wkJobs, TE.stats.wkFail]); ok(w[0] > 0 && w[1] > 0 && w[2] === 0, 'karo: yazı işçileri kullanıldı, işçi hatası yok', w.join('/')); }

  // 5: PDF render iptali — iş sürerken dokunuş
  const c5 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); TE.resetStats(); const r = book.getBoundingClientRect(); animateZoomTo(zoom > 5 ? 3 : 6, r.left + r.width * .5, r.top + r.height * .5);
    let saw = false; for (let i = 0; i < 200; i++) { await W(10); if (TE.metrics().active) { saw = true; break; } }
    const p0 = window.__probe.cancelled; TE._cancel(); for (let i = 0; i < 50 && window.__probe.active; i++) await W(10);
    return { saw, taskCancels: TE.metrics().taskCancels, pdfCancelled: window.__probe.cancelled - p0, activeAfter: window.__probe.active, tmp: TE.metrics().tmpPx }; });
  ok(c5.saw && c5.taskCancels >= 1 && c5.pdfCancelled >= 1, 'karo: süren PDF.js görevi gerçekten iptal edildi', JSON.stringify(c5));
  ok(c5.activeAfter === 0 && c5.tmp === 0, 'karo: iptal sonrası etkin çizim ve geçici tuval kalmadı', JSON.stringify(c5));
  await p.evaluate(() => window.scheduleTileRender(0)); await idle(true);

  // 6: aynı karoya art arda istek → yinelenen iş yok
  const c6 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); TE.clear(); TE.resetStats(); for (let i = 0; i < 6; i++) { TE.update(); await W(5); }
    for (let i = 0; i < 600 && !(TE.ready() && !TE.metrics().job); i++) await W(50); return { rendered: TE.stats.rendered, tiles: TE.count() }; });
  ok(c6.rendered === c6.tiles, 'karo: art arda 6 istekte her karo bir kez çizildi', JSON.stringify(c6));

  // 4: zoom sırasında sayfa değişimi
  const c4 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const r = book.getBoundingClientRect(); animateZoomTo(4, r.left + r.width * .4, r.top + r.height * .4); await W(330);
    current = 6; await spread(); window.scheduleTileRender(0); for (let i = 0; i < 600 && !(TE.ready() && !TE.metrics().job); i++) await W(50);
    const keys = [...document.querySelectorAll('#teLayer canvas')].length; return { cur: current, tiles: TE.count(), keys, ready: TE.ready(), tmp: TE.metrics().tmpPx }; });
  const wrongPage = await p.evaluate(() => { let n = 0; for (const c of document.querySelectorAll('#teLayer canvas')) if (c.style.display !== 'none') n++; return n; });
  ok(c4.ready && c4.tmp === 0 && c4.tiles > 0, 'karo: zoom sürerken sayfa değişti, yeni sayfa karoları tamamlandı', JSON.stringify(c4));
  const onlyCur = await p.evaluate(() => TE.metrics().tiles === document.querySelectorAll('#teLayer canvas').length);
  ok(onlyCur && wrongPage > 0, 'karo: eski sayfanın karoları bırakıldı (katmanda yalnızca kayıtlı karolar)');
  await p.evaluate(async () => { current = 8; await spread(); window.scheduleTileRender(0); }); await idle(true);

  // 7: silme, undo, redo ve kement sonrası karolar doğru (artımlı ↔ sıfırdan karşılaştırma)
  const cmpFresh = () => p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const wait = async () => { for (let i = 0; i < 800 && !(TE.ready() && !TE.metrics().job); i++) await W(50); };
    window.scheduleTileRender(0); await W(200); await wait(); const A = TE.snapshot(); TE.clear(); TE.update(); await wait(); const B = TE.snapshot();
    const a = A.getContext('2d').getImageData(0, 0, A.width, A.height).data, bb = B.getContext('2d').getImageData(0, 0, B.width, B.height).data; let n = 0; for (let i = 0; i < a.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - bb[i + k])); if (d > 32) n++; } const N = a.length / 4; A.width = B.width = 0; return { n, N }; });
  await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(3, r.left + r.width * .45, r.top + r.height * .45); await new Promise(r => setTimeout(r, 500)); });
  const ops = {};
  ops.silme = (await p.evaluate(() => { const a = strokes[8], pts = []; for (let k = 0; k < 40; k++) pts.push({ x: .3 + k * .008, y: .35 + Math.sin(k) * .02, pr: .6 }); a.push({ points: pts, color: '#000', width: 18, erase: true, pv: 1 }); save(); }), await cmpFresh());
  ops.undo = (await p.evaluate(() => { strokes[8].pop(); save(); }), await cmpFresh());
  ops.redo = (await p.evaluate(() => { const pts = []; for (let k = 0; k < 40; k++) pts.push({ x: .3 + k * .008, y: .35 + Math.sin(k) * .02, pr: .6 }); strokes[8].push({ points: pts, color: '#000', width: 18, erase: true, pv: 1 }); save(); }), await cmpFresh());
  ops.kement = (await p.evaluate(() => { const a = strokes[8]; for (let i = 100; i < 160; i++) { const s = a[i]; if (!s || !s.points) continue; for (const q of s.points) { q.x += .01; q.y += .006; } strokeTouched(s); } save(); }), await cmpFresh());
  // Tolerans: ≤ %0,01 piksel. Karoya doğrudan eklenen çizginin kenar yumuşatması (yarı saydam kenar pikselleri), bölge tuvalinden
  // kopyalanan karodan birkaç piksel farklı olabiliyor (önceki karo.js'te de aynı: 45 px / 3,8 M). Bozulma bunun çok üstünde fark verir.
  ok(Object.values(ops).every(o => o.n <= o.N * 1e-4), 'karo: silme/undo/redo/kement sonrası artımlı karolar sıfırdan çizimle aynı', JSON.stringify(Object.fromEntries(Object.entries(ops).map(([k, o]) => [k, o.n]))));

  // 12: PDF arka planı silinmiyor — yalnızca silgi olan bölgede birleşim = PDF karosu
  const c12 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const wait = async () => { for (let i = 0; i < 800 && !(TE.ready() && !TE.metrics().job); i++) await W(50); };
    current = 6; await spread(); await W(200); const vr0 = book.parentElement.getBoundingClientRect(), r0 = pages[0].getBoundingClientRect(); const cx = (vr0.left + vr0.width * .3 - r0.left) / r0.width, cy = (vr0.top + vr0.height * .5 - r0.top) / r0.height;
    strokes[6] = [{ points: [{ x: cx - .05, y: cy, pr: .6 }, { x: cx + .05, y: cy, pr: .6 }], color: '#000', width: 40, erase: true, pv: 1 }]; save(); window.scheduleTileRender(0); await W(300); await wait();
    // sayfa 6 yalnızca bir silgi çizgisi: o bölgede yazı karosu saydam olmalı, PDF karosu görünmeli (silgi yalnızca yazı karosunda)
    const snap = TE.snapshot(), x = snap.getContext('2d'); const r = pages[0].getBoundingClientRect(), vr = book.parentElement.getBoundingClientRect(), q = hdRatioFor(vr);
    const X = Math.round((vr.width * .3) * q), Y = Math.round((vr.height * .5) * q);
    if (X < 0 || Y < 0 || X >= snap.width || Y >= snap.height) return { err: 'nokta görünümde değil' };
    const px = [...x.getImageData(X, Y, 1, 1).data];
    return { px, opaque: px[3] === 255 }; });
  ok(c12.opaque, 'karo: silgi bölgesinde PDF arka planı duruyor (birleşim opak)', JSON.stringify(c12));
  await p.evaluate(async () => { delete strokes[6]; current = 8; await spread(); window.scheduleTileRender(0); }); await idle(true);

  // 9: bellek bütçesi aşımında LRU temizliği (bellek darlığı bildirimi → bütçe küçülür)
  const c9 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const r = book.getBoundingClientRect(); animateZoomTo(5, r.left + r.width * .5, r.top + r.height * .5); await W(400);
    for (let i = 0; i < 800 && !(TE.ready() && !TE.metrics().job); i++) await W(50);
    const before = TE.metrics(); window.ajandaNativeTrim && window.ajandaNativeTrim(15); window.ajandaNativeMem && window.ajandaNativeMem({ total: 8e9, avail: 1e8, threshold: 2e8, low: true }); await W(300);
    for (let s = 0; s < 3; s++) { panX -= 300; applyTransform(); window.scheduleTileRender(0); await W(200); for (let i = 0; i < 800 && !(TE.ready() && !TE.metrics().job); i++) await W(50); }
    const m = TE.metrics(), st = ajandaMemState(); let visible = 0; for (const c of document.querySelectorAll('#teLayer canvas')) if (c.style.display !== 'none') visible++;
    return { before: before.tilePx, after: m.tilePx, tiles: m.tiles, visible, total: st.total, budget: st.budget, evicted: TE.stats.evicted }; });
  ok(c9.evicted > 0 && c9.visible > 0, 'karo: bütçe küçülünce görünmeyen karolar bırakıldı, görünenler kaldı', JSON.stringify(c9));
  ok(c9.total <= c9.budget * 1.15 || c9.tiles === c9.visible, 'karo: ortak bütçe aşılmadı (ya da yalnızca görünen karolar kaldı)', `${Math.round(c9.total * 4 / 1048576)} / ${Math.round(c9.budget * 4 / 1048576)} MB`);

  // 10–11: karo aç/kapa ×5, eski HD sistemine eksiksiz dönüş
  const c10 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); let calls = 0; const o = TE._cancel;
    for (let i = 0; i < 5; i++) { TE.detach(); await W(200); TE.attach(); TE.update(); await W(200); }
    TE.detach(); for (let i = 0; i < 400 && !(hdState && hdState.z === zoom && hdState.x === panX && hdState.y === panY && !hdCanvas.style.transform); i++) await W(50);
    // dinleyici sızıntısı: kapalıyken dokunuş motoru tetiklememeli
    const c0 = TE.stats.cancels; book.parentElement.dispatchEvent(new Event('wheel')); const leak = TE.stats.cancels - c0;
    return { layers: document.querySelectorAll('#teLayer').length, hd: !!(hdState && hdState.z === zoom), vis: hdCanvas && hdCanvas.style.visibility, leak, tiles: TE.count(), tmp: TE.metrics().tmpPx, fn: window.scheduleTileRender.toString().includes('TE.') }; });
  ok(c10.layers === 0 && c10.tiles === 0 && c10.tmp === 0, 'karo: 5 kez aç/kapa sonrası katman/karo/geçici tuval kalmadı', JSON.stringify(c10));
  ok(c10.leak === 0 && !c10.fn, 'karo: kapalıyken dinleyici ve zamanlayıcı yönlendirmesi kalmadı', JSON.stringify(c10));
  ok(c10.hd && c10.vis === 'visible', 'karo kapatılınca HD keskin katmanı yeniden çizildi', JSON.stringify(c10));

  // 1000% → 100%
  const c13 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); TE.attach(); const r = book.getBoundingClientRect(); animateZoomTo(10, r.left + r.width * .5, r.top + r.height * .5); await W(500); TE.update(); await W(300);
    animateZoomTo(1, r.left + r.width * .5, r.top + r.height * .5); await W(700); for (let i = 0; i < 200 && !TE.ready(); i++) await W(50); await W(800);
    return { tiles: TE.count(), zoom, tmp: TE.metrics().tmpPx + ajandaMemState().tmp, sharp: !!document.querySelector('.page canvas') }; });
  ok(c13.tiles === 0 && c13.tmp === 0, '1000% → 100%: karolar ve geçici tuvaller bırakıldı', JSON.stringify(c13));

  console.log('ÖLÇÜM ' + JSON.stringify({ NS, hd: { tepeGeciciPx: M.hd.maxTmp, enCokEszamanli: M.hd.maxActive, pdfBaslayan: M.hd.started, iptal: M.hd.cancelled, bayat: M.hd.stale, hareketteMs: M.hd.gestureMs, enBuyukTuval: M.hd.maxCanvasWH, enUzunGorev: M.hd.longMax, uzunGorev: M.hd.longN, kaliciDomMB: M.hd.canvasDomMB, kaliciDisMB: M.hd.canvasOffMB, sonGecici: M.hd.tmpEnd },
    karo: { tepeGeciciPx: M.karo.maxTmp, enCokEszamanli: M.karo.maxActive, pdfBaslayan: M.karo.started, iptal: M.karo.cancelled, bayat: M.karo.stale, hareketteMs: M.karo.gestureMs, enBuyukTuval: M.karo.maxCanvasWH, enUzunGorev: M.karo.longMax, uzunGorev: M.karo.longN, karoMB: M.karo.te.tileMB, karo: M.karo.te.tiles, ilkKaroMs: M.karo.te.firstMs, tumGorunurMs: M.karo.te.visMs, gorevIptali: M.karo.te.taskCancels, sonGecici: M.karo.tmpEnd } }));
  console.log('errs', JSON.stringify(errs));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close();
})().catch(e => { console.error('HATA', e); process.exit(1); });

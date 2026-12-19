// Uzun süreli zoom/pan (varsayılan 10 dk): bellek sızıntısı ve kaynak birikimi. npm test'e dahil değildir (uzun).
// Çalıştırma: DAKIKA=10 NS=20000 MODE=hd|karo node tests/zoom-long.stress.js
// Masaüstü Chromium (başsız) — gerçek Android cihaz testi değildir.
const fs = require('fs'), H = require('./lib/harness'), D = require('./lib/dense'), PR = require('./lib/probe');
const MIN = +(process.env.DAKIKA || 10), NS = +(process.env.NS || 20000), MODE = process.env.MODE || 'hd';
function pss() { const o = { r: 0, g: 0 }; for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cl = ''; try { cl = fs.readFileSync('/proc/' + d + '/cmdline', 'utf8'); } catch (_) { continue; } if (!/chrom/i.test(cl)) continue; let v = 0; try { const m = fs.readFileSync('/proc/' + d + '/smaps_rollup', 'utf8').match(/^Pss:\s+(\d+)/m); v = m ? +m[1] / 1024 : 0; } catch (_) {} if (/--type=renderer/.test(cl)) o.r += v; else if (/--type=gpu-process/.test(cl)) o.g += v; } o.r = Math.round(o.r); o.g = Math.round(o.g); return o; }
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2, mem: 8 });
  await PR.install(ctx); const C = H.checker(), ok = C.ck;
  await H.importPDF(p); await D.fill(p, { 8: NS, 9: NS }, { np: 35, mixed: true });
  await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(400);
  await p.evaluate(k => localStorage.setItem('efnotes-karo', k), MODE === 'karo' ? '1' : '0');
  await p.reload(); await p.waitForTimeout(2000); await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(3000);
  await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(2000);
  if (MODE === 'karo') await p.waitForFunction(() => window.TE && TE.on(), null, { timeout: 20000 });
  await PR.hookPdf(p);
  const cdp = await ctx.newCDPSession(p), touch = H.touchOf(cdp); await cdp.send('HeapProfiler.enable');
  const heap = async () => Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576);
  const pinch = async (cx, cy, d0, d1) => { await touch('touchStart', [[cx - d0 / 2, cy], [cx + d0 / 2, cy]]); for (let s = 1; s <= 6; s++) { const d = d0 + (d1 - d0) * s / 6; await touch('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
  const pan = async (x, y, dx, dy) => { await touch('touchStart', [[x - 30, y], [x + 30, y]]); for (let s = 1; s <= 6; s++) { await touch('touchMove', [[x - 30 + dx * s / 6, y + dy * s / 6], [x + 30 + dx * s / 6, y + dy * s / 6]]); await p.waitForTimeout(16); } await touch('touchEnd', []); };
  const snap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(400); const r = await PR.read(p), m = await p.evaluate(() => ({ tmp: ajandaMemState().tmp, total: Math.round(ajandaMemState().total * 4 / 1048576), budget: Math.round(ajandaMemState().budget * 4 / 1048576) }));
    return { pss: pss(), heap: await heap(), canvasN: r.canvasN, domMB: r.canvasDomMB, offMB: r.canvasOffMB, tmp: m.tmp + (r.te ? r.te.tmpPx : 0), memMB: m.total, tiles: r.te ? r.te.tiles : 0 }; };
  const s0 = await snap(); const seq = [s0]; let peak = { r: 0, g: 0 }, rounds = 0;
  const t0 = Date.now(), end = t0 + MIN * 60e3; let nextSnap = t0 + 60e3;
  const iv = setInterval(() => { const v = pss(); if (v.r > peak.r) peak.r = v.r; if (v.g > peak.g) peak.g = v.g; }, 300);
  while (Date.now() < end) {
    const i = rounds++, z = await p.evaluate(() => zoom), cx = 420 + (i * 97) % 440, cy = 260 + (i * 61) % 280;
    if (z > 7) await pinch(cx, cy, 420, 130); else if (z < 1.3 || i % 3) await pinch(cx, cy, 170, 400); else await pinch(cx, cy, 360, 200);
    await p.waitForTimeout(120 + (i * 37) % 300);
    await pan(cx, cy, (i % 2 ? -1 : 1) * 220, (i % 3 - 1) * 100);
    await p.waitForTimeout(100 + (i * 53) % 400);
    if (i % 25 === 24) { await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(1, r.left + r.width / 2, r.top + r.height / 2); }); await p.waitForTimeout(1500); }   // ara ara %100'e dönüş
    if (Date.now() > nextSnap) { nextSnap += 60e3; await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(1, r.left + r.width / 2, r.top + r.height / 2); }); await p.waitForTimeout(2500); const s = await snap(); seq.push(s); console.log('dk', seq.length - 1, JSON.stringify(s)); }
  }
  clearInterval(iv);
  await p.evaluate(async () => { const r = book.getBoundingClientRect(); animateZoomTo(1, r.left + r.width / 2, r.top + r.height / 2); }); await p.waitForTimeout(3000);
  const sN = await snap(), rd = await PR.read(p);
  // sızıntı ölçütü: %100'e dönüp çöp toplandıktan sonra son değerler ilk ölçüme yakın olmalı (ilk dakika ısınma sayılır)
  const ref = seq[Math.min(1, seq.length - 1)];
  ok(sN.tmp === 0, 'test sonunda bırakılmamış geçici tuval yok', sN.tmp);
  ok(sN.canvasN <= ref.canvasN + 6, 'tuval sayısı birikmedi', `${ref.canvasN} → ${sN.canvasN}`);
  ok(sN.domMB + sN.offMB <= ref.domMB + ref.offMB + 16, 'tuval belleği birikmedi', `${(ref.domMB + ref.offMB).toFixed(1)} → ${(sN.domMB + sN.offMB).toFixed(1)} MB`);
  ok(sN.heap <= ref.heap * 1.25 + 20, 'JS yığını birikmedi', `${ref.heap} → ${sN.heap} MB`);
  ok(rd.maxActive <= 1 && rd.errors === 0, 'aynı anda en çok bir PDF çizimi, çizim hatası yok', `${rd.maxActive}, ${rd.errors}`);
  console.log('ÖLÇÜM ' + JSON.stringify({ MODE, NS, dakika: MIN, tur: rounds, baslangic: s0, ref, son: sN, tepe: peak, pdf: { baslayan: rd.started, iptal: rd.cancelled, bayat: rd.stale, enUzunGorev: rd.longMax, uzunGorev: rd.longN } }));
  console.log('errs', JSON.stringify(errs.slice(0, 5)));
  console.log(C.fail ? 'FAIL ' + C.fail : 'OK');
  await b.close();
})().catch(e => { console.error('HATA', e); process.exit(1); });

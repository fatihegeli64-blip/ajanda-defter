/* Çizgi sürümü: noktalar yerinde değişince (yalnızca orta noktalar ya da basınç bile) kayıt paketi, kutu, yazı görüntüsü
   önbelleği ve kurtarma günlüğü değişikliği görmeli. Gerçek arayüzle kement taşıma, geri alma ve silgi de denetlenir. */
const H = require('./lib/harness');
(async () => { const { b, ctx, p: p0, errs } = await H.openApp({}); const T = H.checker(); let p = p0;
  try {
    // bu test yazı görüntüsünü ana iş parçacığının tam çizimiyle BİT BİT karşılaştırır; sayfa işçisinin görüntüsü (başka çizim
    // motoru, kenar yumuşatması farklı) bit bit aynı olamaz → burada kapalı. İşçi yolunun bayatlama denetimi: eraser-redraw
    // (işçi açık, çevirip dönünce yerinde değişen çizgiler), doğruluğu: sayfa-isci.
    await p.evaluate(() => { localStorage.setItem('efnotes-sayfa-isci', '0'); TE.pwConfig(false); });
    await H.importPDF(p); await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(500);
    await p.evaluate(async () => { const a = strokes[4] = []; for (let i = 0; i < 30; i++) { const pts = []; for (let k = 0; k < 40; k++) pts.push({ x: .55 + k * .004, y: .1 + i * .025 + Math.sin(k / 4) * .004, pr: .5 }); a.push({ points: pts, color: '#333', width: 2, ps: 1, pv: 1 }); } save(); flushSave(); await new Promise(r => setTimeout(r, 1500)); });
    const audit = () => p.evaluate(() => {
      const a = strokes[4] || [], s = pageSize(0); let packBad = 0, boxBad = 0;
      for (const st of a) { if (st.cut) continue; if (packedJSON(st) !== JSON.stringify(packStroke(st))) packBad++; let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (const q of st.points) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } const bb = strokeBox(st, st.points); if (Math.abs(bb[0] - x0) + Math.abs(bb[1] - y0) + Math.abs(bb[2] - x1) + Math.abs(bb[3] - y1) > 1e-9) boxBad++; }
      const L = inkLayer(4, s.width, s.height), c = document.createElement('canvas'); c.width = L.width; c.height = L.height; const x = c.getContext('2d'), ratio = L.width / Math.round(s.width); x.setTransform(ratio, 0, 0, ratio, 0, 0); paintStrokes(x, a, Math.round(s.width), Math.round(s.height));
      const A = L.getContext('2d').getImageData(0, 0, L.width, L.height).data, B = x.getImageData(0, 0, c.width, c.height).data; let inkc = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) inkc++;
      flushSave(); const saved = JSON.parse(localStorage.getItem('ajanda-ink-v1'))[4], savedOk = JSON.stringify(saved) === JSON.stringify(a.filter(s => !s.cut).map(packStroke));
      return { packBad, boxBad, inkc, savedOk, mem: jPageJSON(a) };
    });
    const ok = (r, name) => T.ck(!r.packBad && !r.boxBad && !r.inkc && r.savedOk, name, JSON.stringify({ paket: r.packBad, kutu: r.boxBad, görüntü: r.inkc, kayıt: r.savedOk }));
    await audit();   // önbellekler dolsun
    await p.evaluate(() => { const st = strokes[4][5]; for (let k = 5; k < 35; k++) if (k !== 20) st.points[k].y += .15; window.ajandaStrokeTouched(st); });
    ok(await audit(), 'yalnızca orta noktalar yerinde değişti: önbellekler ve kayıt doğru');
    await p.evaluate(() => { const st = strokes[4][7]; for (let k = 5; k < 35; k++) st.points[k].pr = .95; window.ajandaStrokeTouched([st]); });
    ok(await audit(), 'yalnızca basınç değişti: önbellekler ve kayıt doğru');
    // günlük: orta nokta değişikliği çökmede korunuyor mu
    await p.evaluate(() => { const st = strokes[4][9]; for (let k = 5; k < 35; k++) if (k !== 20) st.points[k].x += .02; window.ajandaStrokeTouched(st); save(); });
    const memBefore = (await audit()).mem;
    // (audit flushSave yaptı; günlüğü ayrıca denemek için bir değişiklik daha, kayıt yapmadan)
    await p.evaluate(() => { const st = strokes[4][11]; for (let k = 5; k < 35; k++) if (k !== 20) st.points[k].y -= .01; window.ajandaStrokeTouched(st); save(); });
    const memJ = await p.evaluate(() => jPageJSON(strokes[4])); await p.waitForTimeout(300);
    const reopen = async () => { const cdp = await ctx.newCDPSession(p); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 1500));
      const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(H.ORIGIN + '/index.html'); await q.waitForFunction(() => window.ajandaLib && window.ajandaInkReady, null, { timeout: 60000 }); await q.waitForTimeout(1500);
      const lib = await q.evaluate(() => { const l = document.querySelector('#ajLib'); if (!l) return false; const r = l.getBoundingClientRect(), c = getComputedStyle(l); return c.display !== 'none' && r.width > 0; });
      if (lib) await Promise.all([q.waitForNavigation({ timeout: 30000 }).catch(() => {}), q.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click())]);
      await q.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await q.waitForTimeout(1000); await q.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await q.waitForTimeout(400); p = q; };
    await reopen();
    T.ck(await p.evaluate(() => jPageJSON(strokes[4])) === memJ && memJ !== memBefore, 'yalnızca orta noktalar değişip 0,3 sn sonra çökünce değişiklik günlükten geri geldi');
    // gerçek arayüz: kement seç + taşı + geri al, silgi
    const box = await p.evaluate(() => { const r = pages[0].getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
    const X = f => box.l + box.w * f, Y = f => box.t + box.h * f;
    const pen = async pts => { const cdp = await ctx.newCDPSession(p), P = H.penOf(cdp); await P('mousePressed', pts[0][0], pts[0][1], true); for (const q of pts.slice(1)) await P('mouseMoved', q[0], q[1], true); const z = pts[pts.length - 1]; await P('mouseReleased', z[0], z[1], false); await p.waitForTimeout(200); };
    await p.evaluate(() => setToolMode('select'));
    { const poly = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2; poly.push([X(.62) + Math.cos(a) * box.w * .12, Y(.2) + Math.sin(a) * box.h * .1]); } await pen(poly); }
    const sb = await p.evaluate(() => { const b = document.querySelector('.aj-sel'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    T.ck(!!sb, 'kement seçimi yapıldı');
    if (sb) { const m0 = (await audit()).mem; await pen(Array.from({ length: 11 }, (_, k) => [sb.x + k * 7, sb.y + k * 4]));
      const r1 = await audit(); ok(r1, 'kement taşıma: önbellekler ve kayıt doğru'); T.ck(r1.mem !== m0, 'kement taşıma yazıyı değiştirdi');
      await p.evaluate(() => { setToolMode('pen'); document.getElementById('undoBtn').click(); }); await p.waitForTimeout(300);
      const r2 = await audit(); ok(r2, 'kement geri al: önbellekler ve kayıt doğru'); T.ck(r2.mem === m0, 'geri alma taşımadan önceki hâli getirdi'); }
    await p.evaluate(() => setToolMode('eraser')); await pen(Array.from({ length: 21 }, (_, k) => [X(.55 + k * .01), Y(.1 + k * .02)])); await p.evaluate(() => setToolMode('pen'));
    ok(await audit(), 'silgi: önbellekler ve kayıt doğru');
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

/* Sayfalar arası kement: kementle seçilen yazı ve nesneler (metin/sticker) başka sayfaya taşınır, aynı yerde durur;
   geri al eski sayfaya döndürür; sayfa numarasıyla görünmeyen sayfaya taşıma kalıcı kayda geçer. Gerçek arayüzle (kalem). */
const H = require('./lib/harness');
(async () => { const { b, ctx, p, errs } = await H.openApp({}); const T = H.checker();
  try {
    await H.importPDF(p); await p.evaluate(async () => { resetZoom(); current = 4; await spread(); }); await p.waitForTimeout(500);
    // 4. sayfaya 12 çizgi; 6. sayfanın kendi çizgisi (taşınan yazı onunla karışmamalı)
    await p.evaluate(async () => { const a = strokes[4] = []; for (let i = 0; i < 12; i++) { const pts = []; for (let k = 0; k < 30; k++) pts.push({ x: .2 + k * .006, y: .2 + i * .02, pr: .5 }); a.push({ points: pts, color: '#333', width: 2, ps: 1, pv: 1 }); }
      strokes[6] = [{ points: [{ x: .1, y: .9, pr: .5 }, { x: .3, y: .9, pr: .5 }], color: '#900', width: 2, ps: 1, pv: 1 }]; save(); flushSave(); drawInk(0, 4); });
    const box = await p.evaluate(() => { const r = pages[0].getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
    const X = f => box.l + box.w * f, Y = f => box.t + box.h * f;
    // 4. sayfaya bir metin nesnesi (kementin içine düşecek yerde)
    await p.mouse.click(X(.5), Y(.97)); await p.evaluate(async () => { await window.studioAddText('Taşınacak not'); }); await p.waitForTimeout(400);
    await p.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    const objOn = n => p.evaluate(n => window.studioPageHasObjects(n), n);
    T.ck(await objOn(4), 'hazırlık: 4. sayfada metin nesnesi var');
    const pen = async pts => { const cdp = await ctx.newCDPSession(p), P = H.penOf(cdp); await P('mousePressed', pts[0][0], pts[0][1], true); for (const q of pts.slice(1)) await P('mouseMoved', q[0], q[1], true); const z = pts[pts.length - 1]; await P('mouseReleased', z[0], z[1], false); await p.waitForTimeout(250); };
    // üst çubuktaki Kement düğmesi kement aracını açar ve açık görünür
    const lb = await p.evaluate(() => { const b = document.getElementById('ajLassoBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, txt: b.textContent.trim(), vis: r.width > 0 && getComputedStyle(b).display !== 'none' }; });
    T.ck(!!lb && lb.vis && lb.txt === 'Kement', 'üst çubukta yazılı Kement düğmesi görünüyor', JSON.stringify(lb));
    if (lb) await p.mouse.click(lb.x, lb.y);
    await p.waitForTimeout(150);
    T.ck(await p.evaluate(() => tool === 'select' && document.getElementById('ajLassoBtn').classList.contains('on')), 'Kement düğmesi aracı açtı ve açık görünüyor');
    await p.screenshot({ path: process.env.SHOT || '/tmp/kement-bar.png', clip: { x: 0, y: 0, width: 1100, height: 110 } }).catch(() => {});
    { const poly = []; for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2; poly.push([X(.5) + Math.cos(a) * box.w * .48, Y(.5) + Math.sin(a) * box.h * .48]); } await pen(poly); }
    const has = await p.evaluate(() => !!document.querySelector('.aj-sel'));
    T.ck(has, 'kement seçimi yapıldı (yazı + nesne)');
    const counts = () => p.evaluate(() => ({ s4: (strokes[4] || []).length, s5: (strokes[5] || []).length, s6: (strokes[6] || []).length, s9: (strokes[9] || []).length, o4: window.studioPageHasObjects(4), o5: window.studioPageHasObjects(5), o9: window.studioPageHasObjects(9) }));
    const click = t => p.evaluate(t => { const b = [...document.querySelectorAll('.aj-sel-bar button')].find(x => x.title === t); if (!b) return false; b.click(); return true; }, t);
    T.ck(await click('Sonraki sayfaya taşı'), '▶ düğmesi var');
    await p.waitForTimeout(400);
    let c = await counts();
    T.ck(c.s4 === 0 && c.s5 === 12 && !c.o4 && c.o5, 'sonraki sayfaya taşındı: yazı ve nesne 5. sayfada', JSON.stringify(c));
    const same = await p.evaluate(() => strokes[5][0].points[0].x === .2 && strokes[5][0].points[0].y === .2);
    T.ck(same, 'taşınan yazı sayfada aynı yerde duruyor');
    T.ck(await p.evaluate(() => !!document.querySelector('.aj-sel')), 'hedef sayfa açık: seçim orada sürüyor');
    await p.evaluate(() => { setToolMode('pen'); document.getElementById('undoBtn').click(); }); await p.waitForTimeout(400);
    c = await counts();
    T.ck(c.s4 === 12 && c.s5 === 0 && c.o4 && !c.o5, 'geri al: hepsi 4. sayfaya döndü', JSON.stringify(c));
    // sayfa içinde sürükleme: nesne de yazıyla birlikte kayar, geri al ikisini de geri getirir
    await p.evaluate(() => setToolMode('select'));
    { const poly = []; for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2; poly.push([X(.5) + Math.cos(a) * box.w * .48, Y(.5) + Math.sin(a) * box.h * .48]); } await pen(poly); }
    const pos = () => p.evaluate(() => ({ sx: strokes[4][0].points[0].x, ox: window.studioObjsGet(4, window.studioObjsInPoly(4, () => true, true))[0].x }));
    const p0 = await pos();
    const sb = await p.evaluate(() => { const r = document.querySelector('.aj-sel').getBoundingClientRect(); return { x: r.left + r.width * .3, y: r.top + r.height * .5 }; });
    await pen(Array.from({ length: 11 }, (_, k) => [sb.x - k * 4, sb.y]));
    const p1 = await pos();
    T.ck(p1.sx < p0.sx - .01 && Math.abs((p1.ox - p0.ox) - (p1.sx - p0.sx)) < 1e-6, 'sürükleme: yazı ve nesne birlikte aynı miktar kaydı', JSON.stringify({ p0, p1 }));
    await p.evaluate(() => { setToolMode('pen'); document.getElementById('undoBtn').click(); }); await p.waitForTimeout(400);
    const p2 = await pos();
    T.ck(p2.sx === p0.sx && p2.ox === p0.ox, 'sürüklemeyi geri al: ikisi de eski yerinde', JSON.stringify(p2));
    // yeniden seç, numarayla görünmeyen 9. sayfaya taşı
    await p.evaluate(() => setToolMode('select'));
    { const poly = []; for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2; poly.push([X(.5) + Math.cos(a) * box.w * .48, Y(.5) + Math.sin(a) * box.h * .48]); } await pen(poly); }
    await p.evaluate(() => { window.ajandaAsk = async () => '9'; });
    T.ck(await click('Sayfaya taşı…'), '⇢ düğmesi var'); await p.waitForTimeout(600);
    c = await counts();
    T.ck(c.s4 === 0 && c.s9 === 12 && c.o9 && c.s6 === 1, '9. sayfaya taşındı, başka sayfa etkilenmedi', JSON.stringify(c));
    await p.evaluate(() => flushSave()); await p.waitForTimeout(800);
    const saved = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('ajanda-ink-v1') || '{}'); return { s4: (d[4] || []).length, s9: (d[9] || []).length }; });
    T.ck(saved.s4 === 0 && saved.s9 === 12, 'kalıcı kayıtta da 9. sayfada', JSON.stringify(saved));
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

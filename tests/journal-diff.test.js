/* Kurtarma günlüğü fark işlemi ('d'): yoğun sayfada (3000 çizgi) silme / undo / redo / kement taşıma / kementle silme
   tüm sayfayı günlüğe yazmaz, günlük taşmaz. Asıl kayıt bilerek engellenir; sayfa yeniden yüklenince yazılar yalnızca
   günlükten tam (birebir aynı) geri gelmeli. Ayrıca eski biçimdeki ('a'/'p') günlük de uygulanabilmeli.
   Masaüstü Chromium testi; gerçek Android cihaz testi değildir. */
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => {
  const { b, ctx, p, errs } = await H.openApp({ w: 1280, h: 800, dpr: 2 }); const T = H.checker();
  const open = async () => { await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(3500); await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(1500); };
  try {
    await H.importPDF(p); await D.fill(p, { 8: 300, 9: 3000 }, { np: 35, mixed: true });
    await p.evaluate(() => window.ajandaInkFlush()); await p.waitForTimeout(500);
    await p.reload(); await p.waitForTimeout(2500); await open();
    await p.waitForFunction(() => typeof jr !== 'undefined' && jr && window.ajandaInkJournal.on(), null, { timeout: 15000 });
    const cdp = await ctx.newCDPSession(p), pen = H.penOf(cdp);
    const rect = i => p.evaluate(i => { const r = pages[i].getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, i);
    const stroke = async (i, fx, fy, n = 20) => { const [l, t, w, h] = await rect(i), x0 = l + w * fx, y0 = t + h * fy; await pen('mouseMoved', x0, y0, false); await pen('mousePressed', x0, y0, true); for (let s = 1; s <= n; s++) await pen('mouseMoved', x0 + s * 8, y0 + Math.sin(s) * 10, true); await pen('mouseReleased', x0 + n * 8, y0, false); await p.waitForTimeout(150); };
    const erase = async (i, fx, fy) => { await p.evaluate(() => { tool = 'eraser'; }); await stroke(i, fx, fy, 30); await p.evaluate(() => { tool = 'pen'; }); };
    // asıl kayıt hiç yazılmasın: tüm değişiklikler yalnızca günlükte kalır
    await p.evaluate(() => { window.flushSave = () => {}; });
    const pageJSONLen = await p.evaluate(() => jPageJSON(strokes[9]).length);
    await erase(1, .2, .5); await erase(1, .5, .3);
    await p.evaluate(() => undoLastStroke()); await p.evaluate(() => redoLastStroke()); await p.evaluate(() => undoLastStroke());
    await p.evaluate(() => { const a = strokes[9], L = a.filter(s => !s.cut && s.points && s.points.length > 1).slice(100, 160); for (const st of L) for (const q of st.points) { q.x += .01; q.y += .02; } window.ajandaStrokeTouched(L); redrawHistoryPage(9); save(); });
    await p.evaluate(() => { const a = strokes[9], L = a.filter(s => !s.cut).slice(500, 520); strokes[9] = a.filter(s => !L.includes(s)); redrawHistoryPage(9); save(); });
    await stroke(1, .6, .7); await erase(0, .3, .4); await stroke(0, .4, .6);
    await p.waitForTimeout(500);
    const st = await p.evaluate(() => { const g = jr.segs[jr.segs.length - 1], kinds = {}; let big = 0; for (const o of g.ops) { kinds[o[0]] = (kinds[o[0]] || 0) + 1; const z = o[0] === 'a' ? o[3].length : o[0] === 'd' ? o[4] : (o[2] ? o[2].length : 0); if (z > big) big = z; } return { broken: g.broken, kinds, big }; });
    T.ck(!st.broken, 'yoğun sayfada silme/undo/redo/kement sonrası günlük taşmadı', JSON.stringify(st.kinds));
    T.ck((st.kinds.d || 0) >= 4, 'sayfa değişiklikleri fark işlemi olarak yazıldı', 'd=' + (st.kinds.d || 0));
    T.ck(st.big < pageJSONLen / 5, 'en büyük günlük işlemi sayfanın tamamından çok küçük', `${st.big} / ${pageJSONLen} karakter`);
    const want = await p.evaluate(() => inkJSON());
    await p.evaluate(() => window.ajandaInkFlush()); await p.waitForTimeout(300);
    await p.reload(); await p.waitForTimeout(2500); await open();
    const got = await p.evaluate(() => ({ j: inkJSON(), rec: !!window.__ajRecovered }));
    T.ck(got.rec, 'açılışta kurtarma günlüğü uygulandı');
    T.ck(got.j === want, 'yazılar günlükten birebir geri geldi (asıl kayıt yazılmadan)', `${got.j.length} / ${want.length}`);
    // kurtarmadan sonra normal kayıt ve yeniden açma
    await p.evaluate(() => { save(); flushSave(); }); await p.evaluate(() => window.ajandaInkFlush()); await p.waitForTimeout(300);
    await p.reload(); await p.waitForTimeout(2500); await open();
    T.ck(await p.evaluate(() => inkJSON()) === want, 'kurtarma sonrası asıl kayıt yazıldı, ikinci açılış aynı');
    // eski biçim: 'p' işlemi içeren günlük hâlâ uygulanır (geriye dönük uyumluluk)
    const old = await p.evaluate(() => { const J = window.ajandaInkJournal; return { base: J.seq() }; });
    await p.evaluate(base => { window.flushSave = () => {}; const a = strokes[8]; const j = jPageJSON(a.slice(0, a.length - 5)); jr.segs.push({ base, ops: [['p', 8, j]], broken: false }); jPersist(); }, old.base);
    await p.evaluate(() => window.ajandaInkFlush()); await p.waitForTimeout(300);
    const want2 = await p.evaluate(() => strokes[8].filter(s => !s.cut).length - 5);
    await p.reload(); await p.waitForTimeout(2500); await open();
    T.ck(await p.evaluate(() => strokes[8].length) === want2, "eski biçim ('p') günlük işlemi uygulandı");
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 200)); }
  console.log('errs', JSON.stringify(errs)); await b.close();
  console.log(T.fail ? 'FAIL' : 'OK'); process.exit(T.fail ? 1 : 0);
})();

/* Veri güvenliği: yazarken/düzenlerken sayfa işlemi çökerse (Android'de WebView'in kapanması gibi) son değişiklikler
   kurtarma günlüğünden geri gelmeli; aynı çizgi iki kez eklenmemeli; sayfa düzenleme sonrası eski günlük uygulanmamalı.
   Çökme: Chromium'da sayfa işlemi öldürülür (Page.crash), aynı tarayıcıda uygulama yeniden açılır. */
const H = require('./lib/harness');
(async () => {
  const { b, ctx, p: p0, errs } = await H.openApp({ w: 1180, h: 820, dpr: 2, mem: 8 }); const T = H.checker();
  let p = p0;
  const snap = pg => pg.evaluate(() => { const o = {}; for (const n in strokes) if (Array.isArray(strokes[n])) { const j = jPageJSON(strokes[n]); if (j !== '[]') o[n] = j; } return JSON.stringify(o); });
  const count = pg => pg.evaluate(() => Object.values(strokes).reduce((s, a) => s + (Array.isArray(a) ? a.filter(x => !x.cut).length : 0), 0));
  async function crashAndReopen(pg) {
    const cdp = await ctx.newCDPSession(pg); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 1500));
    const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(H.ORIGIN + '/index.html');
    await q.waitForFunction(() => window.ajandaLib && window.ajandaInkReady, null, { timeout: 60000 }); await q.waitForTimeout(2000);
    // Android'de yeniden açılış kütüphaneyle başlar: defter kapağına dokunulup açılır (sayfa yeniden yüklenir)
    if (await q.evaluate(() => (() => { const l = document.querySelector('#ajLib'); if (!l) return false; const r = l.getBoundingClientRect(), c = getComputedStyle(l); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; })())) {
      await Promise.all([q.waitForNavigation({ timeout: 30000 }).catch(() => {}), q.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click())]);
      await q.waitForTimeout(1500);
    }
    await q.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1 && typeof strokes !== 'undefined', null, { timeout: 60000 }); await q.waitForTimeout(1500);
    const libUp = await q.evaluate(() => (() => { const l = document.querySelector('#ajLib'); if (!l) return false; const r = l.getBoundingClientRect(), c = getComputedStyle(l); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; })());
    if (libUp) throw new Error('kütüphane hâlâ açık');
    return q;
  }
  const goto = (pg, n) => pg.evaluate(async n => { resetZoom(); current = n; await spread(); }, n);
  async function pen(pg, x, y, len = 14) { const cdp = await ctx.newCDPSession(pg), P = H.penOf(cdp); await P('mousePressed', x, y, true); for (let k = 1; k <= len; k++) await P('mouseMoved', x + k * 6, y + Math.sin(k) * 8, true); await P('mouseReleased', x + len * 6, y, false); await pg.waitForTimeout(120); }
  try {
    // içe aktarılmış PDF defteri (henüz kaydı yok: ilk yazılar da günlüğe girmeli)
    await H.importPDF(p);
    await goto(p, 4); await p.waitForTimeout(800);
    // 1) yaz → 0,3 sn sonra çök
    for (let i = 0; i < 3; i++) await pen(p, 300, 300 + i * 40); await p.waitForTimeout(300);
    let exp = await snap(p), n1 = await count(p);
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '1) yazdıktan 0,3 sn sonra çökme: son çizgiler geri geldi', n1 + ' çizgi → ' + await count(p));
    // 2) tam kayıt sonrası çökme: iki kez eklenmemeli
    await goto(p, 4); let c0 = await count(p); await pen(p, 300, 500); await p.waitForTimeout(4500); exp = await snap(p);
    T.ck(await count(p) === c0 + 1, '2) yeniden açılan defterde kalem yazıyor');
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '2) kayıt tamamlandıktan sonra çökme: çizgiler bir kez var (çift yok)', '' + await count(p));
    // 3) geri al → çök
    await goto(p, 4); await pen(p, 320, 560); await pen(p, 320, 600); c0 = await count(p); await p.evaluate(() => undoLastStroke()); await p.evaluate(() => save()); await p.waitForTimeout(300); exp = await snap(p);
    T.ck(await count(p) === c0 - 1, '3) geri alma bir çizgiyi kaldırdı');
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '3) geri aldıktan sonra çökme: geri alınmış hâl korundu', '' + await count(p));
    // 4) silgi (çizgi kesme) → çök
    await goto(p, 4); await p.evaluate(() => setToolMode('eraser')); const s0 = await snap(p); await pen(p, 290, 305, 20); await p.evaluate(() => setToolMode('pen')); await p.waitForTimeout(300); exp = await snap(p);
    T.ck(exp !== s0, '4) silgi yazıyı değiştirdi');
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '4) silgiden sonra çökme: silinmiş hâl korundu', '' + await count(p));
    // 5) yerinde değişiklik (kement taşıma gibi) → çök
    await goto(p, 4); await p.evaluate(() => { const a = strokes[4] || strokes[5]; for (const st of a) for (const q of st.points) { q.x += .03; } redrawHistoryPage(4); save(); }); await p.waitForTimeout(300); exp = await snap(p);
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '5) taşımadan sonra çökme: taşınmış hâl korundu');
    // 6) çok yoğun sayfa: büyük değişiklik → günlük yerine hemen asıl kayıt
    await goto(p, 6); await p.evaluate(() => { const a = strokes[6] = []; let r = 3; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 6000; i++) { const x = R(), y = R(), pts = []; for (let k = 0; k < 30; k++) pts.push({ x: x + k * 1e-3, y: y + Math.sin(k) * 3e-3, pr: .5 }); a.push({ points: pts, color: '#222', width: 2, ps: 1, pv: 1 }); } save(); flushSave(); });
    await p.waitForTimeout(3000); await pen(p, 400, 400); await p.waitForTimeout(300);
    exp = await snap(p); p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '6) yoğun sayfada (6.000 çizgi) yazıp 0,3 sn sonra çökme: korundu', '' + await count(p));
    await goto(p, 6); await p.evaluate(() => { undoLastStroke(); strokes[6].splice(100, 50); save(); }); await p.waitForTimeout(1600); exp = await snap(p);
    p = await crashAndReopen(p);
    T.ck(await snap(p) === exp, '7) yoğun sayfada büyük değişiklik, 1,6 sn sonra çökme: korundu');
    // 8) sayfa düzenleme gibi doğrudan yazılan yeni kayıt: eski günlük uygulanmamalı
    await goto(p, 4); await pen(p, 300, 650); await p.waitForTimeout(200);
    await p.evaluate(() => { window.__ajFreeze = true; const o = JSON.parse(localStorage.getItem('ajanda-ink-v1')); o[9] = o[4]; delete o[4]; localStorage.setItem('ajanda-ink-v1', JSON.stringify(o)); });
    await p.evaluate(() => window.ajandaInkFlush()); await p.waitForTimeout(300);
    const exp8 = await p.evaluate(() => localStorage.getItem('ajanda-ink-v1'));
    p = await crashAndReopen(p);
    T.ck(await p.evaluate(() => localStorage.getItem('ajanda-ink-v1')) === exp8, '8) sayfa düzenleme kaydından sonra eski günlük uygulanmadı');
    T.ck(await p.evaluate(() => !(strokes[4] && strokes[4].length) && !!(strokes[9] && strokes[9].length)), '8) yazılar taşındığı sayfada, eski yerine çizgi eklenmedi');
    // 9) başka kayda ait (eşleşmeyen) günlük: uygulanmaz ve silinir
    const idb = (pg, fn, arg) => pg.evaluate(async ([src, arg]) => { const db = await new Promise((res, rej) => { const r = indexedDB.open('efnotes-ink-db'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); const f = new Function('st', 'k', 'arg', src); const k = 'd:' + localStorage.getItem('ajanda-active-doc') + ':ajanda-ink-v1:journal'; const out = await new Promise(res => { const t = db.transaction('ink', 'readwrite'), st = t.objectStore('ink'); const q = f(st, k, arg); t.oncomplete = () => res(q && q.result); }); db.close(); return out; }, [fn, arg]);
    const before9 = await snap(p);
    await idb(p, `return st.put({v:JSON.stringify({v:1,segs:[{base:987654,ops:[['a',4,0,arg]],broken:false}]}),t:1},k)`, '{"color":"#f00","width":2,"pts":"0,0,1,1"}');
    p = await crashAndReopen(p);
    T.ck(await snap(p) === before9, '9) eşleşmeyen günlük uygulanmadı');
    T.ck(await idb(p, 'return st.get(k)') == null, '9) eşleşmeyen günlük silindi');
    // 10) eski sürüm (günlüğü bilmeyen) aynı veriyle açılabiliyor ve asıl kayıt tam
    const OLD = process.env.EFNOTES_OLD_ROOT;
    if (OLD && require('fs').existsSync(OLD + '/app.js')) {
      await goto(p, 4); await pen(p, 300, 700); await p.waitForTimeout(4500); const exp10 = await snap(p);
      await pen(p, 300, 740); await p.waitForTimeout(300);   // günlükte bekleyen yazı da var
      H.setRoot(OLD); const q = await ctx.newPage(); await p.close();
      await q.goto(H.ORIGIN + '/index.html'); await q.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1 && typeof strokes !== 'undefined', null, { timeout: 60000 }); await q.waitForTimeout(1500);
      const got = await q.evaluate(() => { const o = {}; for (const n in strokes) if (Array.isArray(strokes[n]) && strokes[n].length) o[n] = strokes[n].length; return JSON.stringify(o); });
      const base10 = Object.fromEntries(Object.entries(JSON.parse(exp10)).map(([k, v]) => [k, JSON.parse(v).length]));
      const want = JSON.stringify(base10), want2 = JSON.stringify({ ...base10, 4: (base10[4] || 0) + 1 });
      // bekleyen son çizgi sayfa kapanırken asıl kayda da yazılmış olabilir: ikisi de doğru (kayıp yok)
      T.ck(got === want || got === want2, '10) eski sürüm aynı veriyi açtı, asıl kayıt tam', got);
      H.setRoot(null); p = await ctx.newPage(); await p.goto(H.ORIGIN + '/index.html'); await p.waitForTimeout(3000); await q.close();
    } else console.log('- 10) eski sürüm uyumluluğu atlandı (EFNOTES_OLD_ROOT verilmedi)');
    // 11) defter silinince günlüğü de silinir
    await p.evaluate(() => window.ajandaInkJournal.put('{"v":1,"segs":[]}')); await p.waitForTimeout(300);
    const docId = await p.evaluate(() => localStorage.getItem('ajanda-active-doc'));
    T.ck(await idb(p, 'return st.get(k)') != null, '11) günlük kaydı var (silme öncesi)');
    await p.evaluate(id => { localStorage.removeItem('d:' + id + ':ajanda-ink-v1'); }, docId); await p.waitForTimeout(500);
    T.ck(await idb(p, 'return st.get(k)') == null, '11) yazı kaydı silinince günlüğü de silindi');
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

/* Faz 3: çizgi kutusu önbelleği ve geçici kalem tuvali.
   - Yarı saydam, basınçlı çizgi: küçük (kırpılan) tuvale çizim, büyük tuvale çizimin aynı bölgesiyle birebir aynı olmalı
   - Geçici tuval hedef tuvalden büyük açılmamalı, iş bitince bırakılmalı
   - Kement taşıma gibi yerinde değişiklikten sonra görünürlük denetimi doğru kalmalı
   - Önbellekli görünürlük denetimi hızlı olmalı */
const H = require('./lib/harness');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1180, h: 820, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    const r = await p.evaluate(async () => {
      const mk = (x, y, n, op) => { const pts = []; for (let k = 0; k < n; k++) pts.push({ x: x + k * 0.004, y: y + Math.sin(k / 3) * 0.02, pr: .2 + .7 * Math.abs(Math.sin(k / 5)) }); return { points: pts, color: '#3050d0', width: 4, opacity: op, ps: 1, pv: 1, profile: 'fountain' }; };
      const list = [mk(.1, .3, 120, .5), mk(.2, .5, 200, .4), mk(.05, .7, 60, .7)];
      const W = 600, H = 850, Z = 6;   // sayfa boyutu (CSS), yakınlaşma
      const big = document.createElement('canvas'); big.width = W * Z; big.height = H * Z;
      const bc = big.getContext('2d'); bc.setTransform(Z, 0, 0, Z, 0, 0); paintStrokes(bc, list, W, H);
      const out = { diffs: [], tmpMax: 0 };
      for (const [ox, oy, sw, sh] of [[400, 1500, 900, 700], [1000, 2600, 640, 480], [0, 0, 500, 500], [123, 2911, 777, 333]]) {
        tmpInk.width = tmpInk.height = 0;
        const s = document.createElement('canvas'); s.width = sw; s.height = sh; const sc = s.getContext('2d');
        sc.setTransform(Z, 0, 0, Z, -ox, -oy); paintStrokes(sc, list, W, H);
        out.tmpMax = Math.max(out.tmpMax, tmpInk.width * tmpInk.height); out.tmpLim = Math.max(out.tmpLim || 0, sw * sh);
        const a = sc.getImageData(0, 0, sw, sh).data, bb = bc.getImageData(ox, oy, sw, sh).data;
        // ön-çarpılmış renkle karşılaştırılır (neredeyse saydam pikselin rengi anlamsızdır); kenar yumuşatmasında ±2 olağan
        let n = 0, mx = 0, at = ''; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 4; c++) { const va = c < 3 ? a[i + c] * a[i + 3] / 255 : a[i + 3], vb = c < 3 ? bb[i + c] * bb[i + 3] / 255 : bb[i + 3], d = Math.round(Math.abs(va - vb)); if (d) { if (!at) at = '@' + ((i >> 2) % sw) + ',' + Math.floor((i >> 2) / sw); n++; if (d > mx) mx = d; } }
        out.diffs.push(n + '/' + mx + (n ? at : ''));
      }
      await new Promise(r => setTimeout(r, 2200)); out.tmpAfter = tmpInk.width * tmpInk.height;
      // kutu önbelleği: yerinde taşıma sonrası görünürlük
      const st = mk(.1, .1, 50, 1), v = { x0: .6, y0: .6, x1: .9, y1: .9 };
      const h0 = strokeHits(st, v, W, H); for (const q of st.points) { q.x += .6; q.y += .6; } const h1 = strokeHits(st, v, W, H);
      for (const q of st.points) { q.x -= .6; q.y -= .6; } const h2 = strokeHits(st, v, W, H);
      out.cache = [h0, h1, h2];
      // hız: 10.000 çizgi × 500 nokta
      const many = []; for (let i = 0; i < 10000; i++) { const pts = []; const x = (i % 100) / 100, y = Math.floor(i / 100) / 100; for (let k = 0; k < 500; k++) pts.push({ x: x + k * 1e-5, y: y + k * 1e-5 }); many.push({ points: pts, width: 2 }); }
      const vv = { x0: .4, y0: .4, x1: .5, y1: .5 }; let t = performance.now(), c1 = 0; for (const s of many) if (strokeHits(s, vv, W, H)) c1++; out.first = performance.now() - t;
      t = performance.now(); let c2 = 0; for (const s of many) if (strokeHits(s, vv, W, H)) c2++; out.second = performance.now() - t; out.same = c1 === c2; out.hits = c1;
      return out;
    });
    T.ck(r.diffs.every(d => +d.split('/')[1].split('@')[0] <= 2), 'kırpılmış geçici tuvalle çizim, büyük tuvaldekiyle aynı (en büyük fark ≤ 2/255)', r.diffs.join(' '));
    T.ck(r.tmpMax <= r.tmpLim, 'geçici tuval hedef tuvalden büyük açılmadı', (r.tmpMax / 1e6).toFixed(2) + ' MP ≤ ' + (r.tmpLim / 1e6).toFixed(2) + ' MP');
    T.ck(r.tmpAfter <= 1048576, 'geçici tuval iş bitince bırakıldı', String(r.tmpAfter));
    T.ck(JSON.stringify(r.cache) === '[false,true,false]', 'yerinde taşımadan sonra görünürlük doğru', JSON.stringify(r.cache));
    T.ck(r.same && r.second < 20, 'önbellekli görünürlük denetimi hızlı', 'ilk ' + r.first.toFixed(1) + ' ms, sonra ' + r.second.toFixed(1) + ' ms, ' + r.hits + ' görünür');
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

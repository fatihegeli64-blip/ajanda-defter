// Karo görünümü ↔ uygulamanın keskin katmanı (hdCanvas) piksel karşılaştırması ve dikiş ölçütleri (karo.test, karo-geom.test ortak)
module.exports = (p, ok) => {

  // karşılaştırma: karo görünümünü al, motoru ayır, aynı görünümü uygulamanın katmanına çizdir, piksel farkı say
  const compare = () => p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms));
    TE.update(); for (let i = 0; i < 1200 && !TE.ready(); i++) await W(50); await W(300);
    if (!TE.ready()) return { err: 'karo bitmedi' };
    const snap = TE.snapshot(), px0 = panX, cnt = TE.count();
    TE.detach(); window.scheduleTileRender(0);
    for (let i = 0; i < 400 && !(hdState && hdState.z === zoom && hdState.x === panX && hdState.y === panY && !hdCanvas.style.transform); i++) await W(50); await W(500);
    if (panX !== px0) return { err: 'görünüm kaydı' };
    const A = hdCanvas.getContext('2d').getImageData(0, 0, hdCanvas.width, hdCanvas.height).data, B = snap.getContext('2d').getImageData(0, 0, snap.width, snap.height).data, w = Math.min(hdCanvas.width, snap.width), h = Math.min(hdCanvas.height, snap.height), wa = hdCanvas.width, wb = snap.width;
    const vr = book.parentElement.getBoundingClientRect(), q = hdState.ratio, rects = [0, 1].filter(i => !pages[i].hidden).map(i => hdPageGeom(i, vr, q, 0, 0).c.map(Math.round));
    const E = 32, VW = Math.round(vr.width * q), VH = Math.round(vr.height * q);   // görünüm kenarı hariç: mevcut keskin katman en alt/üst ~15 px şeridi çizmeyebiliyor (altında temel katman görünür)
    const inside = (x, y) => x >= E && y >= E && x < VW - E && y < VH - E && rects.some(c => x >= c[0] + 1 && y >= c[1] + 1 && x < c[0] + c[2] - 1 && y < c[1] + c[3] - 1);
    const br = book.getBoundingClientRect(), ox = Math.round((br.left - vr.left) * q), oy = Math.round((br.top - vr.top) * q), T = TE.cfg().T;
    const nearSeam = (x, y) => { const a = ((x - ox) % T + T) % T, c = ((y - oy) % T + T) % T; return a < 2 || a >= T - 2 || c < 2 || c >= T - 2; };
    let N = 0, n = 0, big = 0, seam = 0, empty = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!inside(x, y)) continue; const i = (y * wa + x) * 4, j = (y * wb + x) * 4; N++;
      const aa = A[i + 3], ab = B[j + 3]; let d = Math.abs(aa - ab); for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(A[i + k] * aa - B[j + k] * ab) / 255);
      if (ab === 0) empty++; if (d > 2) { n++; if (d > 32) big++; if (nearSeam(x, y)) seam++; } }
    // ---- dikiş ölçütleri: karo sınırı ↔ karo içi (rasterlaştırma yumuşatma farkı her yerde eşit; gerçek dikiş yalnızca sınırda)
    const dist = (x, o) => { const a = ((x - o) % T + T) % T; return Math.min(a, T - 1 - a); };   // en yakın karo sınırına uzaklık (sınırın iki yanı 0)
    const pv = (D, wd, x, y, k) => { const i = (y * wd + x) * 4; return k === 3 ? D[i + 3] : D[i + k] * D[i + 3] / 255; };
    const seamStats = Bd => {
      // 1) kenar fazlası: sınır şeridindeki (≤1 px) fark sayısı − iç bölgenin (≥8 px) fark yoğunluğundan beklenen
      let Sb = 0, S = 0, SB = 0, Ib = 0, I = 0, IB = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!inside(x, y)) continue; const dm = Math.min(dist(x, ox), dist(y, oy)); if (dm > 1 && dm < 8) continue;
        let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(pv(A, wa, x, y, k) - pv(Bd, wb, x, y, k)));
        if (dm <= 1) { Sb++; if (d > 2) S++; if (d > 32) SB++; } else { Ib++; if (d > 2) I++; if (d > 32) IB++; } }
      const excess = S - Sb * I / Math.max(1, Ib), excessBig = SB - Sb * IB / Math.max(1, Ib);
      // 2) süreksizlik: sınırı geçen komşu piksel farkının referanstan sapması; aynı ölçüm karo ortasındaki kontrol çizgilerinde
      const edge = off => { let sum = 0, c = 0, jump = 0;
        for (let x = 1; x < w; x++) { if (((x - ox - off) % T + T) % T) continue; for (let y = 0; y < h; y++) { if (!inside(x, y) || !inside(x - 1, y)) continue; let e = 0; for (let k = 0; k < 4; k++) e = Math.max(e, Math.abs((pv(Bd, wb, x, y, k) - pv(Bd, wb, x - 1, y, k)) - (pv(A, wa, x, y, k) - pv(A, wa, x - 1, y, k)))); sum += e; c++; if (e > 32) jump++; } }
        for (let y = 1; y < h; y++) { if (((y - oy - off) % T + T) % T) continue; for (let x = 0; x < w; x++) { if (!inside(x, y) || !inside(x, y - 1)) continue; let e = 0; for (let k = 0; k < 4; k++) e = Math.max(e, Math.abs((pv(Bd, wb, x, y, k) - pv(Bd, wb, x, y - 1, k)) - (pv(A, wa, x, y, k) - pv(A, wa, x, y - 1, k)))); sum += e; c++; if (e > 32) jump++; } }
        return { m: sum / Math.max(1, c), c, jump }; };
      const es = edge(0), ec = [edge(T >> 2), edge(T >> 1), edge(3 * T >> 2)], ecm = ec.reduce((s, e) => s + e.m, 0) / 3, ecj = ec.reduce((s, e) => s + e.jump / Math.max(1, e.c), 0) / 3;
      return { Sb, S, SB, Ib, I, IB, excess: Math.round(excess), excessBig: Math.round(excessBig), eSeam: +es.m.toFixed(3), eCtrl: +ecm.toFixed(3), jSeam: es.jump, jCtrl: +(ecj * es.c).toFixed(1), cSeam: es.c };
    };
    // yapay dikiş bozulmaları (denetimin gerçekten yakaladığını kanıtlamak için): a) sınırda 1 px kayma, b) sınırda yarım piksel bulanık kenar
    const fault = kind => { const F = new Uint8ClampedArray(B);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ax = ((x - ox) % T + T) % T, ay = ((y - oy) % T + T) % T; if (ax && ay) continue;
        const sx = kind === 'kayma' ? Math.min(w - 1, x + (ax ? 0 : 1)) : x, sy = kind === 'kayma' ? Math.min(h - 1, y + (ay ? 0 : 1)) : y, i = (y * wb + x) * 4;
        if (kind === 'kayma') { const j = (sy * wb + sx) * 4; for (let k = 0; k < 4; k++) F[i + k] = B[j + k]; }
        else { const x0 = Math.max(0, x - (ax ? 0 : 1)), y0 = Math.max(0, y - (ay ? 0 : 1)), j = (y0 * wb + x0) * 4; for (let k = 0; k < 4; k++) F[i + k] = (B[i + k] + B[j + k]) >> 1; } }
      return F; };
    const ss = seamStats(B), fs = { kayma: seamStats(fault('kayma')), bulanik: seamStats(fault('bulanik')) };
    TE.attach(); return { N, n, big, seam, empty, cnt, ss, fs };
  });
  const judge = (r, what) => {
    if (r.err) return ok(false, what + ': ' + r.err);
    ok(r.N > 1e5 && r.cnt > 0, what + ': karolar çizildi', r.cnt + ' karo');
    ok(r.empty === 0, what + ': boş (saydam) karo alanı yok', r.empty);
    ok(r.big <= r.N * 1e-4, what + ': mevcut keskin katmanla aynı görüntü (silgi PDF’i silmedi)', `${r.n} px >2, ${r.big} px >32 / ${r.N}`);
    // Dikiş: karo sınırı (≤1 px) karo içiyle (≥8 px) karşılaştırılır. Rasterlaştırma yumuşatma farkı (ör. işçi tuvali yazılımla,
    // ana tuval GPU ile çizer) her yerde eşit dağılır; gerçek dikiş (kayma, boşluk, bulanık kenar) yalnızca sınırda birikir.
    // Eski ölçüt sınırdaki TÜM farkları sayıyordu (iç bölge farkının sınıra düşen payı dahil); aynı eşik (N×1e-4) artık
    // yalnızca FAZLAYA uygulanır, büyük farklar için daha sıkı (N×1e-5) ve süreksizlik ölçütleri eklendi.
    const seamOK = ss => ss.excess <= r.N * 1e-4 && ss.excessBig <= r.N * 1e-5 && ss.eSeam <= ss.eCtrl * 1.5 + .05 && ss.jSeam <= ss.jCtrl * 2 + 10;
    const sd = ss => `fazla ${ss.excess} (büyük ${ss.excessBig}), süreksizlik ${ss.eSeam}/${ss.eCtrl}, sıçrama ${ss.jSeam}/${ss.jCtrl}`;
    ok(seamOK(r.ss), what + ': karo dikişlerinde fark yok (sınır ↔ karo içi)', sd(r.ss) + ` | sınır şeridindeki ham fark ${r.seam}`);
    ok(!seamOK(r.fs.kayma) && !seamOK(r.fs.bulanik), what + ': dikiş denetimi yapay dikiş bozulmasını yakalıyor (1 px kayma, bulanık kenar)', 'kayma: ' + sd(r.fs.kayma) + ' | bulanık: ' + sd(r.fs.bulanik));
  };
  return { compare, judge };
};

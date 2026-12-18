/* Faz 5: dinamik bellek bütçesi. Android köprüsü (ajandaNativeMem / ajandaNativeTrim) taklit edilir:
   boş bellek azalınca bütçe küçülür ve ekranda olmayan önbellekler bütçeye iner; düzelince bütçe tabana döner;
   darlık bildirimi 60 sn geçerlidir. GPU yaprak dokuları da bütçede sayılır. */
const H = require('./lib/harness'), D = require('./lib/dense');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1180, h: 820, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    await D.fill(p, { 4: 1500, 5: 1500, 6: 1500, 7: 1500, 8: 1500, 9: 1500, 10: 1500, 11: 1500 });
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), MB = () => Math.round(memTotal() * 4 / 1048576), G = 1073741824, out = {};
      out.names = memCaches.map(c => c.name).join(',');
      out.base = window.ajandaMemBudgetMB();
      resetZoom(); for (const n of [4, 6, 8, 10, 6]) { current = n; await spread(); await W(700); } await W(1500);
      out.used0 = MB(); out.inkc0 = [...INKC.keys()].join(',');
      window.ajandaNativeMem({ total: 8 * G, avail: .5 * G, threshold: .45 * G, low: false }); await W(300);
      out.lowB = window.ajandaMemBudgetMB(); out.lowUsed = MB(); out.inkc1 = [...INKC.keys()].join(',');
      window.ajandaNativeMem({ total: 8 * G, avail: .8 * G, threshold: .45 * G, low: false }); out.midB = window.ajandaMemBudgetMB();
      window.ajandaNativeMem({ total: 8 * G, avail: 4 * G, threshold: .45 * G, low: false }); out.okB = window.ajandaMemBudgetMB();
      window.ajandaNativeMem({ total: 8 * G, avail: 4 * G, threshold: .45 * G, low: true }); out.flagB = window.ajandaMemBudgetMB();
      window.ajandaNativeMem({ total: 8 * G, avail: 4 * G, threshold: .45 * G, low: false });
      window.ajandaNativeTrim(10); out.t10 = window.ajandaMemBudgetMB(); window.ajandaNativeTrim(5); out.t10b = window.ajandaMemBudgetMB();
      window.ajandaNativeTrim(15); out.t15 = window.ajandaMemBudgetMB(); await W(300); out.t15Used = MB();
      memTrimT = Date.now() - 61000; out.after = window.ajandaMemBudgetMB();
      window.ajandaNativeMem({ total: 8 * G, avail: 0, threshold: 0 }); out.bad = window.ajandaMemBudgetMB();   // geçersiz bilgi yok sayılır
      return out;
    });
    console.log('  ', JSON.stringify(r));
    T.ck(/yaprakGPU/.test(r.names), 'GPU yaprak dokuları bütçede sayılıyor', r.names);
    T.ck(r.base === 100, 'taban bütçe 100 MB (8 GB)', r.base);
    T.ck(r.lowB === 50 && r.lowUsed <= 51, 'boş bellek azalınca bütçe 50 MB, ekranda olmayanlar bırakıldı', `kullanılan ${r.used0} → ${r.lowUsed} MB, yazı önbelleği ${r.inkc0} → ${r.inkc1}`);
    T.ck(r.midB === 75 && r.okB === 100 && r.flagB === 50, 'bütçe boş belleğe göre: 75 / 100 / (sistem "dar" derse) 50', [r.midB, r.okB, r.flagB].join(' / '));
    T.ck(r.t10 === 60 && r.t10b === 60 && r.t15 === 40, 'darlık bildirimi: 10 → 60 MB, sonra gelen hafif bildirim gevşetmez, 15 → 40 MB', [r.t10, r.t10b, r.t15].join(' / '));
    T.ck(r.after === 100, '60 sn sonra bütçe tabana döndü', r.after);
    T.ck(r.bad === 100, 'geçersiz bellek bilgisi yok sayıldı', r.bad);
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

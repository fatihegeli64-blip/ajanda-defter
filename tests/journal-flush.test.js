/* ajandaInkFlush() sırada bekleyen kurtarma günlüğü yazmasını da beklemeli (defter açma / sayfa düzenleme öncesi). */
const H = require('./lib/harness');
(async () => { const { b, p, errs } = await H.openApp({}); const T = H.checker();
  try {
    await H.importPDF(p);
    const r = await p.evaluate(async () => {
      const out = []; const op = IDBObjectStore.prototype.put;
      let log = [];
      IDBObjectStore.prototype.put = function (v, k) { const q = op.call(this, v, k); if (String(k).endsWith(':journal')) { const tag = String(v.v).slice(0, 3); this.transaction.addEventListener('complete', () => log.push('yazıldı:' + tag)); } return q; };
      const J = window.ajandaInkJournal, big = 'x'.repeat(2e6);
      for (let i = 0; i < 3; i++) { log = []; J.put('A' + big); J.put('B' + big); J.put('SON'); await window.ajandaInkFlush(); log.push('FLUSH'); await new Promise(r => setTimeout(r, 800)); out.push(log.join(' → ')); }
      // bekleyen yazma yokken flush hemen biter
      const t = performance.now(); await window.ajandaInkFlush(); out.push('boş flush ' + Math.round(performance.now() - t) + ' ms');
      return out;
    });
    r.slice(0, 3).forEach((s, i) => T.ck(/yazıldı:SON → FLUSH$/.test(s), `tur ${i + 1}: flush son günlük yazmasından sonra bitti`, s));
    T.ck(parseInt(r[3].split(' ')[2]) < 100, 'bekleyen yazma yokken flush hemen bitiyor', r[3]);
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

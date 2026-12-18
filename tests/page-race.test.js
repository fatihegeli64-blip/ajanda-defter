/* Hızlı sayfa çevirme: yavaş yüklenen eski sayfa, yeni sayfanın yerine (bir anlığına bile) yazılmamalı.
   Sayfa 10'un görüntüsü yapay olarak geciktirilir, hemen 20'ye geçilir; yuvaya yazılan her sayfa kaydedilir. */
const H = require('./lib/harness');
(async () => {
  const { b, p, errs } = await H.openApp({ w: 1180, h: 820, dpr: 2, mem: 8 }); const T = H.checker();
  try {
    await H.importPDF(p);
    const r = await p.evaluate(async () => {
      const log = [], orig = window.pageBitmap;
      window.pageBitmap = async (n, size) => { const v = await orig(n, size); if (n === 10 || n === 11) await new Promise(r => setTimeout(r, 900)); return v; };
      // yuvaya yazılan sayfa: sharpKey atandığı an kaydedilir
      const sk = sharpKey; let last = [sk[0], sk[1]];
      const iv = setInterval(() => { for (let i = 0; i < 2; i++) if (sk[i] !== last[i]) { last[i] = sk[i]; if (sk[i]) log.push(i + ':' + String(sk[i]).split('|')[0] + '@' + current); } }, 2);
      resetZoom(); current = 10; const a = spread(); await new Promise(r => setTimeout(r, 50));
      current = 20; const c = spread(); await Promise.all([a, c]); await new Promise(r => setTimeout(r, 1500));
      clearInterval(iv); window.pageBitmap = orig;
      return { log, final: [String(sharpKey[0]).split('|')[0], String(sharpKey[1]).split('|')[0]], cur: current };
    });
    console.log('  yuvaya yazılanlar', r.log.join(' '));
    T.ck(r.cur === 20, 'son sayfa 20');
    T.ck(r.final[0] === '20' && r.final[1] === '21', 'yuvalarda doğru sayfalar (20–21)', r.final.join('–'));
    T.ck(!r.log.some(x => /^0:10@20|^1:11@20/.test(x)), 'eski sayfa (10–11) yeni açılımın yerine yazılmadı', r.log.join(' '));
    // normal çevirme bozulmadı
    const ok = await p.evaluate(async () => { const out = []; for (const n of [4, 6, 8]) { current = n; await spread(); out.push(String(sharpKey[0]).split('|')[0] + '/' + String(sharpKey[1]).split('|')[0]); } return out.join(' '); });
    T.ck(ok === '4/5 6/7 8/9', 'sıradan çevirmede sayfalar doğru', ok);
  } catch (e) { T.ck(false, 'beklenmeyen hata', String(e).slice(0, 300)); }
  console.log('errs', JSON.stringify(errs.filter(e => !/404/.test(e)))); await b.close(); process.exit(T.fail ? 1 : 0);
})();

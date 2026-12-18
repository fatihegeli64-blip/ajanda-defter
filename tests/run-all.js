/* Tüm testleri sırayla çalıştırır, süreleri ve sonuçları raporlar. Biri başarısızsa çıkış kodu 1.
   Kullanım: npm test            (hepsi)
             npm test -- zoom    (adında "zoom" geçenler)
   Başarısızlık sayılır: çıkış kodu ≠ 0, "✘" ile başlayan satır, boş olmayan "errs [...]" ya da "FAIL"/"HATA" sonucu. */
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const dir = __dirname, filt = process.argv[2] || '';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js') && f.includes(filt)).sort();
const rows = []; let bad = 0;
for (const f of files) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8', timeout: 15 * 60000, env: process.env });
  const out = (r.stdout || '') + (r.stderr || ''), sec = ((Date.now() - t0) / 1000).toFixed(0);
  const reasons = [];
  if (r.status !== 0) reasons.push('çıkış kodu ' + r.status + (r.error ? ' ' + r.error.code : ''));
  const x = out.split('\n').filter(l => /^\s*✘/.test(l)); if (x.length) reasons.push(x.length + ' denetim başarısız');
  if (/^errs \[(?!\])/m.test(out)) reasons.push('sayfa hatası');
  if (/^(FAIL|HATA)\b/m.test(out)) reasons.push('sonuç FAIL');
  if (!/✔/.test(out)) reasons.push('hiç denetim geçmedi');
  const ok = !reasons.length; if (!ok) bad++;
  rows.push(`${ok ? '✔' : '✘'} ${f.padEnd(34)} ${String(sec).padStart(4)} sn  ${ok ? '' : reasons.join(', ')}`);
  console.log(`\n=== ${f} (${sec} sn) ===\n` + out.trim().split('\n').slice(-40).join('\n'));
}
console.log('\n──── ÖZET (masaüstü Chromium; gerçek Android cihaz testi değildir) ────\n' + rows.join('\n'));
console.log(bad ? `\n${bad} test başarısız` : '\nTüm testler geçti');
process.exit(bad ? 1 : 0);

/* Efnotes test altyapısı: uygulamayı gerçek tarayıcıda (Playwright/Chromium) açar.
   Dosyalar depodan, PDF.js internetten değil node_modules/pdfjs-dist'ten (veya PDFJS_DIR) verilir.
   NOT: Bu testler masaüstü Chromium'da çalışır; gerçek Android cihaz testi değildir. */
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.EFNOTES_ROOT || path.resolve(__dirname, '..', '..');
const PDFJS = process.env.PDFJS_DIR || path.join(path.resolve(__dirname, '..', '..'), 'node_modules', 'pdfjs-dist', 'build');
const ORIGIN = 'http://efnotes.test', CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.css': 'text/css' };
const OUT = process.env.TEST_OUT || path.join(os.tmpdir(), 'efnotes-test');
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(PDFJS, 'pdf.min.js'))) { console.error('✘ PDF.js bulunamadı: ' + PDFJS + ' (npm install ya da PDFJS_DIR)'); process.exit(2); }

let curRoot = ROOT;   // setRoot: aynı tarayıcı deposuyla başka bir sürümü (ör. eski sürüm) açmak için
const setRoot = r => { curRoot = r || ROOT; };
async function serve(ctx) {
  // Karo artık uygulamada varsayılan. Eski testler HD (keskin katman) yolunu sınamaya devam eder: test kendisi seçmedikçe
  // 'efnotes-karo' = '0' (EFNOTES_KARO=1 ile bütün testler karo açık koşar). Karo testleri karoyu açıkça açar.
  await ctx.addInitScript(k => { try { if (localStorage.getItem('efnotes-karo') == null) localStorage.setItem('efnotes-karo', k); } catch (_) {} }, process.env.EFNOTES_KARO === '1' ? '1' : '0');
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    let f = u.href.startsWith(CDN) ? path.join(PDFJS, path.basename(u.pathname)) : u.origin === ORIGIN ? path.join(curRoot, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)) : null;
    if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
}
// Eski "design/base" biçimi: open(genişlik, yükseklik) → {b, p}
async function open(vw = 1180, vh = 820) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, hasTouch: true });
  await serve(ctx); const p = await ctx.newPage();
  await p.goto(ORIGIN + '/index.html');
  await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaWizard); await p.waitForTimeout(1500); return { b, p, ctx };
}
// Ayrıntılı açılış: {w,h,dpr,mem} → {b, ctx, p, errs}
async function openApp(opt = {}) {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: opt.w || 1180, height: opt.h || 820 }, deviceScaleFactor: opt.dpr || 2, hasTouch: true });
  await serve(ctx); const p = await ctx.newPage();
  if (opt.mem) await p.addInitScript(m => { try { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => m, configurable: true }); } catch (_) {} }, opt.mem);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(ORIGIN + '/index.html'); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p.waitForTimeout(1500);
  return { b, ctx, p, errs };
}
// Depodaki örnek PDF'i içe aktarıp defteri açar
async function importPDF(p) {
  await p.setInputFiles('#ajImp', path.join(ROOT, 'ajanda.pdf')); await p.waitForTimeout(4000);
  await p.evaluate(() => document.querySelector('#ajLib .card[data-doc] .cover').click());
  await p.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 }); await p.waitForTimeout(2500);
}
function checker() {
  const st = { fail: 0, pass: 0 };
  st.ck = (ok, n, d) => { console.log((ok ? '✔ ' : '✘ ') + n + (d ? '  (' + d + ')' : '')); if (ok) st.pass++; else st.fail++; };
  return st;
}
// Kalem (CDP): basınçlı fare olayı
const penOf = cdp => (type, x, y, down) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: (down || type === 'mouseReleased') ? 'left' : 'none', buttons: down ? 1 : 0, clickCount: 1, pointerType: 'pen', force: down ? .5 : 0 });
const touchOf = cdp => (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i, radiusX: 5, radiusY: 5 })) });
module.exports = { setRoot, ROOT, PDFJS, ORIGIN, CDN, OUT, serve, open, openApp, importPDF, checker, penOf, touchOf };

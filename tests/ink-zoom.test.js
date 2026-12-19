/* Efnotes — yakınlaştırmada kalem yazısı testleri (Playwright, gerçek tarayıcı).
   Çalıştırma: npm run test:ink
   PDF.js internetten değil node_modules/pdfjs-dist'ten verilir (PDFJS_DIR ile başka klasör gösterilebilir).

   Denetlenenler:
   1) Kalem kalkınca çizgi kalınlaşmaz (basınç neredeyse sabitken de yazarken görünen kalınlık korunur).
   2) Sayfa kaydırıldıktan hemen sonra yazılan çizgi bulanık başlamaz ve keskin katman gelince değişmez/kaymaz.
   3) Eski notlar (pv işareti olmayan çizgiler) eskisi gibi çizilir.
   4) Yakınlaştırma animasyonu sürerken kalem değince animasyon bitiş konumuna atlar (sayfa altından kaymaz). */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PDFJS = process.env.PDFJS_DIR || path.join(ROOT, 'node_modules', 'pdfjs-dist', 'build');
const ORIGIN = 'http://efnotes.test';
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.css': 'text/css' };

let failed = 0;
const check = (ok, name, detail) => { console.log(`${ok ? '✔' : '✘'} ${name}${detail ? '  (' + detail + ')' : ''}`); if (!ok) failed++; };

async function serve(ctx) {
  // HD (keskin katman) yolunu sınar: karo artık varsayılan, test kendisi seçmedikçe HD (EFNOTES_KARO=1 ile karo); bkz. tests/lib/harness.js
  await ctx.addInitScript(k => { try { if (localStorage.getItem('efnotes-karo') == null) localStorage.setItem('efnotes-karo', k); } catch (_) {} }, process.env.EFNOTES_KARO === '1' ? '1' : '0');
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    let file = null;
    if (u.href.startsWith(CDN)) file = path.join(PDFJS, path.basename(u.pathname));
    else if (u.origin === ORIGIN) file = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!file || !file.startsWith(ROOT) && !file.startsWith(PDFJS) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
}

// Ekran görüntüsündeki koyu (mürekkep) pikselleri ölçer: sayı, ağırlık merkezi, ortalama dikey kalınlık, yumuşak kenar oranı
async function measure(page, png) {
  return page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0, sx = 0, sy = 0, soft = 0; const cols = new Map(), dark = new Uint8Array(c.width * c.height);
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
      const k = (y * c.width + i) * 4, l = (d[k] + d[k + 1] + d[k + 2]) / 3;
      if (l < 90) { n++; sx += i; sy += y; cols.set(i, (cols.get(i) || 0) + 1); dark[y * c.width + i] = 1; } else if (l < 200) soft++;
    }
    return { n, cx: sx / n, cy: sy / n, thick: [...cols.values()].reduce((a, b) => a + b, 0) / cols.size, soft: soft / Math.max(1, n), dark: Array.from(dark) };
  }, png.toString('base64'));
}
const diffRatio = (a, b) => { let x = 0; for (let i = 0; i < a.dark.length; i++) if (a.dark[i] !== b.dark[i]) x++; return x / Math.max(1, a.n); };

async function openApp(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, hasTouch: true });
  await serve(ctx);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ORIGIN + '/index.html');
  await page.waitForFunction(() => typeof openPDF === 'function');
  await page.evaluate(async () => { const b = await (await fetch('ajanda.pdf')).blob(); await openPDF(new File([b], 'a.pdf', { type: 'application/pdf' })); current = 2; await spread(); });
  // açılışta gelen kütüphane ekranı kapatılır (kalem olayları deftere ulaşsın)
  await page.evaluate(() => { try { window.ajandaLib.close(); } catch (_) {} });
  await page.waitForFunction(() => !document.body.classList.contains('aj-lib-open'));
  await page.waitForTimeout(1200);
  const cdp = await ctx.newCDPSession(page);
  const pen = (type, x, y, force) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
  return { ctx, page, pen, errors };
}
async function zoomTo(page, Z) {
  await page.evaluate(Z => { captureBaseRect(); zoom = Z; const r = pages[0].getBoundingClientRect(); panX = -r.width * (Z - 1) * 0.3; panY = -r.height * (Z - 1) * 0.3; applyTransform(); scheduleTileRender(0); }, Z);
  await page.waitForFunction(() => !!hdState, null, { timeout: 15000 });
  await page.waitForTimeout(300);
}
// Dalgalı bir çizgi çizer; isteğe bağlı olarak kalem kalkmadan önceki görüntüyü döndürür
async function stroke(page, pen, { x0 = 500, y0 = 400, pr = 0.25, varying = false, beforeUp = null } = {}) {
  await pen('mousePressed', x0, y0, pr);
  for (let i = 1; i <= 40; i++) await pen('mouseMoved', x0 + i * 6, y0 + Math.sin(i / 4) * 25, varying ? pr + 0.3 * Math.sin(i / 6) : pr);
  const mid = beforeUp ? await beforeUp() : null;
  await pen('mouseReleased', x0 + 240, y0, 0);
  return mid;
}
const CLIP = { x: 470, y: 350, width: 300, height: 100 };

(async () => {
  if (!fs.existsSync(path.join(PDFJS, 'pdf.min.js'))) { console.error('PDF.js bulunamadı: ' + PDFJS + ' (npm install çalıştır ya da PDFJS_DIR ver)'); process.exit(2); }
  const browser = await chromium.launch();
  try {
    // 1) Keskin katman hazırken: kalem kalkınca kalınlık değişmemeli
    {
      const { ctx, page, pen, errors } = await openApp(browser);
      await zoomTo(page, 3);
      const mid = await stroke(page, pen, { pr: 0.25, beforeUp: () => page.screenshot({ clip: CLIP }) });
      await page.waitForTimeout(80);
      const a = await measure(page, mid), b = await measure(page, await page.screenshot({ clip: CLIP }));
      check(Math.abs(b.thick / a.thick - 1) < 0.08, 'Kalem kalkınca çizgi kalınlaşmıyor', `yazarken ${a.thick.toFixed(1)}px, sonra ${b.thick.toFixed(1)}px`);
      check(!errors.length, 'Sayfa hatası yok (1)', errors[0]);
      await ctx.close();
    }
    // 2) Kaydırmadan hemen sonra yazı: ilk görüntü ile keskin katman sonrası aynı olmalı
    for (const Z of [3, 6]) {
      const { ctx, page, pen, errors } = await openApp(browser);
      await zoomTo(page, Z);
      await page.evaluate(() => { panX -= 30; applyTransform(); });
      await page.waitForTimeout(60);
      const path0 = await page.evaluate(() => !hdInkOK());
      await stroke(page, pen, { pr: 0.4, varying: true });
      await page.waitForTimeout(50);
      const early = await measure(page, await page.screenshot({ clip: CLIP }));
      await page.waitForFunction(() => !!hdState && !hdCanvas.style.transform && !scrState, null, { timeout: 15000 });
      await page.waitForTimeout(150);
      const late = await measure(page, await page.screenshot({ clip: CLIP }));
      check(path0, `×${Z}: test gerçekten keskin katman hazır değilken yazıyor`);
      check(Math.abs(late.n / early.n - 1) < 0.04, `×${Z}: çizgi sonradan kalınlaşmıyor/incelmiyor`, `${early.n} → ${late.n} piksel`);
      check(Math.hypot(late.cx - early.cx, late.cy - early.cy) < 0.6, `×${Z}: çizgi sonradan kaymıyor`, `fark ${Math.hypot(late.cx - early.cx, late.cy - early.cy).toFixed(2)}px`);
      check(diffRatio(early, late) < 0.05, `×${Z}: keskin katman gelince görüntü aynı`, `farklı piksel %${(diffRatio(early, late) * 100).toFixed(1)}`);
      check(early.soft < 0.6, `×${Z}: çizgi baştan keskin (bulanık değil)`, `yumuşak kenar oranı ${early.soft.toFixed(2)}`);
      const saved = await page.evaluate(() => { const l = strokes[current] || []; return l.length && l[l.length - 1].pv === 1; });
      check(saved, `×${Z}: çizgi kaydediliyor (pv işaretiyle)`);
      check(!errors.length, `Sayfa hatası yok (×${Z})`, errors[0]);
      await ctx.close();
    }
    // 3) Eski notlar değişmez: pv'siz çizgi tam kalınlıkta, pv'li çizgi basınçlı kalınlıkta çizilir
    {
      const { ctx, page } = await openApp(browser);
      const r = await page.evaluate(() => {
        const mk = pv => { const st = { color: '#000', width: 10, opacity: 1, tip: 'round', ps: 0.85, points: Array.from({ length: 30 }, (_, i) => ({ x: 0.1 + i * 0.02, y: 0.5, pr: 0.25 })) }; if (pv) st.pv = 1; return st; };
        const ink = st => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'); paintStrokes(x, [st], 200, 100); const d = x.getImageData(0, 0, 200, 100).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; return n; };
        return { old: ink(mk(false)), neu: ink(mk(true)) };
      });
      check(r.old > r.neu * 1.25, 'Eski notlar eskisi gibi (pv yoksa tam kalınlık)', `eski ${r.old}, yeni ${r.neu} piksel`);
      await ctx.close();
    }
    // 4) Yakınlaştırma animasyonu sürerken kalem değerse animasyon hemen biter
    {
      const { ctx, page, pen } = await openApp(browser);
      await page.evaluate(() => { captureBaseRect(); animateZoomTo(3, 600, 400); });
      await page.waitForTimeout(40);
      const before = await page.evaluate(() => ({ running: !!settleRaf, zoom }));
      await pen('mousePressed', 520, 420, 0.4);
      const after = await page.evaluate(() => ({ running: !!settleRaf, zoom }));
      await pen('mouseReleased', 520, 420, 0);
      check(before.running && before.zoom < 3, 'Animasyon kalem değmeden önce sürüyordu', 'zoom ' + before.zoom.toFixed(2));
      check(!after.running && Math.abs(after.zoom - 3) < 1e-6, 'Kalem değince animasyon bitiş konumuna atladı', 'zoom ' + after.zoom.toFixed(2));
      await ctx.close();
    }
  } finally { await browser.close(); }
  console.log(failed ? `\n${failed} denetim başarısız` : '\nTüm denetimler geçti');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

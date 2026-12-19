/* Ani kapanma ve kurtarma: tarayıcı SIGKILL ile öldürülür (pagehide/visibilitychange çalışmaz), aynı kalıcı profil yeniden açılır;
   açılan yazılar öldürme anında bellekte olanla birebir aynı olmalı. Yoğun sayfada (3000 çizgi) silme dahil.
   Masaüstü Chromium testi; gerçek Android süreç sonlandırması değildir. */
const fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
const H = require('./lib/harness'), D = require('./lib/dense');
const { chromium } = require('playwright');
const VAR = 'mevcut', ONLY = process.env.ONLY || '';
const KEEP = ['yazma ×3, hemen öldür', 'PENCERE: yoğun sayfada silme, kalem kalkar kalkmaz öldür', 'kayıt sürerken yeni yazma, 100 ms sonra öldür', 'kayıt sürerken silme + undo, 100 ms sonra öldür', 'arka plana alma + hemen öldür (yoğun sayfada silme)', 'kurtarma zinciri: yazma → öldür → aç → yazma → öldür → aç'];
const LIGHT = +(process.env.LIGHT || 300), DENSE = +(process.env.DENSE || 3000);
const BASE = path.join(os.tmpdir(), 'efnotes-crash-test'), TPL = BASE + `/tpl-${LIGHT}-${DENSE}`;
const SF_SRC = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch(dir) {
  for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) try { fs.unlinkSync(path.join(dir, f)); } catch (_) {}
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: true });
  await H.serve(ctx); const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(H.ORIGIN + '/index.html'); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
async function openDoc(p) {
  await p.evaluate(() => { const c = document.querySelector('#ajLib .card[data-doc] .cover'); if (c && c.offsetParent) c.click(); });
  await p.waitForFunction(() => typeof pdf !== 'undefined' && pdf && pdf.numPages > 1, null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  await p.evaluate(async () => { resetZoom(); current = 8; await spread(); }); await p.waitForTimeout(1500);
}
function kill(dir) {
  const pids = []; for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cl = ''; try { cl = fs.readFileSync('/proc/' + d + '/cmdline', 'utf8'); } catch (_) { continue; } if (cl.includes(dir)) pids.push(+d); }
  for (const pid of pids) try { process.kill(pid, 'SIGKILL'); } catch (_) {}
  return pids.length;
}
const snapshot = p => p.evaluate(() => { const o = {}; for (const k in strokes) if (Array.isArray(strokes[k])) o[k] = strokes[k].filter(s => !s.cut).length; return { json: inkJSON(), counts: o }; });

async function makeTemplate() {
  if (fs.existsSync(TPL + '/.hazir')) return;
  fs.rmSync(TPL, { recursive: true, force: true }); fs.mkdirSync(TPL, { recursive: true });
  const { ctx, p } = await launch(TPL);
  await H.importPDF(p); await D.fill(p, { 8: LIGHT, 9: DENSE }, { np: 35, mixed: true });
  await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(1000);
  await p.reload(); await p.waitForFunction(() => typeof openPDF === 'function' && window.ajandaLib); await p.waitForTimeout(1500); await openDoc(p);
  const c = await p.evaluate(() => [strokes[8].length, strokes[9].length]); if (c[0] !== LIGHT || c[1] !== DENSE) throw new Error('şablon verisi eksik ' + c);
  await p.evaluate(() => window.ajandaInkFlush && window.ajandaInkFlush()); await p.waitForTimeout(500);
  await ctx.close(); fs.writeFileSync(TPL + '/.hazir', '1');
}

// ---- eylemler (sayfa 8 = az çizgili sol sayfa, sayfa 9 = yoğun sağ sayfa)
async function rectOf(p, i) { return p.evaluate(i => { const r = pages[i].getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, i); }
async function stroke(T, i, fx, fy, n = 12) {
  const [l, t, w, h] = await rectOf(T.p, i), x0 = l + w * fx, y0 = t + h * fy, pen = T.pen;
  await pen('mouseMoved', x0, y0, false); await pen('mousePressed', x0, y0, true);
  for (let s = 1; s <= n; s++) await pen('mouseMoved', x0 + s * 8, y0 + Math.sin(s) * 10, true);
  await pen('mouseReleased', x0 + n * 8, y0, false);
}
const write = (T, i, k = 0) => stroke(T, i, .3 + .05 * k, .3 + .06 * k);
async function erase(T, i, k = 0) { await T.p.evaluate(() => { tool = 'eraser'; }); await stroke(T, i, .2 + .07 * k, .5, 30); await T.p.evaluate(() => { tool = 'pen'; }); }
const undo = T => T.p.evaluate(() => undoLastStroke());
const lasso = (T, n) => T.p.evaluate(n => { const a = strokes[n], L = a.filter(s => !s.cut && s.points && s.points.length).slice(0, 40); for (const st of L) for (const q of st.points) q.y += .01; window.ajandaStrokeTouched(L); redrawHistoryPage(n); save(); }, n);
const hide = T => T.p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
const quiet = T => T.p.waitForFunction(() => !saveTimer && !(window.SF && SF.pending()), null, { timeout: 30000, polling: 20 });
const jobOrTimer = T => T.p.waitForFunction(() => window.SF ? SF.pending() || (!saveTimer && SF.st.safeSync > (window.__ss0 || 0)) : !saveTimer, null, { timeout: 30000, polling: 2 });
async function afterCommit(T) { // asıl kayıt yazıldığı an (IndexedDB yazması henüz sürüyor olabilir)
  await T.p.waitForFunction(() => !saveTimer && !(window.SF && SF.pending()), null, { timeout: 30000, polling: 2 });
}

const SC = [
  ['yazma ×3, hemen öldür', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); }],
  ['yazma ×3, 100 ms sonra öldür', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); await sleep(100); }],
  ['yazma ×3, kayıt sürerken öldür', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); await jobOrTimer(T); }],
  ['yazma ×3, asıl kayıt yazılır yazılmaz öldür', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); await afterCommit(T); }],
  ['yoğun sayfaya yazma, 100 ms sonra öldür', async T => { await write(T, 1, 0); await write(T, 1, 1); await sleep(100); }],
  ['az çizgili sayfada silme, 100 ms sonra öldür', async T => { await erase(T, 0); await sleep(100); }],
  ['az çizgili sayfada silme, kayıt sürerken öldür', async T => { await erase(T, 0); await jobOrTimer(T); }],
  ['PENCERE: yoğun sayfada silme, kalem kalkar kalkmaz öldür', async T => { await erase(T, 1); }],
  ['PENCERE: yoğun sayfada silme, taşma anında öldür', async T => { await T.p.evaluate(() => { window.__brk = 0; const o = window.jFlushSoon; window.jFlushSoon = function () { window.__brk = performance.now(); return o.apply(this, arguments); }; }); await erase(T, 1); await T.p.waitForFunction(() => window.__brk > 0, null, { timeout: 10000, polling: 1 }); }],
  ['yoğun sayfada silme (günlük taşar), 100 ms sonra öldür', async T => { await erase(T, 1); await sleep(100); }],
  ['yoğun sayfada silme (günlük taşar), 600 ms sonra öldür', async T => { await erase(T, 1); await sleep(600); }],
  ['yoğun sayfada silme, kayıt yazılır yazılmaz öldür', async T => { await erase(T, 1); await afterCommit(T); }],
  ['yazma + undo, 100 ms sonra öldür', async T => { await write(T, 0, 0); await write(T, 0, 1); await undo(T); await sleep(100); }],
  ['yazma + undo, kayıt sürerken öldür', async T => { await write(T, 0, 0); await write(T, 0, 1); await undo(T); await jobOrTimer(T); }],
  ['kement (az çizgili), kayıt sürerken öldür', async T => { await lasso(T, 8); await jobOrTimer(T); }],
  ['kayıt sürerken yeni yazma, 100 ms sonra öldür', async T => { await write(T, 0, 0); await jobOrTimer(T); await write(T, 0, 2); await sleep(100); }],
  ['kayıt sürerken silme + undo, 100 ms sonra öldür', async T => { await write(T, 0, 0); await jobOrTimer(T); await erase(T, 0, 1); await undo(T); await sleep(100); }],
  ['kayıt sürerken yoğun sayfada silme, 100 ms sonra öldür', async T => { await write(T, 0, 0); await jobOrTimer(T); await erase(T, 1, 2); await sleep(100); }],
  ['eşzamanlı istekler: save ×20 + ajandaFlushSave + yazma, sonra öldür', async T => {
    await write(T, 0, 0); await jobOrTimer(T);
    await T.p.evaluate(() => { for (let i = 0; i < 20; i++) save(); window.ajandaFlushSave(); save(); });
    await write(T, 0, 3); await T.p.evaluate(() => { save(); flushSave(); save(); }); await write(T, 1, 3); await sleep(150); }],
  ['arka plana alma + hemen öldür (yazma sonrası)', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); await hide(T); }],
  ['arka plana alma + hemen öldür (kayıt sürerken)', async T => { for (let k = 0; k < 3; k++) await write(T, 0, k); await jobOrTimer(T); await hide(T); }],
  ['arka plana alma + hemen öldür (yoğun sayfada silme)', async T => { await erase(T, 1); await hide(T); }],
  ['arka plana alma + 50 ms sonra öldür (yoğun silme + yazma)', async T => { await erase(T, 1); await write(T, 0, 1); await hide(T); await sleep(50); }],
  ['kontrol: yazma + silme, sessizlikte normal kapanış', async T => { await write(T, 0, 0); await erase(T, 1); await quiet(T); await sleep(1500); }, 'temiz'],
  ['kurtarma zinciri: yazma → öldür → aç → yazma → öldür → aç', null, 'zincir'],
];

async function prep(dir) {
  fs.rmSync(dir, { recursive: true, force: true }); execSync(`cp -a ${TPL} ${dir}`);
  const T = await launch(dir); await openDoc(T.p);
  await T.p.waitForFunction(() => typeof jr !== 'undefined' && jr && window.ajandaInkJournal && window.ajandaInkJournal.on(), null, { timeout: 20000 });
  if (VAR === 'parcali') await T.p.evaluate(([src, sl]) => { window.__SFSLICE = sl; (0, eval)(src); }, [SF_SRC, +(process.env.SFSLICE || 0.05)]);
  const cdp = await T.ctx.newCDPSession(T.p); T.pen = H.penOf(cdp); await sleep(500);
  T.base = await snapshot(T.p); return T;
}
async function reopen(dir) { const T = await launch(dir); await openDoc(T.p); await sleep(1500); const s = await snapshot(T.p); const rec = await T.p.evaluate(() => !!window.__ajRecovered); return { T, s, rec }; }

(async () => {
  fs.mkdirSync(BASE, { recursive: true }); await makeTemplate();
  const results = [];
  for (const [name, fn, mode] of SC) {
    if (!KEEP.includes(name) || (ONLY && !name.includes(ONLY))) continue;
    const dir = `${BASE}/run-${VAR}-${DENSE}`;
    try {
      const T = await prep(dir);
      let want, got, rec, extra = '';
      if (mode === 'zincir') {
        for (let k = 0; k < 3; k++) await write(T, 0, k); await sleep(100); const w1 = await snapshot(T.p); kill(dir); await sleep(500);
        let o = await reopen(dir); const ok1 = o.s.json === w1.json; if (VAR === 'parcali') await o.T.p.evaluate(src => (0, eval)(src), SF_SRC);
        o.T.pen = H.penOf(await o.T.ctx.newCDPSession(o.T.p)); await erase(o.T, 1); await write(o.T, 0, 4); await sleep(100);
        want = await snapshot(o.T.p); kill(dir); await sleep(500);
        o = await reopen(dir); got = o.s; rec = o.rec; extra = '1. açılış ' + (ok1 ? 'tam' : 'EKSİK'); await o.T.ctx.close();
      } else {
        await T.p.evaluate(() => { window.__ss0 = window.SF ? (SF.st.safeSync || 0) : 0; });
        await fn(T); want = await snapshot(T.p);
        extra = await T.p.evaluate(() => { const g = jr && jr.segs[jr.segs.length - 1]; return 'öldürme anı: günlük ' + (g && g.broken ? 'TAŞMIŞ' : 'sağlam') + ', bekleyen kayıt ' + (saveTimer ? 'var' : 'yok') + (window.SF ? ', parçalı iş ' + (SF.pending() ? 'sürüyor' : 'yok') + ', güvenli eşzamanlı ' + (SF.st.safeSync || 0) + ', parçalı yazma ' + SF.st.commits : ''); });
        if (mode === 'temiz') await T.ctx.close(); else kill(dir);
        await sleep(500);
        const o = await reopen(dir); got = o.s; rec = o.rec; await o.T.ctx.close();
      }
      const changed = want.json !== T.base.json, ok = got.json === want.json, sameAsBase = got.json === T.base.json;
      const r = { name, ok, changed, kurtarma: rec, beklenen: want.counts, acilan: got.counts, not: (ok ? '' : sameAsBase ? 'SON DEĞİŞİKLİKLER KAYIP (ilk hâl açıldı); ' : 'FARKLI ARA HÂL; ') + extra };
      results.push(r); console.log((ok ? '✔ ' : '✘ ') + name.padEnd(62), JSON.stringify({ kurtarma: rec, beklenen: want.counts, acilan: got.counts, degisti: changed, not: r.not }));
    } catch (e) { results.push({ name, hata: String(e).slice(0, 200) }); console.log('✘ ' + name + '  (hata: ' + String(e).slice(0, 160) + ')'); kill(dir); }
  }
  const bad = results.filter(r => !r.ok).length; console.log((bad ? 'FAIL' : 'OK') + ' ani kapanma: tam ' + (results.length - bad) + ' / ' + results.length); fs.rmSync(BASE, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

/* Efnotes: "Bugün"e git — ajandadaki tarihli sayfaları PDF metninden bulur, bugünün sayfasını açar. */
(function () {
  'use strict';
  // Metin PDF'ten çıkarılırken Türkçe harfler bozulabilir (ı, ş, ğ…): ASCII'ye indirilir, ay/gün adları ön ekle tanınır.
  const MONTH_PRE = [['oca', 1], ['sub', 2], ['uba', 2], ['mar', 3], ['nis', 4], ['may', 5], ['haz', 6], ['tem', 7], ['agu', 8], ['aus', 8], ['eyl', 9], ['eki', 10], ['kas', 11], ['ara', 12],
    ['jan', 1], ['feb', 2], ['apr', 4], ['jun', 6], ['jul', 7], ['aug', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]];
  function monthOf(w) { if (!w || w.length < 3 || /\d/.test(w)) return 0; for (const [p, m] of MONTH_PRE) if (w.startsWith(p)) return m; return 0; }
  function wdOf(w) {
    if (!w || w.length < 3 || /\d/.test(w)) return -1;
    if (w.startsWith('pazart')) return 1; if (w.startsWith('pazar')) return 0;
    if (w.startsWith('cumart')) return 6; if (w === 'cuma') return 5;
    if (w === 'sal' || w === 'sali' || w === 'salı') return 2;
    if (w.startsWith('cars') || w.startsWith('arsam') || w.startsWith('carsa') || w === 'carsamba') return 3;
    if (w.startsWith('pers') || w.startsWith('perem') || w.startsWith('persem')) return 4;
    const en = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(w); return en;
  }
  const MONTH_NAMES = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);

  function tokenize(text) {
    const tr = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
    let t = String(text).toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => tr[c]).normalize('NFKD').replace(/[̀-ͯ]/g, '');
    t = t.replace(/[^a-z0-9\s.,:;\/\-()|]/g, ''); // tanınmayan harfler kelimeyi bölmeden atılır
    return t.split(/[^a-z0-9]+/).filter(Boolean);
  }

  // Bir sayfanın metninden "5 Pazar … Eylül 2027" gibi gün başlıklarını çıkarır.
  function parseTokens(t) {
    const out = [];
    const near = (i, test, span) => { for (let k = 1; k <= span; k++) { if (i + k < t.length && test(t[i + k])) return t[i + k]; if (i - k >= 0 && test(t[i - k])) return t[i - k]; } return null; };
    const isYear = s => /^20\d\d$/.test(s);
    for (let i = 0; i < t.length; i++) {
      if (!/^\d{1,2}$/.test(t[i])) continue;
      const d = +t[i]; if (d < 1 || d > 31) continue;
      let wd = -1;
      for (let k = 1; k <= 2 && i + k < t.length && wd < 0; k++) wd = wdOf(t[i + k]);
      if (wd < 0 && i > 0) wd = wdOf(t[i - 1]);
      if (wd < 0) continue;
      const mt = near(i, w => monthOf(w) > 0, 8); if (!mt) continue;
      const yt = near(i, isYear, 10);
      out.push({ d, m: monthOf(mt), y: yt ? +yt : null, wd });
    }
    return out;
  }

  // Aylık takvim sayfası: "Aralık 2026" başlığı + çok sayıda gün numarası
  function monthPage(t) {
    let hit = null;
    for (let i = 0; i < t.length && !hit; i++) { const m = monthOf(t[i]); if (m) for (let k = 1; k <= 2; k++) if (/^20\d\d$/.test(t[i + k] || '')) { hit = { m, y: +t[i + k] }; break; } }
    if (!hit) return null;
    const nums = new Set(t.filter(x => /^\d{1,2}$/.test(x) && +x >= 1 && +x <= 31));
    return nums.size >= 20 ? hit : null;
  }

  const cacheKey = () => { let id = 'default'; try { id = localStorage.getItem('ajanda-active-doc') || 'default'; } catch (_) {} return 'ajanda-dates-v3:' + id + ':' + (typeof pdf !== 'undefined' && pdf ? pdf.numPages : 0); };
  let building = null;

  async function buildIndex(onProgress) {
    const key = cacheKey();
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.map) return c.map; } catch (_) {}
    const doc = pdf, n = doc.numPages, raw = [], years = {}, monthRaw = [];
    for (let p = 1; p <= n; p++) {
      if (doc !== pdf) return {};
      let toks = [];
      try { const pg = await doc.getPage(p); if (pg && pg.getTextContent) { const tc = await pg.getTextContent(); toks = tokenize(tc.items.map(x => x.str).join(' ')); } } catch (_) {}
      const cands = parseTokens(toks);
      for (const c of cands) { raw.push([c, p]); if (c.y) years[c.y] = (years[c.y] || 0) + 1; }
      if (!cands.length) { const mp = monthPage(toks); if (mp) monthRaw.push([mp, p]); }
      if (p % 8 === 0) { if (onProgress) onProgress(p, n); await new Promise(r => setTimeout(r, 0)); }
    }
    const common = +Object.keys(years).sort((a, b) => years[b] - years[a])[0] || null;
    const map = {};
    const ys = Object.keys(years).map(Number);
    for (const [c, p] of raw) {
      // Yıl yazılı değilse ya da gün adıyla tutmuyorsa: ajandadaki yıllardan gün adı tutan seçilir (ör. Aralık 2026 sayfaları).
      const tries = [c.y, common, ...ys, common && common - 1, common && common + 1].filter((v, i, a) => v && a.indexOf(v) === i);
      const y = tries.find(y => { const dt = new Date(y, c.m - 1, c.d); return dt.getMonth() === c.m - 1 && dt.getDay() === c.wd; });
      if (!y) continue;
      const k = iso(y, c.m, c.d); if (!(k in map)) map[k] = p;
    }
    for (const [mp, p] of monthRaw) { const k = mp.y + '-' + pad(mp.m); if (!(k in map)) map[k] = p; }
    try { localStorage.setItem(key, JSON.stringify({ map, t: Date.now() })); } catch (_) {}
    return map;
  }

  let toastEl = null, toastT = 0;
  function toast(msg, ms) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.style.cssText = 'position:fixed;left:50%;bottom:calc(64px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483600;background:#1d2033;color:#fff;padding:10px 18px;border-radius:99px;font:14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:90vw;text-align:center;pointer-events:none'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.style.display = 'none'; }, ms || 3000);
  }
  const human = k => { const [y, m, d] = k.split('-').map(Number); return d + ' ' + MONTH_NAMES[m] + ' ' + y; };

  // Uygulamanın kendi ajandası / günlüğü: bugünün sayfası sayfa düzeninden bulunur (PDF metni yok)
  async function goTodayPlanner(map) {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), py = map.planner && map.planner.y;
    let i = map.pages.findIndex(q => q.k === 'pl' && ((q.v === 'day' && py === y) || (q.v === 'jday' && (q.y == null ? py : q.y) === y)) && q.m === m && q.d === d);
    let note = '';
    if (i < 0) {
      const days = map.pages.map((q, k) => [q, k]).filter(([q]) => q.k === 'pl' && (q.v === 'day' || q.v === 'jday'));
      if (!days.length) { toast('Bu defterde tarihli sayfa yok.', 3000); return; }
      const key = ([q]) => ((q.y != null ? q.y : py) * 400 + q.m * 32 + q.d), t = y * 400 + m * 32 + d;
      const after = days.find(x => key(x) > t); i = (after || days[days.length - 1])[1];
      note = 'Bugün bu ajandada yok, en yakın gün açıldı';
    }
    if (window.ajandaGoToPage) await window.ajandaGoToPage(i + 1);
    toast(note || 'Bugün: ' + d + ' ' + MONTH_NAMES[m + 1], note ? 3500 : 1800);
  }
  async function goToday() {
    if (typeof pdf === 'undefined' || !pdf) return;
    const pm = window.ajandaPageMap;
    if (pm && pm.planner && Array.isArray(pm.pages)) return goTodayPlanner(pm);
    if (building) return;
    const slow = setTimeout(() => toast('Ajandada tarihler aranıyor…', 60000), 350);
    let map;
    try { building = buildIndex((p, n) => toast('Ajandada tarihler aranıyor… %' + Math.round(p / n * 100), 60000)); map = await building; }
    finally { building = null; clearTimeout(slow); }
    const keys = Object.keys(map).filter(x => x.length === 10).sort();
    if (!keys.length && !Object.keys(map).length) { toast('Bu defterde tarihli sayfa bulunamadı.', 3500); return; }
    const now = new Date(), today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
    let k = today, note = '';
    if (!(today in map)) {
      // Bugünün sayfası okunamadıysa ama önceki ve sonraki gün arka arkaya bulunduysa arası bugündür.
      const dd = (n) => { const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return iso(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
      const a = map[dd(-1)], b = map[dd(1)];
      if (a && b && b - a === 2) map[today] = a + 1;
    }
    const ym = today.slice(0, 7);
    if (!(today in map) && ym in map) {
      if (window.ajandaGoToPage) await window.ajandaGoToPage(map[ym]);
      toast(MONTH_NAMES[now.getMonth() + 1] + ' ' + now.getFullYear() + ' sayfası açıldı', 2200); return;
    }
    if (!(today in map)) {
      // Ajanda başka bir yıla aitse (ör. 2027) aynı gün ve ay açılır.
      const md = today.slice(4), y0 = now.getFullYear();
      const same = keys.filter(x => x.slice(4) === md).sort((a, b) => Math.abs(+a.slice(0, 4) - y0) - Math.abs(+b.slice(0, 4) - y0))[0];
      if (same) { k = same; note = 'Ajanda ' + same.slice(0, 4) + ' yılına ait: ' + human(same) + ' açıldı'; }
      else {
        const after = keys.find(x => x > today);
        k = after || keys[keys.length - 1];
        note = 'Bugün bu ajandada yok. En yakın gün açıldı: ' + human(k);
      }
    }
    if (window.ajandaGoToPage) await window.ajandaGoToPage(map[k]);
    toast(note || 'Bugün: ' + human(k), note ? 4000 : 1800);
  }
  window.ajandaToday = goToday;
  window.ajandaTodayParse = parseTokens; window.ajandaTodayTok = tokenize;

})();

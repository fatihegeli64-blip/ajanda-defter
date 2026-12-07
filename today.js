/* Efnotes: "Bugün"e git — ajandadaki tarihli sayfaları PDF metninden bulur, bugünün sayfasını açar. */
(function () {
  'use strict';
  const MONTHS = { ocak: 1, 'şubat': 2, subat: 2, mart: 3, nisan: 4, 'mayıs': 5, mayis: 5, haziran: 6, temmuz: 7, 'ağustos': 8, agustos: 8, 'eylül': 9, eylul: 9, ekim: 10, 'kasım': 11, kasim: 11, 'aralık': 12, aralik: 12,
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const WD = { pazar: 0, pazartesi: 1, 'salı': 2, sali: 2, 'çarşamba': 3, carsamba: 3, 'perşembe': 4, persembe: 4, cuma: 5, cumartesi: 6,
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const MONTH_NAMES = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);

  function tokenize(text) {
    return String(text).toLocaleLowerCase('tr').split(/[^0-9a-zçğıöşüâîû]+/i).filter(Boolean);
  }

  // Bir sayfanın metninden "5 Pazar … Eylül 2027" gibi gün başlıklarını çıkarır.
  function parseTokens(t) {
    const out = [];
    const near = (i, test, span) => { for (let k = 1; k <= span; k++) { if (i + k < t.length && test(t[i + k])) return t[i + k]; if (i - k >= 0 && test(t[i - k])) return t[i - k]; } return null; };
    const isYear = s => /^20\d\d$/.test(s);
    for (let i = 0; i < t.length; i++) {
      if (!/^\d{1,2}$/.test(t[i])) continue;
      const d = +t[i]; if (d < 1 || d > 31) continue;
      let wd = null;
      for (let k = 1; k <= 2 && i + k < t.length; k++) if (t[i + k] in WD) { wd = WD[t[i + k]]; break; }
      if (wd === null && i > 0 && t[i - 1] in WD) wd = WD[t[i - 1]];
      if (wd === null) continue;
      const mt = near(i, s => s in MONTHS, 8); if (!mt) continue;
      const yt = near(i, isYear, 10);
      out.push({ d, m: MONTHS[mt], y: yt ? +yt : null, wd });
    }
    return out;
  }

  const cacheKey = () => { let id = 'default'; try { id = localStorage.getItem('ajanda-active-doc') || 'default'; } catch (_) {} return 'ajanda-dates-v1:' + id + ':' + (typeof pdf !== 'undefined' && pdf ? pdf.numPages : 0); };
  let building = null;

  async function buildIndex(onProgress) {
    const key = cacheKey();
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.map) return c.map; } catch (_) {}
    const doc = pdf, n = doc.numPages, raw = [], years = {};
    for (let p = 1; p <= n; p++) {
      if (doc !== pdf) return {};
      let toks = [];
      try { const pg = await doc.getPage(p); if (pg && pg.getTextContent) { const tc = await pg.getTextContent(); toks = tokenize(tc.items.map(x => x.str).join(' ')); } } catch (_) {}
      for (const c of parseTokens(toks)) { raw.push([c, p]); if (c.y) years[c.y] = (years[c.y] || 0) + 1; }
      if (p % 8 === 0) { if (onProgress) onProgress(p, n); await new Promise(r => setTimeout(r, 0)); }
    }
    const common = +Object.keys(years).sort((a, b) => years[b] - years[a])[0] || null;
    const map = {};
    for (const [c, p] of raw) {
      const y = c.y || common; if (!y) continue;
      const dt = new Date(y, c.m - 1, c.d);
      if (dt.getMonth() !== c.m - 1 || dt.getDay() !== c.wd) continue; // gün adı tutmuyorsa yanlış eşleşmedir
      const k = iso(y, c.m, c.d); if (!(k in map)) map[k] = p;
    }
    try { localStorage.setItem(key, JSON.stringify({ map, t: Date.now() })); } catch (_) {}
    return map;
  }

  let toastEl = null, toastT = 0;
  function toast(msg, ms) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.style.cssText = 'position:fixed;left:50%;bottom:calc(64px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483600;background:#1d2033;color:#fff;padding:10px 18px;border-radius:99px;font:14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:90vw;text-align:center;pointer-events:none'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.style.display = 'none'; }, ms || 3000);
  }
  const human = k => { const [y, m, d] = k.split('-').map(Number); return d + ' ' + MONTH_NAMES[m] + ' ' + y; };

  async function goToday() {
    if (typeof pdf === 'undefined' || !pdf) return;
    if (building) return;
    const slow = setTimeout(() => toast('Ajandada tarihler aranıyor…', 60000), 350);
    let map;
    try { building = buildIndex((p, n) => toast('Ajandada tarihler aranıyor… %' + Math.round(p / n * 100), 60000)); map = await building; }
    finally { building = null; clearTimeout(slow); }
    const keys = Object.keys(map).sort();
    if (!keys.length) { toast('Bu defterde tarihli sayfa bulunamadı.', 3500); return; }
    const now = new Date(), today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
    let k = today, note = '';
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

  // Sayfa gezinme hapına "Bugün" düğmesi
  function addButton() {
    const pill = document.getElementById('ajNav'); if (!pill || document.getElementById('ajTodayBtn')) return !!pill;
    const b = document.createElement('button'); b.id = 'ajTodayBtn'; b.type = 'button'; b.title = 'Bugüne git'; b.setAttribute('aria-label', 'Bugüne git');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3.5v3M15 3.5v3"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/></svg>';
    b.addEventListener('click', e => { e.stopPropagation(); goToday(); });
    pill.appendChild(b);
    const st = document.createElement('style');
    st.textContent = '#ajNav #ajTodayBtn{order:4;width:34px;height:34px;padding:0;border:0;border-left:1px solid var(--line)!important;border-radius:0 17px 17px 0;margin-left:2px;background:transparent;color:var(--accent);display:grid;place-items:center}#ajNav #ajTodayBtn svg{width:19px;height:19px}#ajNav #ajTodayBtn:active{background:var(--soft)}';
    document.head.appendChild(st);
    return true;
  }
  function init() { if (!addButton()) { let n = 0; const iv = setInterval(() => { if (addButton() || ++n > 40) clearInterval(iv); }, 250); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Efnotes — 1 yıllık ajanda: sayfalar uygulamanın içinde çizilir (internetsiz), sayfalar arası bağlantılar ve dokunmayla dolan takip alanları.
   Sayfa haritasında (ajanda-pagemap-v1) her ajanda sayfası { k:'pl', v:tür, m:ay, d:gün, s:durum } olarak durur; ayarlar map.planner'dadır. */
(() => {
  'use strict';
  const MAPKEY = 'ajanda-pagemap-v1';
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const AYK = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];
  const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const GK = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
  const THEMES = [
    ['Bordo', '#7a2a52', '#c2557f', '#4a1b35'], ['Gece mavisi', '#2f4f86', '#6a8fc9', '#1d3159'], ['Adaçayı', '#4f7d4e', '#9bc49a', '#2f4f2e'],
    ['Bal', '#a3702a', '#e2b46f', '#6b4614'], ['Lavanta', '#5e4590', '#a58bd6', '#3b2a5e'], ['Grafit', '#3d3d45', '#8a8a96', '#1f1f25']
  ];
  const PAPERS = [['Krem', '#fbf8f2'], ['Beyaz', '#ffffff']];
  const MOODS = ['#f9c3d2', '#fde1a8', '#c8e3c0', '#b9d6f0', '#e9c8f0'];
  const MOODN = ['Harika', 'İyi', 'Normal', 'Yorgun', 'Kötü'];
  // Yılın pikselleri: daha belirgin renkler (boş kutucuk beyaz, ince çerçeveli)
  const PIX = ['#e98aa6', '#f2c25e', '#8cc489', '#7fb0e0', '#b68ad8'];
  const BOOKC = ['#f4a7bd', '#9fc9e8', '#c8e3c0', '#f6d58f', '#e9c8f0', '#f7b89a'];
  const W = 480, H = 768;

  const hx = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const rgba = (h, a) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${a})`; };
  const dim = (y, m) => new Date(y, m + 1, 0).getDate();
  const F = (w, s) => `${w} ${s}px Inter, system-ui, -apple-system, sans-serif`;

  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function lines(c, x, y, w, h, gap, col) { c.strokeStyle = col; c.lineWidth = .8; c.beginPath(); for (let yy = y + gap; yy <= y + h - 2; yy += gap) { c.moveTo(x, yy + .5); c.lineTo(x + w, yy + .5); } c.stroke(); }
  function heart(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r * .9); c.bezierCurveTo(x - r * 1.6, y - r * .1, x - r * .7, y - r * 1.3, x, y - r * .35); c.bezierCurveTo(x + r * .7, y - r * 1.3, x + r * 1.6, y - r * .1, x, y + r * .9); c.closePath(); }

  const defYear = () => { const d = new Date(); return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear(); };
  const cfgOf = (map, e) => { const C = Object.assign({ y: defYear(), th: 0, pa: 0, ws: 1, tabs: true, name: '' }, (map && map.planner) || {}); if (!(map && map.planner)) C.tabs = false; if (e && e.y != null && e.v === 'mood') C.y = e.y; if (e && e.th != null) C.th = e.th; return C; };
  const PROMPTS = ['Bugün seni ne gülümsetti?', 'Bugün neyi farklı yapmak isterdin?', 'Bugün kime teşekkür etmek istersin?', 'Bugün öğrendiğin bir şey neydi?', 'Bugün kendinle gurur duyduğun bir an?', 'Bugün seni en çok ne yordu?', 'Yarın için tek bir hedefin ne?', 'Bugün hangi küçük şey iyi geldi?', 'Bugün kimi özledin?', 'Bugün seni ne şaşırttı?',
    'Bugünün rengi olsaydı hangisi olurdu, neden?', 'Bugün ertelediğin bir şey var mı?', 'Bugün bedenin sana ne söyledi?', 'Bugün en çok ne zaman huzurlu hissettin?', 'Bugün aklından çıkmayan düşünce neydi?', 'Bugün birine nasıl iyilik yaptın?', 'Bugün hangi şarkı sana eşlik etti?', 'Bugün seni ne zorladı, nasıl başa çıktın?', 'Bugün hangi anı fotoğraflamak isterdin?', 'Bugün için bir başlık koysan ne olurdu?',
    'Bu hafta neyi bırakmak istiyorsun?', 'Şu an neye ihtiyacın var?', 'Bugün kendine nazik davrandın mı?', 'Bugün güldüğün bir şey neydi?', 'Bugün hangi kararı verdin?', 'Bugün yeni denediğin bir şey oldu mu?', 'Bugün seni ne motive etti?', 'Bugün kendine ne söylemek istersin?', 'Bugün en çok neye zaman ayırdın?', 'Bugün neye minnettarsın?',
    'Bugün hangi kokuyu hatırlıyorsun?', 'Bugün yediğin en güzel şey neydi?', 'Bugün kiminle iyi bir sohbet ettin?', 'Bugün seni ne üzdü?', 'Bugün kendin için ne yaptın?', 'Bugün neyi bitirdin?', 'Bugün aklına gelen bir fikir?', 'Bugün hangi duygu baskındı?', 'Bugün telefonsuz geçen bir an oldu mu?', 'Bugün dışarıda ne gördün?',
    'Bugün neyi daha iyi yapabilirdin?', 'Bugün sana ilham veren biri ya da bir şey?', 'Bugün sabah ilk ne düşündün?', 'Bugün akşam en çok ne istedin?', 'Bugün hangi sözü duydun ve aklında kaldı?', 'Bugün neye hayır dedin?', 'Bugün neye evet dedin?', 'Bugün kendini nasıl ödüllendirdin?', 'Bugün seni sakinleştiren ne oldu?', 'Bugün hangi hedefine bir adım yaklaştın?',
    'Bugün yaşadığın küçük bir mutluluk?', 'Bugün kendinle ilgili fark ettiğin bir şey?', 'Bugün kimi aramak istedin?', 'Bugün neyi affettin?', 'Bugün evde en sevdiğin an?', 'Bugün yorulduğunda ne yaptın?', 'Bugün okuduğun ya da izlediğin bir şey?', 'Bugün hangi alışkanlığını sürdürdün?', 'Bugün dünü nasıl geride bıraktın?', 'Bugün geleceğe dair ne hayal ettin?',
    'Bugün içinden ne geçti ama söylemedin?', 'Bugün seni en çok ne düşündürdü?', 'Bugün hangi anda zaman çabuk geçti?', 'Bugün neyi daha yavaş yapmak isterdin?', 'Bugün çevrende değişen bir şey fark ettin mi?', 'Bugün seni güldüren kişi kimdi?', 'Bugün kendine verdiğin bir söz?', 'Bugün hangi zorluğu aştın?', 'Bugün havayla ilgili ne hissettin?', 'Bugün neyi kutlamak istersin?',
    'Bugün seni rahatsız eden bir şey var mıydı?', 'Bugün iyi ki dediğin bir şey?', 'Bugün kimden bir şey öğrendin?', 'Bugün kendini en enerjik ne zaman hissettin?', 'Bugün neye merak duydun?', 'Bugün hangi planın değişti?', 'Bugün bir sonraki yılın sana ne der?', 'Bugün en sevdiğin kelime neydi?', 'Bugün kendine bir mektup yazsan ilk cümlen?', 'Bugün neyi bırakıp rahatladın?',
    'Bugün sana iyi gelen bir yer?', 'Bugün kimin için endişelendin?', 'Bugün hangi küçük işi halledip sevindin?', 'Bugün ne zaman tamamen anda kaldın?', 'Bugün seni en çok ne heyecanlandırdı?', 'Bugün birine söylemek istediğin güzel bir söz?', 'Bugün kendine sorman gereken soru ne?', 'Bugünü üç kelimeyle anlat.', 'Bugün yarına ne bırakmak istiyorsun?', 'Bugünün en güzel anı neydi?'];
  const FACES = ['😄', '🙂', '😐', '😔', '😢'];
  const find = (map, f) => { const i = map.pages.findIndex(e => e.k === 'pl' && f(e)); return i < 0 ? null : i + 1; };

  /* ---------------------------------------------------------------- çizim */
  // Her sayfa: L = bağlantılar [{x,y,w,h, go:sayfaNo | t:{tür,i}}] (sayfa birimi, sol üst köşe)
  function draw(c, e, map) {
    const C = cfgOf(map, e), th = THEMES[C.th] || THEMES[0], D = th[1], DK = th[3], A = mix(D, th[2], .35), paper = (PAPERS[C.pa] || PAPERS[0])[1];
    const soft = mix(paper, A, .09), line = mix(paper, A, .18), mute = mix('#7a7080', paper, .1);
    const L = [];
    c.fillStyle = paper; c.fillRect(0, 0, W, H);
    if (e.v === 'cover' || e.v === 'jcover') { cover(c, C, th, e.v === 'jcover' ? map : null); return L; }
    // sol sayfada (çift numara) sekmeler sol kenarda, sağ sayfada sağ kenarda: kitaptaki gibi dış kenarlarda dururlar
    const idx = map.pages.indexOf(e) + 1, left = idx > 1 && idx % 2 === 0;
    const R = C.tabs && !left ? W - 40 : W - 20, X = C.tabs && left ? 42 : 22;
    // sağ ay sekmeleri
    if (C.tabs) {
      const yt = find(map, q => q.v === 'year') || find(map, q => q.v === 'mood');
      const list = (yt ? [['YIL', DK, yt]] : []).concat(AYK.map((k, i) => [k, mix(DK, th[2], (i % 6) / 6 + (i >= 6 ? .08 : 0)), find(map, q => (q.v === 'month' || q.v === 'jmonth') && q.m === i) || find(map, q => q.v === 'jday' && q.m === i)]).filter(x => x[2]));
      const notes = find(map, q => q.v === 'note'); if (notes) list.push(['NOT', mix(th[2], '#e2546f', .55), notes]);
      const top = 22, gap = 3, th1 = Math.min(58, (H - 44 - gap * (list.length - 1)) / list.length);
      list.forEach(([t, col, go], i) => {
        const mi = AYK.indexOf(t), cur = (t === 'YIL' && (e.v === 'year' || e.v === 'mood')) || (mi >= 0 && e.m === mi) || (t === 'NOT' && e.v === 'note');
        const tw = cur ? 30 : 24, x = left ? 0 : W - tw, y = top + i * (th1 + gap);
        c.fillStyle = col; rr(c, left ? -16 : x, y, tw + 16, th1, 6); c.fill();
        c.save(); c.translate(left ? tw / 2 : x + tw / 2, y + th1 / 2); c.rotate(left ? Math.PI / 2 : -Math.PI / 2); c.fillStyle = '#fff'; c.font = F(800, 8); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0); c.restore();
        if (go) L.push({ x, y, w: tw, h: th1, go });
      });
    }
    // başlık
    // Simge: emoji yerine tema renginde çizgi çizim (her cihazda aynı görünür)
    const icon = (k, x, y) => {
      c.save(); c.strokeStyle = A; c.fillStyle = A; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
      if (k === 'smile') {
        c.beginPath(); c.arc(x + 22, y, 20, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(x + 15, y - 5, 2.6, 0, Math.PI * 2); c.arc(x + 29, y - 5, 2.6, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.moveTo(x + 12, y + 6); c.quadraticCurveTo(x + 22, y + 15, x + 32, y + 6); c.stroke();
      } else if (k === 'book') {
        c.beginPath(); c.moveTo(x + 22, y - 12); c.quadraticCurveTo(x + 12, y - 18, x + 2, y - 15); c.lineTo(x + 2, y + 13); c.quadraticCurveTo(x + 12, y + 10, x + 22, y + 16);
        c.quadraticCurveTo(x + 32, y + 10, x + 42, y + 13); c.lineTo(x + 42, y - 15); c.quadraticCurveTo(x + 32, y - 18, x + 22, y - 12); c.lineTo(x + 22, y + 16); c.stroke();
      }
      c.restore(); return 44;
    };
    const head = (big, t1, t2, pills) => {
      let bw;
      if (big && typeof big === 'object') bw = icon(big.icon, X, 50);
      else { c.fillStyle = A; c.font = F(900, 46); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(big, X, 70); bw = c.measureText(big).width; }
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.fillStyle = '#2a2233'; c.font = F(800, 17); c.fillText(t1, X + bw + 10, 50);
      c.fillStyle = mute; c.font = F(600, 11); c.fillText(t2, X + bw + 10, 67);
      let px = R;
      for (const p of (pills || []).slice().reverse()) {
        c.font = F(700, 9); const w = c.measureText(p[0]).width + 16; px -= w;
        c.fillStyle = p[2] ? mix(A, '#e2546f', .55) : '#3a2a3a'; rr(c, px, 28, w, 17, 8.5); c.fill();
        c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(p[0], px + w / 2, 39.5); c.textAlign = 'left';
        if (p[1]) L.push({ x: px, y: 28, w, h: 17, go: p[1] });
        px -= 5;
      }
    };
    const box = (x, y, w, h, title, col) => { c.fillStyle = col || soft; rr(c, x, y, w, h, 8); c.fill(); if (title) { c.fillStyle = A; c.font = F(800, 7.5); c.fillText(title, x + 9, y + 15); } };
    const cbx = (x, y, w, n, gap) => { for (let k = 0; k < n; k++) { const yy = y + k * gap; c.strokeStyle = mix(A, paper, .45); c.lineWidth = 1.1; rr(c, x, yy - 8, 8, 8, 2); c.stroke(); c.strokeStyle = line; c.lineWidth = .8; c.beginPath(); c.moveTo(x + 13, yy + .5); c.lineTo(x + w, yy + .5); c.stroke(); } };
    const cal = (x, y, w, h, m, small, linkDays) => {
      const f = (new Date(C.y, m, 1).getDay() - C.ws + 7) % 7, n = dim(C.y, m), cw = w / 7;
      const hdr = small ? 9 : 16, rows = Math.ceil((f + n) / 7), ch = (h - hdr) / rows;
      c.textAlign = 'center';
      for (let k = 0; k < 7; k++) { c.fillStyle = A; c.font = F(800, small ? 5.5 : 7.5); c.fillText(GK[(k + C.ws) % 7].slice(0, small ? 2 : 3), x + cw * k + cw / 2, y + (small ? 6 : 10)); }
      for (let d = 1; d <= n; d++) {
        const p = f + d - 1, cx = x + (p % 7) * cw, cy = y + hdr + Math.floor(p / 7) * ch;
        if (small) { c.fillStyle = '#5a5066'; c.font = F(600, 6.5); c.fillText(String(d), cx + cw / 2, cy + ch / 2 + 2.5); continue; }
        c.fillStyle = soft; rr(c, cx + 1.5, cy + 1.5, cw - 3, ch - 3, 5); c.fill();
        c.fillStyle = mix(A, '#2a2233', .2); c.font = F(800, 9); c.textAlign = 'left'; c.fillText(String(d), cx + 6, cy + 14); c.textAlign = 'center';
        if (linkDays) { const go = find(map, q => q.v === 'day' && q.m === m && q.d === d); if (go) L.push({ x: cx + 1.5, y: cy + 1.5, w: 22, h: 18, go }); }
      }
      c.textAlign = 'left';
    };

    const pmo = e.m;
    if (e.v === 'year') {
      head(String(C.y), 'Yıllık bakış', 'Hedefler ve önemli günler', []);
      const gx = X, gy = 92, gw = (R - X - 16) / 3, gh = 118;
      for (let m = 0; m < 12; m++) {
        const x = gx + (m % 3) * (gw + 8), y = gy + Math.floor(m / 3) * (gh + 8);
        box(x, y, gw, gh, null);
        c.fillStyle = A; c.font = F(800, 8.5); c.fillText(AYLAR[m].toLocaleUpperCase('tr'), x + 8, y + 15);
        const go = find(map, q => q.v === 'month' && q.m === m); if (go) L.push({ x: x + 2, y: y + 3, w: 70, h: 18, go });
        cal(x + 4, y + 20, gw - 8, gh - 24, m, true);
      }
      const by = gy + 4 * (gh + 8) + 4; box(X, by, R - X, H - by - 24, 'BU YILIN HEDEFLERİ'); lines(c, X + 10, by + 18, R - X - 20, H - by - 46, 20, line);
    } else if (e.v === 'month') {
      head(String(pmo + 1).padStart(2, '0'), AYLAR[pmo], String(C.y), [['Yıl', find(map, q => q.v === 'year')], ['Alışkanlık', find(map, q => q.v === 'habit' && q.m === pmo), 1]]);
      cal(X, 88, R - X, 400, pmo, false, true);
      const by = 500, bw = (R - X - 8) / 2;
      box(X, by, bw, H - by - 24, 'AYIN HEDEFLERİ'); cbx(X + 10, by + 40, bw - 20, 9, 24);
      box(X + bw + 8, by, bw, H - by - 24, 'NOTLAR'); lines(c, X + bw + 18, by + 20, bw - 20, H - by - 48, 20, line);
    } else if (e.v === 'habit') {
      head(String(pmo + 1).padStart(2, '0'), 'Alışkanlıklar', AYLAR[pmo] + ' ' + C.y, [['Ay', find(map, q => q.v === 'month' && q.m === pmo)]]);
      const n = dim(C.y, pmo), nx = X + 74, cw = (R - nx) / 31, s = e.s || {};
      c.textAlign = 'center'; c.fillStyle = mute; c.font = F(700, 6);
      for (let d = 1; d <= n; d++) c.fillText(String(d), nx + (d - .5) * cw, 100);
      c.textAlign = 'left';
      for (let r = 0; r < 10; r++) {
        const y = 118 + r * 30;
        c.strokeStyle = line; c.lineWidth = .8; c.beginPath(); c.moveTo(X, y + 6.5); c.lineTo(nx - 8, y + 6.5); c.stroke();
        for (let d = 1; d <= n; d++) {
          const cx = nx + (d - .5) * cw, on = s['h' + r + '_' + d];
          c.beginPath(); c.arc(cx, y, Math.min(4.2, cw * .36), 0, Math.PI * 2);
          if (on) { c.fillStyle = A; c.fill(); } else { c.strokeStyle = mix(A, paper, .5); c.lineWidth = 1; c.stroke(); }
          L.push({ x: cx - cw / 2, y: y - 9, w: cw, h: 18, t: 'h' + r + '_' + d });
        }
      }
      const by = 118 + 10 * 30 + 10; box(X, by, R - X, H - by - 24, 'AYIN DEĞERLENDİRMESİ'); lines(c, X + 10, by + 20, R - X - 20, H - by - 48, 20, line);
    } else if (e.v === 'day') {
      const dt = new Date(C.y, pmo, e.d);
      const dayIdx = (m, d) => find(map, q => q.v === 'day' && q.m === m && q.d === d);
      const pd = new Date(C.y, pmo, e.d - 1), nd = new Date(C.y, pmo, e.d + 1);
      const goP = pd.getFullYear() === C.y ? dayIdx(pd.getMonth(), pd.getDate()) : null, goN = nd.getFullYear() === C.y ? dayIdx(nd.getMonth(), nd.getDate()) : null;
      head(String(e.d), GUNLER[dt.getDay()], AYLAR[pmo] + ' ' + C.y, [['Dün', goP], ['Yarın', goN], ['Aylık', find(map, q => q.v === 'month' && q.m === pmo)], ['Alışkanlık', find(map, q => q.v === 'habit' && q.m === pmo), 1]]);
      const bw = (R - X - 8) / 2, by = 88, bh = 236;
      box(X, by, bw, bh, 'YAPILACAKLAR'); cbx(X + 10, by + 42, bw - 20, 8, 25);
      box(X + bw + 8, by, bw, bh, 'GÜNÜN PLANI');
      c.font = F(700, 7.5);
      for (let k = 0; k < 8; k++) { const y = by + 44 + k * 25; c.fillStyle = mix(mute, paper, .25); c.fillText(String(7 + k * 2).padStart(2, '0') + ':00', X + bw + 17, y - 3); c.strokeStyle = line; c.lineWidth = .8; c.beginPath(); c.moveTo(X + bw + 48, y + .5); c.lineTo(X + 2 * bw - 2, y + .5); c.stroke(); }
      const ny = by + bh + 10; box(X, ny, R - X, H - ny - 24, 'NOTLAR'); lines(c, X + 10, ny + 22, R - X - 20, H - ny - 50, 21, line);
      // günün puanı: kalplere dokununca puan verilir
      const s = e.s || {}, rate = s.r || 0;
      c.fillStyle = mute; c.font = F(800, 7); c.textAlign = 'right'; c.fillText('GÜNÜN PUANI', R - 86, ny + 15); c.textAlign = 'left';
      for (let k = 0; k < 5; k++) {
        const hx2 = R - 76 + k * 14, hy = ny + 12;
        heart(c, hx2, hy, 5); if (k < rate) { c.fillStyle = mix(A, '#e2546f', .5); c.fill(); } else { c.strokeStyle = mix(A, paper, .4); c.lineWidth = 1.1; c.stroke(); }
        L.push({ x: hx2 - 7, y: hy - 9, w: 14, h: 18, t: 'r' + (k + 1) });
      }
    } else if (e.v === 'mood') {
      head({ icon: 'smile' }, 'Yılın pikselleri', String(C.y) + ' · kutucuğa dokun, rengini seç', []);
      const gx = X + 16, cw = (R - gx) / 12, y0 = 126, ch = (H - y0 - 24) / 31, s = e.s || {}, jm = {}, lw = (R - gx) / 5;
      c.font = F(700, 10.5);
      MOODN.forEach((t, i) => { const lx = gx + i * lw; c.fillStyle = PIX[i]; rr(c, lx, 82, 14, 14, 3); c.fill(); c.fillStyle = '#4a3f55'; c.fillText(t, lx + 19, 93.5); });
      const now = new Date(), todayKey = now.getFullYear() === C.y ? 'm' + now.getMonth() + '_' + now.getDate() : null;
      for (const q of map.pages) if (q.k === 'pl' && q.v === 'jday' && q.s && q.s.mo && (q.y == null || q.y === C.y)) jm['m' + q.m + '_' + q.d] = q.s.mo;
      c.textAlign = 'center';
      for (let m = 0; m < 12; m++) { c.fillStyle = A; c.font = F(800, 8); c.fillText(AYK[m], gx + (m + .5) * cw, y0 - 6); }
      const white = mix(paper, '#ffffff', .7);
      for (let d = 1; d <= 31; d++) {
        c.fillStyle = mute; c.font = F(700, 7.5); c.fillText(String(d), X + 6, y0 + (d - .5) * ch + 2.5);
        for (let m = 0; m < 12; m++) {
          if (d > dim(C.y, m)) continue;
          const key = 'm' + m + '_' + d, v = s[key] || jm[key] || 0, x = gx + m * cw + 1, y = y0 + (d - 1) * ch + 1;
          rr(c, x + .5, y + .5, cw - 3, ch - 3, 3); c.fillStyle = v ? PIX[v - 1] : white; c.fill();
          if (key === todayKey) { c.strokeStyle = A; c.lineWidth = 2; c.stroke(); }
          else if (!v) { c.strokeStyle = line; c.lineWidth = 1; c.stroke(); }
          L.push({ x, y, w: cw - 2, h: ch - 2, t: key });
        }
      }
      c.textAlign = 'left';
    } else if (e.v === 'budget') {
      head('₺', 'Bütçe', AYLAR[pmo] + ' ' + C.y, [['Ay', find(map, q => q.v === 'month' && q.m === pmo)]]);
      const bw = (R - X - 8) / 2;
      box(X, 88, bw, 110, 'GELİR', mix(paper, '#4f9a4e', .1)); lines(c, X + 10, 104, bw - 20, 86, 21, line);
      box(X + bw + 8, 88, bw, 110, 'GİDER', mix(paper, '#e2546f', .1)); lines(c, X + bw + 18, 104, bw - 20, 86, 21, line);
      const ty = 208, th2 = H - ty - 90; box(X, ty, R - X, th2, null);
      c.fillStyle = A; c.font = F(800, 7.5); c.fillText('TARİH', X + 10, ty + 16); c.fillText('AÇIKLAMA', X + 66, ty + 16); c.textAlign = 'right'; c.fillText('TUTAR', R - 10, ty + 16); c.textAlign = 'left';
      lines(c, X + 8, ty + 22, R - X - 16, th2 - 30, 21, line);
      c.strokeStyle = line; c.beginPath(); c.moveTo(X + 58, ty + 24); c.lineTo(X + 58, ty + th2 - 8); c.moveTo(R - 70, ty + 24); c.lineTo(R - 70, ty + th2 - 8); c.stroke();
      box(X, H - 76, R - X, 52, 'KALAN / TASARRUF');
    } else if (e.v === 'read') {
      head({ icon: 'book' }, 'Okuma listesi', String(C.y) + ' · okudukça kitaba dokun', []);
      const s = e.s || {}, n = 24, cw = (R - X) / 12;
      for (let k = 0; k < n; k++) {
        const x = X + (k % 12) * cw + 2, y = 92 + Math.floor(k / 12) * 104, on = s['b' + k];
        c.fillStyle = on ? BOOKC[k % 6] : soft; rr(c, x, y, cw - 4, 92, 3); c.fill();
        c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(x, y, 3, 92);
        L.push({ x, y: y + 52, w: cw - 4, h: 40, t: 'b' + k });
      }
      c.fillStyle = mix(A, '#c9a77d', .6); c.fillRect(X, 92 + 196 + 4, R - X, 4);
      const ty = 312; box(X, ty, R - X, H - ty - 24, null);
      c.fillStyle = A; c.font = F(800, 7.5); c.fillText('KİTAP · YAZAR', X + 10, ty + 16); c.textAlign = 'right'; c.fillText('PUAN', R - 10, ty + 16); c.textAlign = 'left';
      lines(c, X + 8, ty + 22, R - X - 16, H - ty - 54, 22, line);
    } else if (e.v === 'jmonth' || e.v === 'jday') {
      jpage(c, e, map, C, { A, D, DK, paper, soft, line, mute, X, R, L, th });
    } else if (e.v === 'note') {
      c.fillStyle = '#2a2233'; c.font = F(800, 17); c.fillText('Notlar', X, 50);
      c.fillStyle = mix(A, paper, .55);
      for (let y = 80; y < H - 24; y += 18) for (let x = X + 4; x < R; x += 18) { c.beginPath(); c.arc(x, y, 1.1, 0, Math.PI * 2); c.fill(); }
    }
    return L;
  }
  function cover(c, C, th, jmap) {
    // deri cilt: tema renginde deri, dikiş, sırt, lastik bant, yaldızlı yazı
    const base = th[1], dk = th[3], spine = 34, band = W - 66, cx = (spine + band) / 2;
    c.fillStyle = base; c.fillRect(0, 0, W, H);
    let g = c.createRadialGradient(W * .42, H * .3, 10, W * .42, H * .3, H * .75);
    g.addColorStop(0, rgba(mix(base, '#ffffff', .22), .55)); g.addColorStop(.55, rgba(base, 0)); g.addColorStop(1, rgba(dk, .55));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // deri dokusu (her seferinde aynı)
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 5200; k++) { const x = rnd() * W, y = rnd() * H, r = .5 + rnd() * 1.1; c.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; c.fillRect(x, y, r, r); }
    // sırt
    g = c.createLinearGradient(0, 0, spine + 8, 0); g.addColorStop(0, rgba(dk, .85)); g.addColorStop(.75, rgba(dk, .25)); g.addColorStop(1, rgba(dk, 0));
    c.fillStyle = g; c.fillRect(0, 0, spine + 8, H);
    c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(spine, 0, 1.2, H);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(spine + 1.2, 0, 1, H);
    // dikiş
    c.save(); c.setLineDash([8, 6]); c.lineWidth = 1.6; c.strokeStyle = 'rgba(244,226,196,.55)'; rr(c, spine + 22, 26, W - spine - 22 - 24, H - 52, 14); c.stroke(); c.restore();
    // lastik bant
    c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 6; c.shadowOffsetX = -2;
    g = c.createLinearGradient(band, 0, band + 16, 0); g.addColorStop(0, mix(dk, '#000000', .35)); g.addColorStop(.5, mix(dk, '#000000', .15)); g.addColorStop(1, mix(dk, '#000000', .4));
    c.fillStyle = g; c.fillRect(band, 0, 16, H); c.restore();
    // yaldız
    const gold = (y0, y1) => { const q = c.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, '#f6dc96'); q.addColorStop(.5, '#d6ac58'); q.addColorStop(1, '#a97c2c'); return q; };
    const ty = H * .40;
    c.textAlign = 'center'; c.fillStyle = '#e9c67a'; c.globalAlpha = .95; c.font = F(700, 15);
    const t = jmap ? 'G Ü N L Ü K' : 'A J A N D A'; c.fillText(t, cx, ty);
    c.globalAlpha = 1;
    const shadow = on => { c.shadowColor = on ? 'rgba(0,0,0,.35)' : 'transparent'; c.shadowBlur = on ? 6 : 0; c.shadowOffsetY = on ? 3 : 0; };
    const days = jmap ? jmap.pages.filter(q => q.v === 'jday') : null;
    let oy;
    if (days && days.length && (days[0].y !== days[days.length - 1].y || days[0].m !== 0 || days[days.length - 1].m !== 11)) {
      const a = days[0], b = days[days.length - 1];
      shadow(true); c.font = F(900, 60); c.fillStyle = gold(ty + 30, ty + 90); c.fillText(AYLAR[a.m] + (a.y !== b.y ? ' ' + a.y : ''), cx, ty + 84);
      c.fillStyle = gold(ty + 100, ty + 160); c.fillText('– ' + AYLAR[b.m], cx, ty + 154);
      c.font = F(700, 22); c.fillStyle = '#e9c67a'; c.fillText(String(b.y), cx, ty + 190); shadow(false); oy = ty + 214;
    } else {
      shadow(true); c.font = F(900, 108); c.fillStyle = gold(ty + 30, ty + 118); c.fillText(String(days && days.length ? days[0].y : C.y), cx, ty + 118); shadow(false); oy = ty + 150;
    }
    c.strokeStyle = '#d9b466'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(cx - 44, oy); c.lineTo(cx + 44, oy); c.stroke();
    c.fillStyle = '#e9c67a'; c.beginPath(); c.arc(cx, oy, 3, 0, Math.PI * 2); c.fill();
    if (C.name) { c.globalAlpha = .9; c.fillStyle = '#ecd29a'; c.font = 'italic 17px Georgia, serif'; c.fillText(C.name, cx, oy + 36); }
    c.globalAlpha = 1; c.textAlign = 'left';
  }

  /* ---------------------------------------------------------------- günlük (journal) sayfaları */
  function jpage(c, e, map, C, P) {
    const { A, paper, soft, line, mute, X, R, L } = P, J = map.journal || { style: 'q', opt: {} }, O = J.opt || {}, s = e.s || {};
    const y = e.y != null ? e.y : C.y, serif = (w, z) => `${w} ${z}px Georgia, 'Times New Roman', serif`;
    const jd = (yy, m, d) => find(map, q => q.v === 'jday' && (q.y == null || q.y === yy) && q.m === m && q.d === d);
    const pills = list => { let px = R; for (const p of list.slice().reverse()) { c.font = F(700, 9); const w = c.measureText(p[0]).width + 16; px -= w; c.fillStyle = '#3a2a3a'; rr(c, px, 26, w, 17, 8.5); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(p[0], px + w / 2, 37.5); c.textAlign = 'left'; if (p[1]) L.push({ x: px, y: 26, w, h: 17, go: p[1] }); px -= 5; } };
    if (e.v === 'jmonth') {
      c.fillStyle = A; c.font = serif('400', 44); c.fillText(AYLAR[e.m], X, 74); c.fillStyle = mute; c.font = serif('italic 400', 14); c.fillText(String(y), X + 4, 96);
      const f = (new Date(y, e.m, 1).getDay() - C.ws + 7) % 7, n = dim(y, e.m), cw = (R - X) / 7, ch = 52, top = 130;
      c.textAlign = 'center';
      for (let k = 0; k < 7; k++) { c.fillStyle = A; c.font = F(800, 7.5); c.fillText(GK[(k + C.ws) % 7], X + cw * k + cw / 2, top - 8); }
      for (let d = 1; d <= n; d++) {
        const p = f + d - 1, cx = X + (p % 7) * cw + cw / 2, cy = top + Math.floor(p / 7) * ch + ch / 2, go = jd(y, e.m, d), q = go && map.pages[go - 1], mo = q && q.s && q.s.mo;
        c.beginPath(); c.arc(cx, cy, 17, 0, Math.PI * 2); c.fillStyle = mo ? MOODS[mo - 1] : soft; c.fill();
        c.fillStyle = '#4a3a55'; c.font = F(700, 11); c.fillText(String(d), cx, cy + 4);
        if (go) L.push({ x: cx - 15, y: cy - 15, w: 30, h: 30, go });
      }
      c.textAlign = 'left';
      const by = top + 6 * ch + 16; c.fillStyle = soft; rr(c, X, by, R - X, H - by - 24, 8); c.fill();
      c.fillStyle = A; c.font = F(800, 7.5); c.fillText('BU AYIN NİYETLERİ', X + 10, by + 16); lines(c, X + 10, by + 22, R - X - 20, H - by - 52, 22, line);
      return;
    }
    // gün
    const dt = new Date(y, e.m, e.d), pd = new Date(y, e.m, e.d - 1), nd = new Date(y, e.m, e.d + 1);
    pills([['Dün', jd(pd.getFullYear(), pd.getMonth(), pd.getDate())], ['Yarın', jd(nd.getFullYear(), nd.getMonth(), nd.getDate())], ['Ay', find(map, q => q.v === 'jmonth' && q.m === e.m && (q.y == null || q.y === y))]]);
    c.fillStyle = A; c.font = serif('400', 40); c.fillText(e.d + ' ' + AYLAR[e.m], X, 70);
    c.fillStyle = mute; c.font = serif('italic 400', 13); c.fillText(GUNLER[dt.getDay()] + ' · ' + y, X + 2, 90);
    let yy = 108;
    const label = t => { c.fillStyle = A; c.font = F(800, 7.5); c.fillText(t, X, yy); yy += 8; };
    const faces = () => {
      label('BUGÜN NASILDIM'); c.font = '20px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      for (let k = 0; k < 5; k++) { const fx = X + k * 34; if (s.mo === k + 1) { c.fillStyle = MOODS[k]; c.beginPath(); c.arc(fx + 12, yy + 12, 15, 0, Math.PI * 2); c.fill(); } c.globalAlpha = s.mo && s.mo !== k + 1 ? .35 : 1; { c.textAlign = 'left'; c.textBaseline = 'alphabetic'; const m = c.measureText(FACES[k]), gl = m.actualBoundingBoxLeft || 0, gr = m.actualBoundingBoxRight || m.width, ga = m.actualBoundingBoxAscent || 17, gd = m.actualBoundingBoxDescent || 3; c.fillText(FACES[k], fx + 12 - (gr - gl) / 2, yy + 12 - (gd - ga) / 2); } c.globalAlpha = 1; L.push({ x: fx - 3, y: yy - 4, w: 30, h: 32, t: 'f' + (k + 1) }); }
      if (O.water) { c.fillStyle = A; c.font = F(800, 7.5); c.fillText('SU', R - 8 * 17 - 22, yy + 15); for (let k = 0; k < 8; k++) { const wx = R - (8 - k) * 17 + 6, wy = yy + 12; c.beginPath(); c.moveTo(wx, wy - 8); c.bezierCurveTo(wx + 7, wy - 1, wx + 6, wy + 6, wx, wy + 6); c.bezierCurveTo(wx - 6, wy + 6, wx - 7, wy - 1, wx, wy - 8); if ((s.w || 0) > k) { c.fillStyle = '#6aa8e0'; c.fill(); } else { c.strokeStyle = '#9cc4ea'; c.lineWidth = 1.2; c.stroke(); } L.push({ x: wx - 8, y: wy - 12, w: 16, h: 22, t: 'w' + (k + 1) }); } }
      yy += 40;
    };
    if (J.style === 'free') {
      if (O.mood !== false) faces();
      lines(c, X, yy, R - X, H - yy - 24, 22, line); return;
    }
    if (J.style === 'photo') {
      if (O.mood !== false) faces();
      const fw = R - X - 60, fh = fw * .78, fx = X + 30;
      c.save(); c.translate(fx + fw / 2, yy + fh / 2 + 10); c.rotate(-.025); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.fillStyle = '#fff'; c.fillRect(-fw / 2, -fh / 2 - 8, fw, fh + 44); c.shadowColor = 'transparent';
      c.fillStyle = soft; c.fillRect(-fw / 2 + 12, -fh / 2 + 4, fw - 24, fh - 4); c.fillStyle = mute; c.font = F(600, 11); c.textAlign = 'center'; c.fillText('Fotoğraf ekle → üst çubuktaki Fotoğraf', 0, 4); c.font = serif('italic 400', 12); c.fillText('fotoğraf açıklaması', 0, fh / 2 + 24); c.restore(); c.textAlign = 'left';
      yy += fh + 70; lines(c, X, yy, R - X, H - yy - 24, 22, line); return;
    }
    // sorulu günlük
    if (O.q !== false) {
      const doy = Math.round((dt - new Date(y, 0, 1)) / 864e5), qtxt = PROMPTS[doy % PROMPTS.length];
      c.fillStyle = mix(paper, A, .1); rr(c, X, yy - 4, R - X, 30, 8); c.fill(); c.fillStyle = mix(A, '#2a2233', .35); c.font = serif('italic 400', 13.5); c.fillText(qtxt, X + 12, yy + 15);
      yy += 32; const lh = O.photo ? 132 : 200; lines(c, X, yy, R - X, lh, 22, line); yy += lh + 18;
    }
    if (O.mood !== false) faces();
    if (O.grat !== false) {
      label('MİNNETTARIM…'); c.font = serif('400', 12);
      for (let k = 1; k <= 3; k++) { c.fillStyle = mute; c.fillText(k + '.', X, yy + 14); c.strokeStyle = line; c.lineWidth = .8; c.beginPath(); c.moveTo(X + 16, yy + 16.5); c.lineTo(R, yy + 16.5); c.stroke(); yy += 22; }
      yy += 14;
    }
    if (O.photo) {
      label('GÜNÜN FOTOĞRAFI'); const ph = Math.max(60, H - yy - 30);
      c.setLineDash([5, 4]); c.strokeStyle = mix(A, paper, .5); c.lineWidth = 1.3; rr(c, X, yy + 2, R - X, ph, 10); c.stroke(); c.setLineDash([]);
      c.fillStyle = mute; c.font = F(600, 11); c.textAlign = 'center'; c.fillText('Fotoğraf ekle → üst çubuktaki Fotoğraf', (X + R) / 2, yy + ph / 2 + 6); c.textAlign = 'left';
    } else if (yy < H - 60) { lines(c, X, yy, R - X, H - yy - 24, 22, line); }
  }

  /* ---------------------------------------------------------------- sanal sayfa arayüzü (pages.js çağırır) */
  const linkCache = new Map();
  const fitOf = (w, h) => { const k = Math.min(w / W, h / H); return { k, ox: (w - W * k) / 2, oy: (h - H * k) / 2 }; };
  function render(ctx, e, w, h, map) {
    const C = cfgOf(map, e), f = fitOf(w, h);
    ctx.save(); ctx.fillStyle = e.v === 'cover' || e.v === 'jcover' ? (THEMES[C.th] || THEMES[0])[3] : (PAPERS[C.pa] || PAPERS[0])[1]; ctx.fillRect(0, 0, w, h);
    ctx.translate(f.ox, f.oy); ctx.scale(f.k, f.k);
    const L = draw(ctx, e, map); ctx.restore();
    return L;
  }
  function annots(e, n, map, w, h) {
    const c = document.createElement('canvas').getContext('2d');   // yalnızca bağlantı konumları için (çizim yok sayılır)
    let L; try { L = draw(c, e, map); } catch (_) { L = []; }
    const f = fitOf(w, h), sx = f.k, sy = f.k;
    return L.map(o => {
      const x0 = f.ox + o.x * sx, y0 = f.oy + o.y * sy, r = [x0, h - (y0 + o.h * sy), x0 + o.w * sx, h - y0];
      return o.t ? { subtype: 'Link', rect: r, ajT: { n, t: o.t }, action: 'ajT' } : { subtype: 'Link', rect: r, dest: [o.go - 1] };
    });
  }
  function sig(n) {
    const m = window.ajandaPageMap; const e = m && m.pages && m.pages[n - 1]; if (!e || e.k !== 'pl') return '';
    let t = e.s ? JSON.stringify(e.s).length + ':' + JSON.stringify(e.s).slice(-24) : '';
    if (e.v === 'mood' || e.v === 'jmonth') { let k = 0, h = 0; for (const q of m.pages) if (q.v === 'jday' && q.s && q.s.mo) { k++; h = (h * 31 + q.s.mo + q.d * 7 + q.m * 97) % 1e9; } t += '|j' + k + ':' + h; }
    return t;
  }
  const os = window.studioPageSig; window.studioPageSig = n => (os ? os(n) : '') + sig(n);

  // Yılın pikselleri: dokunulan kutucuğun yanında renk seçici açılır
  function moodPick(el, cur) {
    return new Promise(res => {
      document.getElementById('ajMoodPick')?.remove();
      if (!document.getElementById('ajMoodPickCss')) {
        const st = document.createElement('style'); st.id = 'ajMoodPickCss';
        st.textContent = `#ajMoodPick{position:fixed;z-index:100040;background:#fff;color:#2a2233;border-radius:12px;padding:5px;box-shadow:0 8px 24px rgba(30,24,40,.22);display:flex;flex-direction:column;gap:2px;font:600 9px Inter,system-ui,sans-serif;touch-action:manipulation}
#ajMoodPick .r{display:flex;gap:1px}
#ajMoodPick button{-webkit-appearance:none;appearance:none;border:0;background:transparent;margin:0;padding:3px 1px;display:flex;flex-direction:column;align-items:center;gap:2px;width:35px;color:#4a3f55;font:inherit;border-radius:8px;min-height:0;box-shadow:none}
#ajMoodPick button i{width:18px;height:18px;border-radius:5px;display:block}
#ajMoodPick button.on{background:#f3eef4}
#ajMoodPick button.on i{box-shadow:0 0 0 1.5px #fff,0 0 0 3px #4a3f55}
#ajMoodPick .x{flex-direction:row;justify-content:center;width:auto;padding:4px 8px;color:#8a7f90;font-weight:600}`;
        document.head.appendChild(st);
      }
      const w = document.createElement('div'); w.id = 'ajMoodPick'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Renk seç');
      w.innerHTML = '<div class="r">' + MOODN.map((t, i) => `<button type="button" data-v="${i + 1}"${cur === i + 1 ? ' class="on"' : ''}><i style="background:${PIX[i]}"></i>${t}</button>`).join('') + '</div>'
        + (cur ? '<button type="button" class="x" data-v="0">Rengi kaldır</button>' : '');
      document.body.appendChild(w);
      const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2, width: 0 };
      const pw = w.offsetWidth, ph = w.offsetHeight, cx = r.left + r.width / 2;
      let x = Math.max(8, Math.min(innerWidth - pw - 8, cx - pw / 2)), y = r.top - ph - 8;
      if (y < 8) y = Math.min(innerHeight - ph - 8, r.bottom + 8);
      w.style.left = x + 'px'; w.style.top = y + 'px';
      let done = false;
      const end = v => { if (done) return; done = true; document.removeEventListener('pointerdown', out, true); w.remove(); res(v); };
      const out = ev => { if (!w.contains(ev.target)) end(null); };
      setTimeout(() => document.addEventListener('pointerdown', out, true), 0);
      w.addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (b) end(+b.dataset.v); });
    });
  }

  let busy = false;
  async function tap(a, el) {
    const map = window.ajandaPageMap, e = map && map.pages[a.n - 1]; if (!e || e.k !== 'pl' || busy) return;
    busy = true;
    try {
      const s = e.s || (e.s = {}), t = a.t;
      if (t[0] === 'm') {
        const v = await moodPick(el, s[t] || 0);
        if (v == null || v === (s[t] || 0)) return;
        if (v) s[t] = v; else delete s[t];
      }
      else if (t[0] === 'r') { const v = +t.slice(1); s.r = s.r === v ? v - 1 : v; }
      else if (t[0] === 'f') { const v = +t.slice(1); if (s.mo === v) delete s.mo; else s.mo = v; }
      else if (t[0] === 'w') { const v = +t.slice(1); s.w = s.w === v ? v - 1 : v; }
      else { if (s[t]) delete s[t]; else s[t] = 1; }
      localStorage.setItem(MAPKEY, JSON.stringify(map));
      try { if (window.ajandaPageCacheClear) window.ajandaPageCacheClear(); } catch (_) {}
      if (window.ajandaPageRefresh) await window.ajandaPageRefresh(a.n); else if (typeof spread === 'function') await spread();
    } finally { busy = false; }
  }

  /* ---------------------------------------------------------------- yeni ajanda */
  function buildMap(o) {
    const pages = [{ k: 'pl', v: 'cover' }, { k: 'pl', v: 'year' }];
    if (o.mood) pages.push({ k: 'pl', v: 'mood' });
    if (o.read) pages.push({ k: 'pl', v: 'read' });
    for (let m = 0; m < 12; m++) {
      pages.push({ k: 'pl', v: 'month', m });
      if (o.habit !== false) pages.push({ k: 'pl', v: 'habit', m });
      if (o.budget) pages.push({ k: 'pl', v: 'budget', m });
      for (let d = 1; d <= dim(o.y, m); d++) pages.push({ k: 'pl', v: 'day', m, d });
    }
    if (o.notes) for (let k = 0; k < 10; k++) pages.push({ k: 'pl', v: 'note' });
    return { v: 1, pages, planner: { y: o.y, th: o.th, pa: o.pa, ws: o.ws, tabs: o.tabs, name: o.name || '' } };
  }
  function count(o) { let n = 2 + (o.mood ? 1 : 0) + (o.read ? 1 : 0) + (o.notes ? 10 : 0); for (let m = 0; m < 12; m++) n += 1 + (o.habit !== false ? 1 : 0) + (o.budget ? 1 : 0) + dim(o.y, m); return n; }

  const css = `
  #ajPlan{position:fixed;inset:0;z-index:100003;background:rgba(30,24,34,.46);display:none;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif}
  #ajPlan.open{display:flex}
  #ajPlan .pb{width:min(720px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto;background:var(--panel,#fff);color:var(--ink,#2a2233);border-radius:24px;padding:22px 24px 18px;box-shadow:0 14px 40px rgba(0,0,0,.25)}
  #ajPlan h2{margin:0;font:800 21px inherit}#ajPlan .sub{color:#8b8fa0;font-size:13px;margin:4px 0 14px}
  #ajPlan .f{display:flex;gap:10px;margin-bottom:12px;align-items:flex-start}
  #ajPlan .f>label{width:118px;flex:none;font:600 13px inherit;color:#5a5066;padding-top:8px}
  #ajPlan .o{display:flex;flex-wrap:wrap;gap:7px;flex:1}
  #ajPlan .ch{padding:8px 12px;border-radius:12px;border:0;background:#f3f1f5;color:#3a3046;font:600 13px inherit;cursor:pointer}
  #ajPlan .ch.on{background:var(--pa,#b0456f);color:#fff}
  #ajPlan .ck{padding:7px 11px;border-radius:12px;border:1.5px solid #e2dbe6;background:transparent;color:#3a3046;font:600 13px inherit;cursor:pointer}
  #ajPlan .ck.on{border-color:var(--pa,#b0456f);background:color-mix(in srgb,var(--pa,#b0456f) 10%,#fff);color:var(--pa,#b0456f)}
  #ajPlan .dt{width:30px;height:30px;border-radius:50%;border:0;cursor:pointer}
  #ajPlan .dt.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--pa,#b0456f)}
  #ajPlan input[type=text]{flex:1;padding:10px 12px;border-radius:12px;border:1px solid #e2dbe6;font:600 14px inherit;background:#fff;color:inherit;min-width:0}
  #ajPlan .pv{display:flex;gap:10px;overflow-x:auto;padding:6px 2px 8px}
  #ajPlan .pv canvas{width:92px;border-radius:5px;box-shadow:0 3px 10px rgba(60,30,50,.18);flex:none}
  #ajPlan .bt{display:flex;align-items:center;gap:10px;margin-top:10px}
  #ajPlan .bt span{flex:1;font:600 13px inherit;color:#5a5066}
  #ajPlan .bt button{padding:12px 20px;border-radius:14px;border:0;font:800 14px inherit;cursor:pointer;background:#f3f1f5;color:#3a3046}
  #ajPlan .bt .pri{background:var(--pa,#b0456f);color:#fff}
  #ajPlan .busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 15px inherit;color:#fff}
  @media (max-width:560px){#ajPlan .f{flex-direction:column;gap:6px}#ajPlan .f>label{width:auto;padding:0}}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function wizard() {
    const now = new Date(), y0 = now.getFullYear();
    const S = { y: now.getMonth() >= 9 ? y0 + 1 : y0, th: 0, pa: 0, ws: 1, tabs: true, habit: true, mood: false, budget: false, read: false, notes: true, name: '' };
    return new Promise(resolve => {
      let host = document.getElementById('ajPlan'); if (!host) { host = document.createElement('div'); host.id = 'ajPlan'; document.body.appendChild(host); }
      const done = v => { host.classList.remove('open'); host.innerHTML = ''; resolve(v); };
      host.onclick = ev => { if (ev.target === host) done(null); };
      const draw = () => {
        // Seçim yapınca pencere yeniden çiziliyor: kaydırma yeri korunur (yoksa en üste atıyordu)
        const st0 = host.querySelector('.pb') ? host.querySelector('.pb').scrollTop : 0;
        const A = mix(THEMES[S.th][1], THEMES[S.th][2], .2);
        const chips = (key, list) => list.map(([v, t]) => `<button class="ch ${S[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}">${t}</button>`).join('');
        const cks = list => list.map(([k, t]) => `<button class="ck ${S[k] ? 'on' : ''}" data-c="${k}">${S[k] ? '✓ ' : ''}${t}</button>`).join('');
        host.innerHTML = `<div class="pb" style="--pa:${A}"><h2>Yeni ajanda</h2><div class="sub">Bütün yıl hazır oluşturulur. Sağdaki ay sekmelerine, takvimdeki günlere ve üstteki düğmelere parmakla dokununca o sayfaya gider.</div>
          <div class="f"><label>Ad</label><input type="text" id="pn" value="${String(S.name).replace(/"/g, '&quot;')}" placeholder="Kapakta görünür (isteğe bağlı)"></div>
          <div class="f"><label>Yıl</label><div class="o">${chips('y', [[y0, y0], [y0 + 1, y0 + 1], [y0 + 2, y0 + 2]])}</div></div>
          <div class="f"><label>Hafta başlangıcı</label><div class="o">${chips('ws', [[1, 'Pazartesi'], [0, 'Pazar']])}</div></div>
          <div class="f"><label>Renk teması</label><div class="o">${THEMES.map((t, i) => `<button class="dt ${S.th === i ? 'on' : ''}" title="${t[0]}" data-th="${i}" style="background:linear-gradient(135deg,${t[2]},${t[1]})"></button>`).join('')}</div></div>
          <div class="f"><label>Kâğıt</label><div class="o">${chips('pa', PAPERS.map((p, i) => [i, p[0]]))}</div></div>
          <div class="f"><label>İçindekiler</label><div class="o"><button class="ck on" disabled>✓ Kapak</button><button class="ck on" disabled>✓ Yıllık bakış</button><button class="ck on" disabled>✓ Aylık (12)</button><button class="ck on" disabled>✓ Günlük (${new Date(S.y, 1, 29).getDate() === 29 ? 366 : 365})</button>${cks([['habit', 'Alışkanlık (her ay)'], ['mood', 'Ruh hali (yıl pikselleri)'], ['budget', 'Bütçe (her ay)'], ['read', 'Okuma listesi'], ['notes', 'Not sayfaları (10)']])}</div></div>
          <div class="f"><label>Yan sekmeler</label><div class="o">${chips('tabs', [[true, 'Aylar (OCA–ARA)'], [false, 'Kapalı']])}</div></div>
          <div class="pv" id="ppv"></div>
          <div class="bt"><span>Toplam ${count(S)} sayfa</span><button data-x>Vazgeç</button><button class="pri" data-ok>Ajandayı oluştur</button></div></div>`;
        const pv = host.querySelector('#ppv'), m = buildMap(S);
        const sample = [m.pages[0], m.pages[1], m.pages.find(e => e.v === 'month'), m.pages.find(e => e.v === 'habit'), m.pages.find(e => e.v === 'day' && e.d === 4) || m.pages.find(e => e.v === 'day')].concat(['mood', 'budget', 'read'].map(v => m.pages.find(e => e.v === v))).filter(Boolean);
        for (const e of sample) { const cv = document.createElement('canvas'); cv.width = 184; cv.height = Math.round(184 * H / W); const x = cv.getContext('2d'); x.scale(184 / W, 184 / W); draw2(x, e, m); pv.appendChild(cv); }
        host.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { grab(); const k = b.dataset.k, v = b.dataset.v; S[k] = v === 'true' ? true : v === 'false' ? false : +v; draw(); });
        host.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { grab(); S.th = +b.dataset.th; draw(); });
        host.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { grab(); S[b.dataset.c] = !S[b.dataset.c]; draw(); });
        host.querySelector('[data-x]').onclick = () => done(null);
        host.querySelector('[data-ok]').onclick = () => { grab(); done(Object.assign({}, S)); };
        { const pb = host.querySelector('.pb'); if (pb && st0) pb.scrollTop = st0; }
      };
      const grab = () => { const i = host.querySelector('#pn'); if (i) S.name = i.value.trim().slice(0, 40); };
      draw(); host.classList.add('open');
    });
  }
  const draw2 = (x, e, m) => { const keep = window.ajandaPageMap; try { draw(x, e, m); } finally { window.ajandaPageMap = keep; } };


  /* ---------------------------------------------------------------- yeni günlük */
  function jRange(o) {
    const t = new Date(); let a, b;
    if (o.range === 'month') { a = new Date(t.getFullYear(), t.getMonth(), 1); b = new Date(t.getFullYear(), t.getMonth() + 1, 0); }
    else if (o.range === '3m') { a = new Date(t.getFullYear(), t.getMonth(), t.getDate()); b = new Date(t.getFullYear(), t.getMonth() + 3, t.getDate() - 1); }
    else { a = new Date(o.y, 0, 1); b = new Date(o.y, 11, 31); }
    return [a, b];
  }
  function buildJournal(o) {
    const [a, b] = jRange(o), pages = [];
    if (o.cover) pages.push({ k: 'pl', v: 'jcover' });
    if (o.moodPage) pages.push({ k: 'pl', v: 'mood', y: a.getFullYear() });
    let lastM = -1;
    for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
      const y = d.getFullYear(), m = d.getMonth();
      if (o.mstart && (y * 12 + m) !== lastM) pages.push({ k: 'pl', v: 'jmonth', y, m });
      lastM = y * 12 + m;
      pages.push({ k: 'pl', v: 'jday', y, m, d: d.getDate() });
    }
    return { v: 1, pages, planner: { y: a.getFullYear(), th: o.th, pa: o.pa, ws: o.ws, tabs: o.tabs, name: o.name || '', kind: 'journal' }, journal: { style: o.style, opt: { q: o.q, mood: o.mood, grat: o.grat, photo: o.photo, water: o.water } } };
  }
  function jwizard() {
    const now = new Date(), y0 = now.getFullYear();
    const S = { range: 'year', y: defYear(), style: 'q', q: true, mood: true, grat: true, photo: true, water: false, th: 4, pa: 0, ws: 1, tabs: true, cover: true, mstart: true, moodPage: true, name: '' };
    return new Promise(resolve => {
      let host = document.getElementById('ajPlan'); if (!host) { host = document.createElement('div'); host.id = 'ajPlan'; document.body.appendChild(host); }
      const done = v => { host.classList.remove('open'); host.innerHTML = ''; resolve(v); };
      host.onclick = ev => { if (ev.target === host) done(null); };
      const grab = () => { const i = host.querySelector('#pn'); if (i) S.name = i.value.trim().slice(0, 40); };
      const draw = () => {
        // Seçim yapınca pencere yeniden çiziliyor: kaydırma yeri korunur (yoksa en üste atıyordu)
        const st0 = host.querySelector('.pb') ? host.querySelector('.pb').scrollTop : 0;
        const A = mix(THEMES[S.th][1], THEMES[S.th][2], .2);
        const chips = (key, list) => list.map(([v, t]) => `<button class="ch ${S[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}">${t}</button>`).join('');
        const cks = list => list.map(([k, t]) => `<button class="ck ${S[k] ? 'on' : ''}" data-c="${k}">${S[k] ? '✓ ' : ''}${t}</button>`).join('');
        const m = buildJournal(S), nd = m.pages.filter(e => e.v === 'jday').length;
        host.innerHTML = `<div class="pb" style="--pa:${A}"><h2>Yeni günlük</h2><div class="sub">Her güne tarihli bir sayfa hazırlanır. Ruh halini, suyu ve ay sekmelerini parmakla dokunarak işaretleyebilirsin; seçtiğin ruh hali yıl piksellerine de işlenir.</div>
          <div class="f"><label>Ad</label><input type="text" id="pn" value="${String(S.name).replace(/"/g, '&quot;')}" placeholder="Kapakta görünür (isteğe bağlı)"></div>
          <div class="f"><label>Tarih aralığı</label><div class="o">${chips('range', [['year', 'Tam yıl'], ['month', 'Bu ay'], ['3m', 'Bugünden 3 ay']])}</div></div>
          ${S.range === 'year' ? `<div class="f"><label>Yıl</label><div class="o">${chips('y', [[y0, y0], [y0 + 1, y0 + 1], [y0 + 2, y0 + 2]])}</div></div>` : ''}
          <div class="f"><label>Sayfa tarzı</label><div class="o">${chips('style', [['q', 'Sorulu günlük'], ['free', 'Serbest yazı'], ['photo', 'Foto günlük']])}</div></div>
          <div class="f"><label>Sayfada olsun</label><div class="o">${cks((S.style === 'q' ? [['q', 'Günün sorusu']] : []).concat([['mood', 'Ruh hali']], S.style === 'q' ? [['grat', 'Minnettarım…'], ['photo', 'Fotoğraf alanı']] : [], [['water', 'Su takibi']]))}</div></div>
          <div class="f"><label>Renk teması</label><div class="o">${THEMES.map((t, i) => `<button class="dt ${S.th === i ? 'on' : ''}" title="${t[0]}" data-th="${i}" style="background:linear-gradient(135deg,${t[2]},${t[1]})"></button>`).join('')}</div></div>
          <div class="f"><label>Kâğıt</label><div class="o">${chips('pa', PAPERS.map((p, i) => [i, p[0]]))}</div></div>
          <div class="f"><label>Ek sayfalar</label><div class="o">${cks([['cover', 'Kapak'], ['mstart', 'Ay başı sayfası'], ['moodPage', 'Ruh hali (yıl pikselleri)']])}</div></div>
          <div class="f"><label>Yan sekmeler</label><div class="o">${chips('tabs', [[true, 'Aylar'], [false, 'Kapalı']])}</div></div>
          <div class="pv" id="ppv"></div>
          <div class="bt"><span>${nd} gün · toplam ${m.pages.length} sayfa</span><button data-x>Vazgeç</button><button class="pri" data-ok>Günlüğü oluştur</button></div></div>`;
        const pv = host.querySelector('#ppv');
        const sample = [m.pages.find(e => e.v === 'jcover'), m.pages.find(e => e.v === 'mood'), m.pages.find(e => e.v === 'jmonth'), ...m.pages.filter(e => e.v === 'jday').slice(0, 2)].filter(Boolean);
        for (const e of sample) { const cv = document.createElement('canvas'); cv.width = 184; cv.height = Math.round(184 * H / W); const x = cv.getContext('2d'); x.scale(184 / W, 184 / W); draw2(x, e, m); pv.appendChild(cv); }
        host.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { grab(); const k = b.dataset.k, v = b.dataset.v; S[k] = v === 'true' ? true : v === 'false' ? false : (isNaN(+v) ? v : +v); draw(); });
        host.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { grab(); S.th = +b.dataset.th; draw(); });
        host.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { grab(); S[b.dataset.c] = !S[b.dataset.c]; draw(); });
        host.querySelector('[data-x]').onclick = () => done(null);
        host.querySelector('[data-ok]').onclick = () => { grab(); done(Object.assign({}, S)); };
        { const pb = host.querySelector('.pb'); if (pb && st0) pb.scrollTop = st0; }
      };
      draw(); host.classList.add('open');
    });
  }
  // Herhangi bir deftere tek sayfa ruh hali (yıl pikselleri)
  function moodEntry() { const m = window.ajandaPageMap; return m && m.planner ? { k: 'pl', v: 'mood' } : { k: 'pl', v: 'mood', y: defYear(), th: 0 }; }
  function moodThumb(wpx) { const e = moodEntry(), m = window.ajandaPageMap && window.ajandaPageMap.planner ? window.ajandaPageMap : { pages: [e] }; const cv = document.createElement('canvas'); cv.width = wpx * 2; cv.height = Math.round(wpx * 2 * H / W); const x = cv.getContext('2d'); x.scale(cv.width / W, cv.width / W); draw2(x, e, m); return cv; }

  window.ajandaPlanner = { render, annots, tap, wizard, buildMap, count, jwizard, buildJournal, moodEntry, moodThumb, W, H, THEMES };
})();

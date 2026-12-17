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
    const gt = (txt, x, y, g) => { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillText(txt, x, y + 3); c.fillStyle = g; c.fillText(txt, x, y); };
    const days = jmap ? jmap.pages.filter(q => q.v === 'jday') : null;
    let oy;
    if (days && days.length && (days[0].y !== days[days.length - 1].y || days[0].m !== 0 || days[days.length - 1].m !== 11)) {
      const a = days[0], b = days[days.length - 1];
      c.font = F(900, 60); gt(AYLAR[a.m] + (a.y !== b.y ? ' ' + a.y : ''), cx, ty + 84, gold(ty + 30, ty + 90));
      gt('– ' + AYLAR[b.m], cx, ty + 154, gold(ty + 100, ty + 160));
      c.font = F(700, 22); c.fillStyle = '#e9c67a'; c.fillText(String(b.y), cx, ty + 190); oy = ty + 214;
    } else {
      c.font = F(900, 108); gt(String(days && days.length ? days[0].y : C.y), cx, ty + 118, gold(ty + 30, ty + 118)); oy = ty + 150;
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
  #ajPlan{position:fixed;inset:0;z-index:100003;background:rgba(20,18,26,.45);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,sans-serif;
    --pb:color-mix(in srgb,var(--ink,#14202b) 3%,var(--panel,#fff));--pc:var(--panel,#fff);--pt:var(--ink,#14202b);--pm:var(--muted,#7d8790);--pl:color-mix(in srgb,var(--ink,#14202b) 8%,transparent);--ps:color-mix(in srgb,var(--ink,#14202b) 6%,transparent)}
  [data-theme=dark] #ajPlan{--pb:var(--panel,#1b1d27);--pc:color-mix(in srgb,var(--ink,#fff) 6%,var(--panel,#1b1d27))}
  #ajPlan.open{display:flex}
  #ajPlan .pb{position:relative;width:100%;max-width:560px;height:calc(100dvh - 44px - env(safe-area-inset-top,0px));max-height:920px;background:var(--pb);color:var(--pt);border-radius:28px 28px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.2);box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;animation:ajPlUp .28s cubic-bezier(.2,.8,.2,1);transition:transform .2s}
  @media (min-width:700px) and (min-height:700px){#ajPlan{align-items:center}#ajPlan .pb{border-radius:28px;height:min(880px,calc(100dvh - 48px))}}
  @keyframes ajPlUp{from{transform:translateY(60px);opacity:.3}to{transform:none;opacity:1}}
  #ajPlan .bd{display:contents}
  #ajPlan .grab{position:absolute;left:50%;top:8px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:var(--pt);opacity:.18}
  #ajPlan .top{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;height:58px;padding:10px 10px 0;touch-action:none}
  #ajPlan .top b{font:700 17px Inter,system-ui,-apple-system,sans-serif}
  #ajPlan .top .tx{width:84px;border:0;background:transparent;color:var(--pm);font:500 16px Inter,system-ui,-apple-system,sans-serif;text-align:left;padding:8px 10px;border-radius:10px;cursor:pointer}
  #ajPlan .top span{width:84px}
  #ajPlan .sc{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 16px 130px;overscroll-behavior:contain}
  #ajPlan .hero{border-radius:24px;padding:20px 16px 16px;display:flex;flex-direction:column;align-items:center;background:color-mix(in srgb,var(--pa) 11%,var(--pc))}
  [data-theme=dark] #ajPlan .hero{background:color-mix(in srgb,var(--pa) 24%,var(--pc))}
  #ajPlan .hero canvas{width:132px;height:auto;display:block;border-radius:5px 12px 12px 5px;box-shadow:0 14px 28px color-mix(in srgb,var(--pa) 42%,transparent),0 2px 6px rgba(0,0,0,.2);transform:perspective(600px) rotateY(-8deg)}
  #ajPlan .dots{display:flex;gap:12px;margin-top:16px;flex-wrap:wrap;justify-content:center}
  #ajPlan .dt{width:30px;height:30px;border-radius:50%;border:0;cursor:pointer;padding:0;background:var(--c)}
  #ajPlan .dt.on{box-shadow:0 0 0 2.5px var(--pc),0 0 0 4.5px var(--pt)}
  #ajPlan input#pn{margin-top:14px;width:100%;box-sizing:border-box;border:0;border-bottom:1.5px dashed color-mix(in srgb,var(--pt) 24%,transparent);background:transparent;color:var(--pt);font:700 20px Inter,system-ui,-apple-system,sans-serif;text-align:center;padding:6px 0 8px;border-radius:0;outline:none}
  #ajPlan input#pn::placeholder{color:color-mix(in srgb,var(--pt) 38%,transparent)}
  #ajPlan .sec{font:700 12.5px Inter,system-ui,-apple-system,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--pm);margin:20px 6px 8px}
  #ajPlan .card{background:var(--pc);border-radius:20px;padding:2px 14px}
  #ajPlan .li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;border-bottom:1px solid var(--pl)}
  #ajPlan .li:last-child{border-bottom:0}
  #ajPlan .li>span{font:600 15.5px Inter,system-ui,-apple-system,sans-serif;white-space:nowrap}
  #ajPlan .sg{display:flex;background:var(--ps);border-radius:12px;padding:3px;gap:1px;min-width:0}
  #ajPlan .sg button{border:0;background:transparent;padding:7px 12px;border-radius:9px;font:600 14px Inter,system-ui,-apple-system,sans-serif;color:var(--pm);cursor:pointer;white-space:nowrap}
  #ajPlan .sg button.on{background:var(--pc);color:var(--pt);box-shadow:0 1px 3px rgba(0,0,0,.14)}
  [data-theme=dark] #ajPlan .sg button.on{background:color-mix(in srgb,var(--ink,#fff) 16%,var(--panel,#1b1d27))}
  #ajPlan .pp{display:flex;gap:8px}
  #ajPlan .pp button{display:flex;align-items:center;gap:7px;border:0;background:var(--ps);color:var(--pm);font:600 14px Inter,system-ui,-apple-system,sans-serif;padding:6px 11px 6px 7px;border-radius:12px;cursor:pointer}
  #ajPlan .pp button em{width:20px;height:20px;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14)}
  #ajPlan .pp button.on{color:var(--pt);box-shadow:inset 0 0 0 2px var(--pa)}
  #ajPlan .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
  #ajPlan .tile{position:relative;border:0;background:var(--pc);color:var(--pt);border-radius:18px;padding:14px 12px 12px;display:flex;flex-direction:column;align-items:flex-start;gap:9px;text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1.5px transparent;font-family:inherit}
  #ajPlan .tile.on{box-shadow:inset 0 0 0 2px var(--pa)}
  #ajPlan .ti{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center}
  [data-theme=dark] #ajPlan .ti{filter:saturate(.9) brightness(.92)}
  #ajPlan .ti svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;display:block}
  #ajPlan .tile b{display:block;font:650 14.5px Inter,system-ui,-apple-system,sans-serif}
  #ajPlan .tile small{display:block;font:500 12px Inter,system-ui,-apple-system,sans-serif;color:var(--pm);margin-top:1px}
  #ajPlan .tile .ck{position:absolute;right:10px;top:10px;width:22px;height:22px;border-radius:50%;box-sizing:border-box;border:2px solid color-mix(in srgb,var(--pt) 18%,transparent)}
  #ajPlan .tile.on .ck{border:0;background:var(--pa)}
  #ajPlan .tile.on .ck:after{content:"";position:absolute;left:7.5px;top:4px;width:5px;height:10px;border:solid #fff;border-width:0 2.2px 2.2px 0;transform:rotate(45deg)}
  #ajPlan .sty{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  #ajPlan .sty button{border:0;background:var(--pc);color:var(--pt);border-radius:18px;padding:10px;cursor:pointer;box-shadow:inset 0 0 0 1.5px transparent;font:600 13.5px Inter,system-ui,-apple-system,sans-serif}
  #ajPlan .sty button.on{box-shadow:inset 0 0 0 2px var(--pa)}
  #ajPlan .sty canvas{width:100%;height:auto;display:block;border-radius:8px;box-shadow:0 0 0 1px rgba(0,0,0,.06)}
  #ajPlan .sty b{display:block;margin-top:8px;font-weight:650}
  #ajPlan .bt{position:absolute;left:0;right:0;bottom:0;padding:14px 16px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,transparent,var(--pb) 26%)}
  #ajPlan .bt .pri{width:100%;height:56px;border:0;border-radius:18px;background:var(--pa);color:#fff;font:700 17px Inter,system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;box-shadow:0 10px 22px color-mix(in srgb,var(--pa) 35%,transparent)}
  #ajPlan .bt .pri small{font:600 13.5px Inter,system-ui,-apple-system,sans-serif;opacity:.82}
  #ajPlan,#ajPlan *{-webkit-tap-highlight-color:transparent}
  html body #ajPlan .tile:active,html body #ajPlan .sty button:active{background:var(--pc)!important;color:var(--pt)!important;filter:brightness(.96)}
  html body #ajPlan .sg button:active{background:transparent!important;color:var(--pt)!important;border-color:transparent!important}
  html body #ajPlan .sg button.on:active{background:var(--pc)!important}
  html body #ajPlan .pp button:active{background:var(--ps)!important;color:var(--pt)!important}
  html body #ajPlan .dt,html body #ajPlan .dt:active{background:var(--c)!important;border-color:transparent!important}
  html body #ajPlan .top .tx:active{background:var(--ps)!important;color:var(--pt)!important}
  html body #ajPlan .bt .pri:active{background:var(--pa)!important;color:#fff!important;filter:brightness(.9)}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const WI = {
    habit: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    mood: '<circle cx="12" cy="12" r="8.5"/><path d="M9 14.5a4 4 0 0 0 6 0M9.5 10h.01M14.5 10h.01"/>',
    budget: '<path d="M5 7h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10v3"/><path d="M15.5 13h.01"/>',
    read: '<path d="M5 5h4v14H5zM10 5h4v14h-4z"/><path d="m15 6 3.5-1 2.5 13.5-3.5 1z"/>',
    notes: '<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M9.5 8h6M9.5 12h6M9.5 16h3"/>',
    q: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9.5a2 2 0 1 1 3 1.7c-.7.4-1 .9-1 1.6M12 16h.01"/>',
    grat: '<path d="M12 19s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 7 2.2C19 14.7 12 19 12 19z"/>',
    photo: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4.5-4.5 3.5 3.5 2-2 4 4"/>',
    water: '<path d="M12 4s5.5 6 5.5 10a5.5 5.5 0 0 1-11 0C6.5 10 12 4 12 4z"/>',
    cover: '<path d="M18 4v16H7.5A2.5 2.5 0 0 1 5 17.5v-11A2.5 2.5 0 0 1 7.5 4z"/><path d="M9 4v16"/>',
    mstart: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M16 3v4M8 3v4M4 10h16"/>',
    moodPage: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    tabs: '<rect x="4" y="4" width="13" height="16" rx="2"/><path d="M17 7h3M17 11h3M17 15h3"/>'
  };
  const WC = { habit: ['#f6d7e2', '#8a2a52'], mood: ['#ebe6f5', '#5e4590'], budget: ['#d9efd4', '#3b7a36'], read: ['#d9e5f6', '#2f4f86'], notes: ['#fbe7bf', '#8a5a10'], q: ['#d9e5f6', '#2f4f86'], grat: ['#f6d7e2', '#8a2a52'], photo: ['#fbe7bf', '#8a5a10'], water: ['#d6eef2', '#1f6f80'], cover: ['#f6d7e2', '#8a2a52'], mstart: ['#d9efd4', '#3b7a36'], moodPage: ['#ebe6f5', '#5e4590'], tabs: ['#eceaf0', '#4a4458'] };
  const escA = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  // ortak kurulum penceresi: alttan açılan tam boy pencere; üstte büyük canlı kapak, kartlar, dokunarak seçilen kutucuklar, altta tek düğme
  function sheet(S, o) {
    return new Promise(resolve => {
      let host = document.getElementById('ajPlan'); if (!host) { host = document.createElement('div'); host.id = 'ajPlan'; document.body.appendChild(host); }
      const done = v => { host.classList.remove('open'); host.innerHTML = ''; resolve(v); };
      host.onclick = ev => { if (ev.target === host) done(null); };
      const grab = () => { const i = host.querySelector('#pn'); if (i) S.name = i.value.trim().slice(0, 40); };
      const paintCover = () => { const cv = host.querySelector('#pcv'); if (!cv) return; const m = o.map(S), e = m.pages.find(q => q.v === 'cover' || q.v === 'jcover') || { k: 'pl', v: o.coverV }; const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.scale(cv.width / W, cv.width / W); draw2(x, e, m); };
      const seg = (key, list) => `<div class="sg">${list.map(([v, t]) => `<button type="button" class="${S[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}">${t}</button>`).join('')}</div>`;
      const li = (t, html) => `<div class="li"><span>${t}</span>${html}</div>`;
      const paper = () => `<div class="pp">${PAPERS.map((p, i) => `<button type="button" class="${S.pa === i ? 'on' : ''}" data-k="pa" data-v="${i}"><em style="background:${p[1]}"></em>${p[0]}</button>`).join('')}</div>`;
      const tile = (k, t, sub) => { const c = WC[k] || WC.tabs; return `<button type="button" class="tile ${S[k] ? 'on' : ''}" data-c="${k}"><span class="ti" style="background:${c[0]};color:${c[1]}"><svg viewBox="0 0 24 24">${WI[k] || ''}</svg></span><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="ck"></span></button>`; };
      const shell = () => {
        host.innerHTML = `<div class="pb"><span class="grab"></span>
          <div class="top"><button type="button" class="tx" data-x>Vazgeç</button><b>${o.title}</b><span></span></div>
          <div class="sc"><div class="hero"><canvas id="pcv" width="300" height="${Math.round(300 * H / W)}"></canvas>
            <div class="dots">${THEMES.map((t, i) => `<button type="button" class="dt" title="${t[0]}" aria-label="${t[0]}" data-th="${i}" style="--c:${t[1]}"></button>`).join('')}</div>
            <input type="text" id="pn" value="${escA(S.name)}" placeholder="${o.ph}" aria-label="Ad (kapakta görünür)" autocomplete="off"></div>
          <div class="bd"></div></div>
          <div class="bt"><button type="button" class="pri" data-ok></button></div></div>`;
        host.querySelector('#pn').oninput = () => { grab(); paintCover(); };
        host.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { grab(); S.th = +b.dataset.th; draw(); });
        host.querySelector('[data-x]').onclick = () => done(null);
        host.querySelector('[data-ok]').onclick = () => { grab(); done(Object.assign({}, S)); };
        // üst kısımdan aşağı çekince kapanır
        const pb = host.querySelector('.pb'), tp = host.querySelector('.top'); let y0 = null, dy = 0;
        tp.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; pb.style.transition = 'none'; try { tp.setPointerCapture(e.pointerId); } catch (_) {} });
        tp.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); pb.style.transform = `translateY(${dy}px)`; });
        const up = () => { if (y0 == null) return; y0 = null; pb.style.transition = ''; if (dy > 110) { grab(); done(null); } else pb.style.transform = ''; };
        tp.addEventListener('pointerup', up); tp.addEventListener('pointercancel', up);
      };
      // yalnız değişen kısımlar yenilenir: pencere yeniden kurulmaz, göz kırpmaz
      const draw = () => {
        const m = o.map(S);
        host.querySelector('.pb').style.setProperty('--pa', THEMES[S.th][1]);
        host.querySelectorAll('[data-th]').forEach(b => b.classList.toggle('on', +b.dataset.th === S.th));
        const bd = host.querySelector('.bd');
        bd.innerHTML = o.body({ seg, li, paper, tile, S });
        host.querySelector('[data-ok]').innerHTML = `Oluştur <small>· ${o.foot(S, m)}</small>`;
        paintCover();
        if (o.after) o.after(host, S);
        bd.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { grab(); const k = b.dataset.k, v = b.dataset.v; S[k] = v === 'true' ? true : v === 'false' ? false : (isNaN(+v) ? v : +v); draw(); });
        bd.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { grab(); S[b.dataset.c] = !S[b.dataset.c]; draw(); });
      };
      shell();
      draw(); host.classList.add('open');
    });
  }

  function wizard() {
    const now = new Date(), y0 = now.getFullYear();
    const S = { y: now.getMonth() >= 9 ? y0 + 1 : y0, th: 0, pa: 0, ws: 1, tabs: true, habit: true, mood: false, budget: false, read: false, notes: true, name: '' };
    return sheet(S, {
      title: 'Yeni Ajanda', coverV: 'cover',
      sub: 'Kapak, yıllık bakış, 12 ay ve her gün hazır gelir.',
      map: buildMap,
      ph: 'Ajandana bir ad ver',
      body: ({ seg, li, paper, tile }) => `
        <div class="sec">Takvim</div><div class="card">${li('Yıl', seg('y', [0, 1, 2].map(k => [defYear() + k, defYear() + k])))}${li('Hafta başı', seg('ws', [[1, 'Pzt'], [0, 'Paz']]))}${li('Kâğıt', paper())}</div>
        <div class="sec">Ek sayfalar</div><div class="tiles">${tile('habit', 'Alışkanlık', 'Her ay 1 sayfa')}${tile('mood', 'Yılın pikselleri', '1 sayfa')}${tile('budget', 'Bütçe', 'Her ay 1 sayfa')}${tile('read', 'Okuma listesi', '1 sayfa')}${tile('notes', 'Not sayfaları', '10 sayfa')}${tile('tabs', 'Yan sekmeler', 'Aylara hızlı geçiş')}</div>`,
      foot: S => count(S) + ' sayfa'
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
    return sheet(S, {
      title: 'Yeni Günlük', coverV: 'jcover',
      sub: 'Her güne tarihli bir sayfa. Ruh halini ve suyu dokunarak işaretlersin.',
      map: o => buildJournal(Object.assign({}, o, { cover: true })),
      ph: 'Günlüğüne bir ad ver',
      body: ({ seg, li, paper, tile, S }) => `
        <div class="sec">Tarih</div><div class="card">${li('Aralık', seg('range', [['year', 'Tam yıl'], ['month', 'Bu ay'], ['3m', '3 ay']]))}${S.range === 'year' ? li('Yıl', seg('y', [0, 1, 2].map(k => [defYear() + k, defYear() + k]))) : ''}${li('Kâğıt', paper())}</div>
        <div class="sec">Sayfa tarzı</div><div class="sty">${[['q', 'Sorulu'], ['free', 'Serbest'], ['photo', 'Foto']].map(([v, t]) => `<button type="button" class="${S.style === v ? 'on' : ''}" data-k="style" data-v="${v}"><canvas data-sty="${v}" width="180" height="${Math.round(180 * H / W)}"></canvas><b>${t}</b></button>`).join('')}</div>
        <div class="sec">Sayfada olsun</div><div class="tiles">${S.style === 'q' ? tile('q', 'Günün sorusu', 'Her gün yeni soru') : ''}${tile('mood', 'Ruh hali', 'Dokunarak seç')}${S.style === 'q' ? tile('grat', 'Minnettarım…', '3 satır') + tile('photo', 'Fotoğraf alanı', 'Bir kare') : ''}${tile('water', 'Su takibi', '8 bardak')}</div>
        <div class="sec">Ek sayfalar</div><div class="tiles">${tile('cover', 'Kapak', '1 sayfa')}${tile('mstart', 'Ay başı sayfası', 'Her ay 1 sayfa')}${tile('moodPage', 'Yılın pikselleri', '1 sayfa')}${tile('tabs', 'Yan sekmeler', 'Aylara hızlı geçiş')}</div>`,
      // sayfa tarzı önizlemeleri: gerçek günlük sayfasından küçük resim
      after: (host, S) => host.querySelectorAll('canvas[data-sty]').forEach(cv => { try { const m = buildJournal(Object.assign({}, S, { style: cv.dataset.sty, range: 'month', cover: false, mstart: false, moodPage: false })), e = m.pages.find(q => q.v === 'jday'); if (!e) return; const x = cv.getContext('2d'); x.scale(cv.width / W, cv.width / W); draw2(x, e, m); } catch (_) {} }),
      foot: (S) => { const m = buildJournal(S); return m.pages.length + ' sayfa · ' + m.pages.filter(e => e.v === 'jday').length + ' gün'; }
    });
  }
  // Herhangi bir deftere tek sayfa ruh hali (yıl pikselleri)
  function moodEntry() { const m = window.ajandaPageMap; return m && m.planner ? { k: 'pl', v: 'mood' } : { k: 'pl', v: 'mood', y: defYear(), th: 0 }; }
  function moodThumb(wpx) { const e = moodEntry(), m = window.ajandaPageMap && window.ajandaPageMap.planner ? window.ajandaPageMap : { pages: [e] }; const cv = document.createElement('canvas'); cv.width = wpx * 2; cv.height = Math.round(wpx * 2 * H / W); const x = cv.getContext('2d'); x.scale(cv.width / W, cv.width / W); draw2(x, e, m); return cv; }

  window.ajandaPlanner = { render, annots, tap, wizard, buildMap, count, jwizard, buildJournal, moodEntry, moodThumb, W, H, THEMES };
})();

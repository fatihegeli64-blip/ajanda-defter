/* Ajanda Studio — sanal sayfa modeli, kağıt türleri, kapaklar, sayfa işlemleri, yeni defter sihirbazı.
   Hiç sayfa haritası olmayan (düz PDF) belgelerde hiçbir şey değişmez. */
(() => {
  'use strict';
  const MAPKEY = 'ajanda-pagemap-v1';
  const AUDIOKEY = 'ajanda-audio-v1';

  /* ---------------------------------------------------------------- kağıt türleri */
  const PAPERS = [
    ['blank', 'Boş'], ['lined', 'Çizgili'], ['lined2', 'Geniş çizgi'], ['lined3', 'Dar çizgi'], ['margin', 'Kenar çizgili'],
    ['grid', 'Kareli'], ['grid2', 'İnce kareli'], ['dots', 'Noktalı'], ['iso', 'İzometrik'],
    ['c2lined', '2 Sütunlu Çizgili'], ['c2plain', '2 Sütunlu Düz'], ['c2grid', '2 Sütunlu Izgara'], ['c2dots', '2 Sütun Nokta'],
    ['c3lined', '3 Sütunlu Çizgili'], ['c3plain', '3 Sütunlu Düz'], ['c3grid', '3 Sütunlu Izgara'], ['c3dots', '3 Sütun Nokta'],
    ['cornell', 'Cornell 1'], ['cornell2', 'Cornell 2'], ['cornell3', 'Cornell 3'], ['cornell4', 'Cornell 4'], ['cornell5', 'Cornell 5'],
    ['todo', 'Yapılacaklar'], ['weekly', 'Haftalık'], ['month', 'Aylık'], ['music', 'Nota'], ['calli', 'Kaligrafi'], ['story', 'Storyboard']
  ];
  const PCATS = [
    ['Temel', ['blank', 'lined', 'lined2', 'lined3', 'margin', 'grid', 'grid2', 'dots', 'iso']],
    ['2 Sütun', ['c2lined', 'c2plain', 'c2grid', 'c2dots']],
    ['3 Sütun', ['c3lined', 'c3plain', 'c3grid', 'c3dots']],
    ['Cornell', ['cornell', 'cornell2', 'cornell3', 'cornell4', 'cornell5']],
    ['Planlama', ['todo', 'weekly', 'month']],
    ['Sanat ve Müzik', ['music', 'calli', 'story']]
  ];
  const PCOLORS = ['#ffffff', '#fbf6ea', '#fdf0f3', '#eef7f1', '#eaf1fb', '#f3effa', '#23262f', '#0f1013'];
  const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

  function drawPaper(ctx, e, w, h) {
    const bg = e.bg || '#ffffff', t = e.t || 'blank', dark = lum(bg) < 0.45;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const lc = dark ? 'rgba(255,255,255,.16)' : 'rgba(86,98,140,.30)', ac = dark ? 'rgba(255,140,160,.55)' : 'rgba(228,108,128,.6)', tx = dark ? 'rgba(255,255,255,.5)' : 'rgba(70,76,100,.6)';
    ctx.lineWidth = .7; ctx.strokeStyle = lc; ctx.fillStyle = lc; ctx.font = '600 9px system-ui,sans-serif';
    const hl = (y, x1 = 36, x2 = w - 36) => { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); };
    const vl = (x, y1 = 30, y2 = h - 30) => { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); };
    const rows = (gap, top = 72, bot = 40) => { for (let y = top; y < h - bot; y += gap) hl(y); };
    const dotsAt = (x, y, r = 1.1) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
    const colK = /^c([23])(lined|plain|grid|dots)$/.exec(t);
    if (colK) {
      const n = +colK[1], kind = colK[2], x0 = 30, x1 = w - 30;
      if (kind === 'lined') { for (let y = 72; y < h - 40; y += 24) hl(y, x0, x1); }
      else if (kind === 'grid') { for (let x = x0; x <= x1; x += 20) vl(x); for (let y = 30; y <= h - 30; y += 20) hl(y, x0, x1); }
      else if (kind === 'dots') { for (let x = 36; x <= w - 30; x += 20) for (let y = 36; y <= h - 30; y += 20) dotsAt(x, y); }
      ctx.strokeStyle = ac; ctx.lineWidth = 1;
      for (let i = 1; i < n; i++) vl(x0 + (x1 - x0) * i / n, 30, h - 30);
      ctx.strokeStyle = lc; ctx.lineWidth = .7;
    } else if (/^cornell[2-5]$/.test(t)) {
      const right = t === 'cornell4', big = t === 'cornell5', cx = right ? w * .7 : w * .3, sy = h - (big ? 200 : 120), ty = big ? 40 : 70;
      const body = t === 'cornell2' ? 'grid' : t === 'cornell3' ? 'dots' : 'lined';
      const bx0 = right ? 30 : cx + 8, bx1 = right ? cx - 8 : w - 30;
      if (body === 'lined') for (let y = ty + 26; y < sy - 10; y += 24) hl(y, bx0, bx1);
      else if (body === 'grid') { for (let x = bx0; x <= bx1; x += 20) vl(x, ty, sy); for (let y = ty; y <= sy; y += 20) hl(y, bx0, bx1); }
      else for (let x = bx0 + 6; x <= bx1; x += 20) for (let y = ty + 16; y < sy; y += 20) dotsAt(x, y);
      ctx.strokeStyle = ac; vl(cx, ty, sy); hl(sy, 30, w - 30); if (!big) hl(ty, 30, w - 30); ctx.strokeStyle = lc;
      ctx.fillStyle = tx; ctx.fillText(right ? 'NOTLAR' : 'İPUÇLARI', right ? 34 : 34, ty + 14); ctx.fillText(right ? 'İPUÇLARI' : 'NOTLAR', cx + 6, ty + 14); ctx.fillText('ÖZET', 34, sy + 16); ctx.fillStyle = lc;
    } else if (t === 'lined') rows(24);
    else if (t === 'lined2') rows(32);
    else if (t === 'lined3') rows(17, 56, 36);
    else if (t === 'margin') { rows(24); ctx.strokeStyle = ac; vl(62, 0, h); ctx.strokeStyle = lc; }
    else if (t === 'grid') { for (let x = 30; x <= w - 30; x += 20) vl(x); for (let y = 30; y <= h - 30; y += 20) hl(y, 30, w - 30); }
    else if (t === 'grid2') { for (let x = 30; x <= w - 30; x += 12) vl(x); for (let y = 30; y <= h - 30; y += 12) hl(y, 30, w - 30); }
    else if (t === 'dots') { for (let x = 36; x <= w - 30; x += 20) for (let y = 36; y <= h - 30; y += 20) dotsAt(x, y); }
    else if (t === 'iso') { let r = 0; for (let y = 36; y <= h - 30; y += 17.3, r++) for (let x = 36 + (r % 2 ? 10 : 0); x <= w - 30; x += 20) dotsAt(x, y); }
    else if (t === 'cornell') {
      const cx = w * .3; vl(cx, 70, h - 120); hl(h - 120, 30, w - 30); hl(70, 30, w - 30);
      for (let y = 96; y < h - 130; y += 24) hl(y, cx + 8, w - 30);
      ctx.fillStyle = tx; ctx.fillText('İPUÇLARI', 34, 84); ctx.fillText('NOTLAR', cx + 12, 84); ctx.fillText('ÖZET', 34, h - 106); ctx.fillStyle = lc;
    } else if (t === 'todo') {
      ctx.fillStyle = tx; ctx.font = '700 15px system-ui,sans-serif'; ctx.fillText('Yapılacaklar', 36, 50); ctx.fillStyle = lc;
      for (let y = 84; y < h - 40; y += 28) { ctx.strokeRect(38, y - 13, 13, 13); hl(y, 62, w - 36); }
    } else if (t === 'weekly') {
      const names = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'], top = 50, bh = (h - top - 30) / 7;
      ctx.fillStyle = tx;
      names.forEach((n, i) => { const y = top + i * bh; hl(y, 30, w - 30); ctx.fillText(n, 36, y + 14); });
      hl(h - 30, 30, w - 30); ctx.fillStyle = lc;
    } else if (t === 'month') {
      const L = 30, T = 70, cw = (w - 60) / 7, ch = (h - T - 40) / 6, n = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
      ctx.fillStyle = tx; n.forEach((s, i) => ctx.fillText(s, L + i * cw + cw / 2 - 6, T - 8)); ctx.fillStyle = lc;
      for (let i = 0; i <= 7; i++) vl(L + i * cw, T, T + 6 * ch); for (let j = 0; j <= 6; j++) hl(T + j * ch, L, L + 7 * cw);
    } else if (t === 'music') {
      for (let y = 60; y < h - 70; y += 62) for (let k = 0; k < 5; k++) hl(y + k * 8, 30, w - 30);
    } else if (t === 'calli') {
      for (let y = 60; y < h - 70; y += 54) { hl(y); ctx.strokeStyle = ac; hl(y + 12); hl(y + 24); ctx.strokeStyle = lc; hl(y + 36); }
    } else if (t === 'story') {
      const cw = (w - 84) / 2, ch = (h - 120) / 3;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const x = 30 + c * (cw + 24), y = 40 + r * (ch + 20); ctx.strokeRect(x, y, cw, ch * .66); hl(y + ch * .66 + 14, x, x + cw); hl(y + ch * .66 + 28, x, x + cw); }
    }
  }

  /* ---------------------------------------------------------------- kapaklar */
  const CSTYLES = [['solid', 'Düz'], ['gradient', 'Geçişli'], ['stripes', 'Çizgili'], ['dots', 'Puantiye'], ['waves', 'Dalga'], ['grid', 'Kareli'], ['spots', 'Benekli'], ['image', 'Kendi görselim'],
    ['leopard', 'Leopar'], ['zigzag', 'Zikzak'], ['tri', 'Üçgenler'], ['circles', 'Daireler'], ['scales', 'Pul'], ['stars', 'Yıldızlar'], ['hearts', 'Kalpler'], ['leaves', 'Yapraklar'], ['flowers', 'Çiçekler'], ['marble', 'Mermer'], ['watercolor', 'Suluboya'],
    ['mountains', 'Dağlar'], ['sunset', 'Gün batımı'], ['sea', 'Okyanus'], ['night', 'Gece'], ['desert', 'Çöl'],
    ['sunrays', 'Retro güneş'], ['rainbow', 'Gökkuşağı'], ['confetti', 'Konfeti'], ['bauhaus', 'Bauhaus'], ['checker', 'Dama'], ['diamonds', 'Baklava']];
  const CCATS = [
    ['Temel', ['solid', 'gradient', 'stripes', 'dots', 'waves', 'grid', 'spots', 'image']],
    ['Desenler', ['leopard', 'zigzag', 'tri', 'circles', 'scales', 'stars', 'hearts', 'leaves', 'flowers', 'marble', 'watercolor']],
    ['Manzara', ['mountains', 'sunset', 'sea', 'night', 'desert']],
    ['Grafik', ['sunrays', 'rainbow', 'confetti', 'bauhaus', 'checker', 'diamonds']]
  ];
  const CCOLORS = [['#7a2b4f', '#e58bb0'], ['#2b3a7a', '#7aa2f0'], ['#1f6f5c', '#8fe0c0'], ['#8a4b1f', '#f0b97a'], ['#3b2f57', '#c4a5f0'], ['#a8324a', '#ffb3b3'], ['#2c2f36', '#8a93a6'], ['#d9a441', '#fff1c4'], ['#e87aa3', '#ffd6e5'], ['#4aa3c9', '#d8f1ff']];

  /* ---- yeni kapak desenleri (renkler c1/c2'ye göre değişir) ---- */
  const okHex = h => /^#[0-9a-f]{6}$/i.test(h || '');
  const mixc = (a, b, t) => { if (!okHex(a)) a = '#7a2b4f'; if (!okHex(b)) b = '#e58bb0'; const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(sh => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t).toString(16).padStart(2, '0')).join(''); };
  const hexA = (h, a) => { if (!okHex(h)) h = '#888888'; const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const star5 = (c, x, y, r, rot) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); };
  const heart = (c, x, y, r) => { c.beginPath(); c.moveTo(x, y + r * .9); c.bezierCurveTo(x - r * 1.6, y - r * .1, x - r * .7, y - r * 1.1, x, y - r * .35); c.bezierCurveTo(x + r * .7, y - r * 1.1, x + r * 1.6, y - r * .1, x, y + r * .9); c.closePath(); };
  const lin = (c, h, c0, c1_, y0 = 0, y1 = h) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1_); c.fillStyle = g; return g; };
  const COVERFX = {
    leopard(c, w, h, c1, c2, u, R) {
      c.fillStyle = mixc(c2, '#ffffff', .45); c.fillRect(0, 0, w, h);
      const step = 44 * u; for (let y = -step / 2, r = 0; y < h + step; y += step * .9, r++) for (let x = -step / 2 + (r % 2 ? step / 2 : 0); x < w + step; x += step) {
        const px = x + (R() - .5) * 14 * u, py = y + (R() - .5) * 14 * u, rx = (11 + R() * 6) * u, ry = rx * (.7 + R() * .4), rot = R() * 3;
        c.save(); c.translate(px, py); c.rotate(rot);
        c.fillStyle = mixc(c1, '#000000', .25); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, 6.2832); c.fill();
        c.fillStyle = mixc(c2, c1, .35); c.beginPath(); c.ellipse(-rx * .08, -ry * .08, rx * .62, ry * .6, 0, 0, 6.2832); c.fill();
        c.strokeStyle = mixc(c1, '#000000', .35); c.lineWidth = 3 * u; c.beginPath(); c.arc(0, 0, rx * 1.15, 3.4, 5.4); c.stroke(); c.restore();
      }
    },
    zigzag(c, w, h, c1, c2, u) {
      lin(c, h, c1, mixc(c1, c2, .45)); c.fillRect(0, 0, w, h); c.strokeStyle = hexA(c2, .55); c.lineWidth = 5 * u; c.lineJoin = 'round';
      for (let y = 20 * u; y < h + 30 * u; y += 26 * u) { c.beginPath(); for (let x = -20 * u, k = 0; x < w + 30 * u; x += 20 * u, k++) c.lineTo(x, y + (k % 2 ? 9 * u : -9 * u)); c.stroke(); }
    },
    tri(c, w, h, c1, c2, u, R) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const s = 56 * u;
      for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) {
        c.fillStyle = mixc(c1, c2, R() * .9); c.beginPath(); c.moveTo(x, y); c.lineTo(x + s, y); c.lineTo(x, y + s); c.fill();
        c.fillStyle = mixc(c1, c2, R() * .9); c.beginPath(); c.moveTo(x + s, y); c.lineTo(x + s, y + s); c.lineTo(x, y + s); c.fill();
      }
    },
    circles(c, w, h, c1, c2, u) {
      lin(c, h, c1, mixc(c1, '#000000', .25)); c.fillRect(0, 0, w, h); c.lineWidth = 6 * u;
      [[0, 0], [w, h]].forEach(([cx, cy]) => { for (let r = 30 * u, i = 0; r < w * 1.6; r += 34 * u, i++) { c.strokeStyle = hexA(c2, .42 - Math.min(.3, i * .03)); c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.stroke(); } });
    },
    scales(c, w, h, c1, c2, u) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const r = 26 * u; c.lineWidth = 2.5 * u;
      for (let y = 0, row = 0; y < h + r; y += r * .55, row++) for (let x = -r + (row % 2 ? r : 0); x < w + r; x += r * 2) {
        c.fillStyle = mixc(c1, c2, (row % 5) / 8 + .1); c.strokeStyle = hexA('#000000', .18); c.beginPath(); c.arc(x, y, r, 0, Math.PI); c.fill(); c.stroke();
      }
    },
    stars(c, w, h, c1, c2, u, R) {
      lin(c, h, c1, mixc(c1, '#000000', .3)); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { c.fillStyle = hexA(R() > .5 ? c2 : '#ffffff', .35 + R() * .4); star5(c, R() * w, R() * h, (6 + R() * 16) * u, R() * 1.2); c.fill(); }
    },
    hearts(c, w, h, c1, c2, u, R) {
      c.fillStyle = mixc(c1, '#ffffff', .1); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { c.fillStyle = hexA(R() > .4 ? c2 : '#ffffff', .3 + R() * .4); heart(c, R() * w, R() * h, (7 + R() * 16) * u); c.fill(); }
    },
    leaves(c, w, h, c1, c2, u, R) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 44; i++) {
        const x = R() * w, y = R() * h, L = (22 + R() * 28) * u, a = R() * 6.2832;
        c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = hexA(mixc(c2, c1, R() * .5), .6);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .45, L, 0); c.quadraticCurveTo(L * .5, L * .45, 0, 0); c.fill();
        c.strokeStyle = hexA(c1, .5); c.lineWidth = 1.5 * u; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * .9, 0); c.stroke(); c.restore();
      }
    },
    flowers(c, w, h, c1, c2, u, R) {
      c.fillStyle = mixc(c1, '#ffffff', .12); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) {
        const x = R() * w, y = R() * h, r = (8 + R() * 11) * u, col = R() > .5 ? c2 : '#ffffff';
        c.fillStyle = hexA(col, .6); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.beginPath(); c.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * .72, 0, 6.2832); c.fill(); }
        c.fillStyle = hexA('#f4c542', .95); c.beginPath(); c.arc(x, y, r * .5, 0, 6.2832); c.fill();
      }
    },
    marble(c, w, h, c1, c2, u, R) {
      c.fillStyle = mixc(c2, '#ffffff', .8); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        c.strokeStyle = hexA(i % 2 ? c1 : c2, .22 + R() * .3); c.lineWidth = (1 + R() * 4) * u; c.beginPath();
        let x = R() * w, y = -10; c.moveTo(x, y);
        while (y < h + 20) { const nx = x + (R() - .5) * 120 * u, ny = y + (40 + R() * 70) * u; c.bezierCurveTo(x + (R() - .5) * 90 * u, y + 20 * u, nx + (R() - .5) * 90 * u, ny - 20 * u, nx, ny); x = nx; y = ny; }
        c.stroke();
      }
      for (let i = 0; i < 4; i++) { const g = c.createRadialGradient(R() * w, R() * h, 0, R() * w, R() * h, 150 * u); g.addColorStop(0, hexA(c1, .12)); g.addColorStop(1, hexA(c1, 0)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    },
    watercolor(c, w, h, c1, c2, u, R) {
      c.fillStyle = mixc(c2, '#ffffff', .78); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const x = R() * w, y = R() * h, r = (90 + R() * 130) * u, g = c.createRadialGradient(x, y, r * .1, x, y, r); const col = i % 2 ? c1 : c2; g.addColorStop(0, hexA(col, .5)); g.addColorStop(.7, hexA(col, .22)); g.addColorStop(1, hexA(col, 0)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    },
    mountains(c, w, h, c1, c2, u, R) {
      lin(c, h, mixc(c2, '#ffffff', .15), mixc(c2, '#ffffff', .75)); c.fillRect(0, 0, w, h);
      c.fillStyle = hexA('#ffffff', .85); c.beginPath(); c.arc(w * .72, h * .26, 34 * u, 0, 6.2832); c.fill();
      for (let L = 0; L < 4; L++) {
        const base = h * (.5 + L * .12), amp = (110 - L * 18) * u; c.fillStyle = mixc(c1, '#000000', .5 - L * .13); c.beginPath(); c.moveTo(0, h);
        let x = 0; while (x <= w + 40 * u) { c.lineTo(x, base - (R() * .6 + .4) * amp * (L % 2 ? .6 : 1)); x += (40 + R() * 40) * u; } c.lineTo(w, h); c.closePath(); c.fill();
      }
    },
    sunset(c, w, h, c1, c2, u) {
      const g = c.createLinearGradient(0, 0, 0, h * .7); g.addColorStop(0, c1); g.addColorStop(1, c2); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = hexA('#ffffff', .9); c.beginPath(); c.arc(w / 2, h * .62, 62 * u, Math.PI, 0); c.fill();
      c.fillStyle = mixc(c1, '#000000', .55); c.fillRect(0, h * .62, w, h);
      c.fillStyle = hexA('#ffffff', .35); for (let i = 0; i < 7; i++) c.fillRect(w / 2 - (60 - i * 7) * u, h * .64 + i * 18 * u, (120 - i * 14) * u, 5 * u);
    },
    sea(c, w, h, c1, c2, u) {
      lin(c, h, mixc(c2, '#ffffff', .5), c1); c.fillRect(0, 0, w, h);
      for (let L = 0; L < 8; L++) { const y = h * .3 + L * h * .09; c.fillStyle = hexA(mixc(c2, c1, L / 8), .5 + L * .05); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 6) c.lineTo(x, y + Math.sin(x / (30 * u) + L * 1.3) * 9 * u); c.lineTo(w, h); c.closePath(); c.fill(); }
    },
    night(c, w, h, c1, c2, u, R) {
      lin(c, h, mixc(c1, '#000000', .65), mixc(c1, '#000000', .1)); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { c.fillStyle = hexA('#ffffff', .3 + R() * .6); c.beginPath(); c.arc(R() * w, R() * h * .8, (.8 + R() * 1.6) * u, 0, 6.2832); c.fill(); }
      c.fillStyle = mixc(c2, '#ffffff', .7); c.beginPath(); c.arc(w * .68, h * .22, 40 * u, 0, 6.2832); c.fill();
      c.fillStyle = mixc(c1, '#000000', .55); c.beginPath(); c.arc(w * .68 + 16 * u, h * .22 - 8 * u, 36 * u, 0, 6.2832); c.fill();
    },
    desert(c, w, h, c1, c2, u) {
      lin(c, h, mixc(c2, '#ffffff', .2), mixc(c2, '#ffffff', .85)); c.fillRect(0, 0, w, h);
      c.fillStyle = hexA('#ffffff', .85); c.beginPath(); c.arc(w * .3, h * .24, 30 * u, 0, 6.2832); c.fill();
      for (let L = 0; L < 4; L++) { const y = h * (.5 + L * .13); c.fillStyle = mixc(c1, c2, .55 - L * .18); c.beginPath(); c.moveTo(0, h); c.lineTo(0, y); c.bezierCurveTo(w * .3, y - 60 * u, w * .6, y + 50 * u, w, y - 20 * u); c.lineTo(w, h); c.closePath(); c.fill(); }
    },
    sunrays(c, w, h, c1, c2, u) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const cx = w / 2, cy = h * .6, n = 24;
      for (let i = 0; i < n; i += 2) { const a0 = i * Math.PI * 2 / n, a1 = (i + 1) * Math.PI * 2 / n; c.fillStyle = hexA(c2, .26); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a0) * h * 1.5, cy + Math.sin(a0) * h * 1.5); c.lineTo(cx + Math.cos(a1) * h * 1.5, cy + Math.sin(a1) * h * 1.5); c.fill(); }
      c.fillStyle = c2; c.beginPath(); c.arc(cx, cy, 70 * u, 0, 6.2832); c.fill(); c.fillStyle = mixc(c2, '#ffffff', .5); c.beginPath(); c.arc(cx, cy, 44 * u, 0, 6.2832); c.fill();
    },
    rainbow(c, w, h, c1, c2, u) {
      c.fillStyle = mixc(c2, '#ffffff', .72); c.fillRect(0, 0, w, h); const cols = ['#e5585b', '#f2a14a', '#f2d24a', '#6cc07a', '#4f93d6', '#8a67c9'];
      c.lineWidth = 22 * u; cols.forEach((col, i) => { c.strokeStyle = col; c.globalAlpha = .85; c.beginPath(); c.arc(w / 2, h * .72, (150 - i * 22) * u, Math.PI, 0); c.stroke(); }); c.globalAlpha = 1;
      c.fillStyle = hexA('#ffffff', .9); [[w * .22, h * .73], [w * .78, h * .73]].forEach(([x, y]) => { for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + (k - 1) * 22 * u, y - (k === 1 ? 14 * u : 0), 22 * u, 0, 6.2832); c.fill(); } });
    },
    confetti(c, w, h, c1, c2, u, R) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const pal = [c2, '#ffffff', mixc(c2, '#f4c542', .5), mixc(c1, '#ffffff', .5)];
      for (let i = 0; i < 120; i++) { c.save(); c.translate(R() * w, R() * h); c.rotate(R() * 3.2); c.fillStyle = hexA(pal[i % pal.length], .85); if (i % 3) c.fillRect(-6 * u, -2.5 * u, 12 * u, 5 * u); else { c.beginPath(); c.arc(0, 0, 4 * u, 0, 6.2832); c.fill(); } c.restore(); }
    },
    bauhaus(c, w, h, c1, c2, u) {
      c.fillStyle = mixc(c2, '#ffffff', .8); c.fillRect(0, 0, w, h);
      c.fillStyle = c1; c.beginPath(); c.arc(w * .38, h * .3, 96 * u, 0, 6.2832); c.fill();
      c.fillStyle = c2; c.fillRect(w * .5, h * .38, w * .42, w * .42); c.fillStyle = '#2b2b33'; c.beginPath(); c.moveTo(w * .08, h * .85); c.lineTo(w * .5, h * .55); c.lineTo(w * .5, h * .85); c.fill();
      c.fillStyle = '#f4c542'; c.beginPath(); c.arc(w * .75, h * .8, 46 * u, Math.PI, 0); c.fill();
    },
    checker(c, w, h, c1, c2, u) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const s = 42 * u; c.fillStyle = hexA(c2, .55);
      for (let y = 0, r = 0; y < h; y += s, r++) for (let x = (r % 2) * s; x < w; x += s * 2) c.fillRect(x, y, s, s);
    },
    diamonds(c, w, h, c1, c2, u) {
      c.fillStyle = c1; c.fillRect(0, 0, w, h); const s = 40 * u;
      for (let y = -s, r = 0; y < h + s; y += s, r++) for (let x = (r % 2) * s; x < w + s; x += s * 2) { c.fillStyle = hexA(c2, r % 4 < 2 ? .5 : .28); c.beginPath(); c.moveTo(x, y - s * .9); c.lineTo(x + s * .8, y); c.lineTo(x, y + s * .9); c.lineTo(x - s * .8, y); c.fill(); }
    }
  };
  const rnd = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  async function loadBmp(id) {
    try { const b = await imgGet(id); if (!b) return null; return await createImageBitmap(b); } catch (_) { return null; }
  }
  async function drawCover(ctx, w, h, cv) {
    const c1 = cv.c1 || '#7a2b4f', c2 = cv.c2 || '#e58bb0', st = cv.style || 'solid';
    ctx.save(); ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    if (st === 'gradient') { const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
    else if (st === 'stripes') { ctx.fillStyle = c2; ctx.globalAlpha = .28; for (let x = -h; x < w + h; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 12, 0); ctx.lineTo(x + 12 + h, h); ctx.lineTo(x + h, h); ctx.fill(); } }
    else if (st === 'dots') { ctx.fillStyle = c2; ctx.globalAlpha = .35; for (let y = 14, r = 0; y < h; y += 22, r++) for (let x = 14 + (r % 2 ? 11 : 0); x < w; x += 22) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.2832); ctx.fill(); } }
    else if (st === 'waves') { ctx.strokeStyle = c2; ctx.globalAlpha = .4; ctx.lineWidth = 3; for (let y = 20; y < h + 20; y += 22) { ctx.beginPath(); for (let x = 0; x <= w; x += 6) ctx.lineTo(x, y + Math.sin(x / 22 + y / 30) * 8); ctx.stroke(); } }
    else if (st === 'grid') { ctx.strokeStyle = c2; ctx.globalAlpha = .3; ctx.lineWidth = 1; for (let x = 0; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } for (let y = 0; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); } }
    else if (st === 'spots') { const R = rnd(7); ctx.fillStyle = c2; ctx.globalAlpha = .4; for (let i = 0; i < 70; i++) { const x = R() * w, y = R() * h, r = 8 + R() * 18; ctx.beginPath(); ctx.ellipse(x, y, r, r * (.6 + R() * .5), R() * 3, 0, 6.2832); ctx.fill(); } }
    else if (COVERFX[st]) { COVERFX[st](ctx, w, h, c1, c2, w / 420, rnd(11)); }
    else if (st === 'image' && cv.img) {
      const bm = await loadBmp(cv.img);
      if (bm) { const s = Math.max(w / bm.width, h / bm.height), dw = bm.width * s, dh = bm.height * s; ctx.drawImage(bm, (w - dw) / 2, (h - dh) / 2, dw, dh); }
    }
    ctx.restore();
    // hafif ışık
    const sh = ctx.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(0,0,0,.22)'); sh.addColorStop(.06, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.08)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
    if (cv.spiral === true) {
      for (let y = 22; y < h - 10; y += 19) {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(26, y, 3.2, 0, 6.2832); ctx.fill();
        const g = ctx.createLinearGradient(0, y - 3, 0, y + 3); g.addColorStop(0, '#f2f2f6'); g.addColorStop(.5, '#9ca0ad'); g.addColorStop(1, '#595c68');
        ctx.fillStyle = g; ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(8, y - 2.4, 36, 4.8, 2.4) : ctx.rect(8, y - 2.4, 36, 4.8)); ctx.fill();
      }
    }
    if (cv.title) {
      const tc = cv.tcolor || (lum(c1) < .55 || st === 'image' ? '#ffffff' : '#2a2430');
      ctx.fillStyle = tc; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (st === 'image') { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; }
      let fs = Math.min(46, w * .13); ctx.font = `800 ${fs}px "Inter",system-ui,sans-serif`;
      while (ctx.measureText(cv.title).width > w - 90 && fs > 14) { fs -= 2; ctx.font = `800 ${fs}px "Inter",system-ui,sans-serif`; }
      ctx.fillText(cv.title, w / 2 + 14, h * .42);
      if (cv.sub) { ctx.font = `600 ${Math.max(12, fs * .42)}px "Inter",system-ui,sans-serif`; ctx.globalAlpha = .85; ctx.fillText(cv.sub, w / 2 + 14, h * .42 + fs * .85); ctx.globalAlpha = 1; }
      ctx.shadowBlur = 0; ctx.textAlign = 'start';
    }
  }

  /* ---------------------------------------------------------------- görsel deposu (studio ile aynı IDB) */
  const imgDb = () => new Promise((res, rej) => { const r = indexedDB.open('ajanda-images-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('images'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function imgGet(id) { try { const d = await imgDb(); return await new Promise(res => { const q = d.transaction('images').objectStore('images').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (_) { return null; } }
  async function imgPut(id, blob) { const d = await imgDb(); return new Promise((res, rej) => { const tx = d.transaction('images', 'readwrite'); tx.objectStore('images').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
  async function shrinkImage(file, max = 1400) {
    const bm = await createImageBitmap(file), s = Math.min(1, max / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
  }
  const newImgId = () => 'cv-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------------------------------------------------------------- sayfa haritası + sanal belge */
  const loadMap = () => { try { const m = JSON.parse(localStorage.getItem(MAPKEY) || 'null'); return m && Array.isArray(m.pages) ? m : null; } catch (_) { return null; } };

  // Dışarıdan eklenen PDF (kitap vb.): sayfa kutusu PDF'in kendi oranını alır, kapakta/sayfalarda beyaz bant kalmaz.
  // Yazı/nesne koordinatları sayfa kutusuna göre tutulduğu için oran yalnızca henüz not alınmamış defterlerde değiştirilir;
  // karar defter başına saklanır (sonradan yazı eklenince oran değişmez, yazılar kaymaz).
  async function realAspect(inner) {
    let id = 'default'; try { id = localStorage.getItem('ajanda-active-doc') || 'default'; } catch (_) {}
    const K = 'ajanda-ar-v1:' + id;
    let ar = null; try { ar = localStorage.getItem(K); } catch (_) {}
    if (ar == null) {
      try { if (window.ajandaInkReady) await window.ajandaInkReady; } catch (_) {}
      let used = false;
      try { const ink = JSON.parse(localStorage.getItem('ajanda-ink-v1') || '{}'); used = Object.values(ink).some(a => Array.isArray(a) && a.length); } catch (_) {}
      try { const ob = JSON.parse(localStorage.getItem('ajanda-studio-objects-v1') || '{}'); used = used || Object.values(ob).some(a => Array.isArray(a) && a.length); } catch (_) {}
      if (used) ar = '0';
      else { try { const v = (await inner.getPage(1)).getViewport({ scale: 1 }); const r = v.width / v.height; ar = (r > .3 && r < 3) ? r.toFixed(5) : '0'; } catch (_) { ar = '0'; } }
      try { localStorage.setItem(K, ar); } catch (_) {}
    }
    const de = document.documentElement;
    if (ar && ar !== '0') { de.style.setProperty('--pg-ar', ar); document.body.classList.add('aj-ar'); de.dataset.arBook = '1'; }
    else if (de.dataset.arBook) { de.style.removeProperty('--pg-ar'); document.body.classList.remove('aj-ar'); delete de.dataset.arBook; }   // eski defter: başka kitabın oranı ona taşınmaz
  }
  window.ajandaWrapPdf = async function (inner) {
    const map = loadMap(); if (!map) { window.ajandaPageMap = null; await realAspect(inner); return inner; }
    let base = { width: 420, height: 595 };
    try { const p1 = await inner.getPage(1), v = p1.getViewport({ scale: 1 }); base = { width: v.width, height: v.height }; } catch (_) {}
    window.ajandaPageMap = map;
    document.documentElement.style.setProperty('--pg-ar', (base.width / base.height).toFixed(5)); document.body.classList.add('aj-ar'); delete document.documentElement.dataset.arBook;
    const fake = e => ({
      getViewport: ({ scale = 1 } = {}) => ({ width: base.width * scale, height: base.height * scale, scale, rotation: 0, viewBox: [0, 0, base.width, base.height], convertToViewportRectangle: r => [r[0] * scale, (base.height - r[1]) * scale, r[2] * scale, (base.height - r[3]) * scale] }),
      getAnnotations: async () => (e.k === 'pl' && window.ajandaPlanner) ? window.ajandaPlanner.annots(e, map.pages.indexOf(e) + 1, map, base.width, base.height) : [],
      render({ canvasContext: ctx, viewport, transform }) {
        let dead = false;
        const promise = (async () => {
          ctx.save();
          if (transform) ctx.transform(transform[0], transform[1], transform[2], transform[3], transform[4], transform[5]);
          ctx.beginPath(); ctx.rect(0, 0, viewport.width, viewport.height); ctx.clip();
          ctx.scale(viewport.scale, viewport.scale);
          if (e.k === 'pl' && window.ajandaPlanner) window.ajandaPlanner.render(ctx, e, base.width, base.height, map);
          else if (e.k === 'c') await drawCover(ctx, base.width, base.height, map.cover || {});
          else drawPaper(ctx, e, base.width, base.height);
          ctx.restore();
          if (dead) { const err = new Error('iptal'); err.name = 'RenderingCancelledException'; throw err; }
        })();
        return { promise, cancel() { dead = true; } };
      }
    });
    const doc = new Proxy(inner, {
      get(t, p) {
        if (p === 'numPages') return map.pages.length;
        if (p === 'getPage') return async n => { const e = map.pages[n - 1]; if (!e) throw new Error('sayfa yok'); return e.k === 'p' ? inner.getPage(e.n) : fake(e); };
        if (p === 'getPageIndex') return async ref => { const i = await inner.getPageIndex(ref); const k = map.pages.findIndex(e => e.k === 'p' && e.n === i + 1); return k < 0 ? 0 : k; };
        const v = t[p]; return typeof v === 'function' ? v.bind(t) : v;
      }
    });
    const go = Number(sessionStorage.getItem('ajanda-goto') || 0);
    if (go) { sessionStorage.removeItem('ajanda-goto'); const iv = setInterval(() => { if (window.ajandaGoTo) { clearInterval(iv); setTimeout(() => window.ajandaGoTo(go), 300); } }, 250); setTimeout(() => clearInterval(iv), 8000); }
    return doc;
  };

  /* ---------------------------------------------------------------- yardımcılar: arayüz */
  const css = `
  #ajPg{position:fixed;inset:0;z-index:100001;background:rgba(30,24,34,.46);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,sans-serif}
  #ajPg.open{display:flex}
  #ajPg .sheet{width:min(520px,100%);max-height:88vh;overflow:auto;background:var(--panel,#fff);color:var(--ink,#222);border-radius:22px 22px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.25)}
  #ajPg h3{margin:2px 0 12px;font-size:17px}
  #ajPg .it{display:flex;align-items:center;gap:10px;width:100%;padding:13px 12px;border:0;background:transparent;color:inherit;font:600 15px inherit;text-align:left;border-radius:12px;cursor:pointer}
  #ajPg .it:active,#ajPg .it:hover{background:rgba(120,110,160,.12)}
  #ajPg .it.bad{color:#d1344f}
  #ajPg .it[disabled]{opacity:.35;pointer-events:none}
  .pgw label{display:block;margin:14px 0 6px;font:600 13px inherit;opacity:.65}
  .pgw .row{display:flex;flex-wrap:wrap;gap:8px}
  .pgw .pv{display:flex;gap:12px;align-items:flex-start}
  .pgw canvas.pvc{border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);background:#fff}
  .pgw .chip{padding:8px 12px;border-radius:99px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:inherit;font:600 13px inherit;cursor:pointer}
  .pgw .chip.on{background:var(--accent,#5b4be0);color:#fff;border-color:transparent}
  .pgw .sw{width:30px;height:30px;border-radius:50%;border:2px solid transparent;box-shadow:0 0 0 1px rgba(0,0,0,.18);cursor:pointer}
  .pgw .sw.on{border-color:var(--accent,#5b4be0);box-shadow:0 0 0 2px var(--accent,#5b4be0)}
  .pgw .pp{width:78px;cursor:pointer;text-align:center;font:600 11px inherit}
  .pgw .pp canvas{width:78px;border-radius:6px;border:2px solid transparent;box-shadow:0 2px 8px rgba(0,0,0,.2);display:block;margin-bottom:4px}
  .pgw .pp.on canvas{border-color:var(--accent,#5b4be0)}
  .pgw input[type=text]{width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:inherit;font:600 15px inherit;box-sizing:border-box}
  .pgw .btns{display:flex;gap:10px;margin-top:18px;position:sticky;bottom:-18px;padding:12px 0 4px;background:var(--panel,#fff)}.pgw .btns button{flex:1;padding:13px;border-radius:14px;border:0;font:700 15px inherit;cursor:pointer;background:rgba(120,110,160,.14);color:inherit}
  .pgw .btns .pri{background:var(--accent,#5b4be0);color:#fff}
  .aj-cell .pgm{position:absolute;bottom:22px;right:2px;width:30px;height:30px;border:0;border-radius:50%;background:rgba(255,253,249,.92);font-size:17px;line-height:30px;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25);color:#333}
  `;
  const arcss = '#reader .bookViewport{box-sizing:border-box;min-height:0!important;padding-top:var(--uit,92px);padding-bottom:var(--uib,58px)}body{--uit:92px;--uib:58px;--uih:174px}body.bar-min:not(.reading){--uit:52px;--uih:134px}body.reading{--uit:18px;--uih:100px}@media (max-height:560px){.workspace{min-height:0!important}}.book.cover .pdfPage{transform:scale(1.007)}.book.cover{width:fit-content!important;max-width:100%}.book.cover .page:first-child{height:min(calc(100dvh - var(--uih,206px)),calc((100vw - 24px) / var(--pg-ar,.625)),1100px)!important}.book:not(.cover){width:min(100%,calc(2 * (100dvh - var(--uih,206px)) * var(--pg-ar,.625) + 10px))!important}.book:not(.cover) .page{width:min(50%,calc((100dvh - var(--uih,206px)) * var(--pg-ar,.625)))!important;max-height:calc(100dvh - var(--uih,206px))!important}body.aj-ar .page{aspect-ratio:var(--pg-ar)!important}body.aj-ar .book.cover .page:first-child{aspect-ratio:var(--pg-ar)!important}.aj-cell .th{aspect-ratio:var(--pg-ar,800/1280)!important}.pgw .mi{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto;vertical-align:-4px}.pgw .it .mi{margin-right:2px}.aj-selbar .mi{width:16px;height:16px;vertical-align:-3px;margin-right:4px}';
  const st = document.createElement('style'); st.textContent = css + arcss; document.head.appendChild(st);

  const PI_P = {
    plus: '<path d="M12 5v14M5 12h14"/>', before: '<path d="M4 5v14"/><path d="M9 12h11M13 8l-4 4 4 4"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', paper: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4M9 13h6M9 16.5h6"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>', palette: '<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-1.2-1-1.5-1-2.7 0-.9.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', check: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.5 2.5 4.5-5"/>',
    tostart: '<path d="M5 5v14M19 12H9M13 8l-4 4 4 4"/>', toend: '<path d="M19 5v14M5 12h10M11 8l4 4-4 4"/>', moveto: '<path d="M4 12h13M13 7l5 5-5 5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', all: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8M12 8v8"/>'
  };
  const EMO = { '➕': 'plus', '⬅️': 'before', '⬅': 'before', '⎘': 'copy', '◀': 'left', '▶': 'right', '📄': 'paper', '🗑': 'trash', '🎨': 'palette', '🎙': 'mic', '🔍': 'search', '☑': 'check', '⇤': 'tostart', '⇥': 'toend', '↦': 'moveto', '✕': 'close' };
  const PI = n => '<svg class="mi" viewBox="0 0 24 24">' + PI_P[n] + '</svg>';
  function fixEmoji(root) {
    root.querySelectorAll('button').forEach(b => {
      const t = b.firstChild; if (!t || t.nodeType !== 3) return;
      const m = Object.keys(EMO).find(k => t.nodeValue.trimStart().startsWith(k)); if (!m) return;
      const rest = t.nodeValue.trimStart().slice(m.length).trim(); const span = document.createElement('span'); span.innerHTML = PI(EMO[m]);
      b.insertBefore(span.firstChild, t); t.nodeValue = rest ? ' ' + rest : '';
      if (b.classList.contains('it')) b.style.gap = '10px';
    });
  }
  let host = null;
  function sheet(build) {
    return new Promise(resolve => {
      if (!host) { host = document.createElement('div'); host.id = 'ajPg'; document.body.appendChild(host); }
      host.innerHTML = '<div class="sheet pgw"></div>'; const box = host.firstChild;
      const done = v => { host.classList.remove('open'); resolve(v); };
      host.onclick = e => { if (e.target === host) done(null); };
      build(box, done); fixEmoji(box); host.classList.add('open');
    });
  }
  const el = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function miniPaper(e, wpx = 78) {
    const c = document.createElement('canvas'), W = 420, H = 595, k = 2; c.width = wpx * k; c.height = Math.round(wpx * k * H / W);
    const x = c.getContext('2d'); x.scale(c.width / W, c.width / W); drawPaper(x, e, W, H); return c;
  }

  /* paper seçici bileşeni: kategoriler, renk şeritleri ve yatay şablon sıraları */
  const pgcss = `
  .pgal .cat{margin:4px 0 6px}
  .pgal .ch{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin:14px 2px 8px}
  .pgal .ch b{font:700 16px system-ui;min-width:92px}
  .pgal .sws{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
  .pgal .sws i{width:26px;height:26px;border-radius:9px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.18);position:relative;cursor:pointer;display:block}
  .pgal .sws i.on::after{content:"";position:absolute;left:8px;top:4px;width:7px;height:12px;border:solid #3b7bc6;border-width:0 2.5px 2.5px 0;transform:rotate(40deg)}
  .pgal .sws i.dk.on::after{border-color:#fff}
  .pgal .more{border:0;background:none;color:#3b7bc6;font:600 14px system-ui;cursor:pointer;padding:4px 2px}
  .pgal .hs{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 8px;-webkit-overflow-scrolling:touch}
  .pgal .it2{flex:0 0 auto;width:96px;text-align:center;font:500 13px system-ui;cursor:pointer;position:relative;color:inherit}
  .pgal .it2 canvas{width:96px;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.18);margin-bottom:6px;border:2px solid transparent;box-sizing:border-box}
  .pgal .it2.on canvas{border-color:#3b7bc6}
  .pgal .it2.on::after{content:"✓";position:absolute;left:50%;top:60px;margin-left:-16px;width:32px;height:32px;border-radius:50%;background:#3b7bc6;color:#fff;font:700 17px/32px system-ui;box-shadow:0 0 0 3px #fff}
  `;
  const pgst = document.createElement('style'); pgst.textContent = pgcss; document.head.appendChild(pgst);
  function paperPicker(box, state, onChange) {
    const mk = () => {
      const sc = [...box.querySelectorAll('.hs')].map(e => e.scrollLeft);
      const custom = PCOLORS.indexOf(state.bg) < 0 ? [state.bg] : [];
      const sw = PCOLORS.concat(custom).map(c => `<i class="${lum(c) < .45 ? 'dk ' : ''}${state.bg === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></i>`).join('');
      box.classList.add('pgal');
      box.innerHTML = PCATS.map(([cat, keys]) => `<div class="cat"><div class="ch"><b>${cat}</b><div class="sws">${sw}</div><button type="button" class="more">+ Daha Fazla Renk Ekle</button></div>
        <div class="hs">${keys.map(k => `<div class="it2 ${state.t === k ? 'on' : ''}" data-k="${k}"><span></span>${(PAPERS.find(p => p[0] === k) || [0, k])[1]}</div>`).join('')}</div></div>`).join('');
      box.querySelectorAll('.it2').forEach(p => { p.firstChild.replaceWith(miniPaper({ t: p.dataset.k, bg: state.bg }, 96)); p.onclick = () => { state.t = p.dataset.k; mk(); onChange && onChange(); }; });
      box.querySelectorAll('.sws i').forEach(s => s.onclick = () => { state.bg = s.dataset.c; mk(); onChange && onChange(); });
      box.querySelectorAll('.more').forEach(b => b.onclick = async () => { const f = window.ajandaPickColor; if (!f) return; const c = await f(state.bg); if (c) { state.bg = c; mk(); onChange && onChange(); } });
      box.querySelectorAll('.hs').forEach((e, i) => { e.scrollLeft = sc[i] || 0; });
    };
    mk();
  }

  /* ---------------------------------------------------------------- sayfa işlemleri */
  async function currentList() {
    // [{from:n, e:entry}] — haritası olmayan belgede kimlik haritası kurar
    const m = loadMap();
    if (m) return m.pages.map((e, i) => ({ from: i + 1, e }));
    const n = (typeof pdf !== 'undefined' && pdf) ? pdf.numPages : 0;
    return Array.from({ length: n }, (_, i) => ({ from: i + 1, e: { k: 'p', n: i + 1 } }));
  }
  async function commit(list, goto) {
    // Bekleyen kayıtlar hemen yazılır: kalem yazısı 1–3 sn gecikmeli kaydedildiği için yalnızca beklemek yetmiyordu;
    // son yazı eski sayfa numarasıyla kalıyor, stickerlar yeni sayfaya geçiyordu.
    const flush = () => { try { window.ajandaFlushSave && window.ajandaFlushSave(); } catch (_) {} try { window.studioFlush && window.studioFlush(); } catch (_) {} };
    flush(); await new Promise(r => setTimeout(r, 250)); flush();
    window.__ajFreeze = true;   // bundan sonra eski numaralarla hiçbir kayıt yapılmaz (yenilemeye kadar)
    const J = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (_) { return d; } };
    const aud = J(AUDIOKEY, {}), na = {};
    const ink = J('ajanda-ink-v1', {}), objs = J('ajanda-studio-objects-v1', {}), marks = J('ajanda-bookmarks-v1', []);
    const ni = {}, no = {}, nm = [], clone = v => JSON.parse(JSON.stringify(v));
    const used = new Set();
    list.forEach((it, i) => {
      const n = i + 1; if (it.objs) no[n] = it.objs; if (!it.from) return;
      if (ink[it.from]) ni[n] = clone(ink[it.from]);
      if (objs[it.from]) no[n] = clone(objs[it.from]);
      if (aud[it.from]) na[n] = clone(aud[it.from]);
      if (!used.has(it.from) && marks.includes(it.from)) nm.push(n);
      used.add(it.from);
    });
    const old = loadMap() || {};
    localStorage.setItem(MAPKEY, JSON.stringify(Object.assign({}, old, { v: 1, pages: list.map(x => x.e), cover: old.cover || null })));
    localStorage.setItem('ajanda-ink-v1', JSON.stringify(ni));
    localStorage.setItem('ajanda-studio-objects-v1', JSON.stringify(no));
    localStorage.setItem('ajanda-bookmarks-v1', JSON.stringify(nm));
    localStorage.setItem(AUDIOKEY, JSON.stringify(na));
    if (goto) sessionStorage.setItem('ajanda-goto', String(goto));
    localStorage.setItem('ajanda-skip-lib', '1');
    try { if (window.ajandaInkFlush) await Promise.race([window.ajandaInkFlush(), new Promise(r => setTimeout(r, 8000))]); } catch (_) {}   // yazı kalıcı depoya yazılsın
    location.reload();
  }

  async function pickPaper(title, init) {
    const state = { t: init?.t || 'lined', bg: init?.bg || '#ffffff' };
    return sheet((box, done) => {
      box.innerHTML = `<h3>${esc(title)}</h3><div data-pk></div><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o>Tamam</button></div>`;
      paperPicker(box.querySelector('[data-pk]'), state);
      box.querySelector('[data-x]').onclick = () => done(null); box.querySelector('[data-o]').onclick = () => done(state);
    });
  }

  /* ---------------------------------------------------------------- Sayfa işlemleri paneli */
  const pocss = `
  #ajPO{position:fixed;inset:0;z-index:100050;background:rgba(20,22,40,.32);display:none;align-items:flex-end;justify-content:center}
  #ajPO.open{display:flex}
  #ajPO .sh{width:min(520px,100vw);max-height:calc(100dvh - 30px);overflow:auto;background:#f2f2f6;color:#1d2033;border-radius:28px 28px 0 0;padding:10px 16px calc(22px + env(safe-area-inset-bottom));box-sizing:border-box;font:15.5px system-ui,-apple-system,sans-serif;animation:ajpoin .22s ease-out;-webkit-overflow-scrolling:touch}
  @media(min-width:700px){#ajPO{align-items:center}#ajPO .sh{border-radius:28px}}
  @keyframes ajpoin{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}
  #ajPO .grab{width:40px;height:5px;border-radius:3px;background:#c9c9d1;margin:0 auto 12px}
  #ajPO .hd{display:flex;align-items:center;gap:14px;margin-bottom:14px}
  #ajPO .seg{display:flex;gap:4px;background:#e4e4ec;border-radius:12px;padding:3px;margin:0 0 10px}
  html body #ajPO .seg button{flex:1;border:0!important;border-radius:9px!important;padding:8px 4px!important;min-height:0!important;height:auto!important;font:600 13px system-ui!important;background:transparent!important;color:#5b5f72!important;cursor:pointer;box-shadow:none!important}
  html body #ajPO .seg button.on{background:#fff!important;color:#1d2033!important;box-shadow:0 1px 3px rgba(0,0,0,.14)!important}
  html body #ajPO .seg button:active{background:rgba(255,255,255,.6)!important;color:#1d2033!important}html body #ajPO .seg button.on:active{background:#fff!important}
  #ajPO .th{width:54px;flex:0 0 auto;border-radius:8px;overflow:hidden;box-shadow:0 1px 5px rgba(0,0,0,.2);background:#fff}
  #ajPO .th canvas{display:block;width:100%!important;height:auto!important;border-radius:0!important;box-shadow:none!important;margin:0!important}
  #ajPO .th.cov{height:74px;display:grid;place-items:center;background:var(--accent,#b0577f);color:#fff}
  #ajPO .hd b{font:700 19px system-ui;display:block}#ajPO .hd small{color:#6b6f82;font-size:13.5px}
  #ajPO .x{margin-left:auto;width:34px;height:34px;border-radius:50%;background:#e3e3ea;border:0;display:grid;place-items:center;cursor:pointer;color:#1d2033;flex:0 0 auto}
  #ajPO svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajPO .x svg{width:16px;height:16px;stroke-width:2.2}
  #ajPO .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:6px}
  #ajPO .t{background:#fff;border:0;border-radius:16px;height:76px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:500 12.5px system-ui;color:#1d2033;cursor:pointer;padding:0 4px}
  #ajPO .t:active,#ajPO .rw:active,#ajPO .mv button:active{filter:brightness(.95)}
  #ajPO .t.r{color:#d0364f}
  #ajPO button:disabled{opacity:.35;pointer-events:none}
  #ajPO h6{margin:14px 6px 6px;font:500 13px system-ui;color:#6b6f82}
  #ajPO .card{background:#fff;border-radius:16px;overflow:hidden}
  #ajPO .rw{display:flex;align-items:center;gap:13px;width:100%;min-height:50px;padding:0 14px;position:relative;font:15.5px system-ui;color:#1d2033;background:#fff;border:0;text-align:left;cursor:pointer;box-sizing:border-box}
  #ajPO .rw+.rw::before,#ajPO .mv+.rw::before,#ajPO .rw+.cols::before{content:"";position:absolute;left:50px;right:0;top:0;height:1px;background:rgba(29,32,51,.08)}
  #ajPO .rw .v{margin-left:auto;color:#8b8fa0;font-size:14px;display:flex;align-items:center;gap:6px}
  #ajPO .rw .v svg{width:15px;height:15px;stroke-width:2.2}
  #ajPO .rw .dot{width:18px;height:18px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
  #ajPO .mv{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px}
  #ajPO .mv button{background:#f2f2f6;border:0;border-radius:12px;height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:500 12px system-ui;color:#1d2033;cursor:pointer}
  #ajPO .mv svg{width:20px;height:20px}
  #ajPO .cols{display:flex;flex-wrap:wrap;gap:10px;padding:6px 14px 14px 50px;position:relative}
  #ajPO .cols button{width:32px;height:32px;border-radius:50%;border:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14);cursor:pointer;padding:0}
  #ajPO .cols button.on{box-shadow:0 0 0 2.5px #fff,0 0 0 4.5px var(--accent,#b0577f)}
  #ajPO .num{display:flex;gap:10px;align-items:center;padding:0 14px 12px 50px}
  #ajPO .num input{width:80px;border:0;background:#f2f2f6;border-radius:10px;padding:9px 10px;font:16px system-ui;color:#1d2033;outline:0}
  #ajPO .num button{border:0;background:var(--accent,#b0577f);color:#fff;border-radius:10px;padding:9px 16px;font:600 14px system-ui;cursor:pointer}
  `;
  const pocss2 = `
  html body #ajPO{background:transparent!important;display:none}
  html body #ajPO.open{display:block!important}
  html body #ajPO .sh{position:absolute!important;border-radius:20px!important;background:#f5f5f8!important;box-shadow:0 16px 44px rgba(30,32,70,.25)!important;padding:10px!important;animation:ajapin .18s ease-out!important;overflow:auto}
  html body #ajPO .grab{display:none}
  html body #ajPO .hd{margin-bottom:10px!important}html body #ajPO .th{width:34px!important}html body #ajPO .th.cov{height:54px!important}
  html body #ajPO .hd b{font-size:15px!important}html body #ajPO .hd small{font-size:12px!important}
  html body #ajPO .x{width:30px!important;height:30px!important;padding:0!important;box-sizing:border-box!important;display:flex!important;align-items:center;justify-content:center;line-height:0;-webkit-appearance:none;appearance:none}
#ajPO .x svg{display:block;margin:0!important;flex:0 0 auto}
  html body #ajPO .tiles{gap:6px!important}html body #ajPO .t{height:56px!important;font-size:10.5px!important;gap:4px!important;border-radius:13px!important}
  html body #ajPO .t svg{width:18px!important;height:18px!important}
#ajPO .t svg{width:28px!important;height:28px!important;padding:3px;box-sizing:border-box;border-radius:8px;color:var(--c,#4a4458);background:color-mix(in srgb,var(--c,#4a4458) 15%,#fff)}
#ajPO .t[data-a=add]{--c:#3b7a36}#ajPO .t[data-a=cover]{--c:#3d4aa8}#ajPO .t[data-a=dup]{--c:#1f6f80}#ajPO .t[data-a=exp]{--c:#8a2a52}#ajPO .t[data-a=del]{--c:#b3261e}
#ajPO .th.cov{background:color-mix(in srgb,var(--accent,#b0577f) 16%,#fff)!important;color:var(--accent,#b0577f)!important;box-shadow:none!important}
#ajPO .bx{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:6px}
#ajPO .bx .b{display:flex;align-items:center;gap:9px;white-space:nowrap;height:46px;padding:0 10px;border:0;border-radius:13px;background:#fff;color:#1d2033;font:500 13.5px system-ui;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
html body #ajPO .bx .b:active,html body #ajPO .bx .b.on{background:color-mix(in srgb,var(--c) 8%,#fff)!important;color:#1d2033!important}
#ajPO .bx .b svg{width:28px!important;height:28px!important;padding:5px;box-sizing:border-box;border-radius:8px;flex:0 0 auto;color:var(--c);background:color-mix(in srgb,var(--c) 15%,#fff)}
#ajPO .bx .b .dot{margin-left:auto;width:16px;height:16px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
#ajPO .bx+.card{margin-bottom:6px}#ajPO .bx+.card .cols{padding:10px 12px!important;justify-content:space-between;flex-wrap:nowrap!important;gap:4px!important}
#ajPO .bx+.card .cols button{width:28px!important;height:28px!important;flex:0 0 auto}
#ajPO .bx .b{gap:8px!important;padding:0 8px!important;font-size:13px!important;overflow:hidden;min-width:0}
#ajPO .bx .b svg{width:26px!important;height:26px!important}
#ajPO .pos{padding:10px 10px 4px}
#ajPO .pr{display:flex;align-items:center;gap:10px}
#ajPO .pr .st{width:30px;height:30px;border-radius:9px;border:0;background:#f1eef3;color:#4a4458;display:grid;place-items:center;flex:0 0 auto;padding:0;cursor:pointer}
html body #ajPO .pr .st:active{background:#e4e0e8!important;color:#4a4458!important}
#ajPO .pr .st svg{width:16px!important;height:16px!important;stroke-width:2.2}
#ajPO .pr input{flex:1;min-width:0;accent-color:var(--accent,#b0577f);margin:0}
#ajPO .pl{display:block;width:100%;border:0;background:transparent;font:12.5px system-ui;color:#6b6f82;padding:7px 0 5px;cursor:pointer}
html body #ajPO .pl:active{background:transparent!important;color:#1d2033!important}
#ajPO .pl b{color:#1d2033}
#ajPO .pos .num{padding:8px 0 6px!important;justify-content:center}
#ajPO .dl{display:block;width:100%;height:42px;border:0;background:#fff;color:#b3261e;font:500 14px system-ui;cursor:pointer}
html body #ajPO .dl:active{background:#fbe4e2!important;color:#b3261e!important}
#ajPO .card+.card,#ajPO .pos+.card{margin-top:6px}
  html body #ajPO h6{margin:9px 4px 5px!important;font-size:12px!important}
  html body #ajPO .rw{min-height:38px!important;font-size:13.5px!important;gap:9px!important;padding:0 12px!important}
  html body #ajPO .rw svg{width:17px!important;height:17px!important}
  html body #ajPO .card{border-radius:14px!important}
  html body #ajPO .rw+.rw::before,html body #ajPO .mv+.rw::before{left:40px!important}
  html body #ajPO .mv{padding:5px!important;gap:4px!important}html body #ajPO .mv button{height:42px!important;font-size:10.5px!important}
  html body #ajPO .mv svg{width:17px!important;height:17px!important}
  `;
  const post = document.createElement('style'); post.textContent = pocss + pocss2; document.head.appendChild(post);
  const PO = {
    add: '<path d="M7 3.5h6.5l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M11.75 11v6M8.75 14h6"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    tpl: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M10 9.5V20"/>',
    clean: '<path d="M5 20h14"/><path d="M7.5 16l9.5-9.5 3 3L10.5 19H7.5z"/>',
    chev: '<path d="M9 6l6 6-6 6"/>', palette: PI_P.palette
  };
  const svg = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  let poHost = null;
  const confirmSheet = (title, msg, okTxt) => sheet((box, done) => { box.innerHTML = `<h3>${title}</h3><p style="opacity:.75;margin:0 0 6px">${msg}</p><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o style="background:#d1344f">${okTxt}</button></div>`; box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true); });
  // Çift sayfada hangi sayfanın üzerinde çalışıldığı: en son dokunulan/yazılan sayfa (kalem, parmak)
  let lastSide = 0, lastSideAt = -1;
  document.addEventListener('pointerdown', ev => { try { if (typeof pages === 'undefined') return; for (let i = 0; i < 2; i++) if (pages[i] && !pages[i].hidden && pages[i].contains(ev.target)) { lastSide = i; lastSideAt = current; } } catch (_) {} }, true);
  const spreadOn = () => { try { return typeof pages !== 'undefined' && pages[1] && !pages[1].hidden && typeof pdf !== 'undefined' && pdf && current + 1 <= pdf.numPages; } catch (_) { return false; } };
  // Üst menüden: çift sayfada son çalışılan sayfa açılır (eskiden hep soldaki açılıyordu; sağdaki sayfayı taşımak isterken
  // soldaki taşınıyor, yazılı sayfa bir öne kayıyordu). Pencerede Sol/Sağ seçimi her zaman görünür.
  window.ajandaPageMenuHere = function (anchor) {
    if (typeof current === 'undefined') return;
    const sp = spreadOn(), n = Math.max(1, sp && lastSide === 1 && lastSideAt === current ? current + 1 : current);
    return window.ajandaPageMenu(n, anchor, { spread: sp });
  };
  window.ajandaPageMenu = async function (n, anchor, opts) {
    const list = await currentList(); if (!list.length) return;
    const spread = !!(opts && opts.spread && spreadOn() && (n === current || n === current + 1));
    const e = list[n - 1]?.e; if (!e) return;
    const isCover = e.k === 'c', isPaper = e.k === 'b', last = list.length, first = list[0].e.k === 'c' ? 2 : 1;
    if (!poHost) { poHost = document.createElement('div'); poHost.id = 'ajPO'; document.body.appendChild(poHost); poHost.addEventListener('pointerdown', ev => { if (ev.target === poHost) poHost.classList.remove('open'); }); }
    const close = () => poHost.classList.remove('open');
    const pname = isCover ? 'Kapak' : isPaper ? esc((PAPERS.find(p => p[0] === (e.t || 'blank')) || [0, 'Boş'])[1]) : 'PDF sayfası';
    let openCol = false, openNum = false;
    const L0 = () => list.slice();
    const paint = () => {
      poHost.innerHTML = `<div class="sh" role="dialog" aria-label="Sayfa işlemleri"><div class="grab"></div>
        ${spread ? `<div class="seg" role="tablist" aria-label="Hangi sayfa"><button type="button" data-side="${current}" class="${n === current ? 'on' : ''}">Sol sayfa · ${current}</button><button type="button" data-side="${current + 1}" class="${n === current + 1 ? 'on' : ''}">Sağ sayfa · ${current + 1}</button></div>` : ''}
        <div class="hd"><div class="th${isCover ? ' cov' : ''}">${isCover ? svg(PI_P.palette) : ''}</div><div><b>${isCover ? 'Kapak' : 'Sayfa ' + n}</b><small>${last} sayfa${isCover ? '' : ' · ' + pname}</small></div><button type="button" class="x" data-a="x" aria-label="Kapat">${svg(PI_P.close)}</button></div>
        <div class="bx">
          <button type="button" class="b" data-a="add" style="--c:#3b7a36">${svg(PO.add)}Sayfa ekle</button>
          ${isCover ? `<button type="button" class="b" data-a="cover" style="--c:#3d4aa8;grid-column:1/-1;order:-1">${svg(PI_P.palette)}Kapağı düzenle</button>` : `<button type="button" class="b" data-a="dup" style="--c:#1f6f80">${svg(PI_P.copy)}Çoğalt</button>`}
          <button type="button" class="b" data-a="exp" style="--c:#8a2a52">${svg(PO.share)}Dışa aktar</button>
          ${isCover ? '' : `<button type="button" class="b" data-a="clean" style="--c:#8a5a10">${svg(PO.clean)}Notları temizle</button>`}
          ${isPaper ? `<button type="button" class="b" data-a="paper" style="--c:#2f5fb0">${svg(PO.tpl)}Kağıt türü</button><button type="button" class="b${openCol ? ' on' : ''}" data-a="col" style="--c:#5e4590">${svg(PI_P.palette)}Kağıt rengi<i class="dot" style="background:${e.bg || '#ffffff'}"></i></button>` : ''}
        </div>
        ${openCol ? `<div class="card"><div class="cols">${PCOLORS.map(c => `<button type="button" data-c="${c}" style="background:${c}" class="${(e.bg || '#ffffff') === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div></div>` : ''}
        ${isCover || last - first < 1 ? '' : `<h6>Konum</h6><div class="card pos">
          <div class="pr"><button type="button" class="st" data-a="left" ${n <= first ? 'disabled' : ''} aria-label="Öne">${svg(PI_P.left)}</button>
          <input type="range" id="poRng" min="${first}" max="${last}" step="1" value="${n}" aria-label="Sayfa konumu">
          <button type="button" class="st" data-a="right" ${n >= last ? 'disabled' : ''} aria-label="Arkaya">${svg(PI_P.right)}</button></div>
          ${openNum ? `<div class="num"><input id="poNum" type="number" inputmode="numeric" min="${first}" max="${last}" value="${n}"><button type="button" data-a="numgo">Taşı</button></div>` : `<button type="button" class="pl" data-a="num">Sayfa <b id="poLbl">${n}</b> / ${last}</button>`}
        </div>`}
        ${isCover || last <= 1 ? '' : `<div class="card"><button type="button" class="dl" data-a="del">Sayfayı sil</button></div>`}
      </div>`;
      // küçük resim
      const th = poHost.querySelector('.th');
      if (isPaper) th.appendChild(miniPaper(e, 54));
      else if (e.k === 'p') (async () => { try { const pg = await pdf.getPage(e.n), v = pg.getViewport({ scale: 1 }), k = 108 / v.width, c = document.createElement('canvas'); c.width = 108; c.height = Math.round(v.height * k); await pg.render({ canvasContext: c.getContext('2d'), viewport: pg.getViewport({ scale: k }) }).promise; if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(pg, null); th.appendChild(c); } catch (_) {} })();
      poHost.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a));
      poHost.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { const k = +b.dataset.side; if (k !== n) { lastSide = k === current + 1 ? 1 : 0; lastSideAt = current; window.ajandaPageMenu(k, anchor, opts); } });
      const rg = poHost.querySelector('#poRng'); if (rg) { const lb = () => poHost.querySelector('#poLbl'); rg.oninput = () => { const l = lb(); if (l) l.textContent = rg.value; }; rg.onchange = () => move(+rg.value); }
      poHost.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { close(); const L = L0(); L[n - 1] = { from: L[n - 1].from, e: { ...e, bg: b.dataset.c } }; commit(L, n); });
      if (poHost.classList.contains('open') && window.ajandaAnchorPop) window.ajandaAnchorPop(poHost.querySelector('.sh'), anchor, 320);
      const ni = poHost.querySelector('#poNum'); if (ni) { ni.focus(); ni.select(); ni.onkeydown = ev => { if (ev.key === 'Enter') act('numgo'); }; }
    };
    const move = to => { to = Math.max(first, Math.min(last, to)); if (to === n) return close(); close(); const L = L0(), [it] = L.splice(n - 1, 1); L.splice(to - 1, 0, it); commit(L, to); };
    const act = async a => {
      if (a === 'x') return close();
      if (a === 'add') { close(); return window.ajandaAddPage && window.ajandaAddPage(anchor && anchor.getBoundingClientRect && anchor.getBoundingClientRect().width ? anchor : document.getElementById('ajMoreBtn'), n); }
      if (a === 'cover') { close(); return window.ajandaEditCover(window.ajandaLib ? window.ajandaLib.docId : 'default'); }
      if (a === 'dup') { close(); const L = L0(); L.splice(n, 0, { from: L[n - 1].from, e: { ...e } }); return commit(L, n + 1); }
      if (a === 'exp') { close(); return window.ajandaExportDialog && window.ajandaExportDialog((document.title || 'Efnotes').replace(/ — .*/, ''), { rng: 'custom', custom: String(n), anchor }); }
      if (a === 'start') return move(first);
      if (a === 'left') return move(n - 1);
      if (a === 'right') return move(n + 1);
      if (a === 'end') return move(last);
      if (a === 'num') { openNum = !openNum; openCol = false; return paint(); }
      if (a === 'numgo') { const v = parseInt(poHost.querySelector('#poNum').value, 10); if (isFinite(v)) move(v); return; }
      if (a === 'col') { openCol = !openCol; openNum = false; return paint(); }
      if (a === 'paper') { close(); const p = await pickPaper('Kağıt türü', e); if (!p) return; const L = L0(); L[n - 1] = { from: L[n - 1].from, e: { k: 'b', t: p.t, bg: p.bg } }; return commit(L, n); }
      if (a === 'clean') { close(); if (!(await confirmSheet(`Sayfa ${n} temizlensin mi?`, 'Bu sayfadaki kalem notları, stickerlar, fotoğraflar ve metinler silinir. Sayfa kalır.', 'Temizle'))) return; const L = L0(); L[n - 1] = { from: null, e: { ...e } }; return commit(L, n); }
      if (a === 'del') { close(); if (!(await confirmSheet(`Sayfa ${n} silinsin mi?`, 'Bu sayfadaki notlar da silinir.', 'Sil'))) return; const L = L0(); L.splice(n - 1, 1); return commit(L, Math.max(1, n - 1)); }
    };
    paint(); poHost.classList.add('open'); if (window.ajandaAnchorPop) window.ajandaAnchorPop(poHost.querySelector('.sh'), anchor, 320);
  };

  /* ---------------------------------------------------------------- Sayfa ekle paneli */
  const apcss = `
  #ajAP{position:fixed;inset:0;z-index:100050;display:none}#ajAP.open{display:block}
  #ajAP .card{position:absolute;width:min(440px,calc(100vw - 16px));box-sizing:border-box;background:rgba(255,255,255,.98);color:#1d2033;border-radius:24px;box-shadow:0 16px 44px rgba(30,32,70,.25);padding:14px 0 14px;font:15px system-ui,-apple-system,sans-serif;max-height:calc(100dvh - 110px);overflow:auto;-webkit-overflow-scrolling:touch;animation:ajapin .18s ease-out}
  @keyframes ajapin{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #ajAP .caret{position:absolute;top:-7px;width:14px;height:14px;background:#fff;transform:rotate(45deg);border-radius:3px}
  #ajAP h3{margin:2px 0 10px;text-align:center;font:700 18px system-ui}
  #ajAP .seg{display:flex;margin:0 16px 12px;background:#f0f0f4;border-radius:12px;padding:3px}
  #ajAP .seg button{flex:1;border:0;background:transparent;border-radius:10px;padding:8px 0;font:600 14px system-ui;color:#5c6075;cursor:pointer}
  #ajAP .seg button.on{background:#fff;color:#1d2033;box-shadow:0 1px 4px rgba(0,0,0,.1)}
  #ajAP .hs{display:flex;gap:14px;overflow-x:auto;padding:4px 16px 10px;scroll-snap-type:x proximity;scroll-padding-left:16px;-webkit-overflow-scrolling:touch}
  #ajAP .tp{flex:0 0 auto;width:104px;text-align:center;cursor:pointer;scroll-snap-align:start;border:0;background:none;padding:0;color:#1d2033;font:500 13px system-ui}
  #ajAP .tp canvas{display:block;width:104px;border-radius:10px;box-shadow:0 1px 6px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.06);margin-bottom:7px;transition:transform .12s}
  #ajAP .tp:active canvas{transform:scale(.96)}
  #ajAP .tp .pdfc{width:104px;height:147px;border-radius:10px;box-shadow:0 1px 6px rgba(0,0,0,.14);margin-bottom:7px;background:#fff;display:grid;place-items:center;overflow:hidden}
  #ajAP .tp .pdfc img{width:100%;height:100%;object-fit:cover}
  #ajAP .lst{margin:6px 14px 0;background:#f5f5f8;border-radius:18px;overflow:hidden}
  #ajAP .lst button{display:flex;align-items:center;gap:14px;width:100%;border:0;background:transparent;padding:0 16px;min-height:52px;font:500 16px system-ui;color:#1d2033;text-align:left;cursor:pointer;position:relative}
  #ajAP .lst button+button::before{content:"";position:absolute;left:52px;right:0;top:0;height:1px;background:rgba(29,32,51,.08)}
  #ajAP .lst button:active{background:#ebebf0}
  #ajAP .lst svg{width:22px;height:22px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajAP .lst .chev{margin-left:auto;width:16px;height:16px;color:#a0a3b1}
  html body #ajAP .card{border-radius:20px!important;padding:10px 0 10px!important;overflow:auto;background:#f5f5f8!important}
  html body #ajAP .caret{background:#f5f5f8!important}
  html body #ajAP h3{margin:2px 0 8px!important;font-size:15px!important}
  html body #ajAP .seg{margin:0 10px 10px!important;border-radius:10px!important;background:#e8e8ee!important}
  html body #ajAP .seg button{padding:6px 0!important;font-size:13px!important}
  html body #ajAP .hs{gap:8px!important;padding:2px 10px 8px!important;scroll-padding-left:10px!important;align-items:flex-start}
  html body #ajAP .tp{width:78px!important;font-size:11px!important;white-space:nowrap;letter-spacing:-.1px}
  html body #ajAP .tp canvas,html body #ajAP .tp .pdfc{width:78px!important;height:auto!important;aspect-ratio:104/147;border-radius:8px!important;margin-bottom:5px!important}
  html body #ajAP .lst{margin:4px 10px 0!important;border-radius:14px!important;background:#fff!important}
  html body #ajAP .lst button{min-height:40px!important;font-size:14px!important;gap:10px!important;padding:0 12px!important}
  html body #ajAP .lst button+button::before{left:42px!important}
  html body #ajAP .lst svg{width:18px!important;height:18px!important}
#ajAP .lst svg:not(.chev){width:26px!important;height:26px!important;padding:5px;box-sizing:border-box;border-radius:7px;color:var(--c,#4a4458);background:color-mix(in srgb,var(--c,#4a4458) 15%,#fff);margin:-3px 0}
#ajAP .lst button+button::before{left:48px!important}
  html body #ajAP .lst .chev{width:14px!important;height:14px!important}
  `;
  const apst = document.createElement('style'); apst.textContent = apcss; document.head.appendChild(apst);
  const AI = {
    tpl: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M10 9.5V20"/>',
    img: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><circle cx="15.5" cy="9.5" r="1.6"/><path d="M3.8 17l5.2-5.2 4 4 2.3-2.3 5 5"/>',
    copy: PI_P.copy, more: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4M9 13h6M9 16.5h4"/>',
    chev: '<path d="M9 6l6 6-6 6"/>'
  };
  let apHost = null;
  window.ajandaAddPage = async function (anchor, nPage) {
    if (typeof current === 'undefined') return;
    const list = await currentList(); if (!list.length) return;
    // görünen sayfa (çift sayfada sağdaki varsa o): sonrasına eklenir
    let n = Math.max(1, current); if (nPage) n = nPage; else try { if (typeof pages !== 'undefined' && pages[1] && !pages[1].hidden && current + 1 <= list.length) n = current + 1; } catch (_) {}
    const e = list[n - 1]?.e || { k: 'b', t: 'lined', bg: '#ffffff' };
    if (!apHost) { apHost = document.createElement('div'); apHost.id = 'ajAP'; document.body.appendChild(apHost); apHost.addEventListener('pointerdown', ev => { if (ev.target === apHost) close(); }); }
    let where = 'after';
    const close = () => apHost.classList.remove('open');
    const bg = e.k === 'b' ? (e.bg || '#ffffff') : '#ffffff';
    const quick = ['blank', 'lined', 'grid', 'dots', 'c2lined', 'cornell', 'todo', 'weekly'];
    const sameLbl = e.k === 'c' ? null : 'Mevcut şablon';
    apHost.innerHTML = `<div class="card"><i class="caret"></i><h3>Sayfa ekle</h3>
      <div class="seg"><button type="button" data-w="before">Öncesine</button><button type="button" data-w="after" class="on">Sonrasına</button></div>
      <div class="hs">${sameLbl ? `<button type="button" class="tp" data-same><span class="th"></span>${sameLbl}</button>` : ''}${window.ajandaPlanner ? `<button type="button" class="tp" data-mood><span class="th"></span>Ruh hali</button>` : ''}${quick.map(k => `<button type="button" class="tp" data-k="${k}"><span class="th"></span>${esc((PAPERS.find(p => p[0] === k) || [0, k])[1])}</button>`).join('')}</div>
      <div class="lst">
        <button type="button" data-a="more"><svg viewBox="0 0 24 24" style="--c:#2f5fb0">${AI.tpl}</svg>Daha fazla şablon<svg class="chev" viewBox="0 0 24 24">${AI.chev}</svg></button>
        <button type="button" data-a="img"><svg viewBox="0 0 24 24" style="--c:#8a5a10">${AI.img}</svg>Görüntüden sayfa</button>
        ${e.k !== 'c' ? `<button type="button" data-a="dup"><svg viewBox="0 0 24 24" style="--c:#1f6f80">${AI.copy}</svg>Bu sayfayı çoğalt</button>` : ''}
        <button type="button" data-a="ops"><svg viewBox="0 0 24 24" style="--c:#5e4590">${AI.more}</svg>Sayfa işlemleri<svg class="chev" viewBox="0 0 24 24">${AI.chev}</svg></button>
      </div></div>`;
    const card = apHost.querySelector('.card');
    apHost.querySelectorAll('.tp[data-k]').forEach(b => b.querySelector('.th').replaceWith(miniPaper({ t: b.dataset.k, bg }, 104)));
    const sb = apHost.querySelector('[data-same]');
    if (sb) {
      if (e.k === 'b') sb.querySelector('.th').replaceWith(miniPaper(e, 104));
      else { // PDF sayfası: o sayfanın küçük görüntüsü
        const d = document.createElement('div'); d.className = 'pdfc'; sb.querySelector('.th').replaceWith(d);
        try { const pg = await pdf.getPage(e.n), v = pg.getViewport({ scale: 1 }), k = 208 / v.width, c = document.createElement('canvas'); c.width = 208; c.height = Math.round(v.height * k); await pg.render({ canvasContext: c.getContext('2d'), viewport: pg.getViewport({ scale: k }) }).promise; if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(pg, null); c.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block'; d.appendChild(c); } catch (_) {}
      }
    }
    apHost.querySelectorAll('.seg button').forEach(b => b.onclick = () => { where = b.dataset.w; apHost.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); });
    const at = () => where === 'after' ? n : n - (e.k === 'c' ? 0 : 1);
    const insert = entry => { close(); const L = list.slice(), i = at(); L.splice(i, 0, entry); commit(L, i + 1); };
    apHost.querySelectorAll('.tp[data-k]').forEach(b => b.onclick = () => insert({ from: null, e: { k: 'b', t: b.dataset.k, bg } }));
    const mb = apHost.querySelector('[data-mood]'); if (mb) { try { const cv = window.ajandaPlanner.moodThumb(104); cv.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block'; const d = document.createElement('div'); d.className = 'pdfc'; d.appendChild(cv); mb.querySelector('.th').replaceWith(d); } catch (_) {} mb.onclick = () => insert({ from: null, e: window.ajandaPlanner.moodEntry() }); }
    if (sb) sb.onclick = () => insert({ from: null, e: { ...e } });
    apHost.querySelector('[data-a=more]').onclick = async () => { close(); const p = await pickPaper('Yeni sayfa kağıdı', e.k === 'b' ? e : null); if (!p) return; insert({ from: null, e: { k: 'b', t: p.t, bg: p.bg } }); };
    const dup = apHost.querySelector('[data-a=dup]'); if (dup) dup.onclick = () => { close(); const L = list.slice(); L.splice(n, 0, { from: L[n - 1].from, e: { ...e } }); commit(L, n + 1); };
    apHost.querySelector('[data-a=ops]').onclick = () => { close(); window.ajandaPageMenu(n, undefined, { spread: true }); };
    apHost.querySelector('[data-a=img]').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => {
        const f = inp.files && inp.files[0]; if (!f || !window.studioImages) return; close();
        try {
          const SI = window.studioImages, blob = await SI.fileToBlob(f, 2400), id = await SI.put(blob), asp = await SI.aspect(blob);
          const ps = pageSize(0), pa = ps.width / ps.height; let w = .92, h = w * pa / asp; if (h > .92) { h = .92; w = h * asp / pa; }
          const item = { type: 'image', imgId: id, x: (1 - w) / 2, y: (1 - h) / 2, w, h, rotation: 0, id: 'obj-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) };
          const L = list.slice(), i = at(); L.splice(i, 0, { from: null, e: { k: 'b', t: 'blank', bg: '#ffffff' }, objs: [item] }); commit(L, i + 1);
        } catch (err) { console.warn(err); }
      };
      inp.click();
    };
    // konum: düğmenin altında, ok düğmeyi gösterir
    apHost.classList.add('open');
    // Sayfa işlemleri gibi: düğmenin altında 320 px'lik kompakt kutu
    if (window.ajandaAnchorPop) { window.ajandaAnchorPop(card, anchor, 320); card.querySelector('.caret').style.left = 'var(--c)'; }
    else {
      const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null, W = card.offsetWidth, vw = innerWidth;
      const top = r ? r.bottom + 12 : 90, cx = r ? r.left + r.width / 2 : vw / 2, left = Math.max(8, Math.min(vw - W - 8, cx - W / 2));
      card.style.top = top + 'px'; card.style.left = left + 'px';
      card.querySelector('.caret').style.left = Math.max(20, Math.min(W - 34, cx - left - 7)) + 'px';
    }
  };

  /* ---------------------------------------------------------------- yeni defter sihirbazı */
  const SIZES = [['std', 'Standart (A5)', 420, 595], ['a3', 'A3', 842, 1191], ['a4', 'A4', 595, 842], ['a5', 'A5', 420, 595], ['a6', 'A6', 298, 420], ['a7', 'A7 (iPhone)', 210, 298], ['letter', 'Mektup', 612, 792], ['tabloid', 'Tabloid', 792, 1224], ['custom', 'Özel', 0, 0]];
  const CNAMES = ['Bordo', 'Mavi', 'Yeşil', 'Kahve', 'Mor', 'Kırmızı', 'Gri', 'Altın', 'Pembe', 'Turkuaz'];
  const wzcss = `
  #ajPg .sheet.wz{height:calc(100vh - 14px);max-height:calc(100vh - 14px);height:calc(100dvh - 14px);max-height:calc(100dvh - 14px);padding:0;background:#f4f4f6;color:#111;border-radius:26px 26px 0 0;display:flex;flex-direction:column;overflow:hidden}
  .wz .wh{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 6px}
  .wz .wh b{font:700 18px system-ui}
  .wz .rb{width:44px;height:44px;border-radius:50%;border:1px solid rgba(0,0,0,.1);background:#fff;display:grid;place-items:center;color:#111;box-shadow:0 2px 8px rgba(0,0,0,.08);cursor:pointer;padding:0}
  .wz .rb.pri{background:var(--accent,#b0577f);color:#fff;border:0}
  html body .wz .rb{width:auto!important;min-width:74px;height:38px!important;border-radius:12px!important;padding:0 14px!important;font:600 14px system-ui!important;box-shadow:none!important}
  html body .wz .rb:active{background:#f0f0f4!important;color:#111!important}html body .wz .rb.pri:active{background:var(--accent,#b0577f)!important;color:#fff!important;filter:brightness(.92)}.wz .rb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .wz .wbody{flex:1;overflow:auto;padding:0 16px 24px;-webkit-overflow-scrolling:touch}
  .wz .tabs{display:flex;justify-content:center;gap:26px;padding:6px 0 14px}
  .wz .tab{width:132px;border-radius:24px;padding:12px 0 10px;text-align:center;cursor:pointer;position:relative;font:600 12px system-ui;color:#777;letter-spacing:.04em}
  .wz .tab.on{background:#fff;color:#111;box-shadow:0 2px 12px rgba(0,0,0,.06)}
  .wz .tab canvas{display:block;margin:10px auto 8px;width:84px;border-radius:6px;box-shadow:0 3px 10px rgba(0,0,0,.18)}
  .wz .tab small{display:block;font:500 15px system-ui;letter-spacing:0;text-transform:none}
  .wz .tab.on::after{content:"";position:absolute;left:50%;bottom:4px;width:60px;height:4px;margin-left:-30px;border-radius:2px;background:#3b7bc6}
  .wz .card{background:#fff;border-radius:22px;padding:0 18px;margin:10px 0}
  .wz .rw{display:flex;align-items:center;gap:12px;min-height:56px;border-bottom:1px solid rgba(0,0,0,.08);font:500 17px system-ui}
  .wz .rw:last-child{border-bottom:0}.wz .rw>span:first-child{min-width:64px}
  .wz .rw input[type=text]{flex:1;border:0;background:transparent;font:500 17px system-ui;color:#111;outline:0;padding:12px 0;min-width:0;text-align:left;box-sizing:border-box}
  .wz .rw .val{margin-left:auto;color:#6b6f78;display:flex;align-items:center;gap:8px;cursor:pointer;min-width:0}
  .wz .rw .val svg{width:18px;height:18px;fill:none;stroke:#999;stroke-width:2}
  .wz .rw .dot{width:30px;height:30px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
  .wz .sw2{display:flex;gap:10px;flex-wrap:wrap;padding:4px 0 14px}.wz .sw2 i{width:34px;height:34px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15);cursor:pointer;border:3px solid #fff;outline:2px solid transparent}.wz .sw2 i.on{outline-color:#3b7bc6}
  .wz .tg{margin-left:auto;width:52px;height:32px;border-radius:16px;background:#d6d6db;position:relative;cursor:pointer;flex:0 0 auto}.wz .tg::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:left .15s}.wz .tg.on{background:var(--accent,#b0577f)}.wz .tg.on::after{left:22px}
  .wz .nocv{display:flex;align-items:center;justify-content:center;width:96px;aspect-ratio:420/595;box-sizing:border-box;border:2px dashed #a3a3ad;border-radius:8px;background:#fff;color:#8a8a96;margin-bottom:6px}.wz .nocv svg{width:34px;height:34px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
  .wz .tab .nocv{width:84px;margin:10px auto 8px;border-radius:6px}.wz .it2.on .nocv{border:2px solid #3b7bc6}
  .wz h4{margin:22px 4px 8px;font:600 13px system-ui;color:#777}
  .wz .tpl{background:#fff;margin:14px -16px 0;padding:16px 16px 20px;border-radius:24px 24px 0 0}
  .wz .tpl h2{margin:0 0 12px;font:800 24px system-ui}
  .wz .hs{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 8px;-webkit-overflow-scrolling:touch}
  .wz .it2{flex:0 0 auto;width:96px;text-align:center;font:500 13px system-ui;color:#333;cursor:pointer;position:relative}
  .wz .it2 canvas{width:96px;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.18);margin-bottom:6px;border:2px solid transparent;box-sizing:border-box}
  .wz .it2.on canvas{border-color:#3b7bc6}.wz .it2.on::after{content:"✓";position:absolute;left:50%;top:60px;margin-left:-16px;width:32px;height:32px;border-radius:50%;background:#3b7bc6;color:#fff;font:700 17px/32px system-ui;box-shadow:0 0 0 3px #fff}
  .wz .ch2{font:700 16px system-ui;margin:14px 2px 6px;color:#222}
  .wz .chips2{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.wz .chips2 button{padding:8px 13px;border-radius:99px;border:1px solid rgba(0,0,0,.12);background:#fff;font:600 13px system-ui;cursor:pointer;color:#222}
  .wz .seg2{display:flex;background:#fff;border-radius:99px;padding:4px;border:1px solid rgba(0,0,0,.1);box-shadow:0 2px 8px rgba(0,0,0,.06)}.wz .seg2 button{border:0;background:transparent;padding:10px 16px;border-radius:99px;font:600 17px system-ui;cursor:pointer;color:#111}.wz .seg2 button.on{background:#e4e4e8}
  .wz .lst button{display:flex;justify-content:space-between;align-items:center;width:100%;border:0;background:transparent;padding:0;min-height:58px;font:500 18px system-ui;color:#111;border-bottom:1px solid rgba(0,0,0,.08);text-align:left;cursor:pointer}.wz .lst button:last-child{border:0}.wz .lst .ck{color:#3b7bc6}
  .wz .lst svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2}
  `;
  const wzst = document.createElement('style'); wzst.textContent = wzcss; document.head.appendChild(wzst);
  const nwcss = `
  #ajPg .sheet.wz.nwm{--nb:color-mix(in srgb,var(--ink,#14202b) 3%,var(--panel,#fff));--nc:var(--panel,#fff);--nt:var(--ink,#14202b);--nm:var(--muted,#7d8790);--nl:color-mix(in srgb,var(--ink,#14202b) 8%,transparent);--ns:color-mix(in srgb,var(--ink,#14202b) 6%,transparent);background:var(--nb);color:var(--nt);position:relative;border-radius:28px 28px 0 0;max-width:560px;width:100%;height:calc(100dvh - 44px - env(safe-area-inset-top,0px));max-height:920px}
  [data-theme=dark] #ajPg .sheet.wz.nwm{--nb:var(--panel,#1b1d27);--nc:color-mix(in srgb,var(--ink,#fff) 6%,var(--panel,#1b1d27))}
  .nwm .nw-grab{position:absolute;left:50%;top:8px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:var(--nt);opacity:.18}
  .nwm .nw-top{touch-action:none;display:grid;grid-template-columns:80px 1fr 80px;align-items:center;padding:16px 12px 8px;flex:0 0 auto}
  .nwm .nw-top b{text-align:center;font:700 17px Inter,system-ui,sans-serif}
  .nwm .nw-tx{border:0;background:none;color:var(--nm);font:500 16px Inter,system-ui,sans-serif;text-align:left;padding:8px 6px;cursor:pointer}
  .nwm .nw-sc{flex:1;overflow:auto;padding:0 16px 130px;-webkit-overflow-scrolling:touch}
  .nwm .nw-hero{border-radius:24px;padding:18px 16px 14px;display:flex;flex-direction:column;align-items:center;background:color-mix(in srgb,var(--na) 10%,var(--nc))}
  [data-theme=dark] .nwm .nw-hero{background:color-mix(in srgb,var(--na) 24%,var(--nc))}
  .nwm .nw-pv{display:flex;align-items:flex-end;justify-content:center;gap:18px}
  .nwm .nw-cov{width:118px;height:auto;display:block;border-radius:4px 12px 12px 4px;box-shadow:0 14px 26px color-mix(in srgb,var(--na) 40%,transparent),0 2px 6px rgba(0,0,0,.2);transform:perspective(600px) rotateY(-8deg);cursor:pointer}
  .nwm .nw-cvno{box-shadow:none;transform:none;display:grid;place-items:center;aspect-ratio:420/595;border:2px dashed color-mix(in srgb,var(--nt) 25%,transparent);border-radius:10px;box-sizing:border-box;color:var(--nm)}
  .nwm .nw-pap{width:92px;height:auto;display:block;border-radius:6px;box-shadow:0 6px 16px rgba(0,0,0,.14);cursor:pointer}
  .nwm .nw-dots{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:16px}
  .nwm .nw-dots button{width:25px;height:25px;border-radius:50%;border:0;padding:0;cursor:pointer}
  .nwm .nw-dots button.on{box-shadow:0 0 0 2.5px var(--nc),0 0 0 4.5px var(--nt)}
  .nwm #wt{margin-top:12px;width:100%;box-sizing:border-box;border:0;border-bottom:1.5px dashed color-mix(in srgb,var(--nt) 22%,transparent);background:transparent;text-align:center;font:700 20px Inter,system-ui,sans-serif;color:var(--nt);padding:6px 0 8px;outline:0;border-radius:0}
  .nwm #wt::placeholder{color:color-mix(in srgb,var(--nt) 38%,transparent)}
  .nwm .nw-sec{font:700 13px Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--nm);margin:22px 6px 8px}
  .nwm .nw-chips{display:flex;gap:6px;overflow-x:auto;margin:0 -16px 8px;padding:0 16px;scrollbar-width:none}.nwm .nw-chips::-webkit-scrollbar{display:none}
  .nwm .nw-chips button{flex:0 0 auto;border:0;padding:7px 13px;border-radius:99px;background:var(--nc);font:600 13.5px Inter,system-ui,sans-serif;color:var(--nm);cursor:pointer}
  .nwm .nw-chips button.on{background:var(--nt);color:var(--nb)}
  .nwm .nw-hs{display:flex;gap:10px;overflow-x:auto;margin:0 -16px 2px;padding:3px 16px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.nwm .nw-hs::-webkit-scrollbar{display:none}
  .nwm .nw-th{flex:0 0 auto;width:84px;border:0;background:var(--nc);border-radius:16px;padding:8px 8px 7px;text-align:center;position:relative;cursor:pointer;color:var(--nt);box-shadow:0 0 0 1.5px transparent}
  .nwm .nw-th canvas{width:68px;height:auto;display:block;margin:0 auto;border-radius:5px;box-shadow:0 1px 5px rgba(0,0,0,.18)}
  .nwm .nw-th b{display:block;font:600 12.5px Inter,system-ui,sans-serif;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .nwm .nw-th.on{box-shadow:0 0 0 2px var(--na2)}
  .nwm .nw-th .ck{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;background:var(--na2);display:grid;place-items:center}
  .nwm .nw-th .ck svg{width:14px;height:14px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
  .nwm .nw-none{display:grid;place-items:center;color:var(--nm)}.nwm .nw-th .nw-none{width:68px;aspect-ratio:420/595;margin:0 auto;border:2px dashed color-mix(in srgb,var(--nt) 25%,transparent);border-radius:6px;box-sizing:border-box}
  .nwm .nw-none svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
  .nwm .nw-card{background:var(--nc);border-radius:20px;padding:2px 16px;margin-top:10px}
  .nwm .nw-li{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:54px;border-bottom:1px solid var(--nl);font:500 16px Inter,system-ui,sans-serif}.nwm .nw-li:last-child{border:0}
  .nwm .nw-li>span:first-child{white-space:nowrap}
  .nwm .nw-li input[type=text]{flex:1;min-width:0;border:0;background:transparent;text-align:right;font:500 16px Inter,system-ui,sans-serif;color:var(--nt);outline:0;padding:12px 0}
  .nwm .nw-li input::placeholder{color:var(--nm)}
  .nwm .nw-li[data-szrow]{cursor:pointer}.nwm .nw-vl{color:var(--nm);font-size:15px;text-align:right}
  .nwm .nw-li input.nw-num{flex:0 0 auto;width:78px;text-align:center;background:var(--ns);border-radius:12px;padding:8px 6px;font-weight:700}
  .nwm .nw-tg{width:50px;height:30px;border-radius:15px;border:0;padding:0;background:color-mix(in srgb,var(--nt) 16%,transparent);position:relative;cursor:pointer;flex:0 0 auto}.nwm .nw-tg::after{content:"";position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:left .15s}
  .nwm .nw-tg.on{background:var(--na2)}.nwm .nw-tg.on::after{left:22px}
  .nwm .nw-li.nw-col{flex-direction:column;align-items:flex-start;gap:10px;padding:14px 0}
  .nwm .nw-pcs{display:flex;gap:9px;flex-wrap:wrap;padding-left:2px}.nwm .nw-pcs button{width:28px;height:28px;border-radius:50%;border:0;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15);cursor:pointer}
  .nwm .nw-pcs button.on{box-shadow:inset 0 0 0 1px rgba(0,0,0,.15),0 0 0 2px var(--nc),0 0 0 4px var(--na2)}
  .nwm .nw-pcs .nw-more{background:var(--ns);color:var(--nm);font:600 17px/28px Inter,system-ui,sans-serif;box-shadow:none}
  .nwm .nw-sav{display:block;margin:16px auto 0;border:0;background:none;color:var(--nm);font:600 14.5px Inter,system-ui,sans-serif;padding:8px 12px;cursor:pointer}
  .nwm .nw-bt{position:absolute;left:0;right:0;bottom:0;padding:24px 16px calc(16px + env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--nb) 40%);pointer-events:none}
  .nwm .nw-ok{pointer-events:auto;width:100%;height:56px;border:0;border-radius:18px;color:#fff;font:700 18px Inter,system-ui,sans-serif;background:linear-gradient(135deg,var(--na),var(--na2));box-shadow:0 8px 20px color-mix(in srgb,var(--na) 35%,transparent);cursor:pointer}
  .nwm .nw-ok small{font-weight:500;font-size:15px;opacity:.85}
  .nwm .nw-ok:active{filter:brightness(.93)}
  /* genel "basınca yeşil" kuralını bu pencerede kapat: Ajanda/Günlük penceresiyle aynı basma görünümü */
  .nwm,.nwm *{-webkit-tap-highlight-color:transparent}
  html body #ajPg .nwm .nw-tx:active{background:var(--ns)!important;color:var(--nt)!important;border-color:transparent!important}
  html body #ajPg .nwm .nw-chips button:active{background:var(--nc)!important;color:var(--nm)!important;border-color:transparent!important;filter:brightness(.95)}
  html body #ajPg .nwm .nw-chips button.on:active{background:var(--nt)!important;color:var(--nb)!important}
  html body #ajPg .nwm .nw-th:active{background:var(--nc)!important;color:var(--nt)!important;border-color:transparent!important;filter:brightness(.96)}
  html body #ajPg .nwm .nw-dots button:active,html body #ajPg .nwm .nw-pcs button[data-pc]:active{background:var(--c)!important;border-color:transparent!important;color:inherit!important;filter:brightness(.92)}
  html body #ajPg .nwm .nw-tg:active{border-color:transparent!important;filter:brightness(.95)}
  html body #ajPg .nwm .nw-tg:not(.on):active{background:color-mix(in srgb,var(--nt) 16%,transparent)!important}
  html body #ajPg .nwm .nw-tg.on:active{background:var(--na2)!important}
  html body #ajPg .nwm .nw-pcs .nw-more:active{background:var(--ns)!important;color:var(--nm)!important}
  html body #ajPg .nwm .nw-sav:active{background:var(--ns)!important;color:var(--nm)!important;border-color:transparent!important}
  html body #ajPg .nwm .nw-ok:active{background:linear-gradient(135deg,var(--na),var(--na2))!important;color:#fff!important;border-color:transparent!important}
  @media (min-width:700px) and (min-height:700px){#ajPg:has(.nwm){align-items:center}#ajPg .sheet.wz.nwm{border-radius:28px;height:min(880px,calc(100dvh - 48px))}}
  `;
  const nwst = document.createElement('style'); nwst.textContent = nwcss; document.head.appendChild(nwst);
  const WI = { x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>', dn: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>', rt: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>' };

  window.ajandaWizard = function (defaults) {
    const S = Object.assign({ title: '', sub: '', cstyle: 'gradient', ci: 0, c1: CCOLORS[0][0], c2: CCOLORS[0][1], spiral: false, img: null, t: 'lined', bg: '#fbf6ea', size: 'std', land: false, cw: 148, ch: 210, pages: 40, showTitle: false, cover: true, tab: 'cover' }, defaults || {});
    const COV = !!S.coverOnly, PK = 'ajanda-wiz-presets', U = { ci: false, bg: false };
    if (COV) { S.cover = true; S.tab = 'cover'; }
    const presets = () => { try { return JSON.parse(localStorage.getItem(PK) || '[]'); } catch (_) { return []; } };
    const dimsOf = () => { let w, h; if (S.size === 'custom') { w = 595; h = Math.round(595 * Math.max(40, S.ch) / Math.max(40, S.cw)); h = Math.max(240, Math.min(1500, h)); } else { const z = SIZES.find(x => x[0] === S.size) || SIZES[0]; w = z[2]; h = z[3]; } return S.land ? [h, w] : [w, h]; };
    const sizeName = () => { const z = SIZES.find(x => x[0] === S.size) || SIZES[0]; return (S.size === 'custom' ? `Özel ${S.cw}×${S.ch} mm` : z[1]) + ', ' + (S.land ? 'Yatay' : 'Portre'); };
    const cvOf = () => ({ style: S.cstyle, c1: S.c1, c2: S.c2, spiral: S.spiral, img: S.img, title: S.showTitle ? S.title : '', sub: S.sub });
    return sheet((box, done) => {
      box.classList.add('wz');
      const thumb = (w, cw, ch, fn) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = Math.round(w * 2 * ch / cw); const x = c.getContext('2d'); x.scale(c.width / cw, c.width / cw); fn(x, cw, ch); return c; };
      const grab = () => { const t = box.querySelector('#wt'); if (t) S.title = t.value; const s = box.querySelector('#ws'); if (s) S.sub = s.value; const p = box.querySelector('#wp'); if (p) S.pages = p.value; };
      const sizeScreen = () => {
        const mk = () => {
          box.innerHTML = `<div class="wh"><button class="rb" data-back>${WI.x}</button><div class="seg2"><button data-l="0" class="${S.land ? '' : 'on'}">Portre</button><button data-l="1" class="${S.land ? 'on' : ''}">Yatay</button></div><span style="width:44px"></span></div>
          <div class="wbody"><div class="card lst" style="padding:0 18px">${SIZES.map(([k, n]) => `<button data-z="${k}"><span>${n}</span>${S.size === k ? `<span class="ck">${WI.ok}</span>` : k === 'custom' ? WI.rt : ''}</button>`).join('')}</div>
          ${S.size === 'custom' ? `<div class="card"><div class="rw"><span>Genişlik</span><input type="text" inputmode="numeric" id="cw" value="${S.cw}" style="text-align:right"><span style="min-width:0;color:#777">mm</span></div><div class="rw"><span>Yükseklik</span><input type="text" inputmode="numeric" id="ch" value="${S.ch}" style="text-align:right"><span style="min-width:0;color:#777">mm</span></div></div>` : ''}</div>`;
          box.querySelector('[data-back]').onclick = () => { box.innerHTML = ''; const a = box.querySelector('#cw'); if (a) { S.cw = Math.max(40, Math.min(1000, +a.value || 148)); S.ch = Math.max(40, Math.min(1500, +box.querySelector('#ch').value || 210)); } draw(); };
          box.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { S.land = b.dataset.l === '1'; mk(); });
          box.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { S.size = b.dataset.z; if (S.size !== 'custom') draw(); else mk(); });
        };
        mk();
      };
      // yeni düzen: üstte ön izleme, altta kartlar, sabit Oluştur düğmesi (Ajanda/Günlük penceresiyle aynı)
      const catOf = (cats, k) => Math.max(0, cats.findIndex(c => c[1].includes(k)));
      if (U.cc == null) U.cc = catOf(CCATS, S.cstyle);
      if (U.pc == null) U.pc = catOf(PCATS, S.t);
      const clampPages = v => Math.max(1, Math.min(2000, parseInt(v, 10) || 1));
      const accent = () => S.cover ? [S.c1, `color-mix(in srgb,${S.c1} 62%,${S.c2})`] : ['var(--accent,#1f7a58)', 'var(--accent2,var(--accent,#1f7a58))'];
      const foot = () => { const b = box.querySelector('.nw-ok'); if (!b) return; if (COV) { b.textContent = 'Kaydet'; return; } const p = box.querySelector('#wp'); b.innerHTML = `Oluştur <small>· ${clampPages(p ? p.value : S.pages)} sayfa</small>`; };
      const paintHero = () => { const c = box.querySelector('.nw-cov'); if (c && c.tagName === 'CANVAS') drawCover(c.getContext('2d'), 420, 595, cvOf()); };
      const shell = () => {
        box.classList.add('nwm');
        box.innerHTML = `<span class="nw-grab"></span><div class="nw-top"><button type="button" class="nw-tx" data-x>Vazgeç</button><b>${COV ? 'Kapağı düzenle' : 'Yeni not defteri'}</b><span></span></div>
          <div class="nw-sc"></div><div class="nw-bt"><button type="button" class="nw-ok" data-o></button></div><input type="file" id="wfile" accept="image/*" hidden>`;
        box.querySelector('[data-x]').onclick = () => done(null);
        box.querySelector('[data-o]').onclick = () => { grab(); S.title = S.title.trim() || (COV ? 'Defter' : 'Yeni defter'); S.pages = clampPages(S.pages); done(S); };
        // üst kısımdan aşağı çekince kapanır (Ajanda/Günlük penceresi gibi)
        const tp = box.querySelector('.nw-top'); let y0 = null, dy = 0;
        tp.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; box.style.transition = 'none'; try { tp.setPointerCapture(e.pointerId); } catch (_) {} });
        tp.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${dy}px)`; });
        const up = () => { if (y0 == null) return; y0 = null; box.style.transition = 'transform .2s'; if (dy > 110) { grab(); box.style.transform = ''; done(null); } else box.style.transform = ''; };
        tp.addEventListener('pointerup', up); tp.addEventListener('pointercancel', up);
      };
      const draw = () => {
        if (!box.querySelector('.nw-sc')) shell();
        const sc = box.querySelector('.nw-sc'), st = sc.scrollTop, hsL = [...sc.querySelectorAll('.nw-hs')].map(e => e.scrollLeft);
        const ps = COV ? [] : presets(), [a1, a2] = accent();
        box.style.setProperty('--na', a1); box.style.setProperty('--na2', a2);
        const NOCV = `<span class="nw-none"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M7 17L17 7"/></svg></span>`;
        const CK = '<span class="ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>';
        const chips = (cats, on, key) => `<div class="nw-chips">${cats.map(([c], i) => `<button type="button" class="${i === on ? 'on' : ''}" data-${key}="${i}">${c}</button>`).join('')}</div>`;
        const ckeys = CCATS[U.cc][1], pkeys = PCATS[U.pc][1];
        const pcs = PCOLORS.concat(PCOLORS.indexOf(S.bg) < 0 ? [S.bg] : []);
        sc.innerHTML = `<div class="nw-hero"><div class="nw-pv">${S.cover ? '<canvas class="nw-cov" data-go="cv"></canvas>' : `<span class="nw-cov nw-cvno" data-go="cv">${NOCV}</span>`}${COV ? '' : '<span class="nw-pap" data-go="pp"></span>'}</div>
            ${S.cover ? `<div class="nw-dots">${CCOLORS.map((c, i) => `<button type="button" class="${S.ci === i ? 'on' : ''}" data-cc="${i}" aria-label="${CNAMES[i] || ''}" style="--c:linear-gradient(135deg,${c[0]},${c[1]});background:var(--c)"></button>`).join('')}</div>` : ''}
            <input type="text" id="wt" value="${esc(S.title)}" placeholder="${COV ? 'Defter adı' : 'Defterine bir ad ver'}" autocomplete="off"></div>
          ${ps.length ? `<div class="nw-sec">Şablonlarım</div><div class="nw-chips">${ps.map((p, i) => `<button type="button" data-ps="${i}">${esc(p.name)}</button>`).join('')}</div>` : ''}
          <div class="nw-sec" id="nwCv">Kapak</div>${chips(CCATS, U.cc, 'ccat')}
          <div class="nw-hs">${U.cc === 0 && !COV ? `<button type="button" class="nw-th ${S.cover ? '' : 'on'}" data-s="none">${NOCV}${S.cover ? '' : CK}<b>Kapak yok</b></button>` : ''}${ckeys.map(k => { const on = S.cover && S.cstyle === k; return `<button type="button" class="nw-th ${on ? 'on' : ''}" data-s="${k}"><span class="cv"></span>${on ? CK : ''}<b>${(CSTYLES.find(c => c[0] === k) || [0, k])[1]}</b></button>`; }).join('')}</div>
          ${S.cover ? `<div class="nw-card"><div class="nw-li"><span>Alt başlık</span><input type="text" id="ws" value="${esc(S.sub)}" placeholder="örn. 2027" autocomplete="off"></div><div class="nw-li"><span>Başlığı kapağa yaz</span><button type="button" class="nw-tg ${S.showTitle ? 'on' : ''}" id="wst" aria-label="Başlığı kapağa yaz"></button></div></div>` : ''}
          ${COV ? '' : `<div class="nw-sec" id="nwPp">Kâğıt</div>${chips(PCATS, U.pc, 'pcat')}
          <div class="nw-hs">${pkeys.map(k => { const on = S.t === k; return `<button type="button" class="nw-th ${on ? 'on' : ''}" data-p="${k}"><span class="pv"></span>${on ? CK : ''}<b>${(PAPERS.find(p => p[0] === k) || [0, k])[1]}</b></button>`; }).join('')}</div>
          <div class="nw-card"><div class="nw-li nw-col"><span>Kâğıt rengi</span><span class="nw-pcs">${pcs.map(c => `<button type="button" class="${S.bg === c ? 'on' : ''}" data-pc="${c}" style="--c:${c};background:var(--c)"></button>`).join('')}<button type="button" class="nw-more" data-pcm aria-label="Başka renk">+</button></span></div>
            <div class="nw-li" data-szrow><span>Boyut</span><span class="nw-vl">${esc(sizeName())} ›</span></div>
            <div class="nw-li"><span>Sayfa sayısı</span><input type="text" inputmode="numeric" id="wp" class="nw-num" value="${S.pages}" maxlength="4" autocomplete="off"></div></div>
          <button type="button" class="nw-sav" id="wsave">＋ Şablon olarak kaydet</button>`}`;
        // ön izlemeler
        const hc = sc.querySelector('canvas.nw-cov'); if (hc) { hc.width = 236; hc.height = Math.round(236 * 595 / 420); const x = hc.getContext('2d'); x.scale(hc.width / 420, hc.width / 420); drawCover(x, 420, 595, cvOf()); }
        const hp = sc.querySelector('.nw-pap'); if (hp) { const c = miniPaper({ t: S.t, bg: S.bg }, 92); c.className = 'nw-pap'; c.dataset.go = 'pp'; hp.replaceWith(c); }
        sc.querySelectorAll('[data-p] .pv').forEach(el => el.replaceWith(miniPaper({ t: el.parentNode.dataset.p, bg: S.bg }, 68)));
        sc.querySelectorAll('[data-s] .cv').forEach(el => { const k = el.parentNode.dataset.s; const c = thumb(68, 420, 595, () => { }); const x = c.getContext('2d');
          if (k === 'image' && !S.img) { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#e8e8ee'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#8a8fa0'; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round'; const m = c.width / 2, n = c.height / 2; x.strokeRect(m - 28, n - 23, 56, 46); x.beginPath(); x.moveTo(m - 23, n + 17); x.lineTo(m - 6, n); x.lineTo(m + 5, n + 11); x.lineTo(m + 12, n + 5); x.lineTo(m + 24, n + 17); x.stroke(); x.beginPath(); x.arc(m + 11, n - 9, 5, 0, 7); x.stroke(); }
          else drawCover(x, 420, 595, { style: k, c1: S.c1, c2: S.c2, spiral: S.spiral, img: S.img, title: '', sub: '' });
          el.replaceWith(c); });
        sc.querySelectorAll('.nw-hs').forEach((e, i) => { e.scrollLeft = hsL[i] || 0; });
        sc.scrollTop = st; if (st) requestAnimationFrame(() => { if (sc.isConnected && sc.scrollTop !== st) sc.scrollTop = st; });
        foot();
        // olaylar
        const on = (q, f) => sc.querySelectorAll(q).forEach(b => b.onclick = e => { grab(); f(b, e); });
        on('[data-go]', b => { const t = sc.querySelector(b.dataset.go === 'pp' ? '#nwPp' : '#nwCv'); if (t) sc.scrollTo({ top: t.offsetTop - 8, behavior: 'smooth' }); });
        on('[data-cc]', b => { S.ci = +b.dataset.cc; S.c1 = CCOLORS[S.ci][0]; S.c2 = CCOLORS[S.ci][1]; draw(); });
        on('[data-ccat]', b => { U.cc = +b.dataset.ccat; draw(); const h = sc.querySelectorAll('.nw-hs')[0]; if (h) h.scrollLeft = 0; });
        on('[data-pcat]', b => { U.pc = +b.dataset.pcat; draw(); const h = sc.querySelectorAll('.nw-hs')[1]; if (h) h.scrollLeft = 0; });
        on('[data-pc]', b => { S.bg = b.dataset.pc; draw(); });
        on('[data-pcm]', async () => { const f = window.ajandaPickColor; if (!f) return; const c = await f(S.bg); if (c) { S.bg = c; draw(); } });
        on('[data-p]', b => { S.t = b.dataset.p; draw(); });
        on('[data-szrow]', () => { box.classList.remove('nwm'); sizeScreen(); });
        on('#wst', () => { S.showTitle = !S.showTitle; draw(); });
        on('[data-ps]', b => { const p = presets()[+b.dataset.ps]; if (p) { Object.assign(S, p.s, { title: S.title, sub: S.sub }); U.cc = catOf(CCATS, S.cstyle); U.pc = catOf(PCATS, S.t); draw(); } });
        on('[data-s]', b => { const k = b.dataset.s; if (k === 'none') { S.cover = false; draw(); return; } S.cover = true;
          if (k === 'image') { S.cstyle = 'image'; const f = box.querySelector('#wfile'); f.value = ''; f.onchange = async () => { const file = f.files[0]; if (!file) return; try { const bl = await shrinkImage(file); const id = newImgId(); await imgPut(id, bl); S.img = id; } catch (_) { } draw(); }; if (S.img) draw(); f.click(); }
          else { S.cstyle = k; draw(); } });
        const sv = sc.querySelector('#wsave'); if (sv) sv.onclick = async () => { grab(); const name = ((window.ajandaAsk ? await window.ajandaAsk({ title: 'Şablon adı', value: 'Şablonum', okText: 'Kaydet' }) : prompt('Şablon adı', 'Şablonum')) || '').trim(); if (!name) return; const { title, sub, ...rest } = S; const list = presets(); list.push({ name, s: rest }); localStorage.setItem(PK, JSON.stringify(list.slice(-8))); draw(); };
        ['#wt', '#ws'].forEach(q => { const el = sc.querySelector(q); if (el) el.oninput = () => { grab(); paintHero(); }; });
        const wp = sc.querySelector('#wp'); if (wp) { wp.oninput = () => { wp.value = wp.value.replace(/\D/g, '').slice(0, 4); grab(); foot(); }; wp.onblur = () => { wp.value = clampPages(wp.value); grab(); foot(); }; wp.onfocus = () => { const v = wp.value; setTimeout(() => { if (document.activeElement === wp && wp.value === v) wp.select(); }, 0); }; }
      };
      draw();
    }).then(r => r && Object.assign(r, { dims: (() => { const S2 = r; let w, h; if (S2.size === 'custom') { w = 595; h = Math.max(240, Math.min(1500, Math.round(595 * Math.max(40, S2.ch) / Math.max(40, S2.cw)))); } else { const z = SIZES.find(x => x[0] === S2.size) || SIZES[0]; w = z[2]; h = z[3]; } return S2.land ? [h, w] : [w, h]; })() }));
  };
  window.ajandaBuildMap = function (r) {
    const pages = r.cover === false ? [] : [{ k: 'c' }]; for (let i = 0; i < r.pages; i++) pages.push({ k: 'b', t: r.t, bg: r.bg });
    const m = { v: 1, pages };
    if (r.cover !== false) m.cover = { style: r.cstyle, c1: r.c1, c2: r.c2, spiral: r.spiral, img: r.img, title: r.showTitle ? r.title : '', sub: r.sub };
    return m;
  };

  /* ---------------------------------------------------------------- sayfalar ekranı: çoklu seçim + sürükleyip sıralama + arama */
  const gcss = `
  .aj-pages .aj-cell,.aj-pages .aj-grid{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  .aj-pages .aj-cell .th{touch-action:pan-y}
  .aj-pages.selmode .star,.aj-pages.selmode .pgm{display:none}
  .aj-pages .aj-cell.sel .th{border-color:var(--accent,#5b4be0);box-shadow:0 0 0 3px var(--accent,#5b4be0);opacity:.8}
  .aj-pages .aj-cell.sel::after{content:"✓";position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:var(--accent,#5b4be0);color:#fff;font:700 15px/24px system-ui;text-align:center;z-index:3}
  .aj-pages .aj-cell.dropb .th{box-shadow:-5px 0 0 0 var(--accent,#5b4be0)}
  .aj-pages .aj-cell.dropa .th{box-shadow:5px 0 0 0 var(--accent,#5b4be0)}
  .aj-pages .aj-cell.dragsrc{opacity:.35}
  .aj-ghost{position:fixed;z-index:100002;width:92px;pointer-events:none;opacity:.88;transform:scale(1.04);box-shadow:0 12px 30px rgba(0,0,0,.35);border-radius:8px;overflow:hidden;background:#fff}
  .aj-ghost canvas{width:100%;display:block}
  .aj-selbar{position:absolute;left:0;right:0;bottom:0;display:none;gap:6px;flex-wrap:wrap;justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom));background:var(--panel,#fff);border-top:1px solid var(--line,#ddd);box-shadow:0 -6px 20px rgba(0,0,0,.12);z-index:5}
  .aj-pages.selmode .aj-selbar{display:flex}
  .aj-selbar button{padding:9px 12px;border-radius:12px;border:0;background:rgba(120,110,160,.15);color:inherit;font:700 13px system-ui;cursor:pointer}
  .aj-selbar button.bad{color:#d1344f}.aj-selbar .cnt{width:100%;text-align:center;font:700 12px system-ui;opacity:.7}
  .aj-selbar button[disabled]{opacity:.35;pointer-events:none}
  `;
  const gst = document.createElement('style'); gst.textContent = gcss; document.head.appendChild(gst);

  async function movePages(sel, beforeN) {
    const L = await currentList(), S = new Set(sel);
    const moved = L.filter((_, i) => S.has(i + 1)), rest = L.filter((_, i) => !S.has(i + 1));
    const keep = L.filter((_, i) => !S.has(i + 1) && i + 1 < beforeN).length;
    rest.splice(keep, 0, ...moved);
    return commit(rest, keep + 1);
  }

  async function searchSheet() {
    if (typeof pdf === 'undefined' || !pdf) return;
    const L = await currentList();
    const q = await sheet((box, done) => {
      box.innerHTML = `<h3>Sayfalarda ara</h3><input type="text" id="sq" placeholder="Aranacak kelime…" autocomplete="off"><div id="sr" style="margin-top:12px;max-height:50vh;overflow:auto"></div><div class="btns"><button data-x>Kapat</button></div>`;
      const inp = box.querySelector('#sq'), out = box.querySelector('#sr'); let tok = 0;
      box.querySelector('[data-x]').onclick = () => done(null);
      inp.oninput = async () => {
        const my = ++tok, term = inp.value.trim().toLocaleLowerCase('tr'); out.innerHTML = '';
        if (term.length < 2) return;
        out.innerHTML = '<div style="opacity:.6;padding:6px">Aranıyor…</div>'; let found = 0;
        const rows = [];
        for (let i = 0; i < L.length && my === tok; i++) {
          const e = L[i].e; if (e.k !== 'p') continue;
          try {
            const pg = await pdf.getPage(i + 1), tc = await pg.getTextContent(), txt = tc.items.map(t => t.str).join(' ');
            const at = txt.toLocaleLowerCase('tr').indexOf(term);
            if (at >= 0) { found++; const sn = txt.slice(Math.max(0, at - 24), at + 48).replace(/\s+/g, ' '); rows.push(`<button class="it" data-n="${i + 1}"><b>${i + 1}</b><span style="opacity:.75;font-weight:500;font-size:13px">…${esc(sn)}…</span></button>`); if (found >= 40) break; }
          } catch (_) {}
          if (i % 12 === 0 && my === tok) out.innerHTML = rows.join('') || '<div style="opacity:.6;padding:6px">Aranıyor…</div>';
        }
        if (my !== tok) return;
        out.innerHTML = rows.join('') || '<div style="opacity:.6;padding:6px">Sonuç yok. (Yalnızca PDF metni aranır; el yazısı aranamaz.)</div>';
        out.querySelectorAll('[data-n]').forEach(b => b.onclick = () => done(+b.dataset.n));
      };
      setTimeout(() => inp.focus(), 100);
    });
    if (q) { const g = document.querySelector('.aj-pages'); if (g) g.hidden = true; if (window.ajandaGoTo) window.ajandaGoTo(q); }
  }

  window.ajandaGridEnhance = function (gridEl) {
    if (gridEl._ajEnh) return; gridEl._ajEnh = true;
    const header = gridEl.querySelector('header'), closeBtn = header && header.querySelector('[data-close]');
    const mkChip = (txt, fn) => { const b = document.createElement('button'); b.className = 'aj-chip'; b.type = 'button'; b.textContent = txt; b.addEventListener('click', fn); header.insertBefore(b, closeBtn); return b; };
    let selMode = false; const sel = new Set();
    const bar = document.createElement('div'); bar.className = 'aj-selbar'; gridEl.appendChild(bar);
    const cells = () => [...gridEl.querySelectorAll('.aj-cell')];
    const paint = () => { cells().forEach(c => c.classList.toggle('sel', sel.has(+c.dataset.n))); renderBar(); };
    async function renderBar() {
      const L = await currentList(), arr = [...sel].sort((a, b) => a - b), n = arr.length;
      const allBlank = n > 0 && arr.every(i => L[i - 1] && L[i - 1].e.k === 'b');
      bar.innerHTML = `<div class="cnt">${n} sayfa seçili</div>
        <button data-a="all">Tümü</button><button data-a="dup" ${n ? '' : 'disabled'}>⎘ Çoğalt</button><button data-a="start" ${n ? '' : 'disabled'}>⇤ Başa</button><button data-a="end" ${n ? '' : 'disabled'}>⇥ Sona</button><button data-a="to" ${n ? '' : 'disabled'}>↦ Şuraya…</button><button data-a="paper" ${allBlank ? '' : 'disabled'}>📄 Kağıt</button><button class="bad" data-a="del" ${n && n < L.length ? '' : 'disabled'}>🗑 Sil</button>`;
      fixEmoji(bar); bar.querySelectorAll('[data-a]').forEach(b => b.onclick = () => run(b.dataset.a, arr, L));
    }
    async function run(a, arr, L) {
      const cov = L[0] && L[0].e.k === 'c', minDest = cov ? 2 : 1;
      if (a === 'all') { const total = L.length; const from = cov ? 2 : 1; if (sel.size >= total - (cov ? 1 : 0)) sel.clear(); else for (let i = from; i <= total; i++) sel.add(i); return paint(); }
      if (!arr.length) return;
      if (a === 'dup') { const out = []; L.forEach((it, i) => { out.push(it); if (arr.includes(i + 1)) out.push({ from: it.from, e: { ...it.e } }); }); return commit(out, arr[0] + 1); }
      if (a === 'start') return movePages(arr, minDest);
      if (a === 'end') return movePages(arr, L.length + 1);
      if (a === 'to') { const q = 'Hangi sayfanın önüne taşınsın? (1–' + (L.length + 1) + ', sona taşımak için ' + (L.length + 1) + ')'; const v = parseInt(window.ajandaAsk ? await window.ajandaAsk({ title: 'Sayfayı taşı', message: q, type: 'number', min: 1, max: L.length + 1, value: String(L.length + 1), okText: 'Taşı' }) : prompt(q, String(L.length + 1)), 10); if (!v) return; return movePages(arr, Math.max(minDest, Math.min(L.length + 1, v))); }
      if (a === 'paper') { const p = await pickPaper('Seçili sayfaların kağıdı', L[arr[0] - 1].e); if (!p) return; const out = L.map((it, i) => arr.includes(i + 1) ? { from: it.from, e: { k: 'b', t: p.t, bg: p.bg } } : it); return commit(out, arr[0]); }
      if (a === 'del') {
        const ok = await sheet((box, done) => { box.innerHTML = `<h3>${arr.length} sayfa silinsin mi?</h3><p style="opacity:.75;margin:0 0 6px">Bu sayfalardaki notlar da silinir.</p><div class="btns"><button data-x>Vazgeç</button><button class="pri" data-o style="background:#d1344f">Sil</button></div>`; box.querySelector('[data-x]').onclick = () => done(false); box.querySelector('[data-o]').onclick = () => done(true); });
        if (!ok) return; return commit(L.filter((_, i) => !arr.includes(i + 1)), Math.max(1, arr[0] - 1));
      }
    }
    const sch = mkChip('🔍', searchSheet); sch.setAttribute('aria-label', 'Ara'); fixEmoji(header);
    const selChip = mkChip('☑ Seç', () => { selMode = !selMode; sel.clear(); gridEl.classList.toggle('selmode', selMode); selChip.classList.toggle('on', selMode); selChip.textContent = selMode ? '✕ Bitti' : '☑ Seç'; fixEmoji(header); paint(); });
    fixEmoji(header);
    // seçim modunda dokunma
    gridEl.addEventListener('click', async e => {
      if (!selMode) return; const c = e.target.closest('.aj-cell'); if (!c) return;
      e.preventDefault(); e.stopPropagation();
      const n = +c.dataset.n, L = await currentList(); if (L[n - 1] && L[n - 1].e.k === 'c') return;
      sel.has(n) ? sel.delete(n) : sel.add(n); paint();
    }, true);
    // uzun basıp sürükleyerek sıralama
    let drag = null;
    gridEl.addEventListener('pointerdown', e => {
      if (selMode || e.button > 0) return; const th = e.target.closest('.th'); if (!th) return; const cell = th.closest('.aj-cell'); const n = +cell.dataset.n;
      const sx = e.clientX, sy = e.clientY; let timer = setTimeout(async () => {
        const L = await currentList(); if (L[n - 1] && L[n - 1].e.k === 'c') return;
        const g = document.createElement('div'); g.className = 'aj-ghost'; const cv = th.querySelector('canvas'); if (cv) { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; c2.getContext('2d').drawImage(cv, 0, 0); g.appendChild(c2); } else g.style.height = '130px';
        document.body.appendChild(g); cell.classList.add('dragsrc'); drag = { n, g, cell, target: null, before: true, cov: !!(L[0] && L[0].e.k === 'c') };
        g.style.left = (sx - 46) + 'px'; g.style.top = (sy - 60) + 'px'; if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
      }, 380);
      const cancel = () => { clearTimeout(timer); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); document.removeEventListener('touchmove', tm); };
      const mv = ev => {
        if (!drag) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) cancel(); return; }
        drag.g.style.left = (ev.clientX - 46) + 'px'; drag.g.style.top = (ev.clientY - 60) + 'px';
        gridEl.querySelectorAll('.dropb,.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
        const t = document.elementFromPoint(ev.clientX, ev.clientY), tc = t && t.closest && t.closest('.aj-cell');
        if (tc && tc !== drag.cell) { const r = tc.getBoundingClientRect(); drag.target = +tc.dataset.n; drag.before = ev.clientX < r.left + r.width / 2; tc.classList.add(drag.before ? 'dropb' : 'dropa'); } else drag.target = null;
        const gr = gridEl.querySelector('.aj-grid').getBoundingClientRect(); const grid = gridEl.querySelector('.aj-grid');
        if (ev.clientY < gr.top + 60) grid.scrollTop -= 14; else if (ev.clientY > gr.bottom - 60) grid.scrollTop += 14;
      };
      const tm = ev => { if (drag) ev.preventDefault(); };
      const up = async () => {
        const d = drag; drag = null; cancel(); if (!d) return;
        d.g.remove(); d.cell.classList.remove('dragsrc'); gridEl.querySelectorAll('.dropb,.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
        if (!d.target) return; let dest = d.before ? d.target : d.target + 1; if (d.cov) dest = Math.max(2, dest);
        if (dest === d.n || dest === d.n + 1) return; movePages([d.n], dest);
      };
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      document.addEventListener('touchmove', tm, { passive: false });
    });
  };


  /* ---------------------------------------------------------------- ses kaydı (sayfaya bağlı) */
  const audGet = () => { try { return JSON.parse(localStorage.getItem(AUDIOKEY) || '{}'); } catch (_) { return {}; } };
  const audSet = o => localStorage.setItem(AUDIOKEY, JSON.stringify(o));
  const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  async function audioSheet() {
    const cur = (typeof current !== 'undefined' ? current : 1);
    const target = cur, nums = [cur];
    let rec = null, chunks = [], t0 = 0, timer = 0, stream = null;
    const urls = [];
    await sheet((box, done) => {
      const draw = async () => {
        const all = audGet(), pages = Object.keys(all).map(Number).filter(n => (all[n] || []).length).sort((a, b) => a - b);
        const mine = pages.sort((a, b) => (a === target ? -1 : b === target ? 1 : a - b));
        box.innerHTML = `<h3>Ses kaydı</h3>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><button class="chip ${rec ? 'on' : ''}" id="arec" style="padding:12px 16px;font-size:15px;${rec ? 'background:#d1344f' : ''}">${rec ? '■ Durdur' : '● Kaydet'}</button><span id="atime" style="font:700 15px system-ui;opacity:.8">${rec ? '0:00' : 'Sayfa ' + target + ' için'}</span></div>
        <div id="alist">${mine.length ? '' : '<p style="opacity:.6;margin:14px 0">Henüz kayıt yok</p>'}</div><div class="btns"><button data-x>Kapat</button></div>`;
        const list = box.querySelector('#alist');
        for (const n of mine) for (const r of all[n]) {
          const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line,#ddd)';
          row.innerHTML = `<b style="min-width:54px">Sayfa ${n}</b><audio controls preload="none" style="flex:1;min-width:0;height:34px"></audio><span style="opacity:.6;font-size:12px">${fmtT(r.dur || 0)}</span><button class="chip" data-d style="padding:6px 10px">🗑</button>`;
          const au = row.querySelector('audio');
          au.addEventListener('play', async () => { if (au.src) return; const b = await imgGet(r.id); if (b) { const u = URL.createObjectURL(b); urls.push(u); au.src = u; au.play(); } }, { once: false });
          row.querySelector('[data-d]').onclick = async () => { const a2 = audGet(); a2[n] = (a2[n] || []).filter(x => x.id !== r.id); if (!a2[n].length) delete a2[n]; audSet(a2); draw(); };
          list.appendChild(row);
        }
        box.querySelector('[data-x]').onclick = () => { if (rec) { try { rec.stop(); } catch (_) {} } urls.forEach(u => URL.revokeObjectURL(u)); done(null); };
        box.querySelector('#arec').onclick = async () => {
          if (rec) { rec.stop(); return; }
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m));
            rec = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined); chunks = []; t0 = Date.now();
            rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
            rec.onstop = async () => {
              clearInterval(timer); stream.getTracks().forEach(t => t.stop());
              const blob = new Blob(chunks, { type: rec.mimeType || 'audio/mp4' }), dur = (Date.now() - t0) / 1000; rec = null;
              if (blob.size > 200) { const id = 'au-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await imgPut(id, blob); const a2 = audGet(); (a2[target] = a2[target] || []).push({ id, t: Date.now(), dur }); audSet(a2); }
              draw();
            };
            rec.start(); draw(); const tt = box.querySelector('#atime'); timer = setInterval(() => { const el2 = box.querySelector('#atime'); if (el2) el2.textContent = fmtT((Date.now() - t0) / 1000); }, 500);
          } catch (e) { rec = null; (window.ajandaInfo || alert)('Mikrofona erişilemedi', 'Uygulamanın mikrofon izni açık mı? Ayarlardan izin verip tekrar dene.'); }
        };
      };
      draw();
    });
    // Pencere dışına dokunarak kapatınca da Kapat düğmesiyle aynısı yapılır: kayıt durur (kaydedilir), ses adresleri bırakılır
    if (rec) { try { rec.stop(); } catch (_) {} }
    urls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
  }
  window.ajandaAudio = () => audioSheet();

  // Kapaklarda defter adı yazmasın: mevcut defterlerin kapağından ad bir kez kaldırılır, kütüphane önizlemesi yenilenir.
  (function noTitleMigrate(tries) {
    const lib = window.ajandaLib;
    if (!lib || !lib.lib || !lib.putThumb) { if ((tries || 0) < 40) setTimeout(() => noTitleMigrate((tries || 0) + 1), 500); return; }
    try { if (localStorage.getItem('ajanda-cover-notitle-v1')) return; } catch (_) { return; }
    (async () => {
      for (const d of lib.lib.docs) {
        const key = d.id === 'default' ? MAPKEY : `d:${d.id}:${MAPKEY}`;
        let map = null; try { map = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
        if (!map || !map.cover || !map.cover.title) continue;
        map.cover.title = ''; map.cover.sub = '';
        try { localStorage.setItem(key, JSON.stringify(map)); } catch (_) { continue; }
        try {
          const cv = document.createElement('canvas'); cv.width = 320; cv.height = Math.round(320 * 595 / 420); const x = cv.getContext('2d'); x.scale(320 / 420, 320 / 420);
          await drawCover(x, 420, 595, map.cover);
          const b = await new Promise(res => cv.toBlob(res, 'image/jpeg', .85)); if (b) await lib.putThumb(d.id, b);
        } catch (_) {}
      }
      try { localStorage.setItem('ajanda-cover-notitle-v1', '1'); } catch (_) {}
      try { window.ajandaLib.refresh(); } catch (_) {}
    })();
  })();
  window.ajandaEditCover = async function (id) {
    const lib = window.ajandaLib; if (!lib) return;
    const key = id === 'default' ? MAPKEY : `d:${id}:${MAPKEY}`;
    let map = null; try { map = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
    if (map && !map.cover && map.planner && window.ajandaEditPlannerCover && map.pages && map.pages[0] && /^j?cover$/.test(map.pages[0].v)) return window.ajandaEditPlannerCover(id);
    if (!map || !map.cover) { (window.ajandaInfo || alert)('Kapak sayfası yok', 'Bu defterde ayrı bir kapak sayfası bulunmuyor.'); return; }
    const c = map.cover, ci = CCOLORS.findIndex(x => x[0] === c.c1 && x[1] === c.c2);
    const r = await window.ajandaWizard({ coverOnly: true, cstyle: c.style || 'solid', c1: c.c1, c2: c.c2, ci: Math.max(0, ci), spiral: false, img: c.img || null, title: c.title || (lib.lib.docs.find(d => d.id === id) || {}).title || '', sub: c.sub || '', showTitle: !!c.title });
    if (!r) return;
    map.cover = { style: r.cstyle, c1: r.c1, c2: r.c2, spiral: r.spiral, img: r.img, title: r.showTitle ? r.title : '', sub: r.sub };
    localStorage.setItem(key, JSON.stringify(map));
    // kütüphane önizlemesi
    try {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = Math.round(320 * 595 / 420); const x = cv.getContext('2d'); x.scale(320 / 420, 320 / 420);
      await drawCover(x, 420, 595, map.cover);
      const b = await new Promise(res => cv.toBlob(res, 'image/jpeg', .85)); if (b && lib.putThumb) await lib.putThumb(id, b);
      const d = lib.lib.docs.find(d => d.id === id); if (d) { d.color = r.c1; d.coverMode = 'preview'; lib.touch(id); }
    } catch (_) {}
    if (id === lib.docId) { await new Promise(r2 => setTimeout(r2, 600)); localStorage.setItem('ajanda-skip-lib', '1'); location.reload(); }
    else if (lib.refresh) lib.refresh();
  };
  window.ajandaPapers = { PAPERS, PCOLORS, drawPaper, drawCover };
})();

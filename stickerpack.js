/* Ajanda Studio — stickerpack.js: gelişmiş sticker seçici (emoji, bant, etiket, simge, planlayıcı parçaları). */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const PAL = ['#fde2e8', '#fff1c9', '#e0f2e9', '#dbeafe', '#ede9fe', '#ffe4d1', '#d9f3ef', '#f3e8ff'];
  const STR = ['#ec4899', '#f59e0b', '#eab308', '#10b981', '#0ea5e9', '#6366f1', '#f97316', '#14b8a6'];
  const SANS = "font-family=\"Inter,system-ui,-apple-system,'SF Pro Rounded','Segoe UI',Arial,sans-serif\" font-weight=\"800\" letter-spacing=\".3\"";
  const SERIF = SANS;
  const SVG = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const uid = () => 'p' + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const mix = (c, k) => { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = v => Math.round(v + (255 - v) * k); return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join(''); };
  const G = c => { const id = uid(); return { d: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, .28)}"/><stop offset="1" stop-color="${c}"/></linearGradient>`, f: `url(#${id})` }; };
  /* ---- Bantlar ---- */
  function tape(c, pat) {
    const id = uid(); let defs = '', fill = c;
    if (pat === 'stripe') { defs = `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="${c}"/><rect width="8" height="16" fill="#fff" opacity=".55"/></pattern>`; fill = `url(#${id})`; }
    else if (pat === 'dots') { defs = `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="${c}"/><circle cx="9" cy="9" r="3.2" fill="#fff" opacity=".75"/></pattern>`; fill = `url(#${id})`; }
    else if (pat === 'grid') { defs = `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${c}"/><path d="M0 0H14M0 0V14" stroke="#fff" stroke-width="1.6" opacity=".7"/></pattern>`; fill = `url(#${id})`; }
    let d = 'M7 0H233'; for (let y = 0, i = 0; y < 56; y += 8, i++) d += ` L${i % 2 ? 233 : 240} ${y + 8}`; d += ' H7'; for (let y = 56, i = 0; y > 0; y -= 8, i++) d += ` L${i % 2 ? 7 : 0} ${y - 8}`; d += 'Z';
    return SVG(240, 56, `<defs>${defs}</defs><path d="${d}" fill="${fill}" opacity=".92"/><path d="${d}" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="1"/>`);
  }
  /* ---- Etiketler ---- */
  const tw = t => Math.max(90, 46 + t.length * 15);
  function pill(t, c, txt) { const w = tw(t), q = G(c); return SVG(w, 52, `<defs>${q.d}</defs><rect x="2" y="2" width="${w - 4}" height="48" rx="24" fill="${q.f}"/><rect x="6" y="5" width="${w - 12}" height="18" rx="9" fill="#fff" opacity=".18"/><text x="${w / 2}" y="34" text-anchor="middle" font-size="24" ${SANS} fill="${txt || '#fff'}">${esc(t)}</text>`); }
  function ribbon(t, c) { const w = tw(t) + 30, q = G(c); return SVG(w, 60, `<defs>${q.d}</defs><path d="M0 8H${w}L${w - 16} 30 ${w} 52H0L16 30Z" fill="${q.f}"/><path d="M14 52v6l10-5zM${w - 14} 52v6l-10-5z" fill="rgba(0,0,0,.25)"/><text x="${w / 2}" y="39" text-anchor="middle" font-size="24" ${SERIF} fill="#fff">${esc(t)}</text>`); }
  function tag(t, c) { const w = tw(t) + 20, q = G(c); return SVG(w, 56, `<defs>${q.d}</defs><path d="M4 6H${w - 22}L${w - 3} 28 ${w - 22} 50H4Z" fill="${q.f}" stroke="${q.f}" stroke-width="4" stroke-linejoin="round"/><circle cx="${w - 26}" cy="28" r="5" fill="#fff" opacity=".9"/><text x="16" y="36" font-size="24" ${SANS} fill="#fff">${esc(t)}</text>`); }
  function box(t, c, tc) { const w = tw(t) + 20; return SVG(w, 64, `<rect x="3" y="3" width="${w - 6}" height="58" rx="10" fill="${c}" opacity=".5"/><rect x="3" y="3" width="${w - 6}" height="58" rx="10" fill="none" stroke="${tc}" stroke-width="3" stroke-dasharray="9 7"/><text x="${w / 2}" y="41" text-anchor="middle" font-size="24" ${SERIF} fill="${tc}">${esc(t)}</text>`); }
  function bubble(t, c) { const w = tw(t) + 10, q = G(c); return SVG(w, 76, `<defs>${q.d}</defs><path d="M20 4H${w - 20}a16 16 0 0 1 16 16v22a16 16 0 0 1-16 16H44L24 72V58H20A16 16 0 0 1 4 42V20A16 16 0 0 1 20 4Z" fill="${q.f}"/><text x="${w / 2}" y="40" text-anchor="middle" font-size="24" ${SANS} fill="#fff">${esc(t)}</text>`); }
  function ticket(t, c) { const w = tw(t) + 30, q = G(c); return SVG(w, 64, `<defs>${q.d}</defs><path d="M6 4H${w - 6}V22a10 10 0 0 0 0 20V60H6V42a10 10 0 0 0 0-20Z" fill="${q.f}"/><path d="M${w - 52} 8V56" stroke="#fff" stroke-width="3" stroke-dasharray="4 6" opacity=".8"/><text x="${(w - 52) / 2 + 6}" y="40" text-anchor="middle" font-size="22" ${SANS} fill="#fff">${esc(t)}</text>`); }
  const badge = (t, c) => { const q = G(c); return SVG(70, 70, `<defs>${q.d}</defs><circle cx="35" cy="35" r="32" fill="${q.f}"/><circle cx="35" cy="35" r="26" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 4" opacity=".8"/><text x="35" y="43" text-anchor="middle" font-size="${t.length > 2 ? 19 : 24}" ${SANS} fill="#fff">${esc(t)}</text>`); };
  const sticky = (c, lines) => SVG(150, 150, `<path d="M8 8H142V112L112 142H8Z" fill="${c}"/><path d="M112 142V112H142Z" fill="rgba(0,0,0,.12)"/><path d="M8 8H142V20H8Z" fill="rgba(0,0,0,.06)"/>${lines ? [44, 66, 88].map(y => `<path d="M24 ${y}H126" stroke="rgba(0,0,0,.18)" stroke-width="2"/>`).join('') : ''}`);
  const polaroid = () => SVG(150, 176, `<rect x="6" y="6" width="138" height="164" rx="3" fill="#fff" stroke="rgba(0,0,0,.12)"/><rect x="18" y="18" width="114" height="112" fill="#eceef5"/><path d="M18 118l32-34 24 24 20-18 38 36v4H18Z" fill="#c9cfe4"/><circle cx="104" cy="46" r="10" fill="#fff"/>`);
  /* ---- Simgeler (100x100) ---- */
  const I = (b) => SVG(100, 100, b);
  const sk = (f, s) => `fill="${f}" stroke="${s}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
  const ICONS = {
    'Yıldız': I(`<path d="M50 8l12 27 29 3-22 20 7 29-26-15-26 15 7-29L9 38l29-3z" ${sk('#fcd34d', '#d97706')}/>`),
    'Kalp': I(`<path d="M50 88C20 66 8 48 8 32a22 22 0 0 1 42-9 22 22 0 0 1 42 9c0 16-12 34-42 56z" ${sk('#f472b6', '#db2777')}/><path d="M22 30a12 12 0 0 1 12-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`),
    'Onay': I(`<circle cx="50" cy="50" r="42" ${sk('#34d399', '#059669')}/><path d="M28 52l16 16 28-34" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`),
    'Ünlem': I(`<path d="M50 8L94 86H6Z" ${sk('#ffcf44', '#d97706')}/><path d="M50 36v26" stroke="#5a3b00" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="73" r="5" fill="#5a3b00"/>`),
    'Bayrak': I(`<path d="M22 90V10" stroke="#6b5d51" stroke-width="6" stroke-linecap="round"/><path d="M24 14H80L66 36 80 58H24Z" ${sk('#ec4899', '#be185d')}/>`),
    'Çan': I(`<path d="M50 10c-18 0-26 14-26 32v16L14 72h72L76 58V42c0-18-8-32-26-32z" ${sk('#fcd34d', '#d97706')}/><path d="M42 80a8 8 0 0 0 16 0" ${sk('#d97706', '#a67400')}/>`),
    'Saat': I(`<circle cx="50" cy="50" r="40" ${sk('#fff', '#60a5fa')}/><path d="M50 26v26l18 10" fill="none" stroke="#60a5fa" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
    'Konum': I(`<path d="M50 94C28 66 18 52 18 38a32 32 0 0 1 64 0c0 14-10 28-32 56z" ${sk('#fb923c', '#ea580c')}/><circle cx="50" cy="38" r="12" fill="#fff"/>`),
    'Ayraç': I(`<path d="M24 8h52v84L50 72 24 92Z" ${sk('#818cf8', '#4f46e5')}/>`),
    'Ampul': I(`<path d="M50 8a28 28 0 0 0-14 52v10h28V60A28 28 0 0 0 50 8z" ${sk('#fde68a', '#d97706')}/><path d="M38 80h24M42 90h16" stroke="#6b5d51" stroke-width="6" stroke-linecap="round"/>`),
    'Güneş': I(`<circle cx="50" cy="50" r="20" ${sk('#fcd34d', '#d97706')}/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M50 10v10" stroke="#f0a030" stroke-width="6" stroke-linecap="round" transform="rotate(${a} 50 50)"/>`).join('')}`),
    'Bulut': I(`<path d="M28 76a18 18 0 0 1-2-36 24 24 0 0 1 46-4 18 18 0 0 1 2 40z" ${sk('#e8f1fb', '#7aa5d0')}/>`),
    'Yağmur': I(`<path d="M28 58a18 18 0 0 1-2-36 24 24 0 0 1 46-4 18 18 0 0 1 2 40z" ${sk('#e8f1fb', '#7aa5d0')}/><path d="M32 70l-6 14M52 70l-6 14M72 70l-6 14" stroke="#60a5fa" stroke-width="6" stroke-linecap="round"/>`),
    'Ay': I(`<path d="M68 12A40 40 0 1 0 90 66 34 34 0 0 1 68 12z" ${sk('#fde68a', '#d97706')}/>`),
    'Damla': I(`<path d="M50 8C34 32 22 46 22 62a28 28 0 0 0 56 0C78 46 66 32 50 8z" ${sk('#7dd3fc', '#0284c7')}/><path d="M36 62a14 14 0 0 0 10 14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>`),
    'Kahve': I(`<path d="M14 36h56v30a24 24 0 0 1-24 24h-8A24 24 0 0 1 14 66z" ${sk('#fff', '#8a5a3c')}/><path d="M70 44h8a10 10 0 0 1 0 22h-8" fill="none" stroke="#8a5a3c" stroke-width="5"/><path d="M30 14c-6 6 6 10 0 18M46 14c-6 6 6 10 0 18" fill="none" stroke="#b89a85" stroke-width="4" stroke-linecap="round"/>`),
    'Yaprak': I(`<path d="M12 88C8 40 40 12 90 10c2 50-26 80-72 78z" ${sk('#6cc070', '#059669')}/><path d="M12 88C34 62 52 44 78 24" fill="none" stroke="#059669" stroke-width="4" stroke-linecap="round"/>`),
    'Hediye': I(`<rect x="12" y="38" width="76" height="52" rx="4" ${sk('#f472b6', '#db2777')}/><rect x="8" y="26" width="84" height="16" rx="4" ${sk('#f9a8d4', '#db2777')}/><path d="M50 26v64" stroke="#fcd34d" stroke-width="10"/><path d="M50 26C36 10 22 14 30 24c6 6 20 2 20 2zM50 26c14-16 28-12 20-2-6 6-20 2-20 2z" ${sk('#fcd34d', '#d97706')}/>`),
    'Kitap': I(`<path d="M10 20c14-6 28-6 40 4 12-10 26-10 40-4v62c-14-6-28-6-40 4-12-10-26-10-40-4z" ${sk('#cfe3f3', '#60a5fa')}/><path d="M50 24v62" stroke="#60a5fa" stroke-width="4"/>`),
    'Kalem': I(`<path d="M18 82l6-22L66 18a10 10 0 0 1 14 0l2 2a10 10 0 0 1 0 14L40 76z" ${sk('#fcd34d', '#d97706')}/><path d="M18 82l6-22 16 16z" ${sk('#f3d9ae', '#a67400')}/>`),
    'Telefon': I(`<rect x="26" y="8" width="48" height="84" rx="10" ${sk('#e3d6f0', '#818cf8')}/><circle cx="50" cy="80" r="4" fill="#818cf8"/>`),
    'Araba': I(`<path d="M10 62l8-22a10 10 0 0 1 9-6h46a10 10 0 0 1 9 6l8 22v16H10z" ${sk('#fb923c', '#ea580c')}/><circle cx="30" cy="80" r="10" ${sk('#444', '#222')}/><circle cx="70" cy="80" r="10" ${sk('#444', '#222')}/>`),
    'Kupa': I(`<path d="M26 10h48v26a24 24 0 0 1-48 0z" ${sk('#fcd34d', '#d97706')}/><path d="M26 18H10c0 16 6 24 18 26M74 18h16c0 16-6 24-18 26" fill="none" stroke="#d97706" stroke-width="5"/><path d="M40 62h20v14H40zM28 76h44v12H28z" ${sk('#fcd34d', '#d97706')}/>`)
  };
  /* ---- Ruh hali ---- */
  const FACE = (mouth, brow) => I(`<circle cx="50" cy="50" r="42" ${sk('#fcd34d', '#d97706')}/><circle cx="36" cy="42" r="5" fill="#5a3b00"/><circle cx="64" cy="42" r="5" fill="#5a3b00"/>${mouth}${brow || ''}`);
  const MOODS = {
    'Harika': FACE('<path d="M28 58q22 28 44 0" fill="#5a3b00" stroke="#5a3b00" stroke-width="3" stroke-linejoin="round"/>'),
    'İyi': FACE('<path d="M30 62q20 14 40 0" fill="none" stroke="#5a3b00" stroke-width="5" stroke-linecap="round"/>'),
    'Idare': FACE('<path d="M32 66h36" stroke="#5a3b00" stroke-width="5" stroke-linecap="round"/>'),
    'Kötü': FACE('<path d="M30 72q20-14 40 0" fill="none" stroke="#5a3b00" stroke-width="5" stroke-linecap="round"/>', '<path d="M28 32l16 4M72 32l-16 4" stroke="#5a3b00" stroke-width="4" stroke-linecap="round"/>'),
    'Yorgun': FACE('<path d="M34 68h32" stroke="#5a3b00" stroke-width="5" stroke-linecap="round"/>', '').replace(/<circle cx="36" cy="42" r="5" fill="#5a3b00"\/><circle cx="64" cy="42" r="5" fill="#5a3b00"\/>/, '<path d="M28 44h16M56 44h16" stroke="#5a3b00" stroke-width="5" stroke-linecap="round"/>')
  };
  /* ---- Planlayıcı parçaları ---- */
  const DAYS = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT', 'PAZ'];
  const habit = (n, c) => SVG(n * 50 + 6, 56, Array.from({ length: n }, (_, i) => `<circle cx="${28 + i * 50}" cy="28" r="20" fill="#fff" stroke="${c}" stroke-width="4"/>`).join(''));
  const habitDays = c => SVG(7 * 50 + 6, 74, DAYS.map((d, i) => `<text x="${28 + i * 50}" y="14" text-anchor="middle" font-size="13" ${SANS} fill="${c}">${d}</text><circle cx="${28 + i * 50}" cy="46" r="20" fill="#fff" stroke="${c}" stroke-width="4"/>`).join(''));
  const water = n => SVG(n * 44 + 6, 58, Array.from({ length: n }, (_, i) => `<path d="M${25 + i * 44} 6C${15 + i * 44} 22 ${8 + i * 44} 30 ${8 + i * 44} 38a17 17 0 0 0 34 0c0-8-7-16-17-32z" fill="#fff" stroke="#60a5fa" stroke-width="3.5"/>`).join(''));
  const bar = (c) => SVG(240, 40, `<rect x="3" y="8" width="234" height="24" rx="12" fill="#fff" stroke="${c}" stroke-width="3.5"/>${[1, 2, 3, 4].map(i => `<path d="M${3 + i * 47} 8v24" stroke="${c}" stroke-width="2" opacity=".5"/>`).join('')}`);
  const checklist = c => SVG(200, 150, [0, 1, 2, 3].map(i => `<rect x="6" y="${8 + i * 36}" width="22" height="22" rx="5" fill="#fff" stroke="${c}" stroke-width="3.5"/><path d="M38 ${25 + i * 36}H194" stroke="${c}" stroke-width="2.5" opacity=".55"/>`).join(''));
  const arrow = c => SVG(160, 70, `<path d="M8 50C40 6 100 6 140 40" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/><path d="M122 20l22 22-30 6" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
  const underline = c => SVG(200, 30, `<path d="M6 18C40 6 70 26 104 14s60 6 90-4" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`);
  const marker = c => SVG(220, 44, `<path d="M8 10C60 6 150 8 210 12L206 34C150 38 60 36 6 32Z" fill="${c}" opacity=".5"/>`);
  const burst = (c, t) => SVG(120, 120, `<path d="${(() => { let d = ''; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? 40 : 58; d += (i ? 'L' : 'M') + (60 + Math.cos(a) * r).toFixed(1) + ' ' + (60 + Math.sin(a) * r).toFixed(1); } return d + 'Z'; })()}" fill="${c}"/><text x="60" y="68" text-anchor="middle" font-size="22" ${SANS} fill="#fff">${esc(t)}</text>`);
  const bracket = c => SVG(60, 150, `<path d="M44 8H20a8 8 0 0 0-8 8v118a8 8 0 0 0 8 8h24" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`);
  const frame = c => SVG(200, 200, `<rect x="8" y="8" width="184" height="184" rx="14" fill="none" stroke="${c}" stroke-width="5"/><rect x="20" y="20" width="160" height="160" rx="8" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="6 6"/>`);
  const doodleStar = c => SVG(90, 90, `<path d="M45 6l10 26 28 2-22 18 8 28-24-16-24 16 8-28L7 34l28-2z" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="1 8"/>`);

  const EMOJI = {
    'Yüzler': '😀😁😂🥹😊😍🥰😎🤩🤔😴🥳😇🙃😭😡🤗😬🫶👍👏🙌💪',
    'Kalp & yıldız': '❤️🧡💛💚💙💜🖤🤍💖💝✨⭐🌟💫🔥💥🎉🎊🏆🥇🎯💎🔔',
    'Doğa': '🌸🌷🌹🌻🌼🌿🍀🍃🌱🌵🌴🍂🍁🌈☀️🌙⭐☁️⛅🌧️❄️⚡🌊🦋🐝🐞',
    'Yiyecek': '☕🍵🥐🍞🥞🍳🥗🍕🍔🍜🍣🍰🧁🍩🍪🍫🍎🍓🍌🍇🍉🥑🥕🍷',
    'Aktivite': '📚📖✏️🖊️📝📌📍📎🗓️⏰💻📱🎧🎵🎬🎨🏃🚴🧘🏋️⚽🎮✈️🚗',
    'Semboller': '✅❌⚠️❗❓💡🔒🔑📣💬💭➡️⬅️⬆️⬇️🔁➕➖💯🆕🔖🏷️💰📅'
  };
  const splitEmoji = s => (typeof Intl !== 'undefined' && Intl.Segmenter) ? [...new Intl.Segmenter('tr', { granularity: 'grapheme' }).segment(s)].map(x => x.segment) : [...s];

  /* ---- Yaptığım sticker'lar (IndexedDB) ---- */
  const MY = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('ajanda-mystickers', 1); r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('s', mode), st = t.objectStore('s'), rq = fn(st); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }); };
    return {
      addMany: (blobs, pack, t0) => tx('readwrite', st => { blobs.forEach((blob, k) => st.put({ id: Date.now() + '-' + k + '-' + Math.random().toString(36).slice(2, 6), blob, t: t0 - k, pack: pack || null })); return null; }),
      add: (blob, pack, t) => tx('readwrite', st => st.put({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), blob, t: t || Date.now(), pack: pack || null })),
      all: async () => ((await tx('readonly', st => st.getAll())) || []).sort((a, b) => b.t - a.t),
      del: id => tx('readwrite', st => st.delete(id)),
      touch: id => tx('readwrite', st => { const rq = st.get(id); rq.onsuccess = () => { const r = rq.result; if (r) { r.used = Date.now(); st.put(r); } }; return rq; }),
      toggleFav: id => tx('readwrite', st => { const rq = st.get(id); rq.onsuccess = () => { const r = rq.result; if (r) { r.fav = !r.fav; st.put(r); } }; return rq; }),
      delPack: async name => { const all = (await tx('readonly', st => st.getAll())) || []; for (const r of all) if (r.pack === name) await tx('readwrite', st => st.delete(r.id)); }
    };
  })();
  // Küçük önizlemeler bellekte tutulur: paket eklenince hepsi hemen görünür, tek tek dokunmak gerekmez.
  const THUMBS = new Map();
  function thumb(it) {
    if (THUMBS.has(it.id)) return THUMBS.get(it.id);
    const p = (async () => {
      try {
        const bm = await createImageBitmap(it.blob), S = 192, k = Math.min(1, S / Math.max(bm.width, bm.height));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, c.width, c.height); try { bm.close(); } catch (_) {}
        return c.toDataURL('image/png');
      } catch (_) { return URL.createObjectURL(it.blob); }
    })();
    THUMBS.set(it.id, p); return p;
  }
  window.ajandaSaveSticker = blob => MY.add(blob).catch(e => console.warn('sticker kaydedilemedi', e));

  function build() {
    const T = [], L = [], X = {};
    // Bant
    const tapes = []; ['solid', 'stripe', 'dots', 'grid'].forEach((p, pi) => PAL.slice(0, pi === 0 ? 8 : 6).forEach((c, ci) => tapes.push({ n: p + ci, svg: tape(pi === 0 ? PAL[ci] : STR[ci], p), w: .46 })));
    X.bant = tapes;
    const labels = [];
    ['Önemli!', 'Yapılacaklar', 'Notlar', 'Alışveriş', 'Doğum günü', 'Toplantı', 'Ödev', 'Sınav'].forEach((t, i) => labels.push({ n: t, svg: pill(t, STR[i % 8]), w: .3 }));
    ['Bugün', 'Hedefler', 'Fikirler', 'Hatırlat'].forEach((t, i) => labels.push({ n: t, svg: ribbon(t, STR[(i + 2) % 8]), w: .32 }));
    ['Acil', 'Plan', 'Proje', 'Tatil'].forEach((t, i) => labels.push({ n: t, svg: tag(t, STR[(i + 4) % 8]), w: .26 }));
    ['Not', 'Dikkat', 'İpucu', 'Soru'].forEach((t, i) => labels.push({ n: t, svg: box(t, PAL[i * 2 % 8], STR[i * 2 % 8]), w: .28 }));
    ['Merhaba!', 'Harika', 'Teşekkürler'].forEach((t, i) => labels.push({ n: t, svg: bubble(t, STR[(i + 1) % 8]), w: .3 }));
    ['Bilet', 'Etkinlik', 'Randevu'].forEach((t, i) => labels.push({ n: t, svg: ticket(t, STR[(i + 5) % 8]), w: .3 }));
    DAYS.forEach((d, i) => labels.push({ n: d, svg: badge(d, STR[i % 8]), w: .13 }));
    ['1', '2', '3', '4', '5', '!'].forEach((d, i) => labels.push({ n: d, svg: badge(d, STR[(i + 3) % 8]), w: .1 }));
    X.etiket = labels;
    X.simge = Object.entries(ICONS).map(([n, svg]) => ({ n, svg, w: .16 })).concat(Object.entries(MOODS).map(([n, svg]) => ({ n: 'Ruh: ' + n, svg, w: .15 })));
    const plan = [];
    STR.slice(0, 5).forEach(c => plan.push({ n: 'Alışkanlık 7', svg: habitDays(c), w: .5 }));
    [5, 7].forEach((k, i) => plan.push({ n: 'Alışkanlık ' + k, svg: habit(k, STR[i + 3]), w: k === 5 ? .4 : .5 }));
    [6, 8].forEach(k => plan.push({ n: 'Su ' + k, svg: water(k), w: k === 6 ? .38 : .46 }));
    STR.slice(0, 3).forEach(c => plan.push({ n: 'İlerleme', svg: bar(c), w: .42 }));
    STR.slice(0, 4).forEach(c => plan.push({ n: 'Kontrol listesi', svg: checklist(c), w: .38 }));
    PAL.slice(0, 5).forEach(c => plan.push({ n: 'Not kâğıdı', svg: sticky(c, true), w: .3 }));
    plan.push({ n: 'Fotoğraf çerçevesi', svg: polaroid(), w: .3 });
    STR.slice(0, 4).forEach(c => plan.push({ n: 'Çerçeve', svg: frame(c), w: .34 }));
    X.plan = plan;
    const doodle = [];
    STR.forEach(c => doodle.push({ n: 'Ok', svg: arrow(c), w: .24 }));
    STR.slice(0, 6).forEach(c => doodle.push({ n: 'Alt çizgi', svg: underline(c), w: .3 }));
    PAL.slice(0, 6).forEach(c => doodle.push({ n: 'Fosforlu', svg: marker(c), w: .36 }));
    [['YENİ', STR[0]], ['%100', STR[3]], ['WOW', STR[1]], ['TOP', STR[5]]].forEach(([t, c]) => doodle.push({ n: t, svg: burst(c, t), w: .2 }));
    STR.slice(0, 3).forEach(c => doodle.push({ n: 'Ayraç', svg: bracket(c), w: .08 }));
    STR.slice(0, 4).forEach(c => doodle.push({ n: 'Yıldız çizimi', svg: doodleStar(c), w: .12 }));
    X.karalama = doodle;
    return X;
  }

  const css = `
  #ajStk{position:fixed;inset:0;z-index:99700;display:none;background:rgba(10,12,30,.35)}
  #ajStk.open{display:block}
  html body #ajStk{background:transparent}
  html body #ajStk .sheet{left:0;right:auto;bottom:auto;transform:none;width:330px;height:auto;max-height:70vh;border-radius:20px;background:rgba(255,255,255,.98);color:#1d2033;box-shadow:0 14px 40px rgba(30,20,20,.28);animation:ajStkIn .16s ease-out;overflow:visible}
  @keyframes ajStkIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #ajStk .sheet::before{content:"";position:absolute;top:-6px;left:var(--c,50%);width:14px;height:14px;background:#fff;transform:rotate(45deg);border-radius:3px}
  html body #ajStk .hd,html body #ajStk .tabs{display:none!important}
  html body #ajStk .body{padding:12px!important;border-radius:20px;position:relative}
  #ajStk .rec .lb{font:500 12.5px system-ui;color:#8b8fa0;margin:0 2px 8px}
  #ajStk .rec .rg{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding-bottom:10px;margin-bottom:4px;border-bottom:1px solid rgba(0,0,0,.06)}
  html body #ajStk .rec .rg button{height:52px;min-width:0;width:100%;overflow:hidden;border-radius:12px;border:0!important;background:#f6f4f7!important;display:block;padding:5px!important;box-sizing:border-box}
  #ajStk .rec img{width:100%;height:100%;object-fit:contain;display:block}
  #ajStk .mm{display:flex;flex-direction:column}
  html body #ajStk .mm button{display:flex;align-items:center;gap:12px;height:46px;border:0!important;background:transparent!important;color:#1d2033!important;font:500 15px system-ui;padding:0 4px!important;text-align:left;position:relative;border-radius:10px!important}
  #ajStk .mm button+button::before{content:"";position:absolute;left:40px;right:0;top:0;height:1px;background:rgba(0,0,0,.06)}
  #ajStk .mm button:active{background:#f6f4f7!important}
  #ajStk .mm .ic{width:24px;height:24px;display:grid;place-items:center;flex:0 0 auto}#ajStk .mm .ic svg{width:22px;height:22px}
  #ajStk .mm button>svg{margin-left:auto;width:15px;height:15px;color:#a0a3b1}
  #ajStk .bk{display:flex;align-items:center;gap:6px;margin:-2px 0 10px}#ajStk .bk b{font:700 15.5px system-ui}
  html body #ajStk .bk button{width:32px;height:32px;border-radius:50%!important;border:0!important;background:#f3f2f5!important;display:grid;place-items:center;padding:0!important;color:#1d2033!important}
  #ajStk .bk svg{width:18px;height:18px}
  html body #ajStk .sheet.sub .sg{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:8px!important}
  html body #ajStk .sheet.sub .st{min-width:0}
  html body #ajStk .sheet.sub .sg button{min-height:0!important;height:62px;width:100%;padding:6px!important;border-radius:12px;background:#f6f4f7;border:0!important;display:block!important;overflow:hidden;box-sizing:border-box}
  html body #ajStk .sheet.sub .sg img{width:100%;height:100%;max-height:none!important;object-fit:contain}
  html body #ajStk .sheet.sub .st .fv,html body #ajStk .sheet.sub .st .dx{width:20px;height:20px;top:-4px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15);border:0}
  html body #ajStk .sheet.sub .st .fv{left:-4px}html body #ajStk .sheet.sub .st .dx{right:-4px;font-size:10px}
  html body #ajStk .sheet.sub .st .fv svg{width:12px;height:12px}
  #ajStk .pk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:6px}
  html body #ajStk .pkf{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px!important;border-radius:14px!important;border:0!important;background:#f6f4f7!important;color:#1d2033!important;text-align:left;min-width:0}
  #ajStk .pkc{display:grid;grid-template-columns:1fr 1fr;gap:3px;width:100%;height:76px;margin-bottom:4px;border-radius:10px;background:#fff;padding:4px;box-sizing:border-box;position:relative}
  #ajStk .pkc::before{content:"";position:absolute;left:8px;top:-5px;width:34%;height:8px;border-radius:5px 5px 0 0;background:#fff}
  #ajStk .pkc img{width:100%;height:100%;min-height:0;object-fit:contain;display:block}
  #ajStk .pkf b{font:600 13px system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  #ajStk .pkf small{font-size:11.5px;color:#8b8fa0}
  html body #ajStk .mp-h{display:flex;align-items:center;gap:6px;margin:6px 0 8px;font-size:12.5px;color:#8b8fa0}
  html body #ajStk .mp-h b{color:#1d2033;font-size:13px}
  html body #ajStk .mp-del{margin-left:auto;border:0!important;background:transparent!important;color:#d0364f!important;font:600 12.5px system-ui;padding:0!important}
  html body #ajStk .body{max-height:inherit;overflow:auto;box-sizing:border-box}
  #ajStk .mp-h{display:flex;align-items:center;gap:6px;margin:8px 0 6px;font-size:13px}
  html body:has(#ajStk.open) #ajNav{display:none!important}
  #ajStk .sheet{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(560px,100%);height:min(78vh,640px);background:var(--panel);color:var(--ink);border-radius:20px 20px 0 0;box-shadow:var(--shadow);display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif;animation:ajUp .2s ease}
  @keyframes ajUp{from{transform:translate(-50%,30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
  @media(min-width:900px){#ajStk .sheet{left:auto;right:16px;bottom:16px;transform:none;border-radius:20px;height:min(70vh,640px);animation:none}}
  #ajStk .hd{display:flex;align-items:center;gap:8px;padding:12px 14px 4px}
  #ajStk .hd h3{margin:0;flex:1;font:700 17px system-ui}
  #ajStk .hd button{width:36px;height:36px;border-radius:50%;padding:0}
  #ajStk .tabs{display:flex;gap:6px;margin:6px 14px 4px;padding:5px;border-radius:16px;background:var(--soft,#f3f1f5)}
  #ajStk .tabs button{flex:1 1 0!important;height:46px;padding:0!important;border:0!important;border-radius:12px!important;background:transparent!important;color:var(--ink2,var(--ink))!important;display:grid;place-items:center}
  #ajStk .tabs button svg{width:27px;height:27px;pointer-events:none}
  #ajStk .tabs button.on{background:var(--card,#fff)!important;color:#b0577f!important;box-shadow:0 2px 8px rgba(0,0,0,.1)}
  #ajStk .st{position:relative}
  #ajStk .st>button{width:100%}
  #ajStk .st .fv,#ajStk .st .dx{position:absolute;top:-6px;width:26px;height:26px;border-radius:50%;background:var(--panel);border:1px solid var(--line);display:grid;place-items:center;cursor:pointer;color:var(--muted)}
  #ajStk .st .fv{left:-6px}#ajStk .st .dx{right:-6px;font-size:12px}
  #ajStk .st .fv svg{width:16px;height:16px}
  #ajStk .emp{margin:28px 0;text-align:center;color:var(--muted);font-size:14px}
  #ajStk .tabs button{flex:0 0 auto;padding:8px 14px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:14px}
  #ajStk .tabs button.on{background:var(--accent);border-color:var(--accent);color:#fff}
  #ajStk .body{flex:1;overflow:auto;padding:6px 14px 20px;-webkit-overflow-scrolling:touch}
  #ajStk .body h4{margin:14px 0 6px;font:600 12px system-ui;letter-spacing:.7px;text-transform:uppercase;color:var(--muted)}
  #ajStk .eg{display:grid;grid-template-columns:repeat(auto-fill,minmax(50px,1fr));gap:4px}
  #ajStk .eg button{height:50px;font-size:30px;padding:0;border:0;background:transparent;border-radius:12px;line-height:1}
  #ajStk .eg button:active{background:var(--soft)}
  #ajStk .sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--m,96px),1fr));gap:10px}
  #ajStk .sg button{display:grid;place-items:center;padding:8px;min-height:70px;border-radius:14px;border:1px solid var(--line);background:var(--card)}
  #ajStk .sg button:active{background:var(--soft);border-color:var(--accent)}
  #ajStk .sg img{max-width:100%;max-height:64px;display:block;pointer-events:none}
  #ajStk .mine{display:flex;flex-direction:column;gap:10px;padding-top:8px}
  #ajStk .mine button{padding:14px;border-radius:14px;text-align:left;font-size:15px;display:flex;align-items:center;gap:10px}.mine button .ic{width:22px;height:22px;color:var(--accent);flex:0 0 auto}.mine button span{display:flex;flex-direction:column;gap:2px}.mine button small{font-size:12px;color:var(--muted)}.mp-h{display:flex;align-items:baseline;gap:8px;margin-top:6px}.mp-h b{font-size:15px}.mp-h small{color:var(--muted);font-size:12px;flex:1}.mp-h .mp-del{border:0!important;background:none!important;color:#d1344f;font-size:12.5px;padding:4px 0!important}
  `;
  function init() {
    if (!window.studioAddEmoji || !window.studioImages) { setTimeout(init, 400); return; }
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const X = build();
    const w = document.createElement('div'); w.id = 'ajStk';
    w.innerHTML = '<div class="sheet"><div class="hd"><h3>Sticker\'lar</h3><button type="button" id="ajStkX" aria-label="Kapat">✕</button></div><div class="tabs" id="ajStkTabs"></div><div class="body" id="ajStkBody"></div></div>';
    document.body.appendChild(w);
    const SVGI = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
    const ICO = {
      create: SVGI('<path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6"/><path d="M20 13l-7 7"/><path d="M20 13h-4a3 3 0 0 0-3 3v4"/><path d="M12 8v6M9 11h6"/>'),
      fav: SVGI('<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z"/>'),
      mine: SVGI('<path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6"/><path d="M20 13l-7 7"/><path d="M20 13h-4a3 3 0 0 0-3 3v4"/>')
    };
    const STAR_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" fill="#e5a823" stroke="#c98a12" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    const STAR_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    const TABS = [['create', 'Sticker oluştur'], ['fav', 'Favoriler'], ['mine', 'Benimkiler']];
    let cur = 'home'; const body = $('ajStkBody'), tabs = $('ajStkTabs');
    const close = () => w.classList.remove('open');
    const urlOf = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    async function addSvg(item) { close(); try { await window.studioImages.addImageBlob(new Blob([item.svg], { type: 'image/svg+xml' }), { w: item.w }); } catch (e) { console.warn(e); } }
    // Benimkiler / Favoriler: her stickerda favori yıldızı ve silme işareti
    function stickerTile(it, grid) {
      const wrap = document.createElement('div'); wrap.className = 'st';
      const b = document.createElement('button'); b.type = 'button';
      const im = document.createElement('img'); im.decoding = 'async'; im.alt = ''; thumb(it).then(u => { if (u) im.src = u; }); b.appendChild(im);
      b.onclick = async () => { close(); try { await window.studioImages.addImageBlob(it.blob, { w: .3 }); } catch (e) { console.warn(e); } MY.touch(it.id).catch(() => {}); };
      const f = document.createElement('span'); f.className = 'fv' + (it.fav ? ' on' : ''); f.setAttribute('role', 'button'); f.setAttribute('aria-label', it.fav ? 'Favorilerden çıkar' : 'Favorilere ekle'); f.innerHTML = it.fav ? STAR_ON : STAR_OFF;
      f.onclick = async e => { e.stopPropagation(); await MY.toggleFav(it.id); render(); };
      const x = document.createElement('span'); x.className = 'dx'; x.textContent = '✕'; x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Sil');
      x.onclick = async e => { e.stopPropagation(); if (!(window.ajandaConfirm ? await window.ajandaConfirm({ title: 'Sticker silinsin mi?', okText: 'Sil', danger: true }) : confirm('Bu sticker silinsin mi?'))) return; await MY.del(it.id); render(); };
      wrap.append(b, f, x); grid.appendChild(wrap);
    }
    function emptyMsg(t) { const p = document.createElement('p'); p.className = 'emp'; p.textContent = t; body.appendChild(p); }
    let openPack = null;
    function renderMine(favOnly) {
      MY.all().then(list => {
        const grid0 = () => { const g = document.createElement('div'); g.className = 'sg'; body.appendChild(g); return g; };
        if (favOnly) {
          const favs = list.filter(x => x.fav);
          if (!favs.length) { emptyMsg('Henüz favori sticker yok.'); return; }
          const g = grid0(); favs.forEach(it => stickerTile(it, g)); return;
        }
        if (!list.length) { emptyMsg('Henüz sticker yok.'); return; }
        const groups = new Map(); list.forEach(it => { const k = it.pack || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); });
        if (openPack !== null && groups.has(openPack)) {
          // paket klasörünün içi
          const items = groups.get(openPack).sort((a, b) => b.t - a.t);
          const h = document.createElement('div'); h.className = 'mp-h';
          h.innerHTML = '<small></small><button type="button" class="mp-del">Paketi sil</button>';
          h.querySelector('small').textContent = items.length + ' sticker';
          h.querySelector('.mp-del').onclick = async () => { if (!(window.ajandaConfirm ? await window.ajandaConfirm({ title: '“' + openPack + '” paketi silinsin mi?', okText: 'Sil', danger: true }) : confirm('"' + openPack + '" paketi silinsin mi?'))) return; await MY.delPack(openPack); openPack = null; render(); };
          body.appendChild(h);
          const g = grid0(); items.forEach(it => stickerTile(it, g)); return;
        }
        openPack = null;
        const packs = [...groups.keys()].filter(k => k).sort((a, b) => Math.max(...groups.get(b).map(x => x.t)) - Math.max(...groups.get(a).map(x => x.t)));
        if (packs.length) {
          const fg = document.createElement('div'); fg.className = 'pk'; body.appendChild(fg);
          packs.forEach(k => {
            const items = groups.get(k), b = document.createElement('button'); b.type = 'button'; b.className = 'pkf';
            b.innerHTML = '<span class="pkc"></span><b></b><small></small>';
            b.querySelector('b').textContent = k; b.querySelector('small').textContent = items.length + ' sticker';
            const pc = b.querySelector('.pkc');
            items.slice(0, 4).forEach(it => { const im = document.createElement('img'); im.alt = ''; thumb(it).then(u => { if (u) im.src = u; }); pc.appendChild(im); });
            b.onclick = () => { openPack = k; render(); body.scrollTop = 0; };
            fg.appendChild(b);
          });
        }
        const singles = groups.get('') || [];
        if (singles.length) {
          if (packs.length) { const h = document.createElement('div'); h.className = 'mp-h'; h.innerHTML = '<b>Tek stickerlar</b>'; body.appendChild(h); }
          const g = grid0(); singles.sort((a, b) => b.t - a.t).forEach(it => stickerTile(it, g));
        }
      });
    }
    const SV = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
    const CH = SV('<path d="M9 6l6 6-6 6"/>');
    const files = document.createElement('div'); files.hidden = true;
    files.innerHTML = '<input type="file" id="ajMineFile" accept="image/*" hidden><input type="file" id="ajSheetFile" accept="image/*" hidden>'; w.appendChild(files);
    $('ajMineFile').onchange = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      close();
      try {
        const I = window.studioImages, blob = I && I.fileToBlob ? await I.fileToBlob(f, 2400) : f;
        if (!window.ajandaStickerMaker) { await I.addImageBlob(blob); return; }
        const res = await window.ajandaStickerMaker.open(blob, { ai: true }); if (!res) return;
        await I.addImageBlob(res.blob);
      } catch (err) { console.warn(err); }
    };
    $('ajSheetFile').onchange = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !window.ajandaStickerSheet) return;
      close();
      const r = await window.ajandaStickerSheet.open(f, f.name); if (!r || !r.blobs.length) return;
      await MY.addMany(r.blobs, r.pack, Date.now());
      cur = 'mine'; render(); place(); w.classList.add('open');
    };
    function render() {
      tabs.innerHTML = ''; body.innerHTML = '';
      const sh = w.querySelector('.sheet'); sh.classList.toggle('sub', cur !== 'home' && cur !== 'photo');
      if (cur === 'photo') {
        // Fotoğraf kutusu: son eklenen fotoğraflar + ekleme yolları
        const P = window.studioPhotos, I = window.studioImages;
        const rec = document.createElement('div'); rec.className = 'rec ph'; body.appendChild(rec);
        const ids = [];   // son eklenen fotoğraflar gösterilmiyor
        if (ids.length) {
          rec.innerHTML = '<div class="lb">Son kullanılanlar</div><div class="rg"></div>';
          const g = rec.querySelector('.rg');
          ids.forEach(id => {
            const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Fotoğrafı ekle');
            const im = document.createElement('img'); im.alt = ''; b.appendChild(im); g.appendChild(b);
            I.ensureUrl(id).then(u => { if (u) im.src = u; else { b.remove(); P.forget(id); } }).catch(() => { b.remove(); P.forget(id); });
            b.onclick = async () => { close(); try { const bl = await I.getBlob(id); if (!bl) return; const nid = await I.addImageBlob(bl); P.forget(id); P.note(nid); } catch (e) { console.warn(e); } };
          });
        } else rec.remove();
        const m = document.createElement('div'); m.className = 'mm';
        m.innerHTML = `<button type="button" data-ph="lib"><span class="ic" style="color:#e0457b">${SV('<rect x="3.5" y="4" width="17" height="16" rx="4"/><circle cx="15.3" cy="9.2" r="1.7"/><path d="M3.8 17.2l5.4-5.4 4.2 4.2 2.2-2.2 4.9 4.9"/>')}</span>Fotoğraflar</button>
          <button type="button" data-ph="cam"><span class="ic" style="color:#12996e">${SV('<path d="M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5L16 6.5h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/>')}</span>Fotoğraf çek</button>
          <button type="button" data-ph="clip"><span class="ic" style="color:#7a5af0">${SV('<rect x="6" y="4.5" width="12" height="16" rx="2.5"/><path d="M9.5 4.5V3.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v.7M9.5 10h5M9.5 13.5h5"/>')}</span>Panodan yapıştır</button>
          <button type="button" data-ph="ai"><span class="ic" style="color:#0b7fd6">${SV('<path d="M12 3.5l1.7 4.6 4.6 1.7-4.6 1.7L12 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>')}</span>Fotoğraftan sticker yap</button>`;
        body.appendChild(m);
        m.querySelectorAll('[data-ph]').forEach(b => b.onclick = async () => {
          const k = b.dataset.ph; close();
          if (k === 'lib') { window.__ajPhotoDirect = true; const fi = $('stickerFileInput'); if (fi) fi.click(); return; }
          if (k === 'cam') {
            let ci = $('ajCamFile');
            if (!ci) { ci = document.createElement('input'); ci.type = 'file'; ci.id = 'ajCamFile'; ci.accept = 'image/*'; ci.setAttribute('capture', 'environment'); ci.hidden = true; document.body.appendChild(ci); ci.addEventListener('change', async () => { const f = [...(ci.files || [])]; ci.value = ''; if (P) await P.add(f, true); }); }
            return ci.click();
          }
          if (k === 'clip') {
            try {
              const items = await navigator.clipboard.read(); let got = false;
              for (const it of items) { const t = it.types.find(x => x.startsWith('image/')); if (t) { const bl = await it.getType(t); await P.add([new File([bl], 'pano.' + (t.split('/')[1] || 'png'), { type: t })], true); got = true; break; } }
              if (!got) toastMsg('Panoda resim yok');
            } catch (_) { toastMsg('Panoya erişilemedi'); }
            return;
          }
          if (k === 'ai') return $('ajMineFile').click();
        });
        return;
      }
      if (cur === 'home') {
        const rec = document.createElement('div'); rec.className = 'rec';
        body.appendChild(rec);
        MY.all().then(list => {
          const r = [...list].sort((a, b) => (b.used || b.t) - (a.used || a.t)).slice(0, 5);
          if (!r.length) { rec.remove(); return; }
          rec.innerHTML = '<div class="lb">Son kullanılanlar</div><div class="rg"></div>';
          const g = rec.querySelector('.rg');
          r.forEach(it => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Sticker ekle'); const im = document.createElement('img'); im.alt = ''; thumb(it).then(u => { if (u) im.src = u; }); b.appendChild(im); b.onclick = async () => { close(); try { await window.studioImages.addImageBlob(it.blob, { w: .3 }); } catch (e) { console.warn(e); } MY.touch(it.id).catch(() => {}); }; g.appendChild(b); });
        });
        const m = document.createElement('div'); m.className = 'mm';
        m.innerHTML = `<button type="button" data-go="fav"><span class="ic" style="color:#e0457b">${ICO.fav}</span>Favoriler${CH}</button>
          <button type="button" data-go="mine"><span class="ic">${ICO.mine}</span>Benimkiler${CH}</button>
          <button type="button" data-go="ai"><span class="ic" style="color:#0b7fd6">${SV('<path d="M12 3.5l1.7 4.6 4.6 1.7-4.6 1.7L12 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>')}</span>Fotoğraftan sticker yap</button>
          <button type="button" data-go="pack"><span class="ic" style="color:#0b7fd6">${SV('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="M16.75 14v6M13.75 17h6"/>')}</span>Sticker sayfasından paket</button>`;
        body.appendChild(m);
        m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
          const k = b.dataset.go;
          if (k === 'ai') return $('ajMineFile').click();
          if (k === 'pack') return $('ajSheetFile').click();
          cur = k; render(); body.scrollTop = 0;
        });
        return;
      }
      const hb = document.createElement('div'); hb.className = 'bk';
      hb.innerHTML = `<button type="button" aria-label="Geri">${SV('<path d="M15 5l-7 7 7 7"/>')}</button><b></b>`;
      hb.querySelector('b').textContent = cur === 'fav' ? 'Favoriler' : (openPack ? openPack : 'Benimkiler');
      hb.querySelector('button').onclick = () => { if (cur === 'mine' && openPack) { openPack = null; } else cur = 'home'; render(); };
      body.appendChild(hb);
      renderMine(cur === 'fav');
    }
    let anchorId = 'ajStickerBtn';
    const toastMsg = t => { try { if (window.ajandaToast) return window.ajandaToast(t); } catch (_) {} const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:rgba(30,30,40,.9);color:#fff;padding:8px 14px;border-radius:12px;font:500 14px system-ui;z-index:2147483600'; document.body.appendChild(d); setTimeout(() => d.remove(), 1800); };
    function place() {
      const sh = w.querySelector('.sheet'), a = $(anchorId), r = a && a.getBoundingClientRect();
      const W = Math.min(330, innerWidth - 16);
      if (!r || !r.width) { sh.style.left = Math.max(8, (innerWidth - W) / 2) + 'px'; sh.style.top = '90px'; sh.style.width = W + 'px'; return; }
      const left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2));
      sh.style.width = W + 'px'; sh.style.left = left + 'px'; sh.style.top = (r.bottom + 12) + 'px';
      sh.style.maxHeight = (innerHeight - r.bottom - 28) + 'px';
      sh.style.setProperty('--c', Math.max(18, Math.min(W - 30, r.left + r.width / 2 - left - 7)) + 'px');
    }
    const openPop = () => { cur = 'home'; anchorId = 'ajStickerBtn'; openPack = null; render(); place(); w.classList.add('open'); };
    window.ajandaPhotoPop = () => { if (w.classList.contains('open') && cur === 'photo') return close(); cur = 'photo'; openPack = null; anchorId = 'stickerUploadBtn'; render(); place(); w.classList.add('open'); };
    $('ajStkX').onclick = close; w.addEventListener('pointerdown', e => { if (e.target === w) close(); });
    // araç çubuğu düğmesi: şekil düğmesinin yanında
    const shapeBtn = $('shapeAddBtn');
    if (shapeBtn && !$('ajStickerBtn')) {
      const b = document.createElement('button'); b.className = 'tbtn'; b.id = 'ajStickerBtn'; b.type = 'button'; b.title = 'Sticker ekle'; b.setAttribute('aria-label', 'Sticker ekle');
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8l-6 6H6a2 2 0 0 1-2-2z"/><path d="M14 20v-4a2 2 0 0 1 2-2h4"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/><path d="M8.5 14c1 1.2 2.2 1.7 3.5 1.5"/></svg>';
      b.onclick = () => { if (w.classList.contains('open') && cur !== 'photo') return close(); openPop(); };
      shapeBtn.insertAdjacentElement('afterend', b);
    }
    window.ajandaStickers = { open: openPop };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

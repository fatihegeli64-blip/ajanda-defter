/* Ajanda Studio — modern.js
   Tema, gerçekçi kalem çizimleri, ayarlar paneli, tam ekran/odak modu ve PWA kaydı. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'ajanda-settings-v1';
  const defaults = { theme: 'indigo', accent: '', mode: '', dark: false, desk: 'plain', ui: 'normal', bar: 'glass', pressure: 1, smooth: 0, focus: false, snap: true, details: true, tone: 'none' };
  let S = { ...defaults };
  try { S = { ...defaults, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (_) {}
  // Defter görünümü (kapak ve kâğıt kenarları) hep açık; okuma tonu kaldırıldı
  S.details = true; S.tone = 'none';
  // eski masa seçenekleri yenilerine taşınır
  if (!['plain', 'glow', 'aurora', 'night'].includes(S.desk)) S.desk = S.desk === 'soft' ? 'glow' : 'plain';
  S.focus = false;
  if (!S.mode) S.mode = S.dark ? 'dark' : 'light';
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} };

  /* ---------- Stil ---------- */
  const css = `
  html{color-scheme:light}
  html[data-theme=dark]{color-scheme:dark}
  body{background:var(--bg)!important;color:var(--ink)}
  .appbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important;box-shadow:0 1px 0 rgba(0,0,0,.02)}
  .brandmark{background:linear-gradient(135deg,var(--accent),var(--accent2))!important;box-shadow:0 4px 12px color-mix(in srgb,var(--accent) 40%,transparent)}
  .brand,.docname{color:var(--ink)!important}
  
  .rail button{color:var(--muted)!important}
  .rail button.active{background:var(--soft)!important;color:var(--accent)!important}
  .toolbar,.notein-toolbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important}
  
  .notein-toolbar .pen:active{background:var(--soft)!important}
  .notein-toolbar .tbtn,.hbtn{color:var(--ink2)!important}
  .notein-toolbar .tbtn:active,.hbtn:active,.notein-toolbar .tbtn.active{background:var(--soft)!important;color:var(--accent)!important}
  .vsep{background:var(--line)!important}
  button{background:var(--card);color:var(--ink);border-color:var(--line)}
  button:not([data-color]):not(.dotbtn):not(.pen):active,button:not([data-color]):not(.dotbtn):not(.pen).active{background:var(--accent)!important;border-color:var(--accent)!important;color:#fff!important}
  .palette button.active,.pop-colors button.active{outline:3px solid var(--accent);outline-offset:2px}
  .fileButton,.bigButton{background:linear-gradient(135deg,var(--accent),var(--accent2))!important;color:#fff!important;border:0!important;box-shadow:0 6px 16px color-mix(in srgb,var(--accent) 35%,transparent)}
  .bookViewport,.reader,.center{background:var(--stage)!important}
  .book{filter:none}
  body:not(.pg-details) .book{filter:drop-shadow(0 14px 30px rgba(20,22,50,.22))}
  .welcome{background:var(--bg)!important;color:var(--ink)!important}
  .pen-pop,.aj-dlg,.aj-sheet,.panel,aside{background:var(--panel)!important;color:var(--ink)!important;border-color:var(--line)!important}
  .palette button,.dotbtn{box-shadow:0 0 0 1px var(--line)!important}
  .book{background:var(--stage)!important}
  input,select,textarea{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px}
  input[type=range]{accent-color:var(--accent)}
  html[data-theme=dark] .notein-toolbar .pen svg{filter:brightness(.95)}
  html[data-theme=dark] .book .page{box-shadow:0 0 0 1px rgba(255,255,255,.04)}
  /* kalem çizimleri */
  .notein-toolbar .pen svg{stroke:none!important;fill:none!important;overflow:visible}
  
  .notein-toolbar .pen.active svg{filter:drop-shadow(0 -2px 3px rgba(0,0,0,.18))}

  /* üst çubuk yok: tüm düğmeler sol çubukta */
  .appbar{display:none!important}
  .workspace{height:100dvh!important}
  body.standalone .workspace{height:calc(100dvh - env(safe-area-inset-bottom))!important}
  
  
  .rail #ajTop{width:100%}
  .rail #ajTop .hbtn,.rail #ajTop .fileButton{width:40px;height:40px;min-height:40px;padding:0!important;border:0!important;border-radius:12px;background:transparent!important;box-shadow:none!important;color:var(--ink2)!important;display:grid;place-items:center;flex:0 0 auto;cursor:pointer;font-size:0}
  .rail #ajTop .hbtn svg,.rail #ajTop .fileButton svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .rail #ajTop .hbtn:active,.rail #ajTop .fileButton:active{background:var(--soft)!important;color:var(--accent)!important}
  .rail #ajTop .hbtn:disabled{opacity:.35}
  .rail #ajTop .doc-heading,.rail #ajTop .hsep,.rail #ajTop .spacer,.rail #ajTop small{display:none!important}
  .rail #ajTop hr{width:26px;border:0;border-top:1px solid var(--line);margin:4px 0}
  /* renk paleti kalemlerin hemen sağında, iki sıra */
  .notein-toolbar .palette{display:grid!important;grid-template-columns:repeat(5,22px);grid-auto-rows:22px;gap:5px 6px;align-content:center;margin:0 6px 0 4px}
  .notein-toolbar .palette button{width:22px!important;height:22px!important;min-width:22px!important}
  .notein-toolbar .color-custom{margin:0 8px 0 0!important;align-self:center}
  .notein-toolbar .color-custom input{width:26px!important;height:26px!important;opacity:0;position:absolute;pointer-events:none}
  .notein-toolbar .color-custom{position:relative;width:26px;height:26px;border-radius:50%;background:conic-gradient(#d34d58,#e8c230,#4fa57a,#4e8bc1,#7a4bb0,#d34d58);box-shadow:0 0 0 2px var(--panel),0 0 0 3px var(--line);cursor:pointer;display:block;flex:0 0 auto}
  /* özel renk seçici */
  #ajCP{position:fixed;inset:0;z-index:99950;display:none;align-items:center;justify-content:center;background:rgba(10,12,30,.45);padding:16px}
  #ajCP.open{display:flex}
  #ajCP .box{width:min(320px,100%);background:var(--panel);color:var(--ink);border-radius:20px;padding:16px;box-shadow:var(--shadow);font-family:Inter,system-ui,sans-serif}
  #ajCP canvas{width:100%;height:190px;border-radius:12px;display:block;touch-action:none}
  #ajCP .hue{width:100%;height:26px;border-radius:13px;margin:12px 0;display:block;touch-action:none}
  #ajCP .row{display:flex;gap:10px;align-items:center}
  #ajCP .sw{width:44px;height:44px;border-radius:12px;border:1px solid var(--line);flex:0 0 auto}
  #ajCP input[type=text]{flex:1;min-width:0;height:44px;border-radius:12px;padding:0 12px;font:16px ui-monospace,monospace;text-transform:uppercase}
  #ajCP .btns{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
  #ajCP .btns button{padding:10px 18px;border-radius:11px;font-size:15px}
  #ajCP .btns .pri{background:var(--accent)!important;color:#fff!important;border-color:var(--accent)!important}

  /* sayfa detayları: kapak, sayfa yığını kenarları, orta kıvrım gölgesi */
  body.pg-details{--cover:color-mix(in srgb,var(--accent) 42%,#12121c)}
  body.pg-details .book{background-color:var(--cover)!important;background-image:none!important;border-radius:10px;box-shadow:0 0 0 7px var(--cover)!important}
  /* yatay/geniş ekranda da dikeydeki gibi ince çerçeve */
  html body .book{padding:5px;--bp:5px;--bt:5px;--bb:5px}
  body.pg-details .book::before,body.pg-details .book::after{content:"";position:absolute;top:var(--bt,11px);bottom:var(--bb,11px);height:auto;pointer-events:none;z-index:1;background:repeating-linear-gradient(90deg,#fdfaf3 0 1px,#cbc3b3 1px 2px)}
  body.pg-details .book::before{left:calc(var(--bp,12px) - var(--tl,3px));right:auto;width:var(--tl,3px);border-radius:2px 0 0 2px;box-shadow:-1px 0 2px rgba(0,0,0,.35)}
  body.pg-details .book::after{left:auto;right:calc(var(--bp,12px) - var(--tr,3px));width:var(--tr,3px);border-radius:0 2px 2px 0;box-shadow:1px 0 2px rgba(0,0,0,.35)}
  /* okuma modu */
  body.reading .notein-toolbar,body.reading .rail{display:none!important}
  body.reading .workspace{grid-template-columns:minmax(0,1fr)!important}
  body.reading .studio-object{pointer-events:none!important}
  body.reading.tone-warm .book{filter:sepia(.28) brightness(.97)}
  body.reading.tone-night .book{filter:invert(.9) hue-rotate(180deg) brightness(.9)}
  body.reading.tone-night .bookViewport,body.reading.tone-night .center{background:#0b0c10!important}
  #ajReadExit{position:fixed;top:10px;right:10px;z-index:99985;display:none;width:42px;height:42px;border-radius:50%;padding:0;opacity:.6;place-items:center}
  #ajReadExit svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  body.reading #ajReadExit{display:grid}

  /* ===== yeni yerleşim: çekmece sol çubuk, araçlar ayarlarda ===== */
  .workspace{grid-template-columns:minmax(0,1fr)!important}
  .rail{position:fixed!important;left:0;top:0;bottom:0;width:60px!important;z-index:90;transform:translateX(-104%);transition:transform .2s ease;display:flex!important;flex-direction:column;align-items:center;padding:12px 0 calc(12px + env(safe-area-inset-bottom))!important;gap:4px!important;overflow-x:hidden;background:var(--panel)!important;border-right:1px solid var(--line)!important}
  body.rail-open .rail{transform:none;box-shadow:8px 0 28px rgba(20,22,50,.2)}
  .rail hr{width:30px;border:0;border-top:1px solid var(--line);margin:6px 0;flex:0 0 auto}
  .rail .ajSpacer{flex:1 1 auto;min-height:8px}
  .rail #ajTop{display:flex;flex-direction:column;align-items:center;gap:2px}
  .rail .hbtn,.rail #ajNav button{width:42px;height:42px;min-height:42px;padding:0!important;border:0!important;border-radius:12px;background:transparent!important;box-shadow:none!important;color:var(--ink2)!important;display:grid;place-items:center;flex:0 0 auto;cursor:pointer;font-size:22px;line-height:1}
  .rail .hbtn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .rail .hbtn:active,.rail #ajNav button:active{background:var(--soft)!important;color:var(--accent)!important}
  .rail .hbtn span{display:none}
  .rail #ajNav{display:flex!important;flex-direction:column;align-items:center;gap:4px;width:100%;height:auto;border:0;background:transparent;padding:0}
  .rail #ajNav .pagecount{order:2;min-width:0;font-size:12px;line-height:1.2;text-align:center;color:var(--ink2);padding:2px 0;white-space:pre-line}
  .rail #ajNav #prevBtn{order:1}.rail #ajNav #nextBtn{order:3}
  .rail #ajNav .aj-mini{font-size:17px!important}
  .rail #ajNav .aj-mini:nth-of-type(1){order:4}
  .rail #ajNav button:disabled{opacity:.3}
  .rail #ajNav .aj-mini{order:5}
  .rail{overflow-y:auto!important;scrollbar-width:none}.rail::-webkit-scrollbar{display:none}
  #ajExtra{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%}
  .rail #ajExtra .hbtn{width:40px;height:40px;min-height:40px;padding:0!important;border:0!important;border-radius:12px;background:transparent!important;display:grid;place-items:center}
  .rail #ajExtra .hbtn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .rail #ajExtra .hbtn:active{background:var(--soft)!important;color:var(--accent)!important}
  #ajRailTab{position:fixed;left:0;top:46%;z-index:89;width:22px;height:70px;padding:0;border-radius:0 14px 14px 0;background:var(--panel)!important;color:var(--ink2)!important;border:1px solid var(--line)!important;border-left:0!important;opacity:.8;display:grid;place-items:center;transition:left .2s ease;box-shadow:2px 0 10px rgba(20,22,50,.1)}
  #ajRailTab svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  body.rail-open #ajRailTab{left:60px}
  /* geri al: renk paletinin solunda */
  .notein-toolbar #undoBtn{width:40px;height:40px;padding:0;border:0;background:transparent;color:var(--ink2);display:grid;place-items:center;flex:0 0 auto;align-self:center;margin:0 2px 0 6px;border-radius:12px}
  .notein-toolbar #undoBtn svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .notein-toolbar #undoBtn span{display:none}
  /* ayarlar > araçlar */
  #ajToolsBox{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
  #ajToolsBox button,#ajToolsBox .fileButton{display:flex!important;align-items:center;gap:9px;width:auto!important;height:auto!important;min-height:44px;padding:9px 11px!important;border-radius:12px!important;border:1px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-size:13.5px!important;text-align:left;box-shadow:none!important;cursor:pointer;line-height:1.2}
  #ajToolsBox svg{width:20px;height:20px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajToolsBox span{display:inline!important}
  #ajToolsBox button:active,#ajToolsBox .fileButton:active{background:var(--soft)!important}
  /* okuma modunda yalnızca sayfa gezinme düğmeleri */
  body.reading .rail{transform:none!important;background:transparent!important;border:0!important;box-shadow:none!important;width:0!important;padding:0!important;overflow:visible;pointer-events:none}
  body.reading .rail>*:not(#ajNav){display:none!important}
  body.reading #ajRailTab{display:none}
  body.reading .rail #ajNav{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);flex-direction:row!important;width:auto!important;background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:4px 10px;pointer-events:auto;box-shadow:var(--shadow);gap:6px}
  body.reading .rail #ajNav .aj-mini{display:none!important}
  body.reading .rail #ajNav .pagecount{white-space:nowrap;padding:0 6px}
  /* sayfa detayları: üst üste binen sayfa yığını */
  body.pg-details .book.cover::before,body.pg-details .book.cover::after{display:none!important}
  /* orta dikiş: sayfalar arasındaki ince boşluk hep aynı renkle dolsun */
  body.pg-details .book:not(.cover)::before,body.pg-details .book:not(.cover)::after{display:none!important}
  /* sayfalar 1px üst üste biner: ortada boşluk/çizgi kalmaz */
  /* PDF her iki yanda 1px taşar (sayfa kutusu keser): hem dış kenarda hem cilt birleşiminde zemin rengi çizgi olarak görünmez */
  /* PDF'in iki yana 1px taşması app.js'te yalnızca sayfa genişliği tam dolduruyorsa yapılır (oranı farklı sayfa yamulmasın) */

  /* ===== v3: oval araç çubuğu, sol çubuk üstte ===== */
  .rail,#ajRailTab{z-index:2147483300!important}
  
  .notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn{width:40px;height:40px;padding:0;border:0;background:transparent;color:var(--ink2);display:grid;place-items:center;flex:0 0 auto;align-self:center;border-radius:12px;cursor:pointer}
  .notein-toolbar #stickerUploadBtn svg,.notein-toolbar #ajStickerBtn svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .notein-toolbar #stickerUploadBtn span{display:none}

  /* ===== v4: cam gibi oval çubuk, aşağı bakan büyük kalemler ===== */
  .notein-toolbar{align-items:flex-start!important;border-radius:42px!important;-webkit-backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 10px 30px rgba(30,32,70,.16),0 1px 0 rgba(255,255,255,.9) inset!important}
  
  
  .notein-toolbar .pens{align-items:flex-start!important;gap:2px!important}
  .notein-toolbar .pen{border-radius:0 0 16px 16px!important;align-items:flex-start!important}
  .notein-toolbar .pen svg{transition:transform .16s ease!important;filter:drop-shadow(0 3px 3px rgba(0,0,0,.22))}
  .notein-toolbar .pen.active{background:transparent!important}
  
  .notein-toolbar .palette,.notein-toolbar .color-custom{align-self:center}
  .notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn,.notein-toolbar #shapeAddBtn{align-self:center}

  /* ===== v5 ===== */
  body.pg-details .book.hd-on{background:transparent!important;background-image:none!important;box-shadow:none!important}
  body.pg-details .book.hd-on .page{box-shadow:none!important;background:transparent!important}
  
  .notein-toolbar .tg{align-items:center!important}
  .notein-toolbar .tg.pens,.notein-toolbar .pens{align-items:flex-start!important;align-self:flex-start}
  
  .notein-toolbar .pen svg{transform:scaleY(-1) translateY(14px)!important}
  .notein-toolbar .pen.active svg{transform:scaleY(-1) translateY(3px)!important}

  /* ===== v6 ===== */
  
  
  
  
  .notein-toolbar .tbtn,.notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn,.notein-toolbar #shapeAddBtn{width:52px!important;height:52px!important;border-radius:15px!important}
  .notein-toolbar .tbtn svg,.notein-toolbar #ajStickerBtn svg,.notein-toolbar #stickerUploadBtn svg,.notein-toolbar #shapeAddBtn svg{width:32px!important;height:32px!important}

  /* ===== v7: renkler kalem penceresinde, modern simgeler ===== */
  .notein-toolbar .palette,.notein-toolbar .color-custom{display:none!important}
  
  .notein-toolbar .tbtn svg,.notein-toolbar #ajStickerBtn svg,.notein-toolbar #stickerUploadBtn svg{overflow:visible}
  .notein-toolbar .tbtn:active,.notein-toolbar #ajStickerBtn:active,.notein-toolbar #stickerUploadBtn:active{background:var(--soft)!important}
  .notein-toolbar .tbtn.active{background:var(--soft)!important;color:var(--accent)!important}

  /* ===== v8: açılışta yalnız kalemler, diğer araçlar kaydırınca ===== */
  .notein-toolbar .tg.pens,.notein-toolbar .pens{flex:0 0 100%!important;min-width:100%;justify-content:center!important;gap:6px!important;margin-right:0!important}
  .notein-toolbar{scroll-snap-type:x proximity;overscroll-behavior-x:contain}
  .notein-toolbar .pens{scroll-snap-align:start}
  .notein-toolbar{padding:0!important}
  .notein-toolbar::after{content:"";flex:0 0 18px}

  /* ===== v9: biraz daha küçük oval çubuk ===== */
  .notein-toolbar{height:86px!important;min-height:86px!important}
  .notein-toolbar .tg{height:86px!important}
  .notein-toolbar .pen{height:80px!important;width:46px!important}
  .notein-toolbar .pen svg{height:72px!important;width:38px!important}
  

  /* ===== v10: cam gibi yüzen oval çubuk (arkası görünür) ===== */
  .center{position:relative}
  .notein-toolbar{position:absolute!important;top:calc(8px + env(safe-area-inset-top,0px));left:10px;right:10px;margin:0!important;z-index:30;background:rgba(255,255,255,.5)!important;-webkit-backdrop-filter:blur(22px) saturate(1.7)!important;backdrop-filter:blur(22px) saturate(1.7)!important;border:1px solid rgba(255,255,255,.65)!important}
  html[data-theme=dark] .notein-toolbar{background:rgba(34,36,54,.5)!important;border-color:rgba(255,255,255,.1)!important}
  .pen-pop{top:100px!important}
  /* ayarlar */
  #ajSet{position:fixed;inset:0;z-index:2147483400;display:none;background:rgba(10,12,30,.38);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
  #ajSet.open{display:block}
  #ajSet .sheet{position:absolute;right:0;top:0;bottom:0;width:min(400px,100%);background:var(--bg);color:var(--ink);padding:18px 16px calc(28px + env(safe-area-inset-bottom));overflow:auto;box-shadow:var(--shadow);animation:ajIn .18s ease;box-sizing:border-box;-webkit-overflow-scrolling:touch;font-family:system-ui,-apple-system,sans-serif}
  @keyframes ajIn{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
  #ajSet h3{margin:4px 2px 6px;font:800 27px system-ui;display:flex;align-items:center;justify-content:space-between}
  html body #ajSet .sx{width:36px;height:36px;padding:0;border-radius:50%;border:0!important;background:color-mix(in srgb,var(--ink) 9%,transparent)!important;color:var(--ink)!important;display:grid;place-items:center}
  #ajSet svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajSet .sx svg{width:16px;height:16px;stroke-width:2.2}
  #ajSet .sh6,#ajSet h4{margin:18px 6px 7px;font:500 13px system-ui;color:var(--muted);letter-spacing:0;text-transform:none}
  #ajSet .scard{background:var(--card);border-radius:16px;overflow:hidden}
  #ajSet .sub{padding:12px 14px 2px;font:500 13px system-ui;color:var(--muted)}
  html body #ajSet .srw{display:flex;align-items:center;gap:12px;width:100%;min-height:50px;padding:0 14px;position:relative;font:15.5px system-ui;color:var(--ink)!important;background:transparent!important;border:0!important;border-radius:0!important;text-align:left;box-sizing:border-box;margin:0}
  #ajSet .srw::before{content:"";position:absolute;left:54px;right:0;top:0;height:1px;background:var(--line)}
  #ajSet .scard>.srw:first-child::before,#ajSet .scard>.prev+.srw::before{display:none}
  html body #ajSet button.srw:active{background:color-mix(in srgb,var(--ink) 5%,transparent)!important}
  #ajSet .ic{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#fff;flex:0 0 auto}
  #ajSet .ic svg{width:17px;height:17px;stroke-width:2}
  #ajSet .v{margin-left:auto;color:var(--muted);font-size:14px;display:flex;align-items:center;gap:4px;white-space:nowrap}
  #ajSet .v svg{width:15px;height:15px;stroke-width:2.2;transition:transform .15s}
  #ajSet .srw.open .v svg{transform:rotate(90deg)}
  #ajSet .srw .sw{margin-left:auto}
  #ajSet .sw{position:relative;width:50px;height:30px;border-radius:99px;background:color-mix(in srgb,var(--ink) 16%,transparent)!important;border:0!important;padding:0!important;flex:0 0 auto}
  #ajSet .sw::after{content:"";position:absolute;left:2px;top:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transition:transform .15s}
  #ajSet .sw.on{background:var(--accent)!important}#ajSet .sw.on::after{transform:translateX(20px)}
  #ajSet .cols{display:flex;flex-wrap:nowrap;justify-content:space-between;gap:6px;padding:10px 14px 6px}
  html body #ajSet .cols button{flex:0 1 34px;min-width:0;width:34px;height:auto;aspect-ratio:1;border-radius:50%;border:0!important;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)!important;outline:0!important}
  html body #ajSet .cols button.on{box-shadow:0 0 0 2.5px var(--card),0 0 0 4.5px var(--accent)!important}
  html body #ajSet .cols .cu{background:conic-gradient(#ff5a5a,#ffd84a,#5ad47a,#4aa8ff,#b16cff,#ff5a5a)!important;position:relative}
  #ajSet .cols .cu::after{content:"";position:absolute;inset:0;border-radius:50%;background:linear-gradient(#fff,#fff) center/42% 2.5px no-repeat,linear-gradient(#fff,#fff) center/2.5px 42% no-repeat;filter:drop-shadow(0 1px 1px rgba(0,0,0,.3))}
  #ajSet .seg{display:flex;background:color-mix(in srgb,var(--ink) 6%,transparent);border-radius:11px;padding:3px;margin:6px 14px 10px}
  #ajSet .seg[hidden]{display:none}
  html body #ajSet .seg button{flex:1;border:0!important;background:transparent!important;color:var(--muted)!important;border-radius:9px;padding:8px 0;font:600 13.5px system-ui;box-shadow:none!important}
  html body #ajSet .seg button.on{background:var(--card)!important;color:var(--ink)!important;box-shadow:0 1px 4px rgba(0,0,0,.12)!important}
  #ajSet .seg.in{margin:0 14px 12px 54px}
  #ajSet .desks{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:6px 14px 14px}
  html body #ajSet .desks button{border:0!important;background:transparent!important;padding:0;font:500 11.5px system-ui;color:var(--muted)!important;display:flex;flex-direction:column;align-items:stretch;gap:5px;box-shadow:none!important}
  #ajSet .desks b{display:block;height:46px;border-radius:10px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}
  html body #ajSet .desks button.on{color:var(--ink)!important}
  #ajSet .desks button.on b{box-shadow:0 0 0 2px var(--card),0 0 0 4px var(--accent)}
  .dk-plain,.pv-plain{background:var(--stage)!important}
  .dk-glow,.pv-glow{background:radial-gradient(circle at 18% 22%,color-mix(in srgb,var(--accent) 24%,var(--stage)) 0,transparent 42%),radial-gradient(circle at 82% 78%,color-mix(in srgb,var(--accent) 20%,var(--stage)) 0,transparent 48%),var(--stage)!important}
  .dk-aurora,.pv-aurora{background:radial-gradient(ellipse at 15% 20%,color-mix(in srgb,var(--accent) 26%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 85% 30%,color-mix(in srgb,var(--accent) 12%,#fde3ea) 0,transparent 55%),radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--accent) 20%,var(--stage)) 0,transparent 60%),var(--stage)!important}
  html[data-theme=dark] .dk-aurora,html[data-theme=dark] .pv-aurora{background:radial-gradient(ellipse at 15% 20%,color-mix(in srgb,var(--accent) 30%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 85% 30%,color-mix(in srgb,var(--accent) 18%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--accent) 22%,var(--stage)) 0,transparent 60%),var(--stage)!important}
  .dk-night,.pv-night{background:color-mix(in srgb,var(--accent) 30%,#14141c)!important}
  .dk-soft,.pv-soft{background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 16%,var(--stage)),var(--stage) 70%)!important}
  .dk-linen,.pv-linen{background:repeating-linear-gradient(45deg,rgba(120,100,70,.07) 0 2px,transparent 2px 5px),repeating-linear-gradient(-45deg,rgba(255,255,255,.18) 0 2px,transparent 2px 5px),color-mix(in srgb,#e8dfcf 70%,var(--stage))!important}
  .dk-wood,.pv-wood{background:repeating-linear-gradient(90deg,rgba(90,55,25,.10) 0 2px,transparent 2px 13px,rgba(255,235,200,.12) 13px 15px,transparent 15px 31px),linear-gradient(90deg,#c69a6d,#cfa67a 40%,#bf9163)!important}
  .dk-dots,.pv-dots{background:radial-gradient(color-mix(in srgb,var(--ink) 22%,transparent) 1.1px,transparent 1.4px) 0 0/12px 12px,var(--stage)!important}
  #ajSet .prev{margin:14px 14px 2px;border-radius:14px;height:112px;position:relative;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(0,0,0,.05)}
  #ajSet .prev .ptb{position:absolute;left:16px;right:16px;top:11px;height:26px;border-radius:13px;background:rgba(255,255,255,.86);display:flex;align-items:center;gap:6px;padding:0 12px;box-shadow:0 2px 8px rgba(0,0,0,.1)}
  #ajSet .prev .ptb i{width:12px;height:4px;border-radius:2px;background:#9aa0b2}#ajSet .prev .ptb i.r{margin-left:auto}
  #ajSet .prev.pvb-tint .ptb{background:color-mix(in srgb,var(--accent) 18%,rgba(255,255,255,.9))}
  #ajSet .prev.pvb-dark .ptb{background:rgba(34,36,48,.9)}#ajSet .prev.pvb-dark .ptb i{background:#c9ccd9}
  #ajSet .prev .pbk{position:absolute;left:50%;top:46px;transform:translateX(-50%);width:118px;height:58px;border-radius:6px;background:var(--accent);padding:4px;box-sizing:border-box;display:flex;gap:2px;box-shadow:0 6px 14px rgba(0,0,0,.18)}
  #ajSet .prev .pbk span{flex:1;background:repeating-linear-gradient(#fbf6ea 0 6px,#e4ddcc 6px 7px);border-radius:2px}
  #ajSet .subl .srw{padding-left:54px;min-height:44px;font-size:15px}
  #ajSet .act{width:100%;margin:6px 0;padding:11px;border-radius:12px;text-align:left}
  #ajSet .tip{font-size:12.5px;color:var(--muted);line-height:1.5;margin:6px 0}
  body.aj-lib-open #ajSet .rd-only{display:none!important}
  /* masa arka planı */
  html body.desk-glow .bookViewport,html body.desk-aurora .bookViewport,html body.desk-night .bookViewport,html body.desk-glow .reader,html body.desk-aurora .reader,html body.desk-night .reader{background:transparent!important}
  html body.desk-glow .center{background:radial-gradient(circle at 18% 22%,color-mix(in srgb,var(--accent) 24%,var(--stage)) 0,transparent 42%),radial-gradient(circle at 82% 78%,color-mix(in srgb,var(--accent) 20%,var(--stage)) 0,transparent 48%),var(--stage)!important}
  html body.desk-aurora .center{background:radial-gradient(ellipse at 15% 20%,color-mix(in srgb,var(--accent) 26%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 85% 30%,color-mix(in srgb,var(--accent) 12%,#fde3ea) 0,transparent 55%),radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--accent) 20%,var(--stage)) 0,transparent 60%),var(--stage)!important}
  html[data-theme=dark] body.desk-aurora .center{background:radial-gradient(ellipse at 15% 20%,color-mix(in srgb,var(--accent) 30%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 85% 30%,color-mix(in srgb,var(--accent) 18%,var(--stage)) 0,transparent 55%),radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--accent) 22%,var(--stage)) 0,transparent 60%),var(--stage)!important}
  html body.desk-night.pg-details .book:not(.hd-on){box-shadow:0 0 0 7px var(--cover),0 0 0 8px rgba(255,255,255,.14),0 14px 34px rgba(0,0,0,.45)!important}
  html body.desk-night .center{background:color-mix(in srgb,var(--accent) 30%,#14141c)!important}
  html body.desk-soft .center,html body.desk-linen .center,html body.desk-wood .center,html body.desk-dots .center{background-attachment:fixed!important}
  html body.desk-soft .bookViewport,html body.desk-linen .bookViewport,html body.desk-wood .bookViewport,html body.desk-dots .bookViewport,html body.desk-soft .reader,html body.desk-linen .reader,html body.desk-wood .reader,html body.desk-dots .reader{background:transparent!important}
  html body.desk-soft .center{background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 16%,var(--stage)),var(--stage) 70%)!important}
  html body.desk-linen .center{background:repeating-linear-gradient(45deg,rgba(120,100,70,.07) 0 2px,transparent 2px 5px),repeating-linear-gradient(-45deg,rgba(255,255,255,.18) 0 2px,transparent 2px 5px),color-mix(in srgb,#e8dfcf 70%,var(--stage))!important}
  html body.desk-wood .center{background:repeating-linear-gradient(90deg,rgba(90,55,25,.10) 0 3px,transparent 3px 26px,rgba(255,235,200,.12) 26px 29px,transparent 29px 60px),linear-gradient(90deg,#c69a6d,#cfa67a 40%,#bf9163)!important}
  html[data-theme=dark] body.desk-wood .center{filter:none;background:repeating-linear-gradient(90deg,rgba(0,0,0,.18) 0 3px,transparent 3px 26px,rgba(255,235,200,.05) 26px 29px,transparent 29px 60px),linear-gradient(90deg,#4a3828,#56412e 40%,#46342a)!important}
  html[data-theme=dark] body.desk-linen .center{background:repeating-linear-gradient(45deg,rgba(255,255,255,.03) 0 2px,transparent 2px 5px),var(--stage)!important}
  html body.desk-dots .center{background:radial-gradient(color-mix(in srgb,var(--ink) 20%,transparent) 1.3px,transparent 1.6px) 0 0/22px 22px,var(--stage)!important}
  /* arayüz boyutu */
  html body.ui-small #toolNav,html body.ui-small #ajNav{zoom:.88}
  html body.ui-large #toolNav,html body.ui-large #ajNav{zoom:1.14}
  body.focus .appbar{display:none!important}
  body.focus .workspace{height:100dvh!important}
  #ajFocusExit{position:fixed;top:8px;right:8px;z-index:99980;display:none;width:38px;height:38px;border-radius:50%;padding:0;opacity:.55;font-size:16px}
  body.focus #ajFocusExit{display:block}
  body.standalone .workspace{height:calc(100dvh - 58px - env(safe-area-inset-bottom))}
  body.standalone.focus .workspace{height:calc(100dvh - env(safe-area-inset-bottom))!important}
  `;
  const st = document.createElement('style'); st.id = 'ajModernCss'; st.textContent = css; document.head.appendChild(st);

  /* ---------- Tema ---------- */
  const THEMES = [
    ['indigo', 'Gece mavisi', '#4f46e5'], ['ocean', 'Okyanus', '#0b7fd6'], ['emerald', 'Zümrüt', '#0f9d74'],
    ['rose', 'Gül', '#e0457b'], ['classic', 'Klasik', '#876b55'], ['plum', 'Mürdüm', '#b0577f'],
    ['peach', 'Şeftali', '#e07b2e'], ['lavender', 'Lavanta', '#7c4dce'], ['teal', 'Deniz', '#2f8f9d']
  ];
  const DESKS = [['plain', 'Düz'], ['glow', 'Işık'], ['aurora', 'Aurora'], ['night', 'Koyu']];
  const BARS = [['glass', 'Beyaz cam'], ['tint', 'Tema renginde'], ['dark', 'Koyu']];
  const UIS = [['small', 'Küçük'], ['normal', 'Normal'], ['large', 'Büyük']];
  const hex2 = h => { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, c => c + c); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mixC = (a, b, t) => { const A = hex2(a), B = hex2(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const accentHex = () => S.accent || (THEMES.find(t => t[0] === S.theme) || THEMES[0])[2];
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const isDark = () => S.mode === 'dark' || (S.mode === 'auto' && !!(mq && mq.matches));
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (S.mode === 'auto') applyTheme(); });
  function applyTheme() {
    const root = document.documentElement, A = accentHex(), dark = isDark();
    S.dark = dark;
    if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    const V = dark
      ? { '--accent': mixC(A, '#ffffff', .22), '--accent2': mixC(A, '#ffffff', .42), '--soft': mixC(A, '#1b1d27', .74) }
      : { '--accent': A, '--accent2': mixC(A, '#ffffff', .32), '--soft': mixC(A, '#ffffff', .86), '--bg': mixC(A, '#f2f3f7', .93), '--stage': mixC(A, '#e2e4ec', .9) };
    ['--accent', '--accent2', '--soft', '--bg', '--stage'].forEach(k => { if (V[k]) root.style.setProperty(k, V[k]); else root.style.removeProperty(k); });
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = dark ? '#12131a' : '#ffffff';
    const B = document.body; if (!B) return;
    B.classList.toggle('focus', !!S.focus);
    B.classList.toggle('pg-details', !!S.details);
    B.classList.toggle('tone-warm', S.tone === 'warm'); B.classList.toggle('tone-night', S.tone === 'night');
    DESKS.forEach(([k]) => B.classList.toggle('desk-' + k, S.desk === k && k !== 'plain'));
    BARS.forEach(([k]) => B.classList.toggle('bar-' + k, S.bar === k && k !== 'glass'));
    UIS.forEach(([k]) => B.classList.toggle('ui-' + k, S.ui === k && k !== 'normal'));
    try { localStorage.setItem('ajanda-theme-boot', JSON.stringify({ d: dark, v: V })); } catch (_) {}
  }
  function applyInk() {
    window.ajandaInk = window.ajandaInk || {};
    // Basınç ve stabilizasyon artık her kalemin kendi panelinde (Kalem ayarları).
    window.ajandaInk.pressure = 1;
    window.ajandaInk.smooth = 0;
    window.ajandaInk.snap = S.snap;
  }

  /* ---------- Gerçekçi kalemler ---------- */
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="ajCyl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".22" stop-color="#fff" stop-opacity=".42"/><stop offset=".4" stop-color="#fff" stop-opacity=".08"/><stop offset=".75" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
    <linearGradient id="ajGold" x1="0" x2="1"><stop offset="0" stop-color="#8a6a1f"/><stop offset=".3" stop-color="#f6e08a"/><stop offset=".55" stop-color="#d4a62e"/><stop offset="1" stop-color="#7a5a14"/></linearGradient>
    <linearGradient id="ajSteel" x1="0" x2="1"><stop offset="0" stop-color="#7d8190"/><stop offset=".35" stop-color="#f4f5f9"/><stop offset=".6" stop-color="#b8bcc9"/><stop offset="1" stop-color="#686c7a"/></linearGradient>
    <linearGradient id="ajWood" x1="0" x2="1"><stop offset="0" stop-color="#c79a62"/><stop offset=".4" stop-color="#f3d9ae"/><stop offset="1" stop-color="#b98a52"/></linearGradient>
    <linearGradient id="ajRubber" x1="0" x2="1"><stop offset="0" stop-color="#e8708a"/><stop offset=".35" stop-color="#ffb3c2"/><stop offset="1" stop-color="#d4506f"/></linearGradient>
    <linearGradient id="ajPaper" x1="0" x2="1"><stop offset="0" stop-color="#cfd3e0"/><stop offset=".3" stop-color="#ffffff"/><stop offset="1" stop-color="#b8bdcf"/></linearGradient>
  </defs></svg>`;
  const O = 'stroke="rgba(0,0,0,.28)" stroke-width=".55" stroke-linejoin="round"';
  const cyl = (x, y, w, h, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#ajCyl)"/>`;
  const PENS = {
    fountain: `
      <path d="M12 1.2 18.2 14.5 16 21H8l-2.2-6.5z" fill="url(#ajGold)" ${O}/>
      <path d="M12 6.5v9.5" stroke="rgba(60,40,0,.55)" stroke-width=".7" fill="none"/>
      <circle cx="12" cy="16.6" r="1.25" fill="#2a2118"/>
      <rect x="7" y="21" width="10" height="8" rx="1" fill="#26262e" ${O}/>${cyl(7, 21, 10, 8, 1)}
      <rect x="6.6" y="28.4" width="10.8" height="2.2" rx=".8" fill="url(#ajGold)" ${O}/>
      <rect x="6.6" y="30.6" width="10.8" height="13.4" fill="var(--pc)" ${O}/>${cyl(6.6, 30.6, 10.8, 13.4)}`,
    ballpoint: `
      <path d="M11.1 1.2h1.8l.9 4.6h-3.6z" fill="url(#ajSteel)" ${O}/>
      <path d="M9.4 5.8h5.2L16.6 17H7.4z" fill="url(#ajSteel)" ${O}/>
      <rect x="7.2" y="17" width="9.6" height="9" rx="1.2" fill="#2b2d36" ${O}/>${cyl(7.2, 17, 9.6, 9, 1.2)}
      <rect x="7" y="26" width="10" height="18" fill="var(--pc)" ${O}/>${cyl(7, 26, 10, 18)}
      <rect x="7.4" y="27.6" width="9.2" height="1.4" fill="url(#ajSteel)"/>`,
    pencil: `
      <path d="M12 1.6 14.4 8.6H9.6z" fill="#34343b" ${O}/>
      <path d="M9.6 8.6h4.8L17 16H7z" fill="url(#ajWood)" ${O}/>
      <path d="M10.2 10.3h3.6" stroke="rgba(120,80,30,.35)" stroke-width=".6"/>
      <rect x="7" y="16" width="10" height="28" fill="var(--pc)" ${O}/>${cyl(7, 16, 10, 28)}
      <path d="M12 16v28" stroke="rgba(0,0,0,.14)" stroke-width=".6"/>
      <rect x="7" y="16" width="10" height="2" fill="rgba(255,255,255,.35)"/>`,
    marker: `
      <path d="M10.3 1.4h3.4l1.1 7.4H9.2z" fill="var(--pc)" ${O}/><path d="M10.3 1.4h3.4l.5 3.4H9.8z" fill="rgba(0,0,0,.22)"/>
      <path d="M8.6 8.8h6.8l1.7 6.4H6.9z" fill="url(#ajPaper)" ${O}/>
      <rect x="6.9" y="15.2" width="10.2" height="28.8" rx="1.4" fill="var(--pc)" ${O}/>${cyl(6.9, 15.2, 10.2, 28.8, 1.4)}
      <rect x="6.9" y="24" width="10.2" height="8" fill="rgba(255,255,255,.78)"/><rect x="6.9" y="24" width="10.2" height="8" fill="url(#ajCyl)" opacity=".55"/>`,
    highlighter: `
      <path d="M6.8 11.8 9.4 3.2 16.2 1.4 17.2 11.8z" fill="var(--pc)" opacity=".92" ${O}/>
      <path d="M9.4 3.2 16.2 1.4l.3 3.2-7.1.7z" fill="rgba(255,255,255,.35)"/>
      <path d="M6 11.8h12l1.4 7.6H4.6z" fill="url(#ajPaper)" ${O}/>
      <rect x="4.6" y="19.4" width="14.8" height="24.6" rx="1.8" fill="var(--pc)" ${O}/>${cyl(4.6, 19.4, 14.8, 24.6, 1.8)}
      <rect x="4.6" y="19.4" width="14.8" height="3" fill="rgba(255,255,255,.45)"/>`,
    eraser: `
      <path d="M6.6 6.4a4 4 0 0 1 4-4h2.8a4 4 0 0 1 4 4V17H6.6z" fill="url(#ajRubber)" ${O}/>
      <rect x="6.4" y="17" width="11.2" height="27" fill="url(#ajPaper)" ${O}/>
      <rect x="6.4" y="22" width="11.2" height="3" fill="#4f6ee0" opacity=".85"/>${cyl(6.4, 17, 11.2, 27)}`
  };
  function drawPens() {
    if (!$('ajPenDefs')) { const d = document.createElement('div'); d.id = 'ajPenDefs'; d.innerHTML = DEFS; document.body.appendChild(d); }
    document.querySelectorAll('.pens .pen').forEach(b => {
      const k = b.dataset.kind || b.dataset.preset;
      const body = PENS[k]; if (!body) return;
      const svg = b.querySelector('svg'); if (!svg) return;
      svg.setAttribute('viewBox', '0 0 24 44'); svg.innerHTML = body;
    });
  }

  /* ---------- Ayarlar paneli ---------- */
  const SI = {
    chev: '<path d="M9 6l6 6-6 6"/>', size: '<path d="M4 7h16M4 12h10M4 17h7"/>', details: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 4v16"/>',
    bar: '<rect x="3" y="8" width="18" height="8" rx="4"/>', pen: '<path d="M5 19l4-1 10-10-3-3L6 15z"/>', tone: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const sv = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  window.ajandaSetIcon = (bg, p) => `<span class="ic" style="background:${bg}">${sv(p)}</span>`;
  function build() {
    const wrap = document.createElement('div'); wrap.id = 'ajSet';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-label="Ayarlar">
      <h3>Ayarlar <button type="button" id="ajSetClose" class="sx" aria-label="Kapat">${sv(SI.x)}</button></h3>
      <div id="ajToolsBox" hidden></div>
      <div id="ajSlotAcc"></div>
      <h6 class="sh6">Görünüm</h6>
      <div class="scard" id="ajLook">
        <div class="prev" id="ajPrev"><div class="ptb"><i></i><i></i><i></i><i class="r"></i></div><div class="pbk"><span></span><span></span></div></div>
        <div class="sub">Tema rengi</div><div class="cols" id="ajThemes"></div>
        <div class="sub">Mod</div><div class="seg" id="ajMode"></div>
        <div class="sub">Masa arka planı</div><div class="desks" id="ajDesks"></div>
        <button type="button" class="srw" data-x="ui" style="display:none">${window.ajandaSetIcon('#8b8fa0', SI.size)}Arayüz boyutu<span class="v" id="ajUiV"></span></button>
        <div class="seg in" id="ajUi" hidden></div>
        <button type="button" class="srw" data-x="bar">${window.ajandaSetIcon('#2f8f9d', SI.bar)}Araç çubuğu<span class="v" id="ajBarV"></span></button>
        <div class="seg in" id="ajBar" hidden></div>
      </div>
      <h6 class="sh6">Kalem</h6>
      <div class="scard">
        <div class="srw">${window.ajandaSetIcon('#e0457b', SI.pen)}Basılı tutunca şekli düzelt<button type="button" class="sw" id="ajSnap" aria-label="Şekil düzeltme"></button></div>
        <button type="button" class="srw rd-only" id="ajFull">${window.ajandaSetIcon('#5c6075', SI.full)}Tam ekran<span class="v">${sv(SI.chev)}</span></button>
      </div>
      <div id="ajSlotLib"></div>
      <div id="ajSlotData"></div>
      <div hidden><button type="button" class="sw" id="ajDetails"></button><span id="ajToneV"></span><div id="ajTones"></div></div>
      <div class="rd-only" hidden><button type="button" id="ajFocus" hidden></button><p id="ajInstallTip" hidden></p></div>
      <button type="button" class="sw" id="ajDark" hidden></button><button type="button" class="sw" id="ajPin" hidden></button>
    </div>`;
    document.body.appendChild(wrap);
    const x = document.createElement('button'); x.id = 'ajFocusExit'; x.type = 'button'; x.title = 'Odak modundan çık'; x.textContent = '⤢';
    x.onclick = () => { S.focus = false; store(); applyTheme(); }; document.body.appendChild(x);
    const chips = $('ajThemes');
    const mkSeg = (el, items, key, after) => { el.innerHTML = items.map(([k, n]) => `<button type="button" data-k="${k}">${n}</button>`).join(''); el.querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = b.dataset.k; store(); applyTheme(); after && after(); sync(); }); };
    const paintThemes = () => {
      const cur = accentHex().toLowerCase(), known = THEMES.some(t => t[2] === cur);
      chips.innerHTML = THEMES.map(([id, name, col]) => `<button type="button" class="${col === cur ? 'on' : ''}" data-c="${col}" style="background:${col}" title="${name}" aria-label="${name}"></button>`).join('')
        + (known ? '' : `<button type="button" class="on" data-c="${cur}" style="background:${cur}" aria-label="Özel renk"></button>`)
        + `<button type="button" class="cu" data-cu aria-label="Özel renk seç"></button>`;
      chips.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const t = THEMES.find(t => t[2] === b.dataset.c); if (t) { S.theme = t[0]; S.accent = ''; } else S.accent = b.dataset.c; store(); applyTheme(); sync(); });
      chips.querySelector('[data-cu]').onclick = async () => { const f = window.ajandaPickColor; if (!f) return; const c = await f(accentHex()); if (!c) return; const t = THEMES.find(t => t[2] === c.toLowerCase()); if (t) { S.theme = t[0]; S.accent = ''; } else S.accent = c.toLowerCase(); store(); applyTheme(); sync(); };
    };
    mkSeg($('ajMode'), [['light', 'Açık'], ['dark', 'Koyu'], ['auto', 'Otomatik']], 'mode');
    $('ajDesks').innerHTML = DESKS.map(([k, n]) => `<button type="button" data-k="${k}"><b class="dk-${k}"></b>${n}</button>`).join('');
    $('ajDesks').querySelectorAll('button').forEach(b => b.onclick = () => { S.desk = b.dataset.k; store(); applyTheme(); sync(); });
    mkSeg($('ajUi'), UIS, 'ui'); mkSeg($('ajBar'), BARS, 'bar'); mkSeg($('ajTones'), [['none', 'Normal'], ['warm', 'Sıcak'], ['night', 'Gece']], 'tone');
    wrap.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const p = { ui: 'ajUi', bar: 'ajBar', tone: 'ajTones' }[b.dataset.x], e = $(p); e.hidden = !e.hidden; b.classList.toggle('open', !e.hidden); });
    const nm = (L, k) => (L.find(x => x[0] === k) || L[0])[1];
    const sync = () => {
      paintThemes();
      const on = (el, k) => el.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === k));
      on($('ajMode'), S.mode); on($('ajDesks'), S.desk); on($('ajUi'), S.ui); on($('ajBar'), S.bar); on($('ajTones'), S.tone);
      $('ajUiV').innerHTML = nm(UIS, S.ui) + sv(SI.chev); $('ajBarV').innerHTML = nm(BARS, S.bar) + sv(SI.chev);
      $('ajToneV').innerHTML = { none: 'Normal', warm: 'Sıcak', night: 'Gece' }[S.tone] + sv(SI.chev);
      $('ajSnap').classList.toggle('on', S.snap); $('ajDetails').classList.toggle('on', S.details); { const z = $('ajZLock'); if (z) z.classList.toggle('on', !!window.__ajZoomLock); } { const t2 = $('ajT2D'); if (t2) t2.classList.toggle('on', !!window.__ajTurn2D); } { const pe = $('ajPlugV'); if (pe) { const C = window.Capacitor; let h = []; try { h = (C && C.PluginHeaders || []).map(x => x.name); } catch (_) {} const has = n => { try { return C && C.isPluginAvailable && C.isPluginAvailable(n) ? 1 : 0; } catch (_) { return 0; } }; pe.textContent = 'Eklentiler: ' + (h.join(', ') || 'yok') + ' · D' + has('DriveAuth') + ' K' + has('Klasor') + ' G' + has('Geri') + ' I' + has('Incoming') + ' · ' + (location.href.slice(0, 60)); } } { const pv = $('ajPerfV'), t = window.__ajTurnLast; if (pv && t) { const wv = (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1] || '?'; pv.textContent = (t.gl ? 'GPU' : '2D') + ' · ' + t.fps + ' fps · takılma ' + t.slow + '/' + t.frames + ' · en uzun ' + t.worst + ' ms · hazırlık ' + t.prep + ' ms (n ' + t.sp + ' / r ' + t.img + ' / d ' + t.tex + ') · geç kareler ' + (t.at || '-') + ' · kare ' + t.work + ' ms · ' + t.w + '×' + t.h + ' · ' + (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? 'APK' : 'Web') + ' ' + wv; } }
      $('ajDark').classList.toggle('on', isDark()); $('ajPin').classList.toggle('on', !!S.railPin);
      const pv = $('ajPrev'); pv.className = 'prev pv-' + S.desk + (isDark() ? ' pv-dark' : '') + ' pvb-' + S.bar;
    };
    $('ajDark').onclick = () => { S.mode = isDark() ? 'light' : 'dark'; store(); applyTheme(); sync(); };
    $('ajPin').onclick = () => { S.railPin = !S.railPin; store(); sync(); window.ajandaRail && window.ajandaRail(!!S.railPin); };
    
    $('ajSnap').onclick = () => { S.snap = !S.snap; store(); applyInk(); sync(); };
    // Yakınlaştırma kilidi: açıkken iki parmak yalnızca kaydırır, büyütme değişmez (çift dokunuş da büyütmez)
    if ($('ajT2D')) $('ajT2D').onclick = () => { window.__ajTurn2D = !window.__ajTurn2D; try { localStorage.setItem('efnotes-turn2d', window.__ajTurn2D ? '1' : ''); } catch (_) {} try { window.__ajTurnLast = null; } catch (_) {} sync(); };
    if ($('ajZLock')) $('ajZLock').onclick = () => { if (window.ajandaZoomLock) window.ajandaZoomLock(!window.__ajZoomLock); else { window.__ajZoomLock = !window.__ajZoomLock; try { localStorage.setItem('efnotes-zoomlock', window.__ajZoomLock ? '1' : ''); } catch (_) {} } sync(); };
    $('ajFocus').onclick = () => { S.focus = true; store(); applyTheme(); close(); };
    const fsOk = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (!fsOk) $('ajFull').style.display = 'none';
    $('ajFull').onclick = () => {
      const d = document, el = d.documentElement;
      const on = !!(d.fullscreenElement || d.webkitFullscreenElement);
      try { if (window.__ajAutoFull) localStorage.setItem('efnotes-otofs', on ? '0' : '1'); } catch (_) {}
      if (on) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }).catch?.(() => {});
      close();
    };
    const close = () => wrap.classList.remove('open');
    $('ajSetClose').onclick = close; wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
    window.ajandaSetSync = sync;
    // Üst çubuğa dişli düğmesi
    const bar = document.querySelector('.appbar'), anchor = $('projectSaveBtn');
    if (bar && !$('ajSetBtn')) {
      const g = document.createElement('button'); g.className = 'hbtn'; g.id = 'ajSetBtn'; g.type = 'button'; g.title = 'Ayarlar'; g.setAttribute('aria-label', 'Ayarlar');
      g.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      g.onclick = () => { sync(); try { window.ajandaLibSettings && window.ajandaLibSettings(); } catch (_) {} wrap.classList.add('open'); };
      (anchor ? anchor.parentNode : bar).insertBefore(g, anchor || null);
    }
    sync();
  }


  /* ---------- Yerleşim: üst çubuğu sola taşı, paleti kalemlerin sağına al ---------- */
  function relocate() {
    const bar = document.querySelector('.appbar'), rail = document.querySelector('.rail');
    if (!rail || $('ajTop')) return;
    const top = document.createElement('div'); top.id = 'ajTop';
    const lib = $('ajLibBtn'), img = $('stickerUploadBtn');
    const undo0 = $('undoBtn'); if (undo0) { undo0.classList.remove('tbtn'); undo0.classList.add('hbtn'); undo0.title = 'Geri al'; top.appendChild(undo0); }
    const redo0 = $('redoBtn'); if (redo0) { redo0.title = 'İleri al'; top.appendChild(redo0); }
    [lib].forEach(x => x && top.appendChild(x));
    if (img) { img.classList.add('tbtn'); img.title = 'Fotoğraf ekle'; const anchor = $('ajStickerBtn') || $('shapeAddBtn'); const cc0 = document.querySelector('#toolNav .color-custom'); if (cc0) { const sb = $('ajStickerBtn'); if (sb) cc0.insertAdjacentElement('afterend', sb); cc0.parentNode.insertBefore(img, sb ? sb.nextSibling : cc0.nextSibling); } else if (anchor) anchor.insertAdjacentElement('afterend', img); }
    if (document.querySelector('.bottombar')) { const mi = [...document.querySelectorAll('.bottombar .aj-mini')]; mi.slice(1).forEach(b => b.style.setProperty('display', 'none', 'important')); const bx0 = $('ajToolsBox'); if (mi[0] && bx0) { mi[0].textContent = '▦ Sayfalar'; mi[0].style.removeProperty('display'); bx0.appendChild(mi[0]); } }
    const nav = document.querySelector('.bottombar'); if (nav) nav.id = 'ajNav';
    // Ayarlar sayfasındaki "Araçlar" bölümü
    const box = $('ajToolsBox');
    const tools = [$('menuToggle'), $('projectSaveBtn'), $('clearBtn'), bar && bar.querySelector('.fileButton'), ...rail.querySelectorAll('[data-panel],#projectSaveRail,#projectOpenBtn')];
    tools.forEach(t => {
      if (!t || !box) return;
      if (t.classList.contains('fileButton')) {
        const inp = t.querySelector('input'); t.textContent = '';
        t.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14h6M9 17h4"/></svg><span>PDF değiştir</span>');
        if (inp) t.appendChild(inp); t.title = 'PDF değiştir';
      } else if (t.classList.contains('hbtn')) {
        t.insertAdjacentHTML('beforeend', '<span>' + (t.title || '') + '</span>');
      } else { t.textContent = (t.textContent.trim() + ' ' + (t.title || '')).trim(); }
      box.appendChild(t);
    });
    const gear = $('ajSetBtn');
    const rb = (id, title, svg, fn) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'hbtn'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = '<svg viewBox="0 0 24 24">' + svg + '</svg>'; b.onclick = fn; return b; };
    const extra = document.createElement('div'); extra.id = 'ajExtra';
    extra.append(
      rb('ajReadBtn', 'Okuma modu', '<path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.500-6-1.500-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13"/>', () => setReading(true)),
      rb('ajMicBtn', 'Ses kaydı', '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', () => window.ajandaAudio && window.ajandaAudio()),
      rb('ajPdfBtn', 'Dışa aktar', '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', () => { const t = (document.title || 'Efnotes').replace(/ — .*/, ''); if (window.ajandaExportDialog) window.ajandaExportDialog(t); else if (window.ajandaExportPdf) window.ajandaExportPdf(t); }));
    rail.replaceChildren(top, Object.assign(document.createElement('hr'), {}), ...(nav ? [nav] : []), Object.assign(document.createElement('hr'), {}), extra, Object.assign(document.createElement('div'), { className: 'ajSpacer' }), ...(gear ? [gear] : []));
    // Geri al: renk paletinin soluna
    const navbar = $('toolNav'), pens = navbar && navbar.querySelector('.pens'), undo = null, pal = navbar && navbar.querySelector('.palette'), cc = navbar && navbar.querySelector('.color-custom');
    if (pens && pal && pens.nextElementSibling !== pal) { pens.after(pal); if (cc) pal.after(cc); }
    const placeStk = () => { const c2 = document.querySelector('#toolNav .color-custom'), sb = $('ajStickerBtn'), im = $('stickerUploadBtn'); if (!c2) return; if (sb) c2.after(sb); if (im) (sb || c2).after(im); };
    placeStk(); setTimeout(placeStk, 600);
    if (undo && pal) { undo.classList.add('tbtn'); undo.title = 'Geri al'; pal.before(undo); }
    // Sol çubuk: açılır-kapanır çekmece
    const tab = document.createElement('button'); tab.id = 'ajRailTab'; tab.type = 'button'; tab.title = 'Sol çubuğu aç / kapat'; tab.setAttribute('aria-label', 'Sol çubuğu aç/kapat');
    tab.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
    document.body.appendChild(tab);
    const setRail = on => { document.body.classList.toggle('rail-open', !!on); tab.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>'; };
    window.ajandaRail = setRail;
    tab.onclick = e => { e.stopPropagation(); setRail(!document.body.classList.contains('rail-open')); };
    document.addEventListener('pointerdown', e => {
      if (!document.body.classList.contains('rail-open') || S.railPin) return;
      if (e.target.closest('.rail') || e.target.closest('#ajRailTab') || e.target.closest('#ajSet') || e.target.closest('#ajLib') || e.target.closest('#ajModal')) return;
      setRail(false);
    }, true);
    if (S.railPin) setRail(true);
    // Araçlardan birine basılınca ayarlar sayfasını kapat
    if (box) box.addEventListener('click', e => { const b = e.target.closest('button,label'); if (b && !e.target.closest('input')) setTimeout(() => $('ajSet') && $('ajSet').classList.remove('open'), 30); });
    // Önceki / sonraki düğmeleri kompakt
    const pv = $('prevBtn'), nx = $('nextBtn'); if (pv) { pv.textContent = '‹'; pv.title = 'Önceki sayfa'; } if (nx) { nx.textContent = '›'; nx.title = 'Sonraki sayfa'; }
  }

  /* ---------- Özel renk seçici (iOS'ta yerleşik seçici açılmadığı için kendi seçicimiz) ---------- */
  function hsv2hex(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); }
  function hex2hsv(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return [220, 0.8, 0.8]; const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, mx ? d / mx : 0, mx]; }
  function pickColor(initial) {
    return new Promise(resolve => {
      let w = $('ajCP'); if (w) w.remove();
      w = document.createElement('div'); w.id = 'ajCP'; w.className = 'open';
      w.innerHTML = '<div class="box"><canvas id="ajCPsv" width="300" height="190"></canvas><canvas class="hue" id="ajCPh" width="300" height="26"></canvas><div class="row"><div class="sw" id="ajCPsw"></div><input type="text" id="ajCPhex" maxlength="7"></div><div class="btns"><button type="button" id="ajCPx">Vazgeç</button><button type="button" class="pri" id="ajCPo">Seç</button></div></div>';
      document.body.appendChild(w);
      let [h, s, v] = hex2hsv(initial);
      const sv = $('ajCPsv'), hu = $('ajCPh'), sx = sv.getContext('2d'), hx = hu.getContext('2d');
      const drawH = () => { const g = hx.createLinearGradient(0, 0, 300, 0); for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, hsv2hex(i * 60, 1, 1)); hx.fillStyle = g; hx.fillRect(0, 0, 300, 26); const x = h / 360 * 300; hx.strokeStyle = '#fff'; hx.lineWidth = 3; hx.strokeRect(x - 3, 1, 6, 24); hx.strokeStyle = 'rgba(0,0,0,.4)'; hx.lineWidth = 1; hx.strokeRect(x - 4.5, .5, 9, 25); };
      const drawSV = () => { sx.fillStyle = hsv2hex(h, 1, 1); sx.fillRect(0, 0, 300, 190); let g = sx.createLinearGradient(0, 0, 300, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); sx.fillStyle = g; sx.fillRect(0, 0, 300, 190); g = sx.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); sx.fillStyle = g; sx.fillRect(0, 0, 300, 190); const x = s * 300, y = (1 - v) * 190; sx.beginPath(); sx.arc(x, y, 9, 0, 7); sx.strokeStyle = '#fff'; sx.lineWidth = 3; sx.stroke(); sx.beginPath(); sx.arc(x, y, 10.5, 0, 7); sx.strokeStyle = 'rgba(0,0,0,.45)'; sx.lineWidth = 1; sx.stroke(); };
      const upd = (fromHex) => { const hex = hsv2hex(h, s, v); $('ajCPsw').style.background = hex; if (!fromHex) $('ajCPhex').value = hex; drawSV(); drawH(); return hex; };
      const drag = (el, fn) => { const mv = e => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); upd(); e.preventDefault(); }; el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); mv(e); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }); };
      drag(sv, (x, y) => { s = x; v = 1 - y; }); drag(hu, x => { h = x * 359.9; });
      $('ajCPhex').addEventListener('input', e => { const t = e.target.value.startsWith('#') ? e.target.value : '#' + e.target.value; if (/^#[0-9a-f]{6}$/i.test(t)) { [h, s, v] = hex2hsv(t); upd(true); } });
      const done = val => { w.remove(); resolve(val); };
      $('ajCPx').onclick = () => done(null); $('ajCPo').onclick = () => done(hsv2hex(h, s, v));
      w.addEventListener('pointerdown', e => { if (e.target === w) done(null); });
      upd();
    });
  }
  window.ajandaPickColor = pickColor;
  function applyCustom(hex) {
    const inp = $('studioColor'); if (!inp || !hex) return;
    inp.value = hex; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function hookPicker() {
    const open = async e => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); const c = await pickColor($('studioColor') && $('studioColor').value); applyCustom(c); };
    const a = $('popCustomColor'); if (a) a.addEventListener('click', open, true);
    const b = document.querySelector('.color-custom'); if (b) b.addEventListener('click', open, true);
  }


  /* ---------- Okuma modu + sayfa yığını ---------- */
  function setReading(on) {
    document.body.classList.toggle('reading', !!on); window.ajandaReading = !!on;
    try { if (typeof tool !== 'undefined' && on) { window.__ajPrevTool = tool; } } catch (_) {}
    setTimeout(() => { try { if (typeof pdf !== 'undefined' && pdf && !turning && typeof spread === 'function') { resetZoom(); spread(); } else { captureBaseRect(); applyTransform(); } } catch (_) {} }, 60);
  }
  function readingUi() {
    const x = document.createElement('button'); x.id = 'ajReadExit'; x.type = 'button'; x.title = 'Okuma modundan çık'; x.setAttribute('aria-label', 'Okuma modundan çık');
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20V6M12 6c-2-1.6-5-2-8-1.6V18c3-.4 6 0 8 1.6M12 6c2-1.6 5-2 8-1.6V18c-3-.4-6 0-8 1.6"/></svg>';
    x.onclick = () => setReading(false); document.body.appendChild(x);
    const top = $('ajTop');
    if (top && !$('ajReadBtn')) {
      const b = document.createElement('button'); b.className = 'hbtn'; b.id = 'ajReadBtn'; b.type = 'button'; b.title = 'Okuma modu'; b.setAttribute('aria-label', 'Okuma modu');
      b.innerHTML = x.innerHTML; b.onclick = () => setReading(true); top.appendChild(b);
    }
  }
  function stackTick() {}


  /* ---------- modern araç simgeleri (çift tonlu) ---------- */
  const IC = (b) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;

  /* ---------- PWA ---------- */
  function pwa() {
    const sa = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
    document.body.classList.toggle('standalone', !!sa);
    autoFull(!!sa);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
      // çevrimdışı önbellek yeni sürümü indirdi: bir sonraki açılışta gelir
      navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.t === 'efnotes-updated') { try { window.ajandaToast && window.ajandaToast('Efnotes ' + (e.data.name || 'yeni sürüm') + ' indirildi · uygulamayı yeniden açınca gelir'); } catch (_) {} } });
    }
  }

  // Ana ekrana yüklenen web uygulaması (Android): sistem çubukları gizli, kenardan çekince gelir. Chrome yüklü uygulamada
  // manifestteki tam ekranı her zaman uygulamıyor; bu yüzden ilk dokunuşta tam ekran istenir. Uygulamadan çıkıp dönünce
  // (tam ekran düşer) sonraki dokunuşta yeniden istenir. Kullanıcı "Tam ekran" düğmesiyle çıkarsa kendiliğinden girilmez.
  function autoFull(sa) {
    const C = window.Capacitor; if (!sa || (C && C.isNativePlatform && C.isNativePlatform())) return;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.standalone) return;
    const el = document.documentElement; if (!el.requestFullscreen) return;
    const off = () => { try { return localStorage.getItem('efnotes-otofs') === '0'; } catch (_) { return false; } };
    let busy = false;
    const go = () => {
      if (busy || off() || document.fullscreenElement || document.hidden) return;
      busy = true; el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}).finally(() => { busy = false; });
    };
    document.addEventListener('pointerup', go, true); document.addEventListener('click', go, true);
    window.__ajAutoFull = true;
  }

  function init() { build(); relocate(); readingUi(); stackTick(); hookPicker(); drawPens();  applyTheme(); applyInk(); pwa(); window.ajandaSettings = { get: () => ({ ...S }), set: (k, v) => { S[k] = v; store(); applyTheme(); applyInk(); } }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Tema, ilk boyamadan önce uygulansın (kısa titreme olmasın)
  try { applyTheme(); } catch (_) {}
})();

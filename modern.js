/* Ajanda Studio — modern.js
   Tema, gerçekçi kalem çizimleri, ayarlar paneli, tam ekran/odak modu ve PWA kaydı. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'ajanda-settings-v1';
  const defaults = { theme: 'indigo', dark: false, pressure: 1, smooth: 0, focus: false, snap: true, details: true, tone: 'none' };
  let S = { ...defaults };
  try { S = { ...defaults, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (_) {}
  S.focus = false;
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} };

  /* ---------- Stil ---------- */
  const css = `
  html{color-scheme:light}
  html[data-theme=dark]{color-scheme:dark}
  body{background:var(--bg)!important;color:var(--ink)}
  .appbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important;box-shadow:0 1px 0 rgba(0,0,0,.02)}
  .brandmark{background:linear-gradient(135deg,var(--accent),var(--accent2))!important;box-shadow:0 4px 12px color-mix(in srgb,var(--accent) 40%,transparent)}
  .brand,.docname{color:var(--ink)!important}
  .rail{background:var(--panel)!important;border-right:1px solid var(--line)!important}
  .rail button{color:var(--muted)!important}
  .rail button.active{background:var(--soft)!important;color:var(--accent)!important}
  .toolbar,.notein-toolbar{background:var(--panel)!important;border-bottom:1px solid var(--line)!important}
  .notein-toolbar .pen.active{background:var(--soft)!important}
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
  .notein-toolbar .pen{border-radius:12px 12px 0 0}
  .notein-toolbar .pen.active svg{filter:drop-shadow(0 -2px 3px rgba(0,0,0,.18))}

  /* üst çubuk yok: tüm düğmeler sol çubukta */
  .appbar{display:none!important}
  .workspace{height:100dvh!important}
  body.standalone .workspace{height:calc(100dvh - env(safe-area-inset-bottom))!important}
  .rail{overflow-y:auto;overflow-x:hidden;gap:3px!important;padding:8px 4px!important;scrollbar-width:none}
  .rail::-webkit-scrollbar{display:none}
  .rail #ajTop{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%}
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
  .rail{position:fixed!important;left:0;top:0;bottom:0;width:60px!important;z-index:90;transform:translateX(-104%);transition:transform .2s ease;display:flex!important;flex-direction:column;align-items:center;padding:12px 0 calc(12px + env(safe-area-inset-bottom))!important;gap:4px!important;overflow-y:auto;overflow-x:hidden;background:var(--panel)!important;border-right:1px solid var(--line)!important}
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
  .notein-toolbar #undoBtn svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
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
  body.pg-details .book:not(.cover) #rightPage{margin-left:-1px}

  /* ===== v3: oval araç çubuğu, sol çubuk üstte ===== */
  .rail,#ajRailTab{z-index:2147483300!important}
  .notein-toolbar{margin:8px 10px 6px!important;border-radius:34px!important;border:1px solid var(--line)!important;background:var(--panel)!important;box-shadow:0 6px 22px rgba(30,32,70,.14)!important;height:62px!important;min-height:62px!important;padding:0 14px!important;position:relative;z-index:5}
  .notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn{width:40px;height:40px;padding:0;border:0;background:transparent;color:var(--ink2);display:grid;place-items:center;flex:0 0 auto;align-self:center;border-radius:12px;cursor:pointer}
  .notein-toolbar #stickerUploadBtn svg,.notein-toolbar #ajStickerBtn svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .notein-toolbar #stickerUploadBtn span{display:none}

  /* ===== v4: cam gibi oval çubuk, aşağı bakan büyük kalemler ===== */
  .notein-toolbar{height:84px!important;min-height:84px!important;margin:8px 10px 6px!important;padding:0 16px!important;align-items:flex-start!important;border-radius:42px!important;background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(246,247,252,.9))!important;-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);border:1px solid rgba(255,255,255,.9)!important;box-shadow:0 10px 30px rgba(30,32,70,.16),0 1px 0 rgba(255,255,255,.9) inset!important}
  html[data-theme=dark] .notein-toolbar{background:linear-gradient(180deg,rgba(44,46,64,.95),rgba(32,34,50,.92))!important;border-color:rgba(255,255,255,.08)!important}
  .notein-toolbar .tg{height:84px!important;align-items:flex-start}
  .notein-toolbar .pens{align-items:flex-start!important;gap:2px!important}
  .notein-toolbar .pen{width:42px!important;height:78px!important;border-radius:0 0 16px 16px!important;align-items:flex-start!important}
  .notein-toolbar .pen svg{width:30px!important;height:60px!important;transform:scaleY(-1) translateY(14px)!important;transition:transform .16s ease!important;filter:drop-shadow(0 3px 3px rgba(0,0,0,.22))}
  .notein-toolbar .pen.active{background:transparent!important}
  .notein-toolbar .pen.active svg{transform:scaleY(-1) translateY(-8px)!important}
  .notein-toolbar .palette,.notein-toolbar .color-custom{align-self:center}
  .notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn,.notein-toolbar #shapeAddBtn{align-self:center}

  /* ===== v5 ===== */
  body.pg-details .book.hd-on{background:transparent!important;background-image:none!important;box-shadow:none!important}
  body.pg-details .book.hd-on .page{box-shadow:none!important;background:transparent!important}
  .notein-toolbar{height:100px!important;min-height:100px!important}
  .notein-toolbar .tg{height:100px!important;align-items:center!important}
  .notein-toolbar .tg.pens,.notein-toolbar .pens{align-items:flex-start!important;align-self:flex-start}
  .notein-toolbar .pen{width:48px!important;height:94px!important}
  .notein-toolbar .pen svg{width:44px!important;height:84px!important;transform:scaleY(-1) translateY(14px)!important}
  .notein-toolbar .pen.active svg{transform:scaleY(-1) translateY(3px)!important}

  /* ===== v6 ===== */
  .notein-toolbar{height:92px!important;min-height:92px!important}
  .notein-toolbar .tg{height:92px!important}
  .notein-toolbar .pen{height:86px!important}
  .notein-toolbar .pen svg{height:78px!important;width:41px!important}
  .notein-toolbar .tbtn,.notein-toolbar #ajStickerBtn,.notein-toolbar #stickerUploadBtn,.notein-toolbar #shapeAddBtn{width:52px!important;height:52px!important;border-radius:15px!important}
  .notein-toolbar .tbtn svg,.notein-toolbar #ajStickerBtn svg,.notein-toolbar #stickerUploadBtn svg,.notein-toolbar #shapeAddBtn svg{width:32px!important;height:32px!important}

  /* ===== v7: renkler kalem penceresinde, modern simgeler ===== */
  .notein-toolbar .palette,.notein-toolbar .color-custom{display:none!important}
  .pen-pop{top:106px!important}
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
  .pen-pop{top:100px!important}

  /* ===== v10: cam gibi yüzen oval çubuk (arkası görünür) ===== */
  .center{position:relative}
  .notein-toolbar{position:absolute!important;top:calc(8px + env(safe-area-inset-top,0px));left:10px;right:10px;margin:0!important;z-index:30;background:rgba(255,255,255,.5)!important;-webkit-backdrop-filter:blur(22px) saturate(1.7)!important;backdrop-filter:blur(22px) saturate(1.7)!important;border:1px solid rgba(255,255,255,.65)!important}
  html[data-theme=dark] .notein-toolbar{background:rgba(34,36,54,.5)!important;border-color:rgba(255,255,255,.1)!important}
  .pen-pop{top:100px!important}
  /* ayarlar */
  #ajSet{position:fixed;inset:0;z-index:2147483400;display:none;background:rgba(10,12,30,.38);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
  #ajSet.open{display:block}
  #ajSet .sheet{position:absolute;right:0;top:0;bottom:0;width:min(380px,100%);background:var(--panel);color:var(--ink);padding:18px 18px 28px;overflow:auto;box-shadow:var(--shadow);animation:ajIn .18s ease}
  @keyframes ajIn{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
  #ajSet h3{margin:0 0 14px;font:600 18px system-ui;display:flex;align-items:center;justify-content:space-between}
  #ajSet h4{margin:20px 0 8px;font:600 12px system-ui;letter-spacing:.8px;text-transform:uppercase;color:var(--muted)}
  #ajSet .row{display:flex;align-items:center;gap:10px;justify-content:space-between;margin:10px 0;font-size:14px}
  #ajSet .row input[type=range]{flex:1;max-width:190px}
  #ajSet .chips{display:flex;flex-wrap:wrap;gap:8px}
  #ajSet .chip{width:44px;height:44px;border-radius:14px;border:2px solid transparent!important;padding:0;display:grid;place-items:center;color:#fff;font-size:11px;background:var(--c)!important}
  #ajSet .chip.on{border-color:var(--ink)!important;box-shadow:0 0 0 2px var(--panel) inset}
  #ajSet .sw{position:relative;width:46px;height:28px;border-radius:99px;background:var(--line);border:0;padding:0;flex:0 0 auto}
  #ajSet .sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transition:transform .15s}
  #ajSet .sw.on{background:var(--accent)!important}#ajSet .sw.on::after{transform:translateX(18px)}
  body.aj-lib-open #ajSet .rd-only{display:none}
  #ajSet .tip{font-size:12.5px;color:var(--muted);line-height:1.5;margin:6px 0}
  #ajSet .act{width:100%;margin:6px 0;padding:11px;border-radius:12px;text-align:left}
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
    ['rose', 'Gül', '#e0457b'], ['classic', 'Klasik', '#876b55']
  ];
  function applyTheme() {
    const root = document.documentElement;
    if (S.dark) root.setAttribute('data-theme', 'dark');
    else if (S.theme === 'indigo') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', S.theme);
    if (S.dark && S.theme !== 'indigo') root.style.setProperty('--accent', THEMES.find(t => t[0] === S.theme)?.[2] || '');
    else root.style.removeProperty('--accent');
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = S.dark ? '#12131a' : '#ffffff';
    document.body.classList.toggle('focus', !!S.focus);
    document.body.classList.toggle('pg-details', !!S.details);
    document.body.classList.toggle('tone-warm', S.tone === 'warm'); document.body.classList.toggle('tone-night', S.tone === 'night');
  }
  function applyInk() {
    window.ajandaInk = window.ajandaInk || {};
    window.ajandaInk.pressure = S.pressure;
    window.ajandaInk.smooth = S.smooth;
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
  function build() {
    const wrap = document.createElement('div'); wrap.id = 'ajSet';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-label="Ayarlar">
      <h3>Ayarlar <button type="button" id="ajSetClose" style="width:36px;height:36px;padding:0;border-radius:50%">✕</button></h3>
      <div id="ajToolsBox" hidden></div>
      <h4>Görünüm</h4>
      <div class="chips" id="ajThemes"></div>
      <div class="row"><span>Koyu mod</span><button type="button" class="sw" id="ajDark" aria-label="Koyu mod"></button></div>
      <div class="row"><span>Sayfa detayları (kapak, sayfa yığını)</span><button type="button" class="sw" id="ajDetails" aria-label="Sayfa detayları"></button></div>
      <div class="row" hidden><span>Sol çubuğu sabit açık tut</span><button type="button" class="sw" id="ajPin" aria-label="Sol çubuk sabit"></button></div>
      <h4>Kalem</h4>
      <div class="row"><span>Basınç duyarlılığı</span><input type="range" id="ajPress" min="0" max="150" step="5"><b id="ajPressV" style="min-width:42px;text-align:right"></b></div>
      <div class="row"><span>Çizgi stabilizasyonu</span><input type="range" id="ajSmooth" min="0" max="70" step="5"><b id="ajSmoothV" style="min-width:42px;text-align:right"></b></div>
      <div class="row"><span>Basılı tutunca şekli düzelt</span><button type="button" class="sw" id="ajSnap" aria-label="Şekil düzeltme"></button></div>
      <p class="tip">Çizgiyi bitirmeden kalemi yarım saniye sabit tut: eğri çizgi düzleşir, el çizimi daire veya elips olur. İki parmakla kısa dokunuş geri alır.</p>
      <h4>Okuma tonu</h4>
      <div class="chips" id="ajTones"></div>
      <div class="rd-only">
      <h4>Ekran</h4>
      <button type="button" class="act" id="ajFocus" hidden>Odak modu: üst çubuğu gizle</button>
      <button type="button" class="act" id="ajFull">Tam ekran yap</button>
      <h4>Uygulama</h4>
      <p class="tip" id="ajInstallTip"></p>
      <p class="tip">Efnotes · Notların bu cihazda saklanır.</p>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    const x = document.createElement('button'); x.id = 'ajFocusExit'; x.type = 'button'; x.title = 'Odak modundan çık'; x.textContent = '⤢';
    x.onclick = () => { S.focus = false; store(); applyTheme(); }; document.body.appendChild(x);
    const chips = $('ajThemes');
    THEMES.forEach(([id, name, col]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.title = name; b.style.setProperty('--c', col); b.dataset.id = id;
      b.onclick = () => { S.theme = id; store(); applyTheme(); sync(); }; chips.appendChild(b);
    });
    const sync = () => {
      chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.id === S.theme));
      $('ajDark').classList.toggle('on', S.dark); $('ajPin').classList.toggle('on', !!S.railPin); $('ajSnap').classList.toggle('on', S.snap); $('ajDetails').classList.toggle('on', S.details); $('ajTones').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === S.tone));
      $('ajPress').value = Math.round(S.pressure * 100); $('ajPressV').textContent = Math.round(S.pressure * 100) + '%';
      $('ajSmooth').value = Math.round(S.smooth * 100); $('ajSmoothV').textContent = Math.round(S.smooth * 100) + '%';
    };
    $('ajDark').onclick = () => { S.dark = !S.dark; store(); applyTheme(); sync(); };
    $('ajPress').oninput = e => { S.pressure = e.target.value / 100; store(); applyInk(); sync(); };
    $('ajSmooth').oninput = e => { S.smooth = e.target.value / 100; store(); applyInk(); sync(); };
    const tones = $('ajTones'); [['none', 'Normal'], ['warm', 'Sıcak'], ['night', 'Gece']].forEach(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = k; b.textContent = n; b.style.cssText = 'padding:8px 14px;border-radius:11px'; b.onclick = () => { S.tone = k; store(); applyTheme(); sync(); }; tones.appendChild(b); });
    $('ajPin').onclick = () => { S.railPin = !S.railPin; store(); sync(); window.ajandaRail && window.ajandaRail(!!S.railPin); };
    $('ajDetails').onclick = () => { S.details = !S.details; store(); applyTheme(); sync(); };
    $('ajSnap').onclick = () => { S.snap = !S.snap; store(); applyInk(); sync(); };
    $('ajFocus').onclick = () => { S.focus = true; store(); applyTheme(); close(); };
    const fsOk = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (!fsOk) $('ajFull').style.display = 'none';
    $('ajFull').onclick = () => {
      const d = document, el = d.documentElement;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch?.(() => {});
      close();
    };
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    $('ajInstallTip').textContent = standalone ? 'Uygulama ana ekran modunda çalışıyor; tarayıcı çubuğu yok.' :
      ios ? 'Safari adres çubuğunu kalıcı kaldırmak için: Paylaş ⎙ → "Ana Ekrana Ekle". Oradan açtığında çubuk hiç görünmez.' :
      'Tarayıcı çubuğunu kalıcı kaldırmak için: Chrome menüsü ⋮ → "Uygulamayı yükle" / "Ana ekrana ekle". Oradan açtığında çubuk görünmez.';
    const close = () => wrap.classList.remove('open');
    $('ajSetClose').onclick = close; wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
    // Üst çubuğa dişli düğmesi
    const bar = document.querySelector('.appbar'), anchor = $('projectSaveBtn');
    if (bar && !$('ajSetBtn')) {
      const g = document.createElement('button'); g.className = 'hbtn'; g.id = 'ajSetBtn'; g.type = 'button'; g.title = 'Ayarlar'; g.setAttribute('aria-label', 'Ayarlar');
      g.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      g.onclick = () => { sync(); wrap.classList.add('open'); };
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
      rb('ajPdfBtn', 'Notlarıyla PDF olarak paylaş', '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', () => window.ajandaExportPdf && window.ajandaExportPdf((document.title || 'Efnotes').replace(/ — .*/, ''))));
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
  const SOFT = 'fill="var(--accent)" fill-opacity=".2" stroke="none"';
  const TOOL_ICONS = {
    selectBtn: IC(`<ellipse cx="12" cy="10.5" rx="7.5" ry="5.8" ${SOFT}/><path d="M12 4.7c-4.1 0-7.5 2.6-7.5 5.8 0 2.2 1.6 4.1 4 5.1" stroke-dasharray="2.4 2.8"/><path d="M12 4.7c4.1 0 7.5 2.6 7.5 5.8s-3.4 5.8-7.5 5.8" stroke-dasharray="2.4 2.8"/><path d="M10 16.4c-.9 1.3-.7 3 .9 3.8"/>`),
    handBtn: IC(`<circle cx="12" cy="12" r="3" ${SOFT}/><path d="M12 3.5v17M3.5 12h17"/><path d="M9.6 5.9 12 3.5l2.4 2.4M9.6 18.1 12 20.5l2.4-2.4M5.9 9.6 3.5 12l2.4 2.4M18.1 9.6 20.5 12l-2.4 2.4"/>`),
    textAddBtn: IC(`<rect x="3.5" y="3.5" width="17" height="17" rx="5.5" ${SOFT}/><path d="M7.8 8.6V8h8.4v.6M12 8v8.2M10.2 16.2h3.6"/>`),
    shapeAddBtn: IC(`<rect x="3.5" y="10" width="10.5" height="10.5" rx="3" ${SOFT}/><circle cx="14.5" cy="9.5" r="6"/><rect x="3.5" y="10" width="10.5" height="10.5" rx="3"/>`),
    ajStickerBtn: IC(`<path d="M5.5 3.5h13A2 2 0 0 1 20.5 5.5v8.2L13.7 20.5H5.5A2 2 0 0 1 3.5 18.5v-13A2 2 0 0 1 5.5 3.5Z" ${SOFT}/><path d="M5.5 3.5h13A2 2 0 0 1 20.5 5.5v8.2L13.7 20.5H5.5A2 2 0 0 1 3.5 18.5v-13A2 2 0 0 1 5.5 3.5Z"/><path d="M20.4 13.7h-4.9a1.9 1.9 0 0 0-1.9 1.9v4.9"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="14" cy="10" r=".9" fill="currentColor"/><path d="M8.6 13.4c1.2 1.4 3 1.6 4.2.7"/>`),
    stickerUploadBtn: IC(`<rect x="3.5" y="4.5" width="17" height="15" rx="4" ${SOFT}/><rect x="3.5" y="4.5" width="17" height="15" rx="4"/><circle cx="9" cy="10" r="1.7"/><path d="m4.5 17.6 4.6-4.2 3.4 3 2.6-2.2 4.4 3.8"/>`)
  };
  function modernIcons() {
    Object.entries(TOOL_ICONS).forEach(([id, svg]) => { const b = $(id); if (!b) return; const old = b.querySelector('svg'); if (old) old.outerHTML = svg; else b.insertAdjacentHTML('afterbegin', svg); });
  }

  /* ---------- PWA ---------- */
  function pwa() {
    const sa = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
    document.body.classList.toggle('standalone', !!sa);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  function init() { build(); relocate(); readingUi(); stackTick(); hookPicker(); drawPens();  applyTheme(); applyInk(); pwa(); window.ajandaSettings = { get: () => ({ ...S }), set: (k, v) => { S[k] = v; store(); applyTheme(); applyInk(); } }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Tema, ilk boyamadan önce uygulansın (kısa titreme olmasın)
  try { if (S.dark) document.documentElement.setAttribute('data-theme', 'dark'); else if (S.theme !== 'indigo') document.documentElement.setAttribute('data-theme', S.theme); } catch (_) {}
})();

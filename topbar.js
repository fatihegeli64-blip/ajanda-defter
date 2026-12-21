/* Efnotes: tek üst çubuk (geri, kenar paneli, geri/ileri, kalemler, araçlar, +, tam ekran, paylaş, ⋯) ve açılır sol panel */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const SV = b => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    side: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pageadd: '<path d="M7 3.5h6.5l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M13.5 3.5V8H18M11.75 11v6M8.75 14h6"/>',
    expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
    mark: '<path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.2L5.500 21V4.500a1 1 0 0 1 1-1z"/>',
    clip: '<path d="M20 11.500l-8.500 8.500a5 5 0 0 1-7-7L13 4.500a3.300 3.300 0 0 1 4.700 4.700l-8.500 8.500a1.700 1.700 0 0 1-2.400-2.400L14.500 7.500"/>',
    read: '<path d="M3 5.500C5.500 4 9 4 12 6c3-2 6.500-2 9-.5V19c-2.500-1.500-6-1.500-9 .5-3-2-6.500-2-9-.5z"/><path d="M12 6v13"/>',
    focus: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',
    mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.100a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>',
    lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
    pages: '<rect x="5" y="3.500" width="14" height="17" rx="2.500"/><path d="M9 8.500h6M9 12h6M9 15.500h3.500"/>',
    mini: '<path d="M6 14.5l6-6 6 6"/>',
    today: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3.5v3M15 3.5v3"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/>',
    lib: '<path d="M4 5.500A1.500 1.500 0 0 1 5.500 4H9l2 2.500h7.500A1.500 1.500 0 0 1 20 8v10.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500z"/>'
  };
  const mk = (tag, cls, html, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const btn = (id, title, icon, fn) => { const b = mk('button', 'ajb', SV(icon), { type: 'button', title, 'aria-label': title }); if (id) b.id = id; b.addEventListener('click', e => { e.stopPropagation(); fn(e, b); }); return b; };
  const clickLegacy = id => {
    // Kütüphaneye dönerken açık kenar paneli ve menüler kapanır
    if (id === 'ajLibBtn') { try { closeSide(); } catch (_) {} try { if (more) more.classList.remove('open'); } catch (_) {} }
    const b = $(id); if (b) b.click();
  };

  const CSS = `
  .rail,#ajRailTab{display:none!important}
  html body #toolNav{display:flex!important;align-items:center!important;height:70px!important;min-height:70px!important;margin:8px 10px 6px!important;padding:0 6px!important;gap:0!important;overflow:visible!important;scroll-snap-type:none!important;border-radius:35px!important;flex-wrap:nowrap!important}
  html body #toolNav::after{display:none!important}
  #toolNav>.ajL,#toolNav>.ajR{display:flex;align-items:center;gap:1px;flex:0 0 auto;height:100%}
  #toolNav>.ajL{padding-right:2px;border-right:1px solid var(--line);margin-right:2px}
  #toolNav>.ajR{padding-left:2px;border-left:1px solid var(--line);margin-left:2px}
  #toolNav>.ajM{display:flex;align-items:flex-start;flex:1 1 auto;min-width:0;height:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;gap:0;overscroll-behavior-x:contain}
  #toolNav>.ajM::-webkit-scrollbar{display:none}
  #toolNav>.ajM>*{flex:0 0 auto}
  html body #toolNav .ajM .tg{height:70px!important;align-items:center!important}
  html body #toolNav .ajM .pens,html body #toolNav .ajM .tg.pens{flex:0 0 auto!important;min-width:0!important;justify-content:flex-start!important;gap:12px!important;padding:0 10px!important;align-items:flex-start!important;align-self:flex-start!important}
  
  html body #toolNav .pen{width:23px!important;min-width:23px!important;height:68px!important;padding:0!important;margin:0!important}
  /* Kalemin arka ucu her zaman çubuğun üst kenarına değer (kesilmez, boşluk kalmaz); seçili kalem uzayarak aşağı iner */
  html body #toolNav .pen svg{width:23px!important;height:64px!important;transform:scaleY(-1)!important;filter:none!important;overflow:hidden!important}
  html body #toolNav .pen,html body #toolNav .pen:active,html body #toolNav .pen.active{background:transparent!important;box-shadow:none!important;-webkit-tap-highlight-color:transparent}
  html body #toolNav .pen svg .pm{transform:translateY(10px);transition:transform .2s cubic-bezier(.3,.7,.3,1)}
  html body #toolNav .pen .pw{display:block;position:relative;height:64px;overflow:hidden;pointer-events:none}
  html body #toolNav .pen .pw img{position:absolute;left:50%;top:0;display:block;max-width:none;transform:translateX(-50%) translateY(-8px) scaleY(-1);transition:transform .2s cubic-bezier(.3,.7,.3,1);-webkit-user-drag:none;user-select:none}
  html body #toolNav .pen.active .pw img{transform:translateX(-50%) translateY(0) scaleY(-1)}
  html body #toolNav .pen.active svg .pm{transform:translateY(0)}
  html body #toolNav .tbtn,html body #toolNav #ajStickerBtn,html body #toolNav #stickerUploadBtn,html body #toolNav #shapeAddBtn{width:34px!important;height:34px!important;border-radius:10px!important;align-self:center}
  html body #toolNav .tbtn svg,html body #toolNav #ajStickerBtn svg,html body #toolNav #stickerUploadBtn svg,html body #toolNav #shapeAddBtn svg{width:22px!important;height:22px!important}
  html body #toolNav .vsep{display:none!important}
  #toolNav .ajb,#toolNav .ajL .hbtn{width:36px;height:36px;min-height:36px;padding:0!important;border:0!important;border-radius:12px;background:transparent!important;color:var(--ink2)!important;display:grid;place-items:center;flex:0 0 auto;box-shadow:none!important;margin:0!important}
  #toolNav .ajb svg,#toolNav .ajL .hbtn svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;overflow:visible}
  #toolNav .ajL .hbtn span{display:none}
  #toolNav .ajb:active,#toolNav .ajL .hbtn:active{background:var(--soft)!important;color:var(--accent)!important}
  #toolNav .ajL .hbtn:disabled{opacity:.35}
  #toolNav #ajSideBtn.on{background:var(--accent)!important;color:#fff!important;border-radius:50%!important}
  html body .pen-pop{top:84px!important}
  /* sayfa gezinme hapı */
  #ajNav{display:none!important}
  body.ajr-on #ajNav{display:flex!important}
  body:not(.ajr-on) #ajSide,body:not(.ajr-on) #ajMore{display:none!important}
  #ajNav{position:fixed!important;left:50%!important;right:auto!important;top:auto!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;transform:translateX(-50%)!important;z-index:2147483050!important;flex-direction:row!important;align-items:center;gap:0;width:auto!important;height:38px!important;min-height:0!important;padding:0 6px!important;border-radius:19px;background:var(--panel)!important;border:1px solid var(--line)!important;box-shadow:0 4px 16px rgba(30,32,70,.16);opacity:.94}
  #ajNav .aj-mini{display:none!important}
  #ajNav #prevBtn,#ajNav #nextBtn{width:34px!important;height:34px!important;padding:0!important;border:0!important;background:transparent!important;font-size:22px!important;line-height:1;color:var(--ink2)!important;display:grid;place-items:center}
  #ajNav #prevBtn{order:-1}#ajNav #nextBtn{order:3}
  #ajNav .pagecount{order:1;min-width:46px;text-align:center;font-size:13px;color:var(--ink2);white-space:nowrap;padding:0 4px;cursor:pointer;margin:0!important}
  #ajNav button:disabled{opacity:.3}
  /* Sayfa yalnızca parmakla çevrilir: alttaki sayfa çubuğu gizli */
  html body #ajNav,html body.ajr-on #ajNav,html body.ajr-on.ajr-on #ajNav{display:none!important}
  /* ⋯ menüsü */
  #ajMore{position:fixed;z-index:2147483100;width:min(300px,calc(100vw - 20px));max-height:calc(100dvh - 110px);overflow:auto;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:20px;box-shadow:0 14px 40px rgba(30,32,70,.24);padding:10px 8px 8px;display:none;font:14px system-ui,sans-serif}
  #ajMore.open{display:block}
  /* küçük ⋯ menüsü ve sol panel */
  
  html body #ajMore .qs{gap:6px!important}
  html body #ajMore .q{height:54px!important;border-radius:11px!important;font-size:10px!important;gap:3px!important;min-width:0!important;padding:0 1px!important}
  html body #ajMore .q span:not(.ci){white-space:nowrap!important;letter-spacing:-.2px;overflow:hidden;text-overflow:clip;max-width:100%}
  html body #ajMore .q .ci{width:26px!important;height:26px!important;border-radius:8px!important}
  html body #ajMore .ci{width:22px!important;height:22px!important;border-radius:7px!important}
  html body #ajMore .ci svg{width:15px!important;height:15px!important}
  html body #ajMore .ci{background:color-mix(in srgb,var(--c) 18%,var(--card,#fff))!important}
  html body #ajMore .ci svg{stroke:color-mix(in srgb,var(--c) 82%,#000)!important}
  html body #ajMore h5{margin:10px 4px 5px!important;font-size:11.5px!important}
  html body #ajMore .cd{border-radius:12px!important}
  html body #ajMore .rw{min-height:35px!important;padding:0 9px!important;gap:8px!important;font-size:13px!important}
  html body #ajMore .rw+.rw::before{left:43px!important}
  html body #ajMore .rw>svg{width:13px!important;height:13px!important}
  html body #ajMore .rw .sw{width:36px!important;height:22px!important;border-radius:11px!important}
  html body #ajMore .rw .sw::after{width:18px!important;height:18px!important}
  html body #ajMore .rw.on .sw::after{transform:translateX(14px)!important}
  html body #ajMore .fs{gap:6px!important;margin-top:8px!important}
  html body #ajMore .fb{height:35px!important;font-size:12.5px!important;gap:6px!important}
  html body #ajMore .fb svg{width:17px!important;height:17px!important}
  html body #ajSide{width:min(216px,calc(100vw - 20px))!important;border-radius:18px!important}
  html body #ajSide .stabs{padding:6px!important;gap:2px!important}
  html body #ajSide .stabs button{height:30px!important;border-radius:9px!important}
  html body #ajSide .stabs button svg{width:18px!important;height:18px!important}
  html body #ajSideBody .aj-pages header{padding:6px 8px!important;gap:5px!important}
  html body #ajSideBody .aj-chip{height:28px!important;padding:0 9px!important;border-radius:14px!important;font-size:12.5px!important;gap:4px!important}
  html body #ajSideBody .aj-chip svg,html body #ajSideBody .aj-chip .mi{width:14px!important;height:14px!important}
  html body #ajSideBody .aj-grid{padding:7px!important;gap:7px 7px!important}
  html body #ajSideBody .aj-cell .star{width:20px!important;height:20px!important;font-size:12px!important;line-height:20px!important}
  html body #ajSideBody .aj-cell .pgm{width:22px!important;height:22px!important;font-size:11px!important;line-height:14px!important;bottom:18px!important;padding:0!important;display:grid;place-items:center}
  html body #ajSideBody .aj-cell{font-size:11px!important}
  html body #ajSideBody .aj-cell.cur .th,html body #ajSideBody .aj-cell.on .th{border-width:2px!important}
  html body #ajMore{width:min(236px,calc(100vw - 20px))!important;background:color-mix(in srgb,var(--ink) 4%,var(--card))!important;border:0!important;border-radius:24px!important;padding:8px!important;box-shadow:0 16px 44px rgba(20,22,40,.25)!important;box-sizing:border-box}
  #ajMore .qs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  html body #ajMore .q{background:var(--card)!important;border:0!important;border-radius:16px;height:78px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:500 12px system-ui;color:var(--ink)!important;padding:0 2px;cursor:pointer}
  html body #ajMore .q.on{box-shadow:inset 0 0 0 2px #0b7fd6!important}
  #ajMore .ci{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;flex:0 0 auto}
  #ajMore .q .ci{width:36px;height:36px;border-radius:11px}
  #ajMore .ci svg{width:18px!important;height:18px!important;stroke:#fff!important;stroke-width:2!important;fill:none}
  #ajMore h5{margin:14px 6px 7px!important;font:500 13px system-ui!important;color:var(--muted)!important}
  #ajMore .cd{background:var(--card);border-radius:16px;overflow:hidden}
  html body #ajMore .rw{display:flex;align-items:center;gap:12px;width:100%;min-height:50px;padding:0 14px;border:0!important;border-radius:0!important;background:transparent!important;color:var(--ink)!important;font:15.5px system-ui;text-align:left;cursor:pointer;position:relative}
  #ajMore .rw+.rw::before{content:"";position:absolute;left:56px;right:0;top:0;height:1px;background:var(--line)}
  #ajMore .rw .tx{flex:1;min-width:0}
  #ajMore .rw>svg{width:15px;height:15px;stroke:var(--muted);stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round}
  #ajMore .rw .sw{flex:0 0 auto;width:48px;height:29px;border-radius:15px;background:color-mix(in srgb,var(--ink) 16%,transparent);position:relative;transition:background .18s}
  #ajMore .rw .sw::after{content:'';position:absolute;top:2px;left:2px;width:25px;height:25px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s}
  #ajMore .rw.on .sw{background:var(--accent)}#ajMore .rw.on .sw::after{transform:translateX(19px)}
  #ajMore .fs{display:flex;gap:10px;margin-top:12px}
  html body #ajMore .fb{flex:1;height:50px;border-radius:14px!important;border:0!important;background:var(--card)!important;color:var(--ink)!important;display:flex;align-items:center;justify-content:center;gap:8px;font:600 15px system-ui;cursor:pointer}
  #ajMore .fb svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  html body #ajMore .q:active,html body #ajMore .rw:active,html body #ajMore .fb:active{filter:brightness(.94)}
  #ajMore .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding-bottom:8px;border-bottom:1px solid var(--line)}
  #ajMore .tile{display:flex;flex-direction:column;align-items:center;gap:5px;padding:9px 2px;border:0;border-radius:12px;background:transparent;color:var(--ink);font-size:12.5px;cursor:pointer}
  #ajMore .tile svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  #ajMore h5{margin:12px 10px 4px;font-size:12px;font-weight:600;color:var(--muted)}
  #ajMore .it{display:flex;align-items:center;gap:12px;width:100%;padding:10px;border:0;border-radius:12px;background:transparent;color:var(--ink);font-size:14.5px;text-align:left;cursor:pointer}
  #ajMore .it .tx{flex:1;display:flex;flex-direction:column;gap:2px;min-width:0}#ajMore .it .tx small{font-size:12px;color:var(--muted,#8a8195);line-height:1.25}
#ajMore .it .sw{flex:0 0 auto;width:42px;height:25px;border-radius:13px;background:rgba(120,120,140,.28);position:relative;transition:background .18s}
#ajMore .it .sw::after{content:'';position:absolute;top:3px;left:3px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s}
#ajMore .it.on .sw{background:#b0577f}#ajMore .it.on .sw::after{transform:translateX(17px)}
#ajMore .it svg{width:21px;height:21px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  #ajMore .tile:active,#ajMore .it:active{background:var(--soft)}
  /* sol panel */
  #ajSide{position:fixed;left:10px;top:92px;bottom:10px;width:min(330px,calc(100vw - 20px));z-index:2147483050;display:flex;flex-direction:column;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:20px;box-shadow:0 14px 40px rgba(30,32,70,.22);transform:translateX(calc(-100% - 24px));transition:transform .2s ease;overflow:hidden;font:14px system-ui,sans-serif}
  body.side-open #ajSide{transform:none}
  #ajSide .stabs{display:flex;gap:4px;padding:8px;border-bottom:1px solid var(--line);flex:0 0 auto}
  #ajSide .stabs button{flex:1;height:42px;border:0;border-radius:12px;background:transparent;color:var(--ink2);display:grid;place-items:center;cursor:pointer;padding:0}
  #ajSide .stabs button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajSide .stabs button.on{background:var(--accent);color:#fff}
  #ajSideBody{flex:1;min-height:0;position:relative;overflow:hidden;display:flex;flex-direction:column}
  #ajSideBody .aj-pages{position:static!important;inset:auto!important;z-index:auto!important;flex:1;min-height:0;background:transparent!important;display:none!important}
  #ajSide[data-tab=grid] .aj-pages,#ajSide[data-tab=marks] .aj-pages{display:flex!important}
  #ajSideBody .aj-pages header{padding:8px 10px!important;gap:6px;border-bottom:1px solid var(--line)}
  #ajSideBody .aj-pages header b,#ajSideBody .aj-pages header [data-f],#ajSideBody .aj-pages header [data-close]{display:none!important}
  #ajSideBody .aj-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;padding:10px!important;gap:12px 10px!important}
  #ajSideBody .aj-chip{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;height:34px;padding:0 12px!important;border-radius:17px!important;border:1px solid var(--line);background:var(--card,var(--panel));font-size:13px;color:var(--ink);width:auto!important;min-width:0}
  #ajSideBody .aj-chip svg,#ajSideBody .aj-chip .mi{width:16px!important;height:16px!important;fill:none;stroke:currentColor;stroke-width:1.8}
  #ajOutline,#ajAtt{flex:1;min-height:0;overflow:auto;padding:6px 8px 14px;display:none;-webkit-overflow-scrolling:touch}
  #ajSide[data-tab=outline] #ajOutline,#ajSide[data-tab=att] #ajAtt{display:block}
  #ajOutline .row{display:flex;align-items:center;gap:6px;padding:11px 10px;border-radius:12px;cursor:pointer;font-size:15px}
  #ajOutline .row .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #ajOutline .row .p{color:var(--muted);font-size:13px}
  #ajOutline .row .ch{width:18px;height:18px;flex:0 0 auto;display:grid;place-items:center;color:var(--muted)}
  #ajOutline .row .ch svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s}
  #ajOutline .row.shut .ch svg{transform:rotate(-90deg)}
  #ajOutline .row.on{background:var(--accent);color:#fff}
  #ajOutline .row.on .p{color:#fff}
  #ajOutline .row:active{background:var(--soft)}
  #ajSide .empty{padding:26px 16px;text-align:center;color:var(--muted);line-height:1.5}
  #ajAtt .big{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--card,var(--panel));color:var(--ink);font-size:15px;cursor:pointer;margin-top:8px}
  #ajAtt .big svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #ajAddBtn,#ajFullBtn{display:none!important}
  html body:has(#ajExp.open) #ajNav,html body:has(#ajAP.open) #ajNav,html body:has(#ajPg.open) #ajNav,html body:has(#ajPO.open) #ajNav,html body:has(.aj-back) #ajNav{display:none!important}
  #toolNav{transform-origin:50% 0}
  body.bar-shrink #toolNav{transition:transform .22s cubic-bezier(.4,0,.6,1),opacity .22s ease;transform:scale(.06,.3);opacity:0}
  html body.bar-min #toolNav{display:none!important}
  body.bar-grow #toolNav{animation:ajBarGrow .3s cubic-bezier(.2,.8,.2,1)}
  @keyframes ajBarGrow{from{transform:scale(.06,.3);opacity:0}to{transform:none;opacity:1}}
  #ajDot{position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;z-index:2147483000;width:64px;height:34px;padding:0;border-radius:17px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 80%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 4px 14px rgba(30,32,70,.14);color:var(--ink2);display:none;place-items:center;transform:translateX(-50%);cursor:pointer;animation:ajDotIn .28s cubic-bezier(.2,.8,.2,1)}
  #ajDot svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  #ajDot:active{background:var(--soft);color:var(--accent)}
  @keyframes ajDotIn{from{transform:translateX(-50%) scale(.3);opacity:0}to{transform:translateX(-50%);opacity:1}}
  body.ajr-on.bar-min:not(.reading) #ajDot{display:grid}
  html body.reading #toolNav,html body.reading #ajSide,html body.reading #ajMore,html body.reading .pen-pop{display:none!important}
  html body.reading #ajReadExit{opacity:.35;top:calc(env(safe-area-inset-top,0px) + 24px)!important;right:calc(env(safe-area-inset-right,0px) + 24px)!important}
  html body.aj-lib-open #ajSide,html body.aj-lib-open #ajMore,html body.aj-lib-open #ajInsMenu{display:none!important}
  /* Üst çubuk temadan bağımsız: her temada beyaz, yarı saydam buzlu cam; ikonlar sabit koyu */
  html body #toolNav{--ink:#1d2033;--ink2:#4a5068;--line:rgba(30,32,70,.1);--soft:rgba(255,255,255,.6);background:rgba(255,255,255,.8)!important;background-image:none!important;-webkit-backdrop-filter:blur(22px) saturate(1.7)!important;backdrop-filter:blur(22px) saturate(1.7)!important;border:0!important;box-shadow:0 10px 30px rgba(30,32,70,.16)!important;color:#1d2033!important}
  /* Ekleme düğmeleri: ikon + altında yazı (sticker ve fotoğraf karışmasın) */
  html body #toolNav #ajStickerBtn,html body #toolNav #stickerUploadBtn,html body #toolNav #textAddBtn,html body #toolNav #shapeAddBtn,html body #toolNav #ajLassoBtn{width:auto!important;min-width:50px!important;height:56px!important;padding:2px 5px!important;border-radius:12px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px!important;align-self:center!important}
  html body #toolNav #ajStickerBtn svg,html body #toolNav #stickerUploadBtn svg,html body #toolNav #textAddBtn svg,html body #toolNav #shapeAddBtn svg,html body #toolNav #ajLassoBtn svg{width:22px!important;height:22px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.8!important}
  /* Dokununca pembe olmasın / ikon kaybolmasın: yalnızca hafif gri basılma efekti */
  html body #toolNav #ajStickerBtn,html body #toolNav #stickerUploadBtn,html body #toolNav #textAddBtn,html body #toolNav #shapeAddBtn,html body #toolNav #ajLassoBtn{background:transparent!important;color:var(--ink2)!important;border-color:transparent!important;box-shadow:none!important;-webkit-tap-highlight-color:transparent}
  html body #toolNav #ajStickerBtn:active,html body #toolNav #stickerUploadBtn:active,html body #toolNav #textAddBtn:active,html body #toolNav #shapeAddBtn:active,html body #toolNav #ajLassoBtn:active,html body #toolNav #ajStickerBtn.active,html body #toolNav #stickerUploadBtn.active,html body #toolNav #textAddBtn.active,html body #toolNav #shapeAddBtn.active,html body #toolNav #ajLassoBtn.active{background:rgba(30,32,70,.07)!important;color:var(--ink2)!important}
  html body #toolNav .ajlb{display:block!important;font:600 10.5px/1.1 system-ui,-apple-system,sans-serif!important;color:var(--ink2);white-space:nowrap;letter-spacing:.1px}
  /* Ekleme düğmeleri: yumuşak renkli kutucuklar (gerçekçi kalemlerin yanında düz çizgi simge sönük kalıyordu) */
  html body #toolNav .ajtile{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;flex:0 0 auto}
  html body #toolNav #ajStickerBtn .ajtile svg,html body #toolNav #stickerUploadBtn .ajtile svg,html body #toolNav #textAddBtn .ajtile svg,html body #toolNav #shapeAddBtn .ajtile svg,html body #toolNav #ajLassoBtn .ajtile svg{width:20px!important;height:20px!important;stroke-width:2.1!important}
  html body #toolNav #ajStickerBtn .ajtile{background:#f9d3de;color:#a83a5e}
  html body #toolNav #stickerUploadBtn .ajtile{background:#d6e8f6;color:#2f6496}
  html body #toolNav #textAddBtn .ajtile{background:#fbe7bf;color:#8a5a10}
  html body #toolNav #shapeAddBtn .ajtile{background:#d9efd4;color:#3b7a36}
  html body #toolNav #ajLassoBtn .ajtile{background:#e6defa;color:#6a4bb5}
  html body #toolNav #ajLassoBtn.on .ajtile{background:var(--accent,#5b4be0);color:#fff}
  html body #toolNav #ajLassoBtn.on .ajlb{color:var(--accent,#5b4be0)}
  html body #toolNav #ajStickerBtn:active .ajtile,html body #toolNav #stickerUploadBtn:active .ajtile,html body #toolNav #textAddBtn:active .ajtile,html body #toolNav #shapeAddBtn:active .ajtile,html body #toolNav #ajLassoBtn:active .ajtile{filter:brightness(.94)}
  html body.bar-dark #toolNav .ajtile{filter:saturate(.9) brightness(.92)}
  /* Çubuk genişliği içeriğe göre: geniş/yatay ekranda boş alan kalmaz, ortalanır */
  /* araç çubuğu görünümü (Ayarlar > Araç çubuğu) */
  html body.bar-tint #toolNav{background:color-mix(in srgb,var(--accent) 16%,rgba(255,255,255,.86))!important}
  html body.bar-dark #toolNav{--ink:#f1f2f7;--ink2:#c9ccd9;--line:rgba(255,255,255,.12);--soft:rgba(255,255,255,.1);background:rgba(30,32,44,.86)!important;color:#f1f2f7!important;box-shadow:0 10px 30px rgba(0,0,0,.3)!important}
  html body.bar-dark #toolNav .tbtn,html body.bar-dark #toolNav .hbtn,html body.bar-dark #toolNav button:not(.pen){color:#e6e8f0!important}
  html body #toolNav{width:fit-content!important;max-width:calc(100% - 20px)!important;margin-left:auto!important;margin-right:auto!important;align-self:center!important;box-sizing:border-box!important}
  html body #toolNav>.ajM{flex:0 1 auto!important}
  `;

  function build() {
    const nav = $('toolNav');
    if (!nav || $('ajL')) return;
    const st = mk('style'); st.id = 'ajBarCss'; st.textContent = CSS; document.head.appendChild(st);

    /* --- üç bölüm --- */
    const L = mk('div', 'ajL'); L.id = 'ajL';
    const M = mk('div', 'ajM'); M.id = 'ajM';
    const R = mk('div', 'ajR'); R.id = 'ajR';
    while (nav.firstChild) M.appendChild(nav.firstChild);

    const back = btn('ajBackBtn', 'Kütüphane', IC.back, () => clickLegacy('ajLibBtn'));
    const sideBtn = btn('ajSideBtn', 'Kenar paneli', IC.side, () => toggleSide());
    L.append(back, sideBtn);
    const undo = $('undoBtn'), redo = $('redoBtn');
    [undo, redo].forEach(b => { if (b) { b.classList.remove('tbtn'); b.classList.add('hbtn'); L.appendChild(b); } });

    const addBtn = btn('ajAddBtn', 'Sayfa ekle', IC.pageadd, () => { if (window.ajandaAddPage) window.ajandaAddPage(addBtn); });
    const fullBtn = btn('ajFullBtn', 'Tam ekran', IC.expand, () => clickLegacy('ajFull'));
    const shareBtn = btn('ajShareBtn', 'Dışa aktar', IC.share, () => clickLegacy('ajPdfBtn'));
    const moreBtn = btn('ajMoreBtn', 'Diğer', IC.more, () => toggleMore());
    const fsOk = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (fsOk) R.append(fullBtn); R.append(addBtn, moreBtn);
    const minBtn = btn('ajMinBtn', 'Çubuğu küçült', IC.mini, () => setMin(true)); R.append(minBtn);
    const dot = mk('button', null, SV('<path d="M6 9.5l6 6 6-6"/>'), { id: 'ajDot', type: 'button', title: 'Çubuğu göster', 'aria-label': 'Çubuğu göster' });
    dot.addEventListener('click', e => { e.stopPropagation(); setMin(false); }); document.body.appendChild(dot);
    nav.append(L, M, R);
    drawRealPens();
    labelInsert();
    addLasso();

    /* --- sayfa gezinme hapı: sol çubuktan çıkar, ekrana sabitle --- */
    const pill = $('ajNav'); if (pill) document.body.appendChild(pill);
    const label = $('spreadLabel');
    if (label) label.addEventListener('click', e => { e.stopImmediatePropagation(); openSide('grid'); }, true);

    buildMore(moreBtn);
    buildSide(sideBtn);
    const rd = $('reader'), sync = () => document.body.classList.toggle('ajr-on', !!rd && !rd.hidden);
    if (rd) { new MutationObserver(sync).observe(rd, { attributes: true, attributeFilter: ['hidden', 'class'] }); sync(); }
  }

  /* ------------------------------------------------------------ çubuğu küçült (nokta) */
  // Sayfa boyutu değişirken göz kırpma olmasın: eski kare yeni boyuta yumuşakça büyür/küçülür, keskin çizim arkadan gelir.
  function flipBook(change) {
    const bk = document.querySelector('#reader .book');
    let r0 = null;
    // yakınlaşmışken: zoom korunur, ekranın ortasındaki yer çubuk açılıp kapanınca da ortada kalır
    let keep = null;
    try {
      if (typeof zoom !== 'undefined' && zoom > 1.01 && typeof screenToBook === 'function' && typeof baseRect !== 'undefined' && baseRect) {
        const v = viewRect(), cx = (v.left + v.right) / 2, cy = (v.top + v.bottom) / 2, a = screenToBook(cx, cy);
        keep = { L: baseRect.left + panX, T: baseRect.top + panY, W: baseRect.width * zoom };
      } else if (typeof zoom !== 'undefined' && zoom !== 1 && typeof resetZoom === 'function') resetZoom();
    } catch (_) { keep = null; }
    if (keep) {
      change();
      // kitap ekranda olduğu yerde ve aynı büyüklükte kalır; yalnızca alttaki yerleşim değişir
      const fix = () => { try { captureBaseRect(); if (!baseRect || !baseRect.width) return; const nz = Math.max(1, keep.W / baseRect.width), nx = keep.L - baseRect.left, ny = keep.T - baseRect.top; if (Math.abs(nz - zoom) < 1e-4 && Math.abs(nx - panX) < 0.5 && Math.abs(ny - panY) < 0.5) return; zoom = nz; panX = nx; panY = ny; try { zbLast = zoom; } catch (_) {} applyTransform(); } catch (_) {} };
      fix();
      const t0 = performance.now();
      cancelAnimationFrame(flipBook.raf);
      const loop = () => { fix(); if (performance.now() - t0 < 300) flipBook.raf = requestAnimationFrame(loop); };
      flipBook.raf = requestAnimationFrame(loop);
      clearTimeout(flipBook.t);
      flipBook.t = setTimeout(async () => {
        fix();
        try { if (typeof pdf !== 'undefined' && pdf && !turning && typeof spread === 'function') await spread(); } catch (_) {}
        fix(); try { scheduleTileRender(60); } catch (_) {}
      }, 320);
      return;
    }
    if (bk) r0 = bk.getBoundingClientRect();
    change();
    if (!bk || !r0 || !r0.width) return;
    const r1 = bk.getBoundingClientRect();
    if (!r1.width) return;
    const sx = r0.width / r1.width, sy = r0.height / r1.height, dx = r0.left - r1.left, dy = r0.top - r1.top;
    bk.style.transformOrigin = '0 0'; bk.style.transition = 'none';
    bk.style.transform = `translate(${dx}px,${dy}px) scale(${sx},${sy})`;
    void bk.offsetWidth;
    bk.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)';
    bk.style.transform = 'translate(0px,0px) scale(1)';
    clearTimeout(flipBook.t);
    flipBook.t = setTimeout(() => {
      bk.style.transition = 'none';
      try { captureBaseRect(); applyTransform(); } catch (_) {}
      try { if (typeof pdf !== 'undefined' && pdf && !turning && typeof spread === 'function') spread(); } catch (_) {}
    }, 320);
  }
  function setMin(on) {
    const b = document.body;
    if (on === b.classList.contains('bar-min')) return;
    if (more) more.classList.remove('open');
    if (b.classList.contains('side-open')) closeSide();
    if (on) {
      b.classList.add('bar-shrink');
      setTimeout(() => { flipBook(() => { b.classList.remove('bar-shrink'); b.classList.add('bar-min'); }); }, 200);
    } else {
      flipBook(() => { b.classList.remove('bar-min'); b.classList.add('bar-grow'); });
      setTimeout(() => b.classList.remove('bar-grow'), 320);
    }
  }
  window.ajandaBarMin = setMin;

  /* ------------------------------------------------------------ ⋯ menüsü */
  let more = null;
  const LBL = {
    ajStickerBtn: ['Sticker', '<path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6"/><path d="M20 13l-7 7"/><path d="M20 13h-4a3 3 0 0 0-3 3v4"/>'],
    stickerUploadBtn: ['Fotoğraf', '<rect x="3.5" y="4" width="17" height="16" rx="4"/><circle cx="15.3" cy="9.2" r="1.7"/><path d="M3.8 17.2l5.4-5.4 4.2 4.2 2.2-2.2 4.9 4.9"/>'],
    textAddBtn: ['Metin', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'],
    shapeAddBtn: ['Şekil', '<circle cx="9.5" cy="9.5" r="6.5"/><circle cx="14.5" cy="14.5" r="6.5"/>']
  };
  /* Kement: eski seçim düğmesi gizli; üst çubukta yazılı düğme olarak (Şekil'in yanında). Açıkken renkli kutucuk. */
  function addLasso() {
    const shape = $('shapeAddBtn'); if (!shape || $('ajLassoBtn')) return;
    const ic = '<path d="M12 4c4.4 0 8 2.5 8 5.6s-3.6 5.6-8 5.6c-1.3 0-2.6-.2-3.7-.6" stroke-dasharray="2.6 2.4"/><path d="M5.2 13.4C4.4 12.3 4 11 4 9.6 4 6.5 7.6 4 12 4" stroke-dasharray="2.6 2.4"/><path d="M8.3 14.6c-1.7.4-2.8 1.6-2.3 2.9.5 1.4 2.5 1.9 3.6.8"/><path d="M9.6 18.3 11 21"/>';
    const lb = mk('button', null, '<span class="ajtile">' + SV(ic) + '</span><span class="ajlb">Kement</span>', { id: 'ajLassoBtn', type: 'button', title: 'Kement: yazı ve stickerları seç, taşı, başka sayfaya geçir', 'aria-label': 'Kement' });
    lb.addEventListener('click', () => { if (typeof setToolMode === 'function') setToolMode(typeof tool !== 'undefined' && tool === 'select' ? 'pen' : 'select'); });
    shape.after(lb);
    const sb = $('selectBtn'), sync = () => lb.classList.toggle('on', !!sb && sb.classList.contains('active'));
    if (sb) new MutationObserver(sync).observe(sb, { attributes: true, attributeFilter: ['class'] });
    sync();
  }
  function labelInsert() {
    for (const [id, [t, ic]] of Object.entries(LBL)) {
      const b = $(id); if (!b || b.querySelector('.ajlb')) continue;
      b.innerHTML = '<span class="ajtile">' + SV(ic) + '</span><span class="ajlb">' + t + '</span>'; b.title = t + ' ekle'; b.setAttribute('aria-label', t + ' ekle');
    }
  }
  /* ---- Gerçekçi kalem görselleri (uç rengi o kalemin seçili rengi) ---- */
  const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mixc = (h, t, a) => { const A = hx(h), B = hx(t); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * a).toString(16).padStart(2, '0')).join(''); };
  const PEN_BODY = { fountain: '#1c1c22', ballpoint: '#1f4fb5', fine: '#2a2c31', pencil: '#f2b81c', marker: '#d42a3c', highlighter: '#f7e21b', eraser: '#2f6fc4' };
  let penGid = 0;
  function penSvg(k) {
    const body = PEN_BODY[k]; if (!body) return null;
    const defs = [];
    const cyl = c => { const id = 'ajpg' + (penGid++); defs.push(`<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${mixc(c, '#000000', .32)}"/><stop offset=".3" stop-color="${mixc(c, '#ffffff', .38)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${mixc(c, '#000000', .38)}"/></linearGradient>`); return `url(#${id})`; };
    const shade = '<linearGradient id="ajpgS' + penGid + '" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>';
    const sid = 'ajpgS' + penGid; defs.push(shade); penGid++;
    // Kalem görselleri (kullanıcının kalem seti): arka uçlar y=80'de hizalı, en uzun kalem 80 birim.
    const IMG = { fountain: ['kalem-dolma.png', 55, 240], ballpoint: ['kalem-tukenmez.png', 48, 240], pencil: ['kalem-kursun.png', 39, 240], fine: ['kalem-inceuc.png', 47, 240], highlighter: ['kalem-fosforlu.png', 60, 240], marker: ['kalem-keceli.png', 57, 240], eraser: ['kalem-silgi.png', 67, 238] };
    const im = IMG[k]; if (!im) return null;
    const u = 80 / 240, iw = im[1] * u, ih = im[2] * u; penSvg.lastW = iw;
    const o = `<image href="${im[0]}" x="${(15 - iw / 2).toFixed(2)}" y="${(80 - ih).toFixed(2)}" width="${iw.toFixed(2)}" height="${ih.toFixed(2)}" preserveAspectRatio="none"/>`;
    // Kalem çubuğun arkasından geliyormuş gibi: arka ucu üst kenarın gerisinde gizli. Seçilince bütün olarak aşağı kayar,
    // gizli gövde ortaya çıkar; arkasıyla çubuk arasında hiç boşluk oluşmaz, kalem uzamaz.
    return `<g class="pm">${o}</g>`;
  }
  function syncPenInk() {
    let prof = {}; try { prof = JSON.parse(localStorage.getItem('ajanda-pen-profiles-v1') || '{}') || {}; } catch (_) {}
    document.querySelectorAll('#toolNav .pens .pen').forEach(b => { const k = b.dataset.kind || b.dataset.preset; const c = prof[k] && prof[k].color; if (c) b.style.setProperty('--ink', c); });
    const a = document.querySelector('#toolNav .pens .pen.active'), pc = $('penColor'); if (a && pc && (a.dataset.kind || a.dataset.preset) !== 'eraser') a.style.setProperty('--ink', pc.value);
  }
  const INK_DEF = { fountain: '#29202a', ballpoint: '#2b3a8c', fine: '#1d1d1d', pencil: '#3a3a3a', marker: '#d34d58', highlighter: '#f1d02e' };
  function drawRealPens() {
    document.querySelectorAll('#toolNav .pens .pen').forEach(b => {
      const k = b.dataset.kind || b.dataset.preset, html = penSvg(k); if (!html) return;
      const svg = b.querySelector('svg'); if (!svg) return;
      svg.setAttribute('preserveAspectRatio', 'xMidYMin meet'); svg.innerHTML = html;
      // Her kalem kendi genişliği kadar yer kaplar: aralarındaki boşluk eşit olur.
      const vw = (penSvg.lastW || 20) + .6, px = (vw * 64 / 80).toFixed(2) + 'px';
      svg.setAttribute('viewBox', `${(15 - vw / 2).toFixed(2)} 0 ${vw.toFixed(2)} 80`);
      svg.style.setProperty('width', px, 'important'); b.style.setProperty('width', px, 'important'); b.style.setProperty('min-width', px, 'important');
      if (INK_DEF[k]) b.style.setProperty('--ink', INK_DEF[k]);
      // Kalem resmi SVG içinde değil düz <img> olarak gösterilir: iPhone'da SVG içindeki resim ara ara bozuk (mavi) çiziliyordu
      const IM = { fountain: ['kalem-dolma.png', 55, 240], ballpoint: ['kalem-tukenmez.png', 48, 240], pencil: ['kalem-kursun.png', 39, 240], fine: ['kalem-inceuc.png', 47, 240], highlighter: ['kalem-fosforlu.png', 60, 240], marker: ['kalem-keceli.png', 57, 240], eraser: ['kalem-silgi.png', 67, 238] }[k];
      if (IM) {
        let w = b.querySelector('.pw'); if (!w) { w = document.createElement('span'); w.className = 'pw'; svg.after(w); }
        const iwPx = (IM[1] * 80 / 240 * 64 / 80).toFixed(2), ihPx = (IM[2] * 80 / 240 * 64 / 80).toFixed(2);
        w.style.width = px; w.innerHTML = `<img src="${IM[0]}" alt="" draggable="false" style="width:${iwPx}px;height:${ihPx}px">`;
        svg.style.setProperty('display', 'none', 'important');
      }
    });
    syncPenInk();
    const pc = $('penColor'); if (pc) pc.addEventListener('input', () => setTimeout(syncPenInk, 30));
    document.querySelectorAll('#toolNav .pens .pen').forEach(b => b.addEventListener('click', () => setTimeout(syncPenInk, 60)));
  }
  function legacy(sel) { return document.querySelector(sel); }
  function buildMore(anchor) {
    more = mk('div', null, '', { id: 'ajMore' });
    document.body.appendChild(more);
    document.addEventListener('pointerdown', e => { if (more.classList.contains('open') && !e.target.closest('#ajMore') && !e.target.closest('#ajMoreBtn')) more.classList.remove('open'); }, true);
  }
  function toggleMore() {
    if (more.classList.contains('open')) { more.classList.remove('open'); return; }
    const star = legacy('[aria-label="Yer imi"]'), lock = legacy('[aria-label="Kilitli nesneleri düzenle"]');
    const starOn = star && star.textContent.trim() === '★', lockOn = lock && lock.classList.contains('lockon');
    const fsOk = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    const CI = (bg, ic) => `<span class="ci" style="--c:${bg}">${SV(ic)}</span>`;
    const CH = SV('<path d="M9 6l6 6-6 6"/>');
    const Q = [];
    Q.push({ c: '#7c4dce', ic: IC.read, t: 'Okuma', fn: () => clickLegacy('ajReadBtn') });
    if (window.ajandaToday) Q.push({ c: '#e0457b', ic: IC.today, t: 'Bugün', fn: () => window.ajandaToday() });
    if (star) Q.push({ c: '#0b7fd6', ic: IC.mark, t: starOn ? 'İmi kaldır' : 'Yer imi', on: starOn, fn: () => star.click() });
    const A = [
      { c: '#12996e', ic: IC.pageadd, t: 'Sayfa ekle', fn: () => { if (window.ajandaAddPage) window.ajandaAddPage($('ajMoreBtn')); } },
      { c: '#2f8f9d', ic: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h5"/>', t: 'Sayfa işlemleri', fn: () => { if (window.ajandaPageMenuHere) window.ajandaPageMenuHere($('ajMoreBtn')); else if (window.ajandaPageMenu && typeof current !== 'undefined') window.ajandaPageMenu(Math.max(1, current), $('ajMoreBtn')); } }
    ];
    const B = [{ c: '#b0577f', ic: IC.share, t: 'Dışa aktar', fn: () => { if (window.ajandaExportDialog) window.ajandaExportDialog((document.title || 'Efnotes').replace(/ — .*/, ''), { anchor: $('ajMoreBtn') }); else clickLegacy('ajPdfBtn'); } }];
    if (lock) B.push({ c: '#8b8fa0', ic: IC.lock, t: 'Kilitli stickerlar', sw: 1, on: lockOn, fn: () => lock.click() });
    const F = [{ ic: IC.gear, t: 'Ayarlar', fn: () => clickLegacy('ajSetBtn') }];
    const all = Q.concat(A, B, F); let k = 0;
    const qh = Q.map(x => `<button type="button" class="q${x.on ? ' on' : ''}" data-i="${k++}">${CI(x.c, x.ic)}<span>${x.t}</span></button>`).join('');
    const rows = list => list.map(x => x.sw
      ? `<button type="button" class="rw${x.on ? ' on' : ''}" data-i="${k++}" data-sw="1" role="switch" aria-checked="${x.on ? 'true' : 'false'}">${CI(x.c, x.ic)}<span class="tx">${x.t}</span><i class="sw"></i></button>`
      : `<button type="button" class="rw" data-i="${k++}">${CI(x.c, x.ic)}<span class="tx">${x.t}</span>${CH}</button>`).join('');
    const ah = rows(A), bh = rows(B);
    const fh = F.map(x => `<button type="button" class="fb" data-i="${k++}">${SV(x.ic)}<span>${x.t}</span></button>`).join('');
    more.innerHTML = `<div class="qs">${qh}</div><h5>Sayfa</h5><div class="cd">${ah}</div><h5>Belge</h5><div class="cd">${bh}</div><div class="fs">${fh}</div>`;
    more.querySelectorAll('[data-sw]').forEach(b => b.onclick = e => { e.stopPropagation(); const x = all[+b.dataset.i]; x.fn(); x.on = !x.on; b.classList.toggle('on', x.on); b.setAttribute('aria-checked', x.on ? 'true' : 'false'); });
    more.querySelectorAll('[data-i]:not([data-sw])').forEach(b => b.onclick = () => { more.classList.remove('open'); const x = all[+b.dataset.i]; setTimeout(() => x && x.fn(), 30); });
    const r = $('toolNav').getBoundingClientRect();
    more.style.top = Math.round(r.bottom + 8) + 'px'; more.style.right = '12px'; more.style.left = 'auto';
    more.classList.add('open');
  }

  /* ------------------------------------------------------------ sol panel */
  let side = null, sideTab = 'grid', gridMoved = false;
  function buildSide(sideBtn) {
    side = mk('div', null, '', { id: 'ajSide' });
    side.innerHTML = `<div class="stabs">
      <button type="button" data-t="grid" title="Sayfalar">${SV(IC.grid)}</button>
      <button type="button" data-t="outline" title="İçindekiler">${SV(IC.list)}</button>
      <button type="button" data-t="marks" title="Yer imleri">${SV(IC.mark)}</button>
</div>
      <div id="ajSideBody"><div id="ajOutline"></div><div id="ajAtt"></div></div>`;
    document.body.appendChild(side);
    side.querySelectorAll('.stabs [data-t]').forEach(b => b.onclick = () => setTab(b.dataset.t));
  }
  function gridButton() { return document.querySelector('[aria-label="Sayfalar"]'); }
  function adoptGrid() {
    const g = document.querySelector('.aj-pages');
    if (g && g.parentNode !== $('ajSideBody')) $('ajSideBody').insertBefore(g, $('ajOutline'));
    return g;
  }
  function setTab(t) {
    if (t === 'att') t = 'grid';   // ses kayıtları sekmesi kaldırıldı
    sideTab = t; side.dataset.tab = t;
    side.querySelectorAll('.stabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    if (t === 'grid' || t === 'marks') {
      const gb = gridButton(); if (gb) gb.click();
      const g = adoptGrid();
      if (g) { g.hidden = false; const chip = g.querySelector('[data-f="' + (t === 'marks' ? 'marks' : 'all') + '"]'); if (chip) chip.click(); const cur = g.querySelector('.aj-cell.cur'); if (cur && t === 'grid') cur.scrollIntoView({ block: 'center' }); }
    } else if (t === 'outline') renderOutline();
    else renderAtt();
  }
  function openSide(t) {
    const nav = $('toolNav'); if (nav) side.style.top = Math.round(nav.getBoundingClientRect().bottom + 8) + 'px';
    document.body.classList.add('side-open'); $('ajSideBtn').classList.add('on');
    setTab(t || sideTab || 'grid');
  }
  new MutationObserver(() => { if (document.body.classList.contains('aj-lib-open') && document.body.classList.contains('side-open')) { try { closeSide(); } catch (_) {} } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  function closeSide() { document.body.classList.remove('side-open'); $('ajSideBtn').classList.remove('on'); }
  function toggleSide() { document.body.classList.contains('side-open') ? closeSide() : openSide(); }
  window.ajandaSide = { open: openSide, close: closeSide, toggle: toggleSide };

  /* boşluğa dokununca panel kapanır */
  document.addEventListener('pointerdown', e => {
    if (!document.body.classList.contains('side-open')) return;
    const tg = e.target;
    if (!tg.closest || tg.closest('#ajSide,#ajSideBtn,#toolNav,#ajMore')) return;
    if (!tg.closest('#reader') && tg !== document.body && tg !== document.documentElement) return;
    closeSide();
  }, true);
  /* sayfaya gidince dar ekranda paneli kapat */
  document.addEventListener('click', e => {
    if (!document.body.classList.contains('side-open') || window.innerWidth > 700) return;
    if (e.target.closest('#ajSide .aj-cell .th') || e.target.closest('#ajOutline .row')) setTimeout(closeSide, 60);
  }, true);

  async function renderOutline() {
    const box = $('ajOutline'); box.innerHTML = '<div class="empty">Yükleniyor…</div>';
    const doc = typeof pdf !== 'undefined' ? pdf : null;
    if (!doc) { box.innerHTML = '<div class="empty">Açık belge yok</div>'; return; }
    let outline = null; try { outline = await doc.getOutline(); } catch (_) {}
    const rows = [];
    async function walk(items, depth, parent) {
      for (const it of items || []) {
        let pg = 0;
        try {
          let d = it.dest; if (typeof d === 'string') d = await doc.getDestination(d);
          if (Array.isArray(d) && d.length) pg = (typeof d[0] === 'number' ? d[0] : await doc.getPageIndex(d[0])) + 1;
        } catch (_) {}
        const row = { title: it.title || '—', pg, depth, kids: [], parent, shut: false };
        rows.push(row);
        if (it.items && it.items.length) { await walk(it.items, depth + 1, row); }
      }
    }
    if (outline && outline.length) await walk(outline, 0, null);
    if (!rows.length) {
      const map = window.ajandaPageMap;
      for (let n = 1; n <= doc.numPages; n++) {
        const e = map && map.pages[n - 1];
        rows.push({ title: e && e.k === 'c' ? 'Kapak' : 'Sayfa ' + n, pg: n, depth: 0, kids: [], parent: null, shut: false });
      }
    }
    rows.forEach(r => { if (r.parent) r.parent.kids.push(r); });
    const cur = typeof current !== 'undefined' ? current : 1;
    let active = null; rows.forEach(r => { if (r.pg && r.pg <= cur + 1 && r.pg >= cur) active = r; });
    if (!active) rows.forEach(r => { if (r.pg && r.pg <= cur) active = r; });
    const hidden = r => { for (let p = r.parent; p; p = p.parent) if (p.shut) return true; return false; };
    function paint() {
      box.replaceChildren();
      rows.forEach(r => {
        if (hidden(r)) return;
        const d = mk('div', 'row' + (r === active ? ' on' : '') + (r.shut ? ' shut' : ''));
        d.style.paddingLeft = (10 + r.depth * 18) + 'px';
        d.innerHTML = (r.kids.length ? `<span class="ch">${SV('<path d="M6 9l6 6 6-6"/>')}</span>` : '<span class="ch"></span>') + `<span class="t"></span><span class="p">${r.pg || ''}</span>`;
        d.querySelector('.t').textContent = r.title;
        d.querySelector('.ch').onclick = e => { if (!r.kids.length) return; e.stopPropagation(); r.shut = !r.shut; paint(); };
        d.onclick = () => { if (r.pg && window.ajandaGoToPage) window.ajandaGoToPage(r.pg); };
        box.appendChild(d);
      });
    }
    paint();
    const on = box.querySelector('.row.on'); if (on) on.scrollIntoView({ block: 'center' });
  }

  function renderAtt() {
    const box = $('ajAtt');
    box.innerHTML = `<div class="empty">Sayfalara bağlı ses kayıtların burada yönetilir.</div><button type="button" class="big">${SV(IC.mic)}<span>Ses kayıtlarını aç</span></button>`;
    box.querySelector('.big').onclick = () => window.ajandaAudio && window.ajandaAudio();
  }

  new MutationObserver(() => { if (document.body.classList.contains('reading')) { if (side && document.body.classList.contains('side-open')) closeSide(); if (more && more.classList.contains('open')) more.classList.remove('open'); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  function init() { try { build(); } catch (e) { console.error('topbar', e); } requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('aj-ready'))); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Sticker / Fotoğraf / Metin / Şekil: açıkken aynı düğmeye tekrar basınca pencere kapanır (yeniden açılmaz). */
(() => {
  const IDS = ['ajStickerBtn', 'stickerUploadBtn', 'textAddBtn', 'shapeAddBtn'];
  let opener = null, suppress = null;
  const overlayOpen = () => !!(document.querySelector('.aj-back.aj-anch') || document.querySelector('#ajStk.open'));
  const under = (x, y) => IDS.map(id => document.getElementById(id)).find(b => { if (!b || !b.offsetWidth) return false; const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  // açık pencerenin arka planına dokunulduğunda (pencere kendi kendine kapanmadan önce) altındaki düğmeye bakılır
  window.addEventListener('pointerdown', e => {
    if (!overlayOpen()) return;
    const b = under(e.clientX, e.clientY);
    if (b && b === opener) suppress = { b, until: performance.now() + 900 };
  }, true);
  window.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest(IDS.map(i => '#' + i).join(','));
    if (!b) return;
    if (suppress && suppress.b === b && performance.now() < suppress.until) {
      suppress = null; opener = null; e.stopImmediatePropagation(); e.preventDefault();
      // pencere hâlâ açıksa (arka plana dokunulmadıysa) kapatılır
      document.querySelectorAll('.aj-back.aj-anch').forEach(x => x.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
      const s = document.querySelector('#ajStk.open'); if (s) s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      return;
    }
    suppress = null; opener = b;
  }, true);
})();

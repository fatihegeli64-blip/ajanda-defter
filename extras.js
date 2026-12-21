/* Ajanda Studio — ek özellikler: PDF bağlantıları, kement aracı, kalem uçları, pencereler, sayfa listesi.
   app.js ve studio.js'in global değişkenlerini (pdf, current, strokes, tool, zoom ...) kullanır. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const JSONget = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const JSONset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

  /* ---------------------------------------------------------------- stil */
  const css = document.createElement('style');
  css.textContent = `
.aj-back.aj-anch{background:transparent;padding:0;display:block}
.aj-card.aj-shp.pop{position:absolute;border-radius:17px;padding:10px;background:rgba(255,255,255,.98);color:#1d2033;box-shadow:0 14px 40px rgba(30,20,20,.28);animation:ajPopIn .16s ease-out;overflow:visible}
.aj-card.aj-shp.pop::before{content:"";position:absolute;top:-6px;left:var(--c,50%);width:14px;height:14px;background:#fff;transform:rotate(45deg);border-radius:3px}
@keyframes ajPopIn{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}
.aj-shp.pop .aj-shapes2{gap:6px;margin-bottom:4px}
html body .aj-shp.pop .aj-shapes2 button{height:40px;border-radius:11px!important;background:#f3f2f5!important}
html body .aj-shp.pop .aj-shapes2 button.on{background:#f6e9ef!important}
.aj-shp.pop .aj-shapes2 svg{width:24px;height:24px}
.aj-shp.pop .sec{background:transparent;padding:0;margin:0}
.aj-shp.pop .sec .h{font-size:11.5px;margin:8px 2px 4px}
.aj-shp.pop .sec .aj-row{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;padding:3px 2px}
.aj-shp.pop .sec .aj-row::-webkit-scrollbar{display:none}
.aj-shp.pop .aj-sw{width:23px!important;height:23px!important;flex:0 0 auto}
.aj-shp.pop .sec .h.kh{margin:10px 2px 0}
.aj-shp.pop .aj-btns{margin-top:8px}
.aj-shp.pop input[type=range]{height:22px}
.aj-shp.pop input[type=range]::-webkit-slider-thumb{width:18px;height:18px;border-radius:50%;margin-top:-6px}
.aj-shp.pop .sec .aj-row{gap:5px!important}
html body .aj-tp textarea{width:100%;box-sizing:border-box;min-height:58px;height:62px;resize:none;border:1px solid #e6e4ea;border-radius:12px;padding:8px 10px;font:16px/1.3 system-ui;background:#fbfafc;outline:none}.aj-tp textarea:focus{border-color:var(--accent,#b0577f)}.aj-tp .aj-fts{flex-wrap:nowrap!important;gap:6px!important;overflow-x:auto;scrollbar-width:none;padding:2px}.aj-tp .aj-fts::-webkit-scrollbar{display:none}.aj-tp .aj-ft{flex:0 0 auto;width:40px;height:34px;border-radius:10px!important;border:0!important;background:#f3f2f5!important;color:#1d2033;font-size:17px;padding:0!important}.aj-tp .aj-ft.on{background:#f6e9ef!important;box-shadow:inset 0 0 0 2px var(--accent,#b0577f)}.aj-tp .aj-btns button.ok{flex:1;width:100%}.aj-shp.pop .aj-btns button.ok{height:36px;font-size:14px!important;border-radius:12px!important;background:var(--accent,#b0577f)!important;color:#fff!important}
.aj-back.aj-bsheet{align-items:flex-end;padding:0}
@media(min-width:700px){.aj-back.aj-bsheet{align-items:center;padding:16px}}
.aj-card.aj-shp{width:min(520px,100%);background:color-mix(in srgb,var(--ink) 4%,var(--card));border:0;border-radius:28px 28px 0 0;padding:10px 16px calc(20px + env(safe-area-inset-bottom));animation:ajShpIn .22s ease-out}
@media(min-width:700px){.aj-card.aj-shp{border-radius:28px}}
@keyframes ajShpIn{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}
.aj-shp .grab{width:40px;height:5px;border-radius:3px;background:color-mix(in srgb,var(--ink) 20%,transparent);margin:0 auto 10px}
.aj-shp .hd{display:flex;align-items:center;margin-bottom:12px}.aj-shp .hd h3{margin:0;font:700 19px system-ui}
html body .aj-shp .hd .x{margin-left:auto;width:34px;height:34px;border-radius:50%;border:0!important;background:color-mix(in srgb,var(--ink) 9%,transparent)!important;color:var(--ink)!important;display:grid;place-items:center;padding:0}
.aj-shp .hd .x svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
.aj-shapes2{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}
html body .aj-shapes2 button{height:66px;border-radius:14px!important;background:var(--card)!important;border:2px solid transparent!important;display:grid;place-items:center;padding:0!important;box-shadow:none!important}
html body .aj-shapes2 button.on{border-color:var(--accent)!important;background:color-mix(in srgb,var(--accent) 7%,var(--card))!important}
.aj-shapes2 svg{width:40px;height:40px}
.aj-shp .sec{background:var(--card);border-radius:16px;padding:12px 14px;margin-bottom:10px;transition:opacity .15s}
.aj-shp .sec .h{font:500 14px system-ui;color:var(--muted);margin-bottom:10px;display:flex;align-items:center}
.aj-shp .sec .h.kh{margin:14px 0 2px}.aj-shp .sec .h.kh b{margin-left:auto;color:var(--ink);font-weight:600}
.aj-shp .sec .aj-row{flex-wrap:wrap;gap:9px!important}
.aj-shp .aj-sw{width:32px!important;height:32px!important}
.aj-shp .aj-none{background:#fff!important;position:relative}.aj-shp .aj-none::after{content:"";position:absolute;left:5px;right:5px;top:50%;height:2px;background:#d0364f;transform:rotate(-45deg)}
.aj-shp input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:28px;background:transparent!important;border:0!important;margin:0;padding:0}
.aj-shp input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--accent) var(--f,30%),color-mix(in srgb,var(--ink) 14%,transparent) var(--f,30%))}
.aj-shp input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:22px;border-radius:11px;background:#fff;margin-top:-8px;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.aj-shp input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--accent) var(--f,30%),#ddd var(--f,30%))}
.aj-shp input[type=range]::-moz-range-thumb{width:28px;height:22px;border-radius:11px;background:#fff;border:0;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.aj-shp .aj-btns{display:flex;gap:10px;margin-top:4px}
html body .aj-shp .aj-btns button{flex:1;height:50px;border-radius:14px!important;font:600 16px system-ui;border:0!important}
html body .aj-shp .aj-btns button:not(.ok){background:color-mix(in srgb,var(--ink) 9%,transparent)!important;color:var(--ink)!important}
.aj-back{position:fixed;inset:0;z-index:100000;background:rgba(60,45,38,.42);display:flex;align-items:center;justify-content:center;padding:16px;-webkit-tap-highlight-color:transparent}
.aj-card{width:min(420px,100%);max-height:92dvh;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:0 20px 50px rgba(60,40,30,.28);padding:16px;color:var(--ink);font:14px/1.4 system-ui,-apple-system,sans-serif}
.aj-card h3{margin:0 0 10px;font-size:15px}
.aj-card p{margin:0 0 12px;color:var(--ink2)}
.aj-card textarea{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;border:1px solid var(--line);border-radius:10px;padding:10px;font:16px/1.35 system-ui,sans-serif;color:#352c27;background:#fff}
.aj-row{display:flex;align-items:center;gap:8px;margin:12px 0 0;flex-wrap:wrap}
.aj-row>span{font-size:12px;color:var(--muted);min-width:52px}
.aj-sw{width:28px;height:28px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px var(--line);padding:0;cursor:pointer}
.aj-sw.on{box-shadow:0 0 0 2px var(--accent)}
.aj-card input[type=color]{width:32px;height:32px;padding:0;border:0;background:none}
.aj-card input[type=range]{flex:1;min-width:120px;accent-color:var(--accent)}
.aj-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}
.aj-btns button,.aj-opt{font:inherit;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:11px;padding:9px 14px;cursor:pointer}
.aj-btns .ok{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
.aj-btns .danger{background:#b5493f;border-color:#b5493f;color:#fff;font-weight:600}
.aj-opt{display:block;width:100%;text-align:left;margin:6px 0}
.aj-shapes{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.aj-shape{border:1px solid var(--line);border-radius:12px;background:#fff;padding:6px;cursor:pointer;aspect-ratio:1}
.aj-shape.on{border-color:var(--accent);box-shadow:0 0 0 2px #8a6a5544}
.aj-shape svg{width:100%;height:100%}
html body .aj-back.aj-back-top{align-items:flex-start!important;padding-top:max(14px,env(safe-area-inset-top))!important}html body .aj-card.aj-txt{padding:12px 14px 14px!important;max-height:calc(100dvh - 28px);overflow:auto}html body .aj-txt .aj-txh{display:flex;align-items:center;gap:8px;margin:0 0 10px}html body .aj-txt .aj-txh h3{flex:1;margin:0!important;font-size:16px!important}html body .aj-txt .aj-txb{display:flex!important;justify-content:flex-end!important;gap:8px!important;margin-top:12px!important}html body .aj-txt .aj-txb button{border:0!important;border-radius:11px!important;padding:8px 14px!important;font:600 15px system-ui!important;height:auto!important;flex:none!important}html body .aj-txt .aj-txb .cx{background:color-mix(in srgb,var(--ink) 8%,transparent)!important;color:var(--ink)!important}html body .aj-txt .aj-txb .ok{background:var(--accent,#b0577f)!important;color:#fff!important}html body .aj-txt textarea{min-height:58px!important;height:64px;padding:8px 10px!important}html body .aj-txt .aj-preview{margin-top:8px!important;min-height:26px!important;padding:6px 10px!important;max-height:60px}html body .aj-txt .aj-row{margin-top:8px!important}.aj-preview{margin-top:10px;padding:8px 10px;border:1px dashed var(--line);border-radius:10px;min-height:34px;overflow:hidden;word-break:break-word}
/* görsel/sticker tutamaçları: yakınlaşmada büyümesin, dokunması kolay olsun */
.studio-object .resize-handle{right:0!important;bottom:0!important;transform:translate(50%,50%) scale(var(--aj-inv,1))!important}
.studio-object .delete-handle{right:0!important;top:0!important;width:30px!important;height:30px!important;font-size:19px!important;transform:translate(50%,-50%) scale(var(--aj-inv,1))!important}
.studio-object .cut-handle{position:absolute;left:0;top:0;width:30px;height:30px;padding:0;border-radius:50%;background:var(--card);color:var(--accent);border:2px solid #a66e87;font-size:15px;line-height:1;display:none;transform:translate(-50%,-50%) scale(var(--aj-inv,1))}
.studio-object.selected .cut-handle{display:block}
.studio-object .edit-handle{position:absolute;left:50%;top:0;width:30px;height:30px;padding:0;border-radius:50%;background:var(--card);color:var(--accent);border:2px solid #a66e87;display:none;place-items:center;transform:translate(-50%,-50%) scale(var(--aj-inv,1));z-index:3}
.studio-object .edit-handle svg{width:15px;height:15px}
.studio-object.selected .edit-handle{display:grid}
.studio-object .rotate-handle{position:absolute;left:50%;bottom:0;width:30px;height:30px;box-sizing:border-box;border-radius:50%;background:var(--card);color:var(--accent);border:2px solid #a66e87;display:none;place-items:center;touch-action:none;}
.studio-object .rotate-handle svg{width:15px;height:15px;pointer-events:none}
.studio-object.selected .rotate-handle{display:grid}
.studio-object.selected .rotate-handle::before{content:'';position:absolute;left:50%;bottom:100%;width:2px;height:22px;background:#a66e87;transform:translateX(-50%);opacity:.6}
.studio-object.selected{outline-offset:calc(3px*var(--aj-inv,1))!important}
/* sticker yapıcı */
html body:has(.aj-sm) #ajNav,html body:has(.aj-ie) #ajNav,html body:has(.aj-sm) #ajZoomBadge,html body:has(.aj-ie) #ajZoomBadge{display:none!important}
.aj-opt:has(.ic){display:flex!important;align-items:center;gap:12px;padding:12px 14px!important}
.aj-opt .ic{width:24px;height:24px;flex:0 0 auto;color:var(--accent)}
.aj-opt span{display:flex;flex-direction:column;gap:2px}
.aj-opt small{color:var(--muted);font-size:12px}
.aj-sm button:has(.ic){display:inline-flex;align-items:center;justify-content:center;gap:6px}
.aj-sm button .ic{width:18px;height:18px;flex:0 0 auto}
.aj-sm .modes button{white-space:nowrap;font-size:13.5px;gap:5px}
.aj-sm.v2 header .hb{width:40px;height:40px;padding:0;display:grid;place-items:center;border-radius:12px}
.aj-sm.v2 header .hb .ic{width:21px;height:21px}
.aj-sm.v2 header .go{display:inline-flex;align-items:center;gap:6px;padding:9px 16px}
.aj-sm.v2 .panel{gap:10px;padding-top:12px}
.aj-sm.v2 .hint{font-size:13px;color:var(--ink2);text-align:center;min-height:18px}
.aj-sm.v2 .tools{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.aj-sm.v2 .tools button{display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:62px;padding:6px 2px!important;border-radius:14px;border:0;background:var(--soft);color:var(--ink);font-size:11.5px;font-weight:500;white-space:nowrap}
.aj-sm.v2 .tools button .ic{width:22px;height:22px}
.aj-sm.v2 .tools button.on{background:var(--accent);color:#fff}
.aj-sm.v2 .tools button.ai{background:linear-gradient(135deg,var(--accent),#c85993)!important;color:#fff!important;font-weight:600}
.aj-sm.v2 .sl{padding:0 4px}
.aj-sm.v2 .foot{display:flex;align-items:center;gap:6px;padding-top:2px;border-top:1px solid var(--line);padding-top:10px}
.aj-sm.v2 .foot .ib{width:40px;height:40px;padding:0;display:grid;place-items:center;border-radius:12px}
.aj-sm.v2 .foot .ib .ic{width:20px;height:20px}
.aj-sm.v2 .foot .sep{flex:1}
.aj-sm.v2 .foot .ol{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink2)}
.aj-sm.v2 .foot .ol input{width:110px;accent-color:var(--accent)}
.aj-sm.v2 canvas{max-height:calc(100dvh - 300px)}
#handBtn,#selectBtn{display:none!important}
.aj-fontrow{flex-direction:column!important;align-items:stretch!important;gap:6px!important}
.aj-swc{background:conic-gradient(#f44,#fd4,#4d6,#4cf,#46f,#c4f,#f44)!important;position:relative}
.aj-swc::after{content:'';position:absolute;inset:5px;border-radius:50%;background:var(--cc,#483641);box-shadow:0 0 0 2px #fff}
#ajCP{z-index:2147483600!important}#ajModal,#ajMenu{z-index:2147483550!important}html body .aj-back{z-index:2147483500}
.aj-fontbtn{flex:1;display:flex;align-items:center;justify-content:space-between;gap:10px;height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;min-width:0}
.aj-fontbtn b{font-size:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aj-fontbtn i{font-style:normal;font-size:22px;color:var(--muted,#8a8195)}
.aj-fontpick{position:absolute;inset:0;z-index:5;background:var(--card);border-radius:inherit;display:flex;flex-direction:column;padding:16px;box-sizing:border-box}
.aj-fontpick .hd{display:flex;align-items:center;gap:8px;margin-bottom:10px}.aj-fontpick .hd h4{margin:0;font-size:17px}
.aj-fontpick .hd button{width:36px;height:36px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:22px;line-height:1;cursor:pointer}
.aj-fontpick .grid{flex:1;overflow-y:auto;overflow-x:hidden;display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start;-webkit-overflow-scrolling:touch}
.aj-fontpick .grid button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:78px;padding:8px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;overflow:hidden}
.aj-fontpick .grid button .aa{font-size:22px;line-height:1.2;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aj-fontpick .grid button small{font-size:12px;color:var(--muted,#8a8195)}
.aj-fontpick .grid button.on{border-color:var(--accent,#b0577f);box-shadow:0 0 0 1.5px var(--accent,#b0577f) inset;background:rgba(176,87,127,.08)}
.aj-fonts{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.aj-fonts::-webkit-scrollbar{display:none}
.aj-fonts button{flex:0 0 auto;height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:17px;white-space:nowrap;cursor:pointer}
.aj-fonts button.on{border-color:var(--accent);background:var(--soft);color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.aj-sm .acts button.ai{background:linear-gradient(135deg,var(--accent),#c85993)!important;color:#fff!important;border-color:transparent!important;font-weight:600}
.aj-sm.busy .stage{animation:ajAiPulse 1.2s ease-in-out infinite}
@keyframes ajAiPulse{50%{opacity:.6}}
.aj-sm{position:fixed;inset:0;z-index:100001;background:var(--panel);display:flex;flex-direction:column;color:var(--ink);font:14px system-ui,-apple-system,sans-serif;touch-action:none}
.aj-sm header{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:var(--panel);border-bottom:1px solid var(--line)}
.aj-sm header b{flex:1;font-size:16px}
.aj-sm .stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:10px;overflow:hidden;position:relative}
.aj-sm .cv{position:relative;max-width:100%;max-height:100%;background-color:#fff;background-image:linear-gradient(45deg,var(--line) 25%,transparent 25%,transparent 75%,var(--line) 75%),linear-gradient(45deg,var(--line) 25%,transparent 25%,transparent 75%,var(--line) 75%);background-size:20px 20px;background-position:0 0,10px 10px;box-shadow:0 4px 18px rgba(60,40,30,.18);touch-action:none}
.aj-sm canvas{display:block;max-width:100%;max-height:calc(100dvh - 330px);width:auto;height:auto;touch-action:none}
.aj-sm .ov{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.aj-sm .ov polyline{fill:rgba(138,106,85,.15);stroke:var(--accent);stroke-width:2;stroke-dasharray:7 5;vector-effect:non-scaling-stroke}
.aj-sm .panel{background:var(--panel);border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
.aj-sm .modes,.aj-sm .acts{display:flex;gap:6px;flex-wrap:wrap}
.aj-sm .modes button{flex:1;min-width:0;padding:8px 4px}
.aj-sm button{font:inherit;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:8px 11px;cursor:pointer}
.aj-sm button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.aj-sm button.go{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
.aj-sm button:disabled{opacity:.4}
.aj-sm .sl{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink2)}
.aj-sm .sl span{min-width:62px}
.aj-sm .sl input[type=range]{flex:1;accent-color:var(--accent)}
.aj-sm .hint{font-size:12px;color:var(--muted);min-height:16px}
.studio-object.locked{pointer-events:none!important}
.book.edit-locked .studio-object.locked{pointer-events:auto!important}
.studio-object .lock-handle{position:absolute;left:0;bottom:0;width:30px;height:30px;padding:0;border-radius:50%;background:var(--card);border:2px solid #a66e87;font-size:14px;line-height:1;display:none;transform:translate(-50%,50%) scale(var(--aj-inv,1))}
.studio-object.selected .lock-handle{display:block}
/* Seçim tutamaçları (A): beyaz yuvarlak düğme, tek renk ikon; kilitliyken dolu renk */
.studio-object .cut-handle,.studio-object .edit-handle,.studio-object .lock-handle,.studio-object .rotate-handle,.studio-object .delete-handle{width:34px!important;height:34px!important;box-sizing:border-box!important;padding:0!important;border:0!important;border-radius:50%!important;background:var(--card)!important;color:var(--ink)!important;box-shadow:0 2px 10px rgba(0,0,0,.18),0 0 0 1px rgba(0,0,0,.06)!important;place-items:center!important;font-size:0!important;line-height:0!important;-webkit-tap-highlight-color:transparent}
.studio-object.selected .cut-handle,.studio-object.selected .edit-handle,.studio-object.selected .lock-handle,.studio-object.selected .rotate-handle,.studio-object.selected .delete-handle{display:grid!important}
.studio-object .cut-handle svg,.studio-object .edit-handle svg,.studio-object .lock-handle svg,.studio-object .rotate-handle svg,.studio-object .delete-handle svg{width:18px!important;height:18px!important;display:block!important;margin:0!important;pointer-events:none}
.studio-object .delete-handle{color:#d0384d!important}
.studio-object .lock-handle.on{background:var(--accent,#b0577f)!important;color:#fff!important;box-shadow:0 2px 10px rgba(176,87,127,.45)!important}
.studio-object .rotate-handle{transform:translate(-50%,125%) scale(var(--aj-inv,1))!important;transform-origin:50% 0!important;cursor:grab}
.studio-object.selected .rotate-handle::before{display:none!important}
.studio-object .resize-handle{width:24px!important;height:24px!important;background:var(--card)!important;border:3px solid var(--accent,#b0577f)!important;box-shadow:0 2px 8px rgba(0,0,0,.18)!important}
.studio-object.selected{outline:none!important}.studio-object.selected::after,.book.edit-locked .studio-object.locked::after{content:'';position:absolute;inset:calc(-4px*var(--aj-inv,1));border:calc(1.5px*var(--aj-inv,1)) dashed var(--accent,#b0577f);border-radius:calc(3px*var(--aj-inv,1));pointer-events:none;box-sizing:border-box}.book.edit-locked .studio-object.locked:not(.selected)::after{border-color:rgba(176,87,127,.45)}.studio-object.selected::after,.book.edit-locked .studio-object.locked::after{z-index:0}.studio-object .cut-handle,.studio-object .edit-handle,.studio-object .lock-handle,.studio-object .rotate-handle,.studio-object .delete-handle{z-index:3!important}.studio-object .side-handle{z-index:2!important}
.studio-object .side-handle{position:absolute;display:none;box-sizing:border-box;background:var(--card);border:2.5px solid var(--accent,#b0577f);border-radius:8px;box-shadow:0 1px 5px rgba(0,0,0,.2);touch-action:none;}
.studio-object.selected .side-handle{display:block}
.studio-object .side-handle::before{content:'';position:absolute;inset:-8px}
.studio-object .resize-handle{z-index:4!important}
.studio-object .side-handle{z-index:1}
.studio-object .side-b{left:50%;bottom:0;width:30px;height:12px;transform:translate(-50%,50%) scale(var(--aj-inv,1));cursor:ns-resize}
.studio-object .side-r{right:0;top:50%;width:12px;height:30px;transform:translate(50%,-50%) scale(var(--aj-inv,1));cursor:ew-resize}
.studio-object[data-type=text] .rotate-handle{top:0!important;bottom:auto!important;transform:translate(-50%,-125%) scale(var(--aj-inv,1))!important;transform-origin:50% 100%!important}
.bottombar .aj-mini.lockon{background:var(--accent);border-color:var(--accent);color:#fff}
/* kalem uçları */
.pop-tips{display:flex;gap:6px;flex:1;justify-content:flex-end}
.pop-tips button{width:38px;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--card);padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center}
.pop-tips button.on{border-color:var(--accent);background:#f1e8de}
.pop-tips svg{width:22px;height:22px;fill:var(--ink)}
/* kement */
.aj-lasso{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6}
.aj-lasso polyline{fill:rgba(138,106,85,.08);stroke:var(--accent);stroke-width:1.8;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
.aj-sel{position:absolute;z-index:7;border:1.6px dashed var(--accent);background:rgba(138,106,85,.07);touch-action:none;cursor:move}
.aj-sel-h{position:absolute;right:0;bottom:0;width:22px;height:22px;background:var(--accent);border:2px solid #fff;border-radius:50%;transform:translate(50%,50%) scale(var(--aj-inv,1));cursor:nwse-resize;touch-action:none}
.aj-sel-bar{position:absolute;left:50%;top:0;transform:translate(-50%,calc(-100% - 6px)) scale(var(--aj-inv,1));transform-origin:50% 100%;display:flex;gap:2px;background:var(--card);border:1px solid var(--line);border-radius:11px;padding:3px;box-shadow:0 6px 18px rgba(60,40,30,.2);white-space:nowrap}
.aj-sel-bar.below{top:100%;transform:translate(-50%,6px) scale(var(--aj-inv,1));transform-origin:50% 0}
.aj-sel-bar button{border:0;background:none;border-radius:8px;padding:6px 9px;font:13px system-ui,sans-serif;color:var(--ink);cursor:pointer}
.aj-sel-bar button:active{background:#f1e8de}
/* bağlantılar */
.aj-link-layer{position:absolute;inset:0;pointer-events:none;z-index:3}
.aj-link{position:absolute;border-radius:6px;transition:background .25s}
.aj-link.flash{background:rgba(190,100,140,.28)}
/* sayfa listesi */
.aj-pages{position:fixed;inset:0;z-index:90000;background:var(--panel);display:flex;flex-direction:column;color:var(--ink);font:14px system-ui,sans-serif}
.aj-pages header{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;border-bottom:1px solid var(--line);background:var(--panel)}
.aj-pages header b{flex:1;font-size:16px}
.aj-chip{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:6px 12px;font:inherit;color:var(--ink);cursor:pointer}
.aj-chip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.aj-grid{flex:1;overflow:auto;padding:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:12px;align-content:start;-webkit-overflow-scrolling:touch}
.aj-cell{position:relative;cursor:pointer;text-align:center;font-size:12px;color:var(--ink2)}
.aj-pages .aj-cell{content-visibility:auto;contain-intrinsic-size:auto 220px}
.aj-cell .th{display:block;width:100%;aspect-ratio:800/1280;background:#fff;border:1px solid var(--line);border-radius:6px;box-shadow:0 2px 8px rgba(60,40,30,.08);overflow:hidden}
.aj-cell canvas{width:100%;height:100%;display:block}
.aj-cell.cur .th{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
.aj-cell .star{position:absolute;top:2px;right:2px;width:30px;height:30px;border:0;border-radius:50%;background:rgba(255,253,249,.88);font-size:17px;line-height:30px;color:#c9b8a6;cursor:pointer;padding:0}
.aj-cell .star.on{color:#e0a21b}
.aj-cell .penmark{position:absolute;left:4px;top:3px;font-size:12px}
.aj-empty{grid-column:1/-1;text-align:center;color:var(--muted);padding:40px 0}
.bottombar .aj-mini{padding:6px 10px;font-size:14px;line-height:1}
.bottombar .aj-mini.on{color:#e0a21b}
.pagecount{cursor:pointer}
`;
  document.head.appendChild(css);

  /* ------------------------------------------------------------- pencereler */
  const PALETTE = ['#483641', '#d34d58', '#ef8a2d', '#e8c230', '#4fa57a', '#4e8bc1', '#7a4bb0', '#ffffff'];
  function modal(build) {
    return new Promise(resolve => {
      const back = el('div', 'aj-back'), card = el('div', 'aj-card');
      back.appendChild(card);
      const close = v => { document.removeEventListener('keydown', onKey, true); back.remove(); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
      document.addEventListener('keydown', onKey, true);
      back.addEventListener('pointerdown', e => { if (e.target === back) close(null); });
      document.body.appendChild(back);
      build(card, close);
    });
  }
  // küçük pencere: alttan açılır, üst kısmından aşağı çekince kapanır (kütüphane pencereleriyle aynı görünüm)
  function dsheet(card, cancel) {
    card.classList.add('ds'); if (card.parentNode) card.parentNode.classList.add('aj-bsheet', 'aj-dsb');
    card.appendChild(el('span', 'dgrab'));
    let y0 = null, dy = 0;
    card.addEventListener('pointerdown', e => { if (e.target.closest('button,input,textarea,select') || e.clientY - card.getBoundingClientRect().top > 56) return; y0 = e.clientY; dy = 0; card.style.transition = 'none'; try { card.setPointerCapture(e.pointerId); } catch (_) {} });
    card.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); card.style.transform = `translateY(${dy}px)`; });
    const up = () => { if (y0 == null) return; y0 = null; card.style.transition = 'transform .18s'; if (dy > 90) cancel(); else card.style.transform = ''; };
    card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
  }
  const dsst = document.createElement('style');
  dsst.textContent = `
  html body .aj-back.aj-dsb{align-items:flex-end;padding:0;background:rgba(20,22,30,.42)}
  html body .aj-card.ds{position:relative;width:100%;max-width:560px;max-height:calc(100dvh - 44px - env(safe-area-inset-top,0px));border:0;border-radius:26px 26px 0 0;padding:26px 18px calc(20px + env(safe-area-inset-bottom,0px));background:color-mix(in srgb,var(--ink,#222) 2.5%,var(--panel,#fff));color:var(--ink,#222);box-shadow:0 -10px 40px rgba(0,0,0,.2);animation:ajDsUp .26s cubic-bezier(.2,.8,.2,1);box-sizing:border-box;font-family:Inter,system-ui,-apple-system,sans-serif}
  html[data-theme=dark] body .aj-card.ds{background:var(--panel)}
  @keyframes ajDsUp{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}
  @media (min-width:700px) and (min-height:600px){html body .aj-back.aj-dsb{align-items:center;padding:16px}html body .aj-card.ds{max-width:440px;border-radius:26px;padding-bottom:20px}}
  .aj-card.ds .dgrab{position:absolute;left:50%;top:8px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:var(--ink,#222);opacity:.18}
  html body .aj-card.ds h3{margin:0 0 14px;text-align:center;font:700 19px/1.3 Inter,system-ui,sans-serif;color:var(--ink,#222)}
  html body .aj-card.ds .dtx{margin:0 6px 16px;text-align:center;color:var(--muted,#7d8790);font:500 15px/1.45 Inter,system-ui,sans-serif}
  .aj-card.ds .dinp{display:flex;align-items:center;background:var(--panel,#fff);border-radius:16px;box-shadow:inset 0 0 0 2px var(--accent);padding:0 8px 0 16px;margin-bottom:14px}
  html[data-theme=dark] .aj-card.ds .dinp{background:color-mix(in srgb,var(--ink) 7%,var(--panel))}
  html body .aj-card.ds .dinp input{flex:1;min-width:0;height:54px;margin:0;padding:0;border:0;background:transparent;font:600 17px Inter,system-ui,sans-serif;color:var(--ink,#222);outline:0}
  html body .aj-card.ds .dclr,html body .aj-card.ds .dclr:active{flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:color-mix(in srgb,var(--ink,#222) 14%,transparent)!important;color:var(--ink,#222)!important}
  .aj-card.ds .dclr svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}
  .aj-card.ds .dbtns{display:flex;gap:10px;margin-top:4px}.aj-card.ds .dbtns.col{flex-direction:column}
  html body .aj-card.ds .dbtns button{flex:1;height:52px;border:0;border-radius:16px;font:700 16.5px Inter,system-ui,sans-serif;cursor:pointer;padding:0}
  html body .aj-card.ds .dbtns.col button{flex:0 0 52px}
  html body .aj-back .aj-card.ds .dbtns button.sec,html body .aj-back .aj-card.ds .dbtns button.sec:active{background:color-mix(in srgb,var(--ink,#222) 8%,transparent)!important;color:var(--ink,#222)!important;border-color:transparent!important}
  html body .aj-back .aj-card.ds .dbtns button.pri,html body .aj-back .aj-card.ds .dbtns button.pri:active{background:var(--accent)!important;color:#fff!important;border-color:transparent!important}
  html body .aj-back .aj-card.ds .dbtns button.danger,html body .aj-back .aj-card.ds .dbtns button.danger:active{background:#d93b4a!important;color:#fff!important;border-color:transparent!important}
  html body .aj-card.ds .dbtns button:active{filter:brightness(.93)}
  .aj-card.ds.dc{text-align:center}
  .aj-card.ds .dic{width:58px;height:58px;margin:0 auto 12px;border-radius:50%;background:#fde3e3;color:#c8343f;display:grid;place-items:center}
  html[data-theme=dark] .aj-card.ds .dic{background:rgba(217,59,74,.18);color:#ff8a94}
  .aj-card.ds .dic svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
  .aj-card.ds.dc h3{margin-bottom:8px}
  html body .aj-card.ds .aj-opt{border-radius:16px}
  `;
  document.head.appendChild(dsst);
  function swatches(selected, onPick, allowCustom) {
    const wrap = el('div', 'aj-row'); wrap.style.margin = '0';
    const btns = [];
    const set = c => { btns.forEach(b => b.classList.toggle('on', b.dataset.c.toLowerCase() === String(c).toLowerCase())); onPick(c); };
    PALETTE.forEach(c => { const b = el('button', 'aj-sw'); b.type = 'button'; b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', c); b.addEventListener('click', () => set(c)); btns.push(b); wrap.appendChild(b); });
    if (allowCustom !== false) {
      // Özel renk: kalemlerdeki gibi uygulamanın kendi renk seçicisi (iOS'un yerleşik seçicisi açılmaz)
      let cur = /^#[0-9a-f]{6}$/i.test(selected) ? selected : '#483641';
      const i = el('button', 'aj-sw aj-swc'); i.type = 'button'; i.title = 'Özel renk'; i.setAttribute('aria-label', 'Özel renk');
      const paint = () => { i.style.setProperty('--cc', cur); };
      i.addEventListener('click', async () => {
        const f = window.ajandaPickColor; if (!f) return;
        const c = await f(cur); if (!c) return;
        cur = c; paint(); btns.forEach(b => b.classList.remove('on')); i.classList.add('on'); onPick(c);
      });
      if (!PALETTE.some(c => c.toLowerCase() === String(selected).toLowerCase()) && /^#[0-9a-f]{6}$/i.test(selected)) i.classList.add('on');
      paint(); wrap.appendChild(i);
    }
    btns.forEach(b => b.classList.toggle('on', b.dataset.c.toLowerCase() === String(selected).toLowerCase()));
    return wrap;
  }
  /* yazı tipleri (Google Fonts; ilk kullanımda iner, sonra önbellekte) */
  const FONTS = [
    { k: 'default', n: 'Varsayılan', f: '', w: 600 },
    { k: 'caveat', n: 'El yazısı', f: "'Caveat', cursive", w: 600 },
    { k: 'dancing', n: 'Kaligrafi', f: "'Dancing Script', cursive", w: 600 },
    { k: 'patrick', n: 'Defter', f: "'Patrick Hand', cursive", w: 400 },
    { k: 'amatic', n: 'İnce başlık', f: "'Amatic SC', cursive", w: 700 },
    { k: 'pacifico', n: 'Retro', f: "'Pacifico', cursive", w: 400 },
    { k: 'playfair', n: 'Zarif', f: "'Playfair Display', serif", w: 600 },
    { k: 'comfortaa', n: 'Yuvarlak', f: "'Comfortaa', sans-serif", w: 600 },
    { k: 'courier', n: 'Daktilo', f: "'Courier Prime', monospace", w: 700 }
  ];
  (function loadFonts() {
    if (document.getElementById('ajFonts')) return;
    const G = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Dancing+Script:wght@600&family=Patrick+Hand&family=Amatic+SC:wght@700&family=Pacifico&family=Playfair+Display:wght@600&family=Comfortaa:wght@600&family=Courier+Prime:wght@700&display=swap';
    const l = document.createElement('link'); l.id = 'ajFonts'; l.rel = 'stylesheet';
    // APK: yazı tipleri uygulamanın içinde (fonts/), internet gerekmez. Bulunamazsa Google'dan yüklenir.
    const C = window.Capacitor, app = !!(C && C.isNativePlatform && C.isNativePlatform());
    l.href = app ? 'fonts/fonts.css' : G;
    if (app) l.onerror = () => { l.onerror = null; l.href = G; };
    document.head.appendChild(l);
  })();
  window.ajandaFonts = { list: FONTS, get: k => FONTS.find(x => x.k === k) || FONTS[0] };

  /* Metin ekle: şekil ekle gibi düğmenin altından açılan kompakt kutu. Önizleme yazı alanının kendisidir. */
  function textPop(o) {
    return modal((card, close) => {
      let S0 = {}; try { S0 = JSON.parse(localStorage.getItem('ajanda-text-last') || '{}'); } catch (_) {}
      let color = S0.color || o.color || '#483641', size = S0.size || o.size || 22, font = S0.font || o.font || 'default';
      card.parentNode.classList.add('aj-anch'); card.classList.add('aj-shp', 'pop', 'aj-tp');
      const ta = el('textarea'); ta.value = o.value || ''; ta.placeholder = 'Yazını buraya yaz…'; ta.rows = 2; card.appendChild(ta);
      const upd = () => { const F = window.ajandaFonts.get(font); ta.style.color = color === '#ffffff' ? '#483641' : color; ta.style.fontFamily = F.f || ''; ta.style.fontWeight = F.w; ta.style.fontSize = Math.max(15, Math.min(size, 26)) + 'px'; };
      // yazı tipi: yatay kaydırılan küçük kartlar (her biri kendi yazı tipiyle)
      const fs = el('div', 'sec'); fs.appendChild(el('div', 'h', 'Yazı tipi'));
      const fr = el('div', 'aj-row aj-fts'); const fbs = [];
      FONTS.forEach(F => { const b = el('button', 'aj-ft', 'Aa'); b.type = 'button'; b.dataset.k = F.k; b.title = F.n; b.setAttribute('aria-label', F.n); b.style.fontFamily = F.f || ''; b.style.fontWeight = F.w; b.onclick = () => { font = F.k; fbs.forEach(x => x.classList.toggle('on', x.dataset.k === font)); upd(); }; fbs.push(b); fr.appendChild(b); });
      fbs.forEach(x => x.classList.toggle('on', x.dataset.k === font));
      fs.appendChild(fr); card.appendChild(fs);
      const cs = el('div', 'sec'); cs.appendChild(el('div', 'h', 'Renk')); cs.appendChild(swatches(color, c => { color = c; upd(); })); card.appendChild(cs);
      const kh = el('div', 'h kh'); kh.innerHTML = '<span>Boyut</span><b></b>'; cs.appendChild(kh);
      const rg = el('input'); rg.type = 'range'; rg.min = 12; rg.max = 72; rg.value = size;
      const syncR = () => { kh.querySelector('b').textContent = size; rg.style.setProperty('--f', ((size - 12) / 60 * 100) + '%'); };
      rg.addEventListener('input', () => { size = Number(rg.value); syncR(); upd(); }); cs.appendChild(rg); syncR();
      const b = el('div', 'aj-btns'); const c2 = el('button', 'ok', o.okText || 'Ekle'); c2.type = 'button';
      c2.onclick = () => { try { localStorage.setItem('ajanda-text-last', JSON.stringify({ color, size, font })); } catch (_) {} close({ text: ta.value.trim() ? ta.value : '', color, size, font }); };
      b.appendChild(c2); card.appendChild(b); upd();
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) c2.click(); });
      const anch = o.anchor, r = anch.getBoundingClientRect(), W = Math.min(286, innerWidth - 16);
      const left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2));
      card.style.width = W + 'px'; card.style.left = left + 'px'; card.style.top = (r.bottom + 12) + 'px';
      card.style.setProperty('--c', Math.max(18, Math.min(W - 30, r.left + r.width / 2 - left - 7)) + 'px');
      card.style.maxHeight = (innerHeight - r.bottom - 24) + 'px';
      setTimeout(() => { try { ta.focus(); } catch (_) {} }, 30);
    });
  }
  const dialogs = {
    text(o = {}) {
      if (o.anchor && o.anchor.getBoundingClientRect && o.anchor.getBoundingClientRect().width) return textPop(o);
      return modal((card, close) => {
        let color = o.color || '#483641', size = o.size || 22, font = o.font || 'default';
        // Klavye açılınca düğmeler görünür kalsın: İptal/Ekle başlık satırında, pencere ekranın üstünde ve kompakt.
        card.classList.add('aj-txt'); if (card.parentElement) card.parentElement.classList.add('aj-back-top');
        const hdr = el('div', 'aj-txh'); card.appendChild(hdr);
        const ta = el('textarea'); ta.value = o.value || ''; ta.placeholder = 'Yazını buraya yaz…'; ta.rows = 2; card.appendChild(ta);
        const prev = el('div', 'aj-preview'); card.appendChild(prev);
        const upd = () => { const F = window.ajandaFonts.get(font); prev.textContent = ta.value || 'Önizleme'; prev.style.color = color; prev.style.fontWeight = F.w; prev.style.fontFamily = F.f || ''; prev.style.fontSize = Math.min(size, 28) + 'px'; };
        ta.addEventListener('input', upd);
        const rf = el('div', 'aj-row aj-fontrow'); rf.appendChild(el('span', null, 'Yazı tipi'));
        // Yazı tipi: tek düğme → ayrı seçim ekranı (yatay kaydırma yok, pencere kaymaz).
        const fb = el('button', 'aj-fontbtn'); fb.type = 'button';
        const syncFb = () => { const F = window.ajandaFonts.get(font); fb.innerHTML = '<b></b><i>›</i>'; fb.firstChild.textContent = F.n; fb.firstChild.style.fontFamily = F.f || ''; fb.firstChild.style.fontWeight = F.w; };
        fb.onclick = () => {
          card.style.position = 'relative';
          const pk = el('div', 'aj-fontpick');
          pk.style.cssText = 'inset:auto;left:0;right:0;top:' + card.scrollTop + 'px;height:' + card.clientHeight + 'px';
          const hd = el('div', 'hd'); const back = el('button', null, '‹'); back.type = 'button'; back.setAttribute('aria-label', 'Geri'); hd.append(back, el('h4', null, 'Yazı tipi seç')); pk.appendChild(hd);
          const grid = el('div', 'grid');
          FONTS.forEach(F => {
            const b = el('button', F.k === font ? 'on' : ''); b.type = 'button';
            const sm = el('span', 'aa', (ta.value.trim() || 'Aa Bb Çç').slice(0, 18)); sm.style.fontFamily = F.f || ''; sm.style.fontWeight = F.w;
            b.append(sm, el('small', null, F.n));
            b.onclick = () => { font = F.k; syncFb(); upd(); pk.remove(); };
            grid.appendChild(b);
          });
          pk.appendChild(grid); back.onclick = () => pk.remove(); card.appendChild(pk);
        };
        syncFb(); rf.appendChild(fb); card.appendChild(rf);
        const r1 = el('div', 'aj-row'); r1.appendChild(el('span', null, 'Renk')); r1.appendChild(swatches(color, c => { color = c; upd(); })); card.appendChild(r1);
        const r2 = el('div', 'aj-row'); r2.appendChild(el('span', null, 'Boyut'));
        const rg = el('input'); rg.type = 'range'; rg.min = 12; rg.max = 72; rg.value = size; rg.addEventListener('input', () => { size = Number(rg.value); upd(); });
        r2.appendChild(rg); card.appendChild(r2);
        const c1 = el('button', 'cx', 'Vazgeç'), c2 = el('button', 'ok', o.okText || 'Tamam');
        c1.type = c2.type = 'button'; c1.onclick = () => close(null); c2.onclick = () => close({ text: ta.value.trim() ? ta.value : '', color, size, font });
        hdr.append(el('h3', null, o.title || 'Metin'));
        const bb = el('div', 'aj-btns aj-txb'); bb.append(c1, c2); card.appendChild(bb); upd();
        ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) c2.click(); });
        setTimeout(() => { try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_) {} }, 30);
      });
    },
    shape(o = {}) {
      const defs = {
        circle: 'M50 7 A43 43 0 1 1 49.99 7 Z', square: 'M14 7 H86 Q93 7 93 14 V86 Q93 93 86 93 H14 Q7 93 7 86 V14 Q7 7 14 7Z',
        triangle: 'M50 8 L93 90 L7 90 Z', diamond: 'M50 6 L94 50 L50 94 L6 50 Z',
        star: 'M50 6 L61.8 36.5 L94.5 38.2 L69 58.7 L77.6 90.3 L50 72.4 L22.4 90.3 L31 58.7 L5.5 38.2 L38.2 36.5 Z',
        heart: 'M50 88 C20 66 8 48 8 32 C8 18 19 9 31 9 C40 9 47 14 50 21 C53 14 60 9 69 9 C81 9 92 18 92 32 C92 48 80 66 50 88 Z',
        arrow: 'M8 38 H58 V16 L94 50 L58 84 V62 H8 Z', line: 'M12 88 L88 12'
      };
      const NAMES = { circle: 'Daire', square: 'Kare', triangle: 'Üçgen', diamond: 'Eşkenar dörtgen', star: 'Yıldız', heart: 'Kalp', arrow: 'Ok', line: 'Çizgi' };
      return modal((card, close) => {
        let S0 = {}; try { S0 = JSON.parse(localStorage.getItem('ajanda-shape-last') || '{}'); } catch (_) {}
        let shape = S0.shape || 'circle', fill = S0.fill || '#f3d8df', stroke = S0.stroke || o.stroke || '#a66e87', sw = S0.sw || 4;
        const anch = o.anchor && o.anchor.getBoundingClientRect ? o.anchor : null;
        card.parentNode.classList.add(anch ? 'aj-anch' : 'aj-bsheet'); card.classList.add('aj-shp'); if (anch) card.classList.add('pop');
        if (!anch) { const hd = el('div', 'hd'); hd.appendChild(el('h3', null, 'Şekil ekle')); const xb = el('button', 'x', '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'); xb.type = 'button'; xb.setAttribute('aria-label', 'Kapat'); xb.onclick = () => close(null); hd.appendChild(xb); card.append(el('div', 'grab'), hd); }
        const grid = el('div', 'aj-shapes2'), cells = [];
        const paint = () => cells.forEach(c => { c.classList.toggle('on', c.dataset.s === shape); const p = c.querySelector('path'); p.setAttribute('fill', c.dataset.s === 'line' ? 'none' : fill); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', Math.max(3, sw * 1.4)); });
        Object.entries(defs).forEach(([k, d]) => {
          const b = el('button', null, `<svg viewBox="-6 -6 112 112"><path d="${d}" stroke-linejoin="round" stroke-linecap="round"/></svg>`);
          b.type = 'button'; b.dataset.s = k; b.setAttribute('aria-label', NAMES[k]); b.onclick = () => { shape = k; paint(); fillSec.style.opacity = k === 'line' ? '.4' : ''; fillSec.style.pointerEvents = k === 'line' ? 'none' : ''; }; cells.push(b); grid.appendChild(b);
        });
        card.appendChild(grid);
        const FILLS = ['#f3d8df', '#fbe3b8', '#d8ecd2', '#cfe3f3', '#e3d6f0', '#ffffff', '#fff3a8'];
        const fillSec = el('div', 'sec'); fillSec.appendChild(el('div', 'h', 'Dolgu'));
        const w1 = el('div', 'aj-row'); w1.style.margin = '0'; const fbs = [];
        const markF = () => fbs.forEach(b => b.classList.toggle('on', b.dataset.c === fill));
        FILLS.forEach(c => { const b = el('button', 'aj-sw'); b.type = 'button'; b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', c); b.onclick = () => { fill = c; markF(); paint(); }; fbs.push(b); w1.appendChild(b); });
        const none = el('button', 'aj-sw aj-none'); none.type = 'button'; none.dataset.c = 'none'; none.setAttribute('aria-label', 'Dolgusuz'); none.onclick = () => { fill = 'none'; markF(); paint(); }; fbs.push(none); w1.appendChild(none);
        const cu = el('button', 'aj-sw aj-swc'); cu.type = 'button'; cu.setAttribute('aria-label', 'Özel dolgu rengi'); cu.style.setProperty('--cc', /^#/.test(fill) ? fill : '#f3d8df');
        cu.onclick = async () => { const f = window.ajandaPickColor; if (!f) return; const c = await f(/^#/.test(fill) ? fill : '#f3d8df'); if (!c) return; fill = c; cu.style.setProperty('--cc', c); markF(); cu.classList.add('on'); paint(); };
        w1.appendChild(cu); fillSec.appendChild(w1); card.appendChild(fillSec); markF();
        const stSec = el('div', 'sec'); stSec.appendChild(el('div', 'h', 'Çizgi'));
        stSec.appendChild(swatches(stroke, c => { stroke = c; paint(); }));
        const kh = el('div', 'h kh'); kh.innerHTML = '<span>Kalınlık</span><b></b>'; stSec.appendChild(kh);
        const rg = el('input'); rg.type = 'range'; rg.min = 1; rg.max = 12; rg.step = 1; rg.value = sw;
        const syncR = () => { kh.querySelector('b').textContent = sw; rg.style.setProperty('--f', ((sw - 1) / 11 * 100) + '%'); };
        rg.addEventListener('input', () => { sw = Number(rg.value); syncR(); paint(); }); stSec.appendChild(rg); card.appendChild(stSec); syncR();
        const b = el('div', 'aj-btns'); const c1 = el('button', null, 'Vazgeç'), c2 = el('button', 'ok', 'Ekle');
        c1.type = c2.type = 'button'; c1.onclick = () => close(null);
        c2.onclick = () => { const r = { shape, fill: shape === 'line' ? 'none' : fill, stroke, sw }; try { localStorage.setItem('ajanda-shape-last', JSON.stringify({ shape, fill, stroke, sw })); } catch (_) {} close(r); };
        b.append(c1, c2); card.appendChild(b); paint();
        if (shape === 'line') { fillSec.style.opacity = '.4'; fillSec.style.pointerEvents = 'none'; }
        if (anch) {
          c1.remove();
          const r = anch.getBoundingClientRect(), W = Math.min(286, innerWidth - 16);
          const left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2));
          card.style.width = W + 'px'; card.style.left = left + 'px'; card.style.top = (r.bottom + 12) + 'px';
          card.style.setProperty('--c', Math.max(18, Math.min(W - 30, r.left + r.width / 2 - left - 7)) + 'px');
          card.style.maxHeight = (innerHeight - r.bottom - 24) + 'px';
        }
      });
    },
    confirm(o = {}) {
      return modal((card, close) => {
        dsheet(card, () => close(false)); if (o.danger) card.classList.add('dc');
        if (o.danger) card.appendChild(el('div', 'dic', '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>'));
        card.appendChild(el('h3', null, o.title || 'Emin misin?'));
        if (o.message) card.appendChild(el('p', 'dtx', o.message));
        const b = el('div', 'dbtns' + (o.danger ? ' col' : '')); const c1 = el('button', 'sec', 'Vazgeç'), c2 = el('button', o.danger ? 'danger' : 'pri', o.okText || 'Tamam');
        c1.type = c2.type = 'button'; c1.onclick = () => close(false); c2.onclick = () => close(true);
        if (o.info) b.append(c2); else if (o.danger) b.append(c2, c1); else b.append(c1, c2); card.appendChild(b);
      }).then(v => !!v);
    },
    choice(o = {}) {
      return modal((card, close) => {
        dsheet(card, () => close(null));
        card.appendChild(el('h3', null, o.title || 'Seç'));
        if (o.message) card.appendChild(el('p', 'dtx', o.message));
        (o.options || []).forEach(op => { const b = el('button', 'aj-opt'); b.type = 'button'; if (op.icon) { b.innerHTML = op.icon; const t = el('span'); t.textContent = op.label; b.appendChild(t); if (op.sub) { const u = el('small'); u.textContent = op.sub; t.appendChild(u); } } else b.textContent = op.label; b.onclick = () => close(op.value); card.appendChild(b); });
        const b = el('div', 'dbtns'); const c1 = el('button', 'sec', 'Vazgeç'); c1.type = 'button'; c1.onclick = () => close(null); b.appendChild(c1); card.appendChild(b);
      });
    }
  };
  // Tarayıcının gri alert/prompt/confirm pencereleri yerine uygulamanın kendi pencereleri
  dialogs.ask = (o = {}) => modal((card, close) => {
    dsheet(card, () => close(null));
    card.appendChild(el('h3', null, o.title || ''));
    if (o.message) card.appendChild(el('p', 'dtx', o.message));
    const wrap = el('div', 'dinp'), inp = el('input', 'aj-ask-in'); inp.type = o.type || 'text'; inp.value = o.value != null ? String(o.value) : ''; if (o.placeholder) inp.placeholder = o.placeholder; inp.autocomplete = 'off';
    if (o.min != null) inp.min = o.min; if (o.max != null) inp.max = o.max;
    const clr = el('button', 'dclr', '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>'); clr.type = 'button'; clr.setAttribute('aria-label', 'Temizle');
    const sync = () => clr.style.visibility = inp.value ? '' : 'hidden'; inp.addEventListener('input', sync); clr.onclick = () => { inp.value = ''; sync(); inp.focus(); };
    wrap.append(inp, clr); card.appendChild(wrap); sync();
    const b = el('div', 'dbtns'); const c1 = el('button', 'sec', 'Vazgeç'), c2 = el('button', 'pri', o.okText || 'Tamam');
    c1.type = c2.type = 'button'; c1.onclick = () => close(null); c2.onclick = () => close(inp.value);
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); close(inp.value); } });
    b.append(c1, c2); card.appendChild(b); setTimeout(() => { try { inp.focus(); inp.select(); } catch (_) {} }, 60);
  });
  dialogs.info = (o = {}) => dialogs.confirm({ ...o, okText: o.okText || 'Tamam', info: true });
  window.ajandaDialogs = dialogs;
  window.ajandaAsk = o => dialogs.ask(o);
  window.ajandaConfirm = o => dialogs.confirm(o);
  window.ajandaInfo = (title, message) => dialogs.info({ title, message });

  /* "Sayfayı temizle": sayfa numarası sormak yerine sol/sağ/iki sayfa seçtirir; geri alınabilir. */
  const oldClear = $('clearBtn');
  const clearBtn = oldClear ? oldClear.cloneNode(true) : null;   // app.js'in eski (prompt'lu) dinleyicisini bırakmak için kopya
  if (oldClear) oldClear.replaceWith(clearBtn);
  if (clearBtn) clearBtn.addEventListener('click', async e => {
    e.preventDefault();
    if (!pdf) return;
    const nums = [0, 1].filter(i => !pages[i].hidden && current + i <= pdf.numPages).map(i => current + i);
    let targets;
    if (nums.length === 1) targets = nums;
    else {
      const v = await dialogs.choice({ title: 'Hangi sayfanın notları silinsin?', options: [{ label: 'Sol sayfa (' + nums[0] + ')', value: [nums[0]] }, { label: 'Sağ sayfa (' + nums[1] + ')', value: [nums[1]] }, { label: 'İki sayfa birden', value: nums }] });
      if (!v) return; targets = v;
    }
    const total = targets.reduce((a, n) => a + (strokes[n] ? strokes[n].length : 0), 0);
    if (!total) { await dialogs.confirm({ title: 'Silinecek not yok', message: 'Bu sayfada el yazısı bulunmuyor.', okText: 'Tamam' }); return; }
    if (!(await dialogs.confirm({ title: 'Notlar silinsin mi?', message: 'Sayfa ' + targets.join(' ve ') + ' üzerindeki el yazısı silinecek. Geri al düğmesiyle döndürebilirsin.', okText: 'Sil', danger: true }))) return;
    const saved = targets.map(n => [n, strokes[n] ? strokes[n].slice() : []]);
    const apply = list => { saved.forEach(([n, arr]) => { strokes[n] = list ? [] : arr.slice(); redrawHistoryPage(n); }); save(); clearSel(); };
    apply(true);
    if (window.studioPushHist) window.studioPushHist({ t: 'fn', undo: () => apply(false), redo: () => apply(true) });
  });

  /* Kalem uç seçimi kaldırıldı: tüm kalemler yuvarlak uçla yazar (eski çizgiler olduğu gibi kalır). */
  window.penTipFor = () => 'round';
  window.ajandaPressure = false;

  /* --------------------------------------------------------------- bağlantılar */
  let linkVersion = 0;
  const linkEls = [];
  function clearLinks() { document.querySelectorAll('.aj-link-layer').forEach(n => n.remove()); linkEls.length = 0; }
  async function buildLinks() {
    const v = ++linkVersion; clearLinks();
    if (!pdf) return;
    for (let i = 0; i < 2; i++) {
      if (pages[i].hidden) continue;
      const number = current + i; if (number > pdf.numPages) continue;
      let page, annots;
      try { page = await pdf.getPage(number); annots = await page.getAnnotations({ intent: 'display' }); } catch (_) { continue; }
      if (v !== linkVersion) return;
      const vp = page.getViewport({ scale: 1 }), fr = pageFit[i], size = pageSize(i);
      if (!fr || !fr.w) continue;
      const layer = el('div', 'aj-link-layer'); pages[i].appendChild(layer);
      // Çok bağlantılı sayfalar (aylık takvim gibi): gün kutuları atlanır, küçük düğmeler/sekmeler kalır.
      const many = annots.filter(a => a.subtype === 'Link').length >= 25;
      for (const a of annots) {
        if (a.subtype !== 'Link' || !a.rect) continue;
        if (!(a.url || a.unsafeUrl || a.dest || a.action)) continue;
        const r = vp.convertToViewportRectangle(a.rect);
        const x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]), w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
        // Takvimdeki büyük gün kutuları gibi geniş bağlantılar atlanır: üzerine yazarken/dokunurken sayfa değişmez. Küçük düğmeler ve sekmeler çalışır.
        if ((w / vp.width) * (h / vp.height) > (many ? 0.0045 : 0.012)) continue;
        const d = el('div', 'aj-link');
        d.style.left = ((fr.x + x0 / vp.width * fr.w) / size.width * 100) + '%';
        d.style.top = ((fr.y + y0 / vp.height * fr.h) / size.height * 100) + '%';
        d.style.width = (w / vp.width * fr.w / size.width * 100) + '%';
        d.style.height = (h / vp.height * fr.h / size.height * 100) + '%';
        d._annot = a; layer.appendChild(d); linkEls.push(d);
      }
    }
  }
  async function resolveLink(a) {
    const url = a.url || a.unsafeUrl;
    if (url) return { type: 'url', url };
    if (a.action) {
      const m = { NextPage: current + 2, PrevPage: current - 2, FirstPage: 1, LastPage: pdf.numPages }[a.action];
      if (m) return { type: 'page', number: m };
    }
    let d = a.dest;
    if (typeof d === 'string') d = await pdf.getDestination(d);
    if (Array.isArray(d)) {
      const ref = d[0];
      const idx = (ref && typeof ref === 'object') ? await pdf.getPageIndex(ref) : ref;
      if (Number.isInteger(idx)) return { type: 'page', number: idx + 1 };
    }
    return null;
  }
  window.ajandaGoTo = n => goToPage(n);
  async function goToPage(n) {
    if (!pdf || turning) return;
    n = clamp(Math.round(n), 1, pdf.numPages);
    const target = (typeof ajNC === 'function' && ajNC()) ? (n % 2 ? n : n - 1) : (n === 1 ? 1 : (n % 2 === 0 ? n : n - 1));
    if (target === current) return;
    if (zoom > 1.01) resetZoom();
    if (target === nextNumber() && window.animatePageTurn) await animatePageTurn('next');
    else if (target === previousNumber() && window.animatePageTurn) await animatePageTurn('prev');
    else { resetZoom(); current = target; await spread(); }
  }
  window.ajandaGoToPage = goToPage;
  async function activateLink(d) {
    // ajanda: dokununca dolan alanlar (kutucuk, yüz, kalp). Bunlarda vurgu kutusu gösterilmez: sayfa zaten hemen değişir,
    // kutu ise yuvarlak simgelerin üstünde kayan bir gölge gibi görünüp "oynama" hissi veriyordu.
    if (d._annot && d._annot.ajT) { if (window.ajandaPlanner) window.ajandaPlanner.tap(d._annot.ajT, d); return; }
    d.classList.add('flash'); setTimeout(() => d.classList.remove('flash'), 320);
    let t; try { t = await resolveLink(d._annot); } catch (e) { console.warn(e); }
    if (!t) return;
    if (t.type === 'page') goToPage(t.number);
    else if (t.type === 'url') {
      if (/^(https?:|mailto:|tel:)/i.test(t.url)) { const w = window.open(t.url, '_blank', 'noopener'); if (!w) location.href = t.url; }
    }
  }
  let tapStart = null;
  book.addEventListener('pointerdown', e => {
    if (tapStart && tapStart.id !== e.pointerId) tapStart.cancel = true;           // ikinci parmak: dokunma değil
    else tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType, z: zoom, px: panX, py: panY, cancel: false };
  }, true);
  const tapEnd = e => {
    const s = tapStart; if (!s || s.id !== e.pointerId) return;
    tapStart = null;
    if (e.type === 'pointercancel' || s.cancel || turning || active) return;
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12 || performance.now() - s.t > 700) return;
    if (s.z !== zoom || s.px !== panX || s.py !== panY) return;
    if (s.type !== 'touch' && tool === 'select') return;          // kement çizimi bağlantıya basmış sayılmaz
    if (s.type === 'pen' && tool !== 'hand') return;
    if (e.target.closest && e.target.closest('.studio-object,.aj-sel')) return;
    let best = null, bestArea = Infinity;
    for (const d of linkEls) {
      const r = d.getBoundingClientRect();
      if (e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4) {
        const area = r.width * r.height; if (area < bestArea) { best = d; bestArea = area; }
      }
    }
    if (best) activateLink(best);
  };
  book.addEventListener('pointerup', tapEnd, true);
  book.addEventListener('pointercancel', tapEnd, true);

  book.style.setProperty('--aj-inv', '1');

  /* ------------------------------------------------------------------ kement */
  let sel = null, lassoState = null, selRaf = 0;
  const lassoSvg = [null, null];
  function svgFor(i) {
    if (lassoSvg[i] && lassoSvg[i].isConnected) return lassoSvg[i];
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'aj-lasso'); s.setAttribute('viewBox', '0 0 1 1'); s.setAttribute('preserveAspectRatio', 'none');
    s.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'polyline'));
    pages[i].appendChild(s); lassoSvg[i] = s; return s;
  }
  function inPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function bboxOf(list, objs) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const st of list) for (const p of st.points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    for (const it of (objs || [])) { x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x + it.w); y1 = Math.max(y1, it.y + it.h); }
    return { x0, y0, x1, y1 };
  }
  // Seçimdeki nesneler (sticker, metin, şekil): studio.js'in canlı kayıtları
  const selObjs = () => (sel && sel.objIds.length && window.studioObjsGet) ? window.studioObjsGet(sel.number, sel.objIds) : [];
  const objSnap = objs => objs.map(it => ({ it, x: it.x, y: it.y, w: it.w, h: it.h, fs: it.fontSize }));
  const objRestore = snap => snap.forEach(s => { s.it.x = s.x; s.it.y = s.y; s.it.w = s.w; s.it.h = s.h; if (s.fs != null) s.it.fontSize = s.fs; });
  const snapshot = list => list.map(st => ({ st, w: st.width, pts: st.points.map(p => ({ ...p })) }));
  const restore = snap => snap.forEach(s => { s.st.width = s.w; s.st.points = s.pts.map(p => ({ ...p })); window.ajandaStrokeTouched && window.ajandaStrokeTouched(s.st); });
  function clearSel() {
    if (sel && sel.box) sel.box.remove();
    sel = null;
    lassoSvg.forEach(s => { if (s) s.firstChild.setAttribute('points', ''); });
  }
  function layoutSel() {
    if (!sel) return;
    const b = bboxOf(sel.list, selObjs()), pad = .012;
    const x0 = clamp(b.x0 - pad, 0, 1), y0 = clamp(b.y0 - pad, 0, 1), x1 = clamp(b.x1 + pad, 0, 1), y1 = clamp(b.y1 + pad, 0, 1);
    const s = sel.box.style;
    s.left = x0 * 100 + '%'; s.top = y0 * 100 + '%'; s.width = (x1 - x0) * 100 + '%'; s.height = (y1 - y0) * 100 + '%';
    sel.bar.classList.toggle('below', y0 < .09);
    sel.bb = b;
  }
  const redrawSel = () => { if (selRaf) return; selRaf = requestAnimationFrame(() => { selRaf = 0; if (sel) drawInk(sel.index, sel.number); }); };
  function pushFn(undoFn, redoFn) { if (window.studioPushHist) window.studioPushHist({ t: 'fn', undo: undoFn, redo: redoFn }); }
  function makeSel(index, number, list, objIds) {
    clearSel();
    const box = el('div', 'aj-sel'), bar = el('div', 'aj-sel-bar'), handle = el('div', 'aj-sel-h');
    const mk = (label, title, fn) => { const b = el('button', null, label); b.type = 'button'; b.title = title; b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); bar.appendChild(b); };
    objIds = objIds || [];
    const strokeOnly = !objIds.length;
    if (list.length) mk('🗑', 'Sil', () => deleteSel());
    if (strokeOnly) mk('⧉', 'Çoğalt', () => duplicateSel());
    // Sayfalar arası kement: seçim (yazı + nesneler) olduğu gibi başka sayfaya taşınır, aynı yerde durur
    mk('◀', 'Önceki sayfaya taşı', () => moveSelTo(sel.number - 1));
    mk('▶', 'Sonraki sayfaya taşı', () => moveSelTo(sel.number + 1));
    mk('⇢', 'Sayfaya taşı…', () => askMoveSel());
    mk('✕', 'Seçimi bırak', () => clearSel());
    box.append(bar, handle); pages[index].appendChild(box);
    sel = { index, number, list, objIds, box, bar, handle }; layoutSel();
    bindSel();
  }
  function deleteSel() {
    if (!sel) return;
    const { number, list } = sel, arr = strokes[number] || [];
    const idx = list.map(st => arr.indexOf(st));
    const removed = list.map((st, k) => ({ st, at: idx[k] })).filter(r => r.at >= 0).sort((a, b) => a.at - b.at);
    const doDel = () => { strokes[number] = (strokes[number] || []).filter(s => !list.includes(s)); redrawHistoryPage(number); save(); clearSel(); };
    const doRestore = () => { const a = strokes[number] || (strokes[number] = []); removed.forEach(r => a.splice(Math.min(r.at, a.length), 0, r.st)); redrawHistoryPage(number); save(); clearSel(); };
    doDel(); pushFn(doRestore, doDel);
  }
  function duplicateSel() {
    if (!sel) return;
    const { index, number, list } = sel, off = .025;
    const copies = list.map(st => ({ ...st, points: st.points.map(p => ({ ...p, x: clamp(p.x + off, 0, 1), y: clamp(p.y + off, 0, 1) })) }));
    const add = () => { (strokes[number] || (strokes[number] = [])).push(...copies); redrawHistoryPage(number); save(); };
    const rem = () => { strokes[number] = (strokes[number] || []).filter(s => !copies.includes(s)); redrawHistoryPage(number); save(); clearSel(); };
    add(); pushFn(rem, add); makeSel(index, number, copies);
  }
  const toastE = t => { try { if (window.ajandaToast) window.ajandaToast(t); } catch (_) {} };
  async function askMoveSel() {
    if (!sel) return;
    const N = (pdf && pdf.numPages) || 1, from = sel.number;
    const q = 'Seçim hangi sayfaya taşınsın? (1–' + N + ')';
    const raw = window.ajandaAsk ? await window.ajandaAsk({ title: 'Sayfaya taşı', message: q, type: 'number', min: 1, max: N, value: String(Math.min(N, from + 1)), okText: 'Taşı' }) : prompt(q, String(Math.min(N, from + 1)));
    const v = parseInt(raw, 10);
    if (!v || !sel || sel.number !== from) return;
    moveSelTo(v);
  }
  function moveSelTo(target) {
    if (!sel) return;
    const N = (pdf && pdf.numPages) || 1, { number, list, objIds } = sel;
    if (!(target >= 1 && target <= N) || target === number) { if (target < 1 || target > N) toastE('Bu yönde sayfa yok'); return; }
    const at = list.map(st => (strokes[number] || []).indexOf(st));
    const move = (a, b, back) => {
      strokes[a] = (strokes[a] || []).filter(s => !list.includes(s));
      if (back) { const arr = (strokes[b] || []).slice(); list.map((st, k) => ({ st, i: at[k] })).sort((p, q) => p.i - q.i).forEach(r => arr.splice(r.i < 0 ? arr.length : Math.min(r.i, arr.length), 0, r.st)); strokes[b] = arr; }
      else strokes[b] = (strokes[b] || []).concat(list);
      if (objIds.length && window.studioMoveObjs) window.studioMoveObjs(a, b, objIds);
      redrawHistoryPage(a); redrawHistoryPage(b); save();
    };
    const go = () => { clearSel(); move(number, target, false); };
    const back = () => { clearSel(); move(target, number, true); };
    go(); pushFn(back, go);
    toastE((list.length + objIds.length) + ' öğe ' + target + '. sayfaya taşındı');
    // hedef sayfa açıksa seçim orada sürer (bir sonraki sayfaya da taşınabilsin)
    const ti = target - current;
    if (ti >= 0 && ti < 2 && pages[ti] && !pages[ti].hidden) makeSel(ti, target, list, objIds);
  }
  function bindSel() {
    const { box, handle } = sel;
    let drag = null;
    const begin = (kind, e) => {
      e.preventDefault(); e.stopPropagation();
      const r = pages[sel.index].getBoundingClientRect();
      drag = { kind, id: e.pointerId, x: e.clientX, y: e.clientY, r, before: snapshot(sel.list), objBefore: objSnap(selObjs()), bb: { ...sel.bb } };
      try { (kind === 'move' ? box : handle).setPointerCapture(e.pointerId); } catch (_) {}
    };
    box.addEventListener('pointerdown', e => { if (e.target === box) begin('move', e); });
    handle.addEventListener('pointerdown', e => begin('scale', e));
    const move = e => {
      if (!drag || drag.id !== e.pointerId || !sel) return;
      e.preventDefault();
      const b = drag.bb, before = drag.before;
      if (drag.kind === 'move') {
        const dx = clamp((e.clientX - drag.x) / drag.r.width, -b.x0, 1 - b.x1), dy = clamp((e.clientY - drag.y) / drag.r.height, -b.y0, 1 - b.y1);
        before.forEach(s => s.st.points.forEach((p, k) => { p.x = s.pts[k].x + dx; p.y = s.pts[k].y + dy; }));
        drag.objBefore.forEach(s => { s.it.x = s.x + dx; s.it.y = s.y + dy; });
      } else {
        const px = (e.clientX - drag.r.left) / drag.r.width, py = (e.clientY - drag.r.top) / drag.r.height;
        const vx = b.x1 - b.x0, vy = b.y1 - b.y0, len2 = Math.max(1e-6, vx * vx + vy * vy);
        let k = ((px - b.x0) * vx + (py - b.y0) * vy) / len2;
        const kmax = Math.min(vx > 1e-4 ? (1 - b.x0) / vx : 99, vy > 1e-4 ? (1 - b.y0) / vy : 99);
        k = clamp(k, .15, Math.min(8, kmax));
        before.forEach(s => { s.st.width = s.w * k; s.st.points.forEach((p, i) => { p.x = b.x0 + (s.pts[i].x - b.x0) * k; p.y = b.y0 + (s.pts[i].y - b.y0) * k; }); });
        drag.objBefore.forEach(s => { s.it.x = b.x0 + (s.x - b.x0) * k; s.it.y = b.y0 + (s.y - b.y0) * k; s.it.w = s.w * k; s.it.h = s.h * k; if (s.fs != null) s.it.fontSize = s.fs * k; });
      }
      if (drag.objBefore.length && window.studioObjsChanged) window.studioObjsChanged(false);
      // noktalar yerinde değişti: önbellekler (kayıt, görüntü, kutu, günlük) bunu görsün
      if (window.ajandaStrokeTouched) window.ajandaStrokeTouched(before.map(s => s.st));
      layoutSel(); redrawSel();
    };
    const end = e => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag; drag = null;
      if (!sel) return;
      const after = snapshot(sel.list), number = sel.number, list = sel.list, objAfter = objSnap(d.objBefore.map(s => s.it));
      const changed = after.some((s, i) => s.w !== d.before[i].w || s.pts.some((p, k) => p.x !== d.before[i].pts[k].x || p.y !== d.before[i].pts[k].y))
        || objAfter.some((s, i) => s.x !== d.objBefore[i].x || s.y !== d.objBefore[i].y || s.w !== d.objBefore[i].w);
      if (!changed) return;
      if (objAfter.length && window.studioObjsChanged) window.studioObjsChanged(true);
      const apply = (snap, osnap) => { restore(snap); objRestore(osnap); if (osnap.length && window.studioObjsChanged) window.studioObjsChanged(true); redrawHistoryPage(number); save(); if (sel && sel.list === list) { layoutSel(); } };
      save(); pushFn(() => { clearSel(); apply(d.before, d.objBefore); }, () => { clearSel(); apply(after, objAfter); });
    };
    [box, handle].forEach(n => { n.addEventListener('pointermove', move); n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end); });
  }
  inkC.forEach((c, index) => {
    c.addEventListener('pointerdown', e => {
      // Kalemi olmayan cihazlarda (iPhone) kement parmakla çizilir.
      if (tool !== 'select' || (e.pointerType === 'touch' && window.__ajPenSeen) || !pdf || turning || pages[index].hidden) return;
      e.preventDefault(); e.stopPropagation();
      clearSel();
      lassoState = { id: e.pointerId, index, pts: [] };
      const r = pages[index].getBoundingClientRect();
      lassoState.r = r; add(e);
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      function add(ev) { lassoState.pts.push({ x: clamp((ev.clientX - lassoState.r.left) / lassoState.r.width, 0, 1), y: clamp((ev.clientY - lassoState.r.top) / lassoState.r.height, 0, 1) }); }
    });
    c.addEventListener('pointermove', e => {
      if (!lassoState || lassoState.id !== e.pointerId || lassoState.index !== index) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) lassoState.pts.push({ x: clamp((ev.clientX - lassoState.r.left) / lassoState.r.width, 0, 1), y: clamp((ev.clientY - lassoState.r.top) / lassoState.r.height, 0, 1) });
      svgFor(index).firstChild.setAttribute('points', lassoState.pts.map(p => p.x.toFixed(4) + ',' + p.y.toFixed(4)).join(' '));
    });
    const finish = e => {
      if (!lassoState || lassoState.id !== e.pointerId || lassoState.index !== index) return;
      const L = lassoState; lassoState = null;
      svgFor(index).firstChild.setAttribute('points', '');
      if (e.type === 'pointercancel' || L.pts.length < 6) return;
      const number = current + index, found = [];
      for (const st of (strokes[number] || [])) {
        if (st.erase || !st.points.length) continue;
        const step = Math.max(1, Math.floor(st.points.length / 40));
        let n = 0, inside = 0;
        for (let k = 0; k < st.points.length; k += step) { n++; if (inPoly(st.points[k].x, st.points[k].y, L.pts)) inside++; }
        if (inside / n >= .5) found.push(st);
      }
      const inside = (x, y) => inPoly(x, y, L.pts);
      const objIds = window.studioObjsInPoly ? window.studioObjsInPoly(number, inside, book.classList.contains('edit-locked')) : [];
      if (found.length || objIds.length) makeSel(index, number, found, objIds);
    };
    c.addEventListener('pointerup', finish); c.addEventListener('pointercancel', finish);
  });
  const selBtn = $('selectBtn');
  if (selBtn) {
    selBtn.disabled = false; selBtn.title = 'Kement: çizgileri çevreleyerek seç';
    selBtn.addEventListener('click', () => setToolMode(tool === 'select' ? 'pen' : 'select'));
  }
  const baseSetToolMode = window.setToolMode;
  window.setToolMode = function (mode) { baseSetToolMode(mode); if (mode !== 'select') clearSel(); };
  // Seçim kutusundaki düğmeler yakınlaşmada büyümesin.
  new MutationObserver(() => book.style.setProperty('--aj-inv', String(1 / Math.max(1, zoom)))).observe(book, { attributes: true, attributeFilter: ['style'] });

  /* ---------------------------------------------------- sayfa listesi / yer imleri */
  let marks = new Set(JSONget('ajanda-bookmarks-v1', []));
  const saveMarks = () => JSONset('ajanda-bookmarks-v1', [...marks].sort((a, b) => a - b));
  /* ===== Parmakla uzun basma: hızlı menü (app.js uzun basmayı algılar) ===== */
  {
    const st = document.createElement('style');
    st.textContent = `.aj-pmenu{position:fixed;z-index:100004;min-width:210px;padding:6px;border-radius:16px;background:var(--panel,#fff);color:var(--ink,#1d2033);box-shadow:0 12px 36px rgba(20,22,50,.22),0 0 0 1px rgba(0,0,0,.05);font:500 15px system-ui;animation:ajPm .14s ease-out}
    @keyframes ajPm{from{opacity:0;transform:scale(.94)}}
    .aj-pmenu button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:transparent;color:inherit;font:inherit;padding:10px 12px;border-radius:11px;cursor:pointer;text-align:left}
    .aj-pmenu button:active{background:rgba(120,110,160,.14)}
    .aj-pmenu hr{border:0;border-top:1px solid rgba(0,0,0,.08);margin:4px 6px}
    .aj-pmenu .ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;flex:0 0 auto}
    .aj-pmenu svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
    .aj-pdot{position:fixed;z-index:100003;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--accent,#5b4be0);box-shadow:0 0 0 6px color-mix(in srgb,var(--accent,#5b4be0) 25%,transparent);pointer-events:none}`;
    document.head.appendChild(st);
    const IC = {
      paste: ['#fdebd3', '#a5620c', '<rect x="6" y="4.5" width="12" height="16" rx="2.5"/><path d="M9.5 4.5V3.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v.7M9.5 10h5M9.5 13.5h5"/>'],
      text: ['#fbe7bf', '#8a5a10', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'],
      photo: ['#d9e5f6', '#2f4f86', '<rect x="3.5" y="4" width="17" height="16" rx="4"/><circle cx="15.3" cy="9.2" r="1.7"/><path d="M3.8 17.2l5.4-5.4 4.2 4.2 2.2-2.2 4.9 4.9"/>'],
      sticker: ['#f6d7e2', '#8a2a52', '<path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6"/><path d="M20 13l-7 7"/><path d="M20 13h-4a3 3 0 0 0-3 3v4"/>'],
      mark: ['#fff1c2', '#a77a00', '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>']
    };
    const toast = t => { try { if (window.ajandaToast) return window.ajandaToast(t); } catch (_) {} };
    let menu = null, dot = null;
    const closePM = () => { if (menu) menu.remove(); if (dot) dot.remove(); menu = dot = null; document.removeEventListener('pointerdown', outside, true); };
    const outside = e => { if (menu && !menu.contains(e.target)) { if (e.pointerType !== 'pen') { e.stopPropagation(); e.preventDefault(); } closePM(); } };   // kalem dokunuşu yutulmaz: menü kapanır, yazı başlar
    const click = id => { const b = $(id); if (b) b.click(); return !!b; };
    async function paste() {
      try {
        if (navigator.clipboard && navigator.clipboard.read) {
          const items = await navigator.clipboard.read();
          for (const it of items) { const t = it.types.find(x => x.startsWith('image/')); if (t && window.studioPhotos) { const bl = await it.getType(t); await window.studioPhotos.add([new File([bl], 'pano.' + (t.split('/')[1] || 'png'), { type: t })], true); return; } }
          for (const it of items) if (it.types.includes('text/plain')) { const tx = (await (await it.getType('text/plain')).text()).trim(); if (tx && window.studioAddText) { await window.studioAddText(tx.slice(0, 2000)); return; } }
        } else if (navigator.clipboard && navigator.clipboard.readText) {
          const tx = (await navigator.clipboard.readText()).trim(); if (tx && window.studioAddText) { await window.studioAddText(tx.slice(0, 2000)); return; }
        }
        window.__ajDropAt = null; toast('Panoda yapıştırılacak bir şey yok');
      } catch (_) { window.__ajDropAt = null; toast('Panoya erişilemedi'); }
    }
    window.ajandaTouchMenu = (x, y) => {
      closePM();
      if (typeof pdf === 'undefined' || !pdf) return;
      let i = -1, r = null;
      pages.forEach((p, k) => { if (i >= 0 || p.hidden) return; const q = p.getBoundingClientRect(); if (x >= q.left && x <= q.right && y >= q.top && y <= q.bottom) { i = k; r = q; } });
      if (i < 0) return;
      const n = current + i, drop = { n, x: (x - r.left) / r.width, y: (y - r.top) / r.height };
      const marked = marks.has(n);
      const items = [['paste', 'Yapıştır', () => paste()], ['text', 'Metin ekle', () => click('textAddBtn')], ['photo', 'Fotoğraf ekle', () => click('stickerUploadBtn')], ['sticker', 'Sticker ekle', () => click('ajStickerBtn')], '-',
        ['mark', marked ? 'İşareti kaldır' : 'Sayfayı işaretle', () => { marked ? marks.delete(n) : marks.add(n); saveMarks(); syncStar(); toast(marked ? n + '. sayfanın işareti kaldırıldı' : n + '. sayfa işaretlendi'); }, true]];
      menu = el('div', 'aj-pmenu');
      for (const it of items) {
        if (it === '-') { menu.appendChild(el('hr')); continue; }
        const [k, label, fn, noDrop] = it, b = el('button', '', `<span class="ic" style="background:${IC[k][0]};color:${IC[k][1]}"><svg viewBox="0 0 24 24">${IC[k][2]}</svg></span>${label}`);
        b.type = 'button';
        b.onclick = e => { e.stopPropagation(); closePM(); window.__ajDropAt = noDrop ? null : { ...drop, t: Date.now() }; fn(); };
        menu.appendChild(b);
      }
      dot = el('div', 'aj-pdot'); dot.style.left = x + 'px'; dot.style.top = y + 'px'; document.body.appendChild(dot);
      document.body.appendChild(menu);
      const mw = menu.offsetWidth, mh = menu.offsetHeight;
      let mx = x + 14, my = y - mh / 2;
      if (mx + mw > innerWidth - 8) mx = x - mw - 14;
      mx = Math.max(8, Math.min(innerWidth - mw - 8, mx)); my = Math.max(8, Math.min(innerHeight - mh - 8, my));
      menu.style.left = mx + 'px'; menu.style.top = my + 'px'; menu.style.transformOrigin = (mx < x ? 'right' : 'left') + ' center';
      setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    };
    window.addEventListener('keydown', e => { if (e.key === 'Escape') closePM(); });
  }
  const bottom = document.querySelector('.bottombar'), label = $('spreadLabel');
  let starBtn = null, gridBtn = null;
  const spreadNumbers = () => [0, 1].filter(i => !pages[i].hidden && pdf && current + i <= pdf.numPages).map(i => current + i);
  function syncStar() {
    if (!starBtn) return;
    const on = spreadNumbers().some(n => marks.has(n));
    starBtn.textContent = on ? '★' : '☆'; starBtn.classList.toggle('on', on);
    starBtn.title = on ? 'Yer imini kaldır' : 'Yer imi ekle';
  }
  if (bottom && label) {
    gridBtn = el('button', 'aj-mini', '▦'); gridBtn.type = 'button'; gridBtn.title = 'Sayfalar'; gridBtn.setAttribute('aria-label', 'Sayfalar');
    starBtn = el('button', 'aj-mini', '☆'); starBtn.type = 'button'; starBtn.setAttribute('aria-label', 'Yer imi');
    label.insertAdjacentElement('afterend', starBtn); bottom.insertBefore(gridBtn, $('prevBtn'));
    const lockBtn = el('button', 'aj-mini', '🔒'); lockBtn.type = 'button'; lockBtn.title = 'Kilitli nesneleri düzenle';
    lockBtn.setAttribute('aria-label', 'Kilitli nesneleri düzenle');
    starBtn.insertAdjacentElement('afterend', lockBtn);
    lockBtn.addEventListener('click', () => {
      const on = book.classList.toggle('edit-locked'); lockBtn.classList.toggle('lockon', on); lockBtn.textContent = on ? '🔓' : '🔒';
      if (window.ajandaHDChange) window.ajandaHDChange();
    });
    starBtn.addEventListener('click', () => {
      const nums = spreadNumbers(), on = nums.some(n => marks.has(n));
      nums.forEach(n => on ? marks.delete(n) : marks.add(n)); saveMarks(); syncStar();
    });
    gridBtn.addEventListener('click', openGrid); label.addEventListener('click', openGrid);
  }
  let gridDoc = null, gridEl = null, thumbQueue = [], thumbBusy = false, io = null, filterMarks = false;
  async function pumpThumbs() {
    if (thumbBusy) return; thumbBusy = true;
    while (thumbQueue.length) {
      const job = thumbQueue.shift();
      if (job.doc !== pdf || !job.cell.isConnected) continue;
      try {
        const page = await pdf.getPage(job.n), v0 = page.getViewport({ scale: 1 });
        const w = Math.round(190 * Math.min(2, window.devicePixelRatio || 1)), sc = w / v0.width, vp = page.getViewport({ scale: sc });
        const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        const sig = thumbSig(job.n);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        if (window.ajandaReleasePdfPage) window.ajandaReleasePdfPage(page, job.n);
        // sayfadaki yazı ve nesneler de küçük resme işlenir (dışa aktarmadaki yerleşimle aynı)
        try {
          const S = pageSize(0);
          if (S.width > 0 && S.height > 0) {
            const fit = Math.min(S.width / v0.width, S.height / v0.height), fw = v0.width * fit, fx = (S.width - fw) / 2, fy = (S.height - v0.height * fit) / 2, k = c.width / fw;
            const x = c.getContext('2d'); x.save(); x.translate(-fx * k, -fy * k); x.scale(k, k);
            if (window.studioPaintObjects && window.studioPageSig && window.studioPageSig(job.n)) { if (window.studioPrepare) await window.studioPrepare([job.n]); window.studioPaintObjects(x, job.n, S.width, S.height, null); }
            const st = (strokes[job.n] || []).filter(s => s && !s.cut);
            if (st.length) paintStrokes(x, st, S.width, S.height);
            x.restore();
          }
        } catch (_) {}
        job.cell._sig = sig;
        job.cell.querySelector('.th').replaceChildren(c);
      } catch (_) {}
    }
    thumbBusy = false;
  }
  function thumbSig(n) { let a = ''; try { a = window.studioPageSig ? window.studioPageSig(n) : ''; } catch (_) {} const st = strokes[n] || []; return st.length + ':' + (st.length ? (st[st.length - 1].points || []).length : 0) + ':' + a.length + ':' + a.slice(-40); }
  function buildGrid() {
    gridDoc = pdf; const grid = gridEl.querySelector('.aj-grid'); grid.replaceChildren();
    io && io.disconnect();
    io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { io.unobserve(en.target); thumbQueue.push({ doc: pdf, n: Number(en.target.dataset.n), cell: en.target }); pumpThumbs(); } }), { root: grid, rootMargin: '300px' });
    for (let n = 1; n <= pdf.numPages; n++) {
      const cell = el('div', 'aj-cell'); cell.dataset.n = n;
      cell.innerHTML = '<span class="th"></span><span class="penmark"></span><button class="star" type="button">★</button><button class="pgm" type="button" aria-label="Sayfa işlemleri">⋯</button>' + '<div>' + n + '</div>';
      cell.querySelector('.pgm').addEventListener('click', e => { e.stopPropagation(); if (window.ajandaPageMenu) window.ajandaPageMenu(n, e.currentTarget); });
      cell.querySelector('.th').addEventListener('click', () => { closeGrid(); goToPage(n); });
      cell.querySelector('.star').addEventListener('click', e => { e.stopPropagation(); marks.has(n) ? marks.delete(n) : marks.add(n); saveMarks(); refreshGrid(); syncStar(); });
      grid.appendChild(cell); io.observe(cell);
    }
  }
  function refreshGrid() {
    if (!gridEl) return;
    const cur = new Set(spreadNumbers());
    let shown = 0, stale = false;
    gridEl.querySelectorAll('.aj-cell').forEach(c => {
      const n = Number(c.dataset.n), m = marks.has(n);
      c.hidden = filterMarks && !m; if (!c.hidden) shown++;
      c.classList.toggle('cur', cur.has(n));
      c.querySelector('.star').classList.toggle('on', m);
      c.querySelector('.penmark').textContent = (strokes[n] && strokes[n].length) ? '✎' : '';
      // içeriği değişmiş sayfanın küçük resmi yenilenir
      if (c._sig != null && c._sig !== thumbSig(n)) { c._sig = null; thumbQueue.push({ doc: pdf, n, cell: c }); stale = true; }
    });
    if (stale) pumpThumbs();
    gridEl.querySelectorAll('.aj-empty').forEach(n => n.remove());
    if (!shown) gridEl.querySelector('.aj-grid').appendChild(el('div', 'aj-empty', 'Henüz yer imi yok. Sayfadaki ★ ile ekleyebilirsin.'));
    gridEl.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('on', (b.dataset.f === 'marks') === filterMarks));
  }
  function closeGrid() { if (gridEl) gridEl.hidden = true; }
  function openGrid() {
    if (!pdf) return;
    if (!gridEl) {
      gridEl = el('div', 'aj-pages');
      gridEl.innerHTML = '<header><b>Sayfalar</b><button class="aj-chip on" data-f="all" type="button">Tümü</button><button class="aj-chip" data-f="marks" type="button">★ Yer imleri</button><button class="aj-chip" data-close type="button" aria-label="Kapat">✕</button></header><div class="aj-grid"></div>';
      document.body.appendChild(gridEl);
      gridEl.querySelector('[data-close]').addEventListener('click', closeGrid);
      gridEl.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filterMarks = b.dataset.f === 'marks'; refreshGrid(); }));
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && gridEl && !gridEl.hidden) closeGrid(); });
    }
    if (window.ajandaGridEnhance) window.ajandaGridEnhance(gridEl);
    if (gridDoc !== pdf) buildGrid();
    gridEl.hidden = false; refreshGrid();
    const cur = gridEl.querySelector('.aj-cell.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
  }

  /* ------------------------------------------------------------ sayfa değişince */
  let relayTimer = 0;
  function onSpread() { clearSel(); buildLinks(); syncStar(); if (gridEl && !gridEl.hidden) refreshGrid(); }
  if (label) new MutationObserver(() => { clearTimeout(relayTimer); relayTimer = setTimeout(onSpread, 30); }).observe(label, { childList: true, characterData: true, subtree: true });
  window.addEventListener('resize', () => { clearTimeout(relayTimer); relayTimer = setTimeout(buildLinks, 400); });
  // panel açıkken yazınca/sticker ekleyince küçük resim kısa süre sonra güncellenir
  let thumbRefT = 0;
  const thumbRef = () => { clearTimeout(thumbRefT); thumbRefT = setTimeout(() => { if (gridEl && !gridEl.hidden && gridEl.offsetParent) refreshGrid(); }, 900); };
  document.addEventListener('pointerup', thumbRef, true);
  document.addEventListener('ajanda-objects-changed', thumbRef);
  if (pdf) onSpread();
})();

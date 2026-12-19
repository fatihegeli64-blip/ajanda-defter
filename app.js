/* AJANDA DEFTER 2027 - Notein araçları, akıcı kalem, kontrollü zoom ve sayfa geçişi */
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));
const STORAGE_KEY = "ajanda-ink-v1";
// Bellek: fotoğraf gereken boyuta küçültülerek açılır. Image.decode() ile açılan tam boyutlu görüntü (48 MP fotoğrafta ~230 MB)
// kullanıldıktan sonra da tarayıcının önbelleğinde kalıyordu; createImageBitmap ile açılan kopya hemen bırakılabilir (close).
// Dönüş: en uzun kenarı en fazla max olan ImageBitmap (açılamazsa null; çağıran eski yöntemle dener). Yön (EXIF) korunur.
window.ajandaDecodeScaled=async(blob,max)=>{
  if(!blob||typeof createImageBitmap!=="function")return null;
  try{
    const u=URL.createObjectURL(blob);let W=0,H=0;
    try{const im=new Image();await new Promise((r,j)=>{im.onload=r;im.onerror=j;im.src=u;});W=im.naturalWidth;H=im.naturalHeight;}finally{URL.revokeObjectURL(u);}
    if(!W||!H)return null;
    const k=Math.min(1,max/Math.max(W,H));
    return await createImageBitmap(blob,k<1?{resizeWidth:Math.max(1,Math.round(W*k)),resizeHeight:Math.max(1,Math.round(H*k)),resizeQuality:"high"}:{});
  }catch(_){return null;}
};
const MAX_ZOOM = 10;
const MIN_ZOOM = 0.75;
const MAX_DPR = 2.5;
          // kutular biraz fazla örneklenir; yakınlaştırmada kenarlar keskin kalır
const TILE_FROM_ZOOM = 1.12;      // bu yakınlaştırmadan sonra görünen bölge ayrıca keskin çizilir
const INK_PIXEL_BUDGET = 10e6;   // tek bir el yazısı tuvali için en fazla piksel (bellek koruması)
/* Çökme koruması (güvenli kip): yakınlaşmış (keskin katmanlı) oturum sürerken işaret bırakılır; uygulama gizlenince/uzaklaşınca
   silinir. Açılışta işaret duruyorsa önceki oturum yakınlaşmışken beklenmedik biçimde kapanmıştır (WebView çizim sürecinin ya da
   uygulamanın bellek yüzünden kapatılması en olası neden). Bu oturumda bellek kullanımı düşürülür: keskin katman cihaz oranı 1,
   ortak görüntü bütçesi %60, sayfa görüntüsü piksel sınırı düşük, deneysel karo motoru kapalı. Görüntü biraz yumuşar, veri etkilenmez.
   ?guvenli=1 ile elle açılabilir. Yalnızca bu oturum için geçerlidir. */
const AJ_GUARD="efnotes-zoom-guard";let ajGuardOn=false;
window.__ajSafe=false;
try{const g=JSON.parse(localStorage.getItem(AJ_GUARD)||"null");if(g&&g.t&&Date.now()-g.t<864e5)window.__ajSafe={z:g.z||0,t:g.t};localStorage.removeItem(AJ_GUARD);if(/[?&]guvenli=1\b/.test(location.search))window.__ajSafe=window.__ajSafe||{z:0,t:0,elle:true};}catch(_){}
function ajGuard(on){on=!!on;if(on===ajGuardOn)return;ajGuardOn=on;try{if(on)localStorage.setItem(AJ_GUARD,JSON.stringify({t:Date.now(),z:Math.round(zoom*100)}));else localStorage.removeItem(AJ_GUARD);}catch(_){}}
window.ajandaSafeMode=()=>window.__ajSafe||false;
if(window.__ajSafe)setTimeout(function tell(n){if(window.ajandaToast){try{window.ajandaToast("Önceki oturum yakınlaşmışken kapandı. Bu oturumda düşük bellek kipi açık (yakınlaşmada görüntü biraz yumuşak olabilir).");}catch(_){}}else if((n||0)<20)setTimeout(()=>tell((n||0)+1),500);},1500);

let pdf = null, current = 1, strokes = {}, undo = [], redoStack = [];
let tool = "pen", active = null, activePage = null, turning = false;
let zoom = 1, panX = 0, panY = 0, baseRect = null;
let pointers = new Map(), gesture = null;
let pinchSession = false;
// Yakınlaştırma kilidi (Ayarlar): açıkken iki parmak yalnızca kaydırır
try{window.__ajZoomLock=localStorage.getItem('efnotes-zoomlock')==='1';}catch(_){window.__ajZoomLock=false;}
let renderVersion = 0, renderTimer = null, tileTasks = [];
let sharpTasks = [null, null];
let sharpKey = [null, null];
let hdCanvas=null,hdState=null,hdBaked={},hdSkipNow=null;
// Sticker/şekil/metinler keskin katmana işlenmez, her zaman sayfadaki gerçek öğe olarak görünür.
// (Keskin katmanla gerçek öğe arasında geçiş, zoom başlarken stickerın bir anlık kayması gibi görünüyordu.)
const HD_OBJ=true,HD_SELOV=false;   // nesneler keskin katmana da işlenir; seçili nesne kendi öğesiyle görünür
window.ajandaHDHasObj=id=>HD_OBJ&&!!hdState&&hdState.skip!==id;
window.ajandaCover=()=>{try{if(!document.body.classList.contains('pg-details'))return null;const t=document.createElement('div');t.style.cssText='position:absolute;width:0;height:0;background-color:var(--cover)';document.body.appendChild(t);const c=getComputedStyle(t).backgroundColor;t.remove();return c&&c!=='rgba(0, 0, 0, 0)'?c:null;}catch(e){return null;}};
window.ajandaHDDrop=()=>dropHD();
window.ajandaHDRefresh=(d)=>{if(hdState||zoom>1.01)scheduleTileRender(d||300);};
// Keskin katman eskidiğinde: id verilirse yalnız o nesnenin DOM kopyası görünür (diğerleri keskin katmandan, titremeden gösterilir); id yoksa hepsi.
let hdGen=0;
window.ajandaHDChange=id=>{if(!hdState)return;hdGen++;if(id){const el=document.querySelector('.studio-object[data-id="'+CSS.escape(id)+'"]');if(el)el.classList.add("hd-dirty");else book.classList.add("hd-stale");}else book.classList.add("hd-stale");scheduleTileRender(450);};
function dropHD(){
  scrClear();
  const wasLive=book.classList.contains("hd-live");
  if(wasLive){
    book.classList.remove("hd-live");
    if(!active)redrawInk();
    else if(hdState){
      // Yazarken keskin katman düşerse eski yazılar canlı katmanda yok: devam eden çizgiyi silmeden altlarına geri çizilir.
      for(let k=0;k<2;k++){
        if(pages[k].hidden)continue;
        const n=current+k,old=(strokes[n]||[]).slice(0,hdBaked[n]||0);
        if(!old.length)continue;
        const o=inkCanvasSetup(k);o.ctx.save();o.ctx.globalCompositeOperation="destination-over";
        try{paintStrokes(o.ctx,old,o.width,o.height);}catch(_){}
        o.ctx.restore();
      }
    }
  }
  hdSelStop();
  if(!hdState)return;
  hdState=null;hdRelease();zoomTrimmed=false;hdPanClear();book.classList.remove("hd-on","hd-stale");book.querySelectorAll(".studio-object.hd-dirty").forEach(e=>e.classList.remove("hd-dirty"));
  if(hdCanvas){hdCanvas.style.visibility="hidden";hdCanvas.style.transform="";hdCanvas.width=hdCanvas.height=1;}
  // Bellek: gizlenen keskin katman tuvalleri küçültülür (yeniden yakınlaşınca zaten baştan boyutlanıp çiziliyorlar)
  if(!active){if(hdLiveC){hdLiveC.width=hdLiveC.height=1;}if(hdSelC){hdSelC.width=hdSelC.height=1;}}
}
// ===== Yakınlaşmışken yazı: canlı çizgi ve bitmiş çizgi doğrudan keskin katmana (ekran pikseli) çizilir =====
// Böylece kalem kalkınca bulanık→keskin değişimi ve 1-2 piksellik kayma olmaz; keskin katman sonra yeniden çizilse de aynı kalır.
let hdLiveC=null;
function hdInkOK(){return !!(hdState&&hdCanvas&&!hdCanvas.style.transform&&hdState.ratio&&Math.abs(hdState.z-zoom)<1e-6&&hdState.x===panX&&hdState.y===panY&&!pointers.size);}
function hdPageXf(ctx,index){pageXf(ctx,index,hdState.ratio,book.parentElement.getBoundingClientRect());}
// Ekran (görünüm alanı) tuvalinde sayfa koordinatına dönüşüm: keskin katman ve ekran canlı katmanı aynı hesabı kullanır.
function pageXf(ctx,index,q,vr){
  const r=pages[index].getBoundingClientRect();
  ctx.setTransform(1,0,0,1,0,0);ctx.beginPath();ctx.rect((r.left-vr.left)*q,(r.top-vr.top)*q,r.width*q,r.height*q);ctx.clip();
  const ps=pageSize(index);ctx.translate((r.left-vr.left)*q,(r.top-vr.top)*q);ctx.scale(r.width/Math.max(1,ps.width)*q,r.height/Math.max(1,ps.height)*q);
}
function inkAppend(i,number,st){const c=inkC[i],s=pageSize(i),r=inkRatio(s),w=Math.max(1,Math.round(s.width*r)),h=Math.max(1,Math.round(s.height*r));if(c.width!==w||c.height!==h){drawInk(i,number);return;}const o=inkCanvasSetup(i);paintStrokes(o.ctx,[st],o.width,o.height);composeNow(i);}
let hdBaseC=null,hdInkL=null,zoomTrimmed=false,hdLiveShrinkT=0;
// Bellek: keskin katmanın zemin/yazı tuvalleri bırakılırken içleri hemen boşaltılır (çöp toplayıcı beklenmez;
// yoğun sayfada art arda yakınlaştırınca eski tuvaller birikip belleği yüzlerce MB şişiriyordu)
// Geçici tuvaller (çizim sürerken açılan ara tuvaller) ayrı sayılır: kalıcı katman olunca ya da bırakılınca sayımdan çıkar.
let tmpPix=0,tmpPeak=0;
function tmpTrack(c){if(c&&!c.__tp){c.__tp=c.width*c.height;tmpPix+=c.__tp;if(tmpPix>tmpPeak)tmpPeak=tmpPix;}return c;}
function tmpUntrack(c){if(c&&c.__tp){tmpPix-=c.__tp;c.__tp=0;}}
function hdFree(c){if(c&&c!==hdBaseC&&c!==hdInkL&&c!==hdCanvas){tmpUntrack(c);c.width=c.height=0;}}
function hdRelease(){const a=hdBaseC,b=hdInkL;hdBaseC=null;hdInkL=null;hdFree(a);hdFree(b);}
// Keskin katmanda yazı parça parça çizilir: ekran kilitlenmez, yeni dokunuş gelince iş hemen bırakılır.
// Yalnızca ekranda görünen bölgeye değen çizgiler çizilir (sıra korunur: silgi izleri de doğru yerde kalır; görüntü aynıdır).
const hdYield=()=>new Promise(r=>{const ch=new MessageChannel();ch.port1.onmessage=()=>r();ch.port2.postMessage(0);});
function strokeHits(st,v,w,h){
  const p=st.points;if(!p||!p.length)return false;
  const m=Math.max(.5,Number(st.width)||3)*(st.erase?4:1)*3+6,mx=m/Math.max(1,w),my=m/Math.max(1,h);
  const bb=strokeBox(st,p);
  return bb[2]+mx>=v.x0&&bb[0]-mx<=v.x1&&bb[3]+my>=v.y0&&bb[1]-my<=v.y1;
}
/* Çizginin kapsayan kutusu önbellekte tutulur (yakınlaşmada her seferinde tüm noktalar taranıyordu).
   Geçersiz sayılır: nokta dizisi başka dizi, nokta sayısı ya da ilk/son nokta değişti (kement taşıma/boyutlandırma yerinde değiştirir). */
/* Çizgi sürümü: noktaları YERİNDE değiştiren her işlem (kement taşıma/boyutlandırma vb.) strokeTouched(st) çağırır.
   Önbellekler (kutu, kayıt paketi, yazı görüntüsü özeti, kurtarma günlüğü) bu sürümü de karşılaştırır; böylece yalnızca
   orta noktalar ya da basınç değişse bile değişiklik görülür ve kayda yazılır. Sürüm çizgi nesnesine yazılmaz (kayıt değişmez). */
const strokeRev=new WeakMap();
function strokeTouched(st){if(st&&typeof st==="object")strokeRev.set(st,(strokeRev.get(st)||0)+1);}
window.ajandaStrokeTouched=list=>{try{if(Array.isArray(list))list.forEach(strokeTouched);else strokeTouched(list);}catch(_){}};
const boxCache=new WeakMap();
function strokeBox(st,p){
  const n=p.length,a=p[0],z=p[n-1],rv=strokeRev.get(st)||0;let c=boxCache.get(st);
  if(c&&c.p===p&&c.n===n&&c.rv===rv&&c.ax===a.x&&c.ay===a.y&&c.zx===z.x&&c.zy===z.y)return c.b;
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const q of p){const x=q.x,y=q.y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  c={p,n,rv,ax:a.x,ay:a.y,zx:z.x,zy:z.y,b:[x0,y0,x1,y1]};boxCache.set(st,c);return c.b;
}
async function hdPaintSliced(c,list,w,h,v,alive){
  let t=performance.now();
  for(let k=0;k<list.length;k++){
    const st=list[k];
    if(strokeHits(st,v,w,h))paintStrokes(c,[st],w,h);
    if(performance.now()-t>8){await hdYield();if(!alive())return false;t=performance.now();}
  }
  return true;
}
(window.__ajMem=window.__ajMem||{}).zoomKatman=()=>{let p=0;for(const c of [hdCanvas,hdBaseC,hdInkL,hdLiveC,typeof hdSelC!=="undefined"?hdSelC:null,typeof scrLiveC!=="undefined"?scrLiveC:null,typeof scrKeepC!=="undefined"?scrKeepC:null])if(c&&c.width>1)p+=c.width*c.height;return p*4/1048576;};
function hdSameView(){return !!(hdState&&hdCanvas&&!hdCanvas.style.transform&&hdState.ratio&&Math.abs(hdState.z-zoom)<1e-6&&hdState.x===panX&&hdState.y===panY);}
// Keskin katmanı zemin (PDF + yazı) + nesnelerden anında yeniden birleştirir; skipId dışarıda bırakılır (seçili nesne).
function hdCompose(skipId){
  if(!hdSameView()||!hdBaseC)return false;
  const k=hdCanvas.getContext("2d");k.save();k.setTransform(1,0,0,1,0,0);k.clearRect(0,0,hdCanvas.width,hdCanvas.height);k.drawImage(hdBaseC,0,0);k.restore();
  for(let i=0;i<2;i++){if(pages[i].hidden)continue;const sz=pageSize(i);k.save();hdPageXf(k,i);if(HD_OBJ&&window.studioPaintObjects)window.studioPaintObjects(k,current+i,sz.width,sz.height,skipId||null);k.restore();}
  if(hdInkL){k.save();k.setTransform(1,0,0,1,0,0);k.drawImage(hdInkL,0,0);k.restore();}
  hdState.skip=skipId||null;
  return true;
}
window.ajandaHDCompose=id=>{const ok=hdCompose(id);if(ok){hdSelKey="";if(window.ajandaHDSelSync)window.ajandaHDSelSync();}return ok;};
// Yeni çizgi zemine işlenir (nesnelerin altında kalır), sonra katman birleştirilir.
function hdPaintStroke(index,st){
  if(!hdSameView())return false;
  if(hdInkL){const b=hdInkL.getContext("2d");b.save();hdPageXf(b,index);const sz=pageSize(index);paintStrokes(b,[st],sz.width,sz.height);b.restore();}
  const k=hdCanvas.getContext("2d");k.save();hdPageXf(k,index);const sz=pageSize(index);paintStrokes(k,[st],sz.width,sz.height);k.restore();return true;
}
function hdLiveClear(){if(hdLiveC){const x=hdLiveC.getContext("2d");x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,hdLiveC.width,hdLiveC.height);hdLiveC.style.display="none";
  // Bellek: yazma bitince ekran boyutundaki canlı yazı katmanı birkaç saniye sonra küçültülür (yeni çizgide yeniden boyutlanır)
  clearTimeout(hdLiveShrinkT);hdLiveShrinkT=setTimeout(()=>{if(!active&&hdLiveC&&hdLiveC.style.display==="none"&&hdLiveC.width>1){hdLiveC.width=hdLiveC.height=1;}},4000);}}
function hdLiveBegin(index,st){
  if(!hdLiveC){hdLiveC=document.createElement("canvas");hdLiveC.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none";hdCanvas.insertAdjacentElement("afterend",hdLiveC);}
  if(hdLiveC.width!==hdCanvas.width||hdLiveC.height!==hdCanvas.height){hdLiveC.width=hdCanvas.width;hdLiveC.height=hdCanvas.height;}
  const x=hdLiveC.getContext("2d");x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,hdLiveC.width,hdLiveC.height);
  if(x.reset)x.reset();else{hdLiveC.width=hdLiveC.width;}hdPageXf(x,index);
  hdLiveC.style.opacity=String(st.erase?1:(st.opacity??1));hdLiveC.style.display="block";
  liveCtx=x;liveIndex=index;st._s=newSegState();st._hd=true;
  if(st.points.length===1&&!st.erase){
    x.fillStyle=st.color||"#29202a";x.beginPath();
    const f=(st.ps&&st.points[0].pr!=null)?pressF(st.points[0].pr,st.ps):1,sz=pageSize(index);
    x.arc(st.points[0].x*sz.width,st.points[0].y*sz.height,Math.max(.5,st.width)*f/2,0,Math.PI*2);x.fill();
  }
}
// Silgi yakınlaşmışken: silinecek yer yarı saydam iz olarak gösterilir, kalem kalkınca katman yeniden çizilir.
function hdEraseTrail(index,st){
  if(!liveCtx||liveIndex!==index||!st._hd)return;
  // keskin katmandaki yazı katmanından (PDF ve nesnelere dokunmadan) silinir, katman yeniden birleştirilir
  if(hdInkL&&hdSameView()){
    const sz=pageSize(index),pts=st.points,from=Math.max(0,(st._ek||0)-1);
    const b=hdInkL.getContext("2d");b.save();hdPageXf(b,index);
    b.globalCompositeOperation="destination-out";b.strokeStyle="#000";b.fillStyle="#000";b.lineCap="round";b.lineJoin="round";b.lineWidth=Math.max(.5,Number(st.width)||3)*4;
    if(pts.length===1){b.beginPath();b.arc(pts[0].x*sz.width,pts[0].y*sz.height,b.lineWidth/2,0,Math.PI*2);b.fill();}
    else{b.beginPath();b.moveTo(pts[from].x*sz.width,pts[from].y*sz.height);for(let k=from+1;k<pts.length;k++)b.lineTo(pts[k].x*sz.width,pts[k].y*sz.height);b.stroke();}
    b.restore();st._ek=pts.length;
    if(!hdEraseRaf)hdEraseRaf=requestAnimationFrame(()=>{hdEraseRaf=0;if(hdState)hdCompose(hdState.skip);});
    return;
  }
  const sz=pageSize(index),pts=st.points,x=liveCtx;
  x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,hdLiveC.width,hdLiveC.height);x.restore();
  x.save();x.strokeStyle="rgba(255,255,255,.75)";x.fillStyle="rgba(255,255,255,.75)";x.lineCap="round";x.lineJoin="round";x.lineWidth=Math.max(.5,Number(st.width)||3)*4;
  x.beginPath();x.moveTo(pts[0].x*sz.width,pts[0].y*sz.height);for(let k=1;k<pts.length;k++)x.lineTo(pts[k].x*sz.width,pts[k].y*sz.height);
  if(pts.length===1){x.arc(pts[0].x*sz.width,pts[0].y*sz.height,x.lineWidth/2,0,Math.PI*2);x.fill();}else x.stroke();x.restore();
}
let hdEraseRaf=0;
function hdLiveCommit(index,st){
  if(liveCtx&&liveIndex===index&&st._hd){
    if(!st.erase){
      if(hdPaintStroke(index,st))hdBaked[current+index]=(strokes[current+index]||[]).length;
      hdLiveClear();
    }
  }
  liveCtx=null;liveIndex=-1;delete st._s;delete st._ratio;delete st._hd;delete st._ek;
}
// Keskin katmanın piksel oranı (ekran tuvali bununla aynı olmalı ki katmanlar birebir üst üste gelsin)
function hdRatioFor(vr){let q=Math.min(window.devicePixelRatio||1,window.__ajSafe?1:3);while(vr.width*vr.height*q*q>9e6&&q>1)q-=.25;return q;}
// ===== Yakınlaşmışken keskin katman hazır değilse (kaydırma/zoom sonrası) yazı: ekran çözünürlüğünde ayrı katman =====
// Eskiden çizgi düşük çözünürlüklü sayfa tuvaline düşüyor, büyütülünce bulanık/kalın görünüyor, ~1 sn sonra keskin katman
// gelince birden değişiyordu. Artık çizgi baştan ekran pikselinde ve keskin katmanla aynı dönüşümle çizilir; keskin katman
// yenilenince bu katman aynı karede kaldırılır. Bekleyen çizgiler sayfa tuvaline ancak bu katman kalkarken işlenir.
let scrLiveC=null,scrKeepC=null,scrState=null;
function scrCanvas(c){
  if(!c){c=document.createElement("canvas");c.className="scr-ink";c.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:30;display:none";}
  const vp=book.parentElement;if(c.parentNode!==vp)vp.appendChild(c);
  return c;
}
function scrPaintKeep(){
  const vr=book.parentElement.getBoundingClientRect(),k=scrKeepC.getContext("2d");
  k.setTransform(1,0,0,1,0,0);k.clearRect(0,0,scrKeepC.width,scrKeepC.height);
  for(const e of scrState.list){if(pages[e.index].hidden)continue;k.save();pageXf(k,e.index,scrState.q,vr);const sz=pageSize(e.index);paintStrokes(k,[e.st],sz.width,sz.height);k.restore();}
  scrKeepC.style.transform="";scrState.x=panX;scrState.y=panY;
}
function scrClear(){
  if(!scrState)return;
  const had=scrState.list.length;scrState=null;
  for(const c of [scrLiveC,scrKeepC])if(c&&(!active||!active._scr||c!==scrLiveC)){c.style.display="none";c.style.transform="";c.width=c.height=1;}
  // bekleyen çizgiler sayfa tuvaline işlenir (yazılmakta olan sayfa hariç; o kalem kalkınca işlenir)
  if(had)for(let i=0;i<2;i++)if(!pages[i].hidden&&!(active&&activePage&&activePage.index===i))drawInk(i,current+i);
}
window.ajandaScrFlush=scrClear;
function scrBegin(index,st){
  const vr=book.parentElement.getBoundingClientRect(),q=hdRatioFor(vr),W=Math.max(1,Math.ceil(vr.width*q)),H=Math.max(1,Math.ceil(vr.height*q));
  if(scrState&&(scrState.q!==q||scrState.W!==W||scrState.H!==H||Math.abs(scrState.z-zoom)>1e-6||scrState.cur!==current))scrClear();
  scrKeepC=scrCanvas(scrKeepC);scrLiveC=scrCanvas(scrLiveC);
  if(!scrState){scrKeepC.width=W;scrKeepC.height=H;scrState={q,W,H,z:zoom,x:panX,y:panY,cur:current,list:[]};scrKeepC.style.transform="";scrKeepC.style.display="block";}
  else if(scrState.x!==panX||scrState.y!==panY)scrPaintKeep();   // yalnızca kaydırıldı: bekleyen çizgiler yeni yerine çizilir
  if(scrLiveC.width!==W||scrLiveC.height!==H){scrLiveC.width=W;scrLiveC.height=H;}
  const x=scrLiveC.getContext("2d");if(x.reset)x.reset();else scrLiveC.width=scrLiveC.width;
  pageXf(x,index,q,vr);
  scrLiveC.style.transform="";scrLiveC.style.opacity=String(st.opacity??1);scrLiveC.style.display="block";
  liveCtx=x;liveIndex=index;st._s=newSegState();st._scr=true;
  if(st.points.length===1){
    x.fillStyle=st.color||"#29202a";x.beginPath();
    const f=(st.ps&&st.points[0].pr!=null)?pressF(st.points[0].pr,st.ps):1,sz=pageSize(index);
    x.arc(st.points[0].x*sz.width,st.points[0].y*sz.height,Math.max(.5,st.width)*f/2,0,Math.PI*2);x.fill();
  }
}
function scrCommit(index,st){
  if(liveCtx&&liveIndex===index&&st._scr&&scrState){
    scrState.list.push({index,st});
    const vr=book.parentElement.getBoundingClientRect(),k=scrKeepC.getContext("2d"),sz=pageSize(index);
    k.save();pageXf(k,index,scrState.q,vr);paintStrokes(k,[st],sz.width,sz.height);k.restore();
    const x=scrLiveC.getContext("2d");x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,scrLiveC.width,scrLiveC.height);scrLiveC.style.display="none";
  }else if(!scrState&&st._scr){
    // katman bu arada kaldırıldıysa çizgi doğrudan sayfa tuvaline işlenir
    if(scrLiveC){scrLiveC.style.display="none";}
    drawInk(index,current+index);
  }
  liveCtx=null;liveIndex=-1;delete st._s;delete st._scr;
}
// Kalem çizgi sırasında yeniden başlatılırsa (düz çizgi/elips düzeltme) çizgi kendi katmanında yeniden çizilir
function liveRestart(index,st){if(st._hd)hdLiveBegin(index,st);else if(st._scr)scrBegin(index,st);else liveBegin(index,st);}
// Yakınlaşmışken seçili nesne: DOM resmi yerine keskin katmanla aynı çizim (ekran pikseli) üstte gösterilir.
// Seçerken / bırakırken nesne bulanıklaşıp birkaç piksel kaymaz.
let hdSelC=null,hdSelKey="",hdSelRaf=0;
function hdSelStop(){cancelAnimationFrame(hdSelRaf);hdSelRaf=0;hdSelKey="";book.classList.remove("hd-selov");if(hdSelC){hdSelC.style.display="none";}}
function hdSelTick(){
  if(!HD_SELOV){hdSelStop();return;}
  hdSelRaf=0;
  const id=window.studioSelectedId?window.studioSelectedId():null;
  if(!id||!hdState||!hdCanvas||hdCanvas.style.transform||Math.abs(hdState.z-zoom)>1e-6||hdState.x!==panX||hdState.y!==panY){hdSelStop();if(id&&hdState)hdSelRaf=requestAnimationFrame(hdSelTick);return;}
  const el=document.querySelector('.studio-object[data-id="'+CSS.escape(id)+'"]'),pg=el&&el.closest(".page"),idx=pages.indexOf(pg);
  if(idx<0||pages[idx].hidden){hdSelStop();return;}
  const n=current+idx,key=id+"#"+window.studioGeomKey(n,id)+"#"+zoom+","+panX+","+panY;
  if(key!==hdSelKey){
    if(!hdSelC){hdSelC=document.createElement("canvas");hdSelC.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none";(hdLiveC||hdCanvas).insertAdjacentElement("afterend",hdSelC);}
    if(hdSelC.width!==hdCanvas.width||hdSelC.height!==hdCanvas.height){hdSelC.width=hdCanvas.width;hdSelC.height=hdCanvas.height;}
    const x=hdSelC.getContext("2d");if(x.reset)x.reset();else hdSelC.width=hdSelC.width;
    hdPageXf(x,idx);const sz=pageSize(idx);
    const ok=window.studioPaintOne&&window.studioPaintOne(x,n,sz.width,sz.height,id);
    if(ok){hdSelC.style.display="block";book.classList.add("hd-selov");hdSelKey=key;}
    else{hdSelC.style.display="none";book.classList.remove("hd-selov");hdSelKey="";}
  }
  hdSelRaf=requestAnimationFrame(hdSelTick);
}
window.ajandaHDSelSync=()=>{cancelAnimationFrame(hdSelRaf);hdSelRaf=0;hdSelTick();};
// Seçim kaldırılınca nesne hemen keskin katmana işlenir (DOM kopyası bir an bile görünmez)
window.ajandaHDBakeObj=id=>{
  if(!HD_OBJ)return true;
  if(!id||!hdState||!hdCanvas||hdCanvas.style.transform||Math.abs(hdState.z-zoom)>1e-6||hdState.x!==panX||hdState.y!==panY)return false;
  const el=document.querySelector('.studio-object[data-id="'+CSS.escape(id)+'"]'),pg=el&&el.closest(".page"),idx=pages.indexOf(pg);
  if(idx<0||pages[idx].hidden)return false;
  const k=hdCanvas.getContext("2d");k.save();hdPageXf(k,idx);const sz=pageSize(idx);
  const ok=window.studioPaintOne&&window.studioPaintOne(k,current+idx,sz.width,sz.height,id);k.restore();
  if(ok){hdState.skip=null;hdSelStop();}
  return !!ok;
};
let saveTimer = null;
let appliedZoom = 1, appliedPanX = 0, appliedPanY = 0;
let pageFit = [{}, {}];
// PDF sayfası kutudan yalnızca birkaç piksel küçükse kenarlarda beyaz çizgi kalmasın diye kutuya tam oturtulur.
const snapFit=(size,fx,fy,fw,fh)=>(Math.abs(size.width-fw)<=3&&Math.abs(size.height-fh)<=3)?{fx:0,fy:0,fw:size.width,fh:size.height}:{fx,fy,fw,fh};
let lastW = window.innerWidth, lastH = window.innerHeight;
let settleRaf = 0;
let penProfile = { kind:"fountain", opacity:1, widthFactor:1 };

const dpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);
// El yazısı tuvali: yakınlaştırdıkça çözünürlük artar; piksel bütçesi ile sınırlıdır.
const inkRatio = size => {
  // Yazı sayfa görüntüsüne ekran çözünürlüğünde işlenir; yakınlaşmada keskinliği keskin katman sağlar.
  // Zoom ile büyüyen dev tuval hem yavaşlatıyor hem de tablette bellek yetmeyince yazının bir an kaybolmasına yol açıyordu.
  const wanted = dpr();
  const budget = size && size.width > 0 && size.height > 0 ? Math.sqrt(INK_PIXEL_BUDGET / (size.width * size.height)) : 3.5;
  return Math.max(1, Math.min(wanted, 8, budget));
};
const pageSize = i => ({ width: pages[i].clientWidth, height: pages[i].clientHeight });
const pos = e => ({ x: e.clientX, y: e.clientY });
const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const mid = (a,b) => ({ x:(a.x+b.x)/2, y:(a.y+b.y)/2 });

let saveWarned=0;
function save() {
  if(window.__ajFreeze)return;   // sayfalar yeniden düzenleniyor: eski numaralarla kayıt yapılmaz
  try{jRecord();}catch(e){console.warn('kurtarma günlüğü',e);}
  // Yazı yazarken her çizgiden sonra tüm defter kaydedilmez: kısa bir duraklamada ve tarayıcı boştayken yazılır
  // (büyük defterde kaydetme işi bir sonraki çizginin başında takılma yapıyordu).
  clearTimeout(saveTimer);
  // günlük çalışmıyorsa beklemeden kaydedilir (yazarken kapanırsa son çizgi kaybolmasın)
  if(!jDirect)jCheckAvail();
  saveTimer = setTimeout(()=>{ if(active||pointers.size){save();return;} if(jDirect){flushSave();return;} if(window.requestIdleCallback)requestIdleCallback(()=>{if(saveTimer)flushSave();},{timeout:1500});else flushSave(); }, jDirect?0:1200);
}
function flushSave(){
  clearTimeout(saveTimer);saveTimer=null;
  if(window.__ajFreeze)return;
  try {
    localStorage.setItem(STORAGE_KEY, inkJSON());
    try{jSegment();}catch(_){}
  } catch(e) {
    console.error("Notlar kaydedilemedi", e);
    // Eskiden her çizgide uyarı penceresi açılıyordu; artık en fazla dakikada bir uyarılır.
    if(Date.now()-saveWarned>60000){saveWarned=Date.now();(window.ajandaInfo||alert)("Notlar kaydedilemedi","Depolama alanı dolmuş olabilir. Kullanmadığın defterleri sil.");}
  }
}
// Uygulama arka plana alınırken / kapanırken bekleyen kayıt hemen yazılır (son çizgi kaybolmasın).
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&saveTimer)flushSave();});
// iOS arka plana alınca (ekran kilidi) tuvallerin içini boşaltabiliyor: geri dönünce keskin katman yeniden çizilir.
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&pdf&&(hdState||zoom>1.01)){book.classList.add("hd-stale");scheduleTileRender(60);}});
window.addEventListener("pageshow",e=>{if(e.persisted&&pdf&&(hdState||zoom>1.01)){book.classList.add("hd-stale");scheduleTileRender(60);}});
window.addEventListener("pagehide",()=>{if(saveTimer)flushSave();ajGuard(false);});
document.addEventListener("visibilitychange",()=>{ajGuard(document.visibilityState!=="hidden"&&zoom>=TILE_FROM_ZOOM);});
window.ajandaFlushSave=()=>{if(saveTimer)flushSave();};
// ===== Kurtarma günlüğü (çökmede son yazılar kaybolmasın) =====
// Asıl kayıt kalem kalktıktan ~1–3 sn sonra yazılır; o arada uygulama kapanırsa son çizgiler kayboluyordu.
// Artık her değişiklik anında küçük bir günlüğe işlenir (library.js → IndexedDB, ayrı anahtar):
//  ['a', sayfa, sıra, çizgi]  yalnızca yeni çizgi eklendi   |   ['p', sayfa, sayfanın tüm yazısı|null]  sayfa değişti
// Günlük "bölümler" hâlinde tutulur; her bölüm hangi asıl kaydın (sıra numarası) üstüne kurulduğunu bilir.
// Açılışta yalnızca tam o kayıt yüklendiyse uygulanır (sayfa taşıma, başka defter vb. sonrası uygulanmaz).
// Asıl kayıt kalıcı olunca (IndexedDB onayı) eski bölümler silinir. Asıl kayıt biçimi değişmez.
const J_OP_MAX=400000,J_MAX=1500000;
let jr=null,jFlushT=0;
function jApi(){const J=window.ajandaInkJournal;return J&&J.on()?J:null;}
/* Günlük çalışmıyorsa (yazma hatası ya da IndexedDB açılamadı) güvenli yol: her kalem kalkışında asıl kayıt hemen yazılır
   ve kullanıcı bir kez uyarılır. */
let jDirect=false,jWarned=false;
function jWarn(){if(jWarned)return;jWarned=true;const t="Kurtarma koruması çalışmıyor",m="Cihaz depolamasına yedek kayıt yazılamadı. Notların artık her çizgiden sonra doğrudan kaydediliyor. Depolama alanı azsa yer açman önerilir.";try{window.ajandaInfo?window.ajandaInfo(t,m):console.warn(t+": "+m);}catch(_){}}
function jGoDirect(){jDirect=true;jWarn();}
window.ajandaJournalFailed=()=>{const was=jDirect;jGoDirect();if(!was||saveTimer){try{if(!active&&!pointers.size)flushSave();else save();}catch(_){}}};
function jCheckAvail(){const J=window.ajandaInkJournal;if(J&&J.avail&&J.avail()===false)jGoDirect();}
function jPageJSON(a){const out=[];for(const st of a){if(st.cut)continue;out.push(packedJSON(st));}return"["+out.join(",")+"]";}
function jVisible(){const v=new Set();try{for(let i=0;i<2;i++)if(pages[i]&&!pages[i].hidden)v.add(String(current+i));}catch(_){}return v;}
function jSee(n,vis){const a=strokes[n];if(!Array.isArray(a)){jr.seen.delete(n);return;}const k=[];for(const st of a)if(!st.cut)k.push(st);const e={a,l:a.length,nc:k.length,h:vis?inkHash(n):null,k};if(vis)jSnap(e);jr.seen.set(n,e);}
/* Fark işlemi ('d') için: kesilmemiş çizgilerin o anki listesi (k) ve görünen sayfada her çizginin sürümü / nokta dizisi.
   Yerinde değişiklikler (kement) yalnızca görünen sayfada olur; görünmeyen sayfada aynı nesne = değişmemiş çizgi. */
const jEnds=p=>{if(!Array.isArray(p)||!p.length)return 0;const a=p[0],z=p[p.length-1];return (Math.imul((a.x*1e5)|0,31)+((a.y*1e5)|0)*7+Math.imul((z.x*1e5)|0,17)+((z.y*1e5)|0))|0;};
function jSnap(e){const k=e.k,rv=new Int32Array(k.length),pp=new Array(k.length),pn=new Int32Array(k.length),pe=new Int32Array(k.length);for(let i=0;i<k.length;i++){const st=k[i];rv[i]=strokeRev.get(st)||0;pp[i]=st.points;pn[i]=Array.isArray(st.points)?st.points.length:-1;pe[i]=jEnds(st.points);}e.rv=rv;e.pp=pp;e.pn=pn;e.pe=pe;}
/* Sayfa değişikliğini önceki anlık listeye göre küçük fark olarak yazar: değişmeyen çizgiler [başlangıç,adet] aralığı,
   yeni/değişen çizgiler paketlenmiş dize. Yoğun sayfada silme/undo/kement artık tüm sayfayı günlüğe yazmaz (günlük taşmaz). */
function jDiff(e,a){
  const k=e.k;if(!k)return null;const idx=new Map();for(let i=0;i<k.length;i++)idx.set(k[i],i);
  const items=[];let size=16,run=null,cnt=0;
  for(const st of a){if(st.cut)continue;cnt++;
    let i=idx.get(st);
    if(i!==undefined&&e.rv&&((strokeRev.get(st)||0)!==e.rv[i]||st.points!==e.pp[i]||(Array.isArray(st.points)?st.points.length:-1)!==e.pn[i]||jEnds(st.points)!==e.pe[i]))i=undefined;
    if(i!==undefined){if(run&&run[0]+run[1]===i)run[1]++;else{run=[i,1];items.push(run);size+=16;}continue;}
    run=null;const j=packedJSON(st);items.push(j);size+=j.length+4;if(size>J_OP_MAX)return false;
  }
  return {items,size,cnt};
}
function jSeeAll(){jr.seen=new Map();const vis=jVisible();for(const n in strokes)jSee(n,vis.has(n));}
function jPersist(){const J=jApi();if(!J||!jr)return;const live=jr.segs.filter(g=>g.ops.length||g.broken);J.put(live.length?JSON.stringify({v:1,segs:live}):null);}
function jFlushSoon(){clearTimeout(jFlushT);jFlushT=setTimeout(()=>{if(active||pointers.size){jFlushSoon();return;}flushSave();},300);}
// asıl kayıt yazıldı: bundan sonraki değişiklikler yeni bölüme
function jSegment(){const J=jApi();if(!J||!jr)return;const b=J.seq();if(b==null)return;jr.segs.push({base:b,ops:[],broken:false});jSeeAll();}
window.ajandaInkCommitted=seq=>{if(!jr)return;const n0=jr.segs.length;jr.segs=jr.segs.filter(g=>g.base>=seq);if(jr.segs.length!==n0)jPersist();};
// sayfa görünür olunca özeti alınır (yerinde değişiklikler yalnızca görünen sayfada yapılır)
function jSeeVisible(){if(!jr)return;for(const n of jVisible()){const e=jr.seen.get(n),a=strokes[n];if(e&&e.a===a&&Array.isArray(a)&&e.l===a.length&&e.h==null){e.h=inkHash(n);if(!e.rv)jSnap(e);}}}
function jRecord(){
  if(!jr||!jApi())return;
  const g=jr.segs[jr.segs.length-1];if(!g||g.broken)return;
  const vis=jVisible(),keys=new Set(Object.keys(strokes));for(const k of jr.seen.keys())keys.add(k);
  const opSize=x=>x[0]==='a'?x[3].length:x[0]==='d'?x[4]:(x[2]?x[2].length:0);
  let changed=false,size=0;for(const x of g.ops)size+=opSize(x);
  const push=o=>{g.ops.push(o);changed=true;size+=opSize(o);};
  for(const n of keys){
    const a=strokes[n],e=jr.seen.get(n);
    if(!Array.isArray(a)){if(e){push(['p',+n,null]);jr.seen.delete(n);}continue;}
    if(e&&e.a===a&&e.l===a.length){
      if(!vis.has(n))continue;
      const h=inkHash(n);if(e.h==null){e.h=h;continue;}if(e.h===h)continue;
    }
    // yalnızca sona çizgi eklendiyse (önceki çizgiler aynı) yalnızca yeniler yazılır
    if(e&&e.a===a&&a.length>e.l&&e.h!=null&&inkHash(n,e.l)===e.h){
      let idx=e.nc;for(let i=e.l;i<a.length;i++){const st=a[i];if(st.cut)continue;push(['a',+n,idx++,packedJSON(st)]);}
    }else if(e&&e.k&&(e.rv||!vis.has(n))){
      // küçük fark: önceki anlık listeye göre (sayfa görünürken sürüm bilgisi alınmamışsa yerinde değişiklik ayırt edilemez → tam sayfa)
      const d=jDiff(e,a);
      if(d===false){g.broken=true;changed=true;jFlushSoon();break;}   // fark da çok büyük: eskisi gibi asıl kayıt hemen yazılır
      if(d)push(['d',+n,e.nc,d.items,d.size]);
    }else{
      const j=jPageJSON(a);
      if(j.length>J_OP_MAX){g.broken=true;changed=true;jFlushSoon();break;}   // çok büyük: günlük burada durur, asıl kayıt hemen yazılır
      push(['p',+n,j]);
    }
    jSee(n,vis.has(n));
    if(size>J_MAX){g.broken=true;jFlushSoon();break;}
  }
  if(changed)jPersist();
}
// Açılışta: günlük bu kaydın üstüne kurulduysa uygulanır. Dönüş: uygulanan bölümler (yoksa null)
function jApply(){
  const J=jApi();if(!J)return null;const raw=J.loaded(),base=J.base();if(!raw)return null;
  let d;try{d=JSON.parse(raw);}catch(_){J.put(null);return null;}
  const segs=d&&Array.isArray(d.segs)?d.segs:[],i0=base==null?-1:segs.findIndex(g=>g&&g.base===base);
  if(i0<0){J.put(null);return null;}   // başka bir kayda ait (sayfa düzenleme, daha yeni kayıt): uygulanmaz, silinir
  const keep=[];let n=0;
  out:for(let i=i0;i<segs.length;i++){
    const g=segs[i];keep.push(g);
    for(const o of g.ops||[]){
      if(o[0]==='a'){const a=strokes[o[1]]||(strokes[o[1]]=[]);if(a.length!==o[2]){g.broken=true;break out;}a.push(unpackStroke(JSON.parse(o[3])));n++;}
      else if(o[0]==='p'){if(o[2]==null)delete strokes[o[1]];else strokes[o[1]]=JSON.parse(o[2]).map(unpackStroke);n++;}
      else if(o[0]==='d'){const base=strokes[o[1]]||[];if(base.length!==o[2]){g.broken=true;break out;}const out=[];let bad=false;
        for(const it of o[3]){if(typeof it==='string')out.push(unpackStroke(JSON.parse(it)));else if(Array.isArray(it)&&it[0]>=0&&it[0]+it[1]<=base.length){for(let i=it[0];i<it[0]+it[1];i++)out.push(base[i]);}else{bad=true;break;}}
        if(bad){g.broken=true;break out;}strokes[o[1]]=out;n++;}
    }
    if(g.broken)break;
  }
  if(n)console.info('Kurtarma günlüğünden '+n+' değişiklik geri eklendi');
  return n?keep:null;
}
function jInit(){
  jr=null;const J=jApi();if(!J)return;
  let segs=null;try{segs=jApply();}catch(e){console.warn('kurtarma günlüğü uygulanamadı',e);segs=null;}
  jr={segs:segs||[{base:J.base(),ops:[],broken:false}],seen:new Map()};
  if(jr.segs[0].base==null){jr=null;return;}
  jSeeAll();
  if(segs){window.__ajRecovered=true;if(jr.segs[jr.segs.length-1].broken)jFlushSoon();else save();}
}
// Tarayıcıdan kalıcı depolama izni istenir: yer daralınca defterler (PDF, fotoğraflar) kendiliğinden silinmesin
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persisted().then(p=>{if(!p)navigator.storage.persist().catch(()=>{});}).catch(()=>{});}catch(_){}
// Koordinatlar 5 basamağa yuvarlanır (sayfa genişliğinin 1/100000'i; gözle fark edilmez) — kayıt boyutu yaklaşık yarıya iner.
const r5=v=>Math.round(v*1e5)/1e5;
function compactStrokes(){
  let changed=false;
  for(const k in strokes){const a=strokes[k];if(!Array.isArray(a))continue;
    for(const st of a){if(!st||!Array.isArray(st.points))continue;
      let ch=false;for(const p of st.points){const x=r5(p.x),y=r5(p.y);if(x!==p.x||y!==p.y){p.x=x;p.y=y;ch=true;}}if(ch){changed=true;strokeTouched(st);}}}
  return changed;
}

// Kayıtta noktalar sıkıştırılır (tarayıcı deposu ~5 MB ile sınırlı; el yazısı çok olan defterde dolup kaydı durduruyordu).
// x/y 0..1 aralığında 5 basamak hassasiyetle tam sayıya çevrilir, ardışık farklar yazılır: nokta başına ~25 yerine ~8 karakter.
/* Kaydetme hızı: her çizginin paketlenmiş hali bellekte tutulur, kayıtta yalnızca yeni/değişen çizgiler paketlenir
   (eskiden her kayıtta defterin tüm sayfaları baştan paketleniyordu). Çıktı eskisiyle birebir aynıdır.
   Çizgi değişti sayılır: nokta dizisi başka dizi, nokta sayısı farklı, ilk/son nokta yer değiştirmiş (kement taşıma/boyut)
   ya da renk, kalınlık gibi bir özelliği değişmiş. */
const packCache=new WeakMap();
function strokeSig(st){let s="";for(const k in st){if(k==="points"||k[0]==="_")continue;s+=k+"="+st[k]+";";}return s;}
function packedJSON(st){
  const p=st.points;if(!Array.isArray(p)||st.pts)return JSON.stringify(packStroke(st));
  const a=p[0]||{},z=p[p.length-1]||{},sig=strokeSig(st),rv=strokeRev.get(st)||0;let c=packCache.get(st);
  if(!c||c.p!==p||c.n!==p.length||c.rv!==rv||c.sig!==sig||c.ax!==a.x||c.ay!==a.y||c.apr!==a.pr||c.zx!==z.x||c.zy!==z.y||c.zpr!==z.pr){
    c={p,n:p.length,rv,sig,ax:a.x,ay:a.y,apr:a.pr,zx:z.x,zy:z.y,zpr:z.pr,j:JSON.stringify(packStroke(st))};packCache.set(st,c);
  }
  return c.j;
}
function inkJSON(){
  const parts=[];
  for(const k in strokes){
    const a=strokes[k];let v;
    if(Array.isArray(a)){const out=[];for(const st of a){if(st.cut)continue;out.push(packedJSON(st));}v="["+out.join(",")+"]";}
    else v=JSON.stringify(a);
    if(v!==undefined)parts.push(JSON.stringify(k)+":"+v);
  }
  return"{"+parts.join(",")+"}";
}
function packStroke(st){
  const p=st&&st.points;if(!Array.isArray(p)||!p.length||st.pts)return st;
  const xs=[],pr=[];let px=0,py=0,hasPr=false;
  for(const q of p){const x=Math.round(q.x*1e5),y=Math.round(q.y*1e5);xs.push((x-px).toString(36),(y-py).toString(36));px=x;py=y;if(q.pr!=null){hasPr=true;}pr.push(q.pr!=null?Math.round(q.pr*100).toString(36):"");}
  const o={...st};delete o.points;o.pts=xs.join(",");if(hasPr)o.prs=pr.join(",");return o;
}
function unpackStroke(st){
  if(!st||typeof st.pts!=="string")return st;
  const v=st.pts?st.pts.split(","):[],pr=typeof st.prs==="string"?st.prs.split(","):null,pts=[];let x=0,y=0;
  for(let i=0;i+1<v.length;i+=2){x+=parseInt(v[i],36);y+=parseInt(v[i+1],36);const q={x:x/1e5,y:y/1e5};if(pr&&pr[i>>1])q.pr=parseInt(pr[i>>1],36)/100;pts.push(q);}
  const o={...st};delete o.pts;delete o.prs;o.points=pts;return o;
}
window.ajandaUnpackInk=json=>{try{const o=typeof json==="string"?JSON.parse(json||"{}"):json||{};for(const k in o)if(Array.isArray(o[k]))o[k]=o[k].map(unpackStroke);return o;}catch(_){return {};}};
function loadNotes() {
  jr=null;   // önceki defterin günlük durumu bırakılır (jInit aşağıda yeniden kurar)
  try {
    strokes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    for(const k in strokes)if(Array.isArray(strokes[k]))strokes[k]=strokes[k].map(unpackStroke);
  } catch {
    strokes = {};
  }
  try{if(compactStrokes())save();}catch(_){}
  try{jInit();}catch(e){console.warn('kurtarma günlüğü',e);jr=null;}
}

function liveBase() {
  const r = book.getBoundingClientRect();
  return {
    left: r.left - appliedPanX,
    top: r.top - appliedPanY,
    width: r.width / appliedZoom,
    height: r.height / appliedZoom
  };
}

function captureBaseRect(keepHD) {
  if(!keepHD)dropHD();
  const r = liveBase();
  if (r.width > 0 && r.height > 0) baseRect = r;
}

function viewRect() {
  const viewport = book.parentElement;
  const r = (viewport || book).getBoundingClientRect();
  return { left:r.left, top:r.top, right:r.right, bottom:r.bottom };
}

// Biten PDF görevi listeden çıkar (önceden bir sonraki çizime kadar listede kalıyor, iptal çağrısı bitmiş görevlere gidiyordu)
function tileDone(t){const i=tileTasks.indexOf(t);if(i>=0)tileTasks.splice(i,1);}
function cancelTiles() {
  tileTasks.forEach(t => { try { t.cancel(); } catch(_) {} });
  tileTasks = [];
}

function resetZoom() {
  dropHD();
  cancelAnimationFrame(settleRaf);
  settleRaf = 0;
  clearTimeout(renderTimer);
  renderVersion++;
  cancelTiles();
  zoom = 1;
  panX = 0;
  panY = 0;
  book.style.transform = "none";
  appliedZoom = 1; appliedPanX = 0; appliedPanY = 0;
  book.classList.remove("is-zoomed");
  pages.forEach((p,i) => {
    const layer = p.querySelector(".pdfTiles");
    if (layer) layer.replaceChildren();
    pdfC[i].style.visibility = "visible";
  });
  requestAnimationFrame(captureBaseRect);
}

function panBounds(z) {
  const v = viewRect();
  const vw = v.right-v.left, vh = v.bottom-v.top;
  const sw = baseRect.width*z, sh = baseRect.height*z;
  let minX,maxX,minY,maxY;
  if(sw>=vw){minX=v.right-baseRect.left-sw;maxX=v.left-baseRect.left;}
  else{const lo=v.left-baseRect.left,hi=v.right-baseRect.left-sw;minX=maxX=Math.max(lo,Math.min(hi,baseRect.width*(1-z)/2));}   // ekrandan dar: yatayda kıpırdamaz, yerinde ortalı kalır
  if(sh>=vh){minY=v.bottom-baseRect.top-sh;maxY=v.top-baseRect.top;}
  else{const lo=v.top-baseRect.top,hi=v.bottom-baseRect.top-sh;minY=maxY=Math.max(lo,Math.min(hi,baseRect.height*(1-z)/2));}   // ekrandan kısa: dikeyde kıpırdamaz
  return {minX,maxX,minY,maxY};
}

function clampPan() {
  if(!baseRect)return;
  if(zoom<0.99){panX=(1-zoom)*baseRect.width/2;panY=(1-zoom)*baseRect.height/2;return;}
  if(zoom<=1.01){panX=0;panY=0;return;}
  const b=panBounds(zoom);
  panX=Math.max(b.minX,Math.min(b.maxX,panX));
  panY=Math.max(b.minY,Math.min(b.maxY,panY));
}

// Kaydırırken keskin katman defterin önüne alınır: kendi alanında keskin görüntü, açılan kenarlarda defterin
// normal görüntüsü (sayfa, yazı, sticker, kenarlık) görünür. Sadece katman sırası değişir; kaydırma hızını etkilemez.
function hdPanClear(){if(!book.classList.contains("hd-pan"))return;book.classList.remove("hd-pan");if(hdCanvas)hdCanvas.style.zIndex="";if(hdState)book.classList.add("hd-on");}
function hdPanHole(sx,sy){
  if(!sx&&!sy){hdPanClear();return;}
  if(book.classList.contains("hd-pan"))return;
  if(hdCanvas)hdCanvas.style.zIndex="4";
  book.classList.add("hd-pan");book.classList.remove("hd-on");
}
function writeTransform() {
  book.style.transformOrigin="0 0";
  book.style.transition="none";
  // will-change yalnızca parmak/animasyon sürerken açık kalır; dururken kapanır ki tarayıcı
  // sayfayı yeni ölçekte yeniden çizsin (aksi halde özellikle Safari yakınlaşmış görüntüyü bulanık büyütür).
  book.style.willChange=(pointers.size>0||settleRaf)?"transform":"auto";
  // Tam görünümde resetZoom ile aynı değer yazılır: "none" → "translate(0,0) scale(1)" değişimi Safari'de katmanı yeniden çizdirip sayfa çevirince titreme yapıyordu.
  book.style.transform=(zoom===1&&!panX&&!panY)?"none":`translate(${panX}px,${panY}px) scale(${zoom})`;
  if(hdState){
    // Yalnızca kaydırma değiştiyse keskin katman atılmaz, birlikte kaydırılır (avuç içi kayması yazarken sayfayı bulanıklaştırmasın).
    const sx=panX-hdState.x,sy=panY-hdState.y;
    // Kaydırmada keskin katman atılmaz: açılan kenarlarda defterin kendi görüntüsü anında görünür, keskin katman parmak kalkınca tamamlanır.
    if(hdState.z!==zoom)dropHD();
    else if(hdCanvas){hdCanvas.style.transform=(sx||sy)?`translate(${sx}px,${sy}px)`:"";hdPanHole(sx,sy);if(sx||sy)scheduleTileRender(220);}
  }
  // Ekran canlı katmanı: yakınlaştırma değişirse kaldırılır, yalnızca kaydırma değişirse sayfayla birlikte kaydırılır.
  if(scrState){
    if(Math.abs(scrState.z-zoom)>1e-6)scrClear();
    else{const sx=panX-scrState.x,sy=panY-scrState.y,t=(sx||sy)?`translate(${sx}px,${sy}px)`:"";if(scrKeepC)scrKeepC.style.transform=t;if(scrLiveC&&!(active&&active._scr))scrLiveC.style.transform=t;}
  }
  appliedZoom=zoom; appliedPanX=panX; appliedPanY=panY;
  book.classList.toggle("is-zoomed",zoom>1.01);
  ajGuard(zoom>=TILE_FROM_ZOOM&&document.visibilityState!=="hidden");
  try{updateZoomBadge();}catch(_){}
}
// Yakınlaştırma çubuğu (sayfa çubuğunun üstünde): yakınlaştırırken yüzde ve kilit görünür, durunca kaybolur.
let zbEl=null,zbTimer=0,zbLast=1,zbFlash=false;
function zbHide(){if(!zbEl)return;if(pinchSession){zbTimer=setTimeout(zbHide,400);return;}zbEl.classList.remove('on');}
function zoomPillShow(){zbFlash=true;try{updateZoomBadge();}catch(_){}}
const ZP_OPEN='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.8"/></svg>';
const ZP_SHUT='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function zoomLockSet(on){
  zbFlash=true;window.__ajZoomLock=!!on;try{localStorage.setItem('efnotes-zoomlock',on?'1':'');}catch(_){}
  const sw=document.getElementById('ajZLock');if(sw)sw.classList.toggle('on',!!on);
  updateZoomBadge();
}
window.ajandaZoomLock=zoomLockSet;
function updateZoomBadge(){
  if(!zbEl){
    const st=document.createElement("style");st.id="ajZoomPillCss";
    st.textContent="#ajZoomPill{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483050;display:flex;align-items:center;height:36px;padding:0 4px 0 14px;border-radius:18px;background:var(--panel,#fff);border:1px solid var(--line,#e2dbe6);box-shadow:0 4px 16px rgba(30,32,70,.16);font:600 14px system-ui,-apple-system,sans-serif;color:var(--ink,#2a2233);opacity:0;pointer-events:none;transition:opacity .18s;letter-spacing:.2px}"
      +"#ajZoomPill.on{opacity:.96;pointer-events:auto}"
      +"#ajZoomPill .zp-v{min-width:46px;text-align:center;font-variant-numeric:tabular-nums}"
      +"#ajZoomPill .zp-d{width:1px;height:18px;background:var(--line,#e2dbe6);margin:0 4px 0 10px}"
      +"#ajZoomPill .zp-l{width:34px;height:30px;border:0;border-radius:15px;background:transparent;color:var(--ink2,#5a5066);display:grid;place-items:center;padding:0;margin:0;min-height:0;box-shadow:none;cursor:pointer}"
      +"#ajZoomPill .zp-l.lk{background:color-mix(in srgb,var(--ink,#2a2233) 9%,transparent);color:var(--ink,#2a2233)}html body #ajZoomPill .zp-l:active{background:color-mix(in srgb,var(--ink,#2a2233) 14%,transparent)!important;color:var(--ink,#2a2233)!important;border-color:transparent!important}"
      +"#ajZoomPill.ul{padding:0 2px}#ajZoomPill.ul .zp-v,#ajZoomPill.ul .zp-d{display:none}"
      +"body.aj-lib-open #ajZoomPill,body:has(#ajExp.open) #ajZoomPill,body:has(#ajPg.open) #ajZoomPill,body:has(#ajPO.open) #ajZoomPill,body:has(.aj-back) #ajZoomPill,body:has(#ajSet.open) #ajZoomPill{display:none}";
    document.head.appendChild(st);
    zbEl=document.createElement("div");zbEl.id="ajZoomPill";
    zbEl.innerHTML='<span class="zp-v"></span><span class="zp-d"></span><button type="button" class="zp-l" aria-label="Yakınlaştırmayı kilitle"></button>';
    zbEl.querySelector('.zp-l').addEventListener('click',e=>{e.stopPropagation();zoomLockSet(!window.__ajZoomLock);});
    ["pointerdown","pointerup","touchstart"].forEach(t=>zbEl.addEventListener(t,e=>{e.stopPropagation();clearTimeout(zbTimer);zbTimer=setTimeout(zbHide,2000);}));
    document.body.appendChild(zbEl);
  }
  const lk=!!window.__ajZoomLock;
  zbEl.querySelector('.zp-v').textContent='%'+Math.round(zoom*100);
  const b=zbEl.querySelector('.zp-l');b.classList.toggle('lk',lk);b.innerHTML=lk?ZP_SHUT:ZP_OPEN;b.setAttribute('aria-label',lk?'Yakınlaştırma kilidini aç':'Yakınlaştırmayı kilitle');
  // Yalnızca yakınlık değişirken (ya da iki parmak hareket ederken) görünür, durunca 2 sn sonra kaybolur
  if(Math.abs(zoom-zbLast)>0.0005||zbFlash||pinchSession){zbLast=zoom;zbFlash=false;zbEl.classList.add('on');clearTimeout(zbTimer);zbTimer=setTimeout(zbHide,2000);}
  zbEl.classList.remove('ul');
}
// Süren yakınlaştırma animasyonunun bitiş adımı (kalem değince hemen uygulanır)
let animEnd=null;
function animateZoomReset(){
  cancelAnimationFrame(settleRaf);settleRaf=0;
  const fz=zoom,fx=panX,fy=panY,t0=performance.now(),dur=200;
  const end=()=>{animEnd=null;settleRaf=0;resetZoom();applyTransform(true);scheduleTileRender(120);};animEnd=end;
  const step=now=>{
    const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);
    zoom=fz+(1-fz)*e;panX=fx*(1-e);panY=fy*(1-e);applyTransform(true);
    if(k<1)settleRaf=requestAnimationFrame(step);
    else end();
  };
  settleRaf=requestAnimationFrame(step);
}
let lastTap={t:0,x:0,y:0};
function animateZoomTo(z,sx,sy){
  if(!baseRect)captureBaseRect();
  cancelAnimationFrame(settleRaf);settleRaf=0;
  const a=screenToBook(sx,sy),fz=zoom,fx=panX,fy=panY;
  const t=targetPan(z,sx-baseRect.left-a.x*z,sy-baseRect.top-a.y*z),t0=performance.now(),dur=240;
  const end=()=>{animEnd=null;settleRaf=0;zoom=z;panX=t.x;panY=t.y;applyTransform(true);scheduleTileRender(120);};animEnd=end;
  const step=now=>{
    const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);
    zoom=fz+(z-fz)*e;panX=fx+(t.x-fx)*e;panY=fy+(t.y-fy)*e;applyTransform(true);
    if(k<1)settleRaf=requestAnimationFrame(step);
    else end();
  };
  settleRaf=requestAnimationFrame(step);
}

function applyTransform(free=false){if(!free)clampPan();writeTransform();}

// Popüler not uygulamalarındaki gibi: iki parmakla zoom yaparken sayfa kenarı aşılırsa direnç gösterir (lastik etkisi),
// bırakınca küçük ve yumuşak bir geri yaylanma olur; büyük kayma/sıçrama olmaz.
function rubber(o,d){const s=o<0?-1:1;o=Math.abs(o);return s*(1-1/(o*0.55/Math.max(1,d)+1))*d;}
function targetPan(z,x,y){
  if(!baseRect)return{x,y};
  if(z<0.99)return{x:(1-z)*baseRect.width/2,y:(1-z)*baseRect.height/2};
  if(z<=1.01)return{x:0,y:0};
  const b=panBounds(z);return{x:Math.max(b.minX,Math.min(b.maxX,x)),y:Math.max(b.minY,Math.min(b.maxY,y))};
}
function rubberPan(z,x,y){
  const t=targetPan(z,x,y),v=viewRect(),dw=(v.right-v.left)*0.5,dh=(v.bottom-v.top)*0.5;
  // Kenarda sert durur (esneyip geri yaylanmaz): yazarken sayfa kenarda kıpırdamasın
  return{x:t.x,y:t.y};
}
// Tek parmakla kaydırıp bırakınca sayfa biraz daha kayarak yavaşça durur (eylemsizlik); kenarda yumuşakça durur.
let flinging=false;
// Kalem/parmak yeniden dokununca kayma hemen durur (yazarken sayfa altından kaymasın)
window.addEventListener("pointerdown",e=>{
  if(flinging){flinging=false;cancelAnimationFrame(settleRaf);settleRaf=0;applyTransform();return;}
  // Kalem değdiğinde süren yakınlaştırma/yerine oturma animasyonu bitiş konumuna atlar: yazarken sayfa altından kaymaz.
  if(e.pointerType==="pen"&&settleRaf&&animEnd){const f=animEnd;cancelAnimationFrame(settleRaf);settleRaf=0;animEnd=null;f();}
},true);
function fling(g){
  const tr=g.trk||[];let vx=0,vy=0;
  if(tr.length>=2){const a=tr[0],b=tr[tr.length-1],dt=Math.max(8,b.t-a.t);if(performance.now()-b.t<60){vx=(b.x-a.x)/dt;vy=(b.y-a.y)/dt;}}
  const sp=Math.hypot(vx,vy);
  if(sp<0.25){settle();scheduleTileRender(60);return;}
  cancelAnimationFrame(settleRaf);settleRaf=0;flinging=true;
  let last=performance.now();
  const step=now=>{
    if(!flinging)return;
    const dt=Math.min(32,now-last);last=now;
    panX+=vx*dt;panY+=vy*dt;
    const t=targetPan(zoom,panX,panY);
    // kenara çarpınca o yöndeki hız hızla söner
    if(t.x!==panX){vx=0;panX=t.x;}
    if(t.y!==panY){vy=0;panY=t.y;}
    const f=Math.pow(0.9955,dt);vx*=f;vy*=f;
    applyTransform(true);
    if(Math.hypot(vx,vy)>0.02)settleRaf=requestAnimationFrame(step);
    else{settleRaf=0;flinging=false;settle();scheduleTileRender(60);}
  };
  settleRaf=requestAnimationFrame(step);
}
function settle() {
  cancelAnimationFrame(settleRaf); settleRaf=0;
  if(!baseRect)return{x:panX,y:panY};
  const fromZ=zoom,fromX=panX,fromY=panY;
  let toZ=zoom<0.99?Math.max(MIN_ZOOM,zoom):(zoom<=1.01?1:zoom),toX,toY;
  if(toZ<0.99){toX=(1-toZ)*baseRect.width/2;toY=(1-toZ)*baseRect.height/2;}
  else if(toZ===1){toX=0;toY=0;}
  else{const b=panBounds(toZ);toX=Math.max(b.minX,Math.min(b.maxX,fromX));toY=Math.max(b.minY,Math.min(b.maxY,fromY));}
  if(Math.abs(toX-fromX)<.5&&Math.abs(toY-fromY)<.5&&Math.abs(toZ-fromZ)<.001)return{x:panX,y:panY};
  const t0=performance.now(),dur=240;
  const end=()=>{animEnd=null;settleRaf=0;zoom=toZ;panX=toX;panY=toY;applyTransform(true);scheduleTileRender(60);};animEnd=end;
  const step=now=>{
    const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);
    zoom=fromZ+(toZ-fromZ)*e;panX=fromX+(toX-fromX)*e;panY=fromY+(toY-fromY)*e;
    applyTransform(true);
    if(k<1)settleRaf=requestAnimationFrame(step);
    else end();
  };
  settleRaf=requestAnimationFrame(step);
  return{x:toX,y:toY};
}

function screenToBook(x,y) {
  if(!baseRect)captureBaseRect();
  return{x:(x-baseRect.left-panX)/zoom,y:(y-baseRect.top-panY)/zoom};
}

function inkPoint(e,index,withPressure) {
  const r=pages[index].getBoundingClientRect();
  const p={
    x:r5(Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)))),
    y:r5(Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height))))
  };
  if(withPressure&&e.pressure>0&&e.pointerType!=="mouse")p.pr=Math.round(e.pressure*100)/100;
  return p;
}

/* Kalem uçları: yuvarlak (varsayılan), kare, kesik (kaligrafi) ve fırça (basınca duyarlı). */
function tipSegment(st,a,b,w,h,add) {
  const base=Math.max(.5,Number(st.width)||3),ax=a.x*w,ay=a.y*h,bx=b.x*w,by=b.y*h;
  if(st.tip==="chisel"){
    const L=base*1.15,th=-0.7,ox=Math.cos(th)*L,oy=Math.sin(th)*L,nx=-Math.sin(th)*base*.16,ny=Math.cos(th)*base*.16;
    add([[ax+ox+nx,ay+oy+ny],[ax+ox-nx,ay+oy-ny],[ax-ox-nx,ay-oy-ny],[ax-ox+nx,ay-oy+ny]]);
    add([[bx+ox+nx,by+oy+ny],[bx+ox-nx,by+oy-ny],[bx-ox-nx,by-oy-ny],[bx-ox+nx,by-oy+ny]]);
    add([[ax+ox,ay+oy],[bx+ox,by+oy],[bx-ox,by-oy],[ax-ox,ay-oy]]);
    return;
  }
  // brush
  const dist=Math.hypot(bx-ax,by-ay);
  const speed=Math.max(.45,Math.min(1.25,1.3-dist/16));
  const wa=a.pr!=null?base*(.3+1.5*a.pr):base*speed,wb=b.pr!=null?base*(.3+1.5*b.pr):base*speed;
  const circle=(x,y,r)=>{const arr=[];for(let k=0;k<14;k++){const t=k/14*Math.PI*2;arr.push([x+Math.cos(t)*r,y+Math.sin(t)*r]);}add(arr);};
  circle(ax,ay,wa/2);circle(bx,by,wb/2);
  if(dist>.01){const nx=-(by-ay)/dist,ny=(bx-ax)/dist;add([[ax+nx*wa/2,ay+ny*wa/2],[bx+nx*wb/2,by+ny*wb/2],[bx-nx*wb/2,by-ny*wb/2],[ax-nx*wa/2,ay-ny*wa/2]]);}
}
function tipPolyAdder(ctx) {
  return arr=>{
    let area=0;for(let i=0;i<arr.length;i++){const p=arr[i],q=arr[(i+1)%arr.length];area+=p[0]*q[1]-q[0]*p[1];}
    if(area<0)arr=arr.slice().reverse();
    ctx.moveTo(arr[0][0],arr[0][1]);for(let i=1;i<arr.length;i++)ctx.lineTo(arr[i][0],arr[i][1]);ctx.closePath();
  };
}
function paintTipStroke(ctx,st,w,h) {
  const pts=st.points,add=tipPolyAdder(ctx);
  ctx.beginPath();
  if(pts.length===1)tipSegment(st,pts[0],pts[0],w,h,add);
  for(let k=1;k<pts.length;k++)tipSegment(st,pts[k-1],pts[k],w,h,add);
  ctx.fill();
}


/* ===== Mürekkep motoru: yumuşatılmış, basınca duyarlı çizgi + ayrı canlı katman (düşük gecikme) ===== */
const PRESS_BASE={fountain:.85,ballpoint:.3,fine:.08,pencil:.55,marker:.2,highlighter:0};
window.ajandaInk=window.ajandaInk||{pressure:1,smooth:0};
const liveC=inkC.map(c=>{
  const l=document.createElement("canvas");l.className="ink-live";
  l.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:6;display:none";
  c.insertAdjacentElement("afterend",l);return l;
});
let liveCtx=null,liveIndex=-1;
function isRoundPen(st){return!st.erase&&(!st.tip||st.tip==="round");}
function pressF(pr,ps){return(1-ps)+ps*Math.max(.25,Math.min(1.9,.3+1.4*pr));}
function newSegState(){return{k:1,ema:null,mx:null,my:null};}
function nextSegs(st,w,h,s,out){
  const pts=st.points,ps=st.ps||0,base=Math.max(.5,Number(st.width)||3);
  if(s.mx==null){s.mx=pts[0].x*w;s.my=pts[0].y*h;}
  for(;s.k<pts.length;s.k++){
    const a=pts[s.k-1],b=pts[s.k],ax=a.x*w,ay=a.y*h,bx=b.x*w,by=b.y*h;
    const mx=(ax+bx)/2,my=(ay+by)/2;
    let f=1;
    if(ps>0&&b.pr!=null){s.ema=s.ema==null?b.pr:s.ema*.55+b.pr*.45;f=pressF(s.ema,ps);}
    out.push([s.mx,s.my,ax,ay,mx,my,base*f]);s.mx=mx;s.my=my;
  }
}
function tailSeg(st,w,h,s,out){
  const pts=st.points,b=pts[pts.length-1],base=Math.max(.5,Number(st.width)||3),ps=st.ps||0;
  if(pts.length<2)return;
  let f=1;if(ps>0&&b.pr!=null&&s.ema!=null)f=pressF(s.ema,ps);
  out.push([s.mx,s.my,b.x*w,b.y*h,b.x*w,b.y*h,base*f]);
}
function drawSegs(ctx,segs,color){
  ctx.strokeStyle=color;ctx.lineCap="round";ctx.lineJoin="round";
  for(const g of segs){ctx.lineWidth=g[6];ctx.beginPath();ctx.moveTo(g[0],g[1]);ctx.quadraticCurveTo(g[2],g[3],g[4],g[5]);ctx.stroke();}
}
const tmpInk=document.createElement("canvas");
function paintRoundStroke(ctx,st,w,h){
  const color=st.color||"#29202a",op=st.opacity??1,pts=st.points,base=Math.max(.5,Number(st.width)||3);
  if(pts.length===1){
    ctx.save();ctx.globalAlpha=op;ctx.fillStyle=color;ctx.beginPath();
    const f=(st.ps&&pts[0].pr!=null)?pressF(pts[0].pr,st.ps):1;
    ctx.arc(pts[0].x*w,pts[0].y*h,base*f/2,0,Math.PI*2);ctx.fill();ctx.restore();return;
  }
  const s=newSegState(),segs=[];nextSegs(st,w,h,s,segs);tailSeg(st,w,h,s,segs);
  const variable=(st.ps||0)>0&&pts.some(p=>p.pr!=null)&&(()=>{let lo=2,hi=-1;for(const p of pts)if(p.pr!=null){lo=Math.min(lo,p.pr);hi=Math.max(hi,p.pr);}return hi-lo>.03;})();
  ctx.save();
  if(!variable||st.dash){
    // silgiyle kesilmiş parçada basınç neredeyse sabit kalırsa yine basınca göre kalınlık: parça birden kalınlaşmasın (eski notların görünümü değişmez)
    // pv: yeni çizgiler (basınç neredeyse sabit olsa da) yazarken görünen kalınlıkla kaydedilir; eski notlar (pv yok) değişmez.
    let fw=1;if((st.ps||0)>0&&(st.cp||st.pv)){let n=0,sum=0;for(const p of pts)if(p.pr!=null){sum+=p.pr;n++;}if(n)fw=pressF(sum/n,st.ps);}
    ctx.globalAlpha=op;ctx.strokeStyle=color;ctx.lineWidth=base*fw;ctx.lineCap="round";ctx.lineJoin="round";
    if(st.dash==="dot")ctx.setLineDash([.01,base*2.2]);else if(st.dash==="dash")ctx.setLineDash([base*3,base*2.6]);
    ctx.beginPath();ctx.moveTo(segs[0][0],segs[0][1]);
    for(const g of segs)ctx.quadraticCurveTo(g[2],g[3],g[4],g[5]);
    ctx.stroke();ctx.restore();return;
  }
  if(op>=.995){drawSegs(ctx,segs,color);ctx.restore();return;}
  // Yarı saydam + değişken kalınlık: önce opak çiz, sonra tek seferde saydamla (üst üste binen parçalar koyulaşmasın).
  const tr=ctx.getTransform(),sx=Math.hypot(tr.a,tr.b)||1;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const g of segs){x0=Math.min(x0,g[0],g[2],g[4]);y0=Math.min(y0,g[1],g[3],g[5]);x1=Math.max(x1,g[0],g[2],g[4]);y1=Math.max(y1,g[1],g[3],g[5]);}
  const pad=base*2+2;x0=Math.floor((x0-pad));y0=Math.floor((y0-pad));
  const bw=Math.ceil((x1-x0+pad)*sx),bh=Math.ceil((y1-y0+pad)*sx);
  // Geçici tuval yalnızca hedef tuvalde görünen kısım kadar açılır (yakınlaşınca çizgi kutusu çok büyüyebiliyordu);
  // kırpma tam piksel kaydırmayla yapılır, görünen pikseller aynıdır.
  const dx=Math.round(tr.e+x0*sx),dy=Math.round(tr.f+y0*sx),CW=ctx.canvas?ctx.canvas.width:1e9,CH=ctx.canvas?ctx.canvas.height:1e9;
  if(bw>=1&&bh>=1&&(Math.min(dx+bw,CW)<=Math.max(0,dx)||Math.min(dy+bh,CH)<=Math.max(0,dy))){ctx.restore();return;}   // tamamen tuval dışında
  // kırpma kenarında kenar yumuşatması değişmesin diye görünen bölgenin çevresinde pay bırakılır
  const M=TMP_M,cx0=Math.max(dx,-M),cy0=Math.max(dy,-M),cw=Math.min(dx+bw,CW+M)-cx0,ch=Math.min(dy+bh,CH+M)-cy0;
  if(bw<1||bh<1||cw>8000||ch>8000){ctx.globalAlpha=op;drawSegs(ctx,segs,color);ctx.restore();return;}
  if(tmpInk.width<cw)tmpInk.width=cw;if(tmpInk.height<ch)tmpInk.height=ch;
  const t=tmpInk.getContext("2d");t.setTransform(1,0,0,1,0,0);t.clearRect(0,0,cw,ch);
  t.setTransform(sx,0,0,sx,-x0*sx-(cx0-dx),-y0*sx-(cy0-dy));drawSegs(t,segs,color);
  ctx.globalAlpha=op;ctx.setTransform(1,0,0,1,0,0);
  ctx.drawImage(tmpInk,0,0,cw,ch,cx0,cy0,cw,ch);
  ctx.restore();tmpInkRelease();
}
// büyümüş geçici tuval kullanım bitince bırakılır (eskiden en büyük boyutunda kalıyordu)
let tmpInkT=0;const TMP_M=64;
function tmpInkRelease(){if(tmpInk.width*tmpInk.height<=1048576)return;clearTimeout(tmpInkT);tmpInkT=setTimeout(()=>{tmpInk.width=tmpInk.height=0;},1500);}
function liveBegin(index,st){
  const c=inkC[index],l=liveC[index];
  if(l.width!==c.width||l.height!==c.height){l.width=c.width;l.height=c.height;}
  const ratio=c.width/Math.max(1,pageSize(index).width);
  liveCtx=l.getContext("2d",{alpha:true});
  liveCtx.setTransform(1,0,0,1,0,0);liveCtx.clearRect(0,0,l.width,l.height);
  liveCtx.setTransform(ratio,0,0,ratio,0,0);
  l.style.opacity=String(st.opacity??1);l.style.display="block";
  liveIndex=index;st._s=newSegState();st._ratio=ratio;
  if(st.points.length===1){
    liveCtx.fillStyle=st.color||"#29202a";liveCtx.beginPath();
    const f=(st.ps&&st.points[0].pr!=null)?pressF(st.points[0].pr,st.ps):1;
    const sz=pageSize(index);
    liveCtx.arc(st.points[0].x*sz.width,st.points[0].y*sz.height,Math.max(.5,st.width)*f/2,0,Math.PI*2);liveCtx.fill();
  }
}
function liveFull(index,st){
  const l=liveCtx.canvas,sz=pageSize(index);liveCtx.save();liveCtx.setTransform(1,0,0,1,0,0);liveCtx.clearRect(0,0,l.width,l.height);liveCtx.restore();
  paintRoundStroke(liveCtx,{...st,opacity:1},sz.width,sz.height);
}
function liveStep(index,st){
  if(!liveCtx||liveIndex!==index)return;
  if(st.dash||st.straight){liveFull(index,st);return;}
  const sz=pageSize(index),segs=[];nextSegs(st,sz.width,sz.height,st._s,segs);
  if(segs.length)drawSegs(liveCtx,segs,st.color||"#29202a");
}
function liveCommit(index,st){
  const c=inkC[index],l=liveC[index];
  if(liveCtx&&liveIndex===index){
    const sz=pageSize(index),segs=[];
    if(st.dash||st.straight)liveFull(index,st);
    else if(st.points.length>1){tailSeg(st,sz.width,sz.height,st._s,segs);drawSegs(liveCtx,segs,st.color||"#29202a");}
    const x=c.getContext("2d");x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=st.opacity??1;
    x.globalCompositeOperation="source-over";x.drawImage(l,0,0,c.width,c.height);x.restore();
    liveCtx.setTransform(1,0,0,1,0,0);liveCtx.clearRect(0,0,l.width,l.height);
  }
  composeNow(index);
  l.style.display="none";liveCtx=null;liveIndex=-1;delete st._s;delete st._ratio;
}

function inkCanvasSetup(index) {
  const c=inkC[index],s=pageSize(index),ratio=inkRatio(s);
  const w=Math.max(1,Math.round(s.width*ratio)),h=Math.max(1,Math.round(s.height*ratio));
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  const ctx=c.getContext("2d",{alpha:true});
  ctx.setTransform(ratio,0,0,ratio,0,0);
  return{ctx,width:s.width,height:s.height,ratio};
}

function paintStrokes(ctx,list,width,height) {
  for(const st of list){
    if(!st.points?.length)continue;
    ctx.save();
    ctx.globalCompositeOperation=st.erase?"destination-out":"source-over";
    ctx.globalAlpha=st.opacity??1;
    ctx.strokeStyle=st.color||"#29202a";ctx.fillStyle=st.color||"#29202a";
    ctx.lineWidth=Math.max(.5,Number(st.width)||3)*(st.erase?4:1);
    ctx.lineCap="round";ctx.lineJoin="round";
    const first=st.points[0];
    if(isRoundPen(st)){ctx.restore();paintRoundStroke(ctx,st,width,height);continue;}
    if((st.tip==="chisel"||st.tip==="brush")&&!st.erase){
      paintTipStroke(ctx,st,width,height);ctx.restore();continue;
    }
    if(st.tip==="square"&&!st.erase){ctx.lineCap="square";ctx.lineJoin="miter";}
    if(st.points.length===1){
      ctx.beginPath();ctx.arc(first.x*width,first.y*height,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();
    }else{
      ctx.beginPath();ctx.moveTo(first.x*width,first.y*height);
      for(let k=1;k<st.points.length;k++)ctx.lineTo(st.points[k].x*width,st.points[k].y*height);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ===== Merkezi bellek bütçesi =====
// Eskiden her önbellek (PDF sayfa görüntüleri, yazı görüntüleri, sayfa çevirme yaprakları, sticker resimleri) kendi sınırıyla
// ayrı ayrı büyüyordu; sınırlar birbirine eklenince dolu defterde ~210 MB görüntü birikiyordu. Artık hepsi tek bütçeyi paylaşır:
// aşılınca, hangi önbellekte olursa olsun en uzun süredir kullanılmayan görüntü bırakılır (ekrandaki sayfalar korunur).
// Her önbellek kendini kaydeder: pix() → piksel, oldest() → bırakılabilir en eski kaydın son kullanım zamanı (yoksa Infinity),
// evict() → o kaydı bırakır. Bırakılan görüntü gerekirse yeniden hazırlanır; görüntü kalitesi değişmez.
const AJ_DM=navigator.deviceMemory||4,MEM_BASE=Math.round((AJ_DM>=6?100:AJ_DM>=4?80:60)*(window.__ajSafe?.6:1)*1048576/4);
/* Dinamik bütçe: Android'den gelen anlık boş bellek ve bellek darlığı bildirimine göre bütçe küçülür (asla tabanın üstüne çıkmaz).
   memF: boş bellek oranından; memTrimF: darlık bildirimi (60 sn geçerli). Tarayıcıda köprü yoksa bütçe tabandır. */
let MEM_BUDGET=MEM_BASE,memF=1,memTrimF=1,memTrimT=0,memNative=null;
function memBudgetUpdate(){
  const trim=memTrimT&&Date.now()-memTrimT<60000?memTrimF:1;
  const nb=Math.round(MEM_BASE*Math.min(memF,trim));if(nb===MEM_BUDGET)return;
  const shrink=nb<MEM_BUDGET;MEM_BUDGET=nb;if(shrink)window.ajandaMemCheck();
}
// Android (MainActivity): {total, avail, threshold, low} bayt
window.ajandaNativeMem=m=>{
  if(!m||!(m.avail>0))return;memNative={...m,t:Date.now()};
  const th=Math.max(m.threshold||0,1);
  memF=m.low||m.avail<th*1.3?.5:m.avail<th*2?.75:1;
  memBudgetUpdate();
};
function memTrimLevel(level){
  // 5: orta, 10: az, 15: kritik (uygulama öndeyken); 60 sn içinde yeni bildirim gelmezse bütçe eski hâline döner
  const f=level>=15?.4:level>=10?.6:level>=5?.8:1;if(f>=1)return;
  memTrimF=memTrimT&&Date.now()-memTrimT<60000?Math.min(memTrimF,f):f;memTrimT=Date.now();
  memBudgetUpdate();setTimeout(memBudgetUpdate,60500);
}
const memCaches=[];let memChkT=0;
window.ajandaMemRegister=(name,pix,oldest,evict)=>{memCaches.push({name,pix,oldest,evict});};
function memTotal(){let t=0;for(const c of memCaches){try{t+=c.pix()||0;}catch(_){}}return t;}
function memBalance(){
  memChkT=0;
  if(typeof turning!=="undefined"&&turning){window.ajandaMemCheck();return;}   // çevirme sürerken kullanılan görüntülere dokunulmaz
  let tot=memTotal(),guard=400;
  while(tot>MEM_BUDGET&&guard-->0){
    let best=null,bt=Infinity;for(const c of memCaches){let t=Infinity;try{t=c.oldest();}catch(_){}if(t<bt){bt=t;best=c;}}
    if(!best)break;try{best.evict();}catch(_){break;}tot=memTotal();
  }
}
window.ajandaMemCheck=()=>{if(!memChkT)memChkT=setTimeout(memBalance,turning?400:0);};
window.ajandaMemBudgetMB=()=>{memBudgetUpdate();return Math.round(MEM_BUDGET*4/1048576);};
window.ajandaMemState=()=>({total:memTotal(),budget:MEM_BUDGET,base:MEM_BASE,tmp:tmpPix,tmpPeak});
// ===== Yazı görüntüsü önbelleği =====
// Dolu sayfada (binlerce çizgi) yazıyı baştan çizmek pahalı; eskiden bir sayfa çevirmede aynı yazı ~7 kez çiziliyordu
// (yaprak, yerleşen sayfa, komşu hazırlığı). Sayfanın yazısı bir kez çizilip saklanır; çizgiler değişince (özet değeri)
// yeniden çizilir. Yaprak (pageturn.js) ve sayfa aynı görüntüyü kullanır.
const INKC=new Map(),INKC_PIX=(navigator.deviceMemory||4)>=4?10e6:6e6,INKC_MIN=24;let inkcPix=0;
// lim: yalnızca ilk lim çizginin özeti (önbellekteki görüntünün başlangıç kısmı hâlâ aynı mı?)
function inkHash(n,lim){
  const a=strokes[n];if(!a||!a.length)return"0";
  const L=lim==null?a.length:Math.min(lim,a.length);if(!L)return"0";
  let h=L|0;const f=v=>(v*1e5)|0;
  for(let k=0;k<L;k++){const st=a[k],p=st.points;h=(Math.imul(h,31)+(p?p.length:0)+(st.erase?7:0)+(st.cut?13:0)+(strokeRev.get(st)||0)*101)|0;if(!p||!p.length)continue;
    const q=p[p.length>>1],z=p[p.length-1];h=(Math.imul(h,31)+f(p[0].x)+f(z.y)*3+f(q.x)*5+f(q.y)*7)|0;
    const c=String(st.color||"")+(st.width||"")+(st.opacity??"")+(st.tip||"")+(st.profile||"");for(let i=0;i<c.length;i++)h=(Math.imul(h,31)+c.charCodeAt(i))|0;}
  return L+":"+h;   // her seferinde hesaplanır (birkaç bin çizgide ~0,1 ms): yerinde değişen çizgi de fark edilir
}
function inkcDrop(k){const e=INKC.get(k);if(!e)return;INKC.delete(k);inkcPix-=e.c.width*e.c.height;e.c.width=e.c.height=0;}
function inkcGet(n,cw,ch){const e=INKC.get(n);if(!e)return null;if(e.c.width!==cw||e.c.height!==ch||e.h!==inkHash(n))return null;INKC.delete(n);INKC.set(n,e);e.t=performance.now();return e.c;}
function inkcPut(n,c){inkcDrop(n);INKC.set(n,{c,h:inkHash(n),len:(strokes[n]||[]).length,t:performance.now()});c.__cached=true;inkcPix+=c.width*c.height;
  for(const k of INKC.keys()){if(inkcPix<=INKC_PIX||INKC.size<=2)break;if(k!==n&&k!==current&&k!==current+1)inkcDrop(k);}
  window.ajandaMemCheck();}
const inkcFree=k=>k!==current&&!(k===current+1&&pages[1]&&!pages[1].hidden);
// Dolu sayfanın yazısını baştan çizmek en pahalı yeniden üretim: bütçe aşılınca yazı görüntüsü, aynı yaştaki sayfa/yaprak
// görüntülerinden sonra bırakılır (8 sn daha genç sayılır). Ekran tuvalleri sayıldığından bütçe artık gerçekten dolabiliyor.
const INKC_KEEP_MS=8000;
window.ajandaMemRegister("yazi",()=>inkcPix,()=>{for(const [k,e] of INKC)if(inkcFree(k))return (e.t||0)+INKC_KEEP_MS;return Infinity;},()=>{for(const k of INKC.keys())if(inkcFree(k)){inkcDrop(k);return;}});
window.ajandaInkCacheClear=()=>{for(const k of [...INKC.keys()])inkcDrop(k);};
// Yakınlaştırma katmanları da bütçede sayılır (ekrandalar, bırakılmazlar): bütçe aşılınca önce ekranda olmayan önbellekler boşaltılır
// Görünen yakınlaştırma katmanları bırakılamaz; gizli yardımcı katmanlar (canlı yazı, seçim, kaydırma sırasında yazı) ise
// kalem kalkıkken ilk bırakılanlardır (yeniden kullanılınca kendiliğinden yeniden boyutlanırlar).
const zoomLayers=()=>[hdCanvas,hdBaseC,hdInkL,hdLiveC,typeof hdSelC!=="undefined"?hdSelC:null,typeof scrLiveC!=="undefined"?scrLiveC:null,typeof scrKeepC!=="undefined"?scrKeepC:null];
const zoomHidden=c=>c&&c.width>1&&c!==hdCanvas&&c!==hdBaseC&&c!==hdInkL&&c.style&&c.style.display==="none";
window.ajandaMemRegister("zoom",()=>{let p=0;for(const c of zoomLayers())if(c&&c.width>1&&!zoomHidden(c))p+=c.width*c.height;return p;},()=>Infinity,()=>{});
window.ajandaMemRegister("zoomGizli",()=>{let p=0;for(const c of zoomLayers())if(zoomHidden(c))p+=c.width*c.height;return p;},
  ()=>{if(active||pointers.size)return Infinity;for(const c of zoomLayers())if(zoomHidden(c))return 0;return Infinity;},
  ()=>{for(const c of zoomLayers())if(zoomHidden(c)){c.width=c.height=1;return;}});
// css boyutu w×h olan sayfanın yazı görüntüsü (önbellekten ya da şimdi çizilip saklanır). Az çizgili sayfada null.
function inkLayer(n,w,h,force){
  const a=strokes[n]||[];if(a.length<INKC_MIN&&!force)return null;
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));   // yaprak ölçüsü ondalıklı gelir (403.75 ↔ 404): aynı görüntü paylaşılsın
  const s={width:w,height:h},ratio=inkRatio(s),cw=Math.max(1,Math.round(w*ratio)),ch=Math.max(1,Math.round(h*ratio));
  const hit=inkcGet(n,cw,ch);if(hit)return hit;
  // Yalnızca yeni çizgi eklendiyse (önceki çizgiler aynı) saklı görüntünün üstüne sadece yeniler çizilir:
  // dolu sayfada her yeni çizgide tüm yazıyı baştan çizmek ~1 sn sürüyordu. Sıra aynı olduğu için görüntü de aynıdır.
  const e=INKC.get(n);
  if(e&&e.c.width===cw&&e.c.height===ch&&e.len!=null&&a.length>e.len&&inkHash(n,e.len)===e.h){
    const x=e.c.getContext("2d",{alpha:true});x.save();x.setTransform(ratio,0,0,ratio,0,0);paintStrokes(x,a.slice(e.len),w,h);x.restore();
    e.h=inkHash(n);e.len=a.length;INKC.delete(n);INKC.set(n,e);e.t=performance.now();return e.c;
  }
  const c=document.createElement("canvas");c.width=cw;c.height=ch;const x=c.getContext("2d",{alpha:true});
  x.setTransform(ratio,0,0,ratio,0,0);paintStrokes(x,a,w,h);inkcPut(n,c);return c;
}
window.ajandaInkLayer=(n,w,h)=>{try{return inkLayer(n,w,h);}catch(_){return null;}};

function drawInk(index,pageNumber) {
  const{ctx,width,height}=inkCanvasSetup(index);
  ctx.clearRect(0,0,width,height);
  const list=strokes[pageNumber]||[];
  if(list.length>=INKC_MIN){
    const c=inkC[index],lay=inkLayer(pageNumber,width,height);
    if(lay&&lay.width===c.width&&lay.height===c.height){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(lay,0,0);ctx.restore();}
    else paintStrokes(ctx,list,width,height);
  }else paintStrokes(ctx,list,width,height);
  if(pageNumber===current+index)composeNow(index);
}

function drawLiveSegment(index,from,to,stroke) {
  const c=inkC[index],s=pageSize(index),ratio=c.width/Math.max(1,s.width),ctx=c.getContext("2d");
  ctx.save();ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.globalCompositeOperation=stroke.erase?"destination-out":"source-over";
  ctx.globalAlpha=stroke.opacity??1;
  ctx.strokeStyle=stroke.color||"#29202a";
  ctx.lineWidth=Math.max(.5,stroke.width)*(stroke.erase?4:1);
  ctx.lineCap="round";ctx.lineJoin="round";
  if((stroke.tip==="chisel"||stroke.tip==="brush")&&!stroke.erase){
    ctx.fillStyle=stroke.color||"#29202a";ctx.beginPath();
    tipSegment(stroke,from,to,s.width,s.height,tipPolyAdder(ctx));ctx.fill();ctx.restore();if(pages[index].classList.contains("baked"))composeSoon(index);return;
  }
  if(stroke.tip==="square"&&!stroke.erase){ctx.lineCap="square";ctx.lineJoin="miter";}
  ctx.beginPath();ctx.moveTo(from.x*s.width,from.y*s.height);ctx.lineTo(to.x*s.width,to.y*s.height);ctx.stroke();ctx.restore();
  if(pages[index].classList.contains("baked"))composeSoon(index);
}

// ===== Sayfa görüntü önbelleği =====
// Sayfalar baştan keskin kalitede (sharp ile aynı) çizilip saklanır: çevirme sonrası bulanık→keskin "titremesi" olmaz,
// komşu sayfalar boşta önceden hazırlanır, böylece çevirme hemen başlar.
// Bellek bol cihazda (ör. 8 GB tablet) daha çok sayfa hazır tutulur; çevirirken yeniden çizim beklenmez
// Sayfa görüntü önbelleği (piksel). Eskiden 70 milyon piksel (~280 MB) tutuyordu; açık sayfalar + komşuları için ~28 milyon yeter (~110 MB).
// Bellek tanılama: her modül window.__ajMem'e kendi ölçümünü (MB) ekler; window.ajandaMemStats() toplar
window.__ajMem=window.__ajMem||{};
window.ajandaMemStats=()=>{const o={};let t=0;for(const k in window.__ajMem){try{const v=+window.__ajMem[k]()||0;o[k]=Math.round(v*10)/10;t+=v;}catch(_){}}o.toplam=Math.round(t*10)/10;return o;};
window.__ajMem.sayfaGoruntu=()=>pcPix*4/1048576;
window.__ajMem.yaziOnbellek=()=>inkcPix*4/1048576;
window.__ajMem.sayfaTuval=()=>{let p=0;for(const c of document.querySelectorAll('.book canvas'))p+=c.width*c.height;return p*4/1048576;};
const AJ_MEM=(navigator.deviceMemory||4),PC_Q=1.25,PC_MAX=AJ_MEM>=4?18e6:10e6;let PC=new Map(),pcPix=0,pcDoc=null;
const pcSharpKey=(n,size)=>n+'|'+size.width+'x'+size.height+'|'+PC_Q.toFixed(2)+'|'+dpr();
// Bellek: önbellekten çıkan sayfa tuvalinin pikselleri hemen bırakılır (tuval belleği çöp toplamayı beklemesin).
// Kısa gecikme: bu tuvali o an kullanan çizim (await sonrası hemen, eşzamanlı) çoktan bitmiş olur.
// Önbellekten çıkan sayfa görüntüsünün pikselleri kısa süre sonra bırakılır (o an süren çizim/çevirme bitsin; yeniden eklendiyse dokunulmaz)
function pcFree(v){const c=v&&v.canvas;if(!c)return;const go=()=>{if(typeof turning!=="undefined"&&turning){setTimeout(go,300);return;}for(const e of PC.values())if(e&&e.canvas===c)return;c.width=c.height=0;};setTimeout(go,600);}
function pcTrim(keep,max){
  const lim=max==null?PC_MAX:max;
  for(const [k,v] of PC){if(pcPix<=lim)break;if(v.p||(keep&&keep.has(k)))continue;PC.delete(k);pcPix-=v.pix;pcFree(v);}
}
// Bellek: ekranda olmayan PDF sayfasının pdf.js iç önbellekleri (çözülmüş resimler, çizim komutları) bırakılır.
// Sayfa yeniden gerekirse pdf.js bunları kendisi yeniden hazırlar; görüntü aynı kalır. Çizim sürerken pdf.js temizliği erteler.
function releasePdfPage(page,n){try{if(!page||typeof page.cleanup!=="function")return;if(n!=null&&(n===current||n===current+1))return;page.cleanup();}catch(_){}}
window.ajandaReleasePdfPage=releasePdfPage;
async function pageBitmap(n,size){
  if(!pdf||n<1||n>pdf.numPages)return null;
  if(pcDoc!==pdf){PC.forEach(pcFree);PC=new Map();pcPix=0;pcDoc=pdf;}
  const key=pcSharpKey(n,size),hit=PC.get(key);
  if(hit){PC.delete(key);PC.set(key,hit);hit.t=performance.now();return hit.p?hit.p:hit;}
  const docRef=pdf;
  const p=(async()=>{
    const page=await docRef.getPage(n),unit=page.getViewport({scale:1});
    const fit=Math.min(size.width/unit.width,size.height/unit.height);
    const f=snapFit(size,(size.width-unit.width*fit)/2,(size.height-unit.height*fit)/2,unit.width*fit,unit.height*fit);
    let scale=fit*dpr()*PC_Q;const v1=page.getViewport({scale});if(v1.width*v1.height>20e6)scale*=Math.sqrt(20e6/(v1.width*v1.height));
    const vp=page.getViewport({scale}),c=document.createElement("canvas");
    c.width=Math.max(1,Math.ceil(vp.width));c.height=Math.max(1,Math.ceil(vp.height));
    await page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;
    releasePdfPage(page,n);
    return {canvas:c,fx:f.fx,fy:f.fy,fw:f.fw,fh:f.fh,pix:c.width*c.height,key};
  })();
  PC.set(key,{p});
  try{const r=await p;if(PC.get(key)&&PC.get(key).p===p&&pcDoc===docRef){r.t=performance.now();PC.set(key,r);pcPix+=r.pix;pcTrim(new Set([key]));window.ajandaMemCheck();}return r;}
  catch(e){if(PC.get(key)&&PC.get(key).p===p)PC.delete(key);throw e;}
}
window.ajandaPageBitmap=pageBitmap;
const pcVisible=()=>{const s=new Set();try{for(let i=0;i<2;i++)if(pages[i]&&!pages[i].hidden)s.add(pcSharpKey(current+i,pageSize(i)));}catch(_){}return s;};
window.ajandaMemRegister("pdf",()=>pcPix,()=>{const keep=pcVisible();for(const [k,v] of PC)if(!v.p&&!keep.has(k))return v.t||0;return Infinity;},
  ()=>{const keep=pcVisible();for(const [k,v] of PC)if(!v.p&&!keep.has(k)){PC.delete(k);pcPix-=v.pix;pcFree(v);return;}});
window.ajandaPageCacheClear=()=>{PC.forEach(pcFree);PC=new Map();pcPix=0;};
// Tek sayfayı yeniden çizer (ajandada dokunarak doldurulan alanlar): yeni görüntü hazır olunca eskisinin üstüne bir kerede konur,
// yakınlaşmışken keskin katman atılmaz. Böylece tüm sayfa yeniden yüklenmez, ekran titremez.
window.ajandaPageRefresh=async n=>{
  if(!pdf)return;
  PC.forEach(pcFree);PC=new Map();pcPix=0;
  const index=n===current?0:(n===current+1&&!pages[1].hidden?1:-1);
  if(index<0)return;
  const docRef=pdf,cur0=current,size=pageSize(index);
  let r=null;try{r=await pageBitmap(n,size);}catch(_){}
  if(!r||pdf!==docRef||current!==cur0){if(pdf===docRef&&current===cur0)await spread();return;}
  const canvas=pdfC[index],{fx,fy,fw,fh}=r;
  canvas.style.cssText=pdfCss(fx,fy,fw,fh,size);
  const cs=getComputedStyle(canvas),DR=window.devicePixelRatio||1,W=Math.max(1,Math.round((parseFloat(cs.width)||0)*DR)),H=Math.max(1,Math.round((parseFloat(cs.height)||0)*DR));
  const tw=W>1&&W<r.canvas.width?W:r.canvas.width,th=W>1&&W<r.canvas.width?H:r.canvas.height;
  if(canvas.width!==tw||canvas.height!==th){canvas.width=tw;canvas.height=th;}
  const cx=canvas.getContext("2d");cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality="high";cx.drawImage(r.canvas,0,0,tw,th);
  pageFit[index]={x:fx,y:fy,w:fw,h:fh};sharpKey[index]=pcSharpKey(n,size);paintSeam(index);snapBase(index);composeNow(index);window.__ajRenderGen=(window.__ajRenderGen||0)+1;
  if(hdState||zoom>1.01){hdGen++;scheduleTileRender(30);}
};
// Bellek: uygulama bir süre arka planda kalınca önbellekler küçültülür (sistem uygulamayı bellek için kapatmasın).
// Yalnızca ekrandaki sayfalar tutulur; geri dönünce komşu sayfalar boşta yeniden hazırlanır.
let bgTrimTimer=0;
function trimMemory(light){
  try{const keep=new Set();for(let i=0;i<2;i++)if(pages[i]&&!pages[i].hidden)keep.add(pcSharpKey(current+i,pageSize(i)));pcTrim(keep,0);}catch(_){}
  try{if(window.ajandaTurnCacheTrim)window.ajandaTurnCacheTrim();}catch(_){}
  try{if(window.studioTrimImages)window.studioTrimImages();}catch(_){}
  if(!light){try{if(window.ajandaAICut&&window.ajandaAICut.idleStop)window.ajandaAICut.idleStop();}catch(_){}}   // yapay zekâ iş parçacığı (boştaysa)
  // Yakınlaşırken (light) komşu sayfaların yazı görüntüsü hemen atılmaz: dolu sayfada yeniden çizmek saniyeler sürüyordu.
  // Yakınlaştırma katmanları da bütçede sayıldığı için bellek yetmezse bütçe en eskisinden başlayarak yine bırakır.
  if(!light){try{for(const k of [...INKC.keys()])if(k!==current&&k!==current+1)inkcDrop(k);}catch(_){}}
  else{try{window.ajandaMemCheck();}catch(_){}}
}
window.ajandaTrimMemory=trimMemory;
// Sticker resminin (daha büyük) kopyası hazır olunca ekrandaki sayfalar ve keskin katman yenilenir
window.ajandaObjImagesReady=()=>{if(!pdf)return;for(let i=0;i<2;i++)if(pages[i]&&!pages[i].hidden&&window.studioPageHasObjects&&window.studioPageHasObjects(current+i))composeSoon(i);if(hdState||zoom>1.01){hdGen++;scheduleTileRender(80);}};
// Arka plana geçince önce kayıt (yukarıda, hemen), kısa süre sonra önbellekler küçültülür: Android bellek ararken önce
// arka plandaki uygulamaları kapatır. Yedekleme işleri (bulut/klasör) bu temizlikten sonra başlar (cloud.js, klasor.js).
document.addEventListener("visibilitychange",()=>{clearTimeout(bgTrimTimer);bgTrimTimer=0;if(document.visibilityState==="hidden")bgTrimTimer=setTimeout(trimMemory,1500);else if(pdf)prefetchNeighbors();});
// Arka plan işleri (bulut/klasör yedeği) aynı anda değil sırayla ve temizlikten sonra çalışır (anlık bellek tepe yapmasın)
window.ajandaBgRun=fn=>(window.__ajBgQ=(window.__ajBgQ||Promise.resolve()).then(()=>new Promise(r=>setTimeout(r,3000))).then(()=>fn()).catch(()=>{}));
// Android bellek darlığı bildirimi (MainActivity.onTrimMemory → bu işlev). 5/10/15: uygulama önde ama bellek azalıyor;
// 20 ve üstü: uygulama arka planda. Her durumda ekranda olmayan her şey bırakılır; arka planda kayıt da hemen yapılır.
window.ajandaNativeTrim=level=>{
  level=+level||0;window.__ajTrimLast={level,t:Date.now()};
  if(level<20){try{memTrimLevel(level);}catch(_){}}
  if(level>=20||level===15){try{if(saveTimer)flushSave();}catch(_){}try{window.studioFlush&&window.studioFlush();}catch(_){}}
  if(level>=10||level===5&&document.visibilityState==="hidden")trimMemory();
  // ekranda gizli duran yakınlaştırma yardımcı katmanları da bırakılır (görünen keskin katmana dokunulmaz)
  if(level>=10&&!active){try{if(hdLiveC&&hdLiveC.style.display==="none")hdLiveC.width=hdLiveC.height=1;if(typeof hdSelC!=="undefined"&&hdSelC&&hdSelC.style.display==="none")hdSelC.width=hdSelC.height=1;}catch(_){}}
  try{window.ajandaMemCheck();}catch(_){}
};
// Ayarlar → Bellek durumu: önbelleklerin ve JS belleğinin anlık özeti
window.ajandaMemReport=()=>{
  const s=window.ajandaMemStats(),N={sayfaGoruntu:"Sayfa görüntüleri",yaziOnbellek:"Yazı önbelleği",sayfaTuval:"Ekrandaki sayfalar",stickerResim:"Sticker resimleri",yaprak:"Sayfa çevirme görüntüleri",yaprakGPU:"Sayfa çevirme (ekran kartı)",zoomKatman:"Yakınlaştırma katmanları"};
  const L=[];for(const k in s)if(k!=="toplam")L.push((N[k]||k)+": "+s[k]+" MB");L.push("Toplam önbellek: "+s.toplam+" MB");L.push("Bellek bütçesi: "+window.ajandaMemBudgetMB()+" MB / taban "+Math.round(MEM_BASE*4/1048576)+" MB (kullanılan "+Math.round(memTotal()*4/1048576)+" MB)");
  if(memNative){const G=v=>(v/1073741824).toFixed(1);L.push("Boş bellek (Android): "+G(memNative.avail)+" / "+G(memNative.total)+" GB"+(memNative.low?" (DAR)":""));}
  try{if(performance.memory)L.push("JavaScript: "+Math.round(performance.memory.usedJSHeapSize/1048576)+" MB");}catch(_){}
  L.push("Cihaz belleği: "+(navigator.deviceMemory?navigator.deviceMemory+" GB":"bilinmiyor"));
  const t=window.__ajTrimLast;if(t)L.push("Son sistem bellek uyarısı: seviye "+t.level+", "+Math.round((Date.now()-t.t)/60000)+" dk önce");
  return L.join("\n");
};
// Boşta komşu yaprakları hazırla (bir sonraki/önceki çevirme bekletmesin)
let pfTimer=0;
function prefetchNeighbors(){
  clearTimeout(pfTimer);
  pfTimer=setTimeout(async()=>{
    if(!pdf||zoom>1.01)return;
    if(turning){prefetchNeighbors();return;}   // çevirme sürerken ertelenir (bitince komşular yine hazırlanır)
    // Kapak ile açık kitapta sayfa boyutu farklıdır: son bilinen boyutlar kullanılır (window.__ajSizes)
    const S=window.__ajSizes||{};let want,slot;
    if(current===1&&!ajNC()&&!S.l){const wc=book.classList.contains('cover'),wh=pages[1].hidden;book.classList.remove('cover');pages[1].hidden=false;S.l=pageSize(0);S.r=pageSize(1);book.classList.toggle('cover',wc);pages[1].hidden=wh;window.__ajSizes=S;}
    if(current===1&&!ajNC()){if(!S.l||!S.l.width)return;const d=nextNumber();want=[d,d+1];slot=n=>n===d?S.l:S.r;}
    else{const lo=ajNC()?1:2;want=[current+2,current+3];if(current-2>=lo)want.push(current-2,current-1);slot=n=>pageSize(((n-current)%2+2)%2===0?0:1);
      if(current===2&&S.c&&!ajNC())want.push(1);}
    const slot0=slot;slot=n=>n===1&&current!==1?S.c:slot0(n);
    const keep=new Set([pcSharpKey(current,pageSize(0)),pcSharpKey(current+1,pageSize(1))]);
    for(const n of want)if(slot(n))keep.add(pcSharpKey(n,slot(n)));
    for(const n of want){
      if(!pdf||turning||zoom>1.01)return;
      if(n<1||n>pdf.numPages)continue;
      const sz=slot(n);if(!sz)continue;try{await pageBitmap(n,sz);}catch(_){}
      keep.add(pcSharpKey(n,sz));
      // komşu sayfanın fotoğraf stickerlarının küçük kopyaları da hazırlansın (çevirmede dev resim çözülmesin)
      if(n>=current-2&&n<=current+3&&window.studioPrepare){try{await window.studioPrepare([n]);}catch(_){}}
      if(!pdf||turning||zoom>1.01)return;
      // yakın komşunun yazısı da boşta hazırlanır (1 piksel okunarak çizim şimdi bitirilir, çevirmede beklenmez)
      if(n>=current-2&&n<=current+3&&!turning){try{const L=inkLayer(n,sz.width,sz.height);if(L)L.getContext("2d").getImageData(0,0,1,1);}catch(_){}}
      await new Promise(r=>setTimeout(r,30));
    }
    pcTrim(keep);
    if(window.ajandaTurnPrewarm)window.ajandaTurnPrewarm();
  },350);
}

// Sayfanın iç (cilt) kenarındaki rengi okur; sayfa zemini bu renge boyanır ki iki sayfanın birleştiği
// yarım pikselde açık renkli çizgi görünmesin (sayfalar artık üst üste binmiyor).
function edgeColor(src,inner){
  try{
    const w=src.width,h=src.height;if(w<3||h<3)return "";
    const x=inner==="R"?w-1:0,t=document.createElement("canvas");t.width=1;t.height=h;
    const c=t.getContext("2d",{willReadFrequently:true});c.drawImage(src,x,0,1,h,0,0,1,h);
    const d=c.getImageData(0,0,1,h).data,R=[],G=[],B=[];
    for(let y=Math.floor(h*.05);y<h*.95;y+=Math.max(1,Math.floor(h/60))){const i=y*4;if(d[i+3]<200)continue;R.push(d[i]);G.push(d[i+1]);B.push(d[i+2]);}
    if(!R.length)return "";const md=v=>v.sort((p,q)=>p-q)[v.length>>1];
    return `rgb(${md(R)},${md(G)},${md(B)})`;
  }catch(_){return "";}
}
window.ajandaEdgeColor=edgeColor;
function paintSeam(index){
  return;   // PDF iki yana taşırıldığı için gerekmiyor (sütun okumak GPU'yu bekletip çevirmeyi yavaşlatıyordu)

  const pg=pages[index];if(!pg)return;
  if(!document.body.classList.contains("pg-details")||book.classList.contains("cover")){pg.style.backgroundColor="";return;}
  const c=edgeColor(pdfC[index],index===0?"R":"L");pg.style.backgroundColor=c||"";
}
// Sayfa genişliği tam dolduruyorsa PDF iki yana 1px taşırılır (kenarda/cilt birleşiminde zemin çizgisi görünmesin).
// Oranı farklı (yanlarda boşluk kalan) sayfada taşırma yapılmaz; yoksa yazılar yana doğru yamulur.
function pdfBleed(fx,fw,size){return document.body.classList.contains("pg-details")&&!book.classList.contains("cover")&&fx<=0.5&&fw>=size.width-1;}
window.ajandaPdfBleed=(fx,fw,w)=>document.body.classList.contains("pg-details")&&fx<=0.5&&fw>=w-1;
function pdfCss(fx,fy,fw,fh,size){
  const t=`top:${fy/size.height*100}%;height:${fh/size.height*100}%`;
  return pdfBleed(fx,fw,size)?`position:absolute;left:-1px;width:calc(100% + 2px);top:${fy/size.height*100}%;height:calc(${fh/size.height*100}% + 1px);visibility:visible`:`position:absolute;left:${fx/size.width*100}%;width:${fw/size.width*100}%;${t};visibility:visible`;
}
/* ===== Tek yüzey: yazı ve stickerlar sayfanın kendi görüntüsüne işlenir =====
   PDF, el yazısı ve nesneler (seçili olan hariç) aynı tuvalde birleştirilir; ayrı katmanlar ekranda görünmez.
   Böylece zoom, kaydırma ve sayfa çevirmede yazı/sticker sayfadan hiç ayrışmaz. Yazarken yalnızca o anki çizgi
   canlı katmanda görünür, kalem kalkınca sayfaya işlenir. */
const pdfBase=[null,null],objLayer=[null,null];let composeRaf=0;const composeWant=new Set();
// Ekrandaki sayfa tuvalleri ve sayfa zemin/nesne kopyaları bırakılamaz ama bütçede sayılır: diğer önbellekler buna göre küçülür
window.ajandaMemRegister("ekran",()=>{let p=0;for(const c of document.querySelectorAll('.book canvas'))if(c.width>1)p+=c.width*c.height;for(const c of [...pdfBase,...objLayer])if(c&&c.width>1&&!c.isConnected)p+=c.width*c.height;return p;},()=>Infinity,()=>{});
function snapBase(index){
  const c=pdfC[index];if(!c.width||!c.height)return;
  let b=pdfBase[index];if(!b){b=document.createElement("canvas");pdfBase[index]=b;}
  if(b.width!==c.width||b.height!==c.height){b.width=c.width;b.height=c.height;}
  const x=b.getContext("2d");x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,b.width,b.height);x.drawImage(c,0,0);
  const f=pageFit[index],s=pageSize(index),bl=c.style.left==="-1px";
  // PDF tuvalinin sayfadaki yeri (sayfa koordinatı). Tuval sayfanın tamamını kaplamıyorsa (kenar boşluklu PDF) işleme yapılmaz.
  b.__geo=f?{L:bl?-1:f.x,T:f.y,CW:bl?s.width+2:f.w,CH:f.h+(bl?1:0),full:(bl||(f.x<=.5&&f.w>=s.width-1))&&f.y<=.5&&f.h>=s.height-1}:null;
}
function bakeOK(index){const b=pdfBase[index];return !!(b&&b.__geo&&b.__geo.full&&!pages[index].hidden&&b.width===pdfC[index].width);}
function composePage(index){
  const pg=pages[index];
  if(!bakeOK(index)){pg.classList.remove("baked");return false;}
  const c=pdfC[index],b=pdfBase[index],g0=b.__geo,x=c.getContext("2d"),n=current+index,s0=pageSize(index);
  // gerçek (kesirli) CSS sayfa ölçüsü: DOM'daki yüzde konumlarla birebir aynı yere çizmek için
  const cs=getComputedStyle(pg),s={width:parseFloat(cs.width)||s0.width,height:parseFloat(cs.height)||s0.height};
  const rx=s.width/Math.max(1,s0.width),ry=s.height/Math.max(1,s0.height),bl=g0.L===-1;
  const g={L:bl?-1:g0.L*rx,T:g0.T*ry,CW:bl?s.width+2:g0.CW*rx,CH:bl?(g0.CH-1)*ry+1:g0.CH*ry};
  const kx=c.width/g.CW,ky=c.height/g.CH;
  x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation="source-over";
  x.drawImage(b,0,0);
  if(window.studioPaintObjects&&window.studioPageHasObjects&&window.studioPageHasObjects(n)){
    // nesneler ayrı bir önbellek tuvalinde tutulur: yazarken her karede yeniden çizilmez, yalnızca değişince
    const sel=window.studioSelectedId?window.studioSelectedId():null;
    let pend=[];try{pend=window.studioPendingImages?window.studioPendingImages(n,s.width,s.height,kx):[];}catch(_){}
    const key=[n,c.width,c.height,g.L,g.T,g.CW,g.CH,sel,pend.length,window.studioPageSig?window.studioPageSig(n):Math.random()].join("|");
    let o=objLayer[index];
    if(!o){o=document.createElement("canvas");objLayer[index]=o;}
    if(o.__k!==key){
      if(o.width!==c.width||o.height!==c.height){o.width=c.width;o.height=c.height;}
      const ox=o.getContext("2d");ox.setTransform(1,0,0,1,0,0);ox.clearRect(0,0,o.width,o.height);
      ox.setTransform(kx,0,0,ky,-g.L*kx,-g.T*ky);
      try{window.studioPaintObjects(ox,n,s.width,s.height,sel);}catch(_){}
      o.__k=key;
      for(const im of pend)im.addEventListener("load",()=>composeSoon(index),{once:true});
    }
    x.setTransform(1,0,0,1,0,0);x.drawImage(o,0,0);
  }
  // yazı en üstte: stickerın üstüne yazılan kalem izi de görünür
  const ink=inkC[index];
  if(ink.width&&ink.height&&(strokes[n]||[]).length)x.drawImage(ink,0,0,ink.width,ink.height,-g.L*kx,-g.T*ky,s.width*kx,s.height*ky);
  pg.classList.add("baked");
  return true;
}
function composeSoon(index){
  if(index==null){composeWant.add(0);composeWant.add(1);}else composeWant.add(index);
  if(composeRaf)return;
  composeRaf=requestAnimationFrame(()=>{composeRaf=0;const s=[...composeWant];composeWant.clear();for(const i of s)composePage(i);});
}
function composeNow(index){if(composeRaf&&composeWant.has(index))composeWant.delete(index);composePage(index);}
window.ajandaCompose=i=>composeSoon(i);
window.ajandaComposeNow=()=>{for(let i=0;i<2;i++)composeNow(i);};
window.ajandaPageBaked=i=>pages[i]&&pages[i].classList.contains("baked");
async function renderBase(number,index) {
  dropHD();
  const canvas=pdfC[index];sharpKey[index]=null;
  if(number<1||number>pdf.numPages){
    canvas.width=canvas.height=1;canvas.getContext("2d").clearRect(0,0,1,1);pages[index].classList.remove("baked");return;
  }
  const documentRef=pdf,size=pageSize(index);
  const r=await pageBitmap(number,size);
  if(pdf!==documentRef||!r)return;
  // bu arada sayfa çevrildiyse (hızlı çevirme) eski sayfa bu yuvaya yazılmaz: yeni çağrı doğru sayfayı çizer
  if(number!==current+index||pages[index].hidden)return;
  const {fx,fy,fw,fh}=r;
  // Ekran pikseline birebir küçültülerek çizilir: Safari büyük tuvali ekranda kendi (daha yumuşak) süzgeciyle küçültüyordu;
  // sayfa çevirme katmanı ise yüksek kaliteyle küçülttüğü için katman kalkınca sayfa bir anlık bulanıklaşıp "titriyordu".
  canvas.style.cssText=pdfCss(fx,fy,fw,fh,size);
  const cs=getComputedStyle(canvas),DR=window.devicePixelRatio||1,W=Math.max(1,Math.round((parseFloat(cs.width)||0)*DR)),H=Math.max(1,Math.round((parseFloat(cs.height)||0)*DR));
  if(W>1&&W<r.canvas.width){
    canvas.width=W;canvas.height=H;const cx=canvas.getContext("2d");cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality="high";cx.drawImage(r.canvas,0,0,W,H);
  }else{canvas.width=r.canvas.width;canvas.height=r.canvas.height;canvas.getContext("2d").drawImage(r.canvas,0,0);}
  pageFit[index]={x:fx,y:fy,w:fw,h:fh};sharpKey[index]=pcSharpKey(number,size);paintSeam(index);snapBase(index);composeNow(index);window.__ajRenderGen=(window.__ajRenderGen||0)+1;
}

let hintEl=null,hintTimer=0,tileFailed=false;


// Ölçüm: yalnızca gerçek keskin katman çizimleri kaydedilir (index 1 çağrısı hemen döner, sayılmaz).
// Her kayıt: pdf (zemin + PDF), ink (yazı kaydı ve tarayıcının bu sırada yaptığı raster), compose (birleştirme; kalan raster
// burada ödenir), total (baştan sona), ok (katman ekrana geçti mi). Çizim davranışını değiştirmez; son 500 kayıt tutulur.
const hdStats=window.__ajHDStats=[];
function hdStatPush(m){m.total=performance.now()-m.t0;delete m.t0;hdStats.push(m);if(hdStats.length>500)hdStats.shift();}
async function renderVisibleTiles(index,pageNumber,version) {
  // Ekran çözünürlüğünde, ölçeklenmeyen tek katman: iOS'ta CSS ile büyütülen tuval bulanık kaldığı için
  // yakınlaşmış sayfa doğrudan ekran pikseli başına çizilir (her iki sayfa birlikte, index==0 iken).
  if(index!==0||!pdf||version!==renderVersion)return;
  const m={t0:performance.now(),kind:"tam",z:zoom,pdf:0,ink:0,compose:0,ok:false};
  try{
    const vr=book.parentElement.getBoundingClientRect(),ratio=hdRatioFor(vr),pl=hdStripPlan(vr,ratio);
    if(pl&&await hdRenderStrip(version,m,vr,ratio,pl))return;
    m.kind="tam";m.pdf=m.ink=m.compose=0;
    return await hdRenderFull(version,m);
  }finally{hdStatPush(m);}
}
// Keskin katman zemini: kapak rengindeki yuvarlak köşeli arka plan. ox/oy: hedef tuvalin görünüm tuvaline göre kayması
// (tam çizimde 0; şerit tuvalinde şeridin sol üst köşesinin eksisi). Tam çizim ve şerit aynı hesabı kullanır.
function hdPaintBg(ctx,vr,ratio,ox,oy){
  const br=book.getBoundingClientRect();
  ctx.fillStyle=(window.ajandaCover&&window.ajandaCover())||"#e2d9cc";{const rg=(window.ajandaCover&&window.ajandaCover())?7*zoom:0;{const x0=(br.left-vr.left-rg)*ratio+ox,y0=(br.top-vr.top-rg)*ratio+oy,w0=(br.width+2*rg)*ratio,h0=(br.height+2*rg)*ratio,r0=Math.min(w0/2,h0/2,(rg?17:8)*zoom*ratio);ctx.beginPath();ctx.moveTo(x0+r0,y0);ctx.arcTo(x0+w0,y0,x0+w0,y0+h0,r0);ctx.arcTo(x0+w0,y0+h0,x0,y0+h0,r0);ctx.arcTo(x0,y0+h0,x0,y0,r0);ctx.arcTo(x0,y0,x0+w0,y0,r0);ctx.closePath();ctx.fill();}}
}
// Sayfanın keskin katmandaki PDF yerleşimi (cihaz pikseli): x,y,w,h ve kırpma dikdörtgeni c. Sayfa hazır değilse null.
function hdPageGeom(i,vr,ratio,ox,oy){
  const fr=pageFit[i];if(!fr||!fr.w)return null;
  const r=pages[i].getBoundingClientRect();
  // sayfanın gerçek (kesirli) ekran boyutu kullanılır: DOM'daki görüntüyle birebir aynı yere çizilsin
  const ps=pageSize(i),zx=r.width/Math.max(1,ps.width),zy=r.height/Math.max(1,ps.height);
  const bl=pdfBleed(fr.x,fr.w,ps),zb=r.width/Math.max(1,parseFloat(getComputedStyle(pages[i]).width)||ps.width);
  // gerçek sayfadaki 1px taşmayla aynı geometri (yoksa zoomda keskin görüntü gelince yazılar hafifçe daralıp genişliyordu)
  const x=bl?(r.left-vr.left-zb)*ratio+ox:(r.left-vr.left+fr.x*zx)*ratio+ox,y=(r.top-vr.top+fr.y*zy)*ratio+oy,w=bl?(r.width+2*zb)*ratio:fr.w*zx*ratio,h=bl?(fr.h*zy+zb)*ratio:fr.h*zy*ratio;
  const c=bl?[(r.left-vr.left)*ratio+ox,(r.top-vr.top)*ratio+oy,r.width*ratio,r.height*ratio]:[x,y,w,h];
  return {x,y,w,h,c,r};
}
// ===== Kaydırmada yalnızca açılan şerit çizilir =====
// Keskin katman yalnızca kaydırıldıysa (yakınlık, sayfalar, yazılar ve nesneler aynı) zemin ve yazı katmanları tam cihaz
// pikseli kadar kaydırılır, yalnızca yeni açılan kenar şeritleri çizilir. Şeritler küçük ayrı tuvallerde hazırlanır; hepsi
// hazır olunca tek adımda (ekran arada boyanmadan) katmanlara işlenir. Yarıda kalırsa eski katman olduğu gibi kalır.
// Uygun değilse (kayma ekranın %30'undan büyük, yazı/nesne değişmiş, ekran boyu değişmiş...) eski yol: katman baştan çizilir.
// Şerit tuvali, kopyalanacak bölgeden HD_STRIP_PAD cihaz pikseli geniş çizilir ve eski görüntünün kenara yakın şeridi de
// yenisiyle değiştirilir: tuval kenarında tarayıcının (PDF ve yazı) kenar yumuşatması iç bölgeden farklı olabildiği için
// birleşme çizgisi her iki tuvalin de iç kısmına düşer (dikiş izi olmaz).
const HD_STRIP_MAX=.3,HD_STRIP_PAD=24;
function hdStripPlan(vr,ratio){
  if(!hdState||!hdState.hash||!hdBaseC||!hdInkL||!hdCanvas||settleRaf||flinging||active||pointers.size||turning)return null;
  if(book.classList.contains("hd-stale")||book.classList.contains("hd-live"))return null;
  if(hdState.z!==zoom||hdState.ratio!==ratio||hdState.cur!==current)return null;
  const W=Math.max(1,Math.ceil(vr.width*ratio)),H=Math.max(1,Math.ceil(vr.height*ratio));
  if(hdCanvas.width!==W||hdCanvas.height!==H||hdBaseC.width!==W||hdBaseC.height!==H||hdInkL.width!==W||hdInkL.height!==H)return null;
  for(let i=0;i<2;i++){
    if(!!pages[i].hidden!==!!hdState.hid[i])return null;if(pages[i].hidden)continue;
    const n=current+i;if((strokes[n]||[]).length!==(hdBaked[n]||0)||inkHash(n)!==hdState.hash[n])return null;
  }
  const fx=(panX-hdState.x)*ratio,fy=(panY-hdState.y)*ratio,dx=Math.round(fx),dy=Math.round(fy);
  if(!fx&&!fy)return null;
  const P=HD_STRIP_PAD;if((dx?Math.abs(dx)+3*P:0)*H+(dy?Math.abs(dy)+3*P:0)*W>HD_STRIP_MAX*W*H)return null;
  return {fx,fy,dx,dy,W,H};
}
async function hdRenderStrip(version,m,vr,ratio,pl){
  // Kayma tam cihaz pikseli değilse kaydırma en yakın piksele oturtulur (en çok yarım cihaz pikseli; gözle görülmez).
  // Böylece eski pikseller bulanıklaşmadan aynen taşınır. Oturtulan konum kenar sınırının dışına düşerse eski yol kullanılır.
  if(Math.abs(pl.fx-pl.dx)>1e-6||Math.abs(pl.fy-pl.dy)>1e-6){
    const nx=hdState.x+pl.dx/ratio,ny=hdState.y+pl.dy/ratio,t=targetPan(zoom,nx,ny);
    if(Math.abs(t.x-nx)>1e-6||Math.abs(t.y-ny)>1e-6)return false;
    panX=pl.dx?nx:hdState.x;panY=pl.dy?ny:hdState.y;writeTransform();clearTimeout(renderTimer);   // writeTransform yeni çizim kurar; bu çizim zaten sürüyor
  }
  m.kind="serit";
  const {dx,dy,W,H}=pl;
  if(!dx&&!dy){m.ok=true;return true;}
  const z=zoom,px0=panX,py0=panY,st0=hdState,gen0=hdGen,rects=[],P=HD_STRIP_PAD;
  // C: katmana kopyalanacak bölge (açılan şerit + P piksel eski görüntü), R: çizilen tuval (C'nin P piksel genişi, katman sınırında)
  const mk=(cx0,cy0,cx1,cy1)=>{cx0=Math.max(0,cx0);cy0=Math.max(0,cy0);cx1=Math.min(W,cx1);cy1=Math.min(H,cy1);if(cx1<=cx0||cy1<=cy0)return;
    const x0=Math.max(0,cx0-P),y0=Math.max(0,cy0-P),x1=Math.min(W,cx1+P),y1=Math.min(H,cy1+P);
    rects.push({x:x0,y:y0,w:x1-x0,h:y1-y0,C:{x:cx0-x0,y:cy0-y0,w:cx1-cx0,h:cy1-cy0}});};
  if(dx)mk(dx>0?0:W+dx-P,0,dx>0?dx+P:W,H);
  if(dy)mk(0,dy>0?0:H+dy-P,W,dy>0?dy+P:H);
  m.px=rects.reduce((s,R)=>s+R.w*R.h,0);m.dx=dx;m.dy=dy;m.C=rects.map(R=>[R.x+R.C.x,R.y+R.C.y,R.C.w,R.C.h]);
  try{if(saveTimer)flushSave();}catch(_){}
  const strips=[],free=()=>{for(const s of strips){hdFree(s.b);hdFree(s.i);}};
  const bakedNow={},hash0={};
  try{
    const tP=performance.now();
    for(const R of rects){
      const b=document.createElement("canvas");b.width=R.w;b.height=R.h;tmpTrack(b);const s={R,b,i:null};strips.push(s);
      const ctx=b.getContext("2d");hdPaintBg(ctx,vr,ratio,-R.x,-R.y);
      for(let i=0;i<2;i++){
        if(pages[i].hidden)continue;
        const g=hdPageGeom(i,vr,ratio,-R.x,-R.y);if(!g)continue;
        if(g.c[0]>=R.w||g.c[1]>=R.h||g.c[0]+g.c[2]<=0||g.c[1]+g.c[3]<=0)continue;   // sayfa bu şeride değmiyor
        const page=await pdf.getPage(current+i);if(version!==renderVersion){free();return true;}
        const sc=g.w/page.getViewport({scale:1}).width,viewport=page.getViewport({scale:sc});
        ctx.save();ctx.beginPath();ctx.rect(g.c[0],g.c[1],g.c[2],g.c[3]);ctx.clip();
        const task=page.render({canvasContext:ctx,viewport,transform:[1,0,0,g.h/Math.max(1,viewport.height),g.x,g.y]});tileTasks.push(task);
        try{await task.promise;}catch(e){ctx.restore();free();if(e?.name==="RenderingCancelledException")return true;window.__tileErr=String(e&&e.message||e).slice(0,60);tileFailed=true;return true;}
        tileDone(task);ctx.restore();
      }
    }
    m.pdf=performance.now()-tP;
    const nums=[0,1].filter(i=>!pages[i].hidden).map(i=>current+i);
    if(window.studioPrepare)await window.studioPrepare(nums);
    if(version!==renderVersion){free();return true;}
    hdSkipNow=window.studioSelectedId?window.studioSelectedId():null;
    const alive=()=>version===renderVersion&&!pointers.size&&!active;
    for(let i=0;i<2;i++){if(pages[i].hidden)continue;const n=current+i;hash0[n]=inkHash(n);bakedNow[n]=(strokes[n]||[]).length;}
    for(const s of strips){
      const R=s.R,c=document.createElement("canvas");c.width=R.w;c.height=R.h;tmpTrack(c);s.i=c;const lc=c.getContext("2d");
      for(let i=0;i<2;i++){
        if(pages[i].hidden)continue;
        const n=current+i,list=strokes[n]||[],r=pages[i].getBoundingClientRect(),size=pageSize(i);
        // şeridin sayfa koordinatındaki bölgesi (0–1): görünen alan ∩ şerit
        const L=vr.left+R.x/ratio,T=vr.top+R.y/ratio,Rr=vr.left+(R.x+R.w)/ratio,B=vr.top+(R.y+R.h)/ratio;
        const v={x0:(Math.max(r.left,vr.left,L)-r.left)/r.width,x1:(Math.min(r.right,vr.right,Rr)-r.left)/r.width,y0:(Math.max(r.top,vr.top,T)-r.top)/r.height,y1:(Math.min(r.bottom,vr.bottom,B)-r.top)/r.height};
        if(v.x1<v.x0||v.y1<v.y0)continue;
        lc.save();lc.beginPath();lc.rect((r.left-vr.left)*ratio-R.x,(r.top-vr.top)*ratio-R.y,r.width*ratio,r.height*ratio);lc.clip();
        lc.translate((r.left-vr.left)*ratio-R.x,(r.top-vr.top)*ratio-R.y);lc.scale(r.width/Math.max(1,size.width)*ratio,r.height/Math.max(1,size.height)*ratio);
        const tI=performance.now(),done=await hdPaintSliced(lc,list.slice(),size.width,size.height,v,alive);m.ink+=performance.now()-tI;
        lc.restore();
        if(!done){free();if(version===renderVersion)scheduleTileRender(180);return true;}
      }
    }
  }catch(e){free();console.warn("Keskin katman şeridi çizilemedi",e);window.__tileErr="şerit: "+String(e&&e.message||e).slice(0,50);return true;}
  if(version!==renderVersion||z!==zoom||px0!==panX||py0!==panY||hdState!==st0||!hdBaseC||!hdInkL||hdBaseC.width!==W||hdInkL.width!==W){free();return true;}
  if(active||[0,1].some(i=>!pages[i].hidden&&((strokes[current+i]||[]).length!==(bakedNow[current+i]||0)||inkHash(current+i)!==hash0[current+i]))){free();scheduleTileRender(450);return true;}
  // Tek adımda işlenir: ekrandaki katman (birazdan yeniden birleştirilecek) ara tuval olarak kullanılır, ek bellek açılmaz.
  const tC=performance.now(),k=hdCanvas.getContext("2d");
  const shift=(c,key)=>{
    k.save();k.setTransform(1,0,0,1,0,0);k.globalAlpha=1;k.globalCompositeOperation="source-over";k.clearRect(0,0,W,H);k.drawImage(c,dx,dy);k.restore();
    const x=c.getContext("2d");x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation="source-over";x.clearRect(0,0,W,H);x.drawImage(hdCanvas,0,0);
    for(const s of strips){const C=s.R.C;x.clearRect(s.R.x+C.x,s.R.y+C.y,C.w,C.h);x.drawImage(s[key],C.x,C.y,C.w,C.h,s.R.x+C.x,s.R.y+C.y,C.w,C.h);}x.restore();
  };
  shift(hdBaseC,"b");shift(hdInkL,"i");free();
  hdCanvas.style.transform="";hdPanClear();
  hdState={z,x:px0,y:py0,skip:hdSkipNow,ratio,cur:current,hid:st0.hid,hash:hash0};
  hdCompose(hdSkipNow);m.compose=performance.now()-tC;m.ok=true;
  try{window.ajandaMemCheck();}catch(_){}
  hdLiveClear();scrClear();hdSelKey="";if(window.ajandaHDSelSync)window.ajandaHDSelSync();
  if(gen0===hdGen){book.classList.remove("hd-stale");book.querySelectorAll(".studio-object.hd-dirty").forEach(e=>e.classList.remove("hd-dirty"));}else scheduleTileRender(300);
  window.__tileErr="";
  return true;
}
async function hdRenderFull(version,m) {
  // Bellek: yakınlaşınca ekran boyutunda keskin katmanlar açılır; bu sırada ekranda olmayan komşu sayfa görüntüleri
  // bırakılır (yakınlaşmışken sayfa çevrilmez; uzaklaşınca boşta yeniden hazırlanır)
  if(!zoomTrimmed){zoomTrimmed=true;try{trimMemory(true);}catch(_){}}
  // ağır çizimden önce bekleyen kayıt yazılır: çizim sürerken uygulama kapanırsa son yazılar kaybolmasın
  try{if(saveTimer)flushSave();}catch(_){}
  const vp=book.parentElement,vr=vp.getBoundingClientRect();
  if(!hdCanvas){
    hdCanvas=document.createElement("canvas");
    hdCanvas.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;visibility:hidden";
    // GPU bağlamı kaybolursa (bellek baskısı) içerik gider: katman düşürülür, bağlam geri gelince yeniden çizilir
    hdCanvas.addEventListener("contextlost",()=>{try{dropHD();}catch(_){}});hdCanvas.addEventListener("contextrestored",()=>{if(zoom>1.01)scheduleTileRender(100);});
    vp.insertBefore(hdCanvas,vp.firstChild);
  }
  const ratio=hdRatioFor(vr);
  // görünüm değiştiyse eski zemin/yazı tuvallerinin işi bitti: yenisi açılmadan bırakılır (bellek tepe yapmasın)
  if(!hdSameView())hdRelease();
  const st=document.createElement("canvas");st.width=Math.max(1,Math.ceil(vr.width*ratio));st.height=Math.max(1,Math.ceil(vr.height*ratio));tmpTrack(st);
  const ctx=st.getContext("2d");
  const tP=performance.now();
  hdPaintBg(ctx,vr,ratio,0,0);
  const z=zoom,px0=panX,py0=panY,hid=[!!pages[0].hidden,!!pages[1].hidden],cur0=current;
  for(let i=0;i<2;i++){
    if(pages[i].hidden)continue;
    const g=hdPageGeom(i,vr,ratio,0,0);if(!g)continue;
    const {x,y,w,h}=g;
    const page=await pdf.getPage(current+i);if(version!==renderVersion){hdFree(st);return;}
    const sc=w/page.getViewport({scale:1}).width,viewport=page.getViewport({scale:sc});
    ctx.save();ctx.beginPath();ctx.rect(g.c[0],g.c[1],g.c[2],g.c[3]);ctx.clip();
    const task=page.render({canvasContext:ctx,viewport,transform:[1,0,0,h/Math.max(1,viewport.height),x,y]});tileTasks.push(task);
    try{await task.promise;}catch(e){ctx.restore();hdFree(st);if(e?.name==="RenderingCancelledException")return;window.__tileErr=String(e&&e.message||e).slice(0,60);tileFailed=true;return;}
    tileDone(task);ctx.restore();
  }
  m.pdf=performance.now()-tP;
  // El yazısı ve çıkartmalar/metinler/şekiller de aynı keskin katmana çizilir (DOM'daki kopyaları gizlenir).
  // st = zemin (PDF), layer = el yazısı; ekrandaki katman bu ikisi + nesnelerden birleştirilir (ara kopya yok).
  const bakedNow={},gen0=hdGen,hash0={};let layer=null,ok=false;
  try{
    const nums=[0,1].filter(i=>!pages[i].hidden).map(i=>current+i);
    if(window.studioPrepare)await window.studioPrepare(nums);
    if(version!==renderVersion)return;
    layer=document.createElement("canvas");layer.width=st.width;layer.height=st.height;tmpTrack(layer);
    const lc=layer.getContext("2d");hdSkipNow=window.studioSelectedId?window.studioSelectedId():null;
    const alive=()=>version===renderVersion&&!pointers.size&&!active;
    for(let i=0;i<2;i++){
      if(pages[i].hidden)continue;
      const n=current+i,list=strokes[n]||[],r=pages[i].getBoundingClientRect(),size=pageSize(i);
      hash0[n]=inkHash(n);bakedNow[n]=list.length;
      // ekranda görünen bölge (sayfa koordinatında, 0–1)
      const v={x0:(Math.max(r.left,vr.left)-r.left)/r.width,x1:(Math.min(r.right,vr.right)-r.left)/r.width,y0:(Math.max(r.top,vr.top)-r.top)/r.height,y1:(Math.min(r.bottom,vr.bottom)-r.top)/r.height};
      if(v.x1<v.x0||v.y1<v.y0)continue;
      lc.save();lc.beginPath();lc.rect((r.left-vr.left)*ratio,(r.top-vr.top)*ratio,r.width*ratio,r.height*ratio);lc.clip();
      lc.translate((r.left-vr.left)*ratio,(r.top-vr.top)*ratio);lc.scale(r.width/Math.max(1,size.width)*ratio,r.height/Math.max(1,size.height)*ratio);
      const tI=performance.now(),done=await hdPaintSliced(lc,list.slice(),size.width,size.height,v,alive);m.ink+=performance.now()-tI;
      lc.restore();
      if(!done){if(version===renderVersion)scheduleTileRender(180);return;}
    }
    ok=true;
  }catch(e){console.warn("Keskin katmana not çizilemedi",e);window.__tileErr="notlar: "+String(e&&e.message||e).slice(0,50);return;}
  finally{if(!ok){hdFree(st);hdFree(layer);}}
  if(version!==renderVersion||z!==zoom||px0!==panX||py0!==panY){hdFree(st);hdFree(layer);return;}
  // Katman hazırlanırken kalemle çizgi başladı/bittiyse ya da çizgiler değiştiyse (geri al, silgi, taşıma) keskin katman eksik kalır: sonra yeniden çiz.
  if(active||[0,1].some(i=>!pages[i].hidden&&((strokes[current+i]||[]).length!==(bakedNow[current+i]||0)||inkHash(current+i)!==hash0[current+i]))){hdFree(st);hdFree(layer);scheduleTileRender(450);return;}
  hdRelease();
  hdCanvas.width=st.width;hdCanvas.height=st.height;hdCanvas.style.transform="";hdPanClear();
  hdCanvas.style.visibility="visible";book.classList.add("hd-on");
  hdState={z,x:px0,y:py0,skip:hdSkipNow,ratio,cur:cur0,hid,hash:hash0};hdBaked=bakedNow;hdBaseC=st;hdInkL=layer;tmpUntrack(st);tmpUntrack(layer);
  {const tC=performance.now();hdCompose(hdSkipNow);m.compose=performance.now()-tC;m.ok=true;}try{window.ajandaMemCheck();}catch(_){}   // yeni katmanlar bütçeye girdi: gerekirse ekranda olmayanlar bırakılır
  hdLiveClear();scrClear();hdSelKey="";if(window.ajandaHDSelSync)window.ajandaHDSelSync();
  if(gen0===hdGen){book.classList.remove("hd-stale");book.querySelectorAll(".studio-object.hd-dirty").forEach(e=>e.classList.remove("hd-dirty"));}else scheduleTileRender(300);
  if(book.classList.contains("hd-live")){book.classList.remove("hd-live");redrawInk();}
  window.__tileErr="";window.__tileInfo=st.width+"x"+st.height+" r"+ratio;
}

// Keskin katmanda henüz olmayan çizgi varsa canlı (ink) katman görünür kalsın: yazı bitince kaybolmasın.
// Keskin katmanda henüz olmayan çizgiler doğrudan keskin katmana (yazı en üstte olduğu için üstüne) çizilir.
// Katman o an kaydırılmış/ölçeklenmişse bırakılır: altındaki sayfa görüntüsü zaten tüm yazıyı içerir; sonra yeniden çizilir.
function ensureInkLive(){
  if(!hdState)return;
  let need=false;
  for(let k=0;k<2;k++){if(!pages[k].hidden&&(strokes[current+k]||[]).length>(hdBaked[current+k]||0))need=true;}
  if(!need)return;
  if(!hdSameView()){dropHD();scheduleTileRender(300);return;}
  for(let k=0;k<2;k++){
    if(pages[k].hidden)continue;
    const n=current+k,rest=(strokes[n]||[]).slice(hdBaked[n]||0);
    for(const st of rest)if(!st.erase)hdPaintStroke(k,st);
    hdBaked[n]=(strokes[n]||[]).length;
  }
}
function inkResizeIfNeeded(){
  if(active)return;
  for(let i=0;i<2;i++){
    if(pages[i].hidden)continue;
    const c=inkC[i],s=pageSize(i),r=inkRatio(s),w=Math.max(1,Math.round(s.width*r)),h=Math.max(1,Math.round(s.height*r));
    if(c.width!==w||c.height!==h)drawInk(i,current+i);
  }
}
function redrawInk(){if(active)return;for(let i=0;i<2;i++)if(!pages[i].hidden)drawInk(i,current+i);}

async function renderSharpPage(index,pageNumber,version) {
  if(!pdf||version!==renderVersion||pages[index].hidden)return;
  if(sharpTasks[index]){try{sharpTasks[index].cancel();}catch(_){}sharpTasks[index]=null;}
  const page=await pdf.getPage(pageNumber);if(version!==renderVersion)return;
  const canvas=pdfC[index],size=pageSize(index),unit=page.getViewport({scale:1});
  const fit=Math.min(size.width/unit.width,size.height/unit.height);
  const {fx,fy,fw:cssWidth,fh:cssHeight}=snapFit(size,(size.width-unit.width*fit)/2,(size.height-unit.height*fit)/2,unit.width*fit,unit.height*fit);
  const quality=Math.max(1.5,Math.min(2.2,zoom*1.5)),key=pageNumber+'|'+size.width+'x'+size.height+'|'+quality.toFixed(2)+'|'+dpr();
  if(sharpKey[index]===key)return;
  const scale=fit*dpr()*quality,pixels=page.getViewport({scale}).width*page.getViewport({scale}).height;
  const PXMAX=window.__ajSafe?8e6:2e7,safeScale=pixels>PXMAX?scale*Math.sqrt(PXMAX/pixels):scale,finalViewport=page.getViewport({scale:safeScale});
  const staging=document.createElement("canvas");staging.width=Math.max(1,Math.ceil(finalViewport.width));staging.height=Math.max(1,Math.ceil(finalViewport.height));tmpTrack(staging);
  const task=page.render({canvasContext:staging.getContext("2d"),viewport:finalViewport});sharpTasks[index]=task;
  try{
    await task.promise;
    if(version===renderVersion&&pageNumber===current+index&&!pages[index].hidden){
      canvas.style.cssText=pdfCss(fx,fy,cssWidth,cssHeight,size);
      const cs=getComputedStyle(canvas),DR=window.devicePixelRatio||1,W=Math.max(1,Math.round((parseFloat(cs.width)||0)*DR)),H=Math.max(1,Math.round((parseFloat(cs.height)||0)*DR));
      if(W>1&&W<staging.width){canvas.width=W;canvas.height=H;const cx=canvas.getContext("2d");cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality="high";cx.drawImage(staging,0,0,W,H);}
      else{canvas.width=staging.width;canvas.height=staging.height;canvas.getContext("2d").drawImage(staging,0,0);}pageFit[index]={x:fx,y:fy,w:cssWidth,h:cssHeight};sharpKey[index]=key;paintSeam(index);snapBase(index);composeNow(index);window.__ajRenderGen=(window.__ajRenderGen||0)+1;
    }
  }catch(e){if(e?.name!=="RenderingCancelledException")console.warn("PDF yeniden çizilemedi",e);}
  finally{if(sharpTasks[index]===task)sharpTasks[index]=null;tmpUntrack(staging);staging.width=staging.height=0;}
}

function scheduleTileRender(delay=320) {
  clearTimeout(renderTimer);
  renderTimer=setTimeout(async()=>{
    if(!pdf||turning)return;
    if(pointers.size>0||active){scheduleTileRender(180);return;}
    const version=++renderVersion;cancelTiles();tileFailed=false;
    const zoomed=zoom>1.01;
    try{
      // Yakınlaşmışken önce görünen bölge keskin çizilir; sonra tüm sayfa temel görüntüsü yenilenir.
      if(zoom>=TILE_FROM_ZOOM){
        for(let i=0;i<2;i++){
          if(pages[i].hidden)continue;
          await renderVisibleTiles(i,current+i,version);if(version!==renderVersion)return;
        }
      }
      if(zoom<TILE_FROM_ZOOM){
        scrClear();
        document.querySelectorAll(".pdfTiles").forEach(n=>n.remove());
        for(let i=0;i<2;i++){
          if(pages[i].hidden)continue;
          await renderSharpPage(i,current+i,version);if(version!==renderVersion)return;
        }
      }
      inkResizeIfNeeded();
    }finally{
      if(version===renderVersion){
        // Hareket bitti: will-change kapanır, tarayıcı yeni ölçekte yeniden çizer.
        if(!pointers.size&&!settleRaf)requestAnimationFrame(()=>{if(!pointers.size&&!settleRaf)writeTransform();});
      }
    }
  },delay);
}

async function spread() {
  if(!pdf)return;
  // Kapaksız defterde açılımlar 1–2, 3–4… (sol sayfa hep tek numara)
  if(ajNC()&&current%2===0)current--;
  const cover=current===1&&!ajNC();book.classList.toggle("cover",cover);pages[1].hidden=cover;
  await renderBase(current,0);drawInk(0,current);
  if(!cover){await renderBase(current+1,1);drawInk(1,current+1);}
  $("pageLabel").textContent=pdf.numPages+" sayfa";
  $("spreadLabel").textContent=cover?"1":current+" – "+Math.min(current+1,pdf.numPages);
  $("prevBtn").disabled=current<=1;$("nextBtn").disabled=cover?pdf.numPages<2:current+1>=pdf.numPages;
  if(current>1||ajNC()){resumeTo=0;try{localStorage.setItem('ajanda-lastpage-v1',String(current));}catch(_){}}
  {const S=window.__ajSizes||(window.__ajSizes={});if(cover)S.c=pageSize(0);else{S.l=pageSize(0);S.r=pageSize(1);}}
  try{jSeeVisible();}catch(_){}
  captureBaseRect();scheduleTileRender(100);prefetchNeighbors();
}

async function openPDF(file) {
  if(!file)return;
  try{
    $("pageLabel").textContent="PDF açılıyor...";
    if(pdf){try{await pdf.destroy();}catch(_){}}
    pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    if(window.ajandaWrapPdf)pdf=await window.ajandaWrapPdf(pdf);
    // Yazılar IndexedDB'den belleğe yüklenmeden okunmasın (library.js)
    if(window.ajandaInkReady){try{await window.ajandaInkReady;}catch(_){}}
    current=1;window.__ajSizes={};if(window.ajandaInkCacheClear)window.ajandaInkCacheClear();loadNotes();undo=[];redoStack=[];resumeTo=readLast();if(ajNC()){if(resumeTo)current=resumeTo;resumeTo=0;}
    $("welcome").hidden=true;$("reader").hidden=false;
    resetZoom();await spread();
  }catch(e){console.error(e);if(window.ajandaInfo)window.ajandaInfo("PDF açılamadı",String(e&&e.message||e));else alert("PDF açılamadı: "+e.message);}
}

$("pdfInput").addEventListener("change",e=>openPDF(e.target.files[0]));
$("welcomeInput").addEventListener("change",e=>openPDF(e.target.files[0]));
let resumeTo=0;
// Kapaksız defter (library.js'teki nocover işareti): ilk sayfa kapak gibi tek başına değil, 1–2 açılımıyla açılır
function ajNC(){return !!window.__ajNoCover;}
function readLast(){try{const n=parseInt(localStorage.getItem('ajanda-lastpage-v1')||'0',10);if(ajNC())return n>1&&n<=pdf.numPages?(n%2?n:n-1):0;if(!(n>2)||n>=pdf.numPages)return 0;return n%2?n-1:n;}catch(_){return 0;}}
function nextNumber(){if(ajNC())return current+2;return current===1?(resumeTo>=2&&resumeTo<pdf.numPages?resumeTo:2):current+2;}
function previousNumber(){if(ajNC())return current-2;return current===2?1:current-2;}

function compositePage(index,paper) {
  const s0=pageSize(index),s=s0,ratio=Math.min(window.devicePixelRatio||1,3),c=document.createElement("canvas");
  c.width=Math.max(1,Math.round(s.width*ratio));c.height=Math.max(1,Math.round(s.height*ratio));
  const x=c.getContext("2d"),fr=pageFit[index];
  if(paper){x.fillStyle=paper;x.fillRect(0,0,c.width,c.height);}
  const baked=pages[index].classList.contains("baked");
  if(fr&&fr.w&&pdfBleed(fr.x,fr.w,s0)){const ky=s.height/Math.max(1,s0.height);x.drawImage(pdfC[index],-1*ratio,fr.y*ky*ratio,(s.width+2)*ratio,(fr.h*ky+1)*ratio);}   // gerçek kitaptaki 1px taşmayla aynı
  else if(fr&&fr.w){const kx=s.width/Math.max(1,s0.width),ky=s.height/Math.max(1,s0.height);x.drawImage(pdfC[index],fr.x*kx*ratio,fr.y*ky*ratio,fr.w*kx*ratio,fr.h*ky*ratio);}
  else x.drawImage(pdfC[index],0,0,c.width,c.height);
  if(!baked)x.drawImage(inkC[index],0,0,c.width,c.height);
  c.__baked=baked;return c;
}

// Yedek: asıl sayfa çevirme animasyonu pageturn.js'te (yüklenemezse sayfa doğrudan değişir)
async function animatePageTurn(direction) {
  if(!pdf||turning||active)return;
  const destination=direction==="next"?nextNumber():previousNumber();
  if(destination<1||destination>pdf.numPages)return;
  turning=true;
  try{current=destination;resetZoom();await spread();}finally{turning=false;}
}

$("nextBtn").addEventListener("click",()=>animatePageTurn("next"));
$("prevBtn").addEventListener("click",()=>animatePageTurn("prev"));

/* Notein benzeri kalem profilleri ve araç modları */
function setToolMode(mode) {
  tool=mode;
  const map={pen:"penBtn",eraser:"eraserBtn",select:"selectBtn",hand:"handBtn"};
  Object.values(map).forEach(id=>$(id)?.classList.remove("active"));
  if(map[mode])$(map[mode])?.classList.add("active");
}

function redrawHistoryPage(number,keepHD) {
  // keepHD: keskin katman kalır (bulanık görüntüye düşmez), hemen yeniden çizilir
  if(hdState){if(keepHD&&hdInkOK())scheduleTileRender(0);else{dropHD();scheduleTileRender(450);}}
  const i=number-current;
  if(i>=0&&i<2&&!pages[i].hidden)drawInk(i,number);
}

/* Gerçek silgi: silginin geçtiği yerlerdeki çizgi noktaları verinin içinden çıkarılır (çizgiler bölünür).
   Yalnızca el yazısı silinir; PDF sayfası hiçbir zaman etkilenmez. Geri al ile tek adımda geri gelir. */
const CUT=new WeakMap();
function realErase(number,er,index){
  const list=strokes[number];if(!list)return;
  const k=list.lastIndexOf(er);if(k<0)return;
  const others=list.slice(0,k).concat(list.slice(k+1));
  const S=pageSize(index),W=S.width||1,H=S.height||1;
  const R0=Math.max(.5,Number(er.width)||3)*2;
  const ep=er.points.map(p=>[p.x*W,p.y*H]);
  let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9;for(const [x,y] of ep){bx0=Math.min(bx0,x);by0=Math.min(by0,y);bx1=Math.max(bx1,x);by1=Math.max(by1,y);}
  const d2seg=(px,py,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=t<0?0:t>1?1:t;const qx=ax+t*dx-px,qy=ay+t*dy-py;return qx*qx+qy*qy;};
  const hit=(x,y,r)=>{const r2=r*r;if(ep.length===1){const dx=x-ep[0][0],dy=y-ep[0][1];return dx*dx+dy*dy<=r2;}
    for(let i=1;i<ep.length;i++)if(d2seg(x,y,ep[i-1][0],ep[i-1][1],ep[i][0],ep[i][1])<=r2)return true;return false;};
  let changed=false;const out=[];
  for(const st of others){
    if(st.erase||st.cut||!st.points||!st.points.length){out.push(st);continue;}
    const sw=Math.max(.5,Number(st.width)||3),r=R0+sw*.35,m=r+sw;
    let sx0=1e9,sy0=1e9,sx1=-1e9,sy1=-1e9;for(const p of st.points){const x=p.x*W,y=p.y*H;if(x<sx0)sx0=x;if(y<sy0)sy0=y;if(x>sx1)sx1=x;if(y>sy1)sy1=y;}
    if(sx1<bx0-m||sx0>bx1+m||sy1<by0-m||sy0>by1+m){out.push(st);continue;}
    // Seyrek noktalar (düz çizgi, şekil) silinebilsin diye çizgi sık noktalarla yeniden örneklenir.
    const P=[];const step=Math.max(1,Math.min(3,sw*.5));
    for(let i=0;i<st.points.length;i++){const a=st.points[i];
      if(i){const b=st.points[i-1],dx=(a.x-b.x)*W,dy=(a.y-b.y)*H,n=Math.floor(Math.hypot(dx,dy)/step);
        for(let j=1;j<n;j++){const t=j/n,q={x:r5(b.x+(a.x-b.x)*t),y:r5(b.y+(a.y-b.y)*t),_r:1};if(a.pr!=null&&b.pr!=null)q.pr=Math.round((b.pr+(a.pr-b.pr)*t)*100)/100;else if(a.pr!=null)q.pr=a.pr;P.push(q);}}
      P.push(a);}
    const keep=P.map(p=>!hit(p.x*W,p.y*H,r));
    if(keep.every(Boolean)){out.push(st);continue;}
    changed=true;
    // Ara (yeniden örneklenmiş) noktalar yalnızca kesik uçlarda kalır: nokta aralığı değişmesin, fırça/basınç kalınlığı aynı kalsın.
    const strip=r=>r.filter((q,i)=>!q._r||i===0||i===r.length-1).map(q=>{if(!q._r)return q;const o={...q};delete o._r;return o;});
    let run=[];const flush=()=>{if(run.length>=2||(run.length===1&&st.points.length===1)){const c=Object.assign({},st,{points:strip(run),cp:1});delete c._s;delete c._ratio;delete c._snapped;out.push(c);}run=[];};
    for(let i=0;i<P.length;i++){if(keep[i])run.push(P[i]);else flush();}flush();
  }
  const u=undo.lastIndexOf(number);
  if(!changed){strokes[number]=others;if(u>=0)undo.splice(u,1);return;}
  const mark={cut:true,points:[]};CUT.set(mark,others);
  strokes[number]=out.concat([mark]);
}

function undoLastStroke() {
  const number=undo.pop();
  if(number===undefined||!strokes[number]?.length)return;
  const stroke=strokes[number].pop();
  if(stroke&&stroke.cut){ // gerçek silme geri alınır: sayfanın silmeden önceki çizgileri geri gelir
    const prev=CUT.get(stroke);redoStack.push({number,stroke,next:strokes[number].slice()});
    if(prev)strokes[number]=prev.slice();
    save();redrawHistoryPage(number,true);return;
  }
  redoStack.push({number,stroke});
  save();redrawHistoryPage(number,true);
}

function redoLastStroke() {
  const entry=redoStack.pop();
  if(!entry)return;
  if(!strokes[entry.number])strokes[entry.number]=[];
  if(entry.next)strokes[entry.number]=entry.next.concat([entry.stroke]);
  else strokes[entry.number].push(entry.stroke);
  undo.push(entry.number);
  // yalnızca çizgi geri geliyorsa: keskin katmana doğrudan işlenir (bekleme/titreme yok)
  const ri=entry.number-current;
  if(!entry.next&&!entry.stroke.erase&&hdInkOK()&&ri>=0&&ri<2&&!pages[ri].hidden&&(hdBaked[entry.number]||0)===strokes[entry.number].length-1){
    save();inkAppend(ri,entry.number,entry.stroke);if(hdPaintStroke(ri,entry.stroke))hdBaked[entry.number]=strokes[entry.number].length;else ensureInkLive();return;
  }
  save();redrawHistoryPage(entry.number,true);
}

function setPenProfile(kind) {
  const profiles={
    fountain:{kind:"fountain",opacity:1,widthFactor:1},
    ballpoint:{kind:"ballpoint",opacity:1,widthFactor:.9},
    fine:{kind:"fine",opacity:1,widthFactor:.6},
    pencil:{kind:"pencil",opacity:.72,widthFactor:1.15},
    marker:{kind:"marker",opacity:.82,widthFactor:2.1},
    highlighter:{kind:"highlighter",opacity:.27,widthFactor:4}
  };
  penProfile=profiles[kind]||profiles.fountain;
  setToolMode("pen");
  document.querySelectorAll("[data-pen-profile], [data-preset]").forEach(b=>{
    const preset=b.dataset.penProfile||b.dataset.preset;
    b.classList.toggle("active",preset===kind);
  });
}

function installNoteinTools() {
  const undoButton=$("undoBtn");
  if(!undoButton)return;
  const insertAfter=(reference,id,title,glyph,handler)=>{
    if($(id))return $(id);
    const b=document.createElement("button");
    b.type="button";b.id=id;b.className=reference.className;b.title=title;b.textContent=glyph;
    b.addEventListener("click",handler);reference.insertAdjacentElement("afterend",b);return b;
  };
  let last=undoButton;
  last=insertAfter(last,"redoBtn","İleri al","↷",redoLastStroke);
  last=insertAfter(last,"selectBtn","Seç: yazı ve çizimlerin etrafını çiz","⌖",()=>setToolMode("select"));
  last=insertAfter(last,"handBtn","El / sayfayı taşı","✋",()=>setToolMode("hand"));
  // index.html zaten kalem profil düğmelerini içeriyor; yenilerini üretme.
  document.querySelectorAll("[data-preset]").forEach(button=>{
    const kind=button.dataset.preset;
    button.addEventListener("click",()=>setPenProfile(kind));
  });
  const color=$("penColor"),size=$("penSize");
  if(color&&!$("penOpacity")){
    const label=document.createElement("label");
    label.id="penOpacityWrap";label.title="Kalem saydamlığı";
    label.style.cssText="display:inline-flex;align-items:center;gap:5px;padding:0 8px;font-size:12px";
    label.innerHTML='α <input id="penOpacity" type="range" min="10" max="100" value="100" style="width:64px">';
    (size?.parentElement||color.parentElement).appendChild(label);
    $("penOpacity").addEventListener("input",e=>penProfile={...penProfile,opacity:Number(e.target.value)/100});
  }
}

installNoteinTools();


/* Kalemi çizgi sonunda basılı tutunca düz çizgi / elips'e dönüştürme */
let holdTimer=0;
function trySnap(index){
  const st=active;if(!st||activePage?.index!==index||!isRoundPen(st)||st._snapped||st.points.length<8)return;
  if(window.ajandaInk.snap===false)return;
  const s=pageSize(index),P=st.points.map(p=>({x:p.x*s.width,y:p.y*s.height}));
  let L=0;for(let i=1;i<P.length;i++)L+=Math.hypot(P[i].x-P[i-1].x,P[i].y-P[i-1].y);
  const a=P[0],b=P[P.length-1],d=Math.hypot(b.x-a.x,b.y-a.y);
  let minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;for(const p of P){minx=Math.min(minx,p.x);miny=Math.min(miny,p.y);maxx=Math.max(maxx,p.x);maxy=Math.max(maxy,p.y);}
  const bw=maxx-minx,bh=maxy-miny;let np=null;
  if(L>40&&d/L>.93){ // düz çizgi
    let dev=0;for(const p of P){dev=Math.max(dev,Math.abs((b.x-a.x)*(a.y-p.y)-(a.x-p.x)*(b.y-a.y))/Math.max(1,d));}
    if(dev<Math.max(6,d*.06)){np=[a,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},b];}
  }else if(L>90&&d<Math.max(bw,bh)*.3&&bw>20&&bh>20){ // kapalı şekil → elips
    const cx=(minx+maxx)/2,cy=(miny+maxy)/2,rx=bw/2,ry=bh/2;let err=0;
    for(const p of P){const r=Math.hypot((p.x-cx)/rx,(p.y-cy)/ry);err+=Math.abs(r-1);}
    if(err/P.length<.16){np=[];for(let i=0;i<=72;i++){const t=i/72*Math.PI*2;np.push({x:cx+rx*Math.cos(t),y:cy+ry*Math.sin(t)});}}
  }
  if(!np)return;
  st.points=np.map(p=>({x:r5(Math.max(0,Math.min(1,p.x/s.width))),y:r5(Math.max(0,Math.min(1,p.y/s.height)))}));
  st.ps=0;st._snapped=true;
  liveRestart(index,st);liveStep(index,st);
}
inkC.forEach((canvas,index)=>{
  canvas.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="pen")return;
    if(tool==="select"||tool==="hand"||window.ajandaReading)return;
    e.preventDefault();e.stopPropagation();
    if(!pdf||turning||pages[index].hidden)return;
    canvas.setPointerCapture(e.pointerId);
    const number=current+index;
    // silgi de keskin katmanda çalışır: çizgiler silerken anında (bulanıklaşmadan) kaybolur
    // ekran katmanında bekleyen çizgi varsa keskin katman yolu kullanılmaz (o çizgiler keskin katmanda henüz yok)
    const viaHD=!scrState&&hdInkOK()&&(tool!=="eraser"||!!hdInkL);
    // Yakınlaşmışken keskin katman hazır değilse kalem yine ekran pikselinde çizer (bulanık sayfa tuvaline düşmez).
    const tip0=tool==="eraser"?"round":(window.penTipFor?window.penTipFor(penProfile.kind):"round");
    const viaScr=!viaHD&&tool!=="eraser"&&(!tip0||tip0==="round")&&zoom>=TILE_FROM_ZOOM&&!!book.parentElement;
    if(viaHD||viaScr){}
    // Keskin katman o an kullanılamıyorsa kaldırılır: altındaki sayfa görüntüsü tüm yazıyı içerir, canlı çizgi onun üstünde görünür.
    // (Eskiden el yazısı katmanı geçici olarak yarım bırakılıyordu; sayfa görüntüsü bundan etkilenince yazılar bir süre kayboluyordu.)
    else if(hdState)dropHD();
    else scrClear();
    active={
      erase:tool==="eraser",
      color:$("penColor").value,
      width:Number($("penSize").value)*penProfile.widthFactor,
      opacity:penProfile.opacity,
      profile:penProfile.kind,
      tip:tip0,
      ps:tool==="eraser"?0:Math.min(1,(PRESS_BASE[penProfile.kind]??.4)*window.ajandaInk.pressure),
      points:[]
    };
    // Kaleme özgü ayarlar (kalem panelinden): basınç, stabilizasyon, çizgi stili, düz çizgi
    const po=tool!=="eraser"&&window.ajandaPenOpt?window.ajandaPenOpt(penProfile.kind):null;
    if(po){active.ps=po.ps;active._sm=po.smooth;if(po.dash&&po.dash!=="solid"){active.dash=po.dash;active.ps=0;}if(po.straight){active.straight=true;active.ps=0;}}
    if(!active.erase)active.pv=1;   // yeni çizgi: kalıcı kalınlık yazarken görünenle aynı (eski notlar etkilenmez)
    activePage={index,number};
    const p=inkPoint(e,index,active.tip==="brush"||active.ps>0);active.points.push(p);
    if(!strokes[number])strokes[number]=[];
    strokes[number].push(active);undo.push(number);redoStack=[];
    if(viaHD){hdLiveBegin(index,active);if(active.erase)hdEraseTrail(index,active);}
    else if(viaScr)scrBegin(index,active);
    else if(isRoundPen(active))liveBegin(index,active);else drawLiveSegment(index,p,p,active);
  });

  const handlePenMove=e=>{
    if(e.pointerType!=="pen"||!active||activePage?.index!==index)return;
    e.stopPropagation();
    if(active._snapped)return;
    clearTimeout(holdTimer);if(isRoundPen(active)&&!active.straight&&!active.dash)holdTimer=setTimeout(()=>trySnap(index),560);
    let samples=e.getCoalescedEvents?e.getCoalescedEvents():[e];if(!samples||!samples.length)samples=[e];
    for(const sample of samples){
      const p=inkPoint(sample,index,active.tip==="brush"||active.ps>0),previous=active.points[active.points.length-1];
      const sm=active._sm!=null?active._sm:window.ajandaInk.smooth;
      if(sm>0&&previous&&!active.straight){active._raw={...p};p.x=r5(previous.x+(p.x-previous.x)*(1-sm));p.y=r5(previous.y+(p.y-previous.y)*(1-sm));}
      if(active.straight){active.points.length=1;}
      active.points.push(p);
      if(!isRoundPen(active)&&!active._hd)drawLiveSegment(index,previous,p,active);
    }
    if(active._hd&&active.erase)hdEraseTrail(index,active);
    else if(isRoundPen(active))liveStep(index,active);
  };
  if("onpointerrawupdate"in window)canvas.addEventListener("pointerrawupdate",handlePenMove);
  else canvas.addEventListener("pointermove",handlePenMove);

  function endPen(e){
    if(e.pointerType!=="pen"||!active||activePage?.index!==index)return;
    e.stopPropagation();
    clearTimeout(holdTimer);
    const done=active,doneNumber=activePage.number;
    // Stabilizasyon noktaları kalemin biraz gerisinden getirir: kalem kalkınca çizgi kalemin gerçekten bittiği yere tamamlanır (yalnızca yeni çizgiler).
    if(done._raw&&!done.erase&&!done.straight&&!done._snapped&&done.points.length>1){
      const q=done.points[done.points.length-1],r=done._raw;
      if(Math.hypot(r.x-q.x,r.y-q.y)>2e-5){done.points.push(r);if(isRoundPen(done))liveStep(index,done);else if(!done._hd)drawLiveSegment(index,q,r,done);}
    }
    delete done._raw;delete done._sm;delete done.straight;
    if(done._hd){
      // keskin katman yolu: çizgi doğrudan katmana işlenir, yeniden çizim beklenmez
      const idx=activePage.index;
      hdLiveCommit(idx,done);
      if(!done.erase)inkAppend(idx,doneNumber,done);   // gizli DOM katmanı da güncel kalsın (keskin katman düşerse)
      if(done.erase){realErase(doneNumber,done,idx);save();active=null;activePage=null;redrawHistoryPage(doneNumber,true);scheduleTileRender(0);return;}
      save();active=null;activePage=null;
      return;
    }
    if(done._scr){
      // ekran katmanı yolu: çizgi katmanda keskin kalır, keskin katman hemen yenilenir ve aynı karede yer değiştirir
      scrCommit(activePage.index,done);save();active=null;activePage=null;scheduleTileRender(0);return;
    }
    if(isRoundPen(done))liveCommit(activePage.index,done);
    if(done.erase){realErase(doneNumber,done,activePage.index);save();active=null;activePage=null;ensureInkLive();redrawHistoryPage(doneNumber);if(zoom>TILE_FROM_ZOOM)scheduleTileRender(60);return;}
    save();active=null;activePage=null;ensureInkLive();
    // Yarı saydam kesik/fırça uçlarında üst üste binen parçalar koyulaşmasın diye çizgi bir kez yeniden çizilir.
    if(done.tip==="chisel"||done.tip==="brush")redrawHistoryPage(doneNumber);
    if(zoom>TILE_FROM_ZOOM)scheduleTileRender(60);
  }
  canvas.addEventListener("pointerup",endPen);
  canvas.addEventListener("pointercancel",endPen);
  canvas.addEventListener("lostpointercapture",endPen);
});

$("penBtn").addEventListener("click",()=>setToolMode("pen"));
$("eraserBtn").addEventListener("click",()=>setToolMode("eraser"));
$("undoBtn").addEventListener("click",undoLastStroke);
$("redoBtn")?.addEventListener("click",redoLastStroke);

$("clearBtn").addEventListener("click",()=>{
  if(!pdf)return;
  const number=Number(prompt("Temizlenecek sayfa numarası:",current));
  if(!Number.isInteger(number)||number<1||number>pdf.numPages)return;
  if(!confirm(number+". sayfadaki notlar silinsin mi?"))return;
  strokes[number]=[];undo=undo.filter(n=>n!==number);redoStack=redoStack.filter(x=>x.number!==number);
  save();redrawHistoryPage(number);
});

/* Stylus ile el aracı: mevcut parmak hareketleri korunur. */
let stylusPan=null;
book.addEventListener("pointerdown",e=>{
  if(e.pointerType!=="pen"||tool!=="hand"||!pdf||turning)return;
  stylusPan={id:e.pointerId,x:e.clientX,y:e.clientY,panX,panY};
  try{book.setPointerCapture(e.pointerId);}catch(_){}
  e.preventDefault();
});
book.addEventListener("pointermove",e=>{
  if(!stylusPan||stylusPan.id!==e.pointerId)return;
  panX=stylusPan.panX+(e.clientX-stylusPan.x);
  panY=stylusPan.panY+(e.clientY-stylusPan.y);
  applyTransform();e.preventDefault();
});
function finishStylusPan(e){if(stylusPan?.id===e.pointerId)stylusPan=null;}
book.addEventListener("pointerup",finishStylusPan);
book.addEventListener("pointercancel",finishStylusPan);

/* Avuç içi reddi: kalem yakındayken (havada ya da yazarken) ve geniş temaslı dokunuşlar parmak hareketi sayılmaz. */
let lastPenT=0,penDown=false;const palmIds=new Set();
["pointerdown","pointermove","pointerrawupdate","pointerup","pointercancel","pointerover"].forEach(t=>window.addEventListener(t,e=>{
  if(e.pointerType==="pen"){lastPenT=performance.now();if(t==="pointerdown")penDown=true;if(t==="pointerup"||t==="pointercancel")penDown=false;
    if(t==="pointerdown"&&pointers.size){
      // Kalemden hemen önce avuç içi sayfayı kaydırdıysa kayma geri alınır.
      if(gesture&&(gesture.type==="pan"||gesture.type==="swipe")&&gesture.startPanX!=null&&zoom>1.01&&(panX!==gesture.startPanX||panY!==gesture.startPanY)){cancelAnimationFrame(settleRaf);settleRaf=0;panX=gesture.startPanX;panY=gesture.startPanY;try{applyTransform();scheduleTileRender(60);}catch(_){}}
      // Avuç sayfayı sürükleyerek çevirmeye başladıysa çevirme geri bırakılır (eskiden yaprak açık ve "çevriliyor" durumunda takılı kalıyordu).
      if(gesture&&gesture.drag){const g=gesture;g.ended=true;g.dx=0;g.flick=false;if(g.drag==="on"){dragLast=g;endDrag();}}   // "starting": çevirme hazır olunca geri bırakılır
      clearTimeout(touchHoldT);touchHoldT=0;
      for(const id of pointers.keys()){try{book.releasePointerCapture(id);}catch(_){}}
      pointers.clear();gesture=null;pinchSession=false;}
    return;}
  if(e.pointerType!=="touch")return;
  if(t==="pointerdown"){
    const big=lastPenT>0&&Math.max(e.width||0,e.height||0)>34;
    if(penDown||big||performance.now()-lastPenT<650){
      if(!e.target.closest||!e.target.closest("#book,.book,.bookViewport"))return;
      palmIds.add(e.pointerId);e.preventDefault();e.stopImmediatePropagation();
    }
  }else if(palmIds.has(e.pointerId)){
    e.preventDefault();e.stopImmediatePropagation();
    if(t==="pointerup"||t==="pointercancel")palmIds.delete(e.pointerId);
  }
},{capture:true,passive:false}));

window.addEventListener("pointerdown",e=>{if(e.pointerType==="pen")window.__ajPenSeen=performance.now();},true);
window.addEventListener("pointermove",e=>{if(e.pointerType==="pen")window.__ajPenSeen=performance.now();},true);
/* Parmak hareketleri: kalem bu akışa girmez. Pinch hareketi küçük dokunuşlardan ayrılır. */
book.addEventListener("pointerdown",e=>{
  if(e.pointerType!=="touch"||!pdf||turning||active)return;
  e.preventDefault();
  try{book.setPointerCapture(e.pointerId);}catch(_){}
  cancelAnimationFrame(settleRaf);settleRaf=0;
  if(pointers.size===0)pinchSession=false;
  pointers.set(e.pointerId,pos(e));captureBaseRect(zoom>1.01);
  clearTimeout(touchHoldT);
  if(pointers.size===1){
    const p=pos(e);
    gesture={type:zoom>1.01?"pan":"swipe",startX:p.x,startY:p.y,startPanX:panX,startPanY:panY,t0:performance.now()};
  }else if(pointers.size===2){
    const a=[...pointers.values()],m=mid(a[0],a[1]);
    gesture={type:"pinch-gate",startDistance:dist(a[0],a[1]),startMid:m,startZoom:zoom,anchor:null,t0:performance.now()};
  }
},{passive:false});

book.addEventListener("pointermove",e=>{
  if(e.pointerType!=="touch"||!pointers.has(e.pointerId))return;
  e.preventDefault();pointers.set(e.pointerId,pos(e));
  if(!gesture)return;
  if(gesture.held)return;
  if(touchHoldT&&(e.width>40||e.height>40))gesture.palm=true;
  if(touchHoldT&&(gesture.palm||pointers.size>1||gesture.startX==null||Math.hypot(e.clientX-gesture.startX,e.clientY-gesture.startY)>10)){clearTimeout(touchHoldT);touchHoldT=0;}
  if(pointers.size>=2){
    const a=[...pointers.values()].slice(0,2),m=mid(a[0],a[1]),gap=dist(a[0],a[1]);
    if(gesture.type==="pinch-gate"){
      const distanceMoved=Math.abs(gap-gesture.startDistance),midpointMoved=dist(m,gesture.startMid);
      if(distanceMoved<12&&midpointMoved<12)return;
      pinchSession=true;zoomPillShow();
      gesture={type:"pinch",startDistance:Math.max(1,gap),startZoom:zoom,anchor:screenToBook(m.x,m.y)};
      return;
    }
    if(gesture.type==="pinch"){
      const nextZoom=window.__ajZoomLock?gesture.startZoom:Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,gesture.startZoom*gap/Math.max(1,gesture.startDistance)));
      zoom=nextZoom;const fx=m.x-baseRect.left-gesture.anchor.x*zoom,fy=m.y-baseRect.top-gesture.anchor.y*zoom;
      const rp=rubberPan(zoom,fx,fy);panX=rp.x;panY=rp.y;
      applyTransform(true);
    }
    return;
  }
  if(pointers.size===1&&gesture.type==="swipe"&&zoom<=1.01&&!window.__ajZoomLock&&window.ajandaTurnDrag&&performance.now()-(window.__ajPenSeen||0)>1500&&!(e.width>0&&e.width<4)&&!window.__ajNoDrag){
    const p=pos(e),dx=p.x-gesture.startX,dy=p.y-gesture.startY;
    if(!gesture.drag&&Math.abs(dx)>28&&Math.abs(dx)>Math.abs(dy)*1.5){
      gesture.drag="starting";gesture.dir=dx<0?"next":"prev";gesture.dx=dx;
      const g=gesture;
      window.ajandaTurnDrag.begin(g.dir).then(ok=>{
        g.drag=ok?"on":"no";
        if(ok&&!g.ended){window.ajandaTurnDrag.set(Math.max(0,(g.dir==="next"?-g.dx:g.dx))/(baseRect.width*0.6||400));}
        if(g.ended){dragLast=g;if(ok)endDrag();else dragLast=null;}
      });
    }else if(gesture.drag){
      gesture.dx=dx;
      if(gesture.drag==="on")window.ajandaTurnDrag.set(Math.max(0,(gesture.dir==="next"?-dx:dx))/(baseRect.width*0.6||400));
    }
    return;
  }
  if(pointers.size===1&&gesture.type==="pan"&&zoom>1.01){
    const p=pos(e);
    if(settleRaf){cancelAnimationFrame(settleRaf);settleRaf=0;gesture.startX=p.x;gesture.startY=p.y;gesture.startPanX=panX;gesture.startPanY=panY;}
    const fx=gesture.startPanX+p.x-gesture.startX,fy=gesture.startPanY+p.y-gesture.startY,rp=rubberPan(zoom,fx,fy);panX=rp.x;panY=rp.y;applyTransform(true);
    const now=performance.now(),tr=gesture.trk||(gesture.trk=[]);tr.push({t:now,x:p.x,y:p.y});while(tr.length>2&&now-tr[0].t>90)tr.shift();
  }
},{passive:false});

let dragLast=null;
function endDrag(){
  const g=dragLast;if(!g)return;dragLast=null;
  if(g.drag!=="on")return;
  const prog=Math.max(0,(g.dir==="next"?-g.dx:g.dx))/((baseRect&&baseRect.width||800)*0.6);
  window.ajandaTurnDrag.end(prog>0.28||g.flick);
}
// %170'e kadar yakınlaşmışken: sayfanın kenarı zaten görünüyorken o yöne kaydırınca sayfa çevrilir
const PAN_TURN_MAX_ZOOM=1.7;
function panTurn(g,e){
  if(zoom>PAN_TURN_MAX_ZOOM+0.005||g.startX==null||!baseRect)return false;
  const p=pos(e),dx=p.x-g.startX,dy=p.y-g.startY;
  if(Math.abs(dx)<75||Math.abs(dx)<Math.abs(dy)*1.25)return false;
  const b=panBounds(zoom),dir=dx<0?"next":"prev";
  const atEdge=dir==="next"?g.startPanX<=b.minX+3:g.startPanX>=b.maxX-3;
  if(!atEdge)return false;
  panX=g.startPanX;panY=g.startPanY;applyTransform();
  animatePageTurn(dir);return true;
}
let touchHoldT=0;
function finishTouch(e) {
  if(e.pointerType!=="touch")return;
  clearTimeout(touchHoldT);touchHoldT=0;
  if(gesture&&gesture.held){pointers.delete(e.pointerId);if(!pointers.size)gesture=null;return;}   // uzun basma menüsü açıldı: dokunuş/kaydırma sayılmaz
  if(gesture&&gesture.type==="swipe"&&gesture.drag&&pointers.size===1){
    const g=gesture;g.ended=true;dragLast=g;pointers.delete(e.pointerId);gesture=null;
    g.flick=Math.abs(g.dx)>60&&(performance.now()-(g.t0||0))<260;
    if(g.drag==="on")endDrag();else if(g.drag==="no"){dragLast=null;scheduleTileRender(140);}
    return;
  }
  const oldGesture=gesture,swipe=pointers.size===1&&oldGesture?.type==="swipe";
  let dx=0,dy=0;
  if(swipe){const p=pos(e);dx=p.x-oldGesture.startX;dy=p.y-oldGesture.startY;}
  if(e.type==="pointerup"&&pointers.size===1&&(oldGesture?.type==="swipe"||oldGesture?.type==="pan"||oldGesture?.type==="hold")&&!pinchSession&&!(oldGesture&&oldGesture.drag)){
    const p=pos(e),now=performance.now();
    const moved=oldGesture.startX!=null?Math.hypot(p.x-oldGesture.startX,p.y-oldGesture.startY):99;
    if(moved<14&&now-(oldGesture.t0||0)<320){
      // Çift dokunuş: yakınlaşmışken tam görünüme döner, tam görünümdeyken dokunulan yere yakınlaşır (popüler not uygulamaları gibi)
      if(!window.__ajZoomLock&&now-lastTap.t<380&&Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<40){lastTap.t=0;pointers.delete(e.pointerId);gesture=null;if(Math.abs(zoom-1)>0.01)animateZoomReset();else animateZoomTo(2.2,p.x,p.y);return;}
      lastTap={t:now,x:p.x,y:p.y};
    }
  }
  const pinchWasActive=pinchSession||oldGesture?.type==="pinch"||oldGesture?.type==="pinch-gate";
  // İki parmakla kısa dokunuş = geri al
  if(oldGesture?.type==="pinch-gate"&&!pinchSession&&pointers.size===2&&performance.now()-(oldGesture.t0||0)<320&&e.type==="pointerup"){try{const ub=$("undoBtn");if(ub)ub.click();else undoLastStroke();}catch(_){}}
  pointers.delete(e.pointerId);
  if(pointers.size===0){
    gesture=null;
    if(pinchWasActive){pinchSession=false;settle();if(!settleRaf)scheduleTileRender(60);}
    else if(oldGesture&&oldGesture.type==="pan"&&zoom>1.01&&!window.__ajZoomLock&&panTurn(oldGesture,e)){}
    else if(oldGesture&&oldGesture.type==="pan"&&zoom>1.01){fling(oldGesture);}
    else if(swipe&&zoom<=1.01&&!window.__ajZoomLock&&Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.25)animatePageTurn(dx<0?"next":"prev");   // kilitliyken parmakla sayfa çevrilmez
    else scheduleTileRender(140);
    return;
  }
  if(pointers.size===1){
    const p=[...pointers.values()][0];
    gesture={type:zoom>1.01?"pan":"hold",startX:p.x,startY:p.y,startPanX:panX,startPanY:panY};
  }
}
book.addEventListener("pointerup",finishTouch);
book.addEventListener("pointercancel",finishTouch);

window.addEventListener("resize",async()=>{
  if(!pdf||turning)return;
  // Yalnızca yükseklik değiştiyse (klavye açıldı/kapandı) yakınlaştırma sıfırlanmaz; metin eklerken zoom kaybolmaz.
  const w=window.innerWidth,h=window.innerHeight,small=w===lastW;
  lastW=w;lastH=h;
  if(small){captureBaseRect();applyTransform();scheduleTileRender(250);return;}
  resetZoom();await spread();
});

window.addEventListener("load",()=>requestAnimationFrame(captureBaseRect));
pages.forEach((p,i)=>{
  if(getComputedStyle(p).position==="static")p.style.position="relative";
  const c=inkC[i];c.style.position="absolute";c.style.left="0";c.style.top="0";
  c.style.width="100%";c.style.height="100%";c.style.touchAction="none";
});
book.style.touchAction="none";
document.documentElement.style.overscrollBehavior="none";
document.body.style.overscrollBehavior="none";

/* Sorun giderme: adresin sonuna ?debug ekleyince ekranın altında canlı değerler görünür. */
if(/[?&]debug/.test(location.search)){
  const box=document.createElement("pre");
  box.style.cssText="position:fixed;left:6px;bottom:6px;z-index:2147483647;margin:0;padding:6px 8px;background:rgba(0,0,0,.75);color:#9ff;font:11px/1.35 monospace;pointer-events:none;max-width:92vw;white-space:pre-wrap";
  document.body.appendChild(box);
  const f=n=>(typeof n==="number"?n.toFixed(1):n);
  const tick=()=>{
    const vv=window.visualViewport;
    box.textContent=[
      "zoom "+f(zoom)+"  pan "+f(panX)+","+f(panY),
      "parmak "+pointers.size+"  hareket "+(gesture?gesture.type:"-"),
      "pencere "+innerWidth+"x"+innerHeight+"  kaydırma "+f(scrollX)+","+f(scrollY),
      "hd "+(hdState?"acik":"kapali")+" "+(window.__tileInfo||"-")+" hata "+(window.__tileErr||"-"),
      vv?"vv olcek "+f(vv.scale)+"  ofset "+f(vv.offsetLeft)+","+f(vv.offsetTop)+"  boyut "+f(vv.width)+"x"+f(vv.height):"vv yok",
      baseRect?"taban "+f(baseRect.left)+","+f(baseRect.top)+"  "+f(baseRect.width)+"x"+f(baseRect.height):"taban yok",
      (()=>{const r=book.getBoundingClientRect(),cs=getComputedStyle(book).transform,dx=baseRect?r.left-(baseRect.left+panX):0,dw=baseRect?r.width-baseRect.width*zoom:0;
        return"ekrandaki kitap "+f(r.left)+","+f(r.top)+"  "+f(r.width)+"x"+f(r.height)+"\nfark x "+f(dx)+"  genislik "+f(dw)+"\ncss "+(cs&&cs!=="none"?cs.slice(0,44):"none");})()
    ].join("\n");
    requestAnimationFrame(tick);
  };
  tick();
}
/* Klavye açılınca defter yeniden boyutlanmaz: klavye sayfanın üstüne açılır.
   Android uygulamasında klavye pencereyi küçültüyor, ekran yüksekliğine bağlı sayfa ölçüleri de küçülüp
   defter iki kez zıplıyordu. Yazı alanı odaklanınca (klavye açılmadan önce) defter katmanlarının ölçüsü sabitlenir,
   klavye kapanınca serbest bırakılır. */
(()=>{
  const PROPS=["width","height","min-width","min-height","max-width","max-height","flex"];
  let pinned=null,relT=0;
  const editable=t=>t&&(t.tagName==="TEXTAREA"||(t.tagName==="INPUT"&&!/^(range|checkbox|radio|button|submit|color|file)$/i.test(t.type||""))||t.isContentEditable);
  const readerOn=()=>{const r=document.getElementById("reader");return r&&!r.hidden&&!document.body.classList.contains("aj-lib-open");};
  function pin(){
    if(pinned||!readerOn())return;
    const vp=book.parentElement,els=[vp,book,...pages.filter(p=>!p.hidden)],list=[];
    const sizes=els.map(e=>[e.offsetWidth,e.offsetHeight]);
    els.forEach((e,i)=>{
      const old={};PROPS.forEach(p=>old[p]=[e.style.getPropertyValue(p),e.style.getPropertyPriority(p)]);list.push([e,old]);
      const[w,h]=sizes[i];if(!w||!h)return;
      e.style.setProperty("width",w+"px","important");e.style.setProperty("height",h+"px","important");
      e.style.setProperty("min-width",w+"px","important");e.style.setProperty("min-height",h+"px","important");
      e.style.setProperty("max-width",w+"px","important");e.style.setProperty("max-height",h+"px","important");
      e.style.setProperty("flex","none","important");
    });
    pinned=list;document.documentElement.classList.add("kb-pin");
  }
  function unpin(){
    if(!pinned)return;
    for(const[e,old]of pinned)PROPS.forEach(p=>{const[v,pr]=old[p];if(v)e.style.setProperty(p,v,pr);else e.style.removeProperty(p);});
    pinned=null;document.documentElement.classList.remove("kb-pin");
    requestAnimationFrame(()=>{try{captureBaseRect();applyTransform();scheduleTileRender(200);}catch(_){}});
  }
  document.addEventListener("focusin",e=>{if(editable(e.target)){clearTimeout(relT);pin();}},true);
  document.addEventListener("focusout",()=>{clearTimeout(relT);relT=setTimeout(()=>{if(!editable(document.activeElement))unpin();},250);},true);
  // genişlik değişirse (döndürme) sabitleme bırakılır
  let w0=innerWidth;window.addEventListener("resize",()=>{if(innerWidth!==w0){w0=innerWidth;unpin();}});
})();

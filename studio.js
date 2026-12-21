/* Ajanda Defter — Defter Atölyesi. Additive layer for Double Buffer v5. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pages = [...document.querySelectorAll('.page')];
  const STORE = 'ajanda-studio-objects-v1';
  const PROJECT_VERSION = 1;
  let objects = loadObjects();
  let selected = null;
  let activeGesture = null;
  let saveTimer = null;
  // ---- Geri al / ileri al geçmişi (sticker, metin, şekil) ----
  // app.js çizgileri kendi yığınında tutar; burada nesne işlemlerini tutuyoruz.
  // Her kayıt, o sırada kaç çizgi olduğunu da saklar; böylece düğme sırayla doğru işlemi geri alır.
  const hist = { undo: [], redo: [] };
  const clone = o => JSON.parse(JSON.stringify(o));
  const SHAPE_PATHS = {
    line:'M12 88 L88 12',
    triangle:'M50 8 L93 90 L7 90 Z',
    diamond:'M50 6 L94 50 L50 94 L6 50 Z',
    star:'M50 6 L61.8 36.5 L94.5 38.2 L69 58.7 L77.6 90.3 L50 72.4 L22.4 90.3 L31 58.7 L5.5 38.2 L38.2 36.5 Z',
    heart:'M50 88 C20 66 8 48 8 32 C8 18 19 9 31 9 C40 9 47 14 50 21 C53 14 60 9 69 9 C81 9 92 18 92 32 C92 48 80 66 50 88 Z',
    arrow:'M8 38 H58 V16 L94 50 L58 84 V62 H8 Z'
  };
  const dlg = () => window.ajandaDialogs;
  // ---- Görseller IndexedDB'de tutulur (localStorage kotası küçük olduğu için) ----
  const IMG_DB='ajanda-images-db', IMG_STORE='images';
  let imgDbP=null; const imgUrls=new Map();
  const imgDb=()=>imgDbP||(imgDbP=new Promise((res,rej)=>{ const r=indexedDB.open(IMG_DB,1); r.onupgradeneeded=()=>r.result.createObjectStore(IMG_STORE); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }));
  const idbReq=async(mode,fn)=>{ const db=await imgDb(); return new Promise((res,rej)=>{ const tx=db.transaction(IMG_STORE,mode), rq=fn(tx.objectStore(IMG_STORE)); tx.oncomplete=()=>res(rq&&rq.result); tx.onerror=()=>rej(tx.error); tx.onabort=()=>rej(tx.error); }); };
  const newId=()=>'img-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  // iOS Safari: IndexedDB'den gelen Blob'un adresi bir süre sonra bozulabiliyor (resim '?' görünür); bu yüzden her zaman bellekte bir kopya kullanılır.
  const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(/Mac/.test(navigator.platform||'')&&navigator.maxTouchPoints>1);
  // Android/masaüstü: IndexedDB'nin kendi (diskteki) blob'u kullanılır; bellekte ikinci kopya tutulmaz.
  const memBlob=async b=>{ if(!IOS)return b; try{ return new Blob([await b.arrayBuffer()],{type:b.type||'image/png'}); }catch(_){ return b; } };
  async function imgPut(blob){ const id=newId(); blob=await memBlob(blob); await idbReq('readwrite',st=>st.put(blob,id)); imgUrls.set(id,URL.createObjectURL(blob)); return id; }
  async function imgBlob(id){ return idbReq('readonly',st=>st.get(id)); }
  async function ensureUrl(id,fresh){ if(!fresh&&imgUrls.has(id))return imgUrls.get(id); const b=await imgBlob(id); if(!b)return null; const u=URL.createObjectURL(await memBlob(b)); const o=imgUrls.get(id); imgUrls.set(id,u); if(fresh&&o&&o!==u)setTimeout(()=>{try{URL.revokeObjectURL(o)}catch(_){}} ,4000); return u; }
  // Resim yüklenemezse bir kez taze kopyayla, o da olmazsa data adresiyle yeniden dener.
  function imgRetry(img,item){ let tries=0; img.addEventListener('error',async()=>{ if(!item.imgId||tries>1)return; tries++; try{ if(tries===1){ const u=await ensureUrl(item.imgId,true); if(u){ img.src=u; return; } } const b=await imgBlob(item.imgId); if(b) img.src=await blobToDataURL(b); }catch(_){} }); }
  const itemSrc=it=>it.imgId?imgUrls.get(it.imgId):it.src;
  const blobToDataURL=b=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(b); });
  async function fileToBlob(file, max){
    // önce küçültülerek açılır (bellek); olmazsa eski yöntem
    try{ const bm=window.ajandaDecodeScaled?await window.ajandaDecodeScaled(file,max||2400):null;
      if(bm){ const c=document.createElement('canvas'); c.width=bm.width; c.height=bm.height; c.getContext('2d').drawImage(bm,0,0); try{bm.close();}catch(_){}
        const png=/png|webp|gif/.test(file.type); const out=await new Promise(r=>c.toBlob(b=>r(b),png?'image/png':'image/jpeg',.92)); c.width=c.height=0; if(out) return out; } }catch(_){}
    const url=URL.createObjectURL(file);
    try{
      const im=new Image(); im.src=url; await im.decode();
      const W=im.naturalWidth,H=im.naturalHeight,k=Math.min(1,(max||2400)/Math.max(W,H));
      const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(W*k)); c.height=Math.max(1,Math.round(H*k));
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      const png=/png|webp|gif/.test(file.type);
      return await new Promise(r=>c.toBlob(b=>r(b),png?'image/png':'image/jpeg',.92));
    } finally { URL.revokeObjectURL(url); }
  }
  const blobAspect=async blob=>{ const u=URL.createObjectURL(blob); try{ const im=new Image(); im.src=u; await im.decode(); return im.naturalWidth/Math.max(1,im.naturalHeight); } finally { URL.revokeObjectURL(u); } };
  async function addImageBlob(blob,opts){
    const i=targetPage(); if(i<0)return;
    const id=await imgPut(blob), asp=await blobAspect(blob), r=pages[i].getBoundingClientRect();
    let w=(opts&&opts.w)||.42, h=w*r.width/(asp*r.height);
    if(h>.5){ h=.5; w=h*asp*r.height/r.width; }
    addItem(i,{type:'image',imgId:id,x:Math.max(0,.5-w/2),y:Math.max(0,.35-h/2),w,h,rotation:0});
    return id;
  }
  window.studioImages={ put:imgPut, getBlob:imgBlob, ensureUrl, fileToBlob, addImageBlob, aspect:blobAspect };
  // Eski (veri adresi olarak saklanan) görselleri IndexedDB'ye taşı; localStorage küçülsün.
  async function migrateLegacy(){
    let changed=false;
    for(const list of Object.values(objects)) for(const it of list){
      if(it.type==='image'&&!it.imgId&&typeof it.src==='string'&&it.src.startsWith('data:')&&it.src.length>60000){
        try{ const b=await (await fetch(it.src)).blob(); it.imgId=await imgPut(b); delete it.src; changed=true; }catch(_){}
      }
    }
    if(changed){ persist(); refresh(); }
  }
  const strokeCount = () => { try { return Array.isArray(undo) ? undo.length : 0; } catch (_) { return 0; } };
  const clearStrokeRedo = () => { try { redoStack = []; } catch (_) {} };
  function pushHist(action){
    action.mark = strokeCount();
    hist.undo.push(action);
    if(hist.undo.length > 200) hist.undo.shift();
    hist.redo.length = 0;
    clearStrokeRedo();
  }
  window.studioPushHist = action => pushHist(action);
  const ICO={
    lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    unlock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/></svg>',
    magic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 4 5 5L8 21H3v-5z"/><path d="M19 2v3M17.5 3.5h3M5 3v3M3.5 4.5h3"/></svg>',
    x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'};
  const status = (message) => { const el=$('studioStatus'); if(el) el.textContent=message; };
  // Kaldırılan yapışkan not denemesinden kalan notlar (2.2.5–2.2.6) temizlenir
  function loadObjects(){ try { const o=JSON.parse(localStorage.getItem(STORE)||'{}'); for(const k of Object.keys(o)) if(Array.isArray(o[k])) o[k]=o[k].filter(x=>!x||x.type!=='note'); return o; } catch { return {}; } }
  window.studioFlush=()=>{ if(!saveTimer)return; clearTimeout(saveTimer); saveTimer=null; try{ localStorage.setItem(STORE,JSON.stringify(objects)); }catch(_){} };
  function persist(){ if(window.ajandaCompose)window.ajandaCompose(); clearTimeout(saveTimer); saveTimer=setTimeout(()=>{ saveTimer=null; if(window.__ajFreeze)return; try { localStorage.setItem(STORE,JSON.stringify(objects)); status('✓ Otomatik kaydedildi'); if(window.ajandaHDRefresh)window.ajandaHDRefresh(120); } catch(e){ status('Kayıt alanı dolu olabilir. Projeyi dışa aktarın.'); } },180); }
  function pageNumber(i){
    // app.js owns the real PDF page cursor. Use it directly so sticker data
    // is stored under the actual PDF page, never under the spread label.
    const base = (typeof current === 'number' && Number.isFinite(current))
      ? current
      : (parseInt(($('spreadLabel')?.textContent||'1'),10)||1);
    return base + i;
  }
  let lastI = 0;
  const targetPage = () => {
    if(typeof zoom==='number'&&zoom>1.01){ const vp=document.querySelector('.bookViewport'); if(vp){ const v=vp.getBoundingClientRect(); let best=-1,ba=0; pages.forEach((p,k)=>{ if(p.hidden)return; const r=p.getBoundingClientRect(); const a=Math.max(0,Math.min(r.right,v.right)-Math.max(r.left,v.left))*Math.max(0,Math.min(r.bottom,v.bottom)-Math.max(r.top,v.top)); if(a>ba){ba=a;best=k;} }); if(best>=0)return best; } }
    return (pages[lastI] && !pages[lastI].hidden) ? lastI : pages.findIndex(p => !p.hidden);
  };
  document.addEventListener('pointerdown', e => { pages.forEach((p, k) => { if (p.hidden) return; const r = p.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) lastI = k; }); }, true);
  const EMO_RE = /^\p{Extended_Pictographic}/u;
  function fixBox(it, W, H){ if (it.type !== 'text' || !W || !H || !EMO_RE.test(String(it.text || '')) || String(it.text).length > 6) return; const fs = it.fontSize || 36; const mw = Math.min(.95, fs * 1.5 / W), mh = Math.min(.95, fs * 1.55 / H); if (it.w < mw) it.w = mw; if (it.h < mh) it.h = mh; }
  function ensureLayer(i){ const page=pages[i]; let layer=page.querySelector('.sticker-layer'); if(!layer){ layer=document.createElement('div'); layer.className='sticker-layer'; page.appendChild(layer); } return layer; }
  function getItems(n){ if(!Array.isArray(objects[n])) objects[n]=[]; return objects[n]; }
  function updateDeleteButton(){
    const button=$('deleteObjectBtn');
    if(button) button.disabled=!selected;
  }
  function deselect(){
    const was=selected;
    selected=null;
    if(was&&!(window.ajandaHDCompose&&window.ajandaHDCompose(null))&&window.ajandaHDChange)window.ajandaHDChange(was);
    // önce nesne sayfaya işlenir, sonra düzenleme kopyası gizlenir: bir kare bile boş görünmez
    if(was&&window.ajandaComposeNow)window.ajandaComposeNow();
    document.querySelectorAll('.studio-object.selected').forEach(x=>x.classList.remove('selected'));
    updateDeleteButton();
  }
  function deleteSelected(){
    if(!selected)return;
    const id=selected;
    for(const [n,list] of Object.entries(objects)){
      const index=list.findIndex(item=>item.id===id);
      if(index>=0) pushHist({t:'del',n:Number(n),item:clone(list[index]),index});
      objects[n]=list.filter(item=>item.id!==id);
    }
    deselect();
    persist();
    refresh();
    status('Seçili sticker/nesne silindi');
  }
  // Android'de sistem yazı boyutu (ör. %130) uygulama içindeki yazıları büyütür; tuvale çizilen metin (sayfa çevirme,
  // dışa aktarma) ise büyümez. Bu yüzden metin bir an büyük bir an küçük görünüyordu. Oran ölçülüp metin geri küçültülür.
  let TZ=0;
  function tz(){
    if(TZ)return TZ;
    try{
      const d=document.createElement('div');d.style.cssText='position:absolute;left:-9999px;top:0;font-size:100px;line-height:1;white-space:nowrap;font-family:sans-serif;font-weight:400';d.textContent='MMMMMMMMMM';
      document.body.appendChild(d);const cs=parseFloat(getComputedStyle(d).fontSize)/100,w=d.getBoundingClientRect().width;d.remove();
      const c=document.createElement('canvas').getContext('2d');c.font='400 100px sans-serif';const cw=c.measureText('MMMMMMMMMM').width;
      let z=Math.abs(cs-1)>0.02?cs:(cw>0?w/cw:1);if(!(z>0.5&&z<3)||Math.abs(z-1)<0.02)z=1;TZ=z;
    }catch(_){TZ=1;}
    return TZ;
  }
  window.ajandaTextZoom=()=>tz();
  function renderPage(i){ const layer=ensureLayer(i); layer.replaceChildren(); const n=pageNumber(i); getItems(n).forEach(item=>{ fixBox(item,pages[i].offsetWidth,pages[i].offsetHeight); const el=document.createElement('div'); el.className='studio-object'+(item.locked?' locked':''); el.dataset.id=item.id; el.dataset.type=item.type; el.style.left=(item.x*100)+'%'; el.style.top=(item.y*100)+'%'; el.style.width=(item.w*100)+'%'; el.style.height=(item.h*100)+'%'; el.style.transform=`rotate(${item.rotation||0}deg)`; el.style.fontSize=((item.fontSize||36)/tz())+'px';
      if(item.type==='image'){ const img=document.createElement('img'); img.alt=''; img.decoding='async'; imgRetry(img,item); const u=itemSrc(item); if(u) img.src=u; else if(item.imgId) ensureUrl(item.imgId).then(url=>{ if(url) img.src=url; }); el.appendChild(img); }
      else if(item.type==='shape'){ const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('width','100%'); svg.setAttribute('height','100%'); const isPath=!!SHAPE_PATHS[item.shape]; const shape=document.createElementNS('http://www.w3.org/2000/svg',isPath?'path':(item.shape==='circle'?'circle':'rect')); if(isPath){shape.setAttribute('d',SHAPE_PATHS[item.shape]);shape.setAttribute('stroke-linejoin','round');} else if(item.shape==='circle'){shape.setAttribute('cx','50');shape.setAttribute('cy','50');shape.setAttribute('r','43');} else {shape.setAttribute('x','7');shape.setAttribute('y','7');shape.setAttribute('width','86');shape.setAttribute('height','86');shape.setAttribute('rx','7');} shape.setAttribute('fill',item.shape==='line'?'none':(item.fill||'#f3d8df')); shape.setAttribute('stroke',item.stroke||'#a66e87'); shape.setAttribute('stroke-width',String(item.sw||4)); if(item.shape==='line')shape.setAttribute('stroke-linecap','round'); svg.appendChild(shape); el.appendChild(svg); }
      else { const t=document.createElement('div'); t.className='sticker-text'; t.textContent=item.text||''; t.style.color=item.color||'#483641'; t.style.fontSize='100%'; if(item.font&&window.ajandaFonts){ const F=window.ajandaFonts.get(item.font); t.style.fontFamily=F.f; t.style.fontWeight=F.w; } el.appendChild(t); }
      const handle=document.createElement('span'); handle.className='resize-handle'; el.appendChild(handle);
      if(item.type==='text'){ for(const sd of ['r','b']){ const sh=document.createElement('span'); sh.className='side-handle side-'+sd; sh.dataset.side=sd; sh.title=sd==='r'?'Genişlik':'Yükseklik'; el.appendChild(sh); } }
      const rh=document.createElement('span'); rh.className='rotate-handle'; rh.title='Döndür'; rh.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>'; el.appendChild(rh);
      const lk=document.createElement('button'); lk.type='button'; lk.className='lock-handle';
      lk.innerHTML=item.locked?ICO.lock:ICO.unlock; if(item.locked)lk.classList.add('on'); lk.title=item.locked?'Kilitli · dokun: kilidi aç':'Kilitsiz · dokun: sayfaya kilitle'; lk.setAttribute('aria-label',lk.title);
      lk.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});
      lk.addEventListener('click',e=>{
        e.stopPropagation();
        const next=!item.locked;
        pushHist({t:'mod',n:pageNumber(i),id:item.id,before:{locked:!!item.locked},after:{locked:next}});
        item.locked=next; persist(); renderPage(i);
        if(next&&!book.classList.contains('edit-locked')) deselect(); else selectById(item.id);
        status(next?'Sayfaya kilitlendi':'Kilit açıldı');
      });
      el.appendChild(lk);
      if(item.type==='image'&&window.ajandaImageEditor){
        const ed=document.createElement('button'); ed.type='button'; ed.className='edit-handle'; ed.title='Fotoğrafı düzenle (kırp, döndür, filtre)'; ed.setAttribute('aria-label','Resmi düzenle');
        ed.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5v15.5h15.5"/><path d="M2.5 6H18v15.5"/></svg>';
        ed.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});
        ed.addEventListener('click',e=>{e.stopPropagation();editImageWith(window.ajandaImageEditor,item,i);});
        el.appendChild(ed);
      }
      if(item.type==='image'&&window.ajandaStickerMaker){
        const cut=document.createElement('button'); cut.type='button'; cut.className='cut-handle'; cut.innerHTML=ICO.magic; cut.title='Sticker yap (arka planı sil)'; cut.setAttribute('aria-label','Sticker yap');
        cut.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});
        cut.addEventListener('click',e=>{e.stopPropagation();editImageAsSticker(item,i);});
        el.appendChild(cut);
      }
      const remove=document.createElement('button'); remove.type='button'; remove.className='delete-handle'; remove.innerHTML=ICO.x; remove.setAttribute('aria-label','Stickerı sil');
      remove.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});
      remove.addEventListener('click',e=>{e.stopPropagation();selectById(item.id);deleteSelected();});
      el.appendChild(remove);
      layer.appendChild(el); bindObject(el,i,item);
    }); if(window.ajandaCompose)window.ajandaCompose(i); }
  function refresh(){ pages.forEach((p,i)=>{ if(!p.hidden) renderPage(i); }); urlTrim(40); }
  // Yakınlaşmışken yeni nesne ekranda görünen bölgenin ortasına, ekrana uygun boyutta yerleştirilir.
  function fitToView(i,item){
    const z=typeof zoom==='number'?zoom:1; if(!(z>1.01))return;
    const pr=pages[i].getBoundingClientRect(), vp=(document.querySelector('.bookViewport')||document.body).getBoundingClientRect();
    if(!pr.width||!pr.height)return;
    const l=Math.max(pr.left,vp.left), r=Math.min(pr.right,vp.right), t=Math.max(pr.top,vp.top+60), b=Math.min(pr.bottom,vp.bottom-60);
    if(r<=l||b<=t)return;
    const s=1/z, cx=((l+r)/2-pr.left)/pr.width, cy=((t+b)/2-pr.top)/pr.height;
    item.w*=s; item.h*=s;
    if(item.fontSize) item.fontSize=Math.max(4,item.fontSize*s);
    if(item.sw) item.sw=Math.max(.5,item.sw*s);
    item.x=Math.min(Math.max(0,cx-item.w/2),Math.max(0,1-item.w));
    item.y=Math.min(Math.max(0,cy-item.h/2),Math.max(0,1-item.h));
  }
  // Uzun basma menüsünden eklenen öğe basılan noktaya ortalanır (extras.js ajandaTouchMenu)
  function dropAt(i,item){ const d=window.__ajDropAt; if(!d)return; window.__ajDropAt=null; if(Date.now()-d.t>60000||pageNumber(i)!==d.n)return; item.x=Math.min(Math.max(0,d.x-item.w/2),Math.max(0,1-item.w)); item.y=Math.min(Math.max(0,d.y-item.h/2),Math.max(0,1-item.h)); }
  function addItem(i,item){ fitToView(i,item); dropAt(i,item); const n=pageNumber(i); item.id='obj-'+Date.now()+'-'+Math.random().toString(36).slice(2,7); getItems(n).push(item); pushHist({t:'add',n,item:clone(item),index:getItems(n).length-1}); persist(); renderPage(i); selectById(item.id); }
  function selectById(id){
    deselect();
    selected=id;
    if(!(window.ajandaHDCompose&&window.ajandaHDCompose(id))&&window.ajandaHDChange)window.ajandaHDChange(id);
    if(window.ajandaHDSelSync)window.ajandaHDSelSync();
    const el=document.querySelector(`.studio-object[data-id="${CSS.escape(id)}"]`);
    if(el) el.classList.add('selected');
    if(window.ajandaComposeNow)window.ajandaComposeNow();
    updateDeleteButton();
  }
  // Metin kutusu yazının kendi boyutuna oturtulur: tutamaçlar yazının köşesinde olur, büyütüp küçültmek doğal çalışır.
  async function fitText(it,i){
    try{
      const pg=pages[i], W=pg.offsetWidth, H=pg.offsetHeight; if(!W||!H)return;
      const F=it.font&&window.ajandaFonts?window.ajandaFonts.get(it.font):null, fs=it.fontSize||22;
      const fam=F&&F.f?F.f:getComputedStyle(document.body).fontFamily, wt=F?F.w:600;
      try{ if(document.fonts&&document.fonts.load) await document.fonts.load(wt+' '+fs+'px '+fam); }catch(_){}
      const c=fitText.c||(fitText.c=document.createElement('canvas').getContext('2d')); c.font=wt+' '+fs+'px '+fam;
      const lines=String(it.text||'').split('\n'); let mw=0; for(const l of lines) mw=Math.max(mw,c.measureText(l).width);
      let w=(mw+fs*.25)/W; const maxW=.92;
      let rows=lines.length;
      if(w>maxW){ w=maxW; rows=0; for(const l of lines){ rows+=Math.max(1,Math.ceil((c.measureText(l).width+fs*.25)/(maxW*W))); } }
      it.w=Math.max(.02,w); it.h=Math.min(.95,Math.max(.015,(rows*fs*1.2+fs*.1)/H));
      if(it.x+it.w>1) it.x=Math.max(0,1-it.w); if(it.y+it.h>1) it.y=Math.max(0,1-it.h);
    }catch(_){}
  }
  function snapRot(d){ d=((d%360)+540)%360-180; const q=Math.round(d/90)*90; return Math.abs(d-q)<5?(q===-180?180:q):Math.round(d*10)/10; }
  // İki parmak: seçili nesneyi büyüt/küçült ve kendi ekseninde döndür (ilk parmak nesnenin üzerinde olmalı).
  function pinchApply(g){
    const P=g.pinch, it=g.item, r=pages[g.i].getBoundingClientRect();
    const d=Math.hypot(P.p2.x-P.p1.x,P.p2.y-P.p1.y), a=Math.atan2(P.p2.y-P.p1.y,P.p2.x-P.p1.x);
    const cx=(P.p1.x+P.p2.x)/2, cy=(P.p1.y+P.p2.y)/2;
    let k=d/Math.max(1,P.d0);
    if(it.type==='text'){ k=Math.max(3/Math.max(1,P.fs0),Math.min(k,.95/Math.max(P.w0,P.h0))); it.fontSize=Math.round(P.fs0*k*100)/100; g.el.style.fontSize=(it.fontSize/tz())+'px'; }
    else { k=Math.max(.008/Math.min(P.w0,P.h0),Math.min(k,.95/Math.max(P.w0,P.h0))); }
    it.w=P.w0*k; it.h=P.h0*k;
    it.rotation=snapRot(P.rot0+(a-P.a0)*180/Math.PI);
    const ox=P.ox0+(cx-P.c0x)/r.width, oy=P.oy0+(cy-P.c0y)/r.height;
    it.x=Math.max(-it.w/2,Math.min(1-it.w/2,ox-it.w/2)); it.y=Math.max(-it.h/2,Math.min(1-it.h/2,oy-it.h/2));
    const s=g.el.style; s.left=it.x*100+'%'; s.top=it.y*100+'%'; s.width=it.w*100+'%'; s.height=it.h*100+'%'; s.transform=`rotate(${it.rotation}deg)`;
  }
  const swallow=e=>{ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  window.addEventListener('pointerdown',e=>{
    const g=activeGesture;
    if(!g||g.pinch||g.ghost||e.pointerType!=='touch'||e.pointerId===g.pid||g.kind!=='move')return;
    if(e.target.closest&&e.target.closest('button'))return;
    const it=g.item, p1={x:g.lx,y:g.ly}, p2={x:e.clientX,y:e.clientY};
    g.pinch={id2:e.pointerId,p1,p2,d0:Math.hypot(p2.x-p1.x,p2.y-p1.y),a0:Math.atan2(p2.y-p1.y,p2.x-p1.x),c0x:(p1.x+p2.x)/2,c0y:(p1.y+p2.y)/2,
      w0:it.w,h0:it.h,fs0:it.fontSize||36,rot0:it.rotation||0,ox0:it.x+it.w/2,oy0:it.y+it.h/2};
    g.pinched=true; g.moved=true; swallow(e);
  },true);
  window.addEventListener('pointermove',e=>{
    const g=activeGesture; if(!g||!g.pinch)return; const P=g.pinch;
    if(e.pointerId===g.pid){ P.p1={x:e.clientX,y:e.clientY}; g.lx=e.clientX; g.ly=e.clientY; }
    else if(e.pointerId===P.id2) P.p2={x:e.clientX,y:e.clientY};
    else return;
    pinchApply(g); swallow(e);
  },true);
  const pinchUp=e=>{
    const g=activeGesture; if(!g||!g.pinch||e.pointerId!==g.pinch.id2)return;
    // İkinci parmak kalkınca tek parmakla taşımaya kaldığı yerden devam edilir.
    g.pinch=null; g.x=g.lx; g.y=g.ly; g.x0=g.item.x; g.y0=g.item.y; swallow(e);
  };
  window.addEventListener('pointerup',pinchUp,true); window.addEventListener('pointercancel',pinchUp,true);
  // Seçili olmayan stickera parmakla kısa dokunuş: seçer (kaydırma sayfa çevirmeye bırakılır).
  let fingerTap=null, lastTap=null;
  window.addEventListener('pointermove',e=>{ const f=fingerTap; if(f&&e.pointerId===f.pid&&Math.hypot(e.clientX-f.x,e.clientY-f.y)>10) fingerTap=null; },true);
  window.addEventListener('pointercancel',e=>{ if(fingerTap&&e.pointerId===fingerTap.pid) fingerTap=null; },true);
  window.addEventListener('pointerup',e=>{
    const f=fingerTap; if(!f||e.pointerId!==f.pid)return; fingerTap=null;
    if(Math.hypot(e.clientX-f.x,e.clientY-f.y)>10||performance.now()-f.t>600||(typeof turning!=='undefined'&&turning))return;
    if(!document.querySelector(`.studio-object[data-id="${CSS.escape(f.id)}"]`))return;
    selectById(f.id); lastTap={id:f.id,t:performance.now(),skip:true};
  },true);
  function bindObject(el,i,item){
    const snap=()=>{const o={x:item.x,y:item.y,w:item.w,h:item.h,rotation:item.rotation||0};if(item.type==='text')o.fontSize=item.fontSize||36;return o;};
    el.addEventListener('pointerdown',e=>{
      const hk=e.target.closest&&e.target.closest('.resize-handle,.rotate-handle,.side-handle');
      // Parmakla seçili olmayan stickera dokunulursa olay sayfaya bırakılır: kaydırınca sayfa çevrilir (sticker yerinden oynamaz,
      // başka sayfaya kaymaz). Kısa dokunuş stickerı seçer; seçili sticker parmakla taşınır.
      if(e.pointerType==='touch'&&selected!==item.id&&!hk&&!activeGesture){ fingerTap={id:item.id,pid:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()}; return; }
      const base={kind:!hk?'move':hk.classList.contains('rotate-handle')?'rotate':hk.classList.contains('side-handle')?'side':'resize',side:hk&&hk.dataset.side,pid:e.pointerId,lx:e.clientX,ly:e.clientY,moved:false,el,item,i,n:pageNumber(i),x:e.clientX,y:e.clientY,rot0:item.rotation||0,x0:item.x,y0:item.y,w0:item.w,h0:item.h,fs0:item.fontSize||36,before:snap()};
      // Keskin (yakınlaşma) katmanı atılmaz: nesne o katmanda çiziliyse katman nesnesiz hâliyle hemen yeniden çizilir; sayfa bulanıklaşıp kaymaz.
      if(window.ajandaHDHasObj&&window.ajandaHDHasObj(item.id)){ if(!(window.ajandaHDCompose&&window.ajandaHDCompose(item.id))){ if(window.ajandaHDChange)window.ajandaHDChange(item.id); if(window.ajandaHDRefresh)window.ajandaHDRefresh(1); } }
      activeGesture=base; selectById(item.id); el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
    });
    el.addEventListener('pointermove',e=>{
      if(!activeGesture||activeGesture.el!==el)return;
      const g=activeGesture, r=pages[i].getBoundingClientRect();
      if(e.pointerId!==g.pid)return;
      g.lx=e.clientX; g.ly=e.clientY;
      if(!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)>6)g.moved=true;
      if(g.kind==='rotate'){
        const b=el.getBoundingClientRect(), cx=b.left+b.width/2, cy=b.top+b.height/2;
        if(g.a0==null)g.a0=Math.atan2(g.y-cy,g.x-cx);
        item.rotation=snapRot(g.rot0+(Math.atan2(e.clientY-cy,e.clientX-cx)-g.a0)*180/Math.PI);
        el.style.transform=`rotate(${item.rotation}deg)`; e.preventDefault(); return;
      }
      if(g.kind==='side'){
        // Metin kutusunun yalnızca genişliği (sağ) veya yüksekliği (alt) değişir; yazı boyutu aynı kalır, yazı kutuya göre satır kaydırır.
        const th=(item.rotation||0)*Math.PI/180, dx=e.clientX-g.x, dy=e.clientY-g.y;
        const lx=dx*Math.cos(th)+dy*Math.sin(th), ly=-dx*Math.sin(th)+dy*Math.cos(th);
        const fsPx=(item.fontSize||22)*(r.width/Math.max(1,pages[i].offsetWidth));
        if(g.side==='r'){ item.w=Math.max(fsPx*1.2/r.width,Math.min(1-item.x,g.w0+lx/r.width)); el.style.width=item.w*100+'%'; }
        else { item.h=Math.max(fsPx*1.25/r.height,Math.min(1-item.y,g.h0+ly/r.height)); el.style.height=item.h*100+'%'; }
        e.preventDefault(); return;
      }
      if(g.kind==='move'){
        const rx=g.x0+(e.clientX-g.x)/r.width, ry=g.y0+(e.clientY-g.y)/r.height;
        const other=pages.findIndex((p,k)=>k!==i&&!p.hidden);
        const outside=other>=0&&(rx+item.w/2<0||rx+item.w/2>1);
        if(outside||g.ghost){
          if(!g.ghost){ const gh=el.cloneNode(true); gh.style.cssText+=';position:fixed!important;z-index:2147482500;pointer-events:none;margin:0;transform:rotate('+(item.rotation||0)+'deg)'; gh.querySelectorAll('button,.resize-handle').forEach(b=>b.remove()); document.body.appendChild(gh); g.ghost=gh; el.style.visibility='hidden'; }
          const gh=g.ghost; gh.style.width=(item.w*r.width)+'px'; gh.style.height=(item.h*r.height)+'px'; gh.style.left=(r.left+rx*r.width)+'px'; gh.style.top=(r.top+ry*r.height)+'px'; gh.style.fontSize=((item.fontSize||36)*(r.width/Math.max(1,pages[i].offsetWidth))/tz())+'px';
          g.gx=r.left+rx*r.width; g.gy=r.top+ry*r.height;
          e.preventDefault(); return;
        }
        item.x=Math.max(0,Math.min(.95,rx));
        item.y=Math.max(0,Math.min(.95,ry));
        el.style.left=item.x*100+'%'; el.style.top=item.y*100+'%';
      } else {
        // Boyut, tutamacın nesne merkezine uzaklığıyla orantılı değişir: her yöne çekmek ve döndürülmüş nesneler doğru çalışır.
        if(!g.c){ const b=el.getBoundingClientRect(); g.c={x:b.left+b.width/2,y:b.top+b.height/2}; g.d0=Math.max(8,Math.hypot(g.x-g.c.x,g.y-g.c.y)); g.cx0=g.x0+g.w0/2; g.cy0=g.y0+g.h0/2; }
        let k=Math.hypot(e.clientX-g.c.x,e.clientY-g.c.y)/g.d0;
        if(item.type==='text'){
          k=Math.max(3/Math.max(1,g.fs0),Math.min(k,.95/Math.max(g.w0,g.h0),12));
          item.fontSize=Math.max(2,Math.round(g.fs0*k*100)/100);
          el.style.fontSize=(item.fontSize/tz())+'px';
        } else {
          k=Math.max(.008/Math.min(g.w0,g.h0),Math.min(k,.95/Math.max(g.w0,g.h0)));
        }
        item.w=g.w0*k; item.h=g.h0*k;
        // Merkez sabit kalır (nesne kayıp gitmez).
        item.x=g.cx0-item.w/2; item.y=g.cy0-item.h/2;
        el.style.left=item.x*100+'%'; el.style.top=item.y*100+'%';
        el.style.width=item.w*100+'%'; el.style.height=item.h*100+'%';
      }
      e.preventDefault();
    });
    const end=e=>{
      if(activeGesture?.el===el){
        if(e&&e.pointerId!==activeGesture.pid)return;
        activeGesture.pinch=null;
        const g=activeGesture, after=snap(), b=g.before;
        activeGesture=null;
        if(g.ghost){
          g.ghost.remove(); el.style.visibility='';
          const cx=g.gx+item.w*pages[i].getBoundingClientRect().width/2;
          const k=pages.findIndex((p,kk)=>{ if(kk===i||p.hidden)return false; const rr=p.getBoundingClientRect(); return cx>=rr.left&&cx<=rr.right; });
          if(k>=0){
            const rr=pages[k].getBoundingClientRect();
            const nx=Math.max(0,Math.min(.95,(g.gx-rr.left)/rr.width)), ny=Math.max(0,Math.min(.95,(g.gy-rr.top)/rr.height));
            const n0=pageNumber(i), n1=pageNumber(k), list0=getItems(n0), idx=list0.findIndex(x=>x.id===item.id);
            if(idx>=0){
              pushHist({t:'del',n:n0,item:clone(list0[idx]),index:idx});
              const moved=list0.splice(idx,1)[0]; moved.x=nx; moved.y=ny;
              const l1=getItems(n1); l1.push(moved);
              pushHist({t:'add',n:n1,item:clone(moved),index:l1.length-1});
              persist(); refresh(); selectById(moved.id); status('Sticker diğer sayfaya taşındı');
              return;
            }
          }
          el.style.left=item.x*100+'%'; el.style.top=item.y*100+'%';
          persist(); return;
        }
        if(b.x!==after.x||b.y!==after.y||b.w!==after.w||b.h!==after.h||b.fontSize!==after.fontSize||b.rotation!==after.rotation) pushHist({t:'mod',n:g.n,id:item.id,before:b,after});
        else if(g.kind==='move'&&!g.moved&&!g.pinched){
          // Dokunma: nesneyi en üste çıkar.
          const list=getItems(g.n), k=list.findIndex(x=>x.id===item.id);
          if(k>=0&&k<list.length-1){ list.push(list.splice(k,1)[0]); pushHist({t:'ord',n:g.n,id:item.id,from:k,to:list.length-1}); persist(); renderPage(i); selectById(item.id); status('En üste alındı'); return; }
        }
        persist();
      }
    };
    el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end);
    el.addEventListener('click',e=>{e.stopPropagation();selectById(item.id);
      // parmakla ilk dokunuş seçti, hemen ardından ikinci dokunuş: çift dokunma sayılır (metni düzenle)
      const lt=lastTap, now=performance.now();
      if(lt&&lt.skip&&lt.id===item.id&&now-lt.t<350){ lt.skip=false; return; }   // seçen dokunuşun kendi tıklaması
      lastTap=null; if(lt&&lt.id===item.id&&now-lt.t<450) el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
    });
    el.addEventListener('dblclick',e=>{
      e.stopPropagation();
      if(item.type==='text'){
        (async()=>{
          let r;
          if(dlg()) r=await dlg().text({title:'Metni düzenle',value:item.text||'',color:item.color||'#483641',size:item.fontSize||22,font:item.font||'default',okText:'Kaydet'});
          else { const v=prompt('Metni düzenle:',item.text||''); r=v===null?null:{text:v,color:item.color,size:item.fontSize}; }
          if(!r||(r.text===item.text&&r.color===item.color&&r.size===item.fontSize&&(r.font||'default')===(item.font||'default')))return;
          const before={text:item.text||'',color:item.color,fontSize:item.fontSize,font:item.font},after={text:r.text,color:r.color,fontSize:r.size,font:r.font&&r.font!=='default'?r.font:undefined};
          const tmp=Object.assign({},item,after); await fitText(tmp,i); after.w=tmp.w; after.h=tmp.h; before.w=item.w; before.h=item.h;
          pushHist({t:'mod',n:pageNumber(i),id:item.id,before,after}); Object.assign(item,after);
          persist();renderPage(i);selectById(item.id);
        })();
      }
    });
  }
  window.studioAddEmoji=emoji=>addEmoji(emoji);
  window.studioAddText=async text=>{ const i=targetPage(); if(i<0||!text)return; const it={type:'text',text,x:.25,y:.3,w:.42,h:.12,fontSize:22,color:($('studioColor')||{}).value||'#222'}; await fitText(it,i); addItem(i,it); };
  function addEmoji(emoji){ const i=targetPage(); if(i<0)return; addItem(i,{type:'text',text:emoji,x:.42,y:.35,w:.16,h:.13,fontSize:54,color:'#483641'}); }
  $('stickerUploadBtn')?.addEventListener('click',()=>{ if(window.ajandaPhotoPop) return window.ajandaPhotoPop(); $('stickerFileInput').click(); });
  function editImageAsSticker(item,i){ return editImageWith(window.ajandaStickerMaker,item,i); }
  async function editImageWith(maker,item,i){
    if(!maker)return;
    let blob=null;
    if(item.imgId) blob=await imgBlob(item.imgId); else if(item.src) blob=await (await fetch(item.src)).blob();
    if(!blob)return;
    const res=await maker.open(blob); if(!res)return;
    const id=await imgPut(res.blob), r=pages[i].getBoundingClientRect();
    const before={imgId:item.imgId||null,src:item.src||null,w:item.w,h:item.h};
    const cx=item.x+item.w/2, cy=item.y+item.h/2;
    let w=item.w, h=w*r.width/(res.aspect*r.height); if(h>.95){h=.95;w=h*res.aspect*r.height/r.width;}
    const after={imgId:id,src:null,w,h,x:Math.max(0,Math.min(1-w,cx-w/2)),y:Math.max(0,Math.min(1-h,cy-h/2))};
    before.x=item.x; before.y=item.y;
    pushHist({t:'mod',n:pageNumber(i),id:item.id,before,after}); Object.assign(item,after);
    persist(); renderPage(i); selectById(item.id);
  }
  // Son eklenen fotoğraflar (fotoğraf kutusundaki "Son kullanılanlar" için)
  const RECENT_PH='ajanda-recent-photos';
  const recentPhotos=()=>{try{return JSON.parse(localStorage.getItem(RECENT_PH)||'[]')}catch(_){return []}};
  const notePhoto=id=>{ if(!id)return; const l=recentPhotos().filter(x=>x!==id); l.unshift(id); try{localStorage.setItem(RECENT_PH,JSON.stringify(l.slice(0,8)))}catch(_){} };
  async function addPhotoFiles(files,direct){
    files=[...files||[]].filter(f=>f.type.startsWith('image/'));
    if(!files.length)return;
    let makeSticker=false;
    if(!direct&&files.length===1&&dlg()&&window.ajandaStickerMaker){
      const v=await dlg().choice({title:'Fotoğraf nasıl eklensin?',options:[{icon:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l1.7 4.6 4.6 1.7-4.6 1.7L12 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>',label:'Otomatik sticker',sub:'Yapay zekâ nesneyi kendisi ayırır',value:'ai'},{icon:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="3"/><circle cx="9" cy="10.5" r="1.6"/><path d="M4.5 16.5l4.5-4 3.5 3 2.5-2 4.5 3.5"/></svg>',label:'Fotoğraf olarak ekle',sub:'Olduğu gibi sayfaya koyar',value:'photo'},{icon:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.6 8.4L19.5 17.5M8.6 15.6L19.5 6.5"/></svg>',label:'Elle sticker yap',sub:'Değnek, kement ve fırçayla',value:'sticker'}]});
      if(!v)return; makeSticker=v==='sticker'||v==='ai'; var aiMode=v==='ai';
    }
    for(const file of files){
      try{
        const blob=await fileToBlob(file,2400);
        if(makeSticker){ const res=await window.ajandaStickerMaker.open(blob,{ai:typeof aiMode!=='undefined'&&aiMode}); if(!res)continue; await addImageBlob(res.blob); }
        else notePhoto(await addImageBlob(blob));
      }catch(err){ console.warn(err); status('Fotoğraf eklenemedi'); }
    }
  }
  $('stickerFileInput')?.addEventListener('change',async e=>{ const f=[...e.target.files||[]]; e.target.value=''; await addPhotoFiles(f,!!window.__ajPhotoDirect); window.__ajPhotoDirect=false; });
  window.studioPhotos={ add:addPhotoFiles, recent:recentPhotos, note:notePhoto, forget:id=>{try{localStorage.setItem(RECENT_PH,JSON.stringify(recentPhotos().filter(x=>x!==id)))}catch(_){}} };
  document.querySelectorAll('[data-sticker]').forEach(b=>b.addEventListener('click',()=>addEmoji(b.dataset.sticker)));
  $('textAddBtn')?.addEventListener('click',async()=>{
    let r;
    if(dlg()) r=await dlg().text({title:'Metin ekle',value:'',color:$('studioColor').value,size:22,okText:'Ekle',anchor:$('textAddBtn')});
    else { const t=prompt('Sayfaya eklenecek metin:'); r=t?{text:t,color:$('studioColor').value,size:22}:null; }
    if(!r||!r.text)return;
    const i=targetPage(); if(i<0)return;
    const it={type:'text',text:r.text,x:.25,y:.3,w:.42,h:.12,fontSize:r.size,color:r.color,font:r.font&&r.font!=='default'?r.font:undefined};
    await fitText(it,i); addItem(i,it);
  });
  $('shapeAddBtn')?.addEventListener('click',async()=>{
    let r;
    if(dlg()) r=await dlg().shape({stroke:$('studioColor').value,anchor:$('shapeAddBtn')});
    else { const c=prompt('Şekil: daire veya kare','daire'); r=c?{shape:c.toLowerCase().includes('kare')?'square':'circle',fill:'#f3d8df',stroke:$('studioColor').value}:null; }
    if(!r)return;
    const i=targetPage(); if(i<0)return;
    addItem(i,{type:'shape',shape:r.shape,x:.4,y:.35,w:.18,h:.18,fill:r.fill,stroke:r.stroke,sw:r.sw||4});
  });
  $('studioColor')?.addEventListener('input',e=>{const c=$('penColor'); if(c){c.value=e.target.value;c.dispatchEvent(new Event('input',{bubbles:true}));}});
  $('studioSize')?.addEventListener('input',e=>{ $('studioSizeValue').textContent=e.target.value; const s=$('penSize'); if(s){s.value=Math.min(12,e.target.value);s.dispatchEvent(new Event('input',{bubbles:true}));} });
  // Kalem ön ayarları artık index.html içindeki kalem profilleri tarafından yönetiliyor.
  function download(name,blob){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  $('projectSaveBtn')?.addEventListener('click',async()=>{ const exp=clone(objects); for(const list of Object.values(exp)) for(const it of list) if(it.imgId){ try{ const b=await imgBlob(it.imgId); if(b){ it.src=await blobToDataURL(b); } }catch(_){} delete it.imgId; } const payload={format:'ajanda-defter-project',version:PROJECT_VERSION,createdAt:new Date().toISOString(),notes:localStorage.getItem('ajanda-ink-v1')||'{}',studioObjects:exp}; download('ajanda-projem.json',new Blob([JSON.stringify(payload)],{type:'application/json'}));status('Proje dosyası indirildi. PDF dosyanı ayrıca sakla.'); });
  $('projectOpenBtn')?.addEventListener('click',()=>$('projectFileInput').click());
  $('projectFileInput')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const p=JSON.parse(await file.text());if(p.format!=='ajanda-defter-project')throw new Error('Bu dosya Ajanda proje dosyası değil');if(p.notes)localStorage.setItem('ajanda-ink-v1',p.notes);objects=p.studioObjects||{};hist.undo.length=0;hist.redo.length=0;localStorage.setItem(STORE,JSON.stringify(objects));status('Proje açıldı. Notları yenilemek için sayfayı yenile.');refresh();}catch(err){alert('Proje açılamadı: '+err.message);}e.target.value='';});
  $('deleteObjectBtn')?.addEventListener('click',deleteSelected);
  document.addEventListener('keydown',e=>{
    if(!selected)return;
    if(e.key==='Delete'||e.key==='Backspace'){
      if(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))return;
      deleteSelected();
    }
  });
  pages.forEach((p,i)=>p.addEventListener('click',e=>{if(e.target===p||e.target.classList.contains('pdfPage'))deselect();}));
  // Görselin dışına dokununca seçim bırakılır (kitap alanında).
  document.addEventListener('pointerdown',e=>{
    if(!selected)return; const t=e.target; if(!t||!t.closest)return;
    if(t.closest('.studio-object')||!t.closest('.bookViewport'))return;
    deselect();
  },true);
  // Existing spread() updates the visible pages; observe hidden state without modifying v5 code.
  const observer=new MutationObserver(()=>refresh()); pages.forEach(p=>observer.observe(p,{attributes:true,attributeFilter:['hidden']}));
  // Sayfa çevrilince (spread() etiketi güncellenir) stickerlar yeni sayfalara göre yenilenir.
  const label=$('spreadLabel'); if(label) new MutationObserver(()=>refresh()).observe(label,{childList:true,characterData:true,subtree:true});

  // ---- Geri al / ileri al ----
  function findIndex(n,id){ return getItems(n).findIndex(x=>x.id===id); }
  function insertAt(n,item,index){ const list=getItems(n); if(findIndex(n,item.id)<0) list.splice(Math.min(index,list.length),0,clone(item)); }
  function removeById(n,id){ const list=getItems(n), k=list.findIndex(x=>x.id===id); if(k>=0) list.splice(k,1); if(selected===id) deselect(); }
  function applyAction(a,forward){
    if(a.t==='add'){ forward?insertAt(a.n,a.item,a.index):removeById(a.n,a.item.id); }
    else if(a.t==='del'){ forward?removeById(a.n,a.item.id):insertAt(a.n,a.item,a.index); }
    else if(a.t==='fn'){ try{ forward?a.redo():a.undo(); }catch(e){ console.warn(e); } }
    else if(a.t==='ord'){ const list=getItems(a.n), k=findIndex(a.n,a.id); if(k>=0){ const it=list.splice(k,1)[0]; list.splice(Math.min(forward?a.to:a.from,list.length),0,it); } }
    else if(a.t==='mod'){ const k=findIndex(a.n,a.id); if(k>=0) Object.assign(getItems(a.n)[k],clone(forward?a.after:a.before)); }
    persist(); refresh(); updateDeleteButton();
  }
  document.addEventListener('click',e=>{
    const t=e.target&&e.target.closest?e.target:null; if(!t)return;
    if(t.closest('#undoBtn')){
      const top=hist.undo[hist.undo.length-1];
      if(top&&top.mark>=strokeCount()){ e.stopImmediatePropagation(); e.preventDefault(); hist.undo.pop(); applyAction(top,false); hist.redo.push(top); status('Geri alındı'); }
    } else if(t.closest('#redoBtn')){
      const top=hist.redo[hist.redo.length-1];
      if(top&&top.mark===strokeCount()){ e.stopImmediatePropagation(); e.preventDefault(); hist.redo.pop(); applyAction(top,true); hist.undo.push(top); status('İleri alındı'); }
    }
  },true);
  // Yeni bir çizgi çizilince ileri alınacak nesne işlemleri geçersiz olur.
  document.addEventListener('pointerdown',e=>{
    try{ if(e.pointerType==='pen'&&e.target.classList&&e.target.classList.contains('ink')&&(tool==='pen'||tool==='eraser')) hist.redo.length=0; }catch(_){}
  },true);

  // ---- Nesneleri tuvale çizme (sayfa görüntüsü, sayfa çevirme, yakınlaşma, dışa aktarma) ----
  // Bellek: eskiden her resim tam boyutta çözülüp tutuluyordu (1600×1200 fotoğraf = 7,7 MB); bol fotoğraflı defterde
  // yüzlerce MB birikiyor, tarayıcı bu çözülmüş veriyi kendiliğinden bırakmıyor ve sistem uygulamayı kapatıyordu.
  // Artık resim yalnızca ekranda gerektiği boyutta, ana iş parçacığı dışında çözülür (ImageBitmap); toplamı sabit bir
  // sınırı aşmaz ve bırakılan kopya anında serbest kalır. Asıl resim (IndexedDB) değişmez; yakınlaşınca daha büyük kopya
  // hazırlanır, o gelene kadar eldeki kopya çizilir.
  const MEMK=(navigator.deviceMemory||4)>=6?1:(navigator.deviceMemory||4)>=4?.7:.5;
  const BMP_PIX=Math.round(14e6*MEMK), BMP_KEEP_MS=1500, BMP_MAX=2048;
  const bmps=new Map(), dims=new Map(), bmpWait=new Map(), bmpBad=new Set();   // anahtar: imgId (ya da adres)
  // Küçük kopyalar (en uzun kenar 160 px), her resim için bir kez hazırlanır:
  //  - sayfa uzaktan görünürken (ekranda resim zaten ~160 px'ten küçük) doğrudan bu çizilir, büyük kopya hiç çözülmez:
  //    yakınlaşıp uzaklaşınca yüzlerce resmin yeniden çözülmesi (tablette saniyeler, bu arada boşluklar) olmaz
  //  - büyük kopya bellek için bırakılmışsa ya da yenisi çözülüyorsa keskini gelene kadar bu çizilir (resim yerinde boşluk kalmaz)
  // Toplamı sınırlı (≈ 250 resim ≈ 20 MB); sınır aşılınca önce ekranda olmayan sayfalarınki bırakılır.
  const thumbs=new Map(), TH_SIDE=160, TH_PIX=Math.round(5e6*MEMK); let thPix=0;
  const thPut=(k,bm)=>{ const o=thumbs.get(k); if(o){ thumbs.delete(k); thPix-=o.px; try{ o.bm.close(); }catch(_){} } const px=bm.width*bm.height; thumbs.set(k,{bm,px,side:Math.max(bm.width,bm.height)}); thPix+=px;
    if(thPix<=TH_PIX)return; const vis=onScreen();
    for(const pass of [0,1]) for(const [kk,v] of [...thumbs]){ if(thPix<=TH_PIX||thumbs.size<=1)return; if(kk===k||(pass===0&&vis.has(kk)))continue; thumbs.delete(kk); thPix-=v.px; try{ v.bm.close(); }catch(_){} } };
  const thGet=k=>{ const v=thumbs.get(k); if(!v)return null; thumbs.delete(k); thumbs.set(k,v); return v.bm; };
  // küçük kopya bu boyut için yeterince keskin mi (ekrandaki boyutun en az %85'i)
  const thOk=(k,need)=>{ const v=thumbs.get(k); return !!v&&v.side>=need*.85; };
  let bmpPix=0, bmpQ=Promise.resolve(), readyT=0;
  (window.__ajMem=window.__ajMem||{}).stickerResim=()=>(bmpPix+thPix)*4/1048576;
  const ik=it=>it.imgId||it.src||'';
  // merkezi bellek bütçesine katılır (app.js); son 2 sn içinde çizilen kopyalara dokunulmaz
  if(window.ajandaMemRegister) window.ajandaMemRegister('sticker',()=>bmpPix,()=>{ for(const v of bmps.values()) return performance.now()-v.t<2000?Infinity:v.t; return Infinity; },()=>{ const k=bmps.keys().next().value; if(k!==undefined) bmpDrop(k); });
  const sideFor=need=>{ let s=256; while(s<need&&s<BMP_MAX) s*=2; return s; };
  const bmpDrop=k=>{ const t=bmps.get(k); if(!t)return; bmps.delete(k); bmpPix-=t.px; try{ t.bm.close(); }catch(_){} };
  // önce ekranda olmayan sayfaların kopyaları bırakılır, sonra en eski kullanılanlar
  const onScreen=()=>{ const s=new Set(); try{ pages.forEach((p,i)=>{ if(!p.hidden) for(const it of getItems(pageNumber(i))) s.add(ik(it)); }); }catch(_){} return s; };
  const bmpTrim=(lim,keepRecent)=>{ if(bmpPix<=lim)return; const now=performance.now(), vis=onScreen();
    for(const pass of [0,1]) for(const [k,v] of [...bmps]){ if(bmpPix<=lim)return; if(pass===0&&vis.has(k))continue; if(keepRecent&&now-v.t<BMP_KEEP_MS)continue; bmpDrop(k); } };
  const srcBlob=async it=>{ if(it.imgId){ const b=await imgBlob(it.imgId); if(b)return b; } const s=itemSrc(it); return s?(await fetch(s)).blob():null; };
  const fitOpt=(d,side)=>d[0]>=d[1]?{resizeWidth:side,resizeQuality:'high'}:{resizeHeight:side,resizeQuality:'high'};
  // yeni kopya gelince ekrandaki sayfa(lar) yeniden birleştirilir
  const imagesReady=()=>{ if(readyT)return; readyT=setTimeout(()=>{ readyT=0; try{ window.ajandaObjImagesReady&&window.ajandaObjImagesReady(); }catch(_){} },60); };
  function loadBmp(it,k,side){
    const w=bmpWait.get(k); if(w&&w.side>=side)return w.p;
    // sırayla çözülür: aynı anda birkaç dev fotoğraf çözülüp bellekte tepe yapmasın
    const run=bmpQ.catch(()=>{}).then(async()=>{
      const cur=bmps.get(k); if(cur&&cur.side>=side)return;
      const blob=await srcBlob(it); if(!blob)throw new Error('yok');
      let d=dims.get(k), bm;
      if(!d){ const full=await createImageBitmap(blob); d=[full.width,full.height]; dims.set(k,d);
        if(Math.max(d[0],d[1])<=side*1.4) bm=full;
        else { try{ bm=await createImageBitmap(full,fitOpt(d,side)); } finally { try{ full.close(); }catch(_){} } } }
      else bm=Math.max(d[0],d[1])<=side*1.4?await createImageBitmap(blob):await createImageBitmap(blob,fitOpt(d,side));
      if(!thumbs.has(k)){ try{ thPut(k,Math.max(bm.width,bm.height)<=TH_SIDE?await createImageBitmap(bm):await createImageBitmap(bm,fitOpt([bm.width,bm.height],TH_SIDE))); }catch(_){} }
      const old=bmps.get(k); if(old&&old.side>=side){ try{ bm.close(); }catch(_){} return; }
      bmpDrop(k);
      const t={bm,side:Math.max(d[0],d[1])<=side*1.4?Infinity:side,px:bm.width*bm.height,t:performance.now()};
      bmps.set(k,t); bmpPix+=t.px; bmpTrim(BMP_PIX,true); imagesReady(); if(window.ajandaMemCheck) window.ajandaMemCheck();
    });
    bmpQ=run;
    const e={side,p:null}; e.p=run.catch(()=>{ bmpBad.add(k); }).finally(()=>{ if(bmpWait.get(k)===e)bmpWait.delete(k); });
    bmpWait.set(k,e); return e.p;
  }
  // çizim için hazır görüntü (gerekirse daha büyüğü arka planda istenir); hiç yoksa null
  function bmpGet(it,need){
    const k=ik(it); if(!k||bmpBad.has(k))return null;
    const side=sideFor(need), t=bmps.get(k);
    if(t&&(t.side>=side||!thOk(k,need))){ t.t=performance.now(); bmps.delete(k); bmps.set(k,t); if(t.side<side) loadBmp(it,k,side); return t.bm; }
    if(thOk(k,need)) return thGet(k);
    if(t){ t.t=performance.now(); bmps.delete(k); bmps.set(k,t); loadBmp(it,k,side); return t.bm; }
    if(typeof createImageBitmap!=='function')return null;
    loadBmp(it,k,side); return thGet(k);
  }
  const bmpNeedsLoad=(it,need)=>{ const k=ik(it); if(!k||bmpBad.has(k)||thOk(k,need))return false; const t=bmps.get(k); return !t||t.side<sideFor(need); };
  const pageDpr=()=>Math.min(window.devicePixelRatio||1,3);
  const pageBox=()=>{ const pg=pages.find(p=>!p.hidden); return pg?[pg.offsetWidth,pg.offsetHeight]:[0,0]; };
  const needOf=(it,W,H,sc)=>Math.max(it.w*W,it.h*H)*sc;
  // Bellek: bir sayfanın resimlerinin toplam isteği bütçenin yarısını aşmasın. Yoğun stickerlı sayfada yakınlaşınca her
  // resim 2048 px istenince toplam bütçeyi aşıyor, kopyalar birbirini silip sürekli yeniden çözülüyordu (gidip gelme, bellek baskısı).
  const scCap=(n,W,H,sc)=>{ let tot=0; for(const it of (objects[n]||[])) if(it.type==='image'){ const s=sideFor(needOf(it,W,H,sc)); tot+=s*s*.75; }
    const lim=BMP_PIX*.45; return tot>lim?sc*Math.sqrt(lim/tot):sc; };
  window.studioObjScale=(n,W,H,sc)=>scCap(n,W,H,sc);
  // bellek darlığında bütün büyük kopyalar bırakılabilir; küçük yedekler kalır (resim yerinde boşluk olmaz)
  window.studioDropBitmaps=()=>{ for(const k of [...bmps.keys()]) bmpDrop(k); };
  // Bellek: ekrandaki sayfaların dışındaki resim kopyaları bırakılır (uygulama arka planda / bellek darken)
  window.studioTrimImages=()=>{ const keep=new Set(); pages.forEach((p,i)=>{ if(!p.hidden) for(const it of getItems(pageNumber(i))) keep.add(ik(it)); }); for(const k of [...bmps.keys()]) if(!keep.has(k)) bmpDrop(k); urlTrim(0); };
  // Ekranda olmayan resimlerin bellekteki adresleri (ve kopyaları) birikmesin
  function urlTrim(max){
    if(imgUrls.size<=max)return;
    const used=new Set(); document.querySelectorAll('img').forEach(im=>used.add(im.getAttribute('src')));
    for(const [id,u] of [...imgUrls]){ if(imgUrls.size<=max)break; if(used.has(u))continue; imgUrls.delete(id); try{ URL.revokeObjectURL(u); }catch(_){} }
  }
  window.studioPrepare=async(numbers,opt)=>{
    const [W,H]=pageBox(), sc0=(opt&&opt.scale)||pageDpr(), first=[], up=[];
    if(W&&H) for(const n of numbers){ const sc=scCap(n,W,H,sc0); for(const it of (objects[n]||[])) if(it.type==='image'){ const need=needOf(it,W,H,sc); if(!bmpNeedsLoad(it,need))continue;
      const p=loadBmp(it,ik(it),sideFor(need)); (bmps.has(ik(it))?up:first).push(p); } }
    // hiç kopyası olmayan resim beklenir (sayfa eksik görünmesin); daha büyüğü en fazla kısa bir süre beklenir
    if(first.length) await Promise.all(first);
    if(up.length) await (opt&&opt.full?Promise.all(up):Promise.race([Promise.all(up),new Promise(r=>setTimeout(r,400))]));
    const jobs=[];
    try{ if(document.fonts&&window.ajandaFonts) for(const n of numbers) for(const it of (objects[n]||[])) if(it.type==='text'&&it.font){ const F=window.ajandaFonts.get(it.font); if(F.f){ const sp=F.w+' 32px '+F.f; let ok=false; try{ ok=document.fonts.check(sp); }catch(_){} if(!ok) jobs.push(document.fonts.load(sp).catch(()=>{})); } } }catch(_){}
    if(jobs.length) await Promise.all(jobs);   // hazırsa beklemeden döner (sayfa çevirme hemen başlar)
  };
  window.studioSelectedId=()=>selected;
  // Sayfaya işlenecek resimlerden henüz hazır olmayanlar (hazır olunca sayfa yeniden birleştirilir). W,H: sayfanın css ölçüsü, sc: piksel oranı.
  window.studioPendingImages=(n,W,H,sc)=>{ if(!W||!H){ [W,H]=pageBox(); } sc=sc||pageDpr(); const out=[];
    if(W&&H) sc=scCap(n,W,H,sc);
    for(const it of (objects[n]||[])) if(it.type==='image'&&W&&H){ const need=needOf(it,W,H,sc); if(!bmpNeedsLoad(it,need))continue; const p=loadBmp(it,ik(it),sideFor(need)); out.push({addEventListener:(_,fn)=>{ p.then(fn); }}); }
    return out; };
  window.studioPageHasObjects=n=>getItems(n).length>0;
  /* Kement (extras.js): kementin içine düşen nesneler seçilir, birlikte sürüklenir / büyütülür / başka sayfaya taşınır. */
  window.studioObjsInPoly=(n,inside,withLocked)=>(objects[n]||[]).filter(it=>(withLocked||!it.locked)&&inside(it.x+it.w/2,it.y+it.h/2)).map(it=>it.id);
  window.studioObjsGet=(n,ids)=>(objects[n]||[]).filter(it=>ids.includes(it.id));
  window.studioObjsChanged=done=>{ refresh(); if(done) persist(); else if(window.ajandaCompose) window.ajandaCompose(); };
  window.studioMoveObjs=(from,to,ids)=>{ const src=getItems(from),mv=src.filter(it=>ids.includes(it.id)); if(!mv.length)return 0; objects[from]=src.filter(it=>!ids.includes(it.id)); objects[to]=getItems(to).concat(mv); deselect(); persist(); refresh(); return mv.length; };
  // Nesnelerin sayfa üstündeki kutuları (0–1, döndürme dahil kaba kutu) ve imzaları: karo motoru yalnızca değişen nesnenin karolarını yeniler
  window.studioObjBoxes=n=>{ const [W,H]=pageBox(); return (objects[n]||[]).map(it=>{ fixBox(it,W,H); const cx=it.x+it.w/2, cy=it.y+it.h/2; let hw=it.w/2, hh=it.h/2;
    if(it.rotation&&W&&H){ const r=Math.hypot(it.w*W,it.h*H)/2; hw=r/W; hh=r/H; }
    const m=.01; return { id:it.id, img:it.type==='image', sig:[it.x,it.y,it.w,it.h,it.rotation,it.fontSize,it.text,it.color,it.imgId,it.shape,it.fill,it.stroke,it.sw,it.font,it.locked?1:0].join('\u0001'), b:[cx-hw-m,cy-hh-m,cx+hw+m,cy+hh+m] }; }); };
  window.studioPageSig=n=>(objects[n]||[]).map(it=>[it.id,it.x,it.y,it.w,it.h,it.rotation,it.fontSize,it.text,it.color,it.imgId,it.shape,it.fill,it.stroke,it.sw,it.font,it.locked?1:0].join(',')).join(';');
  // Yalnızca tek nesneyi çizer (yakınlaşmada seçili nesne keskin katmanla aynı yöntemle gösterilsin). Resim hazır değilse false.
  window.studioPaintOne=(ctx,n,W,H,id)=>{ const it=(objects[n]||[]).find(o=>o.id===id); if(!it)return false; if(it.type==='image'){ let sc=1; try{ const m=ctx.getTransform(); sc=Math.hypot(m.a,m.b); }catch(_){} if(!bmpGet(it,needOf(it,W,H,scCap(n,W,H,sc))))return false; } window.studioPaintObjects(ctx,n,W,H,null,id); return true; };
  window.studioGeomKey=(n,id)=>{ const it=(objects[n]||[]).find(o=>o.id===id); return it?[it.x,it.y,it.w,it.h,it.rotation,it.fontSize,it.text,it.color,it.fill,it.stroke,it.sw,it.shape,it.imgId,it.font].join('|'):''; };
  window.studioPaintObjects=(ctx,n,W,H,skipId,onlyId)=>{
    const family=getComputedStyle(document.body).fontFamily||'sans-serif';
    let capK=1; try{ const m=ctx.getTransform(), s0=Math.hypot(m.a,m.b); if(s0>0) capK=scCap(n,W,H,s0)/s0; }catch(_){}
    for(const it of (objects[n]||[])){
      if(skipId&&it.id===skipId)continue;
      if(onlyId&&it.id!==onlyId)continue;
      fixBox(it,W,H); const w=it.w*W, h=it.h*H, x=it.x*W, y=it.y*H;
      let bm=null, d=null;
      if(it.type==='image'){
        // tuvalin dışında kalan resim (yakınlaşmada ekran dışı) hiç çizilmez, kopyası da istenmez
        let sc=1, cm=Infinity; const cv=ctx.canvas;
        try{ const m=ctx.getTransform(); sc=Math.hypot(m.a,m.b);
          if(cv&&cv.width&&cv.height){ cm=Math.max(cv.width,cv.height); const cx=m.a*(x+w/2)+m.c*(y+h/2)+m.e, cy=m.b*(x+w/2)+m.d*(y+h/2)+m.f, r=Math.hypot(w,h)/2*sc;
            if(cx+r<0||cy+r<0||cx-r>cv.width||cy-r>cv.height)continue; } }catch(_){}
        bm=bmpGet(it,Math.min(Math.max(w,h)*sc*capK,cm)); if(!bm)continue; d=dims.get(ik(it))||[bm.width,bm.height];
      }
      ctx.save();
      ctx.translate(x+w/2,y+h/2); ctx.rotate((it.rotation||0)*Math.PI/180); ctx.translate(-w/2,-h/2);
      if(it.type==='image'){
        const k=Math.min(w/d[0],h/d[1]), dw=d[0]*k, dh=d[1]*k;
        ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
        ctx.drawImage(bm,(w-dw)/2,(h-dh)/2,dw,dh);
      } else if(it.type==='shape'){
        const k=Math.min(w,h)/100; ctx.translate((w-100*k)/2,(h-100*k)/2); ctx.scale(k,k);
        const noFill=it.fill==='none'||it.shape==='line'; ctx.fillStyle=noFill?'rgba(0,0,0,0)':(it.fill||'#f3d8df'); ctx.strokeStyle=it.stroke||'#a66e87'; ctx.lineWidth=it.sw||4; ctx.lineCap='round';
        ctx.beginPath();
        if(SHAPE_PATHS[it.shape]){ const p=new Path2D(SHAPE_PATHS[it.shape]); ctx.lineJoin='round'; if(!noFill)ctx.fill(p); ctx.stroke(p); ctx.restore(); continue; }
        else if(it.shape==='circle') ctx.arc(50,50,43,0,Math.PI*2);
        else if(ctx.roundRect) ctx.roundRect(7,7,86,86,7); else ctx.rect(7,7,86,86);
        if(!noFill)ctx.fill(); ctx.stroke();
      } else {
        const fs=it.fontSize||36, lh=fs*1.2;
        const F=it.font&&window.ajandaFonts?window.ajandaFonts.get(it.font):null;
        ctx.font=(F?F.w:600)+' '+fs+'px '+(F&&F.f?F.f:family); ctx.fillStyle=it.color||'#483641'; ctx.textBaseline='top';
        let row=0;
        for(const para of String(it.text||'').split('\n')){
          let line='';
          for(const word of para.split(' ')){
            const test=line?line+' '+word:word;
            if(line&&ctx.measureText(test).width>w*1.06+2){ ctx.fillText(line,0,row*lh); row++; line=word; } else line=test;
          }
          ctx.fillText(line,0,row*lh); row++;
        }
      }
      ctx.restore();
    }
  };
  refresh();
  updateDeleteButton();
  migrateLegacy();
})();
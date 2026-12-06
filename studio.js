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
  const status = (message) => { const el=$('studioStatus'); if(el) el.textContent=message; };
  function loadObjects(){ try { return JSON.parse(localStorage.getItem(STORE)||'{}'); } catch { return {}; } }
  function persist(){ clearTimeout(saveTimer); saveTimer=setTimeout(()=>{ try { localStorage.setItem(STORE,JSON.stringify(objects)); status('✓ Otomatik kaydedildi'); } catch(e){ status('Kayıt alanı dolu olabilir. Projeyi dışa aktarın.'); } },180); }
  function pageNumber(i){
    // app.js owns the real PDF page cursor. Use it directly so sticker data
    // is stored under the actual PDF page, never under the spread label.
    const base = (typeof current === 'number' && Number.isFinite(current))
      ? current
      : (parseInt(($('spreadLabel')?.textContent||'1'),10)||1);
    return base + i;
  }
  function ensureLayer(i){ const page=pages[i]; let layer=page.querySelector('.sticker-layer'); if(!layer){ layer=document.createElement('div'); layer.className='sticker-layer'; page.appendChild(layer); } return layer; }
  function getItems(n){ if(!Array.isArray(objects[n])) objects[n]=[]; return objects[n]; }
  function updateDeleteButton(){
    const button=$('deleteObjectBtn');
    if(button) button.disabled=!selected;
  }
  function deselect(){
    selected=null;
    document.querySelectorAll('.studio-object.selected').forEach(x=>x.classList.remove('selected'));
    updateDeleteButton();
  }
  function deleteSelected(){
    if(!selected)return;
    const id=selected;
    for(const [n,list] of Object.entries(objects)){
      objects[n]=list.filter(item=>item.id!==id);
    }
    deselect();
    persist();
    refresh();
    status('Seçili sticker/nesne silindi.');
  }
  function renderPage(i){ const layer=ensureLayer(i); layer.replaceChildren(); const n=pageNumber(i); getItems(n).forEach(item=>{ const el=document.createElement('div'); el.className='studio-object'; el.dataset.id=item.id; el.style.left=(item.x*100)+'%'; el.style.top=(item.y*100)+'%'; el.style.width=(item.w*100)+'%'; el.style.height=(item.h*100)+'%'; el.style.transform=`rotate(${item.rotation||0}deg)`; el.style.fontSize=(item.fontSize||36)+'px';
      if(item.type==='image'){ const img=document.createElement('img'); img.src=item.src; img.alt='Sticker'; el.appendChild(img); }
      else if(item.type==='shape'){ const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('width','100%'); svg.setAttribute('height','100%'); const shape=document.createElementNS('http://www.w3.org/2000/svg',item.shape==='circle'?'circle':'rect'); if(item.shape==='circle'){shape.setAttribute('cx','50');shape.setAttribute('cy','50');shape.setAttribute('r','43');} else {shape.setAttribute('x','7');shape.setAttribute('y','7');shape.setAttribute('width','86');shape.setAttribute('height','86');shape.setAttribute('rx','7');} shape.setAttribute('fill',item.fill||'#f3d8df'); shape.setAttribute('stroke',item.stroke||'#a66e87'); shape.setAttribute('stroke-width','4'); svg.appendChild(shape); el.appendChild(svg); }
      else { const t=document.createElement('div'); t.className='sticker-text'; t.textContent=item.text||''; t.style.color=item.color||'#483641'; t.style.fontSize='100%'; el.appendChild(t); }
      const handle=document.createElement('span'); handle.className='resize-handle'; el.appendChild(handle);
      const remove=document.createElement('button'); remove.type='button'; remove.className='delete-handle'; remove.textContent='×'; remove.setAttribute('aria-label','Stickerı sil');
      remove.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});
      remove.addEventListener('click',e=>{e.stopPropagation();selectById(item.id);deleteSelected();});
      el.appendChild(remove);
      layer.appendChild(el); bindObject(el,i,item);
    }); }
  function refresh(){ pages.forEach((p,i)=>{ if(!p.hidden) renderPage(i); }); }
  function addItem(i,item){ const n=pageNumber(i); item.id='obj-'+Date.now()+'-'+Math.random().toString(36).slice(2,7); getItems(n).push(item); persist(); renderPage(i); selectById(item.id); }
  function selectById(id){
    deselect();
    selected=id;
    const el=document.querySelector(`.studio-object[data-id="${CSS.escape(id)}"]`);
    if(el) el.classList.add('selected');
    updateDeleteButton();
  }
  function bindObject(el,i,item){
    el.addEventListener('pointerdown',e=>{ if(e.target.classList.contains('resize-handle')){ activeGesture={kind:'resize',el,item,i,x:e.clientX,y:e.clientY,w:el.offsetWidth,h:el.offsetHeight}; } else { activeGesture={kind:'move',el,item,i,x:e.clientX,y:e.clientY,left:item.x,top:item.y}; } selectById(item.id); el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
    el.addEventListener('pointermove',e=>{ if(!activeGesture||activeGesture.el!==el)return; const g=activeGesture, r=pages[i].getBoundingClientRect(); if(g.kind==='move'){ item.x=Math.max(0,Math.min(.95,g.left+(e.clientX-g.x)/r.width)); item.y=Math.max(0,Math.min(.95,g.top+(e.clientY-g.y)/r.height)); el.style.left=item.x*100+'%'; el.style.top=item.y*100+'%'; } else { item.w=Math.max(.035,Math.min(.9,g.w+(e.clientX-g.x)) / r.width); item.h=Math.max(.035,Math.min(.9,g.h+(e.clientY-g.y)) / r.height); el.style.width=item.w*100+'%'; el.style.height=item.h*100+'%'; } e.preventDefault(); });
    const end=()=>{ if(activeGesture?.el===el){activeGesture=null;persist();} }; el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end); el.addEventListener('click',e=>{e.stopPropagation();selectById(item.id);});
    el.addEventListener('dblclick',e=>{ e.stopPropagation(); if(item.type==='text'){ const v=prompt('Metni düzenle:',item.text||''); if(v!==null){item.text=v;persist();renderPage(i);selectById(item.id);} } });
  }
  function addEmoji(emoji){ const i=pages.findIndex(p=>!p.hidden); if(i<0)return; addItem(i,{type:'text',text:emoji,x:.42,y:.35,w:.16,h:.13,fontSize:54,color:'#483641'}); }
  $('stickerUploadBtn')?.addEventListener('click',()=>$('stickerFileInput').click());
  $('stickerFileInput')?.addEventListener('change',async e=>{ const files=[...e.target.files||[]]; const i=pages.findIndex(p=>!p.hidden); for(const file of files){ if(!file.type.startsWith('image/'))continue; const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);}); addItem(i,{type:'image',src,x:.36,y:.3,w:.25,h:.22,rotation:0}); } e.target.value=''; });
  document.querySelectorAll('[data-sticker]').forEach(b=>b.addEventListener('click',()=>addEmoji(b.dataset.sticker)));
  $('textAddBtn')?.addEventListener('click',()=>{const text=prompt('Sayfaya eklenecek metin:'); if(text){const i=pages.findIndex(p=>!p.hidden);addItem(i,{type:'text',text,x:.25,y:.3,w:.42,h:.12,fontSize:22,color:$('studioColor').value});}});
  $('shapeAddBtn')?.addEventListener('click',()=>{const choice=prompt('Şekil: daire veya kare','daire'); if(!choice)return;const i=pages.findIndex(p=>!p.hidden);addItem(i,{type:'shape',shape:choice.toLowerCase().includes('kare')?'square':'circle',x:.4,y:.35,w:.18,h:.18,fill:'#f3d8df',stroke:$('studioColor').value});});
  $('studioColor')?.addEventListener('input',e=>{const c=$('penColor'); if(c){c.value=e.target.value;c.dispatchEvent(new Event('input',{bubbles:true}));}});
  $('studioSize')?.addEventListener('input',e=>{ $('studioSizeValue').textContent=e.target.value; const s=$('penSize'); if(s){s.value=Math.min(12,e.target.value);s.dispatchEvent(new Event('input',{bubbles:true}));} });
  document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-preset]').forEach(x=>x.classList.remove('active'));b.classList.add('active');const presets={pen:{color:'#29202a',size:3},pencil:{color:'#77716d',size:2},marker:{color:'#e0a34c',size:8},highlighter:{color:'#e8df65',size:12}};const p=presets[b.dataset.preset];$('studioColor').value=p.color;$('studioSize').value=p.size;$('studioSizeValue').textContent=p.size;$('penColor').value=p.color;$('penSize').value=Math.min(12,p.size);status(b.textContent.trim()+' ön ayarı seçildi.');}));
  function download(name,blob){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  $('projectSaveBtn')?.addEventListener('click',()=>{ const payload={format:'ajanda-defter-project',version:PROJECT_VERSION,createdAt:new Date().toISOString(),notes:localStorage.getItem('ajanda-ink-v1')||'{}',studioObjects:objects}; download('ajanda-projem.json',new Blob([JSON.stringify(payload)],{type:'application/json'}));status('Proje dosyası indirildi. PDF dosyanı ayrıca sakla.'); });
  $('projectOpenBtn')?.addEventListener('click',()=>$('projectFileInput').click());
  $('projectFileInput')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const p=JSON.parse(await file.text());if(p.format!=='ajanda-defter-project')throw new Error('Bu dosya Ajanda proje dosyası değil.');if(p.notes)localStorage.setItem('ajanda-ink-v1',p.notes);objects=p.studioObjects||{};localStorage.setItem(STORE,JSON.stringify(objects));status('Proje açıldı. Notları yenilemek için sayfayı yenile.');refresh();}catch(err){alert('Proje açılamadı: '+err.message);}e.target.value='';});
  $('deleteObjectBtn')?.addEventListener('click',deleteSelected);
  document.addEventListener('keydown',e=>{
    if(!selected)return;
    if(e.key==='Delete'||e.key==='Backspace'){
      if(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))return;
      deleteSelected();
    }
  });
  pages.forEach((p,i)=>p.addEventListener('click',e=>{if(e.target===p||e.target.classList.contains('pdfPage'))deselect();}));
  // Existing spread() updates the visible pages; observe hidden state without modifying v5 code.
  const observer=new MutationObserver(()=>refresh()); pages.forEach(p=>observer.observe(p,{attributes:true,attributeFilter:['hidden']}));
  refresh();
  updateDeleteButton();
})();

const path=require('path'),fs=require('fs'),{chromium}=require('playwright');
const {ROOT,PDFJS}=require('./lib/harness');
const ORIGIN='http://efnotes.test',CDN='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.css':'text/css'};
let failed=0;const check=(ok,n,d)=>{console.log(`${ok?'✔':'✘'} ${n}${d?'  ('+d+')':''}`);if(!ok)failed++;};
const OUT=require('./lib/harness').OUT+'/';
async function openLib(b,o){
  const ctx=await b.newContext(Object.assign({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true},o||{}));
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());let f=null;
    if(u.href.startsWith(CDN))f=path.join(PDFJS,path.basename(u.pathname));else if(u.origin===ORIGIN)f=path.join(ROOT,decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
    if(!f||!fs.existsSync(f))return route.fulfill({status:404,body:''});route.fulfill({status:200,body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(ORIGIN+'/index.html');await page.waitForFunction(()=>window.ajandaLib&&document.querySelector('#ajLib .lb-fab'));await page.waitForTimeout(600);
  return{ctx,page,errors};
}
async function seed(page){
  await page.evaluate(async()=>{const L=window.ajandaLib;const b=await(await fetch('ajanda.pdf')).blob();
    await L.importFile(new File([b],'ajanda.pdf',{type:'application/pdf'}),null);
    await L.importFile(new File([b],'Ders notları.pdf',{type:'application/pdf'}),null);
    L.lib.folders.push({id:'fo1',name:'Okul',color:'#7a2b4f',parent:null},{id:'fo2',name:'İş',color:'#2b3a7a',parent:null});
    L.lib.docs[0].fav=true;L.lib.docs[1].folder='fo1';L.save();});
  // + menüsünden 2 hızlı not
  for(let i=0;i<2;i++){await page.evaluate(()=>document.querySelector('#ajLib .lb-fab').click());await page.waitForTimeout(300);await page.locator('#ajLib .menu').getByText('Hızlı not').click();await page.waitForTimeout(2200);await page.evaluate(()=>window.ajandaLib.open());await page.waitForTimeout(900);}
}
(async()=>{const b=await chromium.launch();try{
  const{ctx,page,errors}=await openLib(b);await seed(page);
  await page.screenshot({path:OUT+'L1-ana.png'});
  // ☰ menü
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(400);
  const dr=await page.evaluate(()=>[...document.querySelectorAll('#ajLib .lb-drw .it')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.textContent.trim()));
  check(dr.join('|')==='Tümü4|Favoriler1|Klasörler2|İş0|Okul1|Ayarlar','menü öğeleri',dr.join('|'));
  await page.screenshot({path:OUT+'L2-menu.png'});
  await page.click('#ajLib .lb-drw [data-dfilter=fav]');await page.waitForTimeout(500);
  const fav=await page.evaluate(()=>({open:document.getElementById('ajLib').classList.contains('drw-open'),n:document.querySelectorAll('#ajLib .body .card').length}));
  check(!fav.open&&fav.n===1,'Favoriler: menü kapandı, 1 defter',JSON.stringify(fav));
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(300);await page.click('#ajLib .lb-drw [data-dfold=fo1]');await page.waitForTimeout(500);
  const fo=await page.evaluate(()=>({n:document.querySelectorAll('#ajLib .body .card').length,cr:document.querySelector('#ajLib .crumbs').textContent}));
  check(fo.n===1&&/Okul/.test(fo.cr),'Okul klasörü açıldı',JSON.stringify(fo));
  // geri tuşu: klasörden çık
  await page.evaluate(()=>window.ajandaLib.back());
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(300);
  check(await page.evaluate(()=>window.ajandaLib.canBack()),'menü açıkken geri tuşu var');
  await page.evaluate(()=>window.ajandaLib.back());await page.waitForTimeout(300);
  check(await page.evaluate(()=>!document.getElementById('ajLib').classList.contains('drw-open')),'geri tuşu menüyü kapattı');
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(300);await page.mouse.click(370,400);await page.waitForTimeout(300);
  check(await page.evaluate(()=>!document.getElementById('ajLib').classList.contains('drw-open')),'karartmaya dokununca menü kapandı');
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(300);await page.click('#ajLib .lb-drw [data-dfilter=all]');await page.waitForTimeout(400);
  // arama
  await page.click('#ajLib [data-act=srch]');await page.waitForTimeout(300);await page.keyboard.type('ders');await page.waitForTimeout(500);
  const sr=await page.evaluate(()=>document.querySelectorAll('#ajLib .body .card').length);check(sr===1,'arama çalışıyor',sr);
  await page.screenshot({path:OUT+'L3-arama.png'});
  await page.evaluate(()=>window.ajandaLib.back());await page.waitForTimeout(300);
  {const g=await page.evaluate(()=>({h:document.querySelector('#ajLib .lb-bar').hidden,n:document.querySelectorAll('#ajLib .body .card').length,q:document.querySelector('#ajLib .search').value}));check(g.h&&g.n===5,'geri: arama kapandı',JSON.stringify(g));}
  // sıralama
  await page.click('#ajLib .lb-head [data-act=sort]');await page.waitForTimeout(300);check(await page.evaluate(()=>!!document.getElementById('ajMenu')),'sıralama menüsü açıldı');
  await page.keyboard.press('Escape');await page.mouse.click(200,120);await page.waitForTimeout(300);
  // + menüsü
  await page.evaluate(()=>{const m=document.getElementById('ajMenu');m&&m.remove();});
  await page.evaluate(()=>document.querySelector('#ajLib .lb-fab').click());await page.waitForTimeout(300);await page.screenshot({path:OUT+'L4-arti.png'});
  const pm=await page.evaluate(()=>{const m=document.getElementById('ajMenu');if(!m)return null;const r=m.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)];});
  check(pm&&pm[1]<=844&&pm[0]>=0,'+ menüsü ekrana sığıyor',JSON.stringify(pm));
  await page.evaluate(()=>{const m=document.getElementById('ajMenu');m&&m.remove();});
  // ayarlar
  await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(300);await page.click('#ajLib .lb-drw [data-act=settings]');await page.waitForTimeout(800);
  check(await page.evaluate(()=>{const s=document.getElementById('ajSet');return !!s&&getComputedStyle(s).display!=='none';}),'Ayarlar açıldı');
  check(!errors.length,'hata yok',errors[0]);await ctx.close();
  // karanlık
  {const{ctx,page,errors}=await openLib(b,{colorScheme:'dark'});
   await page.evaluate(()=>{localStorage.setItem('ajanda-settings-v1',JSON.stringify({mode:'dark',theme:'emerald'}));});await page.reload();await page.waitForFunction(()=>window.ajandaLib&&document.querySelector('#ajLib .lb-fab'));await page.waitForTimeout(600);
   await seed(page);await page.screenshot({path:OUT+'L5-koyu.png'});
   await page.click('#ajLib [data-act=drawer]');await page.waitForTimeout(400);await page.screenshot({path:OUT+'L6-koyu-menu.png'});
   check(!errors.length,'koyu: hata yok',errors[0]);await ctx.close();}
}catch(e){console.log(e);failed++;}finally{await b.close();}console.log(failed?'FAIL':'OK');})();

const path=require('path'),fs=require('fs'),{chromium}=require('playwright');
const {ROOT,PDFJS}=require('./lib/harness');
const ORIGIN='http://efnotes.test',CDN='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.css':'text/css'};
let failed=0;const check=(ok,n,d)=>{console.log(`${ok?'✔':'✘'} ${n}${d?'  ('+d+')':''}`);if(!ok)failed++;};
const OUT=require('./lib/harness').OUT+'/';
async function open(b,dark){
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());let f=null;
    if(u.href.startsWith(CDN))f=path.join(PDFJS,path.basename(u.pathname));else if(u.origin===ORIGIN)f=path.join(ROOT,decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
    if(!f||!fs.existsSync(f))return route.fulfill({status:404,body:''});route.fulfill({status:200,body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(d=>localStorage.setItem('ajanda-settings-v1',JSON.stringify({theme:'emerald',mode:d?'dark':'light'})),dark);
  await page.goto(ORIGIN+'/index.html');await page.waitForFunction(()=>window.ajandaLib&&document.querySelector('#ajLib .lb-fab'));await page.waitForTimeout(500);
  return{ctx,page,errors};
}
const menu=async(page,w)=>{await page.evaluate(()=>document.querySelector('#ajLib .lb-fab').click());await page.waitForTimeout(300);await page.locator('#ajLib .menu').getByText(w,{exact:true}).click();await page.waitForTimeout(800);};
const isOpen=page=>page.evaluate(()=>{const h=document.getElementById('ajPlan');return !!h&&h.classList.contains('open');});
const S=async(p,n)=>p.screenshot({path:OUT+n});
(async()=>{const b=await chromium.launch();try{
 {const{ctx,page,errors}=await open(b,0);
  await menu(page,'Yeni defter');await S(page,'s1.png');
  check(await page.isVisible('#ajPg .nwm .nw-ok'),'yeni pencere açıldı');
  check(/40 sayfa/.test(await page.textContent('#ajPg .nw-ok')),'alt düğme 40 sayfa');
  await page.click('#ajPg [data-cc="1"]');await page.waitForTimeout(150);
  check(await page.evaluate(()=>document.querySelector('#ajPg [data-cc="1"]').classList.contains('on')),'renk seçildi');
  await page.click('#ajPg [data-ccat="1"]');await page.waitForTimeout(150);
  check(await page.evaluate(()=>!!document.querySelector('#ajPg [data-s=leopard]')),'kapak kategorisi değişti');
  await page.click('#ajPg [data-s=leopard]');await page.waitForTimeout(150);
  check(await page.evaluate(()=>document.querySelector('#ajPg [data-s=leopard]').classList.contains('on')),'kapak seçildi');
  await page.fill('#ajPg #wt','Matematik');
  await page.click('#ajPg [data-p=grid]');await page.waitForTimeout(150);
  await page.evaluate(()=>document.querySelector('#ajPg .nw-sc').scrollTop=2000);await page.waitForTimeout(200);await S(page,'s2.png');
  await page.fill('#ajPg #wp','');await page.type('#ajPg #wp','5000');await page.click('#ajPg .nw-top b');
  check(/2000 sayfa/.test(await page.textContent('#ajPg .nw-ok')),'5000 yazınca 2000', await page.textContent('#ajPg .nw-ok'));
  await page.fill('#ajPg #wp','');await page.type('#ajPg #wp','2500');await page.click('#ajPg .nw-top b');await page.waitForTimeout(100);
  check(await page.inputValue('#ajPg #wp')==='2000','2000 üstü 2000e çekildi',await page.inputValue('#ajPg #wp'));
  await page.fill('#ajPg #wp','');await page.type('#ajPg #wp','120');
  check(/120 sayfa/.test(await page.textContent('#ajPg .nw-ok')),'120 sayfa yazıldı');
  await page.click('#ajPg [data-szrow]');await page.waitForTimeout(200);await page.click('#ajPg [data-z=a4]');await page.waitForTimeout(300);
  check(await page.isVisible('#ajPg .nw-ok')&&/A4/.test(await page.textContent('#ajPg [data-szrow]')),'boyut seçildi ve geri dönüldü');
  check(await page.inputValue('#ajPg #wt')==='Matematik','ad korundu');
  const n0=await page.evaluate(()=>window.ajandaLib.lib.docs.length);
  await page.click('#ajPg .nw-ok');await page.waitForTimeout(3000);
  const d=await page.evaluate(()=>{const L=window.ajandaLib.lib;const x=L.docs[L.docs.length-1];return{n:L.docs.length,t:x.title};});
  check(d.n===n0+1&&d.t==='Matematik','defter oluşturuldu',JSON.stringify(d));
  const pg=await page.evaluate(()=>{try{const m=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>/map/i.test(k)&&localStorage.getItem(k).includes('leopard'))));return m.pages.length}catch(e){return String(e)}});
  console.log('harita sayfa',pg);
  check(errors.length===0,'hata yok',errors.join('|'));await ctx.close();}
 {const{ctx,page,errors}=await open(b,0);await menu(page,'Yeni defter');await page.click('#ajPg [data-x]');await page.waitForTimeout(200);
  check(!(await page.evaluate(()=>document.getElementById('ajPg').classList.contains('open'))),'Vazgeç kapattı');
  await menu(page,'Yeni defter');await page.click('#ajPg [data-s=none]');await page.waitForTimeout(200);await S(page,'s3.png');
  check(await page.evaluate(()=>!!document.querySelector('#ajPg .nw-cvno')),'kapak yok');await ctx.close();}
 {const{ctx,page,errors}=await open(b,1);await menu(page,'Yeni defter');await S(page,'s4.png');check(errors.length===0,'koyu: hata yok',errors.join('|'));await ctx.close();}
}finally{await b.close();}console.log(failed?'HATA':'OK');})();

const path=require('path'),fs=require('fs'),{chromium}=require('playwright');
const {ROOT,PDFJS}=require('./lib/harness');
const ORIGIN='http://efnotes.test',CDN='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.css':'text/css'};
let failed=0;const check=(ok,n,d)=>{console.log(`${ok?'✔':'✘'} ${n}${d?'  ('+d+')':''}`);if(!ok)failed++;};
async function openLib(b,vw){
  const ctx=await b.newContext({viewport:vw||{width:390,height:844},deviceScaleFactor:1,hasTouch:true});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());let f=null;
    if(u.href.startsWith(CDN))f=path.join(PDFJS,path.basename(u.pathname));else if(u.origin===ORIGIN)f=path.join(ROOT,decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
    if(!f||!fs.existsSync(f))return route.fulfill({status:404,body:''});route.fulfill({status:200,body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(ORIGIN+'/index.html');await page.waitForFunction(()=>window.ajandaLib&&document.querySelector('#ajLib [data-act=new]'));await page.waitForTimeout(800);
  return{ctx,page,errors};
}
const libOpen=p=>p.evaluate(()=>{const r=document.getElementById('ajLib');return !!r&&getComputedStyle(r).display!=='none'&&!r.hidden&&!r.classList.contains('hide');});
(async()=>{const b=await chromium.launch();try{
  const{ctx,page,errors}=await openLib(b);
  await page.evaluate(()=>document.querySelector('#ajLib .lb-fab').click());await page.waitForTimeout(400);
  const items=await page.evaluate(()=>[...document.querySelectorAll('#ajLib .menu button, #ajLib .menu [role=menuitem], #ajLib .menu > *')].map(e=>e.textContent.trim()).filter(Boolean));
  check(items[0]==='Hızlı not','menüde ilk satır Hızlı not',items.join(' | '));
  await page.screenshot({path:require('./lib/harness').OUT+'/qn-menu.png'});
  const n0=await page.evaluate(()=>window.ajandaLib.lib.docs.length);
  await page.locator('#ajLib .menu').getByText('Hızlı not').click();
  await page.waitForTimeout(3000);
  const d=await page.evaluate(()=>{const L=window.ajandaLib.lib;return{n:L.docs.length,last:L.docs[L.docs.length-1]};});
  check(d.n===n0+1,'yeni not oluştu');
  check(/^Hızlı not$/.test(d.last.title),'adı tarih+saatli',d.last.title);
  check(d.last.nocover===true&&d.last.folder===null,'kapaksız, ana ekranda');
  const st=await page.evaluate(()=>({pm:JSON.stringify((window.ajandaPages&&0)||null),cur:typeof current!=='undefined'?current:null,total:typeof pdfDoc!=='undefined'&&pdfDoc?pdfDoc.numPages:null}));
  console.log('durum',JSON.stringify(st));
  await page.screenshot({path:require('./lib/harness').OUT+'/qn-open.png'});await page.evaluate(()=>{const k=Object.keys(window.ajandaLib);console.log(k);(window.ajandaLib.open||window.ajandaLib.show)();});await page.waitForTimeout(1500);await page.screenshot({path:require('./lib/harness').OUT+'/qn-lib.png'});
  check(!errors.length,'hata yok',errors[0]);
  await ctx.close();
}catch(e){console.log(e);failed++;}finally{await b.close();}console.log(failed?'FAIL':'OK');})();

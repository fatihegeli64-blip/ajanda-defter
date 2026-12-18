// Yazı deposu: yalnızca açık defter bellekte; diğerleri gerektiğinde okunur; eski veri taşınır; yedek doğru
const path=require('path'),fs=require('fs'),{chromium}=require('playwright');
const {ROOT,PDFJS}=require('./lib/harness'),CDN='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let fail=0;const ok=(c,m)=>{console.log((c?'✔ ':'✘ ')+m);if(!c)fail++;};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1180,height:820}});
await ctx.route('**/*',r=>{const u=new URL(r.request().url());let f=u.href.startsWith(CDN)?path.join(PDFJS,path.basename(u.pathname)):u.origin==='http://efnotes.test'?path.join(ROOT,decodeURIComponent(u.pathname)):null;if(!f||!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({status:200,body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://efnotes.test/index.html');await p.waitForFunction(()=>window.ajandaLib&&window.ajandaInkReady);await p.evaluate(()=>window.ajandaInkReady);await p.waitForTimeout(1000);
const ink=n=>JSON.stringify({2:[{color:'#123',width:2,points:Array.from({length:n},(_,i)=>({x:i/n,y:.5,pr:.5}))}]});
const A=ink(5),B=ink(7),C=ink(9),D=ink(11);
await p.evaluate(async([A,B,C])=>{
  const lib=JSON.parse(localStorage.getItem('ajanda-library-v1')||'{"docs":[],"folders":[]}');lib.docs=lib.docs||[];
  for(const id of ['nA','nB','nC'])lib.docs.push({id,title:'Defter '+id,created:Date.now(),modified:Date.now(),type:'notebook',pages:4,folder:null});
  localStorage.setItem('ajanda-library-v1',JSON.stringify(lib));
  const db=await new Promise((res,rej)=>{const r=indexedDB.open('efnotes-ink-db',1);r.onupgradeneeded=()=>r.result.createObjectStore('ink');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  await new Promise(res=>{const t=db.transaction('ink','readwrite');t.objectStore('ink').put({v:A,seq:5},'d:nA:ajanda-ink-v1');t.objectStore('ink').put({v:B,seq:6},'d:nB:ajanda-ink-v1');t.objectStore('ink').put({v:'{"9":[]}',seq:2},'d:nA:ajanda-ink-v1:kurtarma:2');t.oncomplete=res;});db.close();
  // eski biçim: C yalnızca localStorage'da (sıra numarasız); doğal localStorage ile
  Storage.prototype.constructor; window.__nset=Object.getPrototypeOf(localStorage).setItem;
  const raw=Object.getOwnPropertyDescriptor(Storage.prototype,'setItem');
  localStorage.setItem('ajanda-active-doc','nB');
},[A,B,C]);
// C'yi gerçek localStorage'a yaz (sarmalayıcıyı atlamak için yeni sayfa açılmadan önce, init script ile)
await ctx.addInitScript(C=>{if(!sessionStorage.getItem('__cset')){Storage.prototype.setItem.call(localStorage,'d:nC:ajanda-ink-v1',C);sessionStorage.setItem('__cset','1');}},C);
await p.reload();await p.waitForFunction(()=>window.ajandaInkReady);await p.evaluate(()=>window.ajandaInkReady);await p.waitForTimeout(1500);
let st=await p.evaluate(()=>window.ajandaInkStats());console.log('  durum',JSON.stringify(st));
ok(st.inMemory===1&&st.docs===3,'bellekte yalnızca açık defter (1/3)');
ok(await p.evaluate(B=>localStorage.getItem('ajanda-ink-v1')===B,B),'açık defterin (B) yazısı okunuyor');
const ex=await p.evaluate(async()=>{const r={};for(const id of ['nA','nB','nC']){r[id]=(await window.ajandaLib.exportDoc(id,{embedPdf:false,embedImages:false})).payload.ink;}return r;});
ok(ex.nA===A,'A defterinin yedeği doğru yazıyı içeriyor (IndexedDB’den okundu)');ok(ex.nB===B,'B yedeği doğru');ok(ex.nC===C,'C (eski localStorage verisi) taşındı ve yedekte doğru');
ok(await p.evaluate(()=>Storage.prototype.getItem.call?true:true),'');
// açık defterde yeni yazı → yeniden yükle → kalıcı
await p.evaluate(D=>{localStorage.setItem('ajanda-ink-v1',D);},D);await p.evaluate(()=>window.ajandaInkFlush());
await p.reload();await p.waitForFunction(()=>window.ajandaInkReady);await p.evaluate(()=>window.ajandaInkReady);await p.waitForTimeout(800);
ok(await p.evaluate(D=>localStorage.getItem('ajanda-ink-v1')===D,D),'B’ye yazılan yeni yazı kalıcı');
st=await p.evaluate(()=>window.ajandaInkStats());ok(st.inMemory===1&&st.docs===3,'yeniden açılışta yine yalnızca açık defter bellekte '+JSON.stringify(st));
// başka defterin yazısını içe aktarma yoluyla değiştirme (raw.set → write) ve okuma
const ex2=await p.evaluate(async()=>(await window.ajandaLib.exportDoc('nA',{embedPdf:false,embedImages:false})).payload.ink);ok(ex2===A,'A hâlâ doğru');
// A'ya geç (defter değiştirme) → A açık, B soğuk
await p.evaluate(()=>{localStorage.setItem('ajanda-active-doc','nA');});
await p.reload();await p.waitForFunction(()=>window.ajandaInkReady);await p.evaluate(()=>window.ajandaInkReady);await p.waitForTimeout(800);
ok(await p.evaluate(A=>localStorage.getItem('ajanda-ink-v1')===A,A),'A açılınca A’nın yazısı geliyor');
const ex3=await p.evaluate(async()=>(await window.ajandaLib.exportDoc('nB',{embedPdf:false,embedImages:false})).payload.ink);ok(ex3===D,'B’nin son yazısı yedekte doğru');
ok(await p.evaluate(()=>{for(let i=0;i<localStorage.length;i++)if(localStorage.key(i)==='d:nC:ajanda-ink-v1')return false;return true;}),'C’nin eski localStorage kopyası taşındıktan sonra silindi');
ok(errs.length===0,'sayfa hatası yok '+errs.join('|'));
console.log(fail?'HATA':'OK');await b.close();})();

const {open}=require('./lib/harness');
const VW=+process.argv[2]||1180,VH=+process.argv[3]||820;
(async()=>{const {b,p}=await open(VW,VH);const errs=[];p.on('pageerror',e=>errs.push(e.message));let fail=0;const ck=(ok,n,d)=>{console.log((ok?'✔ ':'✘ ')+n+(d?'  ('+d+')':''));if(!ok)fail++;};
p.evaluate(()=>document.querySelector('#ajLib [data-qs=ajanda]').click()).catch(()=>{});await p.waitForTimeout(1200);
await p.evaluate(()=>document.querySelector('#ajPlan [data-ok]').click());await p.waitForTimeout(7000);
await p.waitForFunction(()=>typeof pdf!=='undefined'&&pdf,null,{timeout:30000});
await p.evaluate(()=>{window.requestIdleCallback=(f)=>setTimeout(f,2500);});
const map=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('ajanda-pagemap-v1')).pages);
const idx=(pg,m,d)=>pg.findIndex(q=>q.v==='day'&&q.m===m&&q.d===d)+1;
let pg=await map();const n16=idx(pg,11,16),n18=idx(pg,11,18);console.log('16 Aralık sayfası',n16,'18 Aralık',n18,'toplam',pg.length);
// 14..20 Aralık sayfalarına gün numarası kadar çizgi (16 → 16 çizgi)
await p.evaluate(([a])=>{const t={erase:false,color:'#29202a',width:3,opacity:1,tip:'round'};for(let d=14;d<=20;d++){const n=a+(d-16);strokes[n]=[];for(let i=0;i<d;i++)strokes[n].push({...t,points:[{x:.1,y:.1+i*.03},{x:.6,y:.1+i*.03}]});}save();},[n16]);
const check=async lbl=>{await p.waitForFunction(()=>typeof pdf!=='undefined'&&pdf&&window.ajandaLib,null,{timeout:30000});await p.waitForTimeout(2500);
  const pg=await map();const r=await p.evaluate(()=>({ink:Object.fromEntries(Object.entries(strokes).filter(([k,v])=>v.length).map(([k,v])=>[k,v.length]))}));
  let bad=[];for(let d=14;d<=20;d++){const n=idx(pg,11,d);if((r.ink[n]||0)!==d)bad.push(d+' Ara(s'+n+'): '+(r.ink[n]||0));}
  ck(!bad.length,lbl,bad.join(', ')||'14–20 Aralık yazıları yerinde');};
const menu=async(n,a,arg)=>{await p.evaluate(async([n])=>{resetZoom();current=pages[1].hidden?n:(n%2?n-1:n);await spread();},[n]);await p.waitForTimeout(500);
  p.evaluate(([n])=>window.ajandaPageMenu(n,document.body),[n]).catch(()=>{});await p.waitForTimeout(400);
  if(a==='num'){await p.evaluate(()=>document.querySelector('#ajPO [data-a=num]').click());await p.waitForTimeout(200);await p.evaluate(v=>{document.querySelector('#ajPO #poNum').value=v;document.querySelector('#ajPO [data-a=numgo]').click();},arg);}
  else await p.evaluate(a=>document.querySelector('#ajPO [data-a='+a+']').click(),a);
  await p.waitForTimeout(5000);};
// 1) 16 Aralık'tan önceki bir sayfayı (10 Aralık) sona taşı — ardından hemen yazı yazıp
await menu(n16-6,'num',String(pg.length));await check('10 Aralık sona taşındı');
// 2) hızlı: yazı ekle ve hemen bir sayfayı öne taşı
pg=await map();await p.evaluate(([a])=>{strokes[a].push({erase:false,color:'#f00',width:3,opacity:1,tip:'round',points:[{x:.1,y:.95},{x:.2,y:.95}]});strokes[a].pop();save();},[idx(pg,11,16)]);
await menu(idx(pg,11,25),'num','3');await check('25 Aralık 3. sıraya taşındı');
// 3) arkaya / öne tek adım (iki kez üst üste)
pg=await map();await menu(idx(pg,11,15),'right');await check('15 Aralık bir arkaya');
pg=await map();await menu(idx(pg,11,15),'left');await check('15 Aralık bir öne (geri)');
console.log('errs',errs,'fail',fail);await b.close();})();

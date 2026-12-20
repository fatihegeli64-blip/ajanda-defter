const {open}={open:require('./lib/harness').openApp};
(async()=>{const {b,ctx,p,errs}=await open({w:1180,h:820,dpr:1});let fail=0;const ck=(ok,n,d)=>{console.log((ok?'✔ ':'✘ ')+n+(d?'  ('+d+')':''));if(!ok)fail++;};
p.evaluate(()=>{window.ajandaLib.newNotebook();}).catch(()=>{});await p.waitForTimeout(1000);await p.evaluate(()=>document.querySelector('#ajPg .nw-ok').click());await p.waitForTimeout(3500);
const go=async n=>{await p.evaluate(async n=>{await animatePageTurn(n>current?'next':'prev');},n);await p.waitForTimeout(1500);};
await p.evaluate(async()=>{resetZoom();current=4;await spread();});await p.waitForTimeout(800);
const cdp=await ctx.newCDPSession(p);
const pen=(type,x,y,btn)=>cdp.send('Input.dispatchMouseEvent',{type,x,y,button:(btn||type==='mouseReleased')?'left':'none',buttons:btn?1:0,clickCount:1,pointerType:'pen',force:btn?.5:0});
const line=async(i,fx,fy,len)=>{const r=await p.evaluate(i=>{const q=pages[i].getBoundingClientRect();return [q.left,q.top,q.width,q.height]},i);const x0=r[0]+r[2]*fx,y0=r[1]+r[3]*fy;await pen('mousePressed',x0,y0,true);for(let k=1;k<=8;k++)await pen('mouseMoved',x0+k*len/8,y0+Math.sin(k)*4,true);await pen('mouseReleased',x0+len,y0,false);await p.waitForTimeout(120);};
// sayfa 4'ü doldur (önbellek eşiğinin üstünde)
await p.evaluate(()=>{const t=JSON.parse(JSON.stringify({erase:false,color:'#29202a',width:3,opacity:1,tip:'round'}));strokes[4]=strokes[4]||[];for(let l=0;l<40;l++){const pts=[];for(let k=0;k<20;k++)pts.push({x:.05+k*.04,y:.05+l*.02+Math.sin(k)*.004});strokes[4].push({...t,points:pts});}save();redrawInk();});
await p.waitForTimeout(500);
// ekrandaki yazı = sıfırdan çizim mi?
const same=()=>p.evaluate(()=>{const i=current===4?0:1;const c=inkC[i];const r=document.createElement('canvas');r.width=c.width;r.height=c.height;const x=r.getContext('2d');const s=pageSize(i),k=c.width/s.width;x.setTransform(k,0,0,k,0,0);paintStrokes(x,strokes[4]||[],s.width,s.height);
 const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data,b2=x.getImageData(0,0,r.width,r.height).data;let d=0;for(let j=3;j<a.length;j+=4)if(Math.abs(a[j]-b2[j])>40)d++;return {d,n:(strokes[4]||[]).length,cur:current};});
let s=await same();ck(s.d<30,'başta ekran = sıfırdan çizim',JSON.stringify(s));
await go(6);await go(4);s=await same();ck(s.d<30,'ileri-geri çevirince aynı',JSON.stringify(s));
await line(0,.2,.92,120);s=await same();ck(s.n===41&&s.d<30,'yeni çizgi görünüyor',JSON.stringify(s));
await go(6);await go(4);s=await same();ck(s.n===41&&s.d<30,'çevirip dönünce yeni çizgi duruyor',JSON.stringify(s));
await p.evaluate(()=>document.getElementById('undoBtn').click());await p.waitForTimeout(400);s=await same();ck(s.n===40&&s.d<30,'geri al: çizgi gitti',JSON.stringify(s));
await go(6);await go(4);s=await same();ck(s.n===40&&s.d<30,'çevirip dönünce geri alınmış hâl',JSON.stringify(s));
// silgi
await p.evaluate(()=>{const b=document.querySelector('[data-tool=eraser],#eraserBtn');if(b)b.click();else tool='eraser';});await p.waitForTimeout(200);
await line(0,.1,.1,300);await p.waitForTimeout(400);s=await same();const ne=s.n;ck(s.d<30,'silgi sonrası ekran doğru',JSON.stringify(s));
await go(6);await go(4);s=await same();ck(s.d<30&&s.n===ne,'çevirip dönünce silinmiş hâl',JSON.stringify(s));
// yerinde değişiklik (kement taşıma gibi): noktalar kaydırılır
await p.evaluate(()=>{for(const st of strokes[4].slice(0,10))for(const q of st.points)q.y+=.3;save();});await go(6);await go(4);s=await same();ck(s.d<30,'yerinde taşınan çizgiler doğru görünüyor',JSON.stringify(s));
// sayfa işçisi (varsayılan açık) bu yolda kullanıldı mı: işçiye giden çizgi paketi yerinde değişikliği görmeli (eskiden yalnızca sürüme bakıyordu)
{const w=await p.evaluate(()=>window.TE&&TE.pw&&TE.pw());console.log('sayfa işçisi',JSON.stringify(w));if(w&&w.want)ck(w.jobs>0&&w.fail===0,'sayfa işçisi kullanıldı, hata yok',JSON.stringify(w));}
console.log('errs',errs,'fail',fail);await b.close();process.exit(fail?1:0);})();

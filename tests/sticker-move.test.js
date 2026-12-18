const {open}=require('./lib/harness');
const VW=+process.argv[2]||820,VH=+process.argv[3]||1180,MODE=process.argv[4]||'menu';
(async()=>{const {b,p}=await open(VW,VH);const errs=[];p.on('pageerror',e=>errs.push(e.message));
p.evaluate(()=>{window.ajandaLib.newNotebook();}).catch(()=>{});await p.waitForTimeout(1000);
await p.evaluate(()=>document.querySelector('#ajPg .nw-ok').click());await p.waitForTimeout(3500);
const go=async n=>{await p.evaluate(async n=>{resetZoom();current=n;await spread();},n);await p.waitForTimeout(1200);};
const cdp=await p.context().newCDPSession(p);
const pen=(type,x,y,btn)=>cdp.send('Input.dispatchMouseEvent',{type,x,y,button:(btn||type==='mouseReleased')?'left':'none',buttons:btn?1:0,clickCount:1,pointerType:'pen',force:btn?.5:0});
const single=await p.evaluate(()=>pages[1].hidden);
// sayfa n'ye sticker + yazı
const mark=async(n,emo,cnt)=>{const st=single?n:(n%2?n-1:n);await go(st);const i=n-st;
 await p.evaluate(i=>{const r=pages[i].getBoundingClientRect();document.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true}));},i);
 await p.evaluate(e=>window.studioAddEmoji(e),emo);await p.waitForTimeout(500);
 const r=await p.evaluate(i=>{const q=pages[i].getBoundingClientRect();return [q.left,q.top,q.width,q.height]},i);
 for(let c=0;c<cnt;c++){const y=r[1]+r[3]*(.7+c*.05);await pen('mousePressed',r[0]+r[2]*.2,y,true);for(let k=1;k<=10;k++)await pen('mouseMoved',r[0]+r[2]*.2+k*12,y,true);await pen('mouseReleased',r[0]+r[2]*.2+120,y,false);await p.waitForTimeout(150);}};
const snap=()=>p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('ajanda-studio-objects-v1')||'{}'),k=JSON.parse(localStorage.getItem('ajanda-ink-v1')||'{}');const r={};for(const n of new Set([...Object.keys(o),...Object.keys(k)])){const s=(o[n]||[]).map(x=>x.text).join('');const c=(k[n]||[]).length;if(s||c)r[n]=s+'/'+c;}return r;});
if(process.argv[5]==='slow'){await p.evaluate(()=>{window.requestIdleCallback=(f)=>setTimeout(f,2500);});}
await mark(4,'❤️',2);await mark(3,'⭐',1);
if(process.argv[5]==='big'){await p.evaluate(()=>{const st=strokes[3][0];for(let n=10;n<40;n++){strokes[n]=[];for(let k=0;k<260;k++){const c=JSON.parse(JSON.stringify(packedJSON?JSON.parse(packedJSON(st)):st));strokes[n].push(unpackStroke(c));}}save();flushSave();});
 for(let k=0;k<3;k++){await p.evaluate(()=>{const st=strokes[3][0];for(let n=40;n<41;n++){}});}
 console.log('yazı boyutu MB',await p.evaluate(()=>(inkJSON().length/1e6).toFixed(2)));await p.waitForTimeout(2500);}
console.log('bellekte çizgi',await p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(strokes).filter(([k,v])=>v.length).map(([k,v])=>[k,v.length])))));
if(MODE==='menu'){p.evaluate(()=>window.ajandaPageMenu(3,document.body)).catch(()=>{});await p.waitForTimeout(60);await p.evaluate(()=>document.querySelector('#ajPO [data-a=right]').click());}
await p.waitForTimeout(2500);await p.waitForFunction(()=>typeof pdf!=='undefined'&&pdf,null,{timeout:20000}).catch(()=>{});await p.waitForTimeout(3000);
const S=await snap();const ok=S['4']==='⭐/1'&&S['3']==='❤️/2';console.log(ok?'✔ yazı ve sticker birlikte taşındı':'✘ ayrıştı',VW+'x'+VH,JSON.stringify(S));
console.log('errs',errs);await b.close();process.exit(ok?0:1);})();

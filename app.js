
pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $=id=>document.getElementById(id);
let pdf=null,current=1,tool="pen",strokes={},active=null,undo=[];

const pages=[...document.querySelectorAll(".page")];
const pdfC=pages.map(p=>p.querySelector(".pdfPage"));
const inkC=pages.map(p=>p.querySelector(".ink"));
const key="ajanda-ink-v1";

function save(){
  try{
    localStorage.setItem(key,JSON.stringify(strokes));
  }catch(e){
    alert("Notlar kaydedilemedi. Cihaz depolama alanını kontrol et.");
  }
}

function canvasSize(c){
  let r=c.getBoundingClientRect();
  let d=Math.min(devicePixelRatio||1,2);
  c.width=r.width*d;
  c.height=r.height*d;
  let x=c.getContext("2d");
  x.setTransform(d,0,0,d,0,0);
  return {x,w:r.width,h:r.height};
}

function drawInk(i,n){
  let c=inkC[i],o=canvasSize(c);
  o.x.clearRect(0,0,o.w,o.h);

  (strokes[n]||[]).forEach(s=>{
    if(!s.points.length)return;
    o.x.beginPath();
    o.x.lineCap="round";
    o.x.lineJoin="round";
    o.x.strokeStyle=s.erase?"#fffafc":s.color;
    o.x.lineWidth=s.erase?s.width*4:s.width;
    o.x.moveTo(s.points[0].x*o.w,s.points[0].y*o.h);
    s.points.slice(1).forEach(p=>{
      o.x.lineTo(p.x*o.w,p.y*o.h);
    });
    o.x.stroke();
  });
}

async function render(i,n){
  let c=pdfC[i];

  if(n>pdf.numPages){
    let x=c.getContext("2d");
    x.clearRect(0,0,c.width,c.height);
    canvasSize(inkC[i]);
    return;
  }

  let p=await pdf.getPage(n);
  let r=c.getBoundingClientRect();
  let original=p.getViewport({scale:1});
  let v=p.getViewport({
    scale:Math.min(
      r.width/original.width,
      r.height/original.height
    )*(devicePixelRatio||1)
  });

  c.width=v.width;
  c.height=v.height;

  await p.render({
    canvasContext:c.getContext("2d"),
    viewport:v
  }).promise;

  drawInk(i,n);
}

async function spread(){
  let cover=current===1;

  pages[1].hidden=cover;

  await render(0,current);

  if(!cover){
    await render(1,current+1);
  }else{
    let c=pdfC[1];
    c.getContext("2d").clearRect(0,0,c.width,c.height);
    canvasSize(inkC[1]);
  }

  $("pageLabel").textContent=pdf.numPages+" sayfa";

  $("spreadLabel").textContent=cover
    ?"1"
    :current+"–"+Math.min(current+1,pdf.numPages);

  $("prevBtn").disabled=current<=1;

  $("nextBtn").disabled=cover
    ?current>=pdf.numPages
    :current+1>=pdf.numPages;
}

async function open(f){
  if(!f)return;

  try{
    pdf=await pdfjsLib.getDocument({
      data:await f.arrayBuffer()
    }).promise;

    current=1;

    try{
      strokes=JSON.parse(
        localStorage.getItem(key)||"{}"
      );
    }catch(e){
      strokes={};
    }

    $("welcome").hidden=true;
    $("reader").hidden=false;

    await spread();

  }catch(e){
    alert("PDF açılamadı: "+e.message);
  }
}

$("pdfInput").onchange=e=>open(e.target.files[0]);
$("welcomeInput").onchange=e=>open(e.target.files[0]);

$("prevBtn").onclick=()=>{
  if(current===2){
    current=1;
  }else if(current>2){
    current-=2;
  }
  spread();
};

$("nextBtn").onclick=()=>{
  if(current===1){
    if(pdf.numPages>1)current=2;
  }else if(current+1<pdf.numPages){
    current+=2;
  }
  spread();
};

function pt(e,c){
  let r=c.getBoundingClientRect();

  return {
    x:(e.clientX-r.left)/r.width,
    y:(e.clientY-r.top)/r.height
  };
}

inkC.forEach((c,i)=>{
  c.onpointerdown=e=>{
    if(!pdf||pages[i].hidden)return;

    e.preventDefault();
    c.setPointerCapture(e.pointerId);

    let n=current+i;

    active={
      erase:tool==="eraser",
      color:$("penColor").value,
      width:+$("penSize").value,
      points:[pt(e,c)]
    };

    (strokes[n]??=[]).push(active);
    undo.push(n);
    drawInk(i,n);
  };

  c.onpointermove=e=>{
    if(!active)return;

    active.points.push(pt(e,c));
    drawInk(i,current+i);
  };

  let end=()=>{
    if(active){
      save();
      active=null;
    }
  };

  c.onpointerup=end;
  c.onpointercancel=end;
});

$("penBtn").onclick=()=>{
  tool="pen";
  $("penBtn").classList.add("active");
  $("eraserBtn").classList.remove("active");
};

$("eraserBtn").onclick=()=>{
  tool="eraser";
  $("eraserBtn").classList.add("active");
  $("penBtn").classList.remove("active");
};

$("undoBtn").onclick=()=>{
  let n=undo.pop();

  if(n){
    strokes[n]?.pop();
    save();

    let i=n-current;

    if(i>=0&&i<2&&!pages[i].hidden){
      drawInk(i,n);
    }
  }
};

$("clearBtn").onclick=()=>{
  let n=+prompt(
    "Temizlenecek sayfa numarası:",
    current
  );

  if(n&&confirm(
    n+" numaralı sayfadaki yazılar silinsin mi?"
  )){
    strokes[n]=[];
    save();

    if(n===current)drawInk(0,n);

    if(n===current+1&&!pages[1].hidden){
      drawInk(1,n);
    }
  }
};

let sx=0;

$("book").ontouchstart=e=>{
  sx=e.changedTouches[0].clientX;
};

$("book").ontouchend=e=>{
  let d=e.changedTouches[0].clientX-sx;

  if(Math.abs(d)>65){
    (d<0?$("nextBtn"):$("prevBtn")).click();
  }
};

window.onresize=()=>{
  if(pdf)spread();
};


/* AJANDA DEFTER 2027 - akıcı kalem, kontrollü zoom ve sayfa geçişi */
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));
const STORAGE_KEY = "ajanda-ink-v1";
const MAX_ZOOM = 10;
const TILE_SIZE = 640;
const MAX_DPR = 2.5;
const TILE_QUALITY = 1.15;

let pdf = null, current = 1, strokes = {}, undo = [];
let tool = "pen", active = null, activePage = null, turning = false;
let zoom = 1, panX = 0, panY = 0, baseRect = null;
let basePageRects = [];
let pointers = new Map(), gesture = null;
let pinchSession = false;
let renderVersion = 0, renderTimer = null, tileTasks = [];
let sharpTasks = [null, null];
let saveTimer = null;
let appliedZoom = 1, appliedPanX = 0, appliedPanY = 0;
let pageFit = [{}, {}];
let lastW = window.innerWidth, lastH = window.innerHeight;
let settleRaf = 0;

const dpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);
const inkRatio = () => Math.min(dpr() * Math.max(1, zoom), 3.5);
const pageSize = i => ({ width: pages[i].clientWidth, height: pages[i].clientHeight });
const pos = e => ({ x: e.clientX, y: e.clientY });
const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const mid = (a,b) => ({ x:(a.x+b.x)/2, y:(a.y+b.y)/2 });

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(strokes));
    } catch(e) {
      console.error("Notlar kaydedilemedi", e);
      alert("Notlar kaydedilemedi. Cihaz depolama alanını kontrol et.");
    }
  }, 120);
}

function loadNotes() {
  try {
    strokes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    strokes = {};
  }
}

/* Kitabın zoom'suz konumu: anlık ölçümden türetilir, bayat kalmaz. */
function liveBase() {
  const r = book.getBoundingClientRect();
  return {
    left: r.left - appliedPanX,
    top: r.top - appliedPanY,
    width: r.width / appliedZoom,
    height: r.height / appliedZoom
  };
}

function captureBaseRect() {
  const r = liveBase();
  if (r.width > 0 && r.height > 0) baseRect = r;
}

/* Kamera penceresi: sabit ve yüksek bir görüntüleme alanıdır. Kitap bu pencerenin içinde yakınlaşıp uzaklaşır. */
function viewRect() {
  const viewport = book.parentElement;
  const r = (viewport || book).getBoundingClientRect();
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom
  };
}

function cancelTiles() {
  tileTasks.forEach(t => {
    try { t.cancel(); } catch(_) {}
  });
  tileTasks = [];
}

function resetZoom() {
  cancelAnimationFrame(settleRaf);
  settleRaf = 0;
  clearTimeout(renderTimer);
  renderVersion++;
  cancelTiles();
  zoom = 1;
  panX = 0;
  panY = 0;
  book.style.transform = "none";
  appliedZoom = 1; appliedPanX = 0; appliedPanY = 0;
  book.classList.remove("is-zoomed");

  pages.forEach((p,i) => {
    const layer = p.querySelector(".pdfTiles");
    if (layer) layer.replaceChildren();
    pdfC[i].style.visibility = "visible";
  });

  requestAnimationFrame(captureBaseRect);
}

/* Pan sınırları: sayfa büyükse çerçeveyi örter, küçükse çerçevenin içinde kalır. */
function panBounds(z) {
  const v = viewRect();
  const vw = v.right - v.left;
  const vh = v.bottom - v.top;
  const sw = baseRect.width * z;
  const sh = baseRect.height * z;
  let minX, maxX, minY, maxY;

  if (sw >= vw) {
    minX = v.right - baseRect.left - sw;
    maxX = v.left - baseRect.left;
  } else {
    minX = v.left - baseRect.left;
    maxX = v.right - baseRect.left - sw;
  }

  if (sh >= vh) {
    minY = v.bottom - baseRect.top - sh;
    maxY = v.top - baseRect.top;
  } else {
    minY = v.top - baseRect.top;
    maxY = v.bottom - baseRect.top - sh;
  }

  return { minX, maxX, minY, maxY };
}

function clampPan() {
  if (!baseRect) return;

  if (zoom <= 1.01) {
    panX = 0;
    panY = 0;
    return;
  }

  const b = panBounds(zoom);
  panX = Math.max(b.minX, Math.min(b.maxX, panX));
  panY = Math.max(b.minY, Math.min(b.maxY, panY));
}

function writeTransform() {
  book.style.transformOrigin = "0 0";
  book.style.transition = "none";
  book.style.willChange = "transform";
  book.style.transform =
    `translate3d(${panX}px,${panY}px,0) scale(${zoom})`;

  appliedZoom = zoom;
  appliedPanX = panX;
  appliedPanY = panY;

  book.classList.toggle("is-zoomed", zoom > 1.01);
}

/* free=true: iki parmakla yakınlaştırırken sınır uygulanmaz, parmak altındaki
   nokta sabit kalır. Sınır, parmaklar kalkınca yumuşakça uygulanır (settle). */
function applyTransform(free = false) {
  if (!free) clampPan();
  writeTransform();
}

/* Parmaklar kalkınca sayfayı sınırların içine kısa bir animasyonla oturtur.
   Sınır içindeyse hiçbir şey hareket etmez. */
function settle() {
  cancelAnimationFrame(settleRaf);
  settleRaf = 0;
  if (!baseRect) return { x: panX, y: panY };

  const fromZ = zoom, fromX = panX, fromY = panY;
  let toZ = zoom <= 1.01 ? 1 : zoom, toX, toY;

  if (toZ === 1) {
    toX = 0;
    toY = 0;
  } else {
    const b = panBounds(toZ);
    toX = Math.max(b.minX, Math.min(b.maxX, fromX));
    toY = Math.max(b.minY, Math.min(b.maxY, fromY));
  }

  if (
    Math.abs(toX - fromX) < 0.5 &&
    Math.abs(toY - fromY) < 0.5 &&
    Math.abs(toZ - fromZ) < 0.001
  ) {
    return { x: panX, y: panY };
  }

  const t0 = performance.now();
  const dur = 170;

  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);

    zoom = fromZ + (toZ - fromZ) * e;
    panX = fromX + (toX - fromX) * e;
    panY = fromY + (toY - fromY) * e;
    applyTransform(true);

    if (k < 1) {
      settleRaf = requestAnimationFrame(step);
    } else {
      settleRaf = 0;
      zoom = toZ; panX = toX; panY = toY;
      applyTransform(true);
      scheduleTileRender(120);
    }
  };

  settleRaf = requestAnimationFrame(step);
  return { x: toX, y: toY };
}

function screenToBook(x,y) {
  if (!baseRect) captureBaseRect();

  return {
    x: (x-baseRect.left-panX)/zoom,
    y: (y-baseRect.top-panY)/zoom
  };
}

/* Kalem koordinatları gerçek görünür sayfadan hesaplanır. */
function inkPoint(e,index) {
  const r = pages[index].getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(1,
      (e.clientX-r.left)/Math.max(1,r.width)
    )),
    y: Math.max(0, Math.min(1,
      (e.clientY-r.top)/Math.max(1,r.height)
    ))
  };
}

function inkCanvasSetup(index) {
  const c = inkC[index];
  const s = pageSize(index);
  const ratio = inkRatio();

  const w = Math.max(1,Math.round(s.width*ratio));
  const h = Math.max(1,Math.round(s.height*ratio));

  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }

  const ctx = c.getContext("2d", { alpha:true });
  ctx.setTransform(ratio,0,0,ratio,0,0);

  return {
    ctx,
    width:s.width,
    height:s.height,
    ratio
  };
}

function drawInk(index, pageNumber) {
  const {ctx,width,height} = inkCanvasSetup(index);
  ctx.clearRect(0,0,width,height);

  for (const st of (strokes[pageNumber] || [])) {
    if (!st.points?.length) continue;

    ctx.save();
    ctx.globalCompositeOperation =
      st.erase ? "destination-out" : "source-over";

    ctx.strokeStyle = st.color || "#29202a";
    ctx.fillStyle = st.color || "#29202a";
    ctx.lineWidth = Math.max(.5, Number(st.width)||3) *
      (st.erase ? 4 : 1);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const first = st.points[0];

    if (st.points.length === 1) {
      ctx.beginPath();
      ctx.arc(
        first.x*width,
        first.y*height,
        ctx.lineWidth/2,
        0,
        Math.PI*2
      );
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(first.x*width,first.y*height);

      for (let k=1;k<st.points.length;k++) {
        ctx.lineTo(
          st.points[k].x*width,
          st.points[k].y*height
        );
      }

      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawLiveSegment(index, from, to, stroke) {
  const c = inkC[index];
  const s = pageSize(index);
  const ratio = c.width / Math.max(1, s.width);
  const ctx = c.getContext("2d");

  ctx.save();
  ctx.setTransform(ratio,0,0,ratio,0,0);

  ctx.globalCompositeOperation =
    stroke.erase ? "destination-out" : "source-over";

  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = Math.max(.5,stroke.width) *
    (stroke.erase ? 4 : 1);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(from.x*s.width,from.y*s.height);
  ctx.lineTo(to.x*s.width,to.y*s.height);
  ctx.stroke();
  ctx.restore();
}

async function renderBase(number,index) {
  const canvas = pdfC[index];

  if (number < 1 || number > pdf.numPages) {
    const blank = document.createElement("canvas");
    blank.width = blank.height = 1;
    canvas.width = canvas.height = 1;
    canvas.getContext("2d").clearRect(0,0,1,1);
    return;
  }

  const documentRef = pdf;
  const size = pageSize(index);
  const page = await documentRef.getPage(number);
  const v0 = page.getViewport({scale:1});
  const fit = Math.min(size.width/v0.width,size.height/v0.height);
  const viewport = page.getViewport({scale:fit*dpr()});
  const fw = v0.width * fit;
  const fh = v0.height * fit;
  const fx = (size.width - fw) / 2;
  const fy = (size.height - fh) / 2;

  /* Yeni sayfa görünmeyen staging canvas'ta çizilir. Görünen canvas,
     PDF tamamen hazır olana kadar eski görüntüsünü korur. */
  const staging = document.createElement("canvas");
  staging.width = Math.max(1,Math.ceil(viewport.width));
  staging.height = Math.max(1,Math.ceil(viewport.height));
  await page.render({canvasContext:staging.getContext("2d"),viewport}).promise;

  if (pdf !== documentRef) return;
  canvas.width = staging.width;
  canvas.height = staging.height;
  canvas.style.cssText = `position:absolute;left:${fx}px;top:${fy}px;width:${fw}px;height:${fh}px;visibility:visible`;
  canvas.getContext("2d").drawImage(staging,0,0);
  pageFit[index] = { x:fx, y:fy, w:fw, h:fh };
}

function tileLayer(index) {
  let layer = pages[index].querySelector(".pdfTiles");

  if (!layer) {
    layer = document.createElement("div");
    layer.className = "pdfTiles";
    pages[index].insertBefore(layer,inkC[index]);
  }

  return layer;
}

async function renderVisibleTiles(index,pageNumber,version) {
  if (!pdf || version!==renderVersion) return;

  const fr = pageFit[index];
  if (!fr || !fr.w) return;

  const rect = pages[index].getBoundingClientRect();
  const v = viewRect();
  const mx = (v.right-v.left)*0.25;
  const my = (v.bottom-v.top)*0.25;

  /* Görünür bölge (+kenar payı), PDF alanına göre CSS px. */
  const left = Math.max(0,(v.left-mx-rect.left)/zoom - fr.x);
  const top = Math.max(0,(v.top-my-rect.top)/zoom - fr.y);
  const right = Math.min(fr.w,(v.right+mx-rect.left)/zoom - fr.x);
  const bottom = Math.min(fr.h,(v.bottom+my-rect.top)/zoom - fr.y);

  if (right<=left || bottom<=top) return;

  const page = await pdf.getPage(pageNumber);
  if (version!==renderVersion) return;

  const v0 = page.getViewport({scale:1});
  const fit = fr.w / v0.width;

  const resolution =
    fit*dpr()*Math.min(zoom,MAX_ZOOM)*TILE_QUALITY;

  const viewport = page.getViewport({scale:resolution});
  const cssTile = TILE_SIZE/resolution;

  const sx = Math.floor(left/cssTile);
  const sy = Math.floor(top/cssTile);
  const ex = Math.ceil(right/cssTile);
  const ey = Math.ceil(bottom/cssTile);

  const staging = document.createElement("div");
  staging.className = "pdfTiles";
  staging.style.cssText =
    `position:absolute;left:${fr.x}px;top:${fr.y}px;width:${fr.w}px;height:${fr.h}px;pointer-events:none;overflow:hidden`;

  const jobs = [];

  for(let y=sy;y<ey;y++) {
    for(let x=sx;x<ex;x++) {
      if(version!==renderVersion) return;

      const px = x*TILE_SIZE;
      const py = y*TILE_SIZE;

      const w = Math.min(TILE_SIZE,Math.ceil(viewport.width-px));
      const h = Math.min(TILE_SIZE,Math.ceil(viewport.height-py));

      if(w<=0 || h<=0) continue;

      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;

      /* Tile canvas koordinatları PDF noktalarından sayfanın CSS px
         koordinatlarına çevrilir. resolution içinde fit de bulunduğu için
         CSS ölçülerinde fit çarpanı geri uygulanmalıdır. */
      c.style.cssText =
        `position:absolute;left:${px*fit/resolution}px;top:${py*fit/resolution}px;width:${w*fit/resolution}px;height:${h*fit/resolution}px`;

      staging.appendChild(c);

      const task = page.render({
        canvasContext:c.getContext("2d"),
        viewport,
        transform:[1,0,0,1,-px,-py]
      });

      tileTasks.push(task);
      jobs.push(task.promise);
    }
  }

  try {
    await Promise.all(jobs);

    if(version!==renderVersion) return;

    const old = pages[index].querySelector(".pdfTiles");

    if(old) old.replaceWith(staging);
    else pages[index].insertBefore(staging,inkC[index]);

    /* Taban canvas görünür kalır: karo dışı alan boş değil, bulanık görünür. */
  } catch(e) {
    if(e?.name!=="RenderingCancelledException") {
      console.warn("Tile çizimi başarısız; temel PDF görünür kalacak.",e);
    }
  }
}

function redrawInk() {
  if (active) return;
  for (let i=0;i<2;i++) {
    if (!pages[i].hidden) drawInk(i,current+i);
  }
}

/* PDF netleştirme: karo (tile) katmanı yerine sayfanın tamamını aynı PDF
   koordinat sisteminde yeniden çiz. Böylece zoom sırasında katman kayması olmaz. */
async function renderSharpPage(index, pageNumber, version) {
  if (!pdf || version !== renderVersion || pages[index].hidden) return;

  if (sharpTasks[index]) {
    try { sharpTasks[index].cancel(); } catch (_) {}
    sharpTasks[index] = null;
  }

  const page = await pdf.getPage(pageNumber);
  if (version !== renderVersion) return;

  const canvas = pdfC[index];
  const size = pageSize(index);
  const unit = page.getViewport({ scale: 1 });
  const fit = Math.min(size.width / unit.width, size.height / unit.height);
  const cssWidth = unit.width * fit;
  const cssHeight = unit.height * fit;
  const fx = (size.width - cssWidth) / 2;
  const fy = (size.height - cssHeight) / 2;

  /* Yüksek çözünürlükte yeni frame ayrı canvas'ta hazırlanır; mevcut frame
     ekranda kalır. Yalnızca tamamlanan frame tek adımda görünür canvas'a alınır. */
  const quality = Math.max(1.5, Math.min(4.5, zoom * 1.5));
  const scale = fit * dpr() * quality;
  const viewport = page.getViewport({ scale });
  const maxPixels = 20_000_000;
  const pixels = viewport.width * viewport.height;
  const safeScale = pixels > maxPixels ? scale * Math.sqrt(maxPixels / pixels) : scale;
  const finalViewport = safeScale === scale ? viewport : page.getViewport({ scale: safeScale });
  const staging = document.createElement("canvas");
  staging.width = Math.max(1, Math.ceil(finalViewport.width));
  staging.height = Math.max(1, Math.ceil(finalViewport.height));
  const task = page.render({ canvasContext: staging.getContext("2d"), viewport: finalViewport });
  sharpTasks[index] = task;
  try {
    await task.promise;
    if (version === renderVersion) {
      canvas.width = staging.width;
      canvas.height = staging.height;
      canvas.style.cssText = `position:absolute;left:${fx}px;top:${fy}px;width:${cssWidth}px;height:${cssHeight}px;visibility:visible`;
      canvas.getContext("2d").drawImage(staging,0,0);
      pageFit[index] = { x: fx, y: fy, w: cssWidth, h: cssHeight };
    }
  } catch (e) {
    if (e?.name !== "RenderingCancelledException") console.warn("PDF yeniden çizilemedi", e);
  } finally {
    if (sharpTasks[index] === task) sharpTasks[index] = null;
  }
}

function scheduleTileRender(delay=320) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(async () => {
    if (!pdf || turning) return;
    if (pointers.size > 0 || active) {
      scheduleTileRender(180);
      return;
    }

    const version = ++renderVersion;
    cancelTiles();

    for (let i = 0; i < 2; i++) {
      if (pages[i].hidden) continue;
      /* Önceki tam sayfa düşük çözünürlüklü taban korunur.
         Yalnızca ekranda görünen bölüm, gerçek zoom x cihaz DPR ile
         PDF.js'ten yeniden çizilir; böylece tüm sayfayı 20 MP'ye sıkıştırmayız. */
      await renderVisibleTiles(i, current + i, version);
      if (version !== renderVersion) return;
    }
    redrawInk();
  }, delay);
}

async function spread() {
  if(!pdf) return;

  const cover = current===1;
  book.classList.toggle("cover",cover);
  pages[1].hidden = cover;

  await renderBase(current,0);
  drawInk(0,current);

  if(!cover) {
    await renderBase(current+1,1);
    drawInk(1,current+1);
  }

  $("pageLabel").textContent = pdf.numPages+" sayfa";
  $("spreadLabel").textContent =
    cover ? "1" : current+" – "+Math.min(current+1,pdf.numPages);

  $("prevBtn").disabled = current<=1;
  $("nextBtn").disabled =
    cover ? pdf.numPages<2 : current+1>=pdf.numPages;

  captureBaseRect();
  scheduleTileRender(100);
}

async function openPDF(file) {
  if(!file) return;

  try {
    $("pageLabel").textContent = "PDF açılıyor...";

    if(pdf) {
      try { await pdf.destroy(); } catch(_) {}
    }

    pdf = await pdfjsLib.getDocument({
      data:await file.arrayBuffer()
    }).promise;

    current = 1;
    loadNotes();
    undo = [];

    $("welcome").hidden = true;
    $("reader").hidden = false;

    resetZoom();
    await spread();
  } catch(e) {
    console.error(e);
    alert("PDF açılamadı: "+e.message);
  }
}

$("pdfInput").addEventListener(
  "change",
  e=>openPDF(e.target.files[0])
);

$("welcomeInput").addEventListener(
  "change",
  e=>openPDF(e.target.files[0])
);

function nextNumber() {
  return current===1 ? 2 : current+2;
}

function previousNumber() {
  return current===2 ? 1 : current-2;
}

function compositePage(index) {
  const s = pageSize(index);
  const ratio = dpr();

  const c = document.createElement("canvas");
  c.width = Math.max(1,Math.round(s.width*ratio));
  c.height = Math.max(1,Math.round(s.height*ratio));

  const x = c.getContext("2d");
  const fr = pageFit[index];
  if (fr && fr.w) {
    x.drawImage(pdfC[index],fr.x*ratio,fr.y*ratio,fr.w*ratio,fr.h*ratio);
  } else {
    x.drawImage(pdfC[index],0,0,c.width,c.height);
  }

  /* Sayfa geçişi görüntüsüne yüksek çözünürlüklü tile katmanını da kat.
     Böylece geçişte yalnızca düşük çözünürlüklü taban görüntüsü görünmez. */
  const tileLayer = pages[index].querySelector(".pdfTiles");
  if (tileLayer) {
    for (const tile of tileLayer.querySelectorAll("canvas")) {
      const left = parseFloat(tile.style.left) || 0;
      const top = parseFloat(tile.style.top) || 0;
      const width = parseFloat(tile.style.width) || 0;
      const height = parseFloat(tile.style.height) || 0;
      if (width > 0 && height > 0) {
        x.drawImage(tile, left*ratio, top*ratio, width*ratio, height*ratio);
      }
    }
  }

  x.drawImage(inkC[index],0,0,c.width,c.height);
  return c;
}

async function animatePageTurn(direction) {
  if(!pdf || turning || active) return;

  const destination =
    direction==="next" ? nextNumber() : previousNumber();

  if(destination<1 || destination>pdf.numPages) return;

  turning = true;
  clearTimeout(renderTimer);
  cancelTiles();

  const old = current;
  const cover = current===1 && direction==="next";
  const index = cover ? 0 : (direction==="next" ? 1 : 0);

  let overlay = null;

  try {
    const source = compositePage(index);
    const rect = pages[index].getBoundingClientRect();

    const targetNumber =
      direction==="next"
        ? (cover ? 2 : current+2)
        : Math.max(1,current-1);

    const targetPage = await pdf.getPage(targetNumber);
    const sz = pageSize(index);
    const v0 = targetPage.getViewport({scale:1});

    const fit = Math.min(
      sz.width/v0.width,
      sz.height/v0.height
    );

    const vp = targetPage.getViewport({scale:fit*dpr()});

    const back = document.createElement("canvas");
    back.width = Math.ceil(vp.width);
    back.height = Math.ceil(vp.height);

    await targetPage.render({
      canvasContext:back.getContext("2d"),
      viewport:vp
    }).promise;

    overlay = document.createElement("div");
    overlay.className = "turnOverlay";

    const sheet = document.createElement("div");
    sheet.className = "turnSheet";

    sheet.style.left = rect.left+"px";
    sheet.style.top = rect.top+"px";
    sheet.style.width = rect.width+"px";
    sheet.style.height = rect.height+"px";

    sheet.style.transformOrigin =
      direction==="next" ? "left center" : "right center";

    const front = document.createElement("div");
    const rear = document.createElement("div");

    front.className = "turnFace turnFront";
    rear.className = "turnFace turnBack";

    for(const [face,canvas] of [[front,source],[rear,back]]) {
      const c = canvas.cloneNode();
      c.width = canvas.width;
      c.height = canvas.height;
      c.getContext("2d").drawImage(canvas,0,0);
      face.appendChild(c);
    }

    sheet.append(front,rear);
    overlay.appendChild(sheet);
    document.body.appendChild(overlay);

    /* Sabit ölçekli sayfa geçişi:
       3D rotateY/translateZ perspektifinden kaynaklanan yapay yakınlaşma kaldırıldı.
       PDF render, gerçek pinch zoom ve pan hesapları aynen korunur. */
    const anim = sheet.animate([
      { transform:"translate3d(0,0,0)", opacity:1 },
      { transform:"translate3d(0,0,0)", opacity:0.94, offset:0.5 },
      { transform:"translate3d(0,0,0)", opacity:1 }
    ],{
      duration:220,
      easing:"ease-in-out",
      fill:"forwards"
    });

    await anim.finished;

    current = destination;
    resetZoom();
    await spread();
  } catch(e) {
    console.error("Sayfa geçişi:",e);
    current = old;
    resetZoom();
    await spread();
  } finally {
    if(overlay) overlay.remove();
    turning = false;
  }
}

$("nextBtn").addEventListener(
  "click",
  ()=>animatePageTurn("next")
);

$("prevBtn").addEventListener(
  "click",
  ()=>animatePageTurn("prev")
);

/* Kalem: sadece yeni segment çizilir. */
inkC.forEach((canvas,index)=>{
  canvas.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="pen") return;

    e.preventDefault();
    e.stopPropagation();

    if(!pdf || turning || pages[index].hidden) return;

    canvas.setPointerCapture(e.pointerId);

    const number = current+index;

    active = {
      erase:tool==="eraser",
      color:$("penColor").value,
      width:Number($("penSize").value),
      points:[]
    };

    activePage = {index,number};

    const p = inkPoint(e,index);
    active.points.push(p);

    if(!strokes[number]) strokes[number] = [];

    strokes[number].push(active);
    undo.push(number);

    drawLiveSegment(index,p,p,active);
  });

  const handlePenMove = e => {
    if(
      e.pointerType!=="pen" ||
      !active ||
      activePage?.index!==index
    ) return;

    e.stopPropagation();

    const samples = e.getCoalescedEvents
      ? e.getCoalescedEvents()
      : [e];

    for(const sample of samples) {
      const p = inkPoint(sample,index);
      const previous =
        active.points[active.points.length-1];

      active.points.push(p);
      drawLiveSegment(index,previous,p,active);
    }
  };

  if("onpointerrawupdate" in window) {
    canvas.addEventListener("pointerrawupdate",handlePenMove);
  } else {
    canvas.addEventListener("pointermove",handlePenMove);
  }

  function endPen(e) {
    if(
      e.pointerType!=="pen" ||
      !active ||
      activePage?.index!==index
    ) return;

    e.stopPropagation();
    save();
    active = null;
    activePage = null;
  }

  canvas.addEventListener("pointerup",endPen);
  canvas.addEventListener("pointercancel",endPen);
  canvas.addEventListener("lostpointercapture",endPen);
});

$("penBtn").addEventListener("click",()=>{
  tool = "pen";
  $("penBtn").classList.add("active");
  $("eraserBtn").classList.remove("active");
});

$("eraserBtn").addEventListener("click",()=>{
  tool = "eraser";
  $("eraserBtn").classList.add("active");
  $("penBtn").classList.remove("active");
});

$("undoBtn").addEventListener("click",()=>{
  const number = undo.pop();

  if(number===undefined || !strokes[number]?.length) return;

  strokes[number].pop();
  save();

  const i = number-current;

  if(i>=0 && i<2 && !pages[i].hidden) {
    drawInk(i,number);
  }
});

$("clearBtn").addEventListener("click",()=>{
  if(!pdf) return;

  const number = Number(
    prompt("Temizlenecek sayfa numarası:",current)
  );

  if(
    !Number.isInteger(number) ||
    number<1 ||
    number>pdf.numPages
  ) return;

  if(!confirm(number+". sayfadaki notlar silinsin mi?")) return;

  strokes[number] = [];
  save();

  const i = number-current;

  if(i>=0 && i<2 && !pages[i].hidden) {
    drawInk(i,number);
  }
});

/* Parmak hareketleri: kalem bu akışa girmez. Pinch hareketi küçük dokunuşlardan ayrılır. */
book.addEventListener("pointerdown",e=>{
  if(
    e.pointerType!=="touch" ||
    !pdf ||
    turning ||
    active
  ) return;

  e.preventDefault();

  try {
    book.setPointerCapture(e.pointerId);
  } catch(_) {}

  cancelAnimationFrame(settleRaf);
  settleRaf = 0;

  if(pointers.size===0) pinchSession = false;

  pointers.set(e.pointerId,pos(e));
  captureBaseRect();

  if(pointers.size===1) {
    const p = pos(e);

    gesture = {
      type:zoom>1.01 ? "pan" : "swipe",
      startX:p.x,
      startY:p.y,
      startPanX:panX,
      startPanY:panY
    };
  } else if(pointers.size===2) {
    const a = [...pointers.values()];
    const m = mid(a[0],a[1]);

    gesture = {
      type:"pinch-gate",
      startDistance:dist(a[0],a[1]),
      startMid:m,
      startZoom:zoom,
      anchor:null
    };
  }
},{passive:false});

book.addEventListener("pointermove",e=>{
  if(
    e.pointerType!=="touch" ||
    !pointers.has(e.pointerId)
  ) return;

  e.preventDefault();
  pointers.set(e.pointerId,pos(e));

  if(!gesture) return;

  if(pointers.size>=2) {
    const a = [...pointers.values()].slice(0,2);
    const m = mid(a[0],a[1]);
    const gap = dist(a[0],a[1]);

    if(gesture.type==="pinch-gate") {
      const distanceMoved = Math.abs(gap-gesture.startDistance);
      const midpointMoved = dist(m,gesture.startMid);

      /* İki parmağın ekrana konmasını zoom olarak algılama. */
      if(distanceMoved<10 && midpointMoved<10) return;

      pinchSession = true;
      gesture = {
        type:"pinch",
        startDistance:Math.max(1,gap),
        startZoom:zoom,
        anchor:screenToBook(m.x,m.y)
      };
      return;
    }

    if(gesture.type==="pinch") {
      const nextZoom = Math.max(
        1,
        Math.min(
          MAX_ZOOM,
          gesture.startZoom *
          gap /
          Math.max(1,gesture.startDistance)
        )
      );

      zoom = nextZoom;
      panX = m.x-baseRect.left-gesture.anchor.x*zoom;
      panY = m.y-baseRect.top-gesture.anchor.y*zoom;

      applyTransform(true);
    }
    return;
  }

  if(pointers.size===1 && gesture.type==="pan" && zoom>1.01) {
    const p = pos(e);

    if(settleRaf) {
      cancelAnimationFrame(settleRaf);
      settleRaf = 0;
      gesture.startX = p.x;
      gesture.startY = p.y;
      gesture.startPanX = panX;
      gesture.startPanY = panY;
    }

    panX = gesture.startPanX+p.x-gesture.startX;
    panY = gesture.startPanY+p.y-gesture.startY;

    applyTransform();
  }
},{passive:false});

function finishTouch(e) {
  if(e.pointerType!=="touch") return;

  const oldGesture = gesture;
  const swipe =
    pointers.size===1 &&
    oldGesture?.type==="swipe";

  let dx = 0;
  let dy = 0;

  if(swipe) {
    const p = pos(e);
    dx = p.x-oldGesture.startX;
    dy = p.y-oldGesture.startY;
  }

  const pinchWasActive =
    pinchSession ||
    oldGesture?.type==="pinch" ||
    oldGesture?.type==="pinch-gate";

  pointers.delete(e.pointerId);

  if(pointers.size===0) {
    gesture = null;

    if(pinchWasActive) {
      pinchSession = false;
      settle();
      scheduleTileRender(360);
    } else if(
      swipe &&
      zoom<=1.01 &&
      Math.abs(dx)>75 &&
      Math.abs(dx)>Math.abs(dy)*1.25
    ) {
      animatePageTurn(dx<0 ? "next" : "prev");
    } else {
      scheduleTileRender(140);
    }
    return;
  }

  if(pointers.size===1) {
    const p = [...pointers.values()][0];

    /* Pinch sırasında bir parmak kalkarsa diğeriyle pan yapılabilir.
       Pinch oturumu, son parmak da kalkana kadar korunur. */
    gesture = {
      type:zoom>1.01 ? "pan" : "hold",
      startX:p.x,
      startY:p.y,
      startPanX:panX,
      startPanY:panY
    };
  }
}

book.addEventListener("pointerup",finishTouch);
book.addEventListener("pointercancel",finishTouch);

window.addEventListener("resize",async()=>{
  if(!pdf || turning) return;

  const w = window.innerWidth, h = window.innerHeight;
  const small = w===lastW && Math.abs(h-lastH)<150;
  lastW = w; lastH = h;

  if (small) {
    captureBaseRect();
    applyTransform();
    return;
  }

  resetZoom();
  await spread();
});

window.addEventListener("load",()=>{
  requestAnimationFrame(captureBaseRect);
});


/* Başlangıç: tarayıcının kendi zoom/kaydırması karışmasın, katmanlar hizalı olsun. */
pages.forEach((p,i)=>{
  if (getComputedStyle(p).position === "static") p.style.position = "relative";
  const c = inkC[i];
  c.style.position = "absolute";
  c.style.left = "0";
  c.style.top = "0";
  c.style.width = "100%";
  c.style.height = "100%";
  c.style.touchAction = "none";
});
book.style.touchAction = "none";

document.documentElement.style.overscrollBehavior = "none";
document.body.style.overscrollBehavior = "none";


/* Sorun giderme: adresin sonuna ?debug ekleyince ekranın altında canlı değerler görünür. */
if (/[?&]debug/.test(location.search)) {
  const box = document.createElement("pre");
  box.style.cssText = "position:fixed;left:6px;bottom:6px;z-index:2147483647;margin:0;padding:6px 8px;background:rgba(0,0,0,.75);color:#9ff;font:11px/1.35 monospace;pointer-events:none;max-width:92vw;white-space:pre-wrap";
  document.body.appendChild(box);
  const f = n => (typeof n === "number" ? n.toFixed(1) : n);
  const tick = () => {
    const vv = window.visualViewport;
    box.textContent = [
      "zoom " + f(zoom) + "  pan " + f(panX) + "," + f(panY),
      "parmak " + pointers.size + "  hareket " + (gesture ? gesture.type : "-"),
      "pencere " + innerWidth + "x" + innerHeight + "  kaydırma " + f(scrollX) + "," + f(scrollY),
      vv ? "vv olcek " + f(vv.scale) + "  ofset " + f(vv.offsetLeft) + "," + f(vv.offsetTop) + "  boyut " + f(vv.width) + "x" + f(vv.height) : "vv yok",
      baseRect ? "taban " + f(baseRect.left) + "," + f(baseRect.top) + "  " + f(baseRect.width) + "x" + f(baseRect.height) : "taban yok",
      (() => {
        const r = book.getBoundingClientRect();
        const cs = getComputedStyle(book).transform;
        const dx = baseRect ? r.left - (baseRect.left + panX) : 0;
        const dw = baseRect ? r.width - baseRect.width * zoom : 0;
        return "ekrandaki kitap " + f(r.left) + "," + f(r.top) + "  " + f(r.width) + "x" + f(r.height) +
          "\nfark x " + f(dx) + "  genislik " + f(dw) +
          "\ncss " + (cs && cs !== "none" ? cs.slice(0, 44) : "none");
      })()
    ].join("\n");
    requestAnimationFrame(tick);
  };
  tick();
}

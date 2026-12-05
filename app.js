
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

let pdf = null;
let current = 1;
let tool = "pen";
let strokes = {};
let active = null;
let activePage = null;
let undo = [];
let turning = false;

let zoom = 1;
let panX = 0;
let panY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let pinchAnchorX = 0;
let pinchAnchorY = 0;
let pinchLayoutLeft = 0;
let pinchLayoutTop = 0;

let lastX = 0;
let lastY = 0;
let fingerStartX = 0;
let fingerStartY = 0;
let fingerStartTarget = null;
let gestureUsed = false;

const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const key = "ajanda-ink-v1";
const book = $("book");
const fingerPointers = new Map();


// =====================================
// KAYIT SİSTEMİ
// =====================================

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(strokes));
  } catch (e) {
    alert("Notlar kaydedilemedi. Depolama alanını kontrol et.");
  }
}


// =====================================
// ÇİZİM KANVASI
// =====================================

function canvasSize(c) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  const d = Math.min(window.devicePixelRatio || 1, 2);

  const targetW = Math.round(w * d);
  const targetH = Math.round(h * d);

  if (c.width !== targetW || c.height !== targetH) {
    c.width = targetW;
    c.height = targetH;
  }

  const x = c.getContext("2d");
  x.setTransform(d, 0, 0, d, 0, 0);

  return { x, w, h };
}


function drawInk(i, n) {
  const c = inkC[i];
  const o = canvasSize(c);

  o.x.clearRect(0, 0, o.w, o.h);

  (strokes[n] || []).forEach(s => {
    if (!s.points.length) return;

    o.x.beginPath();
    o.x.lineCap = "round";
    o.x.lineJoin = "round";
    o.x.strokeStyle = s.erase ? "#fffafc" : s.color;
    o.x.lineWidth = s.erase ? s.width * 4 : s.width;

    o.x.moveTo(
      s.points[0].x * o.w,
      s.points[0].y * o.h
    );

    for (let j = 1; j < s.points.length; j++) {
      o.x.lineTo(
        s.points[j].x * o.w,
        s.points[j].y * o.h
      );
    }

    o.x.stroke();
  });
}


// =====================================
// PDF SAYFALARINI RENDER ETME
// =====================================

async function render(i, n) {
  const visible = pdfC[i];

  // Gizli sayfa 0 ölçü döndürürse görünür sayfanın
  // ölçülerini kullan.
  const fallback = pages[0];

  const w = visible.clientWidth || fallback.clientWidth;
  const h = visible.clientHeight || fallback.clientHeight;

  if (n < 1 || n > pdf.numPages) {
    const blank = document.createElement("canvas");
    blank.width = Math.max(1, visible.width || fallback.clientWidth);
    blank.height = Math.max(1, visible.height || fallback.clientHeight);

    return { canvas: blank, page: n };
  }

  const p = await pdf.getPage(n);
  const d = Math.min(window.devicePixelRatio || 1, 2);

  const original = p.getViewport({ scale: 1 });

  const scale = Math.min(
    w / original.width,
    h / original.height
  );

  const viewport = p.getViewport({
    scale: scale * d
  });

  const temp = document.createElement("canvas");

  temp.width = Math.max(1, Math.round(viewport.width));
  temp.height = Math.max(1, Math.round(viewport.height));

  await p.render({
    canvasContext: temp.getContext("2d"),
    viewport
  }).promise;

  return { canvas: temp, page: n };
}


function showRendered(i, result) {
  const target = pdfC[i];

  target.width = result.canvas.width;
  target.height = result.canvas.height;

  target.getContext("2d").drawImage(result.canvas, 0, 0);

  drawInk(i, result.page);
}


// =====================================
// ÇİFT SAYFA DÜZENİ
// =====================================

async function spread() {
  const cover = current === 1;

  book.classList.toggle("cover", cover);
  pages[1].hidden = cover;

  if (cover) {
    const result = await render(0, current);
    showRendered(0, result);

    const c = pdfC[1];

    c.getContext("2d").clearRect(
      0, 0, c.width, c.height
    );

    canvasSize(inkC[1]);

  } else {
    const results = await Promise.all([
      render(0, current),
      render(1, current + 1)
    ]);

    showRendered(0, results[0]);
    showRendered(1, results[1]);
  }

  $("pageLabel").textContent = pdf.numPages + " sayfa";

  $("spreadLabel").textContent = current === 1
    ? "1"
    : current + "–" + Math.min(current + 1, pdf.numPages);

  $("prevBtn").disabled = current <= 1;

  $("nextBtn").disabled = current === 1
    ? current >= pdf.numPages
    : current + 1 >= pdf.numPages;
}


// =====================================
// PDF AÇMA
// =====================================

async function open(f) {
  if (!f) return;

  try {
    pdf = await pdfjsLib.getDocument({
      data: await f.arrayBuffer()
    }).promise;

    current = 1;

    try {
      strokes = JSON.parse(
        localStorage.getItem(key) || "{}"
      );
    } catch (e) {
      strokes = {};
    }

    undo = [];

    $("welcome").hidden = true;
    $("reader").hidden = false;

    resetZoom();
    await spread();

  } catch (e) {
    alert("PDF açılamadı: " + e.message);
  }
}


$("pdfInput").onchange = e => open(e.target.files[0]);
$("welcomeInput").onchange = e => open(e.target.files[0]);


// =====================================
// KANVAS KOPYALAMA
// =====================================

function makePageCopy(source) {
  const copy = document.createElement("canvas");

  copy.width = Math.max(1, source.width);
  copy.height = Math.max(1, source.height);

  const ctx = copy.getContext("2d");

  ctx.fillStyle = "#fffafc";
  ctx.fillRect(0, 0, copy.width, copy.height);

  if (source.width && source.height) {
    ctx.drawImage(source, 0, 0);
  }

  return copy;
}


// =====================================
// DÖNEN SAYFANIN ÖN VE ARKA YÜZÜ
// =====================================

function makeFlipFace(canvas, side) {
  const face = document.createElement("div");

  face.className = "flip-face " + side;

  face.style.cssText = `
    position:absolute;
    inset:0;
    overflow:hidden;
    background:#fffafc;
    backface-visibility:hidden;
    -webkit-backface-visibility:hidden;
    transform-style:preserve-3d;
    -webkit-transform-style:preserve-3d;
  `;

  face.style.transform = side === "front"
    ? "rotateY(0deg) translateZ(0.5px)"
    : "rotateY(180deg) translateZ(0.5px)";

  face.style.webkitTransform = face.style.transform;

  const copy = document.createElement("canvas");

  copy.width = Math.max(1, canvas.width);
  copy.height = Math.max(1, canvas.height);

  copy.getContext("2d").drawImage(canvas, 0, 0);

  copy.style.cssText = `
    display:block;
    width:100%;
    height:100%;
  `;

  face.appendChild(copy);

  return face;
}


// =====================================
// ARKA PLAN SAYFALARI
// =====================================

function makeStagePage(canvas, rect, side) {
  const page = document.createElement("div");

  page.style.cssText = `
    position:absolute;
    left:${rect.left}px;
    top:${rect.top}px;
    width:${rect.width}px;
    height:${rect.height}px;
    overflow:hidden;
    background:#fffafc;
    z-index:1;
    box-shadow:0 2px 8px rgba(40,20,30,.12);
    border:1px solid rgba(70,40,55,.08);
  `;

  if (side === "left") {
    page.style.borderRight = "1px solid #d8c8d0";
  }

  if (side === "right") {
    page.style.borderLeft = "1px solid #d8c8d0";
  }

  const copy = document.createElement("canvas");

  copy.width = Math.max(1, canvas.width);
  copy.height = Math.max(1, canvas.height);

  copy.getContext("2d").drawImage(canvas, 0, 0);

  copy.style.cssText = `
    display:block;
    width:100%;
    height:100%;
  `;

  page.appendChild(copy);

  return page;
}


// =====================================
// SAYFA ÇEVİRME KATMANI
// =====================================

function createFlipSheet(
  direction,
  frontCanvas,
  backCanvas,
  pageElement,
  stagePages
) {
  const rect = pageElement.getBoundingClientRect();
  const isNext = direction === "next";

  const overlay = document.createElement("div");

  overlay.style.cssText = `
    position:fixed;
    inset:0;
    z-index:999999;
    pointer-events:none;
    perspective:1800px;
    perspective-origin:50% 50%;
    overflow:visible;
  `;

  // Önce arka plandaki yeni sayfaları ekle.
  stagePages.forEach(page => {
    overlay.appendChild(page);
  });

  const sheet = document.createElement("div");

  sheet.className = "flip-sheet " + direction;

  sheet.style.cssText = `
    position:absolute;
    left:${rect.left}px;
    top:${rect.top}px;
    width:${rect.width}px;
    height:${rect.height}px;
    z-index:10;
    display:block;
    background:#fffafc;
    transform-origin:${isNext ? "left center" : "right center"};
    transform-style:preserve-3d;
    -webkit-transform-style:preserve-3d;
    backface-visibility:visible;
    -webkit-backface-visibility:visible;
    will-change:transform;
    box-shadow:0 5px 22px rgba(40,20,30,.25);
  `;

  const front = makeFlipFace(frontCanvas, "front");
  const back = makeFlipFace(backCanvas, "back");

  sheet.appendChild(front);
  sheet.appendChild(back);

  const shade = document.createElement("div");

  shade.style.cssText = `
    position:absolute;
    inset:0;
    z-index:5;
    pointer-events:none;
    background:linear-gradient(
      90deg,
      transparent 0%,
      rgba(40,20,30,.04) 30%,
      rgba(40,20,30,.20) 48%,
      rgba(255,255,255,.35) 55%,
      transparent 100%
    );
    transform:translateZ(2px);
  `;

  sheet.appendChild(shade);

  overlay.appendChild(sheet);
  document.body.appendChild(overlay);

  return { sheet, overlay };
}


// =====================================
// ARKA SAYFALARI HAZIRLA
// =====================================

async function prepareStagePages(direction, oldCurrent, next) {
  const stagePages = [];

  const leftRect = pages[0].getBoundingClientRect();

  const rightRect = pages[1].hidden
    ? null
    : pages[1].getBoundingClientRect();

  // KAPAKTAN İLK SAYFAYA GEÇİŞ
  if (oldCurrent === 1 && direction === "next") {
    const coverRect = pages[0].getBoundingClientRect();
    const bookRect = book.getBoundingClientRect();

    // Gizli sağ sayfanın sıfır ölçüsü yerine
    // kitabın sağ yarısının ölçülerini hesapla.
    const stageRect = {
      left: bookRect.left + bookRect.width / 2,
      top: coverRect.top,
      width: coverRect.width,
      height: coverRect.height
    };

    const result = await render(0, 3);

    stagePages.push(
      makeStagePage(result.canvas, stageRect, "right")
    );

    return stagePages;
  }

  // İLERİ SAYFA ÇEVİRME
  if (direction === "next") {
    const leftResult = await render(0, oldCurrent);

    stagePages.push(
      makeStagePage(leftResult.canvas, leftRect, "left")
    );

    const rightResult = await render(1, next + 1);

    stagePages.push(
      makeStagePage(rightResult.canvas, rightRect, "right")
    );

    return stagePages;
  }

  // GERİ SAYFA ÇEVİRME
  const leftResult = await render(0, next);

  stagePages.push(
    makeStagePage(leftResult.canvas, leftRect, "left")
  );

  return stagePages;
}


// =====================================
// SAYFA ÇEVİRME ANİMASYONU
// =====================================

async function turnPage(direction) {
  if (!pdf || turning || zoom > 1.02 || active) return;

  const isNext = direction === "next";
  const oldCurrent = current;
  const coverMode = oldCurrent === 1 && isNext;

  const next = isNext
    ? (oldCurrent === 1 ? 2 : oldCurrent + 2)
    : (oldCurrent === 2 ? 1 : oldCurrent - 2);

  if (next < 1 || next > pdf.numPages) return;

  turning = true;

  let overlay = null;

  try {
    const frontIndex = coverMode ? 0 : (isNext ? 1 : 0);
    const pageElement = pages[frontIndex];

    const frontCanvas = makePageCopy(pdfC[frontIndex]);

    const backPageNumber = coverMode
      ? 2
      : (isNext ? oldCurrent + 2 : oldCurrent - 1);

    // Gizli sayfanın ölçüleri yerine görünür sol sayfanın
    // ölçülerini kullanarak arka yüzü render et.
    const backResult = await render(
      0,
      backPageNumber
    );

    const backCanvas = makePageCopy(backResult.canvas);

    const stagePages = await prepareStagePages(
      direction,
      oldCurrent,
      next
    );

    const result = createFlipSheet(
      direction,
      frontCanvas,
      backCanvas,
      pageElement,
      stagePages
    );

    const sheet = result.sheet;
    overlay = result.overlay;

    await new Promise(resolve =>
      requestAnimationFrame(() =>
        requestAnimationFrame(resolve)
      )
    );

    const frames = isNext
      ? [
          {
            offset:0,
            transform:"rotateY(0deg)",
            filter:"brightness(1)"
          },
          {
            offset:.22,
            transform:"rotateY(-28deg) skewY(-1deg)",
            filter:"brightness(.96)"
          },
          {
            offset:.5,
            transform:"rotateY(-90deg)",
            filter:"brightness(.76)"
          },
          {
            offset:.78,
            transform:"rotateY(-152deg) skewY(1deg)",
            filter:"brightness(.93)"
          },
          {
            offset:1,
            transform:"rotateY(-180deg)",
            filter:"brightness(1)"
          }
        ]
      : [
          {
            offset:0,
            transform:"rotateY(0deg)",
            filter:"brightness(1)"
          },
          {
            offset:.22,
            transform:"rotateY(28deg) skewY(1deg)",
            filter:"brightness(.96)"
          },
          {
            offset:.5,
            transform:"rotateY(90deg)",
            filter:"brightness(.76)"
          },
          {
            offset:.78,
            transform:"rotateY(152deg) skewY(-1deg)",
            filter:"brightness(.93)"
          },
          {
            offset:1,
            transform:"rotateY(180deg)",
            filter:"brightness(1)"
          }
        ];

    const animation = sheet.animate(frames, {
      duration:1500,
      easing:"cubic-bezier(.42,0,.25,1)",
      fill:"forwards"
    });

    await animation.finished;

    current = next;

    resetZoom();
    await spread();

  } catch (e) {
    console.error("Sayfa çevirme hatası:", e);

    current = oldCurrent;
    await spread();

    alert("Sayfa çevirme hatası: " + e.message);

  } finally {
    if (overlay) overlay.remove();

    turning = false;
  }
}


$("prevBtn").onclick = () => turnPage("prev");
$("nextBtn").onclick = () => turnPage("next");


// =====================================
// KALEM KOORDİNATLARI
// =====================================

function pt(e, c) {
  const r = c.getBoundingClientRect();

  return {
    x:Math.max(0, Math.min(1, (e.clientX-r.left)/r.width)),
    y:Math.max(0, Math.min(1, (e.clientY-r.top)/r.height))
  };
}


// =====================================
// SMART PEN İLE YAZMA
// =====================================

inkC.forEach((c, i) => {

  c.addEventListener("pointerdown", e => {
    if (e.pointerType !== "pen") return;
    if (!pdf || pages[i].hidden || turning) return;

    e.preventDefault();

    c.setPointerCapture(e.pointerId);

    const n = current + i;

    active = {
      erase:tool === "eraser",
      color:$("penColor").value,
      width:Number($("penSize").value),
      points:[pt(e,c)]
    };

    activePage = {
      index:i,
      number:n
    };

    if (!strokes[n]) strokes[n] = [];

    strokes[n].push(active);
    undo.push(n);

    drawInk(i,n);
  });


  c.addEventListener("pointermove", e => {
    if (!active || !activePage) return;
    if (e.pointerType !== "pen") return;
    if (activePage.index !== i) return;

    e.preventDefault();

    const events = e.getCoalescedEvents
      ? e.getCoalescedEvents()
      : [e];

    events.forEach(point => {
      active.points.push(pt(point,c));
    });

    drawInk(activePage.index,activePage.number);
  });


  const end = e => {
    if (e.pointerType !== "pen" || !active) return;

    save();

    active = null;
    activePage = null;
  };

  c.addEventListener("pointerup",end);
  c.addEventListener("pointercancel",end);
  c.addEventListener("lostpointercapture",end);
});


// =====================================
// KALEM VE SİLGİ
// =====================================

$("penBtn").onclick = () => {
  tool = "pen";

  $("penBtn").classList.add("active");
  $("eraserBtn").classList.remove("active");
};


$("eraserBtn").onclick = () => {
  tool = "eraser";

  $("eraserBtn").classList.add("active");
  $("penBtn").classList.remove("active");
};


// =====================================
// GERİ AL
// =====================================

$("undoBtn").onclick = () => {
  const n = undo.pop();

  if (n === undefined || !strokes[n]?.length) return;

  strokes[n].pop();
  save();

  const i = n - current;

  if (i >= 0 && i < 2 && !pages[i].hidden) {
    drawInk(i,n);
  }
};


// =====================================
// SAYFAYI TEMİZLE
// =====================================

$("clearBtn").onclick = () => {
  if (!pdf) return;

  const n = Number(prompt(
    "Temizlenecek sayfa numarası:",
    current
  ));

  if (
    n >= 1 &&
    n <= pdf.numPages &&
    confirm(n + " numaralı sayfadaki yazılar silinsin mi?")
  ) {
    strokes[n] = [];
    save();

    const i = n - current;

    if (i >= 0 && i < 2 && !pages[i].hidden) {
      drawInk(i,n);
    }
  }
};


// =====================================
// ZOOM VE SÜRÜKLEME
// =====================================

function updateZoom() {
  book.style.transform =
    `translate3d(${panX}px,${panY}px,0) scale(${zoom})`;

  book.classList.toggle("is-zoomed",zoom > 1.02);
}


function resetZoom() {
  zoom = 1;
  panX = 0;
  panY = 0;

  updateZoom();
}


function clampPan() {
  const maxX = book.offsetWidth * (zoom-1);
  const maxY = book.offsetHeight * (zoom-1);

  panX = Math.max(-maxX,Math.min(0,panX));
  panY = Math.max(-maxY,Math.min(0,panY));
}


// =====================================
// PARMAK MESAFESİ
// =====================================

function pointerDistance() {
  const p = [...fingerPointers.values()];

  if (p.length < 2) return 0;

  return Math.hypot(
    p[0].x-p[1].x,
    p[0].y-p[1].y
  );
}


function pointerMidpoint() {
  const p = [...fingerPointers.values()];

  return {
    x:(p[0].x+p[1].x)/2,
    y:(p[0].y+p[1].y)/2
  };
}


// =====================================
// PINCH BAŞLANGICI
// =====================================

function startPinch() {
  const rect = book.getBoundingClientRect();
  const mid = pointerMidpoint();

  pinchStartDistance = pointerDistance();
  pinchStartZoom = zoom;

  pinchLayoutLeft = rect.left-panX;
  pinchLayoutTop = rect.top-panY;

  pinchAnchorX = (mid.x-rect.left)/zoom;
  pinchAnchorY = (mid.y-rect.top)/zoom;
}


// =====================================
// PARMAK BAŞLANGICI
// =====================================

book.addEventListener("pointerdown",e => {
  if (e.pointerType !== "touch") return;
  if (turning || active) return;

  fingerPointers.set(e.pointerId,{
    x:e.clientX,
    y:e.clientY
  });

  try {
    book.setPointerCapture(e.pointerId);
  } catch (_) {}

  if (fingerPointers.size === 1) {
    fingerStartX = e.clientX;
    fingerStartY = e.clientY;

    lastX = e.clientX;
    lastY = e.clientY;

    fingerStartTarget = e.target;
    gestureUsed = false;
  }

  if (fingerPointers.size === 2) {
    gestureUsed = true;
    startPinch();
  }

},{passive:false});


// =====================================
// PARMAK HAREKETİ
// =====================================

book.addEventListener("pointermove",e => {
  if (e.pointerType !== "touch") return;
  if (!fingerPointers.has(e.pointerId)) return;

  e.preventDefault();

  fingerPointers.set(e.pointerId,{
    x:e.clientX,
    y:e.clientY
  });

  if (active) {
    lastX = e.clientX;
    lastY = e.clientY;
    return;
  }

  if (fingerPointers.size === 2) {
    gestureUsed = true;

    const mid = pointerMidpoint();
    const newDistance = pointerDistance();

    if (pinchStartDistance <= 0) return;

    zoom = Math.max(
      1,
      Math.min(
        3,
        pinchStartZoom*newDistance/pinchStartDistance
      )
    );

    if (zoom <= 1.02) {
      zoom = 1;
      panX = 0;
      panY = 0;
    } else {
      panX = mid.x-pinchLayoutLeft-pinchAnchorX*zoom;
      panY = mid.y-pinchLayoutTop-pinchAnchorY*zoom;

      clampPan();
    }

    updateZoom();
    return;
  }

  if (fingerPointers.size === 1 && zoom > 1.02) {
    gestureUsed = true;

    panX += e.clientX-lastX;
    panY += e.clientY-lastY;

    lastX = e.clientX;
    lastY = e.clientY;

    clampPan();
    updateZoom();
  }

},{passive:false});


// =====================================
// PARMAK BIRAKMA
// =====================================

function finishFinger(e) {
  if (e.pointerType !== "touch") return;
  if (!fingerPointers.has(e.pointerId)) return;

  const wasGesture = gestureUsed;
  const wasTwoFinger = fingerPointers.size > 1;

  fingerPointers.delete(e.pointerId);

  if (fingerPointers.size > 0) {
    const remaining = [...fingerPointers.values()][0];

    lastX = remaining.x;
    lastY = remaining.y;

    gestureUsed = true;
    return;
  }

  if (wasGesture || wasTwoFinger) {
    gestureUsed = false;
    return;
  }

  if (active || zoom > 1.02 || turning) return;

  if (
    fingerStartTarget &&
    fingerStartTarget.closest("button,input,label")
  ) {
    return;
  }

  const dx = e.clientX-fingerStartX;
  const dy = e.clientY-fingerStartY;

  if (
    Math.abs(dx)>65 &&
    Math.abs(dx)>Math.abs(dy)*1.2
  ) {
    turnPage(dx<0 ? "next" : "prev");
  }
}


book.addEventListener("pointerup",finishFinger);
book.addEventListener("pointercancel",finishFinger);


// =====================================
// EKRAN BOYUTU DEĞİŞİRSE
// =====================================

window.addEventListener("resize",async () => {
  if (!pdf) return;

  resetZoom();
  await spread();
});

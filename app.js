
/* =========================================
   AJANDA DEFTER 2027
   Redmi Pad + Xiaomi Smart Pen
   Zoom / Pan / Tile Render / Ink
========================================= */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const STORAGE_KEY = "ajanda-ink-v1";

const TILE_SIZE = 512;
const MAX_CANVAS_SIZE = 8192;

let pdf = null;
let current = 1;
let strokes = {};
let undo = [];

let tool = "pen";
let active = null;
let activePage = null;

let turning = false;

// Tek koordinat sistemi
let zoom = 1;
let panX = 0;
let panY = 0;
let baseRect = null;

// Parmak hareketleri
let pointers = new Map();
let gesture = null;
let swipeStart = null;

// PDF çizim kontrolü
let renderVersion = 0;
let renderTimer = null;
let tileTasks = [];


// =========================================
// KAYIT
// =========================================

function save() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(strokes)
    );
  } catch (error) {
    alert("Notlar kaydedilemedi. Depolama alanını kontrol et.");
  }
}

function loadNotes() {
  try {
    strokes = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "{}"
    );
  } catch {
    strokes = {};
  }
}


// =========================================
// YARDIMCI FONKSİYONLAR
// =========================================

function getDpr() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

function pageSize(index) {
  return {
    width: pages[index].clientWidth,
    height: pages[index].clientHeight
  };
}

function getDistance(a, b) {
  return Math.hypot(
    a.x - b.x,
    a.y - b.y
  );
}

function getMidpoint(a, b) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2
  };
}

function getPointerPosition(event) {
  return {
    x: event.clientX,
    y: event.clientY
  };
}


// =========================================
// ZOOM VE PAN KOORDİNAT SİSTEMİ
// =========================================

function captureBaseRect() {
  const previousTransform = book.style.transform;

  book.style.transform = "none";

  baseRect = book.getBoundingClientRect();

  book.style.transform = previousTransform;
}

function applyTransform() {
  book.style.transformOrigin = "0 0";

  book.style.transform =
    `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;

  book.classList.toggle("is-zoomed", zoom > 1.02);
}

function resetZoom() {
  clearTimeout(renderTimer);

  zoom = 1;
  panX = 0;
  panY = 0;

  book.style.transform = "none";
  book.classList.remove("is-zoomed");

  captureBaseRect();

  renderVersion++;

  cancelTileTasks();

  pages.forEach((page, index) => {
    const layer = page.querySelector(".pdfTiles");

    if (layer) layer.replaceChildren();

    pdfC[index].style.visibility = "visible";
  });
}

function cancelTileTasks() {
  tileTasks.forEach(task => {
    try {
      task.cancel();
    } catch (_) {}
  });

  tileTasks = [];
}


// Ekrandaki bir noktanın defter koordinatındaki karşılığı
function screenToBook(x, y) {
  if (!baseRect) captureBaseRect();

  return {
    x: (x - baseRect.left - panX) / zoom,
    y: (y - baseRect.top - panY) / zoom
  };
}


// Defter koordinatını ekrana çevir
function bookToScreen(x, y) {
  if (!baseRect) captureBaseRect();

  return {
    x: baseRect.left + panX + x * zoom,
    y: baseRect.top + panY + y * zoom
  };
}


// =========================================
// EL YAZISI
// =========================================

function getInkPoint(event, index) {
  const rect = pages[index].getBoundingClientRect();

  const width = Math.max(1, pages[index].clientWidth * zoom);
  const height = Math.max(1, pages[index].clientHeight * zoom);

  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / height))
  };
}


function drawInk(index, pageNumber) {
  const canvas = inkC[index];
  const size = pageSize(index);

  // Zoom arttıkça el yazısı canvas çözünürlüğü de artar.
  const quality = Math.min(zoom, 5);
  const ratio = getDpr() * quality;

  const width = Math.max(1, Math.ceil(size.width * ratio));
  const height = Math.max(1, Math.ceil(size.height * ratio));

  if (
    canvas.width !== width ||
    canvas.height !== height
  ) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext("2d");

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);

  (strokes[pageNumber] || []).forEach(stroke => {
    if (!stroke.points || !stroke.points.length) return;

    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = stroke.erase
      ? "#fffafc"
      : stroke.color;

    ctx.lineWidth = stroke.erase
      ? stroke.width * 4
      : stroke.width;

    ctx.moveTo(
      stroke.points[0].x * size.width,
      stroke.points[0].y * size.height
    );

    stroke.points.slice(1).forEach(point => {
      ctx.lineTo(
        point.x * size.width,
        point.y * size.height
      );
    });

    ctx.stroke();
  });
}


// =========================================
// PDF TEMEL ÇİZİM
// =========================================

async function renderBase(number, index) {
  const canvas = pdfC[index];

  if (number < 1 || number > pdf.numPages) {
    canvas.width = 1;
    canvas.height = 1;
    return;
  }

  const size = pageSize(index);

  const page = await pdf.getPage(number);

  const original = page.getViewport({
    scale: 1
  });

  const fit = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const viewport = page.getViewport({
    scale: fit * getDpr()
  });

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  canvas.style.visibility = zoom > 1.02
    ? "hidden"
    : "visible";
}


// =========================================
// YÜKSEK ÇÖZÜNÜRLÜKLÜ TILE KATMANI
// =========================================

function createTileLayer(index) {
  let layer = pages[index].querySelector(".pdfTiles");

  if (!layer) {
    layer = document.createElement("div");

    layer.className = "pdfTiles";

    layer.style.cssText = `
      position:absolute;
      inset:0;
      overflow:hidden;
      pointer-events:none;
      z-index:1;
    `;

    pages[index].insertBefore(layer, inkC[index]);
  }

  return layer;
}


async function renderVisibleTiles(index, pageNumber, version) {
  if (!pdf || version !== renderVersion) return;

  const layer = createTileLayer(index);
  layer.replaceChildren();

  const size = pageSize(index);
  const pageRect = pages[index].getBoundingClientRect();

  const visibleLeft = Math.max(
    0,
    (0 - pageRect.left) / zoom
  );

  const visibleTop = Math.max(
    0,
    (0 - pageRect.top) / zoom
  );

  const visibleRight = Math.min(
    size.width,
    (window.innerWidth - pageRect.left) / zoom
  );

  const visibleBottom = Math.min(
    size.height,
    (window.innerHeight - pageRect.top) / zoom
  );

  if (
    visibleRight <= visibleLeft ||
    visibleBottom <= visibleTop
  ) return;

  const page = await pdf.getPage(pageNumber);

  if (version !== renderVersion) return;

  const original = page.getViewport({ scale: 1 });

  const fit = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const resolution = getDpr() * zoom;

  const viewport = page.getViewport({
    scale: fit * resolution
  });

  const tileCss = TILE_SIZE / resolution;

  const startX = Math.floor(visibleLeft / tileCss);
  const startY = Math.floor(visibleTop / tileCss);

  const endX = Math.ceil(visibleRight / tileCss);
  const endY = Math.ceil(visibleBottom / tileCss);

  const tasks = [];

  for (let ty = startY; ty < endY; ty++) {
    for (let tx = startX; tx < endX; tx++) {
      if (version !== renderVersion) return;

      const pixelX = tx * TILE_SIZE;
      const pixelY = ty * TILE_SIZE;

      const tileWidth = Math.min(
        TILE_SIZE,
        Math.ceil(viewport.width - pixelX)
      );

      const tileHeight = Math.min(
        TILE_SIZE,
        Math.ceil(viewport.height - pixelY)
      );

      if (tileWidth <= 0 || tileHeight <= 0) continue;

      // Aşırı büyük canvas oluşturma.
      if (
        tileWidth > MAX_CANVAS_SIZE ||
        tileHeight > MAX_CANVAS_SIZE
      ) continue;

      const canvas = document.createElement("canvas");

      canvas.width = tileWidth;
      canvas.height = tileHeight;

      canvas.style.cssText = `
        position:absolute;
        left:${pixelX / resolution}px;
        top:${pixelY / resolution}px;
        width:${tileWidth / resolution}px;
        height:${tileHeight / resolution}px;
        display:block;
      `;

      layer.appendChild(canvas);

      const task = page.render({
        canvasContext: canvas.getContext("2d"),
        viewport,
        transform: [
          1, 0, 0, 1,
          -pixelX,
          -pixelY
        ]
      });

      tileTasks.push(task);
      tasks.push(task.promise);
    }
  }

  try {
    await Promise.all(tasks);
  } catch (error) {
    if (error?.name !== "RenderingCancelledException") {
      console.error("Tile çizim hatası:", error);
    }
  }
}


function scheduleTileRender() {
  clearTimeout(renderTimer);

  renderTimer = setTimeout(async () => {
    if (!pdf || turning) return;

    const version = ++renderVersion;

    cancelTileTasks();

    if (zoom <= 1.02) {
      pages.forEach((page, index) => {
        const layer = page.querySelector(".pdfTiles");

        if (layer) layer.replaceChildren();

        pdfC[index].style.visibility = "visible";
      });

      return;
    }

    for (let index = 0; index < 2; index++) {
      if (pages[index].hidden) continue;

      pdfC[index].style.visibility = "hidden";

      await renderVisibleTiles(
        index,
        current + index,
        version
      );

      if (version !== renderVersion) return;
    }
  }, 180);
}


// =========================================
// SAYFA DÜZENİ
// =========================================

async function spread() {
  if (!pdf) return;

  const cover = current === 1;

  book.classList.toggle("cover", cover);
  pages[1].hidden = cover;

  await renderBase(current, 0);

  drawInk(0, current);

  if (!cover) {
    await renderBase(current + 1, 1);

    drawInk(1, current + 1);
  }

  $("pageLabel").textContent = pdf.numPages + " sayfa";

  $("spreadLabel").textContent = cover
    ? "1"
    : current + " – " + Math.min(current + 1, pdf.numPages);

  $("prevBtn").disabled = current <= 1;

  $("nextBtn").disabled =
    current === 1
      ? pdf.numPages < 2
      : current + 1 >= pdf.numPages;

  captureBaseRect();
  scheduleTileRender();
}


// =========================================
// PDF AÇ
// =========================================

async function openPDF(file) {
  if (!file) return;

  try {
    $("pageLabel").textContent = "PDF açılıyor...";

    pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer()
    }).promise;

    current = 1;

    loadNotes();
    undo = [];

    $("welcome").hidden = true;
    $("reader").hidden = false;

    resetZoom();

    await spread();

  } catch (error) {
    console.error(error);
    alert("PDF açılamadı: " + error.message);
  }
}

$("pdfInput").addEventListener("change", event => {
  openPDF(event.target.files[0]);
});

$("welcomeInput").addEventListener("change", event => {
  openPDF(event.target.files[0]);
});


// =========================================
// SAYFA GEÇİŞİ
// =========================================

function nextNumber() {
  return current === 1 ? 2 : current + 2;
}

function previousNumber() {
  return current === 2 ? 1 : current - 2;
}


// =========================================
// SAYFA ÇEVİRME ANİMASYONU
// =========================================

function makeFace(source, back = false) {
  const face = document.createElement("div");

  face.style.cssText = `
    position:absolute;
    inset:0;
    overflow:hidden;
    background:#fffafc;
    backface-visibility:hidden;
    -webkit-backface-visibility:hidden;
    transform:${back ? "rotateY(180deg)" : "rotateY(0deg)"};
    -webkit-transform:${back ? "rotateY(180deg)" : "rotateY(0deg)"};
  `;

  const canvas = document.createElement("canvas");

  canvas.width = source.width;
  canvas.height = source.height;

  canvas.style.cssText = "width:100%;height:100%;display:block";

  canvas.getContext("2d").drawImage(source, 0, 0);

  face.appendChild(canvas);

  return face;
}


async function renderFlipPage(number, index) {
  const canvas = document.createElement("canvas");

  if (number < 1 || number > pdf.numPages) {
    canvas.width = 1;
    canvas.height = 1;
    return canvas;
  }

  const size = pageSize(index);
  const page = await pdf.getPage(number);

  const original = page.getViewport({ scale: 1 });

  const fit = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const viewport = page.getViewport({
    scale: fit * getDpr()
  });

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  return canvas;
}


async function animatePageTurn(direction) {
  if (!pdf || turning || active) return;

  const destination = direction === "next"
    ? nextNumber()
    : previousNumber();

  if (destination < 1 || destination > pdf.numPages) return;

  turning = true;

  const oldCurrent = current;
  let overlay = null;

  try {
    const cover = current === 1 && direction === "next";

    const movingIndex = cover
      ? 0
      : direction === "next" ? 1 : 0;

    const rect = pages[movingIndex].getBoundingClientRect();

    const front = document.createElement("canvas");

    front.width = pdfC[movingIndex].width;
    front.height = pdfC[movingIndex].height;

    front.getContext("2d").drawImage(pdfC[movingIndex], 0, 0);

    const backNumber = direction === "next"
      ? (cover ? 2 : current + 2)
      : current - 1;

    const back = await renderFlipPage(backNumber, movingIndex);

    overlay = document.createElement("div");

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:999999;
      perspective:2200px;
      pointer-events:none;
      overflow:hidden;
    `;

    const underNumber = direction === "next"
      ? destination + 1
      : destination;

    const underCanvas = await renderFlipPage(
      underNumber,
      movingIndex
    );

    const under = document.createElement("div");

    under.style.cssText = `
      position:absolute;
      left:${rect.left}px;
      top:${rect.top}px;
      width:${rect.width}px;
      height:${rect.height}px;
      overflow:hidden;
      background:#fffafc;
    `;

    underCanvas.style.width = "100%";
    underCanvas.style.height = "100%";

    under.appendChild(underCanvas);
    overlay.appendChild(under);

    const sheet = document.createElement("div");

    sheet.style.cssText = `
      position:absolute;
      left:${rect.left}px;
      top:${rect.top}px;
      width:${rect.width}px;
      height:${rect.height}px;
      transform-origin:${direction === "next" ? "left center" : "right center"};
      transform-style:preserve-3d;
      -webkit-transform-style:preserve-3d;
      will-change:transform;
      background:#fffafc;
      box-shadow:0 5px 18px rgba(50,30,45,.12);
    `;

    sheet.appendChild(makeFace(front));
    sheet.appendChild(makeFace(back, true));

    const shadow = document.createElement("div");

    shadow.style.cssText = `
      position:absolute;
      inset:0;
      pointer-events:none;
      background:linear-gradient(
        90deg,
        transparent 60%,
        rgba(50,30,45,.08) 82%,
        rgba(50,30,45,.18) 100%
      );
      transform:translateZ(2px);
    `;

    sheet.appendChild(shadow);

    overlay.appendChild(sheet);
    document.body.appendChild(overlay);

    const angle = direction === "next" ? -180 : 180;

    const animation = sheet.animate([
      { transform: "rotateY(0deg) translateZ(0)" },
      {
        transform: direction === "next"
          ? "rotateY(-42deg) translateZ(20px)"
          : "rotateY(42deg) translateZ(20px)",
        offset: .4
      },
      {
        transform: `rotateY(${angle}deg) translateZ(0)`
      }
    ], {
      duration: 780,
      easing: "cubic-bezier(.35,.02,.22,1)",
      fill: "forwards"
    });

    await animation.finished;

    current = destination;

    resetZoom();

    await spread();

  } catch (error) {
    console.error("Sayfa geçişi:", error);

    current = oldCurrent;

    await spread();

  } finally {
    if (overlay) overlay.remove();

    turning = false;

    $("prevBtn").disabled = current <= 1;

    $("nextBtn").disabled =
      current === 1
        ? pdf.numPages < 2
        : current + 1 >= pdf.numPages;
  }
}

$("nextBtn").addEventListener("click", () => {
  animatePageTurn("next");
});

$("prevBtn").addEventListener("click", () => {
  animatePageTurn("prev");
});


// =========================================
// SMART PEN - SADECE YAZI
// =========================================

inkC.forEach((canvas, index) => {

  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType !== "pen") return;

    // Kalem olayı parmak hareketlerine ulaşmasın.
    event.stopPropagation();

    if (!pdf || turning || pages[index].hidden) return;

    event.preventDefault();

    canvas.setPointerCapture(event.pointerId);

    const pageNumber = current + index;

    active = {
      erase: tool === "eraser",
      color: $("penColor").value,
      width: Number($("penSize").value),
      points: [getInkPoint(event, index)]
    };

    activePage = {
      index,
      number: pageNumber
    };

    if (!strokes[pageNumber]) {
      strokes[pageNumber] = [];
    }

    strokes[pageNumber].push(active);
    undo.push(pageNumber);

    drawInk(index, pageNumber);
  });


  canvas.addEventListener("pointermove", event => {
    if (event.pointerType !== "pen") return;
    if (!active || !activePage) return;
    if (activePage.index !== index) return;

    event.stopPropagation();
    event.preventDefault();

    const events = event.getCoalescedEvents
      ? event.getCoalescedEvents()
      : [event];

    events.forEach(pointEvent => {
      active.points.push(getInkPoint(pointEvent, index));
    });

    drawInk(index, activePage.number);
  });


  function endDrawing(event) {
    if (event.pointerType !== "pen" || !active) return;

    event.stopPropagation();

    save();

    active = null;
    activePage = null;
  }

  canvas.addEventListener("pointerup", endDrawing);
  canvas.addEventListener("pointercancel", endDrawing);
  canvas.addEventListener("lostpointercapture", endDrawing);
});


// =========================================
// KALEM ARAÇLARI
// =========================================

$("penBtn").addEventListener("click", () => {
  tool = "pen";

  $("penBtn").classList.add("active");
  $("eraserBtn").classList.remove("active");
});

$("eraserBtn").addEventListener("click", () => {
  tool = "eraser";

  $("eraserBtn").classList.add("active");
  $("penBtn").classList.remove("active");
});


// =========================================
// GERİ AL
// =========================================

$("undoBtn").addEventListener("click", () => {
  const number = undo.pop();

  if (number === undefined || !strokes[number]?.length) return;

  strokes[number].pop();

  save();

  const index = number - current;

  if (index >= 0 && index < 2 && !pages[index].hidden) {
    drawInk(index, number);
  }
});


// =========================================
// SAYFA TEMİZLE
// =========================================

$("clearBtn").addEventListener("click", () => {
  if (!pdf) return;

  const number = Number(
    prompt("Temizlenecek sayfa numarası:", current)
  );

  if (
    !Number.isInteger(number) ||
    number < 1 ||
    number > pdf.numPages
  ) return;

  if (!confirm(number + ". sayfadaki notlar silinsin mi?")) return;

  strokes[number] = [];

  save();

  const index = number - current;

  if (index >= 0 && index < 2 && !pages[index].hidden) {
    drawInk(index, number);
  }
});


// =========================================
// PARMAK GESTURE YÖNETİMİ
// =========================================

book.addEventListener("pointerdown", event => {
  // Kalem hiçbir zaman parmak gesture sistemine girmez.
  if (event.pointerType === "pen") return;

  if (!pdf || turning || active) return;

  pointers.set(event.pointerId, getPointerPosition(event));

  if (pointers.size === 1) {
    const p = getPointerPosition(event);

    gesture = {
      type: zoom > 1.02 ? "pan" : "swipe",
      startX: p.x,
      startY: p.y,
      lastX: p.x,
      lastY: p.y,
      startPanX: panX,
      startPanY: panY
    };

    swipeStart = {
      x: p.x,
      y: p.y
    };
  }

  if (pointers.size === 2) {
    const values = [...pointers.values()];

    const mid = getMidpoint(values[0], values[1]);

    // Parmağın altındaki sayfa noktasını kaydet.
    const bookPoint = screenToBook(mid.x, mid.y);

    gesture = {
      type: "pinch",
      startDistance: getDistance(values[0], values[1]),
      startZoom: zoom,
      anchorX: bookPoint.x,
      anchorY: bookPoint.y,
      startPanX: panX,
      startPanY: panY
    };

    swipeStart = null;
  }
});


book.addEventListener("pointermove", event => {
  if (event.pointerType === "pen") return;
  if (!pointers.has(event.pointerId)) return;

  pointers.set(event.pointerId, getPointerPosition(event));

  if (!gesture) return;

  if (pointers.size === 2 && gesture.type === "pinch") {
    const values = [...pointers.values()];

    const mid = getMidpoint(values[0], values[1]);

    const newDistance = getDistance(values[0], values[1]);

    const newZoom = Math.max(
      1,
      gesture.startZoom *
      newDistance / Math.max(1, gesture.startDistance)
    );

    zoom = newZoom;

    // Aynı belge noktası parmakların ortasında kalır.
    panX =
      mid.x -
      baseRect.left -
      gesture.anchorX * zoom;

    panY =
      mid.y -
      baseRect.top -
      gesture.anchorY * zoom;

    if (zoom <= 1.02) {
      zoom = 1;
      panX = 0;
      panY = 0;
    }

    applyTransform();

    scheduleTileRender();

    return;
  }

  if (pointers.size === 1 && gesture.type === "pan" && zoom > 1.02) {
    const p = getPointerPosition(event);

    panX = gesture.startPanX + p.x - gesture.startX;
    panY = gesture.startPanY + p.y - gesture.startY;

    applyTransform();
    scheduleTileRender();
  }
});


function finishFinger(event) {
  if (event.pointerType === "pen") return;

  const wasSingleFinger =
    pointers.size === 1 &&
    gesture &&
    gesture.type === "swipe";

  let dx = 0;
  let dy = 0;

  if (wasSingleFinger) {
    const p = getPointerPosition(event);

    dx = p.x - gesture.startX;
    dy = p.y - gesture.startY;
  }

  pointers.delete(event.pointerId);

  if (pointers.size === 0) {
    gesture = null;

    if (
      wasSingleFinger &&
      zoom <= 1.02 &&
      !turning &&
      Math.abs(dx) > 70 &&
      Math.abs(dx) > Math.abs(dy) * 1.25
    ) {
      animatePageTurn(dx < 0 ? "next" : "prev");
    }
  } else if (pointers.size === 1) {
    // Pinch bittikten sonra kalan parmak pan yapabilsin.
    const remaining = [...pointers.values()][0];

    gesture = {
      type: zoom > 1.02 ? "pan" : "swipe",
      startX: remaining.x,
      startY: remaining.y,
      startPanX: panX,
      startPanY: panY
    };
  }
}

book.addEventListener("pointerup", finishFinger);
book.addEventListener("pointercancel", finishFinger);


// =========================================
// EKRAN BOYUTU
// =========================================

window.addEventListener("resize", async () => {
  if (!pdf || turning) return;

  resetZoom();

  await spread();
});


// =========================================
// İLK KOORDİNAT
// =========================================

window.addEventListener("load", () => {
  requestAnimationFrame(() => {
    captureBaseRect();
  });
});

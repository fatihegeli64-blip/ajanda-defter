
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const STORAGE_KEY = "ajanda-ink-v1";
const TILE_SIZE = 512;

let pdf = null;
let current = 1;
let strokes = {};
let undo = [];
let tool = "pen";
let active = null;
let activePage = null;
let turning = false;

let zoom = 1;
let panX = 0;
let panY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let pinchStartMid = null;
let pinchStartPan = null;
let swipeStart = null;

let renderVersion = 0;
let renderTimer = null;
let tileLayers = [null, null];
let tileTasks = [];


// =====================================
// KAYIT
// =====================================

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(strokes));
  } catch (error) {
    alert("Notlar kaydedilemedi. Depolama alanını kontrol et.");
  }
}

function loadNotes() {
  try {
    strokes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    strokes = {};
  }
}


// =====================================
// SAYFA BOYUTLARI
// =====================================

function pageSize(index) {
  const page = pages[index];

  return {
    width: page.clientWidth,
    height: page.clientHeight
  };
}

function dpr() {
  return Math.min(window.devicePixelRatio || 1, 2);
}


// =====================================
// EL YAZISI
// =====================================

function getPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
  };
}

function drawInk(index, pageNumber) {
  const canvas = inkC[index];
  const size = pageSize(index);
  const ratio = dpr() * Math.max(1, zoom);

  const width = Math.max(1, Math.round(size.width * ratio));
  const height = Math.max(1, Math.round(size.height * ratio));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext("2d");

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);

  (strokes[pageNumber] || []).forEach(stroke => {
    if (!stroke.points?.length) return;

    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = stroke.erase ? "#fffafc" : stroke.color;
    ctx.lineWidth = stroke.erase ? stroke.width * 4 : stroke.width;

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


// =====================================
// PDF TEMEL ÇİZİM
// =====================================

async function renderBase(number, index) {
  const canvas = pdfC[index];

  if (number < 1 || number > pdf.numPages) {
    canvas.width = 1;
    canvas.height = 1;
    return;
  }

  const size = pageSize(index);
  const page = await pdf.getPage(number);
  const original = page.getViewport({ scale: 1 });

  const scale = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const viewport = page.getViewport({
    scale: scale * dpr()
  });

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  canvas.style.visibility = zoom > 1.02 ? "hidden" : "visible";
}


// =====================================
// TILE KATMANI
// =====================================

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

  tileLayers[index] = layer;
  return layer;
}


function cancelTileTasks() {
  tileTasks.forEach(task => {
    try {
      task.cancel();
    } catch (_) {}
  });

  tileTasks = [];
}


async function renderVisibleTiles(index, pageNumber, version) {
  if (!pdf || version !== renderVersion) return;

  const layer = createTileLayer(index);
  layer.replaceChildren();

  const pageElement = pages[index];
  const pageRect = pageElement.getBoundingClientRect();
  const size = pageSize(index);

  if (!size.width || !size.height) return;

  const visibleLeft = Math.max(0, -pageRect.left / zoom);
  const visibleTop = Math.max(0, -pageRect.top / zoom);

  const visibleRight = Math.min(
    size.width,
    (window.innerWidth - pageRect.left) / zoom
  );

  const visibleBottom = Math.min(
    size.height,
    (window.innerHeight - pageRect.top) / zoom
  );

  if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) {
    return;
  }

  const page = await pdf.getPage(pageNumber);

  if (version !== renderVersion) return;

  const original = page.getViewport({ scale: 1 });

  const fitScale = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const resolution = dpr() * zoom;

  const viewport = page.getViewport({
    scale: fitScale * resolution
  });

  const tileCssSize = TILE_SIZE / resolution;

  const startX = Math.floor(visibleLeft / tileCssSize);
  const startY = Math.floor(visibleTop / tileCssSize);

  const endX = Math.ceil(visibleRight / tileCssSize);
  const endY = Math.ceil(visibleBottom / tileCssSize);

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
      console.error("PDF parça çizimi:", error);
    }
  }
}


// =====================================
// YAKINLAŞTIRMADA YENİDEN ÇİZ
// =====================================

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


// =====================================
// SAYFA DÜZENİ
// =====================================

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
  } else {
    const layer = pages[1].querySelector(".pdfTiles");
    if (layer) layer.replaceChildren();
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

  scheduleTileRender();
}


// =====================================
// PDF AÇ
// =====================================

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

$("pdfInput").addEventListener("change", e => {
  openPDF(e.target.files[0]);
});

$("welcomeInput").addEventListener("change", e => {
  openPDF(e.target.files[0]);
});


// =====================================
// SAYFA GEÇİŞİ
// =====================================

function nextNumber() {
  return current === 1 ? 2 : current + 2;
}

function previousNumber() {
  return current === 2 ? 1 : current - 2;
}


// =====================================
// KÂĞIT YÜZÜ
// =====================================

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


async function animatePageTurn(direction) {
  if (!pdf || turning) return;

  const destination = direction === "next"
    ? nextNumber()
    : previousNumber();

  if (destination < 1 || destination > pdf.numPages) return;

  turning = true;

  const oldCurrent = current;
  let overlay = null;

  try {
    const isCover = current === 1 && direction === "next";

    const movingIndex = isCover
      ? 0
      : direction === "next" ? 1 : 0;

    const movingPage = pages[movingIndex];
    const rect = movingPage.getBoundingClientRect();

    const front = document.createElement("canvas");
    front.width = pdfC[movingIndex].width;
    front.height = pdfC[movingIndex].height;
    front.getContext("2d").drawImage(pdfC[movingIndex], 0, 0);

    const backNumber = direction === "next"
      ? (isCover ? 2 : current + 2)
      : current - 1;

    const back = await renderPDFPageForFlip(backNumber, movingIndex);

    overlay = document.createElement("div");

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:999999;
      perspective:2400px;
      pointer-events:none;
      overflow:hidden;
    `;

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
      background:#fffafc;
      will-change:transform;
    `;

    sheet.appendChild(makeFace(front));
    sheet.appendChild(makeFace(back, true));

    const shade = document.createElement("div");

    shade.style.cssText = `
      position:absolute;
      inset:0;
      pointer-events:none;
      background:linear-gradient(
        90deg,
        transparent 65%,
        rgba(50,30,45,.12) 85%,
        rgba(50,30,45,.20) 100%
      );
      transform:translateZ(2px);
    `;

    sheet.appendChild(shade);
    overlay.appendChild(sheet);
    document.body.appendChild(overlay);

    // Animasyon sırasında alttaki yeni sayfa görünür.
    const underNumber = direction === "next"
      ? destination + 1
      : destination;

    const underCanvas = await renderPDFPageForFlip(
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
      background:#fffafc;
      overflow:hidden;
      z-index:0;
    `;

    under.appendChild(underCanvas);
    overlay.insertBefore(under, sheet);

    const angle = direction === "next" ? -180 : 180;

    const animation = sheet.animate([
      { transform: "rotateY(0deg) translateZ(0)" },
      {
        transform: direction === "next"
          ? "rotateY(-48deg) translateZ(24px)"
          : "rotateY(48deg) translateZ(24px)",
        offset: .35
      },
      {
        transform: `rotateY(${angle}deg) translateZ(0)`
      }
    ], {
      duration: 850,
      easing: "cubic-bezier(.35,.02,.22,1)",
      fill: "forwards"
    });

    await animation.finished;

    current = destination;
    resetZoom();
    await spread();

  } catch (error) {
    console.error("Sayfa çevirme:", error);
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


async function renderPDFPageForFlip(number, index) {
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
    scale: fit * dpr()
  });

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  canvas.style.width = "100%";
  canvas.style.height = "100%";

  return canvas;
}


$("nextBtn").addEventListener("click", () => {
  animatePageTurn("next");
});

$("prevBtn").addEventListener("click", () => {
  animatePageTurn("prev");
});


// =====================================
// KALEM
// =====================================

inkC.forEach((canvas, index) => {

  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType !== "pen") return;
    if (!pdf || turning || pages[index].hidden) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const pageNumber = current + index;

    active = {
      erase: tool === "eraser",
      color: $("penColor").value,
      width: Number($("penSize").value),
      points: [getPoint(event, canvas)]
    };

    activePage = { index, number: pageNumber };

    if (!strokes[pageNumber]) strokes[pageNumber] = [];

    strokes[pageNumber].push(active);
    undo.push(pageNumber);

    drawInk(index, pageNumber);
  });

  canvas.addEventListener("pointermove", event => {
    if (!active || !activePage) return;
    if (event.pointerType !== "pen") return;
    if (activePage.index !== index) return;

    event.preventDefault();

    const events = event.getCoalescedEvents
      ? event.getCoalescedEvents()
      : [event];

    events.forEach(p => active.points.push(getPoint(p, canvas)));

    drawInk(index, activePage.number);
  });

  function endDrawing(event) {
    if (event.pointerType !== "pen" || !active) return;

    save();
    active = null;
    activePage = null;
  }

  canvas.addEventListener("pointerup", endDrawing);
  canvas.addEventListener("pointercancel", endDrawing);
  canvas.addEventListener("lostpointercapture", endDrawing);
});


// =====================================
// KALEM ARAÇLARI
// =====================================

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

$("clearBtn").addEventListener("click", () => {
  if (!pdf) return;

  const number = Number(prompt("Temizlenecek sayfa numarası:", current));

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


// =====================================
// PARMAKLA SAYFA ÇEVİRME
// =====================================

book.addEventListener("touchstart", event => {
  if (turning || zoom > 1.02 || event.touches.length !== 1) return;

  swipeStart = {
    x: event.touches[0].clientX,
    y: event.touches[0].clientY
  };
}, { passive: true });

book.addEventListener("touchend", event => {
  if (!swipeStart || turning || zoom > 1.02) return;

  const touch = event.changedTouches[0];

  const dx = touch.clientX - swipeStart.x;
  const dy = touch.clientY - swipeStart.y;

  swipeStart = null;

  if (
    Math.abs(dx) > 65 &&
    Math.abs(dx) > Math.abs(dy) * 1.25
  ) {
    animatePageTurn(dx < 0 ? "next" : "prev");
  }
}, { passive: true });

book.addEventListener("touchcancel", () => {
  swipeStart = null;
});


// =====================================
// ZOOM VE PAN
// =====================================

function distance(a, b) {
  return Math.hypot(
    a.clientX - b.clientX,
    a.clientY - b.clientY
  );
}

function midpoint(a, b) {
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2
  };
}

function applyZoom() {
  book.style.transform =
    `translate(${panX}px, ${panY}px) scale(${zoom})`;

  book.classList.toggle("is-zoomed", zoom > 1.02);
}

function resetZoom() {
  clearTimeout(renderTimer);
  cancelTileTasks();

  zoom = 1;
  panX = 0;
  panY = 0;

  book.style.transform = "none";
  book.classList.remove("is-zoomed");

  pages.forEach((page, index) => {
    const layer = page.querySelector(".pdfTiles");
    if (layer) layer.replaceChildren();

    pdfC[index].style.visibility = "visible";
  });
}


book.addEventListener("touchstart", event => {
  if (event.touches.length !== 2) return;

  swipeStart = null;

  const a = event.touches[0];
  const b = event.touches[1];

  pinchStartDistance = distance(a, b);
  pinchStartZoom = zoom;
  pinchStartMid = midpoint(a, b);

  pinchStartPan = { x: panX, y: panY };
}, { passive: true });


book.addEventListener("touchmove", event => {
  if (event.touches.length === 2) {
    event.preventDefault();

    const a = event.touches[0];
    const b = event.touches[1];

    const currentDistance = distance(a, b);
    const currentMid = midpoint(a, b);

    if (!pinchStartDistance) return;

    const nextZoom = Math.max(
      1,
      pinchStartZoom * currentDistance / pinchStartDistance
    );

    const rect = book.getBoundingClientRect();

    const anchorX = pinchStartMid.x - rect.left;
    const anchorY = pinchStartMid.y - rect.top;

    const ratio = nextZoom / pinchStartZoom;

    zoom = nextZoom;

    panX =
      pinchStartPan.x +
      currentMid.x - pinchStartMid.x -
      anchorX * (ratio - 1);

    panY =
      pinchStartPan.y +
      currentMid.y - pinchStartMid.y -
      anchorY * (ratio - 1);

    if (zoom <= 1.02) {
      zoom = 1;
      panX = 0;
      panY = 0;
    }

    applyZoom();
    scheduleTileRender();

    return;
  }

  if (event.touches.length === 1 && zoom > 1.02) {
    event.preventDefault();

    const touch = event.touches[0];

    if (!book.dataset.panX) {
      book.dataset.panX = String(panX);
      book.dataset.panY = String(panY);
      book.dataset.touchX = String(touch.clientX);
      book.dataset.touchY = String(touch.clientY);
    }

    panX =
      Number(book.dataset.panX) +
      touch.clientX - Number(book.dataset.touchX);

    panY =
      Number(book.dataset.panY) +
      touch.clientY - Number(book.dataset.touchY);

    applyZoom();
    scheduleTileRender();
  }
}, { passive: false });


book.addEventListener("touchend", event => {
  if (event.touches.length < 2) {
    pinchStartDistance = 0;
    pinchStartMid = null;
  }

  if (event.touches.length === 0) {
    delete book.dataset.panX;
    delete book.dataset.panY;
    delete book.dataset.touchX;
    delete book.dataset.touchY;
  }
});


// =====================================
// EKRAN BOYUTU
// =====================================

window.addEventListener("resize", async () => {
  if (!pdf || turning) return;

  resetZoom();
  await spread();
});

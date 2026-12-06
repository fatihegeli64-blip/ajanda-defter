
/* =========================================
   AJANDA DEFTER 2027
   Redmi Pad + Xiaomi Smart Pen
   50x Zoom / Pan / PDF Tiles / Ink
========================================= */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const STORAGE_KEY = "ajanda-ink-v1";
const MAX_ZOOM = 50;
const TILE_SIZE = 768;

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
let baseRect = null;

let pointers = new Map();
let gesture = null;

let renderVersion = 0;
let renderTimer = null;
let tileTasks = [];


/* =========================================
   KAYIT
========================================= */

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(strokes));
  } catch (e) {
    alert("Notlar kaydedilemedi. Cihazda depolama alanı kalmamış olabilir.");
  }
}

function loadNotes() {
  try {
    strokes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    strokes = {};
  }
}


/* =========================================
   YARDIMCILAR
========================================= */

function dpr() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

function pageSize(index) {
  return {
    width: pages[index].clientWidth,
    height: pages[index].clientHeight
  };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a, b) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2
  };
}

function pointerPosition(e) {
  return { x: e.clientX, y: e.clientY };
}


/* =========================================
   ZOOM / PAN
========================================= */

function captureBaseRect() {
  const old = book.style.transform;
  book.style.transform = "none";
  baseRect = book.getBoundingClientRect();
  book.style.transform = old;
}

function applyTransform() {
  book.style.transformOrigin = "0 0";
  book.style.transform =
    `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;

  book.classList.toggle("is-zoomed", zoom > 1.01);

  // Yazı katmanının çözünürlüğünü de zoom ile artır.
  pages.forEach((page, i) => {
    if (!page.hidden) drawInk(i, current + i);
  });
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

  pages.forEach((page, i) => {
    const layer = page.querySelector(".pdfTiles");
    if (layer) layer.replaceChildren();
    pdfC[i].style.visibility = "visible";
  });
}

function cancelTileTasks() {
  tileTasks.forEach(task => {
    try { task.cancel(); } catch (_) {}
  });
  tileTasks = [];
}

function screenToBook(x, y) {
  if (!baseRect) captureBaseRect();

  return {
    x: (x - baseRect.left - panX) / zoom,
    y: (y - baseRect.top - panY) / zoom
  };
}


/* =========================================
   KALEM KOORDİNATI
========================================= */

function getInkPoint(e, index) {
  const rect = pages[index].getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
  };
}


/* =========================================
   EL YAZISINI ÇİZ
========================================= */

function drawInk(index, pageNumber) {
  const canvas = inkC[index];
  const size = pageSize(index);

  // Çok yüksek zoomda canvas belleğini sınırlı tut.
  const quality = Math.min(zoom, 8);
  const ratio = dpr() * quality;

  const w = Math.max(1, Math.ceil(size.width * ratio));
  const h = Math.max(1, Math.ceil(size.height * ratio));

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);

  (strokes[pageNumber] || []).forEach(stroke => {
    if (!stroke.points?.length) return;

    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.globalCompositeOperation = stroke.erase
      ? "destination-out"
      : "source-over";

    ctx.strokeStyle = stroke.color || "#29202a";
    ctx.lineWidth = stroke.width || 3;

    ctx.moveTo(
      stroke.points[0].x * size.width,
      stroke.points[0].y * size.height
    );

    stroke.points.slice(1).forEach(p => {
      ctx.lineTo(p.x * size.width, p.y * size.height);
    });

    ctx.stroke();
  });

  ctx.globalCompositeOperation = "source-over";
}


/* =========================================
   PDF TEMEL GÖRÜNTÜ
========================================= */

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

  // Temel PDF hiçbir zaman gizlenmez.
  canvas.style.visibility = "visible";
}


/* =========================================
   PDF TILE KATMANI
========================================= */

function createTileLayer(index) {
  let layer = pages[index].querySelector(".pdfTiles");

  if (!layer) {
    layer = document.createElement("div");
    layer.className = "pdfTiles";

    pages[index].insertBefore(layer, inkC[index]);
  }

  return layer;
}

async function renderVisibleTiles(index, pageNumber, version) {
  if (!pdf || version !== renderVersion) return;

  const layer = createTileLayer(index);
  layer.replaceChildren();

  const size = pageSize(index);
  const rect = pages[index].getBoundingClientRect();

  const left = Math.max(0, (0 - rect.left) / zoom);
  const top = Math.max(0, (0 - rect.top) / zoom);

  const right = Math.min(
    size.width,
    (window.innerWidth - rect.left) / zoom
  );

  const bottom = Math.min(
    size.height,
    (window.innerHeight - rect.top) / zoom
  );

  if (right <= left || bottom <= top) return;

  const page = await pdf.getPage(pageNumber);
  if (version !== renderVersion) return;

  const original = page.getViewport({ scale: 1 });

  const fit = Math.min(
    size.width / original.width,
    size.height / original.height
  );

  const resolution = dpr() * zoom;
  const viewport = page.getViewport({ scale: fit * resolution });

  const tileCss = TILE_SIZE / resolution;

  const startX = Math.floor(left / tileCss);
  const startY = Math.floor(top / tileCss);
  const endX = Math.ceil(right / tileCss);
  const endY = Math.ceil(bottom / tileCss);

  const promises = [];

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      if (version !== renderVersion) return;

      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;

      const width = Math.min(TILE_SIZE, Math.ceil(viewport.width - px));
      const height = Math.min(TILE_SIZE, Math.ceil(viewport.height - py));

      if (width <= 0 || height <= 0) continue;

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      canvas.style.cssText = `
        position:absolute;
        left:${px / resolution}px;
        top:${py / resolution}px;
        width:${width / resolution}px;
        height:${height / resolution}px;
      `;

      layer.appendChild(canvas);

      const task = page.render({
        canvasContext: canvas.getContext("2d"),
        viewport,
        transform: [1, 0, 0, 1, -px, -py]
      });

      tileTasks.push(task);
      promises.push(task.promise);
    }
  }

  try {
    await Promise.all(promises);
  } catch (e) {
    if (e?.name !== "RenderingCancelledException") {
      console.error("PDF parça çizim hatası:", e);
    }
  }
}

function scheduleTileRender() {
  clearTimeout(renderTimer);

  renderTimer = setTimeout(async () => {
    if (!pdf || turning) return;

    const version = ++renderVersion;
    cancelTileTasks();

    if (zoom <= 1.01) {
      pages.forEach((page, i) => {
        const layer = page.querySelector(".pdfTiles");
        if (layer) layer.replaceChildren();
        pdfC[i].style.visibility = "visible";
      });
      return;
    }

    for (let i = 0; i < 2; i++) {
      if (pages[i].hidden) continue;

      // Eski PDF görüntüsü altta kalır.
      pdfC[i].style.visibility = "visible";

      await renderVisibleTiles(i, current + i, version);

      if (version !== renderVersion) return;
    }
  }, 220);
}


/* =========================================
   SAYFA DÜZENİ
========================================= */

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
    current === 1 ? pdf.numPages < 2 : current + 1 >= pdf.numPages;

  captureBaseRect();
  scheduleTileRender();
}


/* =========================================
   PDF AÇ
========================================= */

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

  } catch (e) {
    console.error(e);
    alert("PDF açılamadı: " + e.message);
  }
}

$("pdfInput").addEventListener("change", e => openPDF(e.target.files[0]));
$("welcomeInput").addEventListener("change", e => openPDF(e.target.files[0]));


/* =========================================
   SAYFA GEÇİŞİ
========================================= */

function nextNumber() {
  return current === 1 ? 2 : current + 2;
}

function previousNumber() {
  return current === 2 ? 1 : current - 2;
}

async function animatePageTurn(direction) {
  if (!pdf || turning || active) return;

  const destination = direction === "next"
    ? nextNumber()
    : previousNumber();

  if (destination < 1 || destination > pdf.numPages) return;

  turning = true;

  try {
    current = destination;
    resetZoom();
    await spread();
  } catch (e) {
    console.error(e);
  } finally {
    turning = false;
  }
}

$("nextBtn").addEventListener("click", () => animatePageTurn("next"));
$("prevBtn").addEventListener("click", () => animatePageTurn("prev"));


/* =========================================
   SMART PEN
   Kalem yalnızca yazı yazar.
========================================= */

inkC.forEach((canvas, index) => {

  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType !== "pen") return;

    e.preventDefault();
    e.stopPropagation();

    if (!pdf || turning || pages[index].hidden) return;

    canvas.setPointerCapture(e.pointerId);

    const number = current + index;

    active = {
      erase: tool === "eraser",
      color: $("penColor").value,
      width: Number($("penSize").value),
      points: [getInkPoint(e, index)]
    };

    activePage = { index, number };

    if (!strokes[number]) strokes[number] = [];

    strokes[number].push(active);
    undo.push(number);

    drawInk(index, number);
  });

  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "pen") return;
    if (!active || !activePage || activePage.index !== index) return;

    e.preventDefault();
    e.stopPropagation();

    const events = e.getCoalescedEvents
      ? e.getCoalescedEvents()
      : [e];

    events.forEach(p => {
      active.points.push(getInkPoint(p, index));
    });

    drawInk(index, activePage.number);
  });

  function endPen(e) {
    if (e.pointerType !== "pen" || !active) return;

    e.stopPropagation();
    save();

    active = null;
    activePage = null;
  }

  canvas.addEventListener("pointerup", endPen);
  canvas.addEventListener("pointercancel", endPen);
  canvas.addEventListener("lostpointercapture", endPen);
});


/* =========================================
   KALEM ARAÇLARI
========================================= */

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


/* =========================================
   GERİ AL
========================================= */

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


/* =========================================
   SAYFA TEMİZLE
========================================= */

$("clearBtn").addEventListener("click", () => {
  if (!pdf) return;

  const number = Number(prompt("Temizlenecek sayfa numarası:", current));

  if (!Number.isInteger(number) || number < 1 || number > pdf.numPages) return;

  if (!confirm(number + ". sayfadaki notlar silinsin mi?")) return;

  strokes[number] = [];
  save();

  const index = number - current;

  if (index >= 0 && index < 2 && !pages[index].hidden) {
    drawInk(index, number);
  }
});


/* =========================================
   PARMAK GESTURE
   Kalem olayları bu bölüme alınmaz.
========================================= */

book.addEventListener("pointerdown", e => {
  if (e.pointerType !== "touch") return;
  if (!pdf || turning || active) return;

  e.preventDefault();

  pointers.set(e.pointerId, pointerPosition(e));

  if (pointers.size === 1) {
    const p = pointerPosition(e);

    gesture = {
      type: zoom > 1.01 ? "pan" : "swipe",
      startX: p.x,
      startY: p.y,
      startPanX: panX,
      startPanY: panY
    };
  }

  if (pointers.size === 2) {
    const values = [...pointers.values()];
    const mid = midpoint(values[0], values[1]);
    const anchor = screenToBook(mid.x, mid.y);

    gesture = {
      type: "pinch",
      startDistance: distance(values[0], values[1]),
      startZoom: zoom,
      anchorX: anchor.x,
      anchorY: anchor.y
    };
  }
}, { passive: false });


book.addEventListener("pointermove", e => {
  if (e.pointerType !== "touch") return;
  if (!pointers.has(e.pointerId)) return;

  e.preventDefault();

  pointers.set(e.pointerId, pointerPosition(e));

  if (!gesture) return;

  if (pointers.size === 2 && gesture.type === "pinch") {
    const values = [...pointers.values()];
    const mid = midpoint(values[0], values[1]);

    const newDistance = distance(values[0], values[1]);

    zoom = Math.max(
      1,
      Math.min(
        MAX_ZOOM,
        gesture.startZoom *
        newDistance / Math.max(1, gesture.startDistance)
      )
    );

    panX = mid.x - baseRect.left - gesture.anchorX * zoom;
    panY = mid.y - baseRect.top - gesture.anchorY * zoom;

    if (zoom <= 1.01) {
      zoom = 1;
      panX = 0;
      panY = 0;
    }

    applyTransform();
    scheduleTileRender();
    return;
  }

  if (pointers.size === 1 && gesture.type === "pan" && zoom > 1.01) {
    const p = pointerPosition(e);

    panX = gesture.startPanX + p.x - gesture.startX;
    panY = gesture.startPanY + p.y - gesture.startY;

    applyTransform();
    scheduleTileRender();
  }
}, { passive: false });


function finishFinger(e) {
  if (e.pointerType !== "touch") return;

  const singleSwipe =
    pointers.size === 1 &&
    gesture &&
    gesture.type === "swipe";

  let dx = 0;
  let dy = 0;

  if (singleSwipe) {
    const p = pointerPosition(e);
    dx = p.x - gesture.startX;
    dy = p.y - gesture.startY;
  }

  pointers.delete(e.pointerId);

  if (pointers.size === 0) {
    gesture = null;

    if (
      singleSwipe &&
      zoom <= 1.01 &&
      Math.abs(dx) > 70 &&
      Math.abs(dx) > Math.abs(dy) * 1.25
    ) {
      animatePageTurn(dx < 0 ? "next" : "prev");
    }
  } else if (pointers.size === 1) {
    const remaining = [...pointers.values()][0];

    gesture = {
      type: zoom > 1.01 ? "pan" : "swipe",
      startX: remaining.x,
      startY: remaining.y,
      startPanX: panX,
      startPanY: panY
    };
  }
}

book.addEventListener("pointerup", finishFinger);
book.addEventListener("pointercancel", finishFinger);


/* =========================================
   EKRAN BOYUTU
========================================= */

window.addEventListener("resize", async () => {
  if (!pdf || turning) return;

  resetZoom();
  await spread();
});


window.addEventListener("load", () => {
  requestAnimationFrame(captureBaseRect);
});

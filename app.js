
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

const book = $("book");
const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const STORAGE_KEY = "ajanda-ink-v1";

let pdf = null;
let current = 1;
let strokes = {};
let undo = [];

let tool = "pen";
let active = null;
let activePage = null;

let zoom = 1;
let panX = 0;
let panY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let pinchStartMid = null;
let pinchStartPan = null;

let swipeStart = null;
let turning = false;


// =====================================
// KAYIT
// =====================================

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(strokes));
  } catch (error) {
    alert("Notlar kaydedilemedi. Cihaz depolamasını kontrol et.");
  }
}

function loadNotes() {
  try {
    strokes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch (error) {
    strokes = {};
  }
}


// =====================================
// PDF CANVAS
// =====================================

function canvasSize(canvas) {
  const rect = canvas.getBoundingClientRect();

  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);

  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  return { ctx, width, height };
}


// =====================================
// EL YAZISI
// =====================================

function drawInk(index, pageNumber) {
  const canvas = inkC[index];
  const { ctx, width, height } = canvasSize(canvas);

  ctx.clearRect(0, 0, width, height);

  const pageStrokes = strokes[pageNumber] || [];

  pageStrokes.forEach(stroke => {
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
      stroke.points[0].x * width,
      stroke.points[0].y * height
    );

    stroke.points.slice(1).forEach(point => {
      ctx.lineTo(
        point.x * width,
        point.y * height
      );
    });

    ctx.stroke();
  });
}


function getPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / rect.width)
    ),
    y: Math.max(
      0,
      Math.min(1, (event.clientY - rect.top) / rect.height)
    )
  };
}


// =====================================
// PDF SAYFASI ÇİZ
// =====================================

async function renderPDFPage(pageNumber, referenceIndex) {
  const reference = pages[referenceIndex];

  const rect = reference.getBoundingClientRect();

  const width = rect.width || 300;
  const height = rect.height || 480;

  const canvas = document.createElement("canvas");

  if (pageNumber < 1 || pageNumber > pdf.numPages) {
    canvas.width = 1;
    canvas.height = 1;
    return canvas;
  }

  const page = await pdf.getPage(pageNumber);

  const ratio = Math.min(window.devicePixelRatio || 1, 2);

  const original = page.getViewport({ scale: 1 });

  const scale = Math.min(
    width / original.width,
    height / original.height
  );

  const viewport = page.getViewport({
    scale: scale * ratio
  });

  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  return canvas;
}


function displayPage(index, source, pageNumber) {
  const target = pdfC[index];

  target.width = source.width;
  target.height = source.height;

  const ctx = target.getContext("2d");

  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);

  drawInk(index, pageNumber);
}


// =====================================
// SAYFA NUMARALARI
// =====================================

function nextSpreadNumber() {
  return current === 1 ? 2 : current + 2;
}

function previousSpreadNumber() {
  return current === 2 ? 1 : current - 2;
}


// =====================================
// AÇIK DEFTERİ GÖSTER
// =====================================

async function spread() {
  if (!pdf) return;

  const cover = current === 1;

  book.classList.toggle("cover", cover);

  pages[1].hidden = cover;

  const firstCanvas = await renderPDFPage(current, 0);

  displayPage(0, firstCanvas, current);

  if (!cover) {
    const secondCanvas = await renderPDFPage(current + 1, 1);

    displayPage(1, secondCanvas, current + 1);
  } else {
    const ctx = pdfC[1].getContext("2d");

    ctx.clearRect(
      0,
      0,
      pdfC[1].width,
      pdfC[1].height
    );
  }

  $("pageLabel").textContent =
    pdf.numPages + " sayfa";

  $("spreadLabel").textContent = cover
    ? "1"
    : current + " – " + Math.min(current + 1, pdf.numPages);

  $("prevBtn").disabled = current <= 1;

  $("nextBtn").disabled =
    current === 1
      ? pdf.numPages < 2
      : current + 1 >= pdf.numPages;
}


// =====================================
// PDF AÇ
// =====================================

async function openPDF(file) {
  if (!file) return;

  try {
    $("pageLabel").textContent = "PDF açılıyor...";

    const data = await file.arrayBuffer();

    const loadedPDF = await pdfjsLib.getDocument({
      data
    }).promise;

    pdf = loadedPDF;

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


// =====================================
// SAYFA GEÇİŞİ
// =====================================

async function changePage(direction) {
  if (!pdf || turning) return;

  let destination;

  if (direction === "next") {
    destination = nextSpreadNumber();

    if (destination > pdf.numPages) return;
  } else {
    destination = previousSpreadNumber();

    if (destination < 1) return;
  }

  turning = true;

  $("nextBtn").disabled = true;
  $("prevBtn").disabled = true;

  try {
    current = destination;

    resetZoom();

    await spread();

  } catch (error) {
    console.error("Sayfa geçiş hatası:", error);

    alert("Sayfa açılırken hata oluştu: " + error.message);

  } finally {
    turning = false;

    if (pdf) {
      $("prevBtn").disabled = current <= 1;

      $("nextBtn").disabled =
        current === 1
          ? pdf.numPages < 2
          : current + 1 >= pdf.numPages;
    }
  }
}


$("nextBtn").addEventListener("click", () => {
  changePage("next");
});

$("prevBtn").addEventListener("click", () => {
  changePage("prev");
});


// =====================================
// KALEM VE SİLGİ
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
    if (!active || !activePage) return;
    if (event.pointerType !== "pen") return;
    if (activePage.index !== index) return;

    event.preventDefault();

    const events = event.getCoalescedEvents
      ? event.getCoalescedEvents()
      : [event];

    events.forEach(pointEvent => {
      active.points.push(getPoint(pointEvent, canvas));
    });

    drawInk(index, activePage.number);
  });


  function finishDrawing(event) {
    if (event.pointerType !== "pen" || !active) return;

    save();

    active = null;
    activePage = null;
  }

  canvas.addEventListener("pointerup", finishDrawing);
  canvas.addEventListener("pointercancel", finishDrawing);
  canvas.addEventListener("lostpointercapture", finishDrawing);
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


// =====================================
// GERİ AL
// =====================================

$("undoBtn").addEventListener("click", () => {
  const pageNumber = undo.pop();

  if (pageNumber === undefined) return;
  if (!strokes[pageNumber]?.length) return;

  strokes[pageNumber].pop();

  save();

  const index = pageNumber - current;

  if (
    index >= 0 &&
    index < 2 &&
    !pages[index].hidden
  ) {
    drawInk(index, pageNumber);
  }
});


// =====================================
// SAYFAYI TEMİZLE
// =====================================

$("clearBtn").addEventListener("click", () => {
  if (!pdf) return;

  const pageNumber = Number(
    prompt("Temizlenecek sayfa numarası:", current)
  );

  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > pdf.numPages
  ) {
    return;
  }

  if (!confirm(pageNumber + ". sayfadaki notlar silinsin mi?")) {
    return;
  }

  strokes[pageNumber] = [];

  save();

  const index = pageNumber - current;

  if (
    index >= 0 &&
    index < 2 &&
    !pages[index].hidden
  ) {
    drawInk(index, pageNumber);
  }
});


// =====================================
// PARMAKLA SAYFA ÇEVİRME
// =====================================

book.addEventListener("touchstart", event => {
  if (turning || zoom > 1.02) return;
  if (event.touches.length !== 1) return;

  const touch = event.touches[0];

  swipeStart = {
    x: touch.clientX,
    y: touch.clientY
  };
}, { passive: true });


book.addEventListener("touchmove", event => {
  if (event.touches.length !== 1) {
    swipeStart = null;
  }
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
    changePage(dx < 0 ? "next" : "prev");
  }
}, { passive: true });


book.addEventListener("touchcancel", () => {
  swipeStart = null;
});


// =====================================
// ZOOM VE PAN
// =====================================

function getDistance(a, b) {
  return Math.hypot(
    a.clientX - b.clientX,
    a.clientY - b.clientY
  );
}


function getMidpoint(a, b) {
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
  zoom = 1;
  panX = 0;
  panY = 0;

  book.style.transform = "none";
  book.classList.remove("is-zoomed");
}


book.addEventListener("touchstart", event => {
  if (event.touches.length !== 2) return;

  swipeStart = null;

  const a = event.touches[0];
  const b = event.touches[1];

  pinchStartDistance = getDistance(a, b);
  pinchStartZoom = zoom;

  pinchStartMid = getMidpoint(a, b);

  pinchStartPan = {
    x: panX,
    y: panY
  };
}, { passive: true });


book.addEventListener("touchmove", event => {
  if (event.touches.length === 2) {
    event.preventDefault();

    const a = event.touches[0];
    const b = event.touches[1];

    const distance = getDistance(a, b);
    const midpoint = getMidpoint(a, b);

    if (!pinchStartDistance) return;

    const oldZoom = zoom;

    zoom = Math.max(
      1,
      Math.min(
        3,
        pinchStartZoom * distance / pinchStartDistance
      )
    );

    const rect = book.getBoundingClientRect();

    const anchorX =
      pinchStartMid.x - rect.left;

    const anchorY =
      pinchStartMid.y - rect.top;

    const ratio = zoom / Math.max(oldZoom, 0.001);

    panX =
      pinchStartPan.x +
      (midpoint.x - pinchStartMid.x) -
      anchorX * (ratio - 1);

    panY =
      pinchStartPan.y +
      (midpoint.y - pinchStartMid.y) -
      anchorY * (ratio - 1);

    if (zoom <= 1.02) {
      panX = 0;
      panY = 0;
      zoom = 1;
    }

    applyZoom();

    return;
  }

  if (event.touches.length === 1 && zoom > 1.02) {
    event.preventDefault();

    if (!book.dataset.panX) {
      book.dataset.panX = String(panX);
      book.dataset.panY = String(panY);
      book.dataset.panTouchX = String(event.touches[0].clientX);
      book.dataset.panTouchY = String(event.touches[0].clientY);
    }

    const dx =
      event.touches[0].clientX -
      Number(book.dataset.panTouchX);

    const dy =
      event.touches[0].clientY -
      Number(book.dataset.panTouchY);

    panX = Number(book.dataset.panX) + dx;
    panY = Number(book.dataset.panY) + dy;

    applyZoom();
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
    delete book.dataset.panTouchX;
    delete book.dataset.panTouchY;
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

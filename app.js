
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
let turning = false;

let zoom = 1;
let panX = 0;
let panY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let pinchStartMid = null;
let pinchStartPan = null;

let swipeStart = null;
let zoomRenderTimer = null;
let renderToken = 0;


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
    strokes = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "{}"
    );
  } catch {
    strokes = {};
  }
}


// =====================================
// CANVAS ÖLÇÜLERİ
// =====================================

function canvasSize(canvas, quality = 1) {
  const rect = canvas.getBoundingClientRect();

  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Canvas bellek sınırını gözet.
  const maxDimension = 8192;
  const scale = Math.min(
    dpr * quality,
    maxDimension / width,
    maxDimension / height
  );

  const pixelWidth = Math.max(1, Math.round(width * scale));
  const pixelHeight = Math.max(1, Math.round(height * scale));

  if (
    canvas.width !== pixelWidth ||
    canvas.height !== pixelHeight
  ) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const ctx = canvas.getContext("2d");

  ctx.setTransform(
    pixelWidth / width,
    0,
    0,
    pixelHeight / height,
    0,
    0
  );

  return { ctx, width, height };
}


// =====================================
// EL YAZISI
// =====================================

function drawInk(index, pageNumber, quality = zoom) {
  const canvas = inkC[index];
  const { ctx, width, height } = canvasSize(canvas, quality);

  ctx.clearRect(0, 0, width, height);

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
// PDF YÜKSEK ÇÖZÜNÜRLÜKTE ÇİZ
// =====================================

async function renderPDFPage(pageNumber, referenceIndex, quality = 1) {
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
  const original = page.getViewport({ scale: 1 });

  const fitScale = Math.min(
    width / original.width,
    height / original.height
  );

  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Yakınlaştırma oranında PDF'yi yeniden çiz.
  // Cihazın canvas sınırlarını aşma.
  const maxDimension = 8192;

  const requestedScale = fitScale * dpr * quality;

  const limitScale = Math.min(
    maxDimension / (original.width * requestedScale),
    maxDimension / (original.height * requestedScale),
    1
  );

  const viewport = page.getViewport({
    scale: requestedScale * limitScale
  });

  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  return canvas;
}


function displayPage(index, source, pageNumber, quality = zoom) {
  const target = pdfC[index];

  target.width = source.width;
  target.height = source.height;

  const ctx = target.getContext("2d");

  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);

  drawInk(index, pageNumber, quality);
}


// =====================================
// SAYFA DÜZENİ
// =====================================

function nextSpreadNumber() {
  return current === 1 ? 2 : current + 2;
}

function previousSpreadNumber() {
  return current === 2 ? 1 : current - 2;
}


async function spread(quality = zoom) {
  if (!pdf) return;

  const cover = current === 1;

  book.classList.toggle("cover", cover);
  pages[1].hidden = cover;

  const first = await renderPDFPage(current, 0, quality);

  displayPage(0, first, current, quality);

  if (!cover) {
    const second = await renderPDFPage(current + 1, 1, quality);

    displayPage(1, second, current + 1, quality);
  } else {
    const ctx = pdfC[1].getContext("2d");
    ctx.clearRect(0, 0, pdfC[1].width, pdfC[1].height);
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
}


// =====================================
// PDF AÇ
// =====================================

async function openPDF(file) {
  if (!file) return;

  try {
    $("pageLabel").textContent = "PDF açılıyor...";

    const data = await file.arrayBuffer();

    pdf = await pdfjsLib.getDocument({ data }).promise;

    current = 1;

    loadNotes();
    undo = [];

    $("welcome").hidden = true;
    $("reader").hidden = false;

    resetZoom();

    await spread(1);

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
// SAYFA ÇEVİRME ANİMASYONU
// =====================================

function copyCanvas(source) {
  const canvas = document.createElement("canvas");

  canvas.width = source.width;
  canvas.height = source.height;

  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#fffafc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (source.width && source.height) {
    ctx.drawImage(source, 0, 0);
  }

  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";

  return canvas;
}


function makeFlipFace(source, back = false) {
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

  face.appendChild(copyCanvas(source));

  return face;
}


async function animatePageTurn(direction) {
  if (!pdf || turning) return;

  const destination = direction === "next"
    ? nextSpreadNumber()
    : previousSpreadNumber();

  if (destination < 1 || destination > pdf.numPages) return;

  turning = true;

  $("nextBtn").disabled = true;
  $("prevBtn").disabled = true;

  const oldCurrent = current;
  const isCover = current === 1 && direction === "next";

  let overlay = null;

  try {
    const movingIndex = isCover
      ? 0
      : direction === "next"
        ? 1
        : 0;

    const movingRect = pages[movingIndex].getBoundingClientRect();

    const frontCanvas = copyCanvas(pdfC[movingIndex]);

    const backPageNumber = direction === "next"
      ? (isCover ? 2 : current + 2)
      : current - 1;

    const backCanvas = await renderPDFPage(
      backPageNumber,
      movingIndex,
      1
    );

    const newLeftNumber = direction === "next"
      ? current
      : destination;

    const newRightNumber = direction === "next"
      ? destination + 1
      : current + 1;

    const overlayLeft = pages[0].getBoundingClientRect();

    const overlayRight = pages[1].hidden
      ? {
          left: overlayLeft.left,
          top: overlayLeft.top,
          width: overlayLeft.width,
          height: overlayLeft.height
        }
      : pages[1].getBoundingClientRect();

    overlay = document.createElement("div");

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:99999;
      perspective:2200px;
      pointer-events:none;
      overflow:hidden;
    `;

    function addStaticPage(number, rect) {
      if (number < 1 || number > pdf.numPages) return;

      const holder = document.createElement("div");

      holder.style.cssText = `
        position:absolute;
        left:${rect.left}px;
        top:${rect.top}px;
        width:${rect.width}px;
        height:${rect.height}px;
        overflow:hidden;
        background:#fffafc;
      `;

      holder.appendChild(copyCanvas(
        pdfC[number === current ? 0 : 1]
      ));

      overlay.appendChild(holder);
    }

    // Hareket eden kâğıdın altındaki sayfalar.
    if (direction === "next") {
      if (!isCover) {
        addStaticPage(current, overlayLeft);
      }

      const underPage = await renderPDFPage(
        newRightNumber,
        0,
        1
      );

      const underHolder = document.createElement("div");

      underHolder.style.cssText = `
        position:absolute;
        left:${overlayRight.left}px;
        top:${overlayRight.top}px;
        width:${overlayRight.width}px;
        height:${overlayRight.height}px;
        overflow:hidden;
        background:#fffafc;
      `;

      underHolder.appendChild(copyCanvas(underPage));
      overlay.appendChild(underHolder);
    } else {
      const underPage = await renderPDFPage(
        destination,
        0,
        1
      );

      const underHolder = document.createElement("div");

      underHolder.style.cssText = `
        position:absolute;
        left:${overlayLeft.left}px;
        top:${overlayLeft.top}px;
        width:${overlayLeft.width}px;
        height:${overlayLeft.height}px;
        overflow:hidden;
        background:#fffafc;
      `;

      underHolder.appendChild(copyCanvas(underPage));
      overlay.appendChild(underHolder);

      if (oldCurrent > 2) {
        const rightPage = await renderPDFPage(
          current + 1,
          1,
          1
        );

        const rightHolder = document.createElement("div");

        rightHolder.style.cssText = `
          position:absolute;
          left:${overlayRight.left}px;
          top:${overlayRight.top}px;
          width:${overlayRight.width}px;
          height:${overlayRight.height}px;
          overflow:hidden;
          background:#fffafc;
        `;

        rightHolder.appendChild(copyCanvas(rightPage));
        overlay.appendChild(rightHolder);
      }
    }

    const sheet = document.createElement("div");

    sheet.style.cssText = `
      position:absolute;
      left:${movingRect.left}px;
      top:${movingRect.top}px;
      width:${movingRect.width}px;
      height:${movingRect.height}px;
      transform-origin:${direction === "next" ? "left center" : "right center"};
      transform-style:preserve-3d;
      -webkit-transform-style:preserve-3d;
      will-change:transform;
      background:#fffafc;
      box-shadow:0 4px 12px rgba(60,35,50,.10);
    `;

    sheet.appendChild(makeFlipFace(frontCanvas));
    sheet.appendChild(makeFlipFace(backCanvas, true));

    const movingShadow = document.createElement("div");

    movingShadow.style.cssText = `
      position:absolute;
      inset:0;
      z-index:5;
      pointer-events:none;
      opacity:.5;
      background:linear-gradient(
        90deg,
        transparent 65%,
        rgba(45,25,38,.08) 80%,
        rgba(45,25,38,.18) 100%
      );
      transform:translateZ(2px);
    `;

    sheet.appendChild(movingShadow);

    overlay.appendChild(sheet);
    document.body.appendChild(overlay);

    const endAngle = direction === "next" ? -180 : 180;

    const animation = sheet.animate(
      [
        {
          transform: "rotateY(0deg) translateZ(0)"
        },
        {
          transform: direction === "next"
            ? "rotateY(-38deg) translateZ(18px)"
            : "rotateY(38deg) translateZ(18px)",
          offset: .38
        },
        {
          transform: `rotateY(${endAngle}deg) translateZ(0)`
        }
      ],
      {
        duration: 760,
        easing: "cubic-bezier(.35,.02,.22,1)",
        fill: "forwards"
      }
    );

    await animation.finished;

    current = destination;

    resetZoom();

    await spread(1);

  } catch (error) {
    console.error("Sayfa animasyonu:", error);

    current = oldCurrent;

    await spread(1);

  } finally {
    if (overlay) overlay.remove();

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
  animatePageTurn("next");
});

$("prevBtn").addEventListener("click", () => {
  animatePageTurn("prev");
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

  if (index >= 0 && index < 2 && !pages[index].hidden) {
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
  ) return;

  if (!confirm(pageNumber + ". sayfadaki notlar silinsin mi?")) {
    return;
  }

  strokes[pageNumber] = [];

  save();

  const index = pageNumber - current;

  if (index >= 0 && index < 2 && !pages[index].hidden) {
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
    animatePageTurn(dx < 0 ? "next" : "prev");
  }
}, { passive: true });


book.addEventListener("touchcancel", () => {
  swipeStart = null;
});


// =====================================
// SINIRSIZ ZOOM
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
  clearTimeout(zoomRenderTimer);

  zoom = 1;
  panX = 0;
  panY = 0;

  book.style.transform = "none";
  book.classList.remove("is-zoomed");

  delete book.dataset.panX;
  delete book.dataset.panY;
  delete book.dataset.panTouchX;
  delete book.dataset.panTouchY;
}


// Yakınlaştırma bittikten sonra PDF'yi yüksek çözünürlükte tekrar çiz.
function scheduleHighResolutionRender() {
  clearTimeout(zoomRenderTimer);

  zoomRenderTimer = setTimeout(async () => {
    if (!pdf || turning) return;

    const token = ++renderToken;

    try {
      const quality = Math.max(1, zoom);

      const first = await renderPDFPage(current, 0, quality);

      if (token !== renderToken) return;

      displayPage(0, first, current, quality);

      if (current !== 1) {
        const second = await renderPDFPage(current + 1, 1, quality);

        if (token !== renderToken) return;

        displayPage(1, second, current + 1, quality);
      }
    } catch (error) {
      console.error("Yüksek çözünürlük çizimi:", error);
    }
  }, 220);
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

  // İki parmak: zoom
  if (event.touches.length === 2) {
    event.preventDefault();

    const a = event.touches[0];
    const b = event.touches[1];

    const distance = getDistance(a, b);
    const midpoint = getMidpoint(a, b);

    if (!pinchStartDistance) return;

    const oldZoom = zoom;

    // Sabit 3x sınırı kaldırıldı.
    zoom = Math.max(
      1,
      pinchStartZoom * distance / pinchStartDistance
    );

    const rect = book.getBoundingClientRect();

    const anchorX = pinchStartMid.x - rect.left;
    const anchorY = pinchStartMid.y - rect.top;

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
      zoom = 1;
      panX = 0;
      panY = 0;
    }

    applyZoom();

    scheduleHighResolutionRender();

    return;
  }

  // Tek parmak: yakınlaştırılmış sayfayı kaydır.
  if (event.touches.length === 1 && zoom > 1.02) {
    event.preventDefault();

    const touch = event.touches[0];

    if (!book.dataset.panX) {
      book.dataset.panX = String(panX);
      book.dataset.panY = String(panY);
      book.dataset.panTouchX = String(touch.clientX);
      book.dataset.panTouchY = String(touch.clientY);
    }

    panX =
      Number(book.dataset.panX) +
      touch.clientX -
      Number(book.dataset.panTouchX);

    panY =
      Number(book.dataset.panY) +
      touch.clientY -
      Number(book.dataset.panTouchY);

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

  await spread(1);
});

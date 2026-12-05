
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

let pdf = null;
let current = 1;
let tool = "pen";
let strokes = {};
let undo = [];
let active = null;
let activePage = null;
let turning = false;

let zoom = 1;
let panX = 0;
let panY = 0;

let flip = null;
let flipStart = null;
let flipPointer = null;

const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const book = $("book");
const key = "ajanda-ink-v1";
const fingerPointers = new Map();


// =====================================
// KAYIT
// =====================================

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(strokes));
  } catch (e) {
    alert("Notlar kaydedilemedi.");
  }
}


// =====================================
// ÇİZİM
// =====================================

function canvasSize(c) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  const d = Math.min(window.devicePixelRatio || 1, 2);

  if (c.width !== Math.round(w * d) ||
      c.height !== Math.round(h * d)) {
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
  }

  const ctx = c.getContext("2d");
  ctx.setTransform(d, 0, 0, d, 0, 0);

  return { ctx, w, h };
}


function drawInk(i, n) {
  const c = inkC[i];
  const o = canvasSize(c);

  o.ctx.clearRect(0, 0, o.w, o.h);

  (strokes[n] || []).forEach(s => {
    if (!s.points.length) return;

    o.ctx.beginPath();
    o.ctx.lineCap = "round";
    o.ctx.lineJoin = "round";
    o.ctx.strokeStyle = s.erase ? "#fffafc" : s.color;
    o.ctx.lineWidth = s.erase ? s.width * 4 : s.width;

    o.ctx.moveTo(
      s.points[0].x * o.w,
      s.points[0].y * o.h
    );

    s.points.slice(1).forEach(p => {
      o.ctx.lineTo(p.x * o.w, p.y * o.h);
    });

    o.ctx.stroke();
  });
}


function point(e, c) {
  const r = c.getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(1, (e.clientX-r.left)/r.width)),
    y: Math.max(0, Math.min(1, (e.clientY-r.top)/r.height))
  };
}


// =====================================
// PDF RENDER
// =====================================

async function render(n, referenceIndex = 0) {
  const ref = pages[referenceIndex];
  const w = ref.clientWidth || 300;
  const h = ref.clientHeight || 480;

  const canvas = document.createElement("canvas");

  if (n < 1 || n > pdf.numPages) {
    canvas.width = Math.max(1, Math.round(w * 2));
    canvas.height = Math.max(1, Math.round(h * 2));
    return canvas;
  }

  const page = await pdf.getPage(n);
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const original = page.getViewport({ scale: 1 });

  const scale = Math.min(w / original.width, h / original.height);
  const viewport = page.getViewport({ scale: scale * d });

  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  await page.render({
    canvasContext: canvas.getContext("2d"),
    viewport
  }).promise;

  return canvas;
}


function copyCanvas(source) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, source.width);
  c.height = Math.max(1, source.height);

  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fffafc";
  ctx.fillRect(0, 0, c.width, c.height);

  if (source.width && source.height) {
    ctx.drawImage(source, 0, 0);
  }

  return c;
}


function showCanvas(i, source, n) {
  const target = pdfC[i];

  target.width = source.width;
  target.height = source.height;
  target.getContext("2d").drawImage(source, 0, 0);

  drawInk(i, n);
}


// =====================================
// SAYFA DÜZENİ
// =====================================

async function spread() {
  const cover = current === 1;

  book.classList.toggle("cover", cover);
  pages[1].hidden = cover;

  const left = await render(current, 0);
  showCanvas(0, left, current);

  if (!cover) {
    const right = await render(current + 1, 1);
    showCanvas(1, right, current + 1);
  } else {
    const ctx = pdfC[1].getContext("2d");
    ctx.clearRect(0, 0, pdfC[1].width, pdfC[1].height);
  }

  $("pageLabel").textContent = pdf.numPages + " sayfa";

  $("spreadLabel").textContent = cover
    ? "1"
    : current + "–" + Math.min(current + 1, pdf.numPages);

  $("prevBtn").disabled = current <= 1;
  $("nextBtn").disabled = current === 1
    ? current >= pdf.numPages
    : current + 1 >= pdf.numPages;
}


// =====================================
// PDF AÇ
// =====================================

async function openPDF(file) {
  if (!file) return;

  try {
    pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer()
    }).promise;

    current = 1;

    try {
      strokes = JSON.parse(
        localStorage.getItem(key) || "{}"
      );
    } catch (_) {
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

$("pdfInput").onchange = e => openPDF(e.target.files[0]);
$("welcomeInput").onchange = e => openPDF(e.target.files[0]);


// =====================================
// SAYFA KOPYASI VE KATMANLAR
// =====================================

function makeFace(canvas, side) {
  const face = document.createElement("div");

  face.style.cssText = `
    position:absolute;
    inset:0;
    overflow:hidden;
    background:#fffafc;
    backface-visibility:hidden;
    -webkit-backface-visibility:hidden;
    transform:${side === "back" ? "rotateY(180deg)" : "rotateY(0deg)"};
    -webkit-transform:${side === "back" ? "rotateY(180deg)" : "rotateY(0deg)"};
  `;

  const c = copyCanvas(canvas);
  c.style.width = "100%";
  c.style.height = "100%";
  c.style.display = "block";

  face.appendChild(c);
  return face;
}


async function makeFlip(direction) {
  const next = direction === "next"
    ? (current === 1 ? 2 : current + 2)
    : (current === 2 ? 1 : current - 2);

  if (next < 1 || next > pdf.numPages) return null;

  const cover = current === 1 && direction === "next";
  const frontIndex = cover ? 0 : direction === "next" ? 1 : 0;

  const front = copyCanvas(pdfC[frontIndex]);

  const backNumber = cover
    ? 2
    : direction === "next"
      ? current + 2
      : current - 1;

  const back = await render(backNumber, 0);

  const overlay = document.createElement("div");

  overlay.style.cssText = `
    position:fixed;
    inset:0;
    z-index:999999;
    perspective:1600px;
    pointer-events:none;
    overflow:hidden;
  `;

  const leftRect = pages[0].getBoundingClientRect();
  const bookRect = book.getBoundingClientRect();

  const rightRect = pages[1].hidden
    ? {
        left: bookRect.left,
        top: leftRect.top,
        width: leftRect.width,
        height: leftRect.height
      }
    : pages[1].getBoundingClientRect();

  const stage = document.createElement("div");
  stage.style.cssText = `
    position:absolute;
    inset:0;
    z-index:1;
  `;

  const leftNumber = direction === "next"
    ? current
    : next;

  const rightNumber = direction === "next"
    ? next + 1
    : current + 1;

  const leftCanvas = await render(leftNumber, 0);
  const rightCanvas = await render(rightNumber, 0);

  function stagePage(canvas, rect) {
    const el = document.createElement("div");

    el.style.cssText = `
      position:absolute;
      left:${rect.left}px;
      top:${rect.top}px;
      width:${rect.width}px;
      height:${rect.height}px;
      overflow:hidden;
      background:#fffafc;
    `;

    const c = copyCanvas(canvas);
    c.style.width = "100%";
    c.style.height = "100%";

    el.appendChild(c);
    stage.appendChild(el);
  }

  if (!cover) stagePage(leftCanvas, leftRect);
  stagePage(rightCanvas, rightRect);

  overlay.appendChild(stage);

  const rect = pages[frontIndex].getBoundingClientRect();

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
    z-index:5;
    background:#fffafc;
    box-shadow:0 5px 20px rgba(40,20,30,.2);
    will-change:transform;
  `;

  sheet.appendChild(makeFace(front, "front"));
  sheet.appendChild(makeFace(back, "back"));

  const shadow = document.createElement("div");

  shadow.style.cssText = `
    position:absolute;
    inset:0;
    z-index:4;
    pointer-events:none;
    background:linear-gradient(
      90deg,
      transparent 15%,
      rgba(50,25,40,.08) 42%,
      rgba(50,25,40,.24) 50%,
      rgba(255,255,255,.28) 58%,
      transparent 85%
    );
  `;

  sheet.appendChild(shadow);
  overlay.appendChild(sheet);
  document.body.appendChild(overlay);

  return {
    overlay,
    sheet,
    rect,
    frontIndex,
    next,
    direction
  };
}


// =====================================
// KÖŞEDEN SAYFA ÇEVİRME
// =====================================

function cornerPoint(rect, direction) {
  return {
    x: direction === "next" ? rect.right : rect.left,
    y: rect.bottom
  };
}


function updateCurl(x, y) {
  if (!flip) return;

  const r = flip.rect;
  const direction = flip.direction;

  const cornerX = direction === "next" ? r.right : r.left;

  const dx = x - cornerX;
  const dy = y - r.bottom;

  const width = Math.max(1, r.width);
  const height = Math.max(1, r.height);

  const progress = Math.max(
    0,
    Math.min(1, Math.abs(dx) / width)
  );

  const angle = direction === "next"
    ? -progress * 175
    : progress * 175;

  const lift = Math.min(
    100,
    Math.abs(dy) * .45 + progress * 35
  );

  const rotateX = Math.max(
    -12,
    Math.min(12, -dy / height * 18)
  );

  flip.sheet.style.transform =
    `translateY(${-lift}px) rotateX(${rotateX}deg) rotateY(${angle}deg)`;

  const shade = flip.sheet.lastElementChild;

  shade.style.opacity = String(.5 + progress * .5);

  flip.sheet.style.boxShadow =
    `${direction === "next" ? -1 : 1} ${lift/3}px ${12 + progress*20}px rgba(40,20,30,.28)`;
}


async function startFlip(direction, x, y) {
  if (!pdf || turning || zoom > 1.02 || active) return;

  if (direction === "prev" && current <= 1) return;

  if (
    direction === "next" &&
    (current === 1 ? current >= pdf.numPages : current + 1 >= pdf.numPages)
  ) return;

  turning = true;

  try {
    flip = await makeFlip(direction);

    if (!flip) {
      turning = false;
      return;
    }

    flipStart = { x, y };
    updateCurl(x, y);

  } catch (e) {
    console.error(e);
    if (flip?.overlay) flip.overlay.remove();
    flip = null;
    turning = false;
  }
}


function moveFlip(x, y) {
  if (!flip) return;
  updateCurl(x, y);
}


async function finishFlip(x, y) {
  if (!flip) return;

  const r = flip.rect;
  const dx = Math.abs(x - flipStart.x);

  const progress = dx / Math.max(1, r.width);
  const commit = progress > .28 || dx > 85;

  const direction = flip.direction;
  const sheet = flip.sheet;
  const overlay = flip.overlay;
  const nextPage = flip.next;

  const endAngle = direction === "next" ? -180 : 180;

  const animation = sheet.animate(
    commit
      ? [
          { transform: getComputedStyle(sheet).transform },
          {
            transform: `translateY(-8px) rotateX(0deg) rotateY(${endAngle}deg)`
          }
        ]
      : [
          { transform: getComputedStyle(sheet).transform },
          { transform: "translateY(0) rotateX(0deg) rotateY(0deg)" }
        ],
    {
      duration: commit ? 430 : 320,
      easing: "cubic-bezier(.22,.7,.25,1)",
      fill: "forwards"
    }
  );

  try {
    await animation.finished;

    if (commit) {
      current = nextPage;
      resetZoom();
      await spread();
    }
  } finally {
    overlay.remove();
    flip = null;
    flipStart = null;
    turning = false;
  }
}


// =====================================
// DÜĞMELERLE SAYFA ÇEVİRME
// =====================================

async function turnButton(direction) {
  if (!pdf || turning) return;

  if (direction === "prev" && current <= 1) return;

  if (
    direction === "next" &&
    (current === 1 ? current >= pdf.numPages : current + 1 >= pdf.numPages)
  ) return;

  const pageIndex = current === 1 ? 0 : direction === "next" ? 1 : 0;
  const fakeRect = pages[pageIndex].getBoundingClientRect();

  const startX = direction === "next"
    ? fakeRect.right - 4
    : fakeRect.left + 4;

  await startFlip(direction, startX, fakeRect.bottom - 4);

  if (flip) {
    const endX = direction === "next"
      ? fakeRect.left
      : fakeRect.right;

    updateCurl(endX, fakeRect.top);
    await finishFlip(endX, fakeRect.top);
  }
}

$("prevBtn").onclick = () => turnButton("prev");
$("nextBtn").onclick = () => turnButton("next");


// =====================================
// KALEM
// =====================================

inkC.forEach((c, i) => {
  c.addEventListener("pointerdown", e => {
    if (e.pointerType !== "pen") return;
    if (!pdf || pages[i].hidden || turning) return;

    e.preventDefault();
    c.setPointerCapture(e.pointerId);

    const n = current + i;

    active = {
      erase: tool === "eraser",
      color: $("penColor").value,
      width: Number($("penSize").value),
      points: [point(e, c)]
    };

    activePage = { index: i, number: n };

    if (!strokes[n]) strokes[n] = [];

    strokes[n].push(active);
    undo.push(n);

    drawInk(i, n);
  });

  c.addEventListener("pointermove", e => {
    if (!active || !activePage || e.pointerType !== "pen") return;
    if (activePage.index !== i) return;

    e.preventDefault();

    const events = e.getCoalescedEvents
      ? e.getCoalescedEvents()
      : [e];

    events.forEach(p => active.points.push(point(p, c)));

    drawInk(i, activePage.number);
  });

  const end = e => {
    if (e.pointerType !== "pen" || !active) return;
    save();
    active = null;
    activePage = null;
  };

  c.addEventListener("pointerup", end);
  c.addEventListener("pointercancel", end);
  c.addEventListener("lostpointercapture", end);
});


// =====================================
// KALEM ARAÇLARI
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

$("undoBtn").onclick = () => {
  const n = undo.pop();

  if (n === undefined || !strokes[n]?.length) return;

  strokes[n].pop();
  save();

  const i = n - current;

  if (i >= 0 && i < 2 && !pages[i].hidden) {
    drawInk(i, n);
  }
};

$("clearBtn").onclick = () => {
  if (!pdf) return;

  const n = Number(prompt("Temizlenecek sayfa numarası:", current));

  if (
    n >= 1 &&
    n <= pdf.numPages &&
    confirm(n + " numaralı sayfadaki yazılar silinsin mi?")
  ) {
    strokes[n] = [];
    save();

    const i = n - current;

    if (i >= 0 && i < 2 && !pages[i].hidden) {
      drawInk(i, n);
    }
  }
};


// =====================================
// KÖŞEDEN SÜRÜKLEME
// =====================================

function nearCorner(e, direction) {
  const page = current === 1
    ? pages[0]
    : pages[direction === "next" ? 1 : 0];

  const r = page.getBoundingClientRect();

  const cornerX = direction === "next"
    ? r.right
    : r.left;

  const cornerY = r.bottom;

  const dx = Math.abs(e.clientX - cornerX);
  const dy = Math.abs(e.clientY - cornerY);

  return dx < 110 && dy < 130;
}


book.addEventListener("pointerdown", e => {
  if (turning || active || !pdf) return;
  if (e.pointerType === "pen") return;

  if (e.pointerType === "touch") {
    fingerPointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });

    if (fingerPointers.size > 1) return;
  }

  if (zoom > 1.02) return;

  const direction = current === 1
    ? "next"
    : (e.clientX > window.innerWidth / 2 ? "next" : "prev");

  if (!nearCorner(e, direction)) return;

  e.preventDefault();
  flipPointer = e.pointerId;

  try {
    book.setPointerCapture(e.pointerId);
  } catch (_) {}

  startFlip(direction, e.clientX, e.clientY);
});


book.addEventListener("pointermove", e => {
  if (flipPointer !== e.pointerId || !flip) return;

  e.preventDefault();
  moveFlip(e.clientX, e.clientY);
});


function endFlipPointer(e) {
  fingerPointers.delete(e.pointerId);

  if (flipPointer !== e.pointerId) return;

  flipPointer = null;
  finishFlip(e.clientX, e.clientY);
}

book.addEventListener("pointerup", endFlipPointer);
book.addEventListener("pointercancel", endFlipPointer);


// =====================================
// PARMAKLA SAYFA KAYDIRMA
// =====================================

let swipeStart = null;

book.addEventListener("touchstart", e => {
  if (turning || zoom > 1.02 || e.touches.length !== 1) return;

  swipeStart = {
    x: e.touches[0].clientX,
    y: e.touches[0].clientY
  };
}, { passive: true });


book.addEventListener("touchend", e => {
  if (!swipeStart || turning || zoom > 1.02) return;

  const t = e.changedTouches[0];
  const dx = t.clientX - swipeStart.x;
  const dy = t.clientY - swipeStart.y;

  swipeStart = null;

  if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    turnButton(dx < 0 ? "next" : "prev");
  }
}, { passive: true });


book.addEventListener("touchcancel", () => {
  swipeStart = null;
});


// =====================================
// YAKINLAŞTIRMA
// =====================================

let pinchDistance = 0;
let pinchZoom = 1;

function resetZoom() {
  zoom = 1;
  panX = 0;
  panY = 0;
  book.style.transform = "none";
  book.classList.remove("is-zoomed");
}


book.addEventListener("touchstart", e => {
  if (e.touches.length !== 2) return;

  swipeStart = null;

  pinchDistance = Math.hypot(
    e.touches[0].clientX - e.touches[1].clientX,
    e.touches[0].clientY - e.touches[1].clientY
  );

  pinchZoom = zoom;
}, { passive: true });


book.addEventListener("touchmove", e => {
  if (e.touches.length !== 2 || turning) return;

  e.preventDefault();

  const d = Math.hypot(
    e.touches[0].clientX - e.touches[1].clientX,
    e.touches[0].clientY - e.touches[1].clientY
  );

  if (!pinchDistance) return;

  zoom = Math.max(1, Math.min(3, pinchZoom * d / pinchDistance));

  book.style.transform = `scale(${zoom})`;
  book.classList.toggle("is-zoomed", zoom > 1.02);
}, { passive: false });


book.addEventListener("touchend", e => {
  if (e.touches.length < 2) {
    pinchDistance = 0;
  }
});


// =====================================
// PENCERE BOYUTU
// =====================================

window.addEventListener("resize", async () => {
  if (!pdf || turning) return;

  resetZoom();
  await spread();
});

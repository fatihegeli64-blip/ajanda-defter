
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);

let pdf = null;
let current = 1;
let tool = "pen";
let strokes = {};
let active = null;
let undo = [];
let turning = false;

let zoom = 1;
let panX = 0;
let panY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let pinchBaseLeft = 0;
let pinchBaseTop = 0;
let pinchLocalX = 0;
let pinchLocalY = 0;

let lastX = 0;
let lastY = 0;
let touchStartX = 0;
let touchStartY = 0;
let touchStartTarget = null;
let gestureUsed = false;

const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));

const key = "ajanda-ink-v1";
const book = $("book");


// KAYIT SİSTEMİ

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(strokes));
  } catch (e) {
    alert("Notlar kaydedilemedi. Depolama alanını kontrol et.");
  }
}


// ÇİZİM ALANI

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

    s.points.slice(1).forEach(p => {
      o.x.lineTo(
        p.x * o.w,
        p.y * o.h
      );
    });

    o.x.stroke();
  });
}


// PDF SAYFALARINI RENDER ETME

async function render(i, n) {
  const visible = pdfC[i];

  if (n > pdf.numPages) {
    const blank = document.createElement("canvas");
    blank.width = 1;
    blank.height = 1;

    return {
      canvas: blank,
      page: n
    };
  }

  const p = await pdf.getPage(n);

  const w = visible.clientWidth;
  const h = visible.clientHeight;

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

  temp.width = Math.round(viewport.width);
  temp.height = Math.round(viewport.height);

  await p.render({
    canvasContext: temp.getContext("2d"),
    viewport
  }).promise;

  return {
    canvas: temp,
    page: n
  };
}


function showRendered(i, result) {
  const target = pdfC[i];

  target.width = result.canvas.width;
  target.height = result.canvas.height;

  target.getContext("2d").drawImage(
    result.canvas,
    0,
    0
  );

  drawInk(i, result.page);
}


async function spread() {
  const cover = current === 1;

  book.classList.toggle("cover", cover);
  pages[1].hidden = cover;

  if (cover) {
    const result = await render(0, current);

    showRendered(0, result);

    const c = pdfC[1];
    c.getContext("2d").clearRect(0, 0, c.width, c.height);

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

  $("spreadLabel").textContent = cover
    ? "1"
    : current + "–" + Math.min(current + 1, pdf.numPages);

  $("prevBtn").disabled = current <= 1;

  $("nextBtn").disabled = cover
    ? current >= pdf.numPages
    : current + 1 >= pdf.numPages;
}


// PDF AÇMA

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


// SAYFA ÇEVİRME

async function turnPage(direction) {
  if (!pdf || turning || zoom > 1.02 || active) return;

  const next = direction === "next"
    ? (current === 1 ? 2 : current + 2)
    : (current === 2 ? 1 : current - 2);

  if (next < 1 || next > pdf.numPages) return;

  turning = true;

  const className = direction === "next"
    ? "turn-next"
    : "turn-prev";

  book.classList.remove("turn-next", "turn-prev");

  void book.offsetWidth;

  book.classList.add(className);

  try {
    await new Promise(resolve => setTimeout(resolve, 550));

    current = next;

    await spread();

  } finally {
    book.classList.remove("turn-next", "turn-prev");
    turning = false;
  }
}


$("prevBtn").onclick = () => turnPage("prev");
$("nextBtn").onclick = () => turnPage("next");


// KALEM KOORDİNATLARI

function pt(e, c) {
  const r = c.getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
  };
}


// SADECE SMART PEN YAZAR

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
      points: [pt(e, c)]
    };

    if (!strokes[n]) {
      strokes[n] = [];
    }

    strokes[n].push(active);

    undo.push(n);

    drawInk(i, n);
  });


  c.addEventListener("pointermove", e => {
    if (!active || e.pointerType !== "pen") return;

    e.preventDefault();

    const events = e.getCoalescedEvents
      ? e.getCoalescedEvents()
      : [e];

    events.forEach(point => {
      active.points.push(pt(point, c));
    });

    drawInk(i, current + i);
  });


  const end = e => {
    if (e.pointerType !== "pen" || !active) return;

    save();

    active = null;
  };

  c.addEventListener("pointerup", end);
  c.addEventListener("pointercancel", end);
  c.addEventListener("lostpointercapture", end);
});


// KALEM VE SİLGİ SEÇİMİ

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


// GERİ AL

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


// SAYFAYI TEMİZLE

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
      drawInk(i, n);
    }
  }
};


// YAKINLAŞTIRMA VE SÜRÜKLEME

function updateZoom() {
  book.style.transform =
    `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;

  book.classList.toggle("is-zoomed", zoom > 1.02);
}


function resetZoom() {
  zoom = 1;
  panX = 0;
  panY = 0;

  updateZoom();
}


function clampPan() {
  const maxX = book.offsetWidth * (zoom - 1);
  const maxY = book.offsetHeight * (zoom - 1);

  panX = Math.max(-maxX, Math.min(0, panX));
  panY = Math.max(-maxY, Math.min(0, panY));
}


function distance(t) {
  const dx = t[0].clientX - t[1].clientX;
  const dy = t[0].clientY - t[1].clientY;

  return Math.sqrt(dx * dx + dy * dy);
}


function midpoint(t) {
  return {
    x: (t[0].clientX + t[1].clientX) / 2,
    y: (t[0].clientY + t[1].clientY) / 2
  };
}


// PARMAKLARIN BAŞLANGIÇ NOKTASI

book.addEventListener("touchstart", e => {

  if (e.touches.length === 2) {
    gestureUsed = true;

    const rect = book.getBoundingClientRect();
    const mid = midpoint(e.touches);

    pinchStartDistance = distance(e.touches);
    pinchStartZoom = zoom;

    // Sayfanın ekrandaki gerçek başlangıç konumu
    pinchBaseLeft = rect.left - panX;
    pinchBaseTop = rect.top - panY;

    // Parmakların sayfa üzerindeki koordinatı
    pinchLocalX = (mid.x - rect.left) / zoom;
    pinchLocalY = (mid.y - rect.top) / zoom;

  } else if (e.touches.length === 1) {

    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;

    lastX = touchStartX;
    lastY = touchStartY;

    touchStartTarget = e.target;
    gestureUsed = false;
  }

}, { passive: true });


// İKİ PARMAKLA YAKINLAŞTIRMA
// TEK PARMAKLA SÜRÜKLEME

book.addEventListener("touchmove", e => {

  if (e.touches.length === 2) {
    e.preventDefault();

    gestureUsed = true;

    const newDistance = distance(e.touches);
    const mid = midpoint(e.touches);

    const newZoom = Math.max(
      1,
      Math.min(3, pinchStartZoom * newDistance / pinchStartDistance)
    );

    zoom = newZoom;

    if (zoom <= 1.02) {
      zoom = 1;
      panX = 0;
      panY = 0;
    } else {
      // Parmakların altındaki nokta sabit kalır
      panX = mid.x - pinchBaseLeft - pinchLocalX * zoom;
      panY = mid.y - pinchBaseTop - pinchLocalY * zoom;

      clampPan();
    }

    updateZoom();

    return;
  }


  if (e.touches.length === 1 && zoom > 1.02) {
    e.preventDefault();

    gestureUsed = true;

    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;

    panX += x - lastX;
    panY += y - lastY;

    lastX = x;
    lastY = y;

    clampPan();

    updateZoom();
  }

}, { passive: false });


// TEK PARMAKLA SAYFA ÇEVİRME

book.addEventListener("touchend", e => {

  if (e.touches.length > 0) return;

  if (gestureUsed) {
    gestureUsed = false;
    return;
  }

  if (zoom > 1.02 || active || turning) return;

  // Butonların üzerinde yapılan dokunmalar sayfa çevirmesin
  if (
    touchStartTarget &&
    touchStartTarget.closest("button, input, label")
  ) {
    return;
  }

  if (!e.changedTouches.length) return;

  const endX = e.changedTouches[0].clientX;
  const endY = e.changedTouches[0].clientY;

  const dx = endX - touchStartX;
  const dy = endY - touchStartY;

  // Yatay hareket dikey hareketten belirgin büyük olmalı
  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    turnPage(dx < 0 ? "next" : "prev");
  }

}, { passive: true });


// EKRAN BOYUTU DEĞİŞİRSE

window.addEventListener("resize", async () => {
  if (!pdf) return;

  const oldZoom = zoom;

  resetZoom();

  await spread();

  if (oldZoom > 1.02) {
    resetZoom();
  }
});

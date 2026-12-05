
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

const pages = [...document.querySelectorAll(".page")];
const pdfC = pages.map(p => p.querySelector(".pdfPage"));
const inkC = pages.map(p => p.querySelector(".ink"));
const key = "ajanda-ink-v1";

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(strokes));
  } catch (e) {
    alert("Notlar kaydedilemedi. Depolama alanını kontrol et.");
  }
}

function canvasSize(c) {
  const r = c.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);

  c.width = Math.round(r.width * d);
  c.height = Math.round(r.height * d);

  const x = c.getContext("2d");
  x.setTransform(d, 0, 0, d, 0, 0);

  return { x, w: r.width, h: r.height };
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
      o.x.lineTo(p.x * o.w, p.y * o.h);
    });

    o.x.stroke();
  });
}

// Yeni sayfayı önce görünmeyen canvas üzerinde hazırla.
async function render(i, n) {
  const visible = pdfC[i];

  if (n > pdf.numPages) {
    const blank = document.createElement("canvas");
    blank.width = visible.width || 1;
    blank.height = visible.height || 1;
    return { canvas: blank, page: n };
  }

  const p = await pdf.getPage(n);
  const r = visible.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);

  const original = p.getViewport({ scale: 1 });

  const scale = Math.min(
    r.width / original.width,
    r.height / original.height
  );

  const viewport = p.getViewport({ scale: scale * d });

  const temp = document.createElement("canvas");
  temp.width = Math.round(viewport.width);
  temp.height = Math.round(viewport.height);

  await p.render({
    canvasContext: temp.getContext("2d"),
    viewport
  }).promise;

  return { canvas: temp, page: n };
}

// Hazır iki sayfayı birlikte görünür hâle getir.
function showRendered(i, result) {
  const target = pdfC[i];
  const context = target.getContext("2d");

  target.width = result.canvas.width;
  target.height = result.canvas.height;

  context.drawImage(result.canvas, 0, 0);

  drawInk(i, result.page);
}

async function spread() {
  const cover = current === 1;

  $("book").classList.toggle("cover", cover);
  pages[1].hidden = cover;

  if (cover) {
    const left = await render(0, current);
    showRendered(0, left);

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

async function open(f) {
  if (!f) return;

  try {
    pdf = await pdfjsLib.getDocument({
      data: await f.arrayBuffer()
    }).promise;

    current = 1;

    try {
      strokes = JSON.parse(localStorage.getItem(key) || "{}");
    } catch (e) {
      strokes = {};
    }

    $("welcome").hidden = true;
    $("reader").hidden = false;

    await spread();
  } catch (e) {
    alert("PDF açılamadı: " + e.message);
  }
}

$("pdfInput").onchange = e => open(e.target.files[0]);
$("welcomeInput").onchange = e => open(e.target.files[0]);

async function turnPage(direction) {
  if (!pdf || turning) return;

  const next = direction === "next"
    ? (current === 1 ? 2 : current + 2)
    : (current === 2 ? 1 : current - 2);

  if (next < 1 || next > pdf.numPages) return;

  turning = true;

  const book = $("book");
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
  } catch (e) {
    console.error("Sayfa çevrilemedi:", e);
  } finally {
    book.classList.remove(className);
    turning = false;
  }
}

$("prevBtn").onclick = () => turnPage("prev");
$("nextBtn").onclick = () => turnPage("next");

function pt(e, c) {
  const r = c.getBoundingClientRect();

  return {
    x: (e.clientX - r.left) / r.width,
    y: (e.clientY - r.top) / r.height
  };
}

inkC.forEach((c, i) => {
  c.onpointerdown = e => {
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

    if (!strokes[n]) strokes[n] = [];

    strokes[n].push(active);
    undo.push(n);

    drawInk(i, n);
  };

  c.onpointermove = e => {
    if (!active) return;

    active.points.push(pt(e, c));
    drawInk(i, current + i);
  };

  const end = () => {
    if (active) {
      save();
      active = null;
    }
  };

  c.onpointerup = end;
  c.onpointercancel = end;
});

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

  if (n !== undefined && strokes[n]?.length) {
    strokes[n].pop();
    save();

    const i = n - current;

    if (i >= 0 && i < 2 && !pages[i].hidden) {
      drawInk(i, n);
    }
  }
};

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

let sx = 0;

$("book").ontouchstart = e => {
  sx = e.changedTouches[0].clientX;
};

$("book").ontouchend = e => {
  const d = e.changedTouches[0].clientX - sx;

  if (Math.abs(d) > 65) {
    turnPage(d < 0 ? "next" : "prev");
  }
};

window.onresize = () => {
  if (pdf) spread();
};

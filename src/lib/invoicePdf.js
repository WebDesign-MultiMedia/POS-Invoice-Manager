// "Save PDF" and "Print" on the invoice page. iPhone printing always adds
// white margins the page can't remove, so the app draws the PDF itself,
// Christmas red to every edge. Save PDF makes one tall page; Print makes
// letter-size pages (8.5 x 11) that break between lines, and opens them
// ready to print. Each is drawn as:
//   - a Christmas-red background with snow,
//   - a band on top with the moon, Santa's sleigh and the snowy town with
//     Santa's truck (copied from the drawings on the page),
//   - the invoice card, captured like Save as Image (html2canvas),
// then hands that picture to jsPDF as a single page sized to fit it.

const RED = "#8e0f20";
const SCALE = 2; // canvas pixels per CSS pixel, for a sharp PDF
const SIDE = 56; // CSS px of red beside the invoice
const BAND = 190; // CSS px of the scene band above the invoice
const BOTTOM = 56; // CSS px of red below the invoice

// Small "random" numbers that come out the same every time.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// An inline <svg> from the page as a picture, ready to draw on a canvas.
// Pictures inside it (the logo on the truck) are swapped for data URLs
// first: a drawn SVG can't load anything from outside itself.
async function svgImage(svg) {
  if (!svg) return null;
  const copy = svg.cloneNode(true);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.removeAttribute("class");
  for (const img of copy.querySelectorAll("image")) {
    const href = img.getAttribute("href");
    if (href && !href.startsWith("data:")) {
      try {
        const blob = await (await fetch(href)).blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        img.setAttribute("href", dataUrl);
      } catch {
        img.remove();
      }
    }
  }
  const { width, height } = svg.viewBox.baseVal;
  copy.setAttribute("width", String(width * 4));
  copy.setAttribute("height", String(height * 4));
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ image, ratio: width / height });
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function drawSnow(ctx, w, h) {
  const rand = seeded(7);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < Math.round((w * h) / 9000); i++) {
    const r = (0.8 + rand() * 1.8) * SCALE;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const shapes = ["❅", "❆", "❄"];
  for (let i = 0; i < Math.round(h / (60 * SCALE)); i++) {
    ctx.globalAlpha = 0.55 + rand() * 0.4;
    ctx.font = `${Math.round((14 + rand() * 14) * SCALE)}px Arial, sans-serif`;
    ctx.fillText(shapes[i % 3], rand() * w, rand() * h);
  }
  ctx.globalAlpha = 1;
}

function drawMoon(ctx, cx, cy, r) {
  const glow = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.4);
  glow.addColorStop(0, "rgba(255,240,240,0.22)");
  glow.addColorStop(1, "rgba(255,240,240,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
  ctx.fill();
  const face = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, "#ffffff");
  face.addColorStop(0.45, "#f1efeb");
  face.addColorStop(1, "#dcd8d2");
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(190,184,176,0.38)";
  for (const [dx, dy, rx, ry] of [[-0.25, 0.3, 0.26, 0.13], [0.15, 0.45, 0.18, 0.09], [0.3, -0.25, 0.09, 0.06], [-0.55, -0.2, 0.08, 0.12]]) {
    ctx.beginPath();
    ctx.ellipse(cx + dx * r, cy + dy * r, rx * r, ry * r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The band above the invoice: the moon, the snowy town (its stretch
// repeated across), Santa's sleigh top right and his truck on the street.
async function drawScene(ctx, sky, w, band, side) {
  drawMoon(ctx, w / 2, band * 0.36, band * 0.3);

  const [tile, truck, sleigh] = await Promise.all([
    svgImage(sky?.querySelector(".xmas-town-tile")),
    svgImage(sky?.querySelector(".xmas-truck-art")),
    svgImage(sky?.querySelector(".xmas-sleigh svg")),
  ]);
  // The town along the bottom of the band, its stretch repeated across.
  const townH = band * 0.55;
  if (tile) {
    const tileW = townH * tile.ratio;
    for (let x = 0; x < w; x += tileW - 1) ctx.drawImage(tile.image, x, band - townH, tileW, townH);
  }
  // Santa's sleigh, top right, over the moon's sky.
  if (sleigh) {
    const sh = band * 0.42;
    ctx.drawImage(sleigh.image, w - sh * sleigh.ratio - side * 0.6, band * 0.04, sh * sleigh.ratio, sh);
  }
  // Santa's truck on the street, facing right (it's drawn facing left).
  if (truck) {
    const th = townH * (118 / 150);
    const tw = th * truck.ratio;
    ctx.save();
    ctx.translate(side * 0.6 + tw, band - townH * (20 / 150) - th);
    ctx.scale(-1, 1);
    ctx.drawImage(truck.image, 0, 0, tw, th);
    ctx.restore();
  }
}

// cardCanvas: the invoice card already captured (html2canvas, at SCALE).
// sky: the page's Christmas backdrop element (for the drawings).
// Returns the finished picture as a canvas.
export async function composeChristmasPage(cardCanvas, sky) {
  const side = SIDE * SCALE;
  const band = BAND * SCALE;
  const bottom = BOTTOM * SCALE;
  const w = cardCanvas.width + side * 2;
  const h = band + cardCanvas.height + bottom;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h);
  drawSnow(ctx, w, h);
  await drawScene(ctx, sky, w, band, side);

  ctx.drawImage(cardCanvas, side, band);
  return canvas;
}

// The finished picture as a one-page PDF (the page is exactly its size).
export async function savePdf(canvas, fileName) {
  const { jsPDF } = await import("jspdf");
  // 1 CSS px = 0.75 pt; the canvas is SCALE canvas pixels per CSS px.
  const wPt = (canvas.width / SCALE) * 0.75;
  const hPt = (canvas.height / SCALE) * 0.75;
  const pdf = new jsPDF({ unit: "pt", format: [wPt, hPt], orientation: wPt > hPt ? "landscape" : "portrait", compress: true });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, wPt, hPt);
  pdf.save(fileName);
}

// Where to end a printed page's piece of the invoice: the lowest spot
// between `min` and `limit` that cuts through nothing in `zones` ({ top,
// bottom } in CSS px; every line of text and picture, and with keep: true
// whole item rows and kept-together blocks). It tries, in order: cutting
// through nothing; then letting a kept block split between its lines (when
// it's taller than the room); then, only if a single line or picture is
// taller than the room, cutting at the limit.
export function pickCut(zones, min, limit) {
  const tryZones = (list) => {
    const spots = new Set([limit]);
    for (const z of list) {
      spots.add(Math.ceil(z.bottom));
      spots.add(Math.floor(z.top));
    }
    const ordered = [...spots].filter((y) => y > min && y <= limit).sort((a, b) => b - a);
    return ordered.find((y) => !list.some((z) => z.top < y - 0.5 && z.bottom > y + 0.5));
  };
  return tryZones(zones) ?? tryZones(zones.filter((z) => !z.keep)) ?? limit;
}

// Print: letter-size pages (816 x 1056 CSS px), Christmas red to every
// edge. Page 1 has the scene band on top; the invoice card is cut into
// pieces only in the gaps between lines, pictures and item rows (pickCut),
// so nothing is ever split across two pages.
// Returns the PDF, set to open the print window by itself where the PDF
// viewer allows it.
const PAGE_W = 816;
const PAGE_H = 1056;
const PAGE_PAD = 44; // CSS px of red above and below the card on each page
// One copy of the invoice onto the PDF's pages, starting on a new page.
// fit: shrink a card a bit taller than one page so it stays on one page
// (down to FIT_MIN of its size; anything longer breaks across pages).
// Returns how many pages it used.
const FIT_MIN = 0.6;
const FIT_BAND = 104; // CSS px of the scene band on a fitted page
const FIT_PAD = 14; // CSS px of red around the card on a fitted page
const FIT_MAX = 1.08; // never blow a short card up more than this
// The card is laid out this wide for Print ES + EN, so it fills the sheet.
export const DUPLEX_CARD_WIDTH = PAGE_W - 2 * FIT_PAD;
// How much a card is scaled to fill one fitted page.
export function fitScale(cardW, cardH) {
  return Math.min(FIT_MAX, (PAGE_W - 2 * FIT_PAD) / cardW, (PAGE_H - FIT_BAND - FIT_PAD) / cardH);
}
async function addCopy(pdf, { cardCanvas, zones }, sky, { firstPage, fit = false }) {
  const cardW = cardCanvas.width / SCALE;
  const cardH = cardCanvas.height / SCALE;
  const newPage = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W * SCALE;
    canvas.height = PAGE_H * SCALE;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawSnow(ctx, canvas.width, canvas.height);
    return { canvas, ctx };
  };
  const finishPage = (canvas, index) => {
    if (!(firstPage && index === 0)) pdf.addPage("letter", "portrait");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 612, 792);
  };

  // Fitted (Print ES + EN): a slimmer scene band and thin red edges, and
  // the card as big as the sheet allows (filling its width when it can).
  const scale = fitScale(cardW, cardH);
  if (fit && scale >= FIT_MIN) {
    const { canvas, ctx } = await newPage();
    const w = cardW * scale;
    const h = cardH * scale;
    const side = (PAGE_W - w) / 2;
    const top = FIT_BAND + Math.max(0, (PAGE_H - FIT_BAND - FIT_PAD - h) / 2);
    await drawScene(ctx, sky, canvas.width, FIT_BAND * SCALE, Math.max(side, FIT_PAD) * SCALE);
    ctx.drawImage(cardCanvas, side * SCALE, top * SCALE, w * SCALE, h * SCALE);
    finishPage(canvas, 0);
    return 1;
  }

  const side = Math.max(0, (PAGE_W - cardW) / 2);
  let start = 0;
  let page = 0;
  while (start < cardH - 1) {
    const top = page === 0 ? BAND : PAGE_PAD;
    const room = PAGE_H - top - PAGE_PAD;
    let end = Math.min(cardH, start + room);
    if (end < cardH) end = pickCut(zones, start + 1, start + room);
    const { canvas, ctx } = await newPage();
    if (page === 0) await drawScene(ctx, sky, canvas.width, BAND * SCALE, side * SCALE);
    const sliceH = (end - start) * SCALE;
    ctx.drawImage(cardCanvas, 0, start * SCALE, cardCanvas.width, sliceH, side * SCALE, top * SCALE, cardCanvas.width, sliceH);
    finishPage(canvas, page);
    start = end;
    page += 1;
  }
  return page;
}

export async function buildPrintPdf(cardCanvas, sky, zones) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait", compress: true });
  await addCopy(pdf, { cardCanvas, zones }, sky, { firstPage: true });
  pdf.autoPrint();
  return pdf;
}

// Print ES + EN: the invoice in Spanish, then in English, for printing on
// both sides of one sheet (front Spanish, back English). Each copy is
// fitted to one page when it can be.
export async function buildDuplexPdf(copies, sky) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait", compress: true });
  let pages = 0;
  for (const copy of copies) pages += await addCopy(pdf, copy, sky, { firstPage: pages === 0, fit: true });
  pdf.autoPrint();
  return pdf;
}

// Pages a card of `cardH` CSS px fits on with Print ES + EN's fitting: 1
// when it can be shrunk to one page, else null (it breaks across pages).
export function fitsOnePage(cardH, cardW = DUPLEX_CARD_WIDTH) {
  return fitScale(cardW, cardH) >= FIT_MIN;
}

export const PDF_SCALE = SCALE;

// "Save PDF" on the invoice page: one tall PDF page with the Christmas look
// red to every edge. iPhone printing always adds white margins the page
// can't remove, so the app draws the PDF itself instead:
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

export const PDF_SCALE = SCALE;

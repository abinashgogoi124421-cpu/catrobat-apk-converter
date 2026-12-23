// Optional helper: regenerates the PWA icons in ../icons using only Bun.
// Usage: bun scripts/generate-icons.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "icons");
mkdirSync(outDir, { recursive: true });

/* ---------- tiny PNG encoder ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/* ---------- vector-ish drawing (normalized coords 0..1) ---------- */
function inRoundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  const dx = x - cx, dy = y - cy;
  if (dx * dx + dy * dy > r * r) return false;
  return true;
}
function inCircle(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function inEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}
function inTriangle(x, y, ax, ay, bx, by, cx, cy) {
  const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
  const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
  const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

const PURPLE = [109, 40, 217];   // #6d28d9
const INDIGO = [79, 70, 229];    // #4f46e5
const WHITE = [255, 255, 255];
const DARK = [49, 22, 110];
const PINK = [244, 114, 182];

// Returns [r,g,b,a] for a point in 0..1 space.
// mode: "rounded" (transparent corners, for "any" icons) or "full" (opaque, for maskable / apple)
function sample(x, y, mode, scale) {
  // scale = logo scale (1 = normal, 0.78 = maskable safe zone)
  const s = scale;
  const px = 0.5 + (x - 0.5) / s;
  const py = 0.5 + (y - 0.5) / s;

  if (mode === "rounded" && !inRoundRect(x, y, 0.225)) return null;

  // background gradient
  const t = Math.min(1, Math.max(0, (x + y) / 2));
  let col = [mix(PURPLE[0], INDIGO[0], t), mix(PURPLE[1], INDIGO[1], t), mix(PURPLE[2], INDIGO[2], t)];
  let alpha = 1;

  // soft glow
  if (inCircle(x, y, 0.28, 0.22, 0.42)) {
    const d = Math.hypot(x - 0.28, y - 0.22) / 0.42;
    const g = (1 - d) * 0.18;
    col = [mix(col[0], 255, g), mix(col[1], 255, g), mix(col[2], 255, g)];
  }

  if (px < -0.05 || px > 1.05 || py < -0.05 || py > 1.05) return [...col, alpha];

  // ---- cat ears ----
  const earL = inTriangle(px, py, 0.235, 0.455, 0.285, 0.165, 0.475, 0.315) || inCircle(px, py, 0.285, 0.165, 0.03);
  const earR = inTriangle(px, py, 0.765, 0.455, 0.715, 0.165, 0.525, 0.315) || inCircle(px, py, 0.715, 0.165, 0.03);
  if (earL || earR) {
    col = WHITE;
    // inner ear
    const inL = inTriangle(px, py, 0.290, 0.405, 0.305, 0.255, 0.400, 0.330);
    const inR = inTriangle(px, py, 0.710, 0.405, 0.695, 0.255, 0.600, 0.330);
    if (inL || inR) col = PINK;
  }

  // ---- cat head ----
  if (inEllipse(px, py, 0.5, 0.56, 0.295, 0.255) || inCircle(px, py, 0.5, 0.56, 0.255)) {
    col = WHITE;
  }

  // ---- eyes ----
  if (inEllipse(px, py, 0.405, 0.545, 0.045, 0.062) || inEllipse(px, py, 0.595, 0.545, 0.045, 0.062)) {
    col = DARK;
  }
  // eye highlights
  if (inCircle(px, py, 0.418, 0.528, 0.016) || inCircle(px, py, 0.608, 0.528, 0.016)) {
    col = WHITE;
  }

  // ---- nose + mouth ----
  if (inTriangle(px, py, 0.470, 0.625, 0.530, 0.625, 0.5, 0.665) || inCircle(px, py, 0.5, 0.652, 0.022)) {
    col = PINK;
  }
  // little smile (two arcs approximated by small circles ring)
  const mouthL = Math.hypot(px - 0.462, py - 0.672) <= 0.040 && Math.hypot(px - 0.462, py - 0.672) >= 0.026 && py >= 0.672;
  const mouthR = Math.hypot(px - 0.538, py - 0.672) <= 0.040 && Math.hypot(px - 0.538, py - 0.672) >= 0.026 && py >= 0.672;
  if (mouthL || mouthR) col = DARK;

  // ---- whiskers ----
  const w1 = Math.hypot(px - 0.245, py - 0.640) <= 0.012 || Math.hypot(px - 0.245, py - 0.690) <= 0.012;
  const w2 = Math.hypot(px - 0.755, py - 0.640) <= 0.012 || Math.hypot(px - 0.755, py - 0.690) <= 0.012;
  if (w1 || w2) col = WHITE;

  // ---- Android-style "APK" arrow badge at bottom right? keep clean ----
  return [...col, alpha];
}

function render(size, mode, scale) {
  const SS = 3; // supersampling
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const nx = (x + (sx + 0.5) / SS) / size;
          const ny = (y + (sy + 0.5) / SS) / size;
          const c = sample(nx, ny, mode, scale);
          if (c) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
        }
      }
      const n = SS * SS;
      const i = (y * size + x) * 4;
      if (a > 0) {
        buf[i] = Math.round(r / a);
        buf[i + 1] = Math.round(g / a);
        buf[i + 2] = Math.round(b / a);
        buf[i + 3] = Math.round((a / n) * 255);
      }
    }
  }
  return encodePng(size, size, buf);
}

writeFileSync(join(outDir, "icon-192.png"), render(192, "rounded", 1));
writeFileSync(join(outDir, "icon-512.png"), render(512, "rounded", 1));
writeFileSync(join(outDir, "icon-maskable-192.png"), render(192, "full", 0.8));
writeFileSync(join(outDir, "icon-maskable-512.png"), render(512, "full", 0.8));
writeFileSync(join(outDir, "apple-touch-icon.png"), render(180, "full", 0.86));

console.log("Icons written to", outDir);

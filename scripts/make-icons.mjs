// Renders the Tempo app icon to PNG with no third-party dependencies.
// Run: npm run icons
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const OUT = join(process.cwd(), "public", "icons");
mkdirSync(OUT, { recursive: true });

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a, b, t) => a + (b - a) * t;

function roundedRectSdf(x, y, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(x - cx) - halfW + radius;
  const dy = Math.abs(y - cy) - halfH + radius;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - radius;
}

const DOTS = [
  [0.36, 0.47], [0.5, 0.47], [0.64, 0.47],
  [0.36, 0.58], [0.5, 0.58], [0.64, 0.58],
  [0.36, 0.69], [0.5, 0.69], [0.64, 0.69],
];

function drawIcon(size, { markScale = 1, rounded = true } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const mark = markScale;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = (x + (sx + 0.5) / samples) / size;
          const py = (y + (sy + 0.5) / samples) / size;

          // Soft grey background.
          const t = clamp(py);
          let cr = mix(0xec, 0xd3, t);
          let cg = mix(0xee, 0xd7, t);
          let cb = mix(0xf1, 0xdd, t);
          let ca = 255;

          if (rounded) {
            const sdf = roundedRectSdf(px, py, 0.5, 0.5, 0.5, 0.5, 0.22);
            if (sdf > 0) ca = 0;
          }

          // Calendar artwork, scaled around the center for maskable icons.
          const u = 0.5 + (px - 0.5) / mark;
          const v = 0.5 + (py - 0.5) / mark;

          const page = roundedRectSdf(u, v, 0.5, 0.53, 0.3, 0.285, 0.075);
          if (page < 0) {
            // White page with a forest-green header band.
            if (v < 0.375) {
              cr = 0x1f;
              cg = 0x7a;
              cb = 0x55;
            } else {
              cr = 0xff;
              cg = 0xff;
              cb = 0xff;
              for (const [dx, dy] of DOTS) {
                if (Math.hypot(u - dx, v - dy) < 0.034) {
                  cr = 0x6b;
                  cg = 0x74;
                  cb = 0x80;
                  break;
                }
              }
            }
          }

          // Two binder rings over the top of the page.
          if (
            roundedRectSdf(u, v, 0.375, 0.225, 0.026, 0.075, 0.026) < 0 ||
            roundedRectSdf(u, v, 0.625, 0.225, 0.026, 0.075, 0.026) < 0
          ) {
            cr = 0x3d;
            cg = 0x46;
            cb = 0x52;
          }

          r += cr * (ca / 255);
          g += cg * (ca / 255);
          b += cb * (ca / 255);
          a += ca;
        }
      }
      const count = samples * samples;
      const index = (y * size + x) * 4;
      rgba[index] = Math.round(r / count);
      rgba[index + 1] = Math.round(g / count);
      rgba[index + 2] = Math.round(b / count);
      rgba[index + 3] = Math.round(a / count);
    }
  }
  return encodePng(size, rgba);
}

const outputs = [
  ["icon-512.png", 512, { markScale: 1, rounded: false }],
  ["icon-maskable-512.png", 512, { markScale: 0.86, rounded: false }],
  ["icon-192.png", 192, { markScale: 1, rounded: false }],
  ["apple-touch-icon.png", 180, { markScale: 1, rounded: false }],
  ["favicon-32.png", 32, { markScale: 1, rounded: true }],
];

for (const [name, size, options] of outputs) {
  writeFileSync(join(OUT, name), drawIcon(size, options));
  console.log(`Wrote ${name} (${size}px)`);
}

console.log("Icons ready in", dirname(join(OUT, "icon-512.png")));

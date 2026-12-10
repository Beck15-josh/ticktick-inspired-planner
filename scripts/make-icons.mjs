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

function segmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function drawIcon(size, { markScale = 1, rounded = true } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const mark = markScale;
  // Check mark in a 0..1 space, centered around 0.5.
  const p1 = { x: 0.5 + (0.27 - 0.5) * mark, y: 0.5 + (0.52 - 0.5) * mark };
  const p2 = { x: 0.5 + (0.44 - 0.5) * mark, y: 0.5 + (0.69 - 0.5) * mark };
  const p3 = { x: 0.5 + (0.74 - 0.5) * mark, y: 0.5 + (0.35 - 0.5) * mark };
  const strokeHalf = 0.056 * mark;
  const dot = { x: 0.5 + (0.735 - 0.5) * mark, y: 0.5 + (0.245 - 0.5) * mark, r: 0.028 * mark };
  const ring = { x: dot.x, y: dot.y, r: 0.075 * mark };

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

          // Background gradient.
          const t = clamp((px * 0.6 + py * 0.7));
          let cr = mix(0x16 / 255, 0x08 / 255, t) * 255;
          let cg = mix(0x38 / 255, 0x16 / 255, t) * 255;
          let cb = mix(0x2a / 255, 0x11 / 255, t) * 255;
          let ca = 255;

          if (rounded) {
            const sdf = roundedRectSdf(px, py, 0.5, 0.5, 0.5, 0.5, 0.22);
            if (sdf > 0) ca = 0;
          }

          // Soft rings behind the mark.
          const distToDot = Math.hypot(px - dot.x, py - dot.y);
          if (Math.abs(distToDot - ring.r) < 0.006 * mark) {
            const ringAlpha = 0.22 * mark;
            cr = mix(cr, 0x7f, ringAlpha);
            cg = mix(cg, 0xe3, ringAlpha);
            cb = mix(cb, 0xb0, ringAlpha);
          }

          const checkDist = Math.min(
            segmentDistance(px, py, p1.x, p1.y, p2.x, p2.y),
            segmentDistance(px, py, p2.x, p2.y, p3.x, p3.y),
          );
          if (checkDist < strokeHalf) {
            const edge = clamp((strokeHalf - checkDist) * size * 0.6);
            const alpha = edge;
            cr = mix(cr, 0xf4, alpha);
            cg = mix(cg, 0xf0, alpha);
            cb = mix(cb, 0xe4, alpha);
          }

          if (distToDot < dot.r) {
            const edge = clamp((dot.r - distToDot) * size * 0.8);
            cr = mix(cr, 0x7f, edge);
            cg = mix(cg, 0xe3, edge);
            cb = mix(cb, 0xb0, edge);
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

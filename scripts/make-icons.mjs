// Draws the app icons (a rhythm of bars) without any image dependency.
import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const BG = [11, 11, 15];
const ACCENT = [139, 92, 246];
const BARS = [0.34, 0.62, 1, 0.5, 0.74];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, scale) {
  const span = size * scale;
  const width = span / (BARS.length * 2 - 1);
  const radius = width / 2;
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = BARS.some((h, i) => {
        const cx = (size - span) / 2 + i * 2 * width + radius;
        const half = Math.max((span * h) / 2 - radius, 0);
        const dy = Math.max(Math.abs(y + 0.5 - size / 2) - half, 0);
        return Math.hypot(x + 0.5 - cx, dy) <= radius;
      });
      rows.set(inside ? ACCENT : BG, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("public/icons", { recursive: true });
for (const [name, size, scale] of [
  ["icon-192", 192, 0.62],
  ["icon-512", 512, 0.62],
  ["icon-maskable-512", 512, 0.5],
  ["apple-touch-icon", 180, 0.62],
]) {
  writeFileSync(`public/icons/${name}.png`, png(size, scale));
}

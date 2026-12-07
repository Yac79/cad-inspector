/**
 * Minimal PNG decoder for test screenshots (8-bit RGB/RGBA, non-interlaced).
 * No third-party dependency is available in this project.
 */
import zlib from "node:zlib";

export function decodePng(buffer) {
  if (buffer.length < 24 || buffer.readUInt32BE(0) !== 0x89504e47) throw new Error("Not a PNG");
  let pos = 8, width = 0, height = 0, depth = 0, color = 0, interlace = 0;
  const idat = [];
  while (pos + 12 <= buffer.length) {
    const len = buffer.readUInt32BE(pos);
    const type = buffer.toString("ascii", pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      color = data[9];
      interlace = data[12];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
  }
  if (depth !== 8 || interlace !== 0 || (color !== 6 && color !== 2)) {
    throw new Error(`Unsupported PNG depth=${depth} color=${color} interlace=${interlace}`);
  }
  const bpp = color === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const data = Buffer.alloc(stride * height);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const row = raw.subarray(src, src + stride);
    src += stride;
    const cur = data.subarray(y * stride, (y + 1) * stride);
    const prev = y ? data.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`Unsupported PNG filter ${filter}`);
      cur[x] = v & 255;
    }
  }
  return { width, height, color, data };
}

export function imageStats(buffer) {
  const { width, height, color, data } = decodePng(buffer);
  const bpp = color === 6 ? 4 : 3;
  const count = width * height;
  let sum = 0, lit = 0;
  for (let i = 0; i < count; i++) {
    const o = i * bpp;
    const luma = 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
    sum += luma;
    if (luma > 60) lit++;
  }
  return { width, height, meanLuma: sum / count, lit, litFraction: lit / count };
}

export function imageDiff(aBuffer, bBuffer) {
  const a = decodePng(aBuffer), b = decodePng(bBuffer);
  if (a.width !== b.width || a.height !== b.height) throw new Error("Screenshot size mismatch");
  const ab = a.color === 6 ? 4 : 3, bb = b.color === 6 ? 4 : 3;
  const count = a.width * a.height;
  let sum = 0, changed = 0, max = 0;
  for (let i = 0; i < count; i++) {
    const ao = i * ab, bo = i * bb;
    const d = (Math.abs(a.data[ao] - b.data[bo]) +
      Math.abs(a.data[ao + 1] - b.data[bo + 1]) +
      Math.abs(a.data[ao + 2] - b.data[bo + 2])) / 3;
    sum += d;
    if (d > 16) changed++;
    if (d > max) max = d;
  }
  return { meanDiff: sum / count, changedFraction: changed / count, maxDiff: max };
}

// Find a pixel that was bright model in the baseline and is dark background
// after clipping. Useful to click a region that must be ignored by picking.
export function imageHiddenPoint(aBuffer, bBuffer, { bright = 70, dark = 45 } = {}) {
  const a = decodePng(aBuffer), b = decodePng(bBuffer);
  if (a.width !== b.width || a.height !== b.height) throw new Error("Screenshot size mismatch");
  const ab = a.color === 6 ? 4 : 3, bb = b.color === 6 ? 4 : 3;
  let best = null;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = y * a.width + x, ao = i * ab, bo = i * bb;
      const la = 0.2126 * a.data[ao] + 0.7152 * a.data[ao + 1] + 0.0722 * a.data[ao + 2];
      if (la < bright) continue;
      const lb = 0.2126 * b.data[bo] + 0.7152 * b.data[bo + 1] + 0.0722 * b.data[bo + 2];
      if (lb > dark) continue;
      const score = la - lb;
      if (!best || score > best.score) best = { x, y, score, baseLuma: la, clipLuma: lb };
    }
  }
  return best;
}

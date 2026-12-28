// Supersampled flat view using the same renderer and solids as the first-person layers.
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib'),
  { createHash } = require('node:crypto');
const mesa = require('./kit/mesa.cjs');
const here = (...f) => path.resolve(__dirname, ...f);
const read = (f) => fs.readFileSync(here(f), 'utf8');
const W = 640,
  H = 320,
  SS = 2;
const html = read('kit/bake.html')
  .replace(/W\s*=\s*768,\s*H\s*=\s*488/, 'W=' + W * SS + ',H=' + H * SS)
  .replace('/ 4. - mid', '/ ' + SS + '. - mid')
  .replace('SMALL = .00012, HIT = .00006', 'SMALL = .00032, HIT = .00012');
const root = here('out', 'inspection');
const key = (shader, o) =>
  createHash('sha256').update(shader).update(html).update(resolve.toString()).update(JSON.stringify(o)).digest('hex');
const file = (shader, o) => path.join(root, key(shader, o) + '.gz');
async function bake({ id, shader, poses }) {
  fs.mkdirSync(root, { recursive: true });
  const missing = poses.filter((o) => !fs.existsSync(file(shader, o)));
  if (!missing.length) return;
  let i = 0;
  for await (const frame of mesa(html, shader, missing)) {
    const o = missing[i++],
      raw = resolve(frame);
    const tmp = file(shader, o) + '.' + process.pid;
    fs.writeFileSync(tmp, zlib.gzipSync(Buffer.from(raw.buffer), { level: 1 }));
    fs.renameSync(tmp, file(shader, o));
    console.log('Sampled', id, o.label);
  }
  if (i !== missing.length) throw Error('Incomplete view set');
}
const K = 0,
  A = 1,
  Z = 2,
  NX = 3,
  NY = 4,
  NZ = 5,
  AO = 6,
  SH = 7,
  PT = 8,
  STRIDE = 9;
function resolve({ a, b, e }) {
  const out = new Float32Array(W * H * STRIDE),
    weights = new Uint8Array(16),
    drawn = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * STRIDE;
      weights.fill(0);
      drawn.length = 0;
      let best = 0;
      for (let v = 0; v < SS; v++)
        for (let u = 0; u < SS; u++) {
          const i = 4 * (((H - y) * SS - 1 - v) * W * SS + x * SS + u);
          if (a[i + 3] === 0) continue;
          const k = Math.round(a[i + 1] * 16) - 1;
          drawn.push(i);
          if (++weights[k] > weights[best]) best = k;
        }
      if (!drawn.length) continue;
      let d = 0,
        nx = 0,
        ny = 0,
        nz = 0,
        ao = 0,
        sh = 0,
        paint = 0;
      for (const i of drawn)
        if (Math.round(a[i + 1] * 16) - 1 === best) {
          const u = b[i + 1],
            v = b[i + 2];
          d += b[i + 3];
          nx += u;
          ny += v;
          nz -= Math.sqrt(Math.max(0, 1 - u * u - v * v));
          ao += e[i];
          sh += e[i + 1];
          paint += e[i + 3];
        }
      const n = weights[best],
        norm = Math.hypot(nx, ny, nz) || 1;
      out[j + K] = best;
      out[j + A] = drawn.length / (SS * SS);
      out[j + Z] = d / n;
      out[j + NX] = nx / norm;
      out[j + NY] = ny / norm;
      out[j + NZ] = nz / norm;
      out[j + AO] = ao / n;
      out[j + SH] = sh / n;
      out[j + PT] = paint / n;
    }
  return out;
}
const sat = (x) => Math.min(1, Math.max(0, x));
const dot = (p, i, x, y, z) => p[i + NX] * x + p[i + NY] * y + p[i + NZ] * z;
const keyLight = (p, i) => dot(p, i, -0.504, 0.745, -0.424);
function finish(p, o) {
  const levels = new Uint8Array(W * H),
    stops = [
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ];
  const liftByMaterial = [1, 0.12, 0, 0, -0.32, 0, 0, 0, 0.78, 0];
  let left = W,
    right = 0,
    top = H,
    bottom = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * STRIDE;
      if (!p[i + A]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (!left || !top || right >= W - 1 || bottom >= H - 1 || left >= right) throw Error('Check framing of ' + o.label);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const i = (y * W + x) * STRIDE;
      if (!p[i + A]) continue;
      const k = p[i + K],
        nx = p[i + NX],
        ny = p[i + NY],
        nz = p[i + NZ],
        z = p[i + Z];
      const l = keyLight(p, i),
        ao = p[i + AO],
        shadow = p[i + SH],
        copper = k === 8,
        hot = k === 2 || k === 3 || (k === 6 && !o.burnt) || k === 9;
      let edge = 0,
        cut = 0;
      for (const [u, v] of stops) {
        const j = i + (v * W + u) * STRIDE;
        if (!p[j + A]) continue;
        const dz = p[j + Z] - z,
          side = -u * 0.51 - v * 0.74;
        const disjoint = Math.abs(dz) > Math.min(0.008, 0.0026 + 1 / (o.ortho * (0.16 - nz)));
        if (disjoint) {
          if (dz < 0) cut = Math.max(cut, 1.55 + 1.15 * side);
          else edge = Math.max(edge, 0.42 + 2.3 * side);
          continue;
        }
        const bend = dot(p, j, nx, ny, nz);
        if (bend < 0.965) {
          const convex = (nx - p[j + NX]) * (-u / o.ortho) + (ny - p[j + NY]) * (v / o.ortho) - (nz - p[j + NZ]) * dz;
          const sharp = sat((1 - bend) * 3);
          if (convex > 0 && l >= keyLight(p, j)) edge = Math.max(edge, sharp * (1.2 + 0.9 * l));
          else if (convex < 0 && l <= keyLight(p, j)) cut = Math.max(cut, 1.35 * sharp);
        }
        if (k !== p[j + K] && p[j + K] === 8) cut = Math.max(cut, 0.85);
      }
      // The key above left, a cool edge on the opposite shoulder and two narrow softbox reflections.
      const u = (x - W * 0.5) / W,
        v = (y - H * 0.5) / H;
      const gloss = sat(dot(p, i, -0.297, 0.444, -0.845)) ** (copper ? 32 : k === 4 ? 18 : 44);
      const rim = sat(dot(p, i, 0.92, 0.28, 0.27)) ** 3;
      const strip = sat(1 - Math.abs(ny - 0.27 + 0.2 * u + 0.1 * v) * 9) ** 2;
      // Keep planar faces in whole steps. Separate the upper and lower
      // facets by inclination, leaving the narrow reflections to the metal.
      const metal = k === 0 || k === 1 || copper;
      const plane = ny > 0.15 ? 0.42 : ny < -0.15 ? -0.47 : 0;
      const lift = 1.76 + liftByMaterial[k];
      const bounce = sat(dot(p, i, 0.74, -0.17, -0.65)) ** 4;
      let tone =
        lift +
        sat(l) * (2.6 + 1.12 * shadow) +
        0.72 * Math.min(l, 0) +
        plane +
        (metal ? 1.95 * gloss + 2.1 * strip : 0.55 * gloss) * shadow +
        (metal ? 2.8 : 1.3) * rim +
        0.84 * bounce -
        (1 - shadow) * 1.17 -
        (1 - ao) * 2.65 -
        p[i + PT] * 5;
      if (hot) tone = k === 6 ? 6.7 : 4.6 + 1.15 * l + 0.65 * ny - 1.3 * (1 - ao);
      tone += edge - cut;
      levels[y * W + x] = Math.round(14 * sat(tone / 7));
    }
  return { levels, left, right, top, bottom };
}
function png(pixels, W = 640, H = 320) {
  const word = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n);
    return b;
  };
  const chunk = (name, bytes = Buffer.alloc(0)) => {
    const data = Buffer.concat([Buffer.from(name), bytes]);
    return Buffer.concat([word(bytes.length), data, word(zlib.crc32(data))]);
  };
  const rows = Buffer.alloc(H * (W * 4 + 1));
  for (let y = 0; y < H; y++) pixels.copy(rows, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(W), word(H), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND'),
  ]);
}
function sample({ shader, poses }, i) {
  const o = poses[i];
  const p = zlib.gunzipSync(fs.readFileSync(file(shader, o)));
  const field = new Float32Array(p.buffer, p.byteOffset, p.length / 4);
  return { o, field, ...finish(field, o) };
}
module.exports = { bake, sample, W, H, K, A, Z, NX, NY, NZ, AO, SH, PT, STRIDE, png };

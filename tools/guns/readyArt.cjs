// The mission's ready cels at twice the native pitch. Paint the solids once, before
// the kit casts the muzzle light. The hand, lens, charge map and poses stay separate.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const sharp = require('sharp');
const view = require('./kit/view.js'),
  { READY } = require('./kit/poses.js');
const handLight = require('./handLight.cjs'),
  finishLight = require('./finishLight.cjs');
const W = 384,
  H = 232;
// Run the same classic scripts as the workbench, with its lens measured in half pixels.
// The recoil profile still uses the original view.seen in native coordinates.
const kit = vm.createContext({ ...view, ...view.raster(2) });
for (const id of ['finish', 'skin', 'kit', 'stack', 'live']) {
  const file = path.join(__dirname, 'page/src', id + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), kit, { filename: file });
}
const { blank, join, stack, lit, skinned, maker, carmineProfile } = vm.runInContext(
  '({blank,join,stack,lit,skinned,maker,carmineProfile})',
  kit,
);
function unpack(rows) {
  const p = blank(W * H);
  if (rows.length !== W * H) throw Error('Bad ready camera');
  rows.forEach((v, i) => {
    if (v && v[2]) {
      p.k[i] = v[0];
      p.s[i] = Math.round(v[1] * 2);
      p.z[i] = v[2];
      p.l[i] = Math.round(v[3] * 15) | (Math.round(v[4] * 15) << 4);
    }
  });
  return p;
}
function render(id, dir, base, model) {
  const read = (s) => JSON.parse(fs.readFileSync(path.join(dir, id + '.' + s + '.json'), 'utf8'));
  const surfaces = read('raw'),
    keys = [base, 'mag basic'];
  const parts = keys.map((k) => unpack(surfaces[k]));
  const gun = join(parts, W);
  handLight(
    gun,
    parts,
    keys.map((k) => read(k + '.surface')),
    id,
  );
  const at = view.stand(model.ready || READY),
    foundry = maker(id);
  const paint = stack(gun, null, null, skinned(0, 0, foundry), at, W, H);
  finishLight(paint, gun, id);
  const emitter = foundry === 'Saturnian' ? 'jade' : foundry === 'Crimson';
  const blue = id === 'oracle' || id === 'undertow';
  const source = at.T.map((n, i) => n + (emitter || blue ? at.R[i][2] * model.tips.Basic : [-0.03, 0.05, 0.95][i]));
  const light = lit(paint, gun, null, source, 'fire', W, H, emitter, blue);
  return { paint, light };
}
module.exports = { render, bake };

// Keep fitting boundaries and live segments registered to the seven authored hands.
// Native coverage is binding at every hand, optic and charge texel. At a free edge
// resolve the outline from the same solid, clipped to that exposure's tile.
function exposure(g, layer, tick, native, stride, art, wrist) {
  const tile = (part) => (tick === -1 ? part?.held : part?.shot[0][tick]);
  const [id, left, top] = tile(layer),
    [u, v, w, h] = g.at[id];
  const guard = new Uint8Array(w * h);
  for (const part of [layer.optic, ...layer.hands]) {
    const mask = tile(part);
    if (!mask) continue;
    const [t, X, Y] = mask,
      [U, V, A, B] = g.at[t];
    for (let y = Math.max(top, Y); y < Math.min(Y + B, top + h); y++)
      for (let x = Math.max(X, left); x < Math.min(X + A, left + w); x++) {
        if (native[4 * ((y - Y + V) * stride + U + x - X) + 3]) guard[(y - top) * w + x - left] = 1;
      }
  }
  const strip = layer.fluid?.[0][layer.turns ? tick + 1 : 0] || [];
  for (let i = 0; i < strip.length; i += 3) {
    const p = strip[i],
      x = (p % 192) - left,
      y = Math.floor(p / 192) - top;
    if (x >= 0 && x < w && y >= 0 && y < h) guard[y * w + x] = 2;
  }
  const fire = tick < 0 ? 0 : Math.max(0, 1 - layer.ms.slice(0, tick).reduce((a, b) => a + b, 0) / 74);
  const arc = wrist?.arcs[0][tick];
  const rgba = Buffer.alloc(16 * w * h);
  for (let y = 0; y < h * 2; y++)
    for (let x = 0; x < w * 2; x++) {
      const pi = (y >> 1) * w + (x >> 1),
        src = 4 * ((v + (y >> 1)) * stride + u + (x >> 1)),
        dst = 4 * (y * w * 2 + x);
      const covered = guard[pi] || guard[pi - w] || guard[pi + w] || guard[pi - 1] || guard[pi + 1];
      let X = 2 * left + x,
        Y = 2 * top + y;
      if (arc) {
        // The frame takes the exact wrist transform which drew this hand and its optic.
        const { a, b, x: tx, y: ty, from } = arc,
          det = a * a + b * b,
          dx = X - 0.5 - 2 * tx,
          dy = Y - 0.5 - 2 * ty;
        X = Math.round(0.5 + 2 * from[0] + (a * dx + b * dy) / det);
        Y = Math.round(0.5 + 2 * from[1] + (a * dy - b * dx) / det);
      }
      const i = 4 * (Y * W + X),
        has = X >= 0 && X < W && Y >= 0 && Y < H && art.paint[i + 3],
        alpha = native[src + 3];
      if (guard[pi] === 2 || (covered && !alpha) || (!has && covered) || (alpha && alpha !== 255)) {
        native.copy(rgba, dst, src, src + 4);
        continue;
      }
      if (!has) continue;
      for (let k = 0; k < 3; k++) rgba[dst + k] = Math.round(art.paint[i + k] * (1 - fire) + art.light[i + k] * fire);
      rgba[dst + 3] = art.paint[i + 3];
    }
  return { id, rgba, w: 2 * w, h: 2 * h };
}
async function bake(name, g, dir) {
  if (g.ready) throw Error('Expected the native mission atlas');
  const id = name === 'Sentry' ? 'm16' : name.toLowerCase();
  const model = require('./guns/' + id + '/gun.js');
  const { data, info } = await sharp(Buffer.from(g.sheet, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = info.width;
  const profile = g.views[0].turns ? carmineProfile(view.stand(model.ready || READY), model.tips.Basic, id) : null;
  const art = {},
    tiles = new Map();
  let x = 0,
    y = info.height,
    row = 0;
  g.ready = {};
  for (const [slot, layer] of g.views.entries()) {
    const base = slot === 0 && !layer.glass ? 'iron' : 'rail';
    art[base] ??= render(id, dir, base, model);
    for (let tick = -1; tick < layer.ms.length; tick++) {
      const part = tick < 0 ? layer.held : layer.shot[0][tick];
      if (!part || tiles.has(part[0])) continue;
      const cel = exposure(g, layer, tick, data, width, art[base], profile);
      if (!cel.rgba.some((a, i) => i % 4 === 3 && a)) throw Error('Empty ready cel ' + name + ' ' + slot + ' ' + tick);
      if (x + cel.w > width) {
        x = 0;
        y += row;
        row = 0;
      }
      g.ready[cel.id] = [x, y];
      tiles.set(cel.id, cel);
      row = Math.max(row, cel.h);
      x += cel.w;
    }
  }
  const height = y + row,
    sheet = Buffer.alloc(width * height * 4);
  data.copy(sheet);
  for (const { id, w, h, rgba } of tiles.values()) {
    const [u, v] = g.ready[id];
    for (let j = 0; j < h; j++) rgba.copy(sheet, 4 * ((v + j) * width + u), 4 * j * w, 4 * (j + 1) * w);
  }
  const file = await sharp(sheet, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 4 })
    .toBuffer();
  const decoded = await sharp(file).ensureAlpha().raw().toBuffer();
  if (!decoded.subarray(0, data.length).equals(data)) throw Error('Native sheet changed ' + name);
  g.sheet = file.toString('base64');
  return g;
}
if (require.main === module)
  (async () => {
    const [input, dir, output, ...names] = process.argv.slice(2);
    const guns = JSON.parse(fs.readFileSync(input, 'utf8'));
    for (const name of names.length ? names : Object.keys(guns)) {
      await bake(name, guns[name], dir);
      console.log(name, Object.keys(guns[name].ready).length);
    }
    fs.writeFileSync(output, JSON.stringify(guns));
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

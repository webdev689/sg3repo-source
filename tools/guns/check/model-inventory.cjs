// After the page and inventory builds. Use the workbench's actual draw path
// and an independent list of legal fits, without calling the renderer or bake.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib');
const { GUNS } = require('./core.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '../page', file), 'utf8');
const html = read('index.html');
const scripts = ['src/finish.js', 'src/kit.js', 'src/skin.js', 'src/icon.js', 'guns/model-icon.js'];
const { drawIcon, skinned, FOUNDERS, maker, modelIcon, KIT } = new Function(
  'module',
  scripts.map(read).join('\n;') + '\nreturn {drawIcon,skinned,FOUNDERS,maker,modelIcon,KIT};',
)();
const seen = new Map(),
  visibleLasers = new Set(),
  violetFailures = [];
let pictures = 0,
  hidden = 0;

function* loadouts(id) {
  const gun = GUNS[id];
  for (const sight of KIT.sight.keys()) {
    if (sight === 3 && !gun.eyes.scope) continue;
    for (const barrel of KIT.barrel.keys()) {
      for (const grip of KIT.grip.keys()) {
        if (gun.pistol && grip) continue;
        for (const mag of KIT.mag.keys()) {
          if ((gun.thermal && mag) || (gun.pistol && mag > 1)) continue;
          yield { sight, barrel, grip, mag };
        }
      }
    }
  }
}

// Read back the kit's lossless RGBA PNGs (one IDAT, filter 0). Compare
// decoded rows, independent of the encoder's choice of compression level.
function filePixels(name, w, h) {
  const bytes = fs.readFileSync(path.join(__dirname, '../out/inventory', name + '.png'));
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', name);
  assert.deepEqual([...bytes.subarray(16, 26)], [0, 0, 0, w, 0, 0, 0, h, 8, 6], name + ' native RGBA');
  const at = bytes.indexOf('IDAT');
  const src = zlib.inflateSync(bytes.subarray(at + 4, at + 4 + bytes.readUInt32BE(at - 4)));
  const stride = w * 4;
  assert.equal(src.length, (stride + 1) * h, name);
  const p = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const i = y * (stride + 1);
    assert.equal(src[i], 0, name + ' PNG filter');
    src.copy(p, stride * y, i + 1, i + 1 + stride);
  }
  return p;
}

function checkPicture(id, fit, entry, w, h) {
  const gun = GUNS[id],
    foundry = maker(id);
  const name = id + '/' + Object.values(fit).join('-') + '-' + w;
  const draw = (co, de) => Buffer.from(drawIcon(skinned(co, de, foundry), fit, gun, 3, w === 64));
  const p = draw(0, 0),
    painted = draw(2, 1);
  assert.equal(p.length, w * h * 4, name + ' dimensions');
  assert(filePixels(name, w, h).equals(p), name + ' PNG and workbench disagree');
  assert(!p.equals(painted), name + ' ignores finish');
  if (foundry === 'Saturnian' && fit.grip === 2) {
    // Check the visible side of the physical rail saddle, even on the
    // white finish where a single metal pixel used to disappear.
    for (const [colour, design] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ]) {
      const paint = skinned(colour, design, foundry);
      const attached = drawIcon(paint, fit, gun, 3, w === 64);
      const plain = drawIcon(paint, { ...fit, grip: 0 }, gun, 3, w === 64);
      assert(
        attached.some((v, i) => Math.abs(v - plain[i]) >= 26),
        name + ' indistinct laser',
      );
    }
  }
  // An ordnance weapon has one magazine and takes no fittings in the game, so its pictures may repeat.
  if (foundry === 'Ordnance') return;
  const signature = createHash('sha256').update(p).digest('hex');
  // Only a far-side laser can be wholly hidden by the body in profile.
  if (seen.has(signature)) {
    assert.notEqual(foundry, 'Saturnian', name + ' lost the laser catch');
    assert.equal(fit.grip, 2, name + ' duplicate of ' + seen.get(signature));
    assert.equal(seen.get(signature), [id + '/' + fit.sight, fit.barrel, 0, fit.mag, w].join('-'), name);
    hidden++;
  } else {
    seen.set(signature, name);
    if (fit.grip === 2) visibleLasers.add(id + '/' + w);
  }
  pictures++;
  const { cx, cy, z0, zStep, pitch, points } = entry;
  assert(pitch > 0 && zStep > 0 && points.length > 0.1 * w * h, name + ' empty or invalid scale');
  const occupied = new Set(),
    colours = new Set();
  let far = 0,
    red = 0,
    jade = 0,
    violet = 0;
  for (const { x, y, at: i, point, glass } of points) {
    assert(x > 0 && x < w - 1 && y > 0 && y < h - 1, name + ' clipped');
    assert(i === 4 * (y * w + x) && p[i + 3] === 255, name + ' soft edge or misplaced pixel');
    assert(
      Math.abs(point[2] - cx - (x + 0.5 - w / 2) * pitch) < 1e-8 &&
        Math.abs(point[1] - cy + (y + 0.5 - h / 2) * pitch) < 1e-8,
      name + ' rotated or offset',
    );
    const depth = (-point[0] - z0) / zStep;
    assert(depth >= -1e-6 && depth <= 255.000001 && Math.abs(depth - Math.round(depth)) < 1e-6, name + ' depth');
    const r = p[i],
      g = p[i + 1],
      b = p[i + 2];
    if (glass) assert(painted[i] === r && painted[i + 1] === g && painted[i + 2] === b, name + ' painted sight');
    if (r > g + 14 && b > g + 14) violet++;
    if (g > r + 30 && g > b + 12) jade++;
    if (r > g + 35 && r > b + 30) red++;
    far = Math.max(far, x);
    colours.add((r << 16) | (g << 8) | b);
    occupied.add(i / 4);
  }
  assert(colours.size >= 10, name + ' detail');
  for (let j = 0; j < w * h; j++) {
    const a = occupied.has(j) ? 255 : 0;
    assert(p[4 * j + 3] === a && painted[4 * j + 3] === a, name + ' alpha');
  }
  const q = [points[0].at / 4];
  occupied.delete(q[0]);
  for (const j of q) for (const k of [j - w, j - 1, j + 1, j + w]) if (occupied.delete(k)) q.push(k);
  assert.equal(occupied.size, 0, name + ' floating part');
  if (['m16', 'longwatch', 'barrage'].includes(id)) {
    // Check in gun space. The zoom and pixel grid move with each fit.
    assert(
      points.some(({ k, point: [, , z] }) => k === 3 && z < -0.12),
      name + ' missing cheek inlay',
    );
    assert(
      points.some(({ k, t, point: [, y, z] }) => (k || t) && z > 0 && z < 0.059 && y < -0.078),
      name + ' missing trigger guard',
    );
  }
  if (id === 'longwatch') {
    // Ahead of the handguard, only the factory brake has broad wings.
    const wings = points.some(({ k, t, point: [x, , z] }) => (k || t) && z > 0.8 && z < 0.9 && x > 0.03);
    assert.equal(wings, !fit.barrel, name + ' factory brake must come off for a muzzle fitting');
  }
  if (foundry === 'Dorset') {
    const ratio = violet / points.length;
    if (ratio < 0.01 || ratio > 0.05) violetFailures.push(name + ' ' + (ratio * 100).toFixed(2) + '%');
  } else if (foundry === 'Jovian') {
    // Warden loads in line with the bore. Undertow carries its reservoir above it.
    const [, down, forward] = gun.clasps[fit.mag].mid.map((v, i) => v + gun.mounts.well[i]);
    assert(['horizon', 'oracle'].includes(id) ? forward < -0.105 : forward > 0.1, name + ' wrong side of trigger');
    if (id === 'undertow') {
      assert(
        down > 0 && points.some(({ k, point: [, y, z] }) => k === 3 && y > 0.026 && Math.abs(z - forward) < 0.04),
        name + ' missing top reservoir',
      );
      for (const [height, depth] of [
        [-0.05, 0.191],
        [-0.052, 0.262],
        [-0.109, 0.185],
      ])
        assert(
          !points.some(({ point: [, y, z] }) => Math.abs(y - height) < 0.006 && Math.abs(z - depth) < 0.006),
          name + ' closed frame opening',
        );
    }
    if (id === 'warden') {
      assert.equal(down, 0, name + ' cartridge off bore');
      assert(
        points.some(({ k, point: [, y, z] }) => k === 3 && Math.abs(y) < 0.02 && Math.abs(z - forward) < 0.05),
        name + ' missing cartridge strip',
      );
    }
    assert(
      points.some(({ k, point: [, y, z] }) => k === 8 && Math.abs(y - down) < 0.05 && Math.abs(z - forward) < 0.05),
      name + ' missing ceramic at the reservoir',
    );
    assert(
      points.some(({ k }) => k === 3),
      name + ' missing blue controls',
    );
  } else if (foundry === 'Saturnian') assert(jade > 0, name + ' missing jade');
  else assert(red > 0, name + ' missing crimson');
  // SIDE defines the true-length fittings. FPS tips are deliberately longer.
  const lengths = ['Dorset', 'Saturnian'].includes(foundry) ? [0, 0.864, 0.82] : [0, 0.97, 0.865];
  const tip = fit.barrel ? gun.mounts.muzzle[2] + lengths[fit.barrel] : gun.tips.Basic;
  assert(Math.abs(cx + (far - w / 2) * pitch - tip) < 1.6 * pitch, name + ' muzzle length');
  // Rouge has a slanted exit plane. Check its straight section behind the lip.
  const col = id === 'rouge' && !fit.barrel ? far - Math.ceil(0.06 / pitch) : far;
  const ys = points.filter((p) => p.x === col).map((p) => p.y);
  const middle = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
  assert(Math.abs(middle - h / 2 - cy / pitch) < 0.6, name + ' off bore');
}

for (const id of Object.values(FOUNDERS).flat()) {
  const script = 'guns/' + id + '-inventory.js';
  const original = GUNS[id].icon;
  assert(html.includes('src="' + script + '"'), id + ' inventory missing from workbench');
  new Function('modelIcon', 'GUNS', read(script))(modelIcon, GUNS);
  const { R, rows } = GUNS[id].icon.model;
  assert.deepEqual(
    R,
    [
      [0, 0, 1],
      [0, 1, 0],
      [-1, 0, 0],
    ],
    id + ' flat right profile',
  );
  const fits = [...loadouts(id)];
  assert.deepEqual(Object.keys(rows).sort(), fits.map((f) => Object.values(f).join('-')).sort(), id + ' legal fits');
  for (const fit of fits) {
    const pair = rows[Object.values(fit).join('-')];
    assert.equal(pair.length, 2, id);
    const [big, small] = pair;
    for (const k of ['cx', 'cy', 'z0', 'zStep']) assert.equal(big[k], small[k], id + ' native registration');
    // Both sizes reserve two pixels on all four edges before outlining.
    // Depending on the fit, the width or the height can limit the scale.
    const ratio = small.pitch / big.pitch;
    assert(ratio >= 124 / 60 - 0.001 && ratio <= 52 / 24 + 0.001, id + ' independent native projection');
    checkPicture(id, fit, big, 128, 56);
    checkPicture(id, fit, small, 64, 28);
  }
  if (!GUNS[id].pistol && maker(id) !== 'Ordnance')
    for (const w of [128, 64]) assert(visibleLasers.has(id + '/' + w), id + ' missing laser at ' + w);
  // Release this gun's decoded point cache before drawing the next.
  GUNS[id].icon = original;
  console.log(id, fits.length, 'fits at both sizes');
}
assert.equal(pictures, 2412);
assert(
  !violetFailures.length,
  violetFailures.length + ' outside 1–5% violet: ' + violetFailures.slice(0, 10).join(', '),
);
console.log(pictures, 'inventory pictures match the workbench,', hidden, 'lasers hidden in profile');

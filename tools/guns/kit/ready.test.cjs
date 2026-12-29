// node kit/ready.test.cjs [surface-directory] checks the lens, crop and, optionally, all baked layers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ink = require('./ink.js');
const { armory, full, viewport } = require('./ready.cjs');
const { READY } = require('./poses.js');
const { seen, stand } = require('./view.js');
const { sights } = require('./saturnian-sights.js');

// The same four reflection bands move on both panes. Only the dot transmits
// the background off axis. A prism returns steel and jade, even in a reload.
for (const key of ['dot', 'optic']) {
  const radius = key === 'optic' ? 0.0188 : 0.0162;
  const G = [0, 0.9, -0.67, -0.8].map((x) => [x * radius, 0.064, 0]);
  const K = G.map(() => ink.LENS);
  const S = G.map(() => 0);
  sights[key].ready({ G, K, S }, ink);
  if (key === 'optic') {
    assert.deepEqual(K, [ink.STEEL, ink.STEEL, ink.TRIM, ink.TRIM]);
    assert.deepEqual(S, [1, 2, 3, 6]);
  } else {
    assert.ok(K.every((k) => k === ink.LENS));
    assert.deepEqual(S, [2, 3, 4, 6]);
  }
}

const { left, top, width, height, scale } = viewport;
const stride = ink.W * scale;
assert.equal(stride, 384);
assert.equal(ink.H * scale, 232);
assert.equal(width + left, stride);
assert.ok(height + top >= ink.H * scale);
const surface = Array(width * height).fill(0);
assert.throws(() => full([]), /dimensions/);
surface[width * 4 + 1] = { k: 1 };
assert.throws(() => full(surface), /margin/);
surface[width * 4 + 1] = 0;
const x = 226,
  y = 130;
surface[(y - top) * width + x - left] = { k: 1, z: 0.5, v: 0.4 };
const expanded = full(surface);
assert.equal(expanded.filter(Boolean).length, 1);
assert.equal(expanded[y * stride + x].z, 0.5);
const pose = stand(READY);
const fine = ink.easel(expanded, pose, false, scale);
const native = ink.easel([], pose);
assert.deepEqual([native.W, native.H], [192, 116]);
assert.deepEqual([fine.W, fine.H], [384, 232]);
const point = fine.G[y * stride + x];
const projected = fine.at(point);
assert.ok(Math.abs(projected[0] - x - 0.5) < 1e-7 && Math.abs(projected[1] - y - 0.5) < 1e-7);
assert.deepEqual(
  projected,
  native.at(point).map((v, i) => (i === 2 ? v : v * scale)),
);

function checkCamera(model) {
  const ready = stand(model.ready || READY);
  const tip = [0, 0, model.tips.Basic];
  const [u, v, z] = seen(ready, tip);
  assert.deepEqual(seen(ready, tip, scale), [u * scale, v * scale, z]);
}
function checkLayers(directory, id, model) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(directory, id + '.' + name + '.json'), 'utf8'));
  const layers = read('raw');
  const keys = model.scope ? ['rail', 'mag basic'] : ['iron', 'rail', 'mag basic'];
  assert.deepEqual(Object.keys(layers).sort(), keys.sort(), id);
  for (const layer of keys) {
    const pixels = layers[layer],
      samples = read(layer + '.surface');
    const title = id + ' ' + layer;
    assert.equal(pixels.length, stride * ink.H * scale, title);
    assert.equal(samples.length, stride * (top + height), title);
    if (layer !== 'mag basic') assert.ok(pixels.some(Boolean), title);
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      if (!p) continue;
      assert.ok(p.length === 5 && p.every(Number.isFinite) && p[2] > 0, title);
      if (samples[i]) assert.ok(samples[i].n.length === 3 && samples[i].n.every(Number.isFinite), title);
    }
  }
}
const ids = armory();
assert.equal(ids.length, 20);
for (const id of ids) {
  const model = require('../guns/' + id + '/gun.js');
  checkCamera(model);
  if (process.argv[2]) checkLayers(process.argv[2], id, model);
}
console.log(
  'Ready camera and crop verified for',
  ids.length,
  'guns' + (process.argv[2] ? ', including all surface layers.' : '.'),
);

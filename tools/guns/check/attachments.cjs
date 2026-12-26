// Run after node attachments/build.cjs. The workbench and the individual
// files must show the very same part at the actual slot on every gun.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { catalog, output, group } = require('../attachments/build.cjs');
const read = (file) => fs.readFileSync(path.join(output, file));
const manifest = JSON.parse(read('manifest.json'));
const { items, byGun, sizes } = manifest;
assert.deepEqual(manifest, catalog(), 'Rebuild the attachment catalog');
assert.deepEqual(
  fs.readFileSync(path.join(__dirname, '../page/guns/catalog.js')),
  read('catalog.js'),
  'Stale workbench catalog',
);
const { icons, ...embedded } = new Function('globalThis', read('catalog.js') + '\nreturn globalThis.ATTACHMENTS;')({});
assert.deepEqual(embedded, manifest);
assert.deepEqual(sizes, [
  [128, 56],
  [64, 28],
]);
assert.deepEqual(
  Object.keys(icons),
  items.map((item) => item.id),
);
assert.equal(items.length, 57);
assert.equal(items.filter((item) => item.foundry === 'Jovian').length, 21);
assert.equal(items.filter((item) => item.foundry === 'Dorset').length, 21);
assert.equal(Object.keys(byGun).length, 15);

const seen = new Set();
function checkImage(bytes, w, h, item) {
  const { id } = item;
  assert.deepEqual([...bytes.subarray(16, 26)], [0, 0, 0, w, 0, 0, 0, h, 8, 6], id + ' must be native RGBA');
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
  // The kit's PNG writer uses one unfiltered IDAT. Decode the pixels so
  // metadata or a different compression level cannot hide duplicate art.
  const at = bytes.indexOf('IDAT');
  const src = zlib.inflateSync(bytes.subarray(at + 4, at + 4 + bytes.readUInt32BE(at - 4)));
  assert.equal(src.length, h * (w * 4 + 1));
  const key = src.toString('base64');
  assert(!seen.has(key), 'Duplicate ' + id);
  seen.add(key);
  const pixels = new Set(),
    colours = new Set();
  let red = 0;
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    assert.equal(src[row], 0);
    for (let x = 0; x < w; x++) {
      const i = row + 4 * x + 1;
      if (!src[i + 3]) continue;
      assert.equal(src[i + 3], 255, id + ' softened edge');
      assert(x > 0 && x < w - 1 && y > 0 && y < h - 1, id + ' clipped');
      const r = src[i],
        g = src[i + 1],
        b = src[i + 2];
      if (item.foundry === 'Dorset') assert(b >= r, id + ' warm metal');
      if (r > g + 35 && r > b + 30) red++;
      pixels.add(y * w + x);
      colours.add(src.readUInt32BE(i));
    }
  }
  if (item.foundry === 'Crimson') assert(red > 0, id + ' lost the foundry inlay');
  assert(colours.size >= 12 && pixels.size > w * h * 0.09, id + ' lost contrast or coverage');
  const work = [pixels.values().next().value];
  pixels.delete(work[0]);
  for (const p of work)
    for (const step of [-1, 1, w, -w, w - 1, w + 1, -w - 1, -w + 1]) {
      if (pixels.delete(p + step)) work.push(p + step);
    }
  assert.equal(pixels.size, 0, id + ' floating pixels');
}

for (const item of items) {
  assert(item.guns.length > 0 && item.name, item.id);
  const pose = group(item).poses[0];
  assert(pose.ortho > 0);
  assert.deepEqual(
    pose.R,
    [
      [0, 0, 1],
      [0, 1, 0],
      [-1, 0, 0],
    ],
    item.id + ' must be side on',
  );
  for (const key of item.guns) assert.equal(byGun[key][item.slot][item.index], item.id);
  const large = read(item.large),
    small = read(item.small);
  assert.equal(icons[item.id], 'data:image/png;base64,' + small.toString('base64'));
  checkImage(large, ...sizes[0], item);
  checkImage(small, ...sizes[1], item);
}

let mounts = 0;
for (const [key, slots] of Object.entries(byGun)) {
  const pistol = ['marshal', 'carmine', 'undertow'].includes(key);
  const expected = {
    sight: pistol ? [] : key === 'longwatch' ? [0, 1, 2] : ['rouge', 'oracle'].includes(key) ? [1, 2, 3] : [1, 2],
    barrel: [1, 2],
    grip: pistol ? [] : [1, 2],
    mag: ['marshal', 'undertow'].includes(key)
      ? [0, 1]
      : ['m16', 'barrage', 'longwatch', 'breacher', 'horizon', 'firmament', 'warden', 'oracle'].includes(key)
        ? [0, 1, 2]
        : [],
  };
  for (const [slot, indices] of Object.entries(expected)) {
    assert.deepEqual(
      slots[slot].flatMap((id, i) => (id ? [i] : [])),
      indices,
      key + ' ' + slot,
    );
    for (const index of indices) {
      const item = items.find((item) => item.id === slots[slot][index]);
      assert(item?.guns.includes(key) && item.slot === slot && item.index === index);
      mounts++;
    }
  }
}
const jovian = ['horizon', 'firmament', 'warden', 'oracle'];
for (const key of jovian.slice(1))
  for (const slot of ['sight', 'barrel', 'grip'])
    assert.deepEqual(byGun[key][slot].slice(0, 3), byGun.horizon[slot].slice(0, 3));
assert.deepEqual(byGun.undertow.barrel, byGun.horizon.barrel);
assert.equal(byGun.oracle.sight[3], 'jovian-scope');
assert.equal(
  new Set([...jovian, 'undertow'].flatMap((key) => byGun[key].mag.filter(Boolean))).size,
  14,
  'Each Jovian gun needs its own reservoirs',
);
for (const index of [1, 2]) {
  for (const key of ['barrage', 'longwatch', 'breacher']) assert.equal(byGun[key].sight[index], byGun.m16.sight[index]);
  for (const key of ['sanguine', 'rouge', 'insurgent'])
    assert.equal(byGun[key].sight[index], byGun.claret.sight[index]);
  assert.notEqual(byGun.claret.sight[index], byGun.m16.sight[index]);
  for (const peer of ['claret', 'm16']) assert.notEqual(byGun.horizon.sight[index], byGun[peer].sight[index]);
}
console.log(
  items.length,
  'unique fittings,',
  mounts,
  'gun and slot pairings,',
  seen.size,
  'distinct transparent sprites',
);

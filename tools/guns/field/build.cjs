// Sample the actual inventory solids along all three axes. Keep the surfaces in
// model coordinates so the soldier can turn, pitch, and occlude individual parts.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const mesa = require('../kit/mesa.cjs');
const { partsOf } = require('../inventory.cjs');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const { skinned, maker, FOUNDERS, FACTORY } = new Function(
  'module',
  ['page/src/finish.js', 'page/src/skin.js'].map(read).join('\n;') + '\nreturn {skinned,maker,FOUNDERS,FACTORY}',
)();
const dest = path.join(root, 'out/field'),
  cache = path.join(dest, 'cache');
const w = 224,
  h = 96;
const html = read('kit/bake.html')
  .replace(/W\s*=\s*768,\s*H\s*=\s*488/, 'W=' + w + ',H=' + h)
  .replace('/ 4. - mid', '- mid');
const axes = [
  [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
];
const views = axes.flatMap(([x, y, z]) => [
  [x, y, z],
  [x.map((n) => -n), y, z.map((n) => -n)],
]);
async function surface(shader, pistol, pull) {
  const center = [0, pull ? 0.035 : -0.04, pistol ? 0.35 : 0.46],
    ortho = pistol ? 145 : 100;
  const poses = views.map((R) => ({
    R,
    T: R.map((r) => -r[1] * center[1] - r[2] * center[2]),
    ortho,
    mid: [w / 2, h / 2],
    box: [-0.21, -0.32, -0.52, 0.21, 0.35, 1.45],
    f: 134,
    pull,
  }));
  const file = path.join(
    cache,
    createHash('sha256')
      .update(html)
      .update(shader)
      .update(JSON.stringify(poses))
      .update(surface.toString())
      .digest('hex') + '.json',
  );
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file));
  const cells = new Map();
  let index = 0;
  for await (const { a, b } of mesa(html, shader, poses)) {
    const R = poses[index++].R;
    for (let i = 0; i < a.length; i += 4) {
      if (!a[i + 3]) continue;
      const j = i / 4,
        x = ((j % w) + 0.5 - w / 2) / ortho,
        y = (Math.floor(j / w) + 0.5 - h / 2) / ortho,
        z = b[i + 3] - 1.5;
      const p = center.map((c, u) => c + x * R[0][u] + y * R[1][u] + z * R[2][u]);
      const slot = p.map((v) => Math.round(v * ortho * 0.8)).join(',');
      const k = Math.round(a[i + 1] * 16) - 1;
      const t = Math.min(15, Math.round(2 + a[i] * 11 + (k === 8 ? 2 : 0)));
      const incidence = 1 - b[i + 1] ** 2 - b[i + 2] ** 2;
      if (!cells.has(slot) || cells.get(slot)[3] < incidence) cells.set(slot, [p, k === 2 ? 3 : k, t, incidence]);
    }
  }
  const result = Array.from(cells.values(), (row) => row.slice(0, 3));
  if (!result.length) throw Error('Empty field surface');
  fs.writeFileSync(file, JSON.stringify(result));
  return result;
}
const { carried, RELOAD, PULLED } = require('../kit/poses.js');
function action(gun, captive) {
  const { reload = RELOAD, pulled = PULLED, poses, fore } = gun.moves || {};
  const identity = {
    R: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    T: [0, 0, 0],
  };
  let until = 0;
  return reload.map(([pose, mag, hand, duration]) => {
    until += duration;
    const angle = ((captive || fore) && poses[pose].pull) || 0;
    const cell = mag ? carried(identity, pulled[mag]) : null;
    // Unseated parts follow the actor's support hand. Near the well use
    // the authored transform so insertion ends exactly on the receiver.
    // Saturnian charge cells stay on their own rails, hinge or axle.
    const held = !captive && hand === 'mag' && mag !== 'in' && Math.hypot(...pulled[mag].slice(0, 3)) > 0.055;
    return { until, cell, held, angle, fore: angle && fore ? carried(identity, fore(angle)) : null };
  });
}
async function model(id) {
  const { gun, parts, rows } = partsOf(id);
  const coat = skinned(0, 0, maker(id), id);
  const layers = {};
  const captive = maker(id) === 'Saturnian';
  const reload = action(gun, captive);
  for (const { angle } of reload)
    if (angle)
      for (const name of ['iron', 'rail']) if (parts[name]) parts[name + '-' + angle] = { ...parts[name], pull: angle };
  for (const [name, { shader, mount, pull = 0 }] of Object.entries(parts)) {
    const pts = await surface(shader, gun.pistol, pull);
    const data = [];
    for (const [p, k, t] of pts) {
      const dye = ['dot', 'optic', 'scope'].includes(name) || k === 5 || k === 6 ? coat.optics || FACTORY : coat;
      const [r, g, b] = dye.shade(k, t, p, 0, 0, 0);
      const [across, up, forward] = p.map((v, i) => Math.round((v + mount[i]) * 1000));
      data.push(forward, -up, -across, (255 << 24) | (b << 16) | (g << 8) | r);
    }
    layers[name] = data;
  }
  console.log(
    id,
    Object.keys(rows).length,
    Object.values(layers).reduce((n, l) => n + l.length / 4, 0),
    'samples',
  );
  // The attachment's physical end drives the flash, even if the base
  // model has a protruding factory brake.
  const at = (part, i) => layers[part].filter((_, j) => j % 4 === i);
  const ends = Object.fromEntries(['silencer', 'brake'].map((part) => [part, Math.max(...at(part, 0))]));
  const centers = {};
  for (const mag of new Set(Object.values(rows).map((keys) => keys.at(-1)))) {
    centers[mag] = [0, 1, 2].map((i) => {
      const col = at(mag, i);
      return 0.5 * (Math.min(...col) + Math.max(...col));
    });
  }
  const hand = (gun.mounts.hand?.[2] || 0) * 1000;
  const rear = Math.min(...layers.iron.filter((_, i) => i % 4 === 0));
  // R5 shoulder pads in native pixels behind the wrist, in rig order.
  const pad = {
    m16: 9.08,
    barrage: 9.94,
    longwatch: 8.11,
    breacher: 8.79,
    horizon: 11.45,
    firmament: 11.45,
    oracle: 9.27,
    warden: 9.27,
  }[id];
  const back = pad ? Math.min(0.04, pad / (hand - rear)) : undefined;
  return [
    id === 'm16' ? 'Sentry' : gun.name,
    {
      id,
      tip: gun.tips.Basic * 1000,
      hand,
      ends,
      centers,
      back,
      pump: captive && !!gun.pump,
      reload,
      pistol: !!gun.pistol,
      thermal: !!gun.thermal,
      rows,
      layers,
    },
  ];
}
async function build() {
  fs.mkdirSync(cache, { recursive: true });
  const models = {};
  for (const id of Object.values(FOUNDERS).flat()) {
    const [name, data] = await model(id);
    models[name] = data;
  }
  fs.writeFileSync(path.join(dest, 'models.json'), JSON.stringify(models));
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

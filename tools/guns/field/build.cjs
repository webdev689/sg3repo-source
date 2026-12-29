// Sample the actual inventory solids along all three axes. Keep the surfaces in
// model coordinates so the soldier can turn, pitch, and occlude individual parts.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { metalColour } = require('../../../client/src/platform/weaponEnamel.ts');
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
async function surface(shader, pistol, pull, collective) {
  const center = [0, pull ? 0.035 : -0.04, pistol ? 0.35 : 0.46],
    // Resolve narrow charge strips before reducing to the R5 spatial grid.
    pitch = pistol ? 145 : 100,
    ortho = collective ? pitch * 1.34 : pitch;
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
      const slot = p.map((v) => Math.round(v * pitch * 0.8)).join(',');
      const k = Math.round(a[i + 1] * 16) - 1;
      const t = Math.min(15, Math.round(2 + a[i] * 11 + (k === 8 ? 2 : 0)));
      // Preserve the most face-on sample of each lit inlay, then let the
      // soldier's depth pass decide which fragments are actually visible.
      const incidence = 1 - b[i + 1] ** 2 - b[i + 2] ** 2 + (collective && (k === 2 || k === 9) ? 1 : 0);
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
// Keep the side relief in the model's axes. The same edge stays lit when
// turning the actor, pitching the barrel or moving a cell to the other hand.
function relief(points, pistol) {
  // One cell per captured slot, with room for the full length of the part.
  const scale = (pistol ? 145 : 100) * 0.8,
    stride = 512;
  const key = ([, y, z]) => Math.round(y * scale) * stride + Math.round(z * scale);
  const walls = new Map();
  for (const [p] of points) {
    const i = key(p),
      sides = walls.get(i) || [-Infinity, -Infinity];
    sides[0] = Math.max(sides[0], p[0]);
    sides[1] = Math.max(sides[1], -p[0]);
    walls.set(i, sides);
  }
  return (p, k, t) => {
    if (k !== 0 && k !== 1 && k !== 4 && k !== 8) return t;
    const i = key(p),
      side = p[0] < 0 ? 1 : 0,
      step = (d) => (Math.abs(p[0]) - (walls.get(i + d)?.[side] ?? -Infinity)) * scale,
      top = step(stride),
      left = step(-1);
    const polymer = k === 4;
    if (top < -0.75) return Math.max(2, t - 3);
    if (top > 0.75) return Math.max(t, polymer ? 8 : k === 1 ? 10 : 11);
    if (left > 0.85 && walls.has(i - 1)) return Math.max(t, polymer ? 7 : 9);
    if (step(-stride) > 0.75 || left < -0.85) return Math.max(2, t - 2);
    return !polymer && t >= 5 && t < 9 ? t + 1 : t;
  };
}
// Apply the shared finish while each sample still has a material. The actor
// palette later merges identical colours from the gun, gloves and effects.
function fieldColour(k, [r, g, b]) {
  const pixel = (255 << 24) | (b << 16) | (g << 8) | r;
  return k === 0 || k === 1 || k === 4 ? metalColour(pixel) | 0 : pixel;
}
async function model(id) {
  const { gun, parts, rows } = partsOf(id);
  const coat = skinned(0, 0, maker(id));
  const layers = {};
  const captive = maker(id) === 'Saturnian';
  const reload = action(gun, captive);
  for (const { angle } of reload)
    if (angle)
      for (const name of ['iron', 'rail']) if (parts[name]) parts[name + '-' + angle] = { ...parts[name], pull: angle };
  for (const [name, { shader, mount, pull = 0 }] of Object.entries(parts)) {
    const pts = await surface(shader, gun.pistol, pull, captive);
    const lit = relief(pts, gun.pistol);
    const data = [];
    for (const [p, k, t] of pts) {
      const dye = ['dot', 'optic', 'scope'].includes(name) || k === 5 || k === 6 ? coat.optics || FACTORY : coat;
      // The small R5 silhouette loses metal highlights to the dark near
      // face. Use the kit's own ramps with extra separation from carbon.
      const tone = captive
        ? k === 3 || k === 9
          ? Math.max(9, t)
          : k === 0
            ? Math.min(13, t + 3)
            : k === 1
              ? Math.min(11, t + 1)
              : t
        : t;
      const colour = fieldColour(k, dye.shade(k, lit(p, k, tone), p, 0, 0, 0));
      const [across, up, forward] = p.map((v, i) => Math.round((v + mount[i]) * 1000));
      data.push(forward, -up, -across, colour);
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
      saturnian: captive,
      // Match the R5 shoulder depth and hand stops to the measured receiver.
      shoulder: captive && !gun.pistol ? hand - rear : undefined,
      guard: captive && gun.span ? gun.span.map((z) => 1000 * z - hand) : undefined,
      grip:
        captive && !gun.pistol
          ? [0, 1].map((axis) => {
              const samples = at('long', axis);
              return (Math.min(...samples) + Math.max(...samples)) * 0.5;
            })
          : undefined,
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
  for (const [foundry, ids] of Object.entries(FOUNDERS)) {
    // The soldiers' bank has no ordnance weapon: a soldier who carries one is drawn by its own rig.
    if (foundry === 'Ordnance') continue;
    for (const id of ids) {
      const [name, data] = await model(id);
      models[name] = data;
    }
  }
  fs.writeFileSync(path.join(dest, 'models.json'), JSON.stringify(models));
}
module.exports = { fieldColour };
if (require.main === module)
  build().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

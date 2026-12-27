// Standalone inventory art. Resolve the file on the gun first, so two shared
// fittings have just one portrait and a gun with a different part keeps its own.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { KIT } = require('../page/src/kit.js');
const mags = require('../kit/mags.js');
const { W, H, NX, NY, NZ, PT, AO, SH, STRIDE, bake, sample, png } = require('../inspect.cjs');
const { surfaces, assemble, project, rim } = require('../kit/icon-bake.cjs');
const root = path.join(__dirname, '..');
const output = path.join(root, 'out/attachments');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { modelIcon, skinned, FOUNDERS } = new Function(
  'module',
  [
    read('page/src/finish.js'),
    read('page/src/skin.js'),
    read('kit/model-icon.js'),
    'return { modelIcon, skinned, FOUNDERS };',
  ].join('\n'),
)();
const sizes = [
  [128, 56],
  [64, 28],
];
const sights = {
  Jovian: [null, 'Tide red dot', 'Sounder 2×', 'Parallax 2.25×'],
  Saturnian: [null, 'Arc red dot', 'Meridian 2×', 'Penumbra 2.25×'],
  Dorset: ['Sniper scope', 'Red dot', 'Optic 2×'],
  Crimson: [null, 'Cinder red dot', 'Garnet 2×', 'Ruby 2.25×'],
};
function catalog() {
  const map = new Map(),
    byGun = {};
  for (const [foundry, names] of Object.entries(FOUNDERS)) {
    if (foundry === 'Ordnance') continue;
    for (const key of names) {
      const gun = require('../guns/' + key + '/gun.js');
      const slots = (byGun[key] = {});
      for (const slot of ['sight', 'barrel', 'grip', 'mag']) {
        slots[slot] = KIT[slot].map((choice, index) => {
          let part = choice.parts?.at(-1);
          let source,
            name = choice.name;
          if (slot === 'mag') {
            if (gun.thermal || (gun.pistol && index > 1)) return null;
            part = choice.part.split(' ')[1];
            source = gun.mag ? 'guns/' + key + '/' + gun.mag.solid : 'kit/parts/mag.glsl';
            name =
              key === 'equinox'
                ? ['Six-charge cylinder', 'Nine-charge cylinder'][index]
                : foundry === 'Saturnian'
                  ? name + (key === 'thresher' ? ' drum' : ' cell')
                  : gun.pistol
                    ? ['Six-round', 'Nine-round'][index] + (foundry === 'Jovian' ? ' reservoir' : ' cassette')
                    : name + (foundry === 'Jovian' ? ' reservoir' : ' magazine');
          } else {
            if (!part || (gun.pistol && slot === 'grip')) return null;
            if (slot === 'sight') {
              name = sights[foundry][index];
              if (!index) {
                if (!gun.scope) return null;
                part = 'scope';
                source = 'guns/' + key + '/solid.glsl';
              } else if (part === 'scope' && !gun.fittings?.scope) return null;
            }
            source ??= gun.fittings?.[part]?.file || 'kit/parts/' + part + '.glsl';
          }
          const owner = slot === 'mag' ? key : source.startsWith('guns/') ? source.split('/')[1] : null;
          const id = [foundry.toLowerCase(), owner, part].filter(Boolean).join('-');
          if (!map.has(id)) {
            map.set(id, {
              id,
              name,
              foundry,
              slot,
              index,
              part,
              source,
              guns: [],
              large: 'sprites/' + id + '.png',
              small: 'sprites/' + id + '-small.png',
            });
          }
          const item = map.get(id);
          assert(item.source === source && item.index === index && item.slot === slot, 'Conflicting mounts for ' + id);
          item.guns.push(key);
          return id;
        });
      }
    }
  }
  return { version: 1, sizes, items: [...map.values()], byGun };
}

// Framing bounds in local millimetres, ordered back, front, bottom, top.
// Neither the shape nor its scale ratio comes from the crop.
const frames = {
  dot: [10, 90, 16, 96],
  optic: [-22, 162, 15, 118],
  scope: [-114, 551, 35, 185],
  long: [321, 406, -163, -9],
  laser: [190, 320, 0, 70],
  silencer: [704, 985, -42, 42],
  brake: [710, 876, -42, 42],
  m16: [50, 180, -242, -32],
  barrage: [48, 164, -250, -34],
  longwatch: [54, 205, -248, 0],
  furrow: [55, 198, -200, -4],
  thresher: [26, 204, -203, -4],
  solstice: [45, 209, -199, -18],
  sickle: [53, 207, -96, -12],
  equinox: [157, 261, -37, 37],
  breacher: [60, 170, -117, 0],
  horizon: [42, 170, -252, -34],
  oracle: [41, 172, -216, -27],
  warden: [-87, 103, -39, 39],
  firmament: [-2, 218, -260, -30],
  undertow: [-47, 51, -24, 26],
  marshal: [159, 274, -51, 28],
};
function group({ id, source, part, slot, guns, foundry }) {
  const dorset = foundry === 'Dorset';
  const integrated = part === 'scope' && dorset;
  let frame = frames[slot === 'mag' ? guns[0] : part];
  if (foundry === 'Jovian' && part === 'scope') frame = [-92, 260, 17, 163];
  if (foundry === 'Saturnian' && part === 'dot') frame = [-20, 105, 18, 108];
  if (foundry === 'Saturnian' && part === 'optic') frame = [-48, 167, 17, 125];
  if (foundry === 'Saturnian' && part === 'scope') frame = [-93, 338, 19, 137];
  if (integrated) frame = [-28, 348, 19, 128];
  if (dorset && part === 'silencer') frame = [720, 880, -27, 27];
  if (dorset && part === 'laser') frame = [193, 325, 0, 42];
  const [back, front, low, high] = frame.map((n) => n / 1000);
  // +Z is right and +Y up. Depth cannot change either screen axis.
  const pose = {
    label: id,
    R: [
      [0, 0, 1],
      [0, 1, 0],
      [-1, 0, 0],
    ],
    T: [-(back + front) / 2, -(low + high) / 2, 0],
    ortho: Math.min((W - 12) / (front - back), (H - 12) / (high - low)),
    f: 134,
    mid: [W / 2, H / 2],
    box: [-0.075, low, back, 0.075, high, front],
  };
  const shader = ['#define CLOSE 1', '#define INSPECT 1', '#define SIDE 1', read('kit/solid.glsl')];
  if (slot === 'mag') {
    const { LONG, OPEN } = mags[part];
    shader.push('#define LONG ' + LONG, '#define OPEN ' + OPEN);
  }
  if (integrated) {
    // Longwatch's scope is part of the rifle solid. Isolate the riser
    // above the receiver rail and ahead of the folded rear sight.
    shader.push(
      '#define RAIL 0',
      '#define pull 0.',
      '#define solid rifle',
      read(source),
      '#undef solid',
      'vec2 solid(vec3 p){vec2 d=rifle(p);d.x=max(d.x,max(.0313-p.y,-.02-p.z));return d;}',
    );
  } else if (part === 'laser' && !dorset) {
    // The outboard side of a left-mounted laser carries the switch.
    shader.push(
      '#define solid housing',
      read(source),
      '#undef solid',
      'vec2 solid(vec3 p){return housing(vec3(-p.x,p.yz));}',
    );
  } else shader.push(read(source));
  return { id: part, poses: [pose], shader: shader.join('\n') };
}

// Use the kit's material ramps and directional light, with broad steps for
// large, bare side plates. Reflections follow surface normals, so every rib,
// shoulder and recess keeps its relief at both pitches without grain.
function enamel(src) {
  const { field, top, bottom, left, right } = src;
  const pixels = surfaces(src);
  for (const p of pixels) {
    if (![0, 1, 4].includes(p.k)) continue;
    const i = STRIDE * (p.y * W + p.x);
    const x = field[i + NX],
      y = field[i + NY],
      z = field[i + NZ];
    const key = -0.504 * x + 0.745 * y - 0.424 * z;
    const plate = p.k === 1,
      steel = p.k === 0,
      flat = -z > 0.995;
    const u = (p.x - left) / (right - left),
      v = (p.y - top) / (bottom - top);
    const reflection = x * -0.15 + y * 0.39 - z * 0.91;
    const stripe = reflection > 0.982 ? 2 : reflection > 0.94 ? 1 : 0;
    const shade = (1 - field[i + AO]) * 3 + (1 - field[i + SH]) * 1.45 + field[i + PT] * 9;
    const face = (steel ? 4.5 : plate ? 3.9 : 3.8) + 5.8 * key + (steel ? 1.15 : plate ? 0.6 : 0.45) * stripe;
    const edge = z > -0.92 && key > 0.68 ? 1.05 : 0;
    const sky = flat ? (v + 0.2 * u < 0.32 ? 1.25 : v + 0.2 * u > 0.77 ? -1.25 : 0) : 0;
    p.t = Math.max(1, Math.min(14, Math.round(face + edge + sky - shade)));
  }
  return pixels;
}

// The cells of a weapon use one camera. Fit the largest silhouette once,
// preserving the relative length and width when switching capacity.
async function cellFrame(items) {
  const frame = { width: 0, height: 0 };
  for (const item of items) {
    const model = group(item);
    await bake(model);
    const { left, right, top, bottom } = sample(model, 0);
    frame.width = Math.max(frame.width, right - left + 1);
    frame.height = Math.max(frame.height, bottom - top + 1);
  }
  return frame;
}
async function portrait(item, frame) {
  const model = group(item);
  await bake(model);
  const src = sample(model, 0);
  const scene = assemble([{ id: item.part, points: enamel(src) }], src.o);
  // Both sizes use the unscaled model samples. Every edge is resolved
  // at its own pixel pitch, just as for a complete gun.
  const pair = sizes.map(([w, h]) => project(scene, w, h, rim, frame));
  const coat = skinned(0, 0, item.foundry);
  const draw = modelIcon({ R: src.o.R, rows: { '0-0-0-0': pair } })(
    { coat, step: 0 },
    { sight: 0, grip: 0, barrel: 0, mag: 0 },
  );
  return sizes.map(([w, h], i) => png(Buffer.from(draw.px(i === 1)), w, h));
}

async function build() {
  const manifest = catalog(),
    icons = {};
  fs.mkdirSync(path.join(output, 'sprites'), { recursive: true });
  const framesByGun = new Map();
  for (const item of manifest.items) {
    const gun = item.guns[0];
    if (item.foundry === 'Saturnian' && item.slot === 'mag' && !framesByGun.has(gun)) {
      const cells = manifest.items.filter((p) => p.slot === 'mag' && p.guns[0] === gun);
      framesByGun.set(gun, await cellFrame(cells));
    }
    const [large, small] = await portrait(item, item.slot === 'mag' ? framesByGun.get(gun) : undefined);
    fs.writeFileSync(path.join(output, item.large), large);
    fs.writeFileSync(path.join(output, item.small), small);
    icons[item.id] = 'data:image/png;base64,' + small.toString('base64');
  }
  fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const script = 'globalThis.ATTACHMENTS=' + JSON.stringify({ ...manifest, icons }) + ';\n';
  fs.writeFileSync(path.join(output, 'catalog.js'), script);
  // The local workbench serves page/ alone. It cannot request files under out/.
  const workbench = path.join(root, 'page/guns');
  fs.mkdirSync(workbench, { recursive: true });
  fs.writeFileSync(path.join(workbench, 'catalog.js'), script);
  console.log(manifest.items.length, 'attachment models for', Object.keys(manifest.byGun).length, 'weapons');
}
module.exports = { catalog, group, portrait, output, build };
if (require.main === module)
  build().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

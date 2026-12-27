// Orthographic model portraits. Resolve the nearest material before sampling each native grid.
'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { bake, sample, png } = require('./inspect.cjs');
const { surfaces, assemble, project, rim } = require('./kit/icon-bake.cjs');
const { sources } = require('./kit/aimed.js');
const mags = require('./kit/mags.js');
const here = (...parts) => path.join(__dirname, ...parts);
const read = (file) => fs.readFileSync(here(file), 'utf8');
const { skinned, maker, modelIcon, FOUNDERS } = new Function(
  'module',
  ['page/src/finish.js', 'page/src/skin.js', 'kit/model-icon.js'].map(read).join('\n;') +
    '\nreturn {skinned,maker,modelIcon,FOUNDERS}',
)();
const R = [
  [0, 0, 1],
  [0, 1, 0],
  [-1, 0, 0],
];
const out = here('out', 'inventory');
const sizes = [
  [128, 56],
  [64, 28],
];
// At a native pixel, a narrow violet inlay can either vanish or overwhelm
// the steel. Expose the best-covered facets first, preserving glass, contours
// and the underlying depth. Only pixels with actual trim samples qualify.
function dorsetTrim({ ink, cells }) {
  const sheen = [],
    shadow = [];
  let area = 0,
    glass = 0;
  ink.forEach((code, i) => {
    if (code === 255) return;
    area++;
    const k = code >> 4,
      t = code & 15;
    if (k === 5 && t >= 7 && t <= 11) glass++;
    const trim = cells[i]?.types[3];
    if (!trim || !code || ![0, 1, 3, 4].includes(k)) return;
    const lit = k === 3 && t >= 7 && t <= 13;
    const value = trim.area * (1 + trim.total / trim.area / 14);
    (lit ? sheen : shadow).push({ i, value });
  });
  const min = Math.ceil(0.012 * area) - glass,
    max = Math.floor(0.048 * area) - glass;
  if (sheen.length > max) {
    for (const { i } of sheen.sort((a, b) => b.value - a.value).slice(Math.max(0, max))) ink[i] = 0x36;
  } else if (sheen.length < min) {
    for (const { i } of shadow.sort((a, b) => b.value - a.value).slice(0, min - sheen.length)) ink[i] = 0x38;
  }
}

function rifleTrim(grid) {
  rim(grid, true);
  dorsetTrim(grid);
}

function partsOf(id) {
  const dir = 'guns/' + id + '/',
    gun = require(here(dir, 'gun.js'));
  const rifle = ['m16', 'longwatch', 'barrage', 'horizon', 'firmament', 'warden', 'oracle'].includes(id);
  const detail = ['Jovian', 'Saturnian'].includes(maker(id))
    ? (grid) => rim(grid, true)
    : gun.thermal
      ? undefined
      : rifle
        ? rifleTrim
        : dorsetTrim;
  const base =
    id === 'oracle'
      ? [0.438, 0.035, 321]
      : id === 'firmament'
        ? [0.32, 0.061, 440]
        : id === 'solstice'
          ? [0.361, 0.034, 415]
          : id === 'sanguine'
            ? [0.3, 0.06, 490]
            : id === 'rouge'
              ? [0.395, 0.055, 397]
              : gun.pistol
                ? [0.36, 0.048, 1060]
                : gun.tips.Basic > 0.8
                  ? [0.36, 0.055, 419]
                  : gun.thermal
                    ? [0.3, 0.062, 598]
                    : [0.3, 0.061, 472];
  const [center, offset, ortho] = base;
  const pose = {
    R,
    T: [-center, offset, 0],
    ortho,
    mid: [320, 160],
    box: [-0.21, -0.32, -0.55, 0.21, 0.21, 1.5],
    f: 134,
    // An ordnance weapon's muzzle is burnt metal. On the others this stuff is a lamp's glass.
    burnt: maker(id) === 'Ordnance',
  };
  const parts = {};
  function layer(key, file, defines = {}, mount = [0, 0, 0]) {
    const shader = [
      '#define CLOSE 1',
      '#define INSPECT 1',
      ...Object.entries(defines).map(([k, v]) => '#define ' + k + ' ' + v),
      read('kit/solid.glsl'),
      ...(defines.RIFLE_PROFILE ? [read('kit/parts/rifle-grip.glsl')] : []),
      ...(file === dir + 'solid.glsl' ? sources(gun, file) : [file]).map(read),
    ].join('\n');
    parts[key] = { shader, mount };
  }
  // Longwatch's large factory brake comes off when a muzzle part is fitted.
  // Keep that choice independent of the scope or rail.
  for (const rail of [0, 1]) {
    const key = rail ? 'rail' : 'iron';
    const defines = { RAIL: rail, MOVED: 1 };
    if (rifle || maker(id) === 'Saturnian') defines.RIFLE_PROFILE = 1;
    layer(key, dir + 'solid.glsl', defines);
    if (id === 'longwatch') layer(key + '-bare', dir + 'solid.glsl', { ...defines, FITTED_MUZZLE: 1 });
  }
  for (const [key, seat] of Object.entries({
    dot: 'rail',
    optic: 'rail',
    scope: 'scopeRail',
    long: 'under',
    laser: 'light',
    silencer: 'muzzle',
    brake: 'muzzle',
  })) {
    const part = gun.fittings?.[key];
    if ((key === 'scope' && !part) || (gun.pistol && ['under', 'light'].includes(seat))) continue;
    const mount = gun.mounts[part?.seat || seat] || (seat === 'light' ? gun.mounts.under : undefined);
    layer(key, part?.file || 'kit/parts/' + key + '.glsl', seat === 'muzzle' ? { SIDE: 1 } : {}, mount);
  }
  const count = gun.thermal ? 1 : gun.pistol ? 2 : 3;
  for (const [key, defs] of Object.entries(mags).slice(0, count))
    layer(key, gun.mag ? dir + gun.mag.solid : 'kit/parts/mag.glsl', defs, gun.mounts.well);
  const rows = {};
  for (const sight of gun.fittings?.scope ? [0, 1, 2, 3] : [0, 1, 2])
    for (const barrel of [0, 1, 2])
      for (const grip of gun.pistol ? [0] : [0, 1, 2])
        for (let mag = 0; mag < count; mag++) {
          const keys = [
            (sight ? 'rail' : 'iron') + (barrel && id === 'longwatch' ? '-bare' : ''),
            ['', 'dot', 'optic', 'scope'][sight],
            ['', 'silencer', 'brake'][barrel],
            ['', 'long', 'laser'][grip],
            Object.keys(mags)[mag],
          ].filter(Boolean);
          const key = [sight, barrel, grip, mag].join('-');
          rows[key] = keys;
        }
  return { gun, pose, detail, parts, rows };
}
async function capture(id, layout = partsOf(id)) {
  const { gun, pose, detail, parts, rows } = layout;
  const layers = {};
  // A handgun under glass stands four whole pixels lower, for the optic's height. Its irons keep their place.
  const low = { ...pose, T: [pose.T[0], pose.T[1] - 20 / pose.ortho, 0] },
    stance = (row) => (gun.pistol && row[0] !== '0' ? low : pose);
  async function layer(key, pose) {
    const {
      shader,
      mount: [x, y, z],
    } = parts[key];
    const o = { ...pose, label: id + ' / ' + key, T: [pose.T[0] + z, pose.T[1] + y, -x] };
    const batch = { id: key, shader, poses: [o] };
    await bake(batch);
    const points = surfaces(sample(batch, 0));
    if (!points.length) throw Error('Missing solid ' + o.label);
    return { id: key, points };
  }
  for (const [key, keys] of Object.entries(rows)) {
    const at = stance(key),
      solids = [];
    for (const k of keys) solids.push((layers[k + at.T[1]] ??= await layer(k, at)));
    const scene = assemble(solids, { ...at, label: id + '/' + key });
    rows[key] = sizes.map(([w, h]) => project(scene, w, h, detail));
  }
  return { R, rows, ...(pose.burnt ? { burnt: true } : {}) };
}
async function write(id) {
  const bank = await capture(id);
  const icon = modelIcon(bank),
    coat = skinned(0, 0, maker(id));
  const folder = path.join(out, id);
  fs.mkdirSync(folder, { recursive: true });
  fs.mkdirSync(here('page/guns'), { recursive: true });
  for (const key of Object.keys(bank.rows)) {
    const [sight, barrel, grip, mag] = key.split('-').map(Number);
    const draw = icon({ coat, step: 0 }, { sight, barrel, grip, mag });
    for (const [i, [w, h]] of sizes.entries())
      fs.writeFileSync(path.join(folder, key + '-' + w + '.png'), png(Buffer.from(draw.px(i === 1)), w, h));
  }
  fs.writeFileSync(
    here('page/guns/' + id + '-inventory.js'),
    'GUNS.' + id + '.icon=modelIcon(' + JSON.stringify(bank) + ');\n',
  );
  console.log(id, Object.keys(bank.rows).length, 'loadouts at both native sizes');
}
// Workbench slot zero includes the factory scope. The campaign can issue Longwatch
// without glass. Render its slotted rail with the same trim, pose and legible side details.
async function longwatchRail() {
  const id = 'longwatch',
    layout = partsOf(id);
  const rows = Object.fromEntries(
    Object.entries(layout.rows)
      .filter(([key]) => key.startsWith('0-0-'))
      .map(([key, layers]) => [key, ['rail', ...layers.slice(1)]]),
  );
  const icon = modelIcon(await capture(id, { ...layout, rows }));
  const coat = skinned(0, 0, maker(id));
  const pictures = {};
  for (const key of Object.keys(rows)) {
    const [sight, barrel, grip, mag] = key.split('-').map(Number);
    const draw = icon({ coat, step: 0 }, { sight, barrel, grip, mag });
    pictures['0' + grip + mag] = png(Buffer.from(draw.px(false)), 128, 56).toString('base64');
  }
  return pictures;
}
module.exports = { partsOf, capture, write, longwatchRail, FOUNDERS };
if (require.main === module)
  (async () => {
    for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.values(FOUNDERS).flat()) await write(id);
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

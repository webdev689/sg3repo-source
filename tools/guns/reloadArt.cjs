// node tools/guns/reloadArt.cjs firearms.json firearms-fine.json [relief.json]
// node tools/guns/reloadArt.cjs firearms.json firearms-fine.json --merge relief.json
// Reuse the deployed hand, lens, trim, magazine and effect tiles. One bare
// receiver per distinct rig position supplies the half-pixel light field for
// every sight, hand, skin and frame clock. No 3D renderer runs in the game.
const fs = require('node:fs');
const path = require('node:path');
const z = require('node:zlib');
const rig = require('./reloadRig.cjs');
const { stand } = require('./kit/view.js');
const aimed = require('./kit/aimed.js');
const mesa = require('./kit/mesa.cjs');
const ink = require('./kit/ink.js');
const form = require('./kit/form.js');
const planes = require('./kit/planes.js');
const relief = require('./kit/relief.js');
const W = 384,
  H = 232;
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');

// One measurement at each fine texel centre. The standard 4x4 resolve averages
// together different normals at a crease and loses the single-pixel edge.
async function* measure({ id, model, frames }) {
  const html = read('kit/bake.html')
    .replace(/W\s*=\s*768,\s*H\s*=\s*488/, 'W=' + W + ',H=' + H)
    .replace('/ 4. - mid', '- mid');
  if (!html.includes('W=' + W + ',H=' + H) || !html.includes('gl_FragCoord.y) - mid'))
    throw Error('Reload camera changed');
  const src =
    '#define RAIL 1\n#define MOVED 1\n' +
    ['kit/solid.glsl', ...aimed.sources(model, 'guns/' + id + '/solid.glsl')].map(read).join('\n');
  const poses = frames.map((frame) => {
    const o = model.moves.poses[frame];
    return {
      ...stand(o),
      pull: o.pull,
      lift: o.lift,
      mid: [192, 108],
      f: 268,
      box: (o.pull && model.moves.bounds) || [-0.15, -0.28, -0.36, 0.15, 0.2, 1.46],
    };
  });
  for await (const { a, b, e } of mesa(html, src, poses)) {
    const surface = Buffer.alloc(W * H * 7);
    for (let i = 0; i < a.length; i += 4) {
      if (!a[i + 3]) continue;
      const j = ((H - 1 - Math.floor(i / (4 * W))) * W + ((i / 4) % W)) * 7;
      surface[j] = Math.round(a[i + 1] * 16);
      surface[j + 1] = Math.round(a[i] * 64);
      surface.writeUInt16LE(Math.round(Math.min(3, b[i + 3]) * 20000), j + 2);
      surface[j + 4] = Math.round(b[i + 1] * 60) + 60;
      surface[j + 5] = Math.round(b[i + 2] * 60) + 60;
      surface[j + 6] = Math.round(15 * e[i]) + (Math.round(15 * e[i + 1]) << 4);
    }
    yield surface;
  }
}

function paint(surface, pose) {
  if (surface.length !== W * H * 7) throw Error('Invalid reload camera');
  const cel = Array(W * H).fill(0);
  for (let i = 0, j = 0; i < cel.length; i++, j += 7) {
    if (!surface[j]) continue;
    const nx = (surface[j + 4] - 60) / 60,
      ny = (surface[j + 5] - 60) / 60;
    cel[i] = {
      k: surface[j] - 1,
      v: surface[j + 1] / 64,
      z: surface.readUInt16LE(j + 2) / 20000,
      n: [nx, ny, -Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))],
      ao: (surface[j + 6] & 15) / 15,
      sh: (surface[j + 6] >> 4) / 15,
    };
  }
  const t = ink.easel(cel, stand(pose), false, 2);
  form(t, ink, { up: 5, top: 1.9, lines: 1, base: -0.85, lamp: 2.2, shine: 3.1, as: pose.as && stand(pose.as) });
  planes(t, ink);
  relief(t, ink);
  t.tidy();
  const field = Buffer.alloc(W * H);
  for (let i = 0; i < field.length; i++) {
    const k = t.K[i],
      metal = k === ink.STEEL ? 1 : k === ink.PLATE ? 2 : k === ink.POLY ? 3 : 0;
    if (metal) field[i] = (metal << 3) | Math.round(t.S[i]);
  }
  return field;
}

async function bake(r, source = measure(r)) {
  const fields = [];
  for await (const surface of source) fields.push(paint(surface, r.model.moves.poses[r.frames[fields.length]]));
  if (fields.length !== r.frames.length) throw Error('Missing reload exposure for ' + r.id);
  return { poses: r.indices, film: z.deflateSync(Buffer.concat(fields), { level: 9 }).toString('base64') };
}
module.exports = { bake, paint };
if (require.main === module)
  (async () => {
    const [, , source, dest, option, extra] = process.argv;
    const merge = option === '--merge';
    const sidecar = merge ? extra : option;
    if (
      !source ||
      !dest ||
      (merge && !sidecar) ||
      path.resolve(source) === path.resolve(dest) ||
      (sidecar && [path.resolve(source), path.resolve(dest)].includes(path.resolve(sidecar)))
    )
      throw Error('Expected source and separate output atlas paths');
    const guns = JSON.parse(fs.readFileSync(source, 'utf8'));
    const reliefs = merge ? JSON.parse(fs.readFileSync(sidecar, 'utf8')) : {};
    for (const [name, g] of Object.entries(guns)) {
      const r = rig(name, g);
      if (merge) {
        const entry = reliefs[name];
        if (
          !entry ||
          JSON.stringify(entry.poses) !== JSON.stringify(r.indices) ||
          z.inflateSync(Buffer.from(entry.film, 'base64')).length !== r.frames.length * W * H
        )
          throw Error('Reload film does not match ' + name);
        g.relief = entry;
      } else g.relief = reliefs[name] = await bake(r);
      console.log(name, g.relief.film.length);
    }
    fs.writeFileSync(dest, JSON.stringify(guns));
    if (sidecar && !merge) fs.writeFileSync(sidecar, JSON.stringify(reliefs));
  })();

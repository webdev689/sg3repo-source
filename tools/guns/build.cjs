// build.cjs [gun ...] : draws every picture of every gun and packs it for the page. A gun is its solid
// (guns/<name>/solid.glsl), its gun.js; the kit gives the camera, the light, the parts, the aimed views and the
// moves.
const fs = require('fs'),
  surfaces = require('./kit/ready.cjs'),
  zlib = require('zlib'),
  bake = require('./kit/bake.cjs'),
  ink = require('./kit/ink.js'),
  form = require('./kit/form.js'),
  relief = require('./kit/relief.js'),
  planes = require('./kit/planes.js'),
  { stand } = require('./kit/view.js'),
  straight = require('./kit/straight.js'),
  aimed = require('./kit/aimed.js'),
  { READY, POSES, PULLED, carried } = require('./kit/poses.js'),
  P = (n) => __dirname + '/' + n;
// The inventory's own view: square from the right, muzzle right, at one of two scales, pixels to the metre, about the
// rear sight's foot.
const SIDES = [150, 104].map((ortho, side) => ({
  R: stand({ turn: [90] }).R,
  T: [0, 0, 0],
  name: 'side',
  ortho,
  side,
  mid: [ortho * 0.286, 24],
  box: [-0.15, -0.28, -0.36, 0.15, 0.2, 1.46],
  fireAt: [9, 9, 9],
}));
// All a gun may set. The camera, the light and the moves are the kit's, the same for all.
const KNOWN = [
  'name',
  'eye',
  'icon',
  'feel',
  'starts',
  'span',
  'brace',
  'hands',
  'guardAngles',
  'longAngles',
  'thumb',
  'mounts',
  'mag',
  'port',
  'tips',
  'slants',
  'ink',
  'variant',
  'clasps',
  'moves',
  'glass',
  'aim',
  'scope',
  'ready',
  'pistol',
  'thermal',
  'fittings',
  'pump',
];
// `glass`: the ink of a scope that is the gun's own, laid on in every picture. `aim`: that scope before the eye
// (kit/aimed.js). `scope`: its name, its zoom, and what stays in focus in it, as the game's `scopes` has it.
// `clasps`: its own magazines to the hand, one for each. `moves`: its own reload, where that is not the rifle's
// (guns/barrage/moves.js), and `ink`, a last pass over its pictures. `variant`: whose numbers of the game's own it
// plays with, where they are not the Sentry's.
const PARTS = {
  scope: [null, 'scopeRail'],
  dot: ['kit/parts/dot', 'rail'],
  optic: ['kit/parts/optic', 'rail'],
  long: ['kit/parts/long', 'under'],
  laser: ['kit/parts/laser', 'light'],
  silencer: ['kit/parts/silencer', 'muzzle'],
  brake: ['kit/parts/brake', 'muzzle'],
};
const GLASS = { dot: require('./kit/parts/dot.js'), optic: require('./kit/parts/optic.js') };
const MAGS = require('./kit/mags.js'),
  LIT = { up: 5, top: 1.9, lines: 1, base: -0.85, lamp: 2.2, shine: 3.1 },
  FIRE = [-0.03, 0.05, 0.95],
  BOX = [-0.15, -0.28, -0.36, 0.15, 0.2, 1.46];
// The ready view is one more picture of the moves, drawn and lit as they are.
const posed = (o) =>
    Object.entries(o).map(([name, p]) => {
      const s = stand(p);
      return {
        ...s,
        name,
        ...(p.pull && { pull: p.pull }),
        ...(p.as && { as: stand(p.as) }),
        fireAt: FIRE.map((v, i) => v + s.T[i]),
        box: BOX,
      };
    }),
  standard = { ...posed({ ready: READY })[0], as: stand(POSES.b2) };
// A part that stands elsewhere on this gun is moved with the gun's own axes.
const on = (s, [x, y, z]) => ({
  ...s,
  ...(s.as && { as: on(s.as, [x, y, z]) }),
  T: s.R.map((r, i) => r[0] * x + r[1] * y + r[2] * z + s.T[i]),
});
// Stuff and tone, depth, and how the lamp above and the fire at the muzzle strike it: four bytes a pixel, only the
// box it fills.
const pack = (rows, h) => {
  let x0 = 192,
    y0 = h,
    x1 = -1,
    y1 = -1;
  rows.slice(0, 192 * h).forEach((q, i) => {
    if (!q) return;
    const x = i % 192,
      y = (i / 192) | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  });
  if (x1 < 0) return { box: [0, 0, 0, 0], px: '' };
  const w = x1 - x0 + 1,
    n = y1 - y0 + 1,
    b = Buffer.alloc(w * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < w; x++) {
      const q = rows[(y + y0) * 192 + x + x0];
      if (!q || !q[2]) continue;
      const i = (y * w + x) * 4,
        z = Math.max(1, Math.min(65535, Math.round(q[2] * 3e4)));
      b[i] = q[0] | (Math.round(q[1] * 2) << 4);
      b[i + 1] = z & 255;
      b[i + 2] = z >> 8;
      b[i + 3] = Math.round(Math.min(1, q[3]) * 15) | (Math.round(Math.min(1, q[4]) * 15) << 4);
    }
  return { box: [x0, y0, w, n], px: b.toString('base64') };
};
async function build(name, output) {
  const dir = 'guns/' + name + '/',
    sides = {},
    gun = require(P(dir + 'gun.js')),
    still = gun.ready ? { ...posed({ ready: gun.ready })[0], as: stand(gun.ready) } : standard,
    side = name === 'test' ? SIDES : [],
    { ms, poses = POSES, pulled = PULLED, reload = [] } = gun.moves || {},
    moved = posed(poses),
    calm = gun.moves?.ink || planes,
    off = [],
    ready = {},
    moves = {},
    aims = {},
    jobs = [];
  const finish = (id, glass, detail, calm) => (j, o, c) => {
    const rest = o.name === 'ready',
      t = ink.easel(c, o, false, output ? surfaces.viewport.scale : 1);
    // The perspective check is calibrated to the original picture. Both outputs share the same poses.
    if (rest && !output) off.push(...straight(id, c, o, gun.slants));
    if (o.ortho) {
      c.forEach((q, i) => {
        if (q && i < t.Z.length) t.Z[i] = q.z - 1.2;
      });
      t.flat = o.ortho;
    }
    form(t, ink, o.ortho ? { up: 5, top: 1.9, lines: 1 } : { ...LIT, as: o.as });
    if (rest && detail) detail(t, ink);
    if (!rest && !o.ortho && calm) calm(t, ink, o.name);
    if (o.ortho) {
      t.tidy();
      (sides[id] ??= [])[o.side] = t.rows().map((q, i) => (i % 192 < 128 && i < 192 * 56 ? q : 0));
      return;
    }
    relief(t, ink);
    if (glass) glass(t, ink);
    t.tidy();
    rest ? (ready[id] = t.rows()) : ((moves[id] ??= {})[o.name] = t.rows());
  };
  for (const rail of [0, 1])
    jobs.push({
      src: aimed.sources(gun, dir + 'solid.glsl').map(P),
      define: { RAIL: rail, MOVED: 1 },
      layer: rail ? 'rail' : 'iron',
      poses: [
        still,
        ...moved.map((s) => ({
          ...s,
          lift: poses[s.name].lift,
          // A hinged upper can swing outside the normal march bounds.
          box: s.pull && gun.moves?.bounds ? gun.moves.bounds : s.box,
        })),
        ...side,
      ],
      done: finish(rail ? 'rail' : 'iron', rail ? null : gun.glass, gun.ink, calm),
    });
  for (const id in PARTS) {
    const part = gun.fittings?.[id];
    if ((id === 'scope' && !part) || (gun.pistol && ['long', 'laser'].includes(id))) continue;
    const [f, at] = PARTS[id],
      m = gun.mounts[part?.seat || at] || (at === 'light' && gun.mounts.under) || [0, 0, 0];
    for (const [define, poses] of [
      [{}, [still, ...moved]],
      [{ SIDE: 1 }, side],
    ])
      if (poses.length)
        jobs.push({
          define,
          src: [P(part?.file || f + '.glsl')],
          poses: poses.map((s) => {
            // The upper carries its fittings through the break. The optic and handguard stay on the frame.
            if (gun.moves?.fore && s.pull && (at === 'muzzle' || at === 'light'))
              return on({ ...s, ...carried(s, gun.moves.fore(s.pull)) }, m);
            return on(s, gun.pump && id === 'long' && s.pull ? [m[0], m[1], m[2] - s.pull] : m);
          }),
          done: finish(id, part ? part.ready : GLASS[id]),
        });
  }
  for (const id in MAGS) {
    if ((gun.thermal && id !== 'basic') || (gun.pistol && id === 'light')) continue;
    const seated = Object.keys(poses)
      .filter((k) => /^(spin|brace|turn)/.test(k))
      .map((k) => [k, 'in']);
    const seat = [
      ...new Map([...reload.filter((r) => r[1]), ...seated].map((r) => [r[0] + '-' + r[1], r])).values(),
    ].map(([g, m]) => ({
      ...on(
        carried(
          moved.find((s) => s.name === g),
          pulled[m],
        ),
        gun.mounts.well,
      ),
      name: g + '-' + m,
      ...(poses[g].pull && gun.mag?.turns && { pull: poses[g].pull }),
      box: BOX,
      fireAt: [9, 9, 9],
    }));
    seat.push(on({ ...still, ...carried(still, PULLED.in), as: carried(still.as, PULLED.in) }, gun.mounts.well));
    jobs.push({
      src: [P(gun.mag ? dir + gun.mag.solid : 'kit/parts/mag.glsl')],
      define: MAGS[id],
      layer: 'mag ' + id,
      poses: [...seat, ...side.map((s) => on(s, gun.mounts.well))],
      done: finish('mag ' + id, null, gun.mag?.ink, calm),
    });
  }
  jobs.push(
    ...aimed.jobs(gun, dir + 'solid.glsl', P, (id, rows, faults) => {
      aims[id] = rows;
      off.push(...faults);
    }),
  );
  for (const k in gun) if (!KNOWN.includes(k)) throw Error(name + '/gun.js: ' + k + " is not a gun's to set");
  if (output) await surfaces.draw(name, gun, jobs, output);
  else await bake(jobs, (j, o, c) => j.done(j, o, c));
  if (off.length) throw Error(name + ' is out of perspective:\n' + off.join('\n'));
  if (output) return surfaces.save(name, ready, output);
  const stands = Object.fromEntries(
    moved.map((s) => [
      s.name,
      {
        R: s.R.map((r) => r.map((v) => +v.toFixed(5))),
        T: s.T.map((v) => +v.toFixed(5)),
        ...(s.pull && { pull: s.pull }),
      },
    ]),
  );
  const P1 = Object.fromEntries(Object.entries(ready).map(([k, v]) => [k, pack(v, 116)])),
    A1 = Object.fromEntries(Object.entries(aims).map(([k, v]) => [k, pack(v, gun.aim?.rows || 108)])),
    M1 = Object.fromEntries(
      Object.entries(moves).map(([k, v]) => [
        k,
        Object.fromEntries(Object.entries(v).map(([n, r]) => [n, pack(r, 116)])),
      ]),
    );
  fs.mkdirSync(P('out/' + name), { recursive: true });
  for (const [d, o] of [
    ['ready', ready],
    ['aim', aims],
  ])
    for (const k in o) fs.writeFileSync(P(`out/${name}/${d}-${k}.json`), JSON.stringify(o[k]));
  for (const k in moves)
    for (const n in moves[k]) fs.writeFileSync(P(`out/${name}/move-${k}-${n}.json`), JSON.stringify(moves[k][n]));
  const packed = zlib.deflateRawSync(JSON.stringify({ stands, parts: M1 }), { level: 9 }).toString('base64');
  fs.mkdirSync(P('page/guns'), { recursive: true });
  // The page plays the same poses the pictures were drawn from.
  fs.copyFileSync(P('kit/poses.js'), P('page/guns/poses.js'));
  fs.copyFileSync(P('kit/model-icon.js'), P('page/guns/model-icon.js'));
  fs.writeFileSync(
    P(`page/guns/${name}.js`),
    `// Written by build.cjs. Each picture: stuff and tone in one byte, depth in two, 30000 to the metre, and the lamp's and the fire's light in one.\n(globalThis.GUNS??={}).${name}={feel:${gun.feel},${gun.clasps ? `clasps:[${gun.clasps.map(({ gap, ...c }) => `{gap:${gap},...${JSON.stringify(c)}}`)}],` : ''}...${JSON.stringify({ name: gun.name, ready: gun.ready, thermal: gun.thermal, pistol: gun.pistol, pump: gun.pump, tips: gun.tips, port: gun.port, starts: gun.starts, mounts: gun.mounts, span: gun.span, brace: gun.brace, hands: gun.hands, guardAngles: gun.guardAngles, longAngles: gun.longAngles, thumb: gun.thumb, variant: gun.variant, moving: gun.moves && { ms, pulled, reload, vents: gun.moves.vents }, scope: gun.scope, aimRows: gun.aim?.rows, eyes: aimed.eyes(gun) })},\nparts:${JSON.stringify(P1)},\naims:${JSON.stringify(A1)},\nsides:${JSON.stringify(name !== 'test' ? null : Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, v.map((r) => pack(r, 56))])))}}\n`,
  );
  fs.writeFileSync(
    P(`page/guns/${name}-moves.js`),
    `// Written by build.cjs: the same, for every picture of its moves, deflated.\nGUNS.${name}.moves=${JSON.stringify(packed)}\n`,
  );
  console.log(
    name,
    Object.keys(ready).length,
    'parts,',
    Object.values(moves).reduce((a, m) => a + Object.keys(m).length, 0),
    'moved,',
    ((fs.statSync(P(`page/guns/${name}.js`)).size / 1024) | 0) + ' KB +',
    ((fs.statSync(P(`page/guns/${name}-moves.js`)).size / 1024) | 0) + ' KB',
  );
}
(async () => {
  const selected = process.argv.slice(2);
  if (selected[0] === '--ready') {
    const output = selected[1];
    if (!output) throw Error('Usage: node build.cjs --ready directory [gun ...]');
    const all = surfaces.armory();
    const names = selected.length > 2 ? selected.slice(2) : all;
    for (const id of names) if (!all.includes(id)) throw Error('Unknown armory gun: ' + id);
    for (const id of names) await build(id, output);
    return;
  }
  const ids = selected.length
    ? selected
    : fs.readdirSync(P('guns')).filter((name) => fs.existsSync(P('guns/' + name + '/gun.js')));
  for (const id of ids) {
    await build(id);
    if (id !== 'test') await require('./inventory.cjs').write(id);
  }
  if (ids.some((id) => id !== 'test')) await require('./attachments/build.cjs').build();
})().catch((e) => {
  console.error(String(e.stack || e).slice(0, 1800));
  process.exit(1);
});

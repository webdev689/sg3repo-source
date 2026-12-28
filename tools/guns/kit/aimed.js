// The aimed views. Each is the gun's own model and the sight on it, never a drawing apart: the one lens brought up
// close behind the sight, square to the bore, so that every long edge runs to the crosshair. The gun goes under its
// iron sight as RAIL 0 and under glass as RAIL 1, both with AIMED set.
const path = require('node:path'),
  magazines = require('./mags.js'),
  ink = require('./ink.js'),
  { stand, F } = require('./view.js'),
  light = require('./shade.js'),
  straight = require('./straight.js'),
  { W } = ink,
  H = 108;
const GLASS = {
  dot: { file: 'kit/parts/dot.glsl', ...require('./parts/dot.aim.js') },
  optic: { file: 'kit/parts/optic.glsl', ...require('./parts/optic.aim.js') },
};
const glass = (gun, id) => {
  const part = gun.fittings?.[id],
    aim = part?.aim || GLASS[id];
  if (!aim) return;
  const mount = gun.mounts[part?.seat || 'rail'] || [0, 0, 0];
  return { ...aim, local: aim.eye, eye: aim.eye.map((v, i) => v + mount[i]) };
};
const eyes = (gun) => ({
  iron: gun.aim?.eye || gun.eye,
  dot: glass(gun, 'dot').eye,
  optic: glass(gun, 'optic').eye,
  ...(gun.fittings?.scope ? { scope: glass(gun, 'scope').eye } : {}),
});
// A gun whose own sight is a scope sets its own eye and what is placed there by the pixel (`aim`). What is placed by
// the pixel, once the solids stand. put(x,y,stuff,tone,depth); spot: a point of the gun in the picture, metres off
// the sight line and off the eye.
const spot = (x, y, d) => [96 + (F * x) / d, 54 - (F * y) / d];
const bead = ({ put }) => {
  for (const x of [95, 96]) {
    put(x, 53, ink.BEAD, 7);
    put(x, 54, ink.BEAD, 7);
    put(x, 55, ink.STEEL, 0);
  }
};
// jobs(gun, its solid, done): what bake.cjs is to draw. done(name, rows, faults) is called for each picture; the gun
// under a sight comes apart from the sight, for it takes the player's colour.
// A shared rail and its iron stay on the receiver in every projection.
const sources = (gun, solid) => (gun.aim?.solid ? [gun.aim.solid, solid] : [solid]);
const jobs = (gun, solid, P, write) =>
  Object.entries(eyes(gun)).flatMap(([id, eye]) => {
    // Reticle coordinates stay on the original 108-row field. Only the
    // physical layers continue below it when a sight kicks upwards.
    const N = W * (gun.aim?.rows || H);
    const done = (key, rows, faults) => {
      if (!gun.pistol) return write(key, rows, faults);
      // A handgun's sights sit eight rows below centre before the range crops to the mark.
      write(
        key,
        rows.map((_, p) => (p < 8 * W ? 0 : rows[p - 8 * W])),
        faults,
      );
    };
    const layers = [],
      s = {
        R: stand().R,
        T: eye.map((v) => -v || 0),
        name: id,
        box: [-0.15, -0.28, -0.36, 0.15, 0.2, 1.46],
        fireAt: [0, 0.02, 0.95],
        fine: 1,
      },
      g = glass(gun, id),
      want = g ? 2 : 1;
    const end = () => {
      const K = Array(N).fill(-1),
        S = Array(N).fill(0),
        Z = Array(N).fill(99),
        own = Array(N).fill(g ? 1 : 0);
      layers.forEach((t, n) => {
        for (let i = 0; i < N; i++) {
          if (t.K[i] < 0) continue;
          const clear = t.K[i] === ink.LENS;
          if (K[i] >= 0 && (clear || (K[i] !== ink.LENS && t.Z[i] > Z[i]))) continue;
          K[i] = t.K[i];
          S[i] = t.S[i];
          Z[i] = t.Z[i];
          own[i] = n;
        }
      });
      const near4 = (i) => [i - 1, i + 1, i - W, i + W].filter((j) => j >= 0 && j < N),
        f = {
          W,
          H,
          K,
          S,
          Z,
          near4,
          rim: (i) => near4(i).some((j) => K[j] < 0),
          put: (x, y, k, s, z = 0.02) => {
            if (x < 0 || y < 0 || x >= W || y >= H) return;
            const i = y * W + x;
            K[i] = k;
            S[i] = Math.max(0, Math.min(7, s));
            Z[i] = z;
            own[i] = g ? 1 : 0;
          },
        };
      // Stock handgun marks are projected after material shading, with no physical bead.
      if (g || !gun.pistol) (g ? g.ink : gun.aim?.ink || bead)(f, ink, spot);
      const row = (n) =>
          K.map((k, i) => {
            if (k < 0 || own[i] !== n) return 0;
            const c = layers[n].cel[i];
            return [k, S[i], +Z[i].toFixed(4), c ? c.lamp : 0.2, c ? c.fire : 0.1];
          }),
        faults = layers.flatMap((t, n) =>
          straight(
            id + ' aimed',
            t.cel.map((c, i) => (i < N && own[i] === n && K[i] >= 0 ? c : 0)),
            s,
            n ? g.slants : gun.slants,
          ),
        );
      if (g) done(id + ' gun', row(0), []);
      done(id, row(g ? 1 : 0), faults);
    };
    const draw = (n) => (j, o, c) => {
      const t = ink.easel(c, o);
      light(t, ink);
      t.tidy();
      layers[n] = t;
      if (layers.filter(Boolean).length === want) end();
    };
    // A pack above the bore is visible through the rear gate. Bake it
    // with the same eye and depth as the barrel fittings for each frame.
    const packs = (gun.mag?.aimed || []).map((key) => [
      'mag ' + key,
      { seat: 'well', file: path.join(path.dirname(solid), gun.mag.solid), define: magazines[key] },
    ]);
    const extras = Object.entries(gun.fittings || {})
      .concat(packs)
      .filter(([, p]) => !p.aim)
      .map(([key, part]) => {
        const seat = gun.mounts[part.seat];
        const pose = { ...s, T: s.T.map((v, i) => v + seat[i]) };
        return {
          src: [P(part.file)],
          define: { CLOSE: 1, AIMED: 1, ...part.define },
          poses: [pose],
          done: (j, o, c) => {
            const t = ink.easel(c, o);
            light(t, ink);
            t.tidy();
            done(id + ' ' + key, t.rows().slice(0, N), straight(id + ' ' + key, c, o, part.slants));
          },
        };
      });
    return [
      ...extras,
      {
        src: sources(gun, solid).map(P),
        define: { RAIL: g ? 1 : 0, MOVED: 1, AIMED: 1, CLOSE: 1 },
        poses: [s],
        done: draw(0),
      },
      ...(g
        ? [
            {
              src: [P(g.file)],
              define: { CLOSE: 1 },
              poses: [g.local ? { ...s, T: g.local.map((v) => -v || 0) } : s],
              done: draw(1),
            },
          ]
        : []),
    ];
  });
module.exports = { jobs, eyes, sources };

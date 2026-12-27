// Carmine uses the common Crimson muzzle fittings. Its open rear gate and
// front emitter are part of the slide. Both hands stay on the same grip throughout the cycle.
const { PULLED, jumps } = require('../../kit/poses.js');
const { dot, optic, silencer, brake } = require('../claret/fittings.js');
// The shared ready camera points straight down +Z. Place the grip by
// translation alone. A barrel fitting must not reorient the receiver.
const about = [0, -0.036, 0.133];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x / 1000, y / 1000, z / 1000],
  lift,
});
const ready = at(0, 0, 0, 46.1, 46, -7);
// Shift both palms left with the vent. Never release the fore-cell or
// bring the rear gate up across the mark.
const poses = {
  dip: at(-3.5, -4.8, -2, 35, 45, -12),
  cant: at(-7.5, -7, -7, 19, 44, -22),
  catch: at(-12, -9, -12, -2, 43, -31, 0.33),
  open: at(-12.5, -10, -13, -7, 44, -32, 0.78),
  kick: at(-12, -13, -14, -4, 38, -35, 1),
  settle: at(-12.5, -11, -14, -7, 42, -31, 1),
  close: at(-12, -11, -13, -4, 41, -31, 0.42),
  seal: at(-11, -10, -11, 3, 42, -31),
  recover: at(-4.5, -5.6, -5, 29, 44, -14),
  home: ready,
  ...jumps(ready),
};
const holds = [
  ['dip', 2, 0, 0.65],
  ['cant', 3, 0, 0.78],
  ['catch', 2, 0, 0.97],
  ['open', 1, 1, 1],
  ['kick', 1, 2, 1],
  ['settle', 2, 3, 0.91],
  ['settle', 2, 4, 0.78],
  ['settle', 2, 5, 0.53],
  ['settle', 2, 6, 0.32],
  ['settle', 2, 8, 0.18],
  ['close', 2, 10, 0.06],
  ['seal', 2, 12, 0],
  ['recover', 2, 0, 0],
  ['home', 2, 0, 0],
];
const reload = [],
  vents = [],
  cut = (i) => Math.round((i * 1000) / 27);
for (const [key, count, age, heat] of holds)
  for (let n = 0; n < count; n++) {
    const lift = poses[key].lift || 0,
      i = reload.length;
    reload.push([key, 'in', null, cut(i + 1) - cut(i)]);
    vents.push(heat || age || lift ? { age, heat, lift } : 0);
  }
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Carmine',
  ink: planes,
  pistol: true,
  variant: 8,
  ready,
  fittings: { dot, optic, silencer, brake },
  // The flanks of the .35 mm deep scores are deliberately angled.
  slants: { 'serrated cell face': [0.234, 0.283] },
  eye: [0, 0.062, -0.19],
  port: [0.029, 0.003, 0.286],
  tips: { Basic: 0.424, Silencer: 0.94, 'Muzzle brake': 0.755 },
  mounts: { muzzle: [0, 0, -0.32], hand: [0, 0, 0.182], well: [0, 0, 0], under: [0, 0, 0], rail: [0, 0.0108, 0.118] },
  starts: { guard: { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 100 } },
  // The owner's own numbers for the right hand and the left.
  brace: {
    trigger: { along: -28 },
    support: { along: 14, knuckles: -8, thumb: 5, out: 9 },
  },
  feel: (q) => box(q, -0.0215, 0.0215, -0.017, 0.037, 0.134, 0.379, 0.004),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { poses, pulled: PULLED, reload, vents, ink: planes },
};

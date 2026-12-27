// Carmine uses the common Crimson muzzle fittings. Its open rear gate and
// front emitter are part of the slide. Both hands hold it.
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
// Two hands take it over to the left. As the vent bursts open the left one lets go, and the gun is thrown down in the
// right hand and rocks there; the left closes on it again as the vent shuts. The rear gate stays below the mark.
const poses = {
  dip: at(-1.5, -1.5, 1.5, 41, 48, -9),
  cant: at(-7.5, -8, -9, 19, 43, -22),
  catch: at(-12, -9.5, -15, -2, 43, -31, 0.33),
  open: at(-12.5, -10, -18, -7, 44, -32, 0.78),
  kick: at(-10, -17, -23, 0, 31, -41, 1),
  settle: at(-12.5, -11, -19, -7, 42, -31, 1),
  close: at(-12, -9, -14, -4, 44, -29, 0.42),
  seal: at(-9, -14, -9, 6, 36, -34),
  bounce: at(-7, -6, -6, 17, 46, -23),
  recover: at(-3, -4, -3, 33, 45, -13),
  home: ready,
  ...jumps(ready),
};
const holds = [
  // stand, pictures, steam, heat, hand off
  ['dip', 2, 0, 0.65],
  ['cant', 3, 0, 0.78],
  ['catch', 2, 0, 0.97],
  ['open', 1, 1, 1, 1],
  ['kick', 2, 2, 1, 1],
  ['settle', 2, 3, 0.91, 1],
  ['settle', 2, 4, 0.78, 1],
  ['settle', 2, 5, 0.53, 1],
  ['settle', 1, 6, 0.32, 1],
  ['settle', 2, 8, 0.18, 1],
  ['close', 2, 10, 0.06],
  ['seal', 2, 12, 0],
  ['bounce', 1, 0, 0],
  ['recover', 2, 0, 0],
  ['home', 1, 0, 0],
];
const purge = require('../../kit/purge.js')(poses, holds, () => null);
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
  moves: { ...purge, pulled: PULLED, ink: planes },
};

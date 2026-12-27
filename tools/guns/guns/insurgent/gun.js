// Insurgent holds its fore-end while a pair of cheek shutters run forward.
// All motion is authored in exposures, including the single pressure kick.
const { PULLED, READY } = require('../../kit/poses.js');
const about = [0, -0.088, -0.038];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x, y, z].map((v, i) => v / 1000 + READY.shift[i]),
  lift,
});
const poses = {
  dip: at(0.5, 1.4, 2.6, 0, 3, -2),
  cant: at(-2.4, -4, -14, 3, -8, 7),
  catch: at(-4, -4.9, -22, 4, -9, 11, 0.42),
  open: at(-4.4, -5, -25, 4, -8, 11, 0.88),
  kick: at(-3.1, -8.6, -29, 7, -18, 1, 1),
  settle: at(-4.4, -5.1, -24, 4, -8, 11, 1),
  close: at(-3.9, -4.1, -18, 4, -5, 10, 0.38),
  seal: at(-2.6, -7.6, -12, 3, -19, 1),
  bounce: at(-2, -1.8, -9, 2, -2, 6),
  recover: at(-1, -1.8, -4, 1, -3, 3),
  home: READY,
};
// The front lifts, goes over and is thrown down as the vents burst open. The left hand lets go of the hot guard, and
// takes it again as they shut.
const holds = [
  // stand, pictures, steam, heat, hand off
  ['dip', 2, 0, 0.68],
  ['cant', 2, 0, 0.75],
  ['cant', 1, 0, 0.82, 0.4],
  ['catch', 2, 0, 0.96, 0.8],
  ['open', 1, 1, 1, 1],
  ['kick', 2, 2, 1, 1],
  ['settle', 2, 3, 0.94, 1],
  ['settle', 2, 4, 0.76, 1],
  ['settle', 2, 5, 0.58, 1],
  ['settle', 2, 7, 0.36, 1],
  ['settle', 1, 9, 0.16, 0.7],
  ['close', 2, 10, 0.07, 0.3],
  ['seal', 2, 12, 0],
  ['bounce', 1, 0, 0],
  ['recover', 2, 0, 0],
  ['home', 1, 0, 0],
];
const purge = require('../../kit/purge.js')(poses, holds);
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Insurgent',
  ink: planes,
  variant: 6,
  fittings: require('./fittings.js'),
  eye: [0, 0.076, -0.086],
  port: [0.039, 0.001, 0.093],
  tips: { Basic: 0.527, Silencer: 1.043, 'Muzzle brake': 0.858 },
  mounts: {
    rail: [0, 0.028, 0],
    under: [0, -0.05, 0.078],
    laser: [-0.011, 0.016, 0.102],
    muzzle: [0, 0, -0.217],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.03, 0],
  },
  span: [0.295, 0.371],
  thumb: 0.044,
  starts: {
    guard: { along: 90, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: -7, round: 40, twist: 10, off: -10, arm: 20, fingers: 90 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.029, 0.029, -0.078, 0.033, -0.012, 0.506, 0.018),
      tube([q[0], q[1] + 0.064, q[2]], 0.0165, 0.02, 0.5),
      tube(q, 0.0216, 0.501, 0.527),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { ...purge, pulled: PULLED, ink: planes },
};

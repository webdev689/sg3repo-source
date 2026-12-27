// Two-stage purge, carried low at the shoulder. All durations are integer
// holds. The 1.8s frame samples the same 2.4s sequence on its 15Hz clock.
const { PULLED, READY } = require('../../kit/poses.js');
const about = [0, -0.078, -0.02];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x, y, z].map((v, i) => v / 1000 + READY.shift[i]),
  lift,
});
const poses = {
  dip: at(0.4, 1.2, 2.4, -2, 3, -2),
  cant: at(-2, -4.2, -13, 0, -9, 12),
  catch: at(-4, -5, -21, 2, -10, 19, 0.36),
  open: at(-4.4, -5, -24, 2, -8, 20, 0.84),
  kick: at(-3.2, -8.6, -28, 5, -18, 8, 1),
  settle: at(-4.4, -5.2, -23, 2, -8, 20, 1),
  close: at(-3.8, -4.2, -18, 2, -5, 18, 0.45),
  seal: at(-2.6, -7.8, -12, 1, -18, 6),
  bounce: at(-2, -2, -9, 0, -1, 12),
  recover: at(-0.9, -1.8, -4, -1, -3, 6),
  home: READY,
};
// The front lifts, goes over and is thrown down as the vents burst open. The left hand lets go of the hot guard, and
// takes it again as they shut.
const holds = [
  // stand, pictures, steam, heat, hand off
  ['dip', 2, 0, 0.68],
  ['cant', 2, 0, 0.75],
  ['cant', 2, 0, 0.81, 0.35],
  ['catch', 2, 0, 0.98, 0.8],
  ['open', 1, 1, 1, 1],
  ['kick', 2, 2, 1, 1],
  ['settle', 2, 3, 0.96, 1],
  ['settle', 2, 4, 0.82, 1],
  ['settle', 2, 5, 0.69, 1],
  ['settle', 2, 6, 0.54, 1],
  ['settle', 2, 7, 0.43, 1],
  ['settle', 2, 8, 0.28, 1],
  ['settle', 2, 9, 0.14, 0.7],
  ['close', 2, 10, 0.06, 0.3],
  ['seal', 2, 12, 0],
  ['bounce', 2, 0, 0],
  ['recover', 3, 0, 0],
  ['home', 2, 0, 0],
];
const purge = require('../../kit/purge.js')(poses, holds);
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Sanguine',
  ink: planes,
  variant: 3,
  fittings: require('./fittings.js'),
  // The top of the accumulator rolls into its nose at two different radii.
  slants: { 'cell casting shoulder': [0.159, 0.162], 'steel seat shoulder': [0.171, 0.174] },
  eye: [0, 0.076, -0.133],
  port: [0.042, 0.008, 0.104],
  tips: { Basic: 0.671, Silencer: 1.187, 'Muzzle brake': 1.002 },
  mounts: {
    rail: [0, 0.013, 0],
    under: [0, -0.037, 0.045],
    laser: [-0.01, 0.023, 0.17],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.038, 0],
    muzzle: [0, 0, -0.073],
  },
  span: [0.232, 0.36],
  thumb: 0.046,
  starts: {
    guard: { along: 75, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: -7, round: 40, twist: 10, off: -10, arm: 20, fingers: 90 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.0315, 0.0315, -0.066, -0.014, 0.125, 0.38, 0.016),
      box(q, -0.0294, 0.0294, -0.062, 0.041, 0.103, 0.553, 0.016),
      box(q, -0.048, 0.048, -0.176, -0.049, 0.055, 0.177, 0.016),
      tube(q, 0.0272, 0.546, 0.671),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { ...purge, pulled: PULLED, ink: planes },
};

// Rouge. Squeeze out the heat through the sleeve ahead of the optical bridge.
// The shoulder and support hand stay planted while the barrel dips away.
const { PULLED, READY } = require('../../kit/poses.js');
const about = [0, -0.078, -0.02];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x, y, z].map((v, i) => v / 1000 + READY.shift[i]),
  lift,
});
const poses = {
  dip: at(0.4, 1.2, 2.2, 0, 3, -2),
  cant: at(-1.9, -3.6, -11, -3, -9, 14),
  catch: at(-2.4, -4.8, -17, -7, -9, 26, 0.35),
  open: at(-2.8, -4.8, -20, -8, -7, 32, 0.79),
  kick: at(-1.8, -8, -24, -5, -19, 20, 1),
  settle: at(-2.9, -4.8, -19, -8, -7, 32, 1),
  close: at(-2.2, -3.8, -15, -7, -5, 27, 0.44),
  seal: at(-1.4, -7, -9, -5, -17, 10),
  bounce: at(-1.2, -1.6, -7, -3, -3, 13),
  recover: at(-0.7, -1.6, -3, -1, -3, 5),
  home: READY,
};
// The front lifts, goes over and is thrown down as the vents burst open. The left hand lets go of the hot guard, and
// takes it again as they shut.
const holds = [
  // stand, pictures, steam, heat, hand off
  ['dip', 2, 0, 0.77],
  ['cant', 1, 0, 0.84],
  ['cant', 1, 0, 0.9, 0.4],
  ['catch', 2, 0, 0.99, 0.8],
  ['open', 1, 1, 1, 1],
  ['kick', 2, 2, 1, 1],
  ['settle', 2, 3, 0.95, 1],
  ['settle', 2, 4, 0.86, 1],
  ['settle', 2, 5, 0.7, 1],
  ['settle', 2, 7, 0.45, 1],
  ['settle', 2, 8, 0.23, 1],
  ['settle', 2, 9, 0.12, 0.7],
  ['close', 2, 10, 0.05, 0.3],
  ['seal', 2, 12, 0],
  ['bounce', 1, 0, 0],
  ['recover', 2, 0, 0],
  ['home', 2, 0, 0],
];
const purge = require('../../kit/purge.js')(poses, holds);
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Rouge',
  ink: planes,
  variant: 4,
  fittings: require('./fittings.js'),
  eye: [0, 0.07, -0.143],
  port: [0.035, 0.01, 0.125],
  tips: { Basic: 0.92, Silencer: 1.436, 'Muzzle brake': 1.251 },
  mounts: {
    rail: [0, 0.015, 0],
    scopeRail: [0, 0, 0.03],
    under: [0, -0.045, 0.01],
    laser: [-0.001, 0.005, 0.126],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.046, 0],
    muzzle: [0, 0, 0.176],
  },
  span: [0.3, 0.458],
  thumb: 0.042,
  starts: {
    guard: { along: 84, round: 18, twist: 7, off: -4, arm: 11, fingers: 100 },
    long: { along: -7, round: 40, twist: 10, off: -10, arm: 20, fingers: 90 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.0198, 0.0198, -0.07, -0.034, 0.175, 0.545, 0.012),
      box(q, -0.0258, 0.0258, -0.052, 0.036, -0.072, 0.304, 0.012),
      box(q, -0.0236, 0.0236, -0.16, -0.045, 0.052, 0.146, 0.012),
      tube(q, 0.0286, 0.296, 0.412),
      tube(q, 0.0168, 0.409, 0.783),
      tube(q, 0.026, 0.778, 0.92),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { ...purge, pulled: PULLED, ink: planes },
};

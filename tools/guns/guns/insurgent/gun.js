// Insurgent holds its fore-end while a pair of cheek shutters run forward.
// All motion is authored in exposures, including the single pressure kick.
const { PULLED } = require('../../kit/poses.js');
const READY = { turn: [0, 0, 0], shift: [0.027, 0.006, 0.02] };
const about = [0, -0.088, -0.038];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x / 1000, y / 1000, z / 1000],
  lift,
});
const poses = {
  dip: at(-0.4, -1, -3, 27, 3, 22),
  cant: at(-2, -3.1, -10, 30, 0, 27),
  catch: at(-3.8, -4.4, -17, 31, -2, 31, 0.42),
  open: at(-4, -4.7, -19, 31, -2, 31, 0.88),
  kick: at(-3.7, -6.5, -20, 32, -5, 26, 1),
  settle: at(-4, -4.8, -19, 31, -2, 31, 1),
  close: at(-3.8, -4.4, -16, 31, -1, 29, 0.38),
  seal: at(-3, -5.2, -14, 30, -4, 25),
  recover: at(-1.4, -2.5, -7, 28, 1, 23),
  home: READY,
};
// Pose, exposures, exhaust age, heat. Rifled resamples to 23 discrete holds.
const holds = [
  ['dip', 2, 0, 0.68],
  ['cant', 3, 0, 0.82],
  ['catch', 2, 0, 0.96],
  ['open', 1, 1, 1],
  ['kick', 1, 2, 1],
  ['settle', 2, 3, 0.94],
  ['settle', 2, 4, 0.76],
  ['settle', 2, 5, 0.58],
  ['settle', 2, 7, 0.36],
  ['settle', 2, 9, 0.16],
  ['close', 2, 10, 0.07],
  ['seal', 2, 12, 0],
  ['recover', 2, 0, 0],
  ['home', 2, 0, 0],
];
const reload = [],
  vents = [],
  boundary = (i) => Math.round((1000 * i) / 27);
for (const [id, count, age, heat] of holds)
  for (let n = 0; n < count; n++) {
    const lift = poses[id].lift || 0,
      i = reload.length;
    reload.push([id, 'in', 'own', boundary(i + 1) - boundary(i)]);
    vents.push(heat || age || lift ? { age, heat, lift } : 0);
  }
module.exports = {
  name: 'Insurgent',
  variant: 6,
  ready: READY,
  fittings: require('./fittings.js'),
  eye: [0, 0.0695, -0.086],
  port: [0.039, 0.001, 0.093],
  tips: { Basic: 0.527, Silencer: 1.043, 'Muzzle brake': 0.858 },
  mounts: {
    rail: [0, 0.028, 0],
    under: [0, -0.085, -0.035],
    laser: [-0.019, 0.016, 0.102],
    muzzle: [0, 0, -0.217],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.038, 0],
  },
  span: [0.295, 0.371],
  thumb: 0.049,
  starts: {
    guard: { along: 80, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: 10, round: 15, twist: 4, off: -8, arm: 8, fingers: 94 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.043, 0.043, -0.111, -0.042, 0.248, 0.411, 0.006),
      box(q, -0.039, 0.039, -0.038, 0.033, -0.012, 0.506, 0.006),
      tube([q[0], q[1] + 0.064, q[2]], 0.019, 0.02, 0.5),
      tube(q, 0.026, 0.501, 0.527),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { poses, pulled: PULLED, reload, vents },
};

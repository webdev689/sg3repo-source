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
  dip: at(-0.4, -1, -3, 0, -3, 2),
  cant: at(-2, -3.1, -10, 3, -6, 7),
  catch: at(-3.8, -4.4, -17, 4, -8, 11, 0.42),
  open: at(-4, -4.7, -19, 4, -8, 11, 0.88),
  kick: at(-3.7, -6.5, -20, 5, -11, 6, 1),
  settle: at(-4, -4.8, -19, 4, -8, 11, 1),
  close: at(-3.8, -4.4, -16, 4, -7, 9, 0.38),
  seal: at(-3, -5.2, -14, 3, -10, 5),
  recover: at(-1.4, -2.5, -7, 1, -5, 3),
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
  moves: { poses, pulled: PULLED, reload, vents, ink: planes },
};

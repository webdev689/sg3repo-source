// Two-stage purge, carried low at the shoulder. All durations are integer
// holds. The 1.8s frame samples the same 2.4s sequence on its 15Hz clock.
const { PULLED } = require('../../kit/poses.js');
const READY = { turn: [0, 0, 0], shift: [0.014, 0.001, 0.03] };
const about = [0, -0.078, -0.02];
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x / 1000, y / 1000, z / 1000],
  lift,
});
const poses = {
  dip: at(-0.3, -1, -2, 10, 0, 32),
  cant: at(-1.7, -3.3, -9, 14, -6, 42),
  catch: at(-3.8, -4.6, -16, 16, -8, 49, 0.36),
  open: at(-4, -4.7, -18, 16, -7, 50, 0.84),
  kick: at(-3.7, -6.6, -19, 17, -10, 44, 1),
  settle: at(-4, -4.9, -17.8, 16, -7, 50, 1),
  close: at(-3.7, -4.5, -16, 16, -6, 47, 0.45),
  seal: at(-3.1, -5.4, -14, 15, -8, 42),
  recover: at(-1.2, -2.6, -7, 12, -3, 38),
  home: READY,
};
// pose, hold, exhaust frame, residual heat
const holds = [
  ['dip', 2, 0, 0.68],
  ['cant', 4, 0, 0.81],
  ['catch', 2, 0, 0.98],
  ['open', 2, 1, 1],
  ['kick', 1, 2, 1],
  ['settle', 2, 3, 0.96],
  ['settle', 2, 4, 0.82],
  ['settle', 2, 5, 0.69],
  ['settle', 2, 6, 0.54],
  ['settle', 2, 7, 0.43],
  ['settle', 2, 8, 0.28],
  ['settle', 2, 9, 0.14],
  ['close', 2, 10, 0.06],
  ['seal', 3, 12, 0],
  ['recover', 4, 0, 0],
  ['home', 2, 0, 0],
];
const reload = [],
  vents = [],
  boundary = (i) => Math.round((1000 * i) / 36);
for (const [id, count, age, heat] of holds)
  for (let n = 0; n < count; n++) {
    const lift = poses[id].lift || 0,
      i = reload.length;
    reload.push([id, 'in', 'own', boundary(i + 1) - boundary(i)]);
    vents.push(heat || age || lift ? { age, heat, lift } : 0);
  }
module.exports = {
  name: 'Sanguine',
  variant: 3,
  ready: READY,
  fittings: require('./fittings.js'),
  // The top of the accumulator rolls into its nose at two different radii.
  slants: { 'cell casting shoulder': [0.159, 0.162], 'steel seat shoulder': [0.171, 0.174] },
  eye: [0, 0.076, -0.133],
  port: [0.042, 0.008, 0.104],
  tips: { Basic: 0.671, Silencer: 1.187, 'Muzzle brake': 1.002 },
  mounts: {
    rail: [0, 0.013, 0],
    under: [0, -0.055, -0.04],
    laser: [-0.017, 0.023, 0.17],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.038, 0],
    muzzle: [0, 0, -0.073],
  },
  span: [0.232, 0.294],
  thumb: 0.04,
  starts: {
    guard: { along: 16, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: -30, round: 31, twist: 4, off: -16, arm: 8, fingers: 94 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.045, 0.045, -0.081, -0.014, 0.125, 0.317, 0.009),
      box(q, -0.042, 0.042, -0.062, 0.041, 0.103, 0.553, 0.005),
      box(q, -0.048, 0.048, -0.176, -0.049, 0.055, 0.177, 0.015),
      tube(q, 0.034, 0.546, 0.671),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { poses, pulled: PULLED, reload, vents },
};

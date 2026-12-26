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
  dip: at(-0.3, -1, -2, -4, -1, 2),
  cant: at(-1.7, -3.3, -9, 0, -7, 12),
  catch: at(-3.8, -4.6, -16, 2, -9, 19, 0.36),
  open: at(-4, -4.7, -18, 2, -8, 20, 0.84),
  kick: at(-3.7, -6.6, -19, 3, -11, 14, 1),
  settle: at(-4, -4.9, -17.8, 2, -8, 20, 1),
  close: at(-3.7, -4.5, -16, 2, -7, 17, 0.45),
  seal: at(-3.1, -5.4, -14, 1, -9, 12),
  recover: at(-1.2, -2.6, -7, -2, -4, 8),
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
  moves: { poses, pulled: PULLED, reload, vents, ink: planes },
};

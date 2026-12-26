// Vent at low ready. Pivot at the grip, just above the wrist. Positive pitch
// and a sweep across the bore would put the front blade in the sightline.
const { PULLED } = require('../../kit/poses.js');
const READY = { turn: [0, 0, 0], shift: [0.022, 0.026, 0.009] };
const about = [0, -0.078, -0.02];
// The M16 rig reuses a stand while the hands or other parts change. Here both
// hands stay on the grip. Each stand is a complete pose, with no in-betweens.
//                         yaw, pitch, roll, offset in mm, shutter lift
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x / 1000, y / 1000, z / 1000],
  lift,
});
const poses = {
  dip: at(-0.3, -1.2, -2.1, 22, 21, 11),
  cant: at(-1.6, -3.9, -9.6, 24, 13, 22),
  catch: at(-3.3, -5.2, -15.3, 26, 8, 30, 0.43),
  open: at(-3.6, -5.1, -16.2, 26, 9, 31, 0.91),
  kick: at(-3.2, -7.3, -17.6, 27, 3, 25, 1),
  settle: at(-3.7, -5.4, -15.9, 25, 9, 31, 1),
  close: at(-3.2, -4.8, -14.2, 25, 12, 28, 0.31),
  seal: at(-3.1, -5.6, -13.2, 24, 9, 25),
  recover: at(-1.6, -2.9, -7.3, 23, 18, 16),
  home: READY,
};
// Both fitted durations have 23 exposures on the game's 15 Hz reload clock.
// Counts below are holds, not subdivisions of a lerp. At pressure release the
// gun kicks for one exposure, then stays fixed as only the heat and steam step.
const holds = [
  // stand, exposures, exhaust age, heat
  ['dip', 2, 0, 0.76],
  ['cant', 3, 0, 0.9],
  ['catch', 1, 0, 1],
  ['open', 1, 1, 1],
  ['kick', 1, 2, 1],
  ['settle', 2, 3, 0.91],
  ['settle', 2, 5, 0.68],
  ['settle', 2, 7, 0.41],
  ['settle', 1, 9, 0.19],
  ['close', 2, 10, 0.05],
  ['seal', 2, 12, 0],
  ['recover', 3, 0, 0],
  ['home', 1, 0, 0],
];
const reload = [],
  vents = [];
const slots = holds.reduce((n, h) => n + h[1], 0);
const boundary = (i) => Math.round((1000 * i) / slots);
for (const [id, count, age, heat] of holds) {
  const lift = poses[id].lift || 0;
  for (let n = 0; n < count; n++) {
    const i = reload.length;
    reload.push([id, 'in', 'own', boundary(i + 1) - boundary(i)]);
    vents.push(heat || age || lift ? { age, heat, lift } : 0);
  }
}
module.exports = {
  name: 'Claret',
  variant: 0,
  ready: READY,
  fittings: require('./fittings.js'),
  // The .75 mm corner on the rubber recess at the rear of each vent bank.
  slants: { 'vent gasket roundover': [0.039, 0.0405] },
  eye: [0, 0.0655, -0.094],
  port: [0.035, 0.012, 0.099],
  tips: { Basic: 0.514, Silencer: 1.03, 'Muzzle brake': 0.845 },
  mounts: {
    under: [0, -0.053, -0.04],
    laser: [-0.019, 0.011, 0],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.038, 0],
    muzzle: [0, 0, -0.23],
  },
  span: [0.235, 0.374],
  thumb: 0.048,
  starts: {
    guard: { along: 20, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: -30, round: 31, twist: 4, off: -16, arm: 8, fingers: 94 },
  },
  feel: (q) =>
    Math.min(
      tube([q[0], q[1] + 0.04, q[2]], 0.04, 0.163, 0.43),
      box(q, -0.037, 0.037, -0.033, 0.029, -0.056, 0.426, 0.004),
      box(q, -0.031, 0.031, -0.066, -0.023, 0.042, 0.165, 0.004),
      tube(q, 0.03, 0.424, 0.514),
      tube([q[2] - 0.108, q[1] + 0.08, q[0]], 0.054, -0.044, 0.044),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { poses, pulled: PULLED, reload, vents },
};

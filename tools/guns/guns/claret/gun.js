// Vent at low ready. Pivot at the grip, just above the wrist. Positive pitch
// and a sweep across the bore would put the front blade in the sightline.
const { PULLED, READY } = require('../../kit/poses.js');
const about = [0, -0.078, -0.02];
// The M16 rig reuses a stand while the hands or other parts change. Here both
// hands stay on the grip. Each stand is a complete pose, with no in-betweens.
//                         yaw, pitch, roll, offset in mm, shutter lift
const at = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x, y, z].map((v, i) => v / 1000 + READY.shift[i]),
  lift,
});
const poses = {
  dip: at(0.5, 1.4, 2.5, 0, 3, -3),
  cant: at(-2, -4.6, -14, 3, -16, 13),
  catch: at(-3.6, -5.6, -22, 5, -19, 21, 0.43),
  open: at(-4, -5.4, -25, 5, -17, 22, 0.91),
  kick: at(-2.8, -9, -29, 8, -29, 10, 1),
  settle: at(-4, -5.6, -24, 4, -17, 22, 1),
  close: at(-3.4, -4.4, -19, 3, -12, 21, 0.31),
  seal: at(-2.6, -8, -12, 2, -26, 8),
  bounce: at(-1.8, -2, -9, 2, -5, 12),
  recover: at(-1, -1.8, -4, 1, -5, 6),
  home: READY,
};
// The front lifts, goes over and is thrown down as the vents burst open. The left hand lets go of the hot guard, and
// takes it again as they shut.
const holds = [
  // stand, pictures, steam, heat, hand off
  ['dip', 2, 0, 0.76],
  ['cant', 2, 0, 0.84],
  ['cant', 1, 0, 0.9, 0.4],
  ['catch', 1, 0, 1, 0.8],
  ['open', 1, 1, 1, 1],
  ['kick', 2, 2, 1, 1],
  ['settle', 2, 3, 0.91, 1],
  ['settle', 2, 5, 0.68, 1],
  ['settle', 2, 7, 0.41, 1],
  ['close', 2, 10, 0.05, 0.4],
  ['seal', 2, 12, 0],
  ['bounce', 1, 0, 0],
  ['recover', 2, 0, 0],
  ['home', 1, 0, 0],
];
const purge = require('../../kit/purge.js')(poses, holds);
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Claret',
  ink: planes,
  variant: 0,
  fittings: require('./fittings.js'),
  // The .75 mm corner on the rubber recess at the rear of each vent bank, and the casing's rounded rear corner.
  slants: { 'vent gasket roundover': [0.039, 0.0405], 'casing roundover': [-0.046, -0.0435] },
  eye: [0, 0.0655, -0.094],
  port: [0.035, 0.012, 0.099],
  tips: { Basic: 0.514, Silencer: 1.03, 'Muzzle brake': 0.845 },
  mounts: {
    under: [0, -0.05, 0.034],
    laser: [-0.008, 0.016, 0],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.038, 0],
    muzzle: [0, 0, -0.23],
  },
  span: [0.235, 0.374],
  thumb: 0.048,
  starts: {
    guard: { along: 20, round: 9, twist: 5, off: -4, arm: 10, fingers: 100 },
    long: { along: -7, round: 40, twist: 10, off: -10, arm: 20, fingers: 90 },
  },
  feel: (q) =>
    Math.min(
      0.68 * tube([q[0] / 0.68, q[1] + 0.04, q[2]], 0.04, 0.163, 0.43),
      box(q, -0.0252, 0.0252, -0.033, 0.029, -0.056, 0.426, 0.004),
      box(q, -0.0211, 0.0211, -0.066, -0.023, 0.042, 0.165, 0.004),
      tube(q, 0.024, 0.424, 0.514),
      tube([q[2] - 0.108, q[1] + 0.08, q[0]], 0.054, -0.044, 0.044),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { ...purge, pulled: PULLED, ink: planes },
};

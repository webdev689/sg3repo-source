// Warden. The breech, front sight and barrel tip as one. The grip, rail
// and large lower loop stay with the right hand throughout the break.
const aim = require('../../kit/jovian-iron.js');
const moves = require('./moves.js');
module.exports = {
  name: 'Warden',
  variant: 6,
  eye: aim.eye,
  aim,
  fittings: require('../../kit/jovian-sights.js'),
  mag: { solid: 'mag.glsl' },
  moves,
  clasps: moves.clasps,
  ink: moves.ink,
  span: [0.305, 0.45],
  guardAngles: [-28, 42],
  // Further roll hides the bionic fingers behind the deep cooling bed.
  longAngles: [-70, 115],
  thumb: 0.047,
  starts: {
    guard: { along: 46, round: 10, twist: 15, off: -5, arm: 8, fingers: 100 },
    long: { along: -7, round: 22, twist: 22, off: -8, arm: 8, fingers: 100 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.034, 0.034, -0.032, 0.036, 0.208, 0.724, 0.006),
      box(q, -0.03, 0.03, -0.099, -0.038, 0.148, 0.652, 0.006),
      box(q, -0.033, 0.033, -0.1, -0.033, 0.493, 0.654, 0.005),
    ),
  mounts: {
    hand: [0, -0.042, 0],
    cradle: [0, -0.042, 0],
    under: [0, -0.073, 0],
    well: [0, 0, 0.245],
    light: [-0.013, 0.023, 0.069],
    muzzle: [0, 0, -0.031],
    rail: [0, 0.005, 0],
  },
  port: [-0.036, 0, 0.026],
  slants: { 'breech lid roundover': [-0.035, -0.0275] },
  tips: { Basic: 0.724, Silencer: 1.229, 'Muzzle brake': 1.044 },
};

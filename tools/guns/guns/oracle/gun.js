const aim = require('../../kit/jovian-iron.js');
const moves = require('./moves.js');
const nozzle = 0.44;
module.exports = {
  name: 'Oracle',
  variant: 4,
  eye: aim.eye,
  aim,
  fittings: require('./fittings.js'),
  mag: { solid: 'mag.glsl' },
  moves,
  clasps: moves.clasps,
  ink: moves.ink,
  span: [0.306, 0.439],
  guardAngles: [-27, 48],
  longAngles: [-70, 115],
  thumb: 0.047,
  starts: {
    guard: { along: 77, round: 9, twist: 13, off: -4, arm: 8, fingers: 100 },
    long: { along: -7, round: 22, twist: 22, off: -8, arm: 8, fingers: 100 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.031, 0.031, -0.052, 0.031, 0.174, 0.65, 0.005),
      box(q, -0.026, 0.026, -0.061, -0.042, 0.235, 0.572, 0.005),
      box(q, -0.029, 0.029, -0.149, -0.043, 0.066, 0.234, 0.007),
      box(q, -0.03, 0.03, -0.092, -0.032, 0.488, 0.66, 0.004),
    ),
  tips: { Basic: 1.195, Silencer: nozzle + 1.26, 'Muzzle brake': nozzle + 1.075 },
  port: [-0.034, 0.004, 0.141],
  slants: { 'top plate edge': [-0.0165, -0.0105] },
  mounts: {
    rail: [0, 0.005, 0],
    hand: [0, -0.035, 0],
    cradle: [0, -0.017, 0],
    well: [0, 0, -0.287],
    under: [0, -0.034, 0.018],
    light: [-0.007, 0.016, 0.049],
    muzzle: [0, 0, nozzle],
  },
};

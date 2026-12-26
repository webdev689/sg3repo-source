// The heavy frame carries its shrouded pressure block ahead of the trigger.
// Keep the same eye, rail and glass across the Jovian long guns.
const aim = require('../../kit/jovian-iron.js');
const moves = require('./moves.js');
module.exports = {
  name: 'Firmament',
  variant: 2,
  eye: aim.eye,
  aim,
  fittings: require('../../kit/jovian-sights.js'),
  mag: { solid: 'mag.glsl' },
  moves,
  clasps: moves.clasps,
  ink: moves.ink,
  span: [0.303, 0.433],
  // Past this roll the accumulator hides even the wrist of the support hand.
  guardAngles: [-28, 42],
  longAngles: [-70, 145],
  thumb: 0.047,
  starts: {
    guard: { along: 47, round: 12, twist: 15, off: -5, arm: 8, fingers: 100 },
    long: { along: -7, round: 22, twist: 22, off: -8, arm: 8, fingers: 100 },
  },
  // The support hand cups the stepped underside between the feed and the skid.
  feel: (q) =>
    Math.min(
      box(q, -0.033, 0.033, -0.067, 0.036, 0.188, 0.722, 0.006),
      box(q, -0.026, 0.026, -0.083, -0.049, 0.25, 0.726, 0.006),
      box(q, -0.031, 0.031, -0.119, -0.059, 0.478, 0.756, 0.005),
      box(q, -0.03, 0.03, -0.179, -0.055, 0.097, 0.241, 0.005),
    ),
  mounts: {
    hand: [0, -0.042, 0],
    cradle: [0, -0.044, 0],
    under: [0, -0.057, 0],
    well: [0, 0, 0.064],
    bolt: [-0.053, -0.006, 0.128],
    light: [-0.011, 0.021, 0.067],
    muzzle: [0, 0, 0.023],
    rail: [0, 0.005, 0],
  },
  port: [-0.041, -0.006, 0.128],
  tips: { Basic: 0.778, Silencer: 1.283, 'Muzzle brake': 1.098 },
};

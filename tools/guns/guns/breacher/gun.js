// The Breacher keeps the kit's sights, muzzle fittings and grips. The laser clamps to the fixed shroud.
// The long grip and the support hand ride the pump, which draws back in the last part of the reload.
const planes = require('../../kit/planes.js');
module.exports = {
  name: 'Breacher',
  ink: planes,
  variant: 6,
  pump: true,
  mag: { solid: 'mag.glsl' },
  moves: { ...require('./moves.js'), ink: planes },
  eye: [0, 0.064, -0.088],
  // The palm bridges the channels between ribs. The corners are rounded where the thumb meets the shield.
  feel: (q) =>
    Math.min(
      box(q, -0.026, 0.026, -0.042, 0.009, 0.258, 0.476, 0.01),
      box(q, -0.021, 0.021, -0.033, 0.023, 0.174, 0.48, 0.008),
      tube(q, 0.013, 0.48, 0.694),
      tube([q[0], q[1] + 0.034, q[2]], 0.0125, 0.48, 0.667),
    ),
  starts: {
    guard: { along: 39, round: 29, twist: 23, off: -6, arm: 4, fingers: 100 },
    long: { along: -7, round: 19, twist: 25, off: -16, arm: 8, fingers: 100 },
  },
  span: [0.3, 0.431],
  thumb: 0.043,
  mounts: {
    under: [0, -0.015, 0.001],
    light: [0.004, -0.004, -0.023],
    muzzle: [0, 0, -0.05],
    well: [0, 0, 0],
  },
  port: [0.019, 0.001, 0.115],
  tips: { Basic: 0.694, Silencer: 1.21, 'Muzzle brake': 1.01 },
  // A shallow cassette just ahead of the guard, cupped underneath, with the thumb along its rear edge.
  clasps: [
    {
      gap: (q) => box(q, -0.015, 0.015, -0.072, -0.029, 0.07, 0.16, 0.003),
      mid: [0, -0.059, 0],
    },
    {
      gap: (q) => box(q, -0.016, 0.016, -0.106, -0.029, 0.07, 0.16, 0.003),
      mid: [0, -0.093, 0],
    },
    {
      gap: (q) => box(q, -0.013, 0.013, -0.065, -0.029, 0.07, 0.16, 0.003),
      mid: [0, -0.052, 0],
    },
  ].map((c) => ({
    ...c,
    across: 1,
    span: [0.105, 0.128],
    thumb: 0.031,
    move: { along: 0, round: 22, twist: 18, off: -2, arm: 0, fingers: 1 },
  })),
};

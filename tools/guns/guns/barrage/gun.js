// Barrage: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'Barrage',
  variant: 3,
  ink: require('./ink.js'),
  mag: { solid: 'mag.glsl' },
  moves: { ...require('./moves.js'), ink: require('../../kit/planes.js') },
  icon: 'icon.js',
  eye: [0, 0.0655, -0.075],
  feel: (q) =>
    Math.min(
      box(q, -0.0235, 0.0235, -0.029, 0.012, 0.224, 0.47, 0.004),
      box(q, -0.015, 0.015, -0.029, 0.0225, 0.224, 0.47, 0.004),
      tube(q, 0.0118, 0.47, 0.66),
      box(q, -0.0305, 0.0305, -0.064, 0.0225, -0.044, 0.216, 0.003),
    ),
  starts: {
    guard: { along: 26, round: 25, twist: 25, off: -13, arm: -10, fingers: 81 },
    long: { along: 1, round: 59, twist: 25, off: -16, arm: -1, fingers: 60 },
  },
  span: [0.27, 0.45],
  // Its magazines to the hand, and how it takes them: the drum is carried on the palm by its rim, the boxes in the
  // fist.
  clasps: [
    {
      gap: (q) => tube([q[0], q[1] + 0.136, q[2] - 0.106], 0.054, -0.036, 0.036),
      across: 1,
      mid: [0, -0.136, 0],
      span: [0.095, 0.11],
      thumb: 0.058,
      move: { along: 0, round: 18, twist: 35, off: -1, arm: 0, fingers: 1 },
    },
    {
      gap: (q) => box(q, -0.0228, 0.0228, -0.23, -0.096, 0.069, 0.143, 0.003),
      mid: [0, -0.175, 0.106],
      move: { along: 0, round: 30, twist: 20, off: -2, arm: 0, fingers: 1 },
    },
    {
      gap: (q) => box(q, -0.0118, 0.0118, -0.19, -0.056, 0.077, 0.135, 0.003),
      mid: [0, -0.155, 0.106],
      move: { along: 0, round: 30, twist: 20, off: -2, arm: 0, fingers: 1 },
    },
  ],
  mounts: {
    under: [0, 0, 0.03],
    muzzle: [0, 0, -0.084],
    well: [0, 0, 0],
    bolt: [-0.034, -0.005, 0.008],
    hand: [0, -0.018, 0],
  },
  port: [0.024, -0.004, 0.1],
  tips: { Basic: 0.671, Silencer: 1.176, 'Muzzle brake': 0.991 },
};

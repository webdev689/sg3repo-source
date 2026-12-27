// The Lobber, an ordnance weapon: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'Lobber',
  variant: 3,
  mag: { solid: 'mag.glsl', turns: true, aimed: ['basic'], ink: require('./ink.js') },
  // Down the ladder its bead is the mission's own, which rides where a grenade would land.
  aim: { rows: 116, ink: () => {} },
  moves: require('./moves.js'),
  eye: [0, 0.064, -0.075],
  slants: { stock: [-0.3, -0.03] },
  feel: (q) =>
    Math.min(
      box(q, -0.027, 0.027, -0.044, 0.006, 0.322, 0.438, 0.008),
      tube(q, 0.0285, 0.29, 0.62),
      box(q, -0.033, 0.034, -0.062, 0.028, 0.27, 0.296, 0.004),
      box(q, 0.007, 0.037, -0.056, 0.026, -0.048, 0.17, 0.003),
    ),
  starts: {
    guard: { along: 60, round: 22, twist: 20, off: -8, arm: -8, fingers: 92 },
    long: { along: 60, round: 22, twist: 20, off: -8, arm: -8, fingers: 92 },
  },
  guardAngles: [-10, 45],
  span: [0.33, 0.42],
  thumb: 0.04,
  clasps: [0, 1, 2].map(() => ({
    gap: (q) => tube([q[0] + 0.002, q[1] + 0.04, q[2] - 0.219], 0.0565, -0.05, 0.05),
    across: 1,
    mid: [-0.002, -0.04, 0],
    span: [0.215, 0.23],
    thumb: 0.061,
    move: { along: 0, round: 18, twist: 35, off: -1, arm: 0, fingers: 1 },
  })),
  mounts: { under: [0, 0, 0.03], muzzle: [0, 0, -0.084], well: [0, 0, 0], hand: [-0.02, -0.018, 0] },
  port: [0.03, -0.02, 0.1],
  tips: { Basic: 0.636, Silencer: 1.1, 'Muzzle brake': 0.92 },
};

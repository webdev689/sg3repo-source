// The Flamethrower, an ordnance weapon: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'Flamethrower',
  variant: 3,
  mag: { solid: 'mag.glsl' },
  moves: require('./moves.js'),
  eye: [0, 0.0655, -0.075],
  slants: { stock: [-0.3, -0.03] },
  feel: (q) =>
    Math.min(
      box(q, -0.022, 0.022, -0.052, -0.01, 0.27, 0.42, 0.008),
      tube(q, 0.0335, 0.242, 0.468),
      box(q, -0.029, 0.026, -0.05, 0.027, -0.046, 0.228, 0.003),
      tube([q[0] + 0.031, q[1] - 0.0245, q[2]], 0.0045, -0.03, 0.562),
    ),
  starts: {
    guard: { along: 60, round: 22, twist: 22, off: -10, arm: -8, fingers: 92 },
    long: { along: 60, round: 22, twist: 22, off: -10, arm: -8, fingers: 92 },
  },
  guardAngles: [0, 40],
  span: [0.3, 0.4],
  thumb: 0.044,
  clasps: [0, 1, 2].map(() => ({
    gap: (q) => tube([q[0] + 0.016, q[1] + 0.064, q[2] - 0.188], 0.0445, -0.088, 0.085),
    across: 1,
    mid: [-0.016, -0.064, 0],
    span: [0.18, 0.2],
    thumb: 0.05,
    move: { along: 0, round: 20, twist: 30, off: -1, arm: 0, fingers: 1 },
  })),
  mounts: { under: [0, 0, 0.03], muzzle: [0, 0, -0.084], well: [0, 0, 0], hand: [0, -0.018, 0] },
  port: [0.03, -0.02, 0.1],
  tips: { Basic: 0.592, Silencer: 1.1, 'Muzzle brake': 0.92 },
};

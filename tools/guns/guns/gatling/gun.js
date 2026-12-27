// The Gatling, an ordnance weapon: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'Gatling',
  variant: 3,
  ink: require('./ink.js'),
  mag: { solid: 'mag.glsl' },
  moves: require('./moves.js'),
  eye: [0, 0.0655, -0.075],
  feel: (q) =>
    Math.min(
      box(q, -0.035, 0.035, -0.045, 0.012, 0.22, 0.43, 0.014),
      tube(q, 0.0345, 0.118, 0.66),
      box(q, -0.029, 0.029, -0.05, 0.006, 0.118, 0.22, 0.004),
      box(q, -0.0275, 0.0275, -0.056, 0.017, -0.044, 0.116, 0.003),
    ),
  starts: {
    guard: { along: 20, round: 25, twist: 22, off: -8, arm: -8, fingers: 90 },
    long: { along: 20, round: 25, twist: 22, off: -8, arm: -8, fingers: 90 },
  },
  span: [0.24, 0.36],
  thumb: 0.046,
  clasps: [0, 1, 2].map(() => ({
    gap: (q) => tube([q[0], q[1] + 0.13, q[2] - 0.106], 0.0576, -0.048, 0.048),
    across: 1,
    mid: [0, -0.13, 0],
    span: [0.095, 0.11],
    thumb: 0.062,
    move: { along: 0, round: 18, twist: 35, off: -1, arm: 0, fingers: 1 },
  })),
  mounts: {
    under: [0, 0, 0.03],
    muzzle: [0, 0, -0.084],
    well: [0, 0, 0],
    bolt: [-0.03, -0.005, 0.03],
    hand: [0, -0.018, 0],
  },
  port: [0.03, -0.02, 0.1],
  tips: { Basic: 0.665, Silencer: 1.176, 'Muzzle brake': 0.991 },
};

// The test gun: this file and its solid are the whole of it. It reloads as the M16 does.
module.exports = {
  name: 'Test gun',
  moves: require('../m16/moves.js'),
  eye: [0, 0.064, -0.075],
  feel: (q) =>
    Math.min(
      box(q, -0.02, 0.02, -0.012, 0.012, -0.03, 0.33, 0.002),
      box(q, -0.012, 0.012, -0.0215, 0.0292, -0.03, 0.33, 0.002),
      tube(q, 0.0118, 0.33, 0.444),
      box(q, -0.0174, 0.0174, -0.19, -0.018, 0.072, 0.16, 0.002),
    ),
  starts: {
    guard: { along: -12, round: 60, twist: 25, off: -16, arm: 5, fingers: 100 },
    long: { along: -30, round: 31, twist: 4, off: -16, arm: 8, fingers: 94 },
  },
  span: [0.222, 0.3],
  thumb: 0.033,
  mounts: { under: [0, 0.006, -0.11], muzzle: [0, 0, -0.3], well: [0, 0, 0.01], hand: [0, -0.005, 0.013] },
  port: [0.02, 0.004, 0.08],
  tips: { Basic: 0.455, Silencer: 0.96, 'Muzzle brake': 0.775 },
};

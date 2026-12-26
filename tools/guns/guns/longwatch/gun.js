// Longwatch: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'Longwatch',
  ink: require('./ink.js'),
  glass: require('./glass.js'),
  aim: require('./aim.js'),
  scope: { name: 'Sniper scope', zoom: 2.25, glass: [50, 50, 50] },
  mag: { solid: 'mag.glsl' },
  moves: require('./moves.js'),
  icon: 'icon.js',
  variant: 4,
  eye: [0, 0.078, -0.1],
  // The handguard's cut corners are soft to the hand, so that the thumb rolls round them.
  feel: (q) => {
    const a = box(q, -0.0265, 0.0265, -0.034, 0.0245, 0.236, 0.54, 0.01),
      b = box(
        [(q[0] + q[1]) * 0.7071, (q[1] - q[0]) * 0.7071, q[2]],
        -0.0353,
        0.0268,
        -0.0353,
        0.0268,
        0.236,
        0.54,
        0.01,
      );
    return Math.min(Math.max(a, b) + Math.max(0, 0.012 - Math.abs(a - b)) ** 2 / 0.048, tube(q, 0.0135, 0.54, 0.8));
  },
  starts: {
    guard: { along: 26, round: 25, twist: 25, off: -13, arm: -10, fingers: 94 },
    long: { along: 1, round: 40, twist: 25, off: -16, arm: -1, fingers: 94 },
  },
  span: [0.275, 0.5],
  thumb: 0.045,
  // Its magazines to the hand, which goes under them: the foot in the palm, the fingers up one side and the thumb up
  // the other.
  clasps: [
    {
      gap: (q) => box(q, -0.0175, 0.0175, -0.161, -0.056, 0.069, 0.187, 0.003),
      across: 1,
      mid: [0, -0.139, 0],
      span: [0.11, 0.145],
      thumb: 0.034,
      move: { along: 0, round: 24, twist: 20, off: -2, arm: 0, fingers: 1 },
    },
    {
      gap: (q) => box(q, -0.019, 0.019, -0.233, -0.056, 0.067, 0.189, 0.003),
      across: 1,
      mid: [0, -0.21, 0],
      span: [0.11, 0.145],
      thumb: 0.034,
      move: { along: 0, round: 24, twist: 20, off: -2, arm: 0, fingers: 1 },
    },
    {
      gap: (q) => box(q, -0.014, 0.014, -0.149, -0.056, 0.075, 0.173, 0.003),
      across: 1,
      mid: [0, -0.128, 0],
      span: [0.105, 0.14],
      thumb: 0.032,
      move: { along: 0, round: 24, twist: 20, off: -2, arm: 0, fingers: 1 },
    },
  ],
  mounts: {
    under: [0, -0.004, 0.03],
    light: [0.002, -0.002, 0.03],
    bolt: [-0.035, -0.0045, 0.14],
    muzzle: [0, 0, 0.2],
    well: [0, 0, 0],
    hand: [0, -0.012, 0],
  },
  port: [0.026, -0.004, 0.12],
  tips: { Basic: 0.945, Silencer: 1.46, 'Muzzle brake': 1.275 },
};

// The Penumbra and the three short sights share the same saddle.
const planes = require('../../kit/planes.js');
const aim = require('../../kit/saturnian-iron.js');
function ink(t, pens) {
  planes(t, pens);
  const { K, S, G } = t;
  for (let i = 0; i < K.length; i++) {
    if (K[i] !== pens.TRIM || !G[i]) continue;
    const [x, y, z] = G[i];
    if (y > 0.04) S[i] = 5;
    else if (z > 0.3) S[i] = Math.abs(x) < 0.009 ? 5 : 4;
    else S[i] = Math.max(S[i], 4);
  }
}
module.exports = {
  name: 'Solstice',
  variant: 4,
  fittings: require('./fittings.js'),
  aim,
  eye: aim.eye,
  ink,
  mag: { solid: 'mag.glsl', ink: planes },
  moves: { ...require('./moves.js'), ink },
  feel: (q) =>
    Math.min(
      box(q, -0.022, 0.022, -0.049, -0.024, 0.214, 0.549, 0.006),
      box(q, -0.024, 0.024, -0.038, 0.018, 0.19, 0.323, 0.006),
      tube(q, 0.017, 0.298, 0.535),
      tube(q, 0.012, 0.526, 0.91),
    ),
  starts: {
    guard: { along: 52, round: 24, twist: 19, off: -9, arm: 13, fingers: 99 },
    long: { along: -7, round: 24, twist: 21, off: -13, arm: 8, fingers: 97 },
  },
  span: [0.286, 0.451],
  thumb: 0.04,
  mounts: {
    rail: [0, 0, 0],
    scopeRail: [0, 0, 0],
    under: [0, -0.019, 0.028],
    light: [0.001, 0.004, 0.016],
    well: [0, 0, 0],
    muzzle: [0, 0, 0.2],
  },
  tips: { Basic: 0.948, Silencer: 1.46, 'Muzzle brake': 1.26 },
  port: [0.022, 0.006, 0.153],
  clasps: [
    [0.144, (q) => box(q, -0.018, 0.018, -0.144, -0.046, 0.062, 0.192, 0.004)],
    [0.176, (q) => box(q, -0.019, 0.019, -0.176, -0.046, 0.062, 0.192, 0.004)],
    [0.118, (q) => box(q, -0.015, 0.015, -0.118, -0.046, 0.063, 0.192, 0.004)],
  ].map(([h, gap]) => ({
    gap,
    mid: [0, -h + 0.03, 0],
    across: 1,
    span: [0.105, 0.148],
    thumb: 0.036,
    move: { along: 0, round: 22, twist: 20, off: -2, arm: 0, fingers: 1 },
  })),
};

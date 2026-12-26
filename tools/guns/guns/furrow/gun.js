// The emitter is the upper tube. The smaller tube below is the charging return.
const planes = require('../../kit/planes.js');
const { sights } = require('../../kit/saturnian-sights.js');
const aim = require('../../kit/saturnian-iron.js');
const ink = (t, pens) => {
  planes(t, pens);
  const { K, S, G } = t;
  for (let i = 0; i < K.length; i++) {
    if (K[i] !== pens.TRIM || !G[i]) continue;
    const [x, y, z] = G[i];
    if (z < -0.022 && y > 0.002 && Math.abs(x) < 0.015) S[i] = z > -0.035 ? 5 : 4;
    else if (y > 0.04) S[i] = 5;
    else S[i] = Math.max(S[i], 3);
  }
};
module.exports = {
  name: 'Furrow',
  variant: 0,
  fittings: sights,
  aim,
  eye: aim.eye,
  ink,
  mag: { solid: 'mag.glsl', ink: planes },
  moves: { ...require('./moves.js'), ink },
  feel: (q) =>
    Math.min(
      box(q, -0.022, 0.022, -0.039, 0.012, 0.243, 0.493, 0.008),
      box(q, -0.02, 0.02, -0.025, 0.019, 0.186, 0.554, 0.006),
      tube(q, 0.012, 0.54, 0.748),
      tube([q[0], q[1] + 0.041, q[2]], 0.011, 0.502, 0.674),
    ),
  starts: {
    guard: { along: 11, round: 29, twist: 23, off: -6, arm: 4, fingers: 100 },
    long: { along: -7, round: 19, twist: 25, off: -16, arm: 8, fingers: 100 },
  },
  span: [0.283, 0.435],
  thumb: 0.04,
  mounts: {
    rail: [0, 0, 0],
    under: [0, -0.012, 0],
    light: [0.003, 0.004, 0.012],
    muzzle: [0, 0, 0],
    well: [0, 0, 0],
  },
  port: [0.017, 0.003, 0.139],
  tips: { Basic: 0.748, Silencer: 1.26, 'Muzzle brake': 1.06 },
  clasps: [
    [0.139, (q) => box(q, -0.016, 0.016, -0.139, -0.048, 0.078, 0.166, 0.004)],
    [0.178, (q) => box(q, -0.018, 0.018, -0.178, -0.048, 0.078, 0.166, 0.004)],
    [0.12, (q) => box(q, -0.014, 0.014, -0.12, -0.048, 0.078, 0.166, 0.004)],
  ].map(([h, gap]) => ({
    gap,
    mid: [0, -h + 0.033, 0],
    across: 1,
    span: [0.104, 0.137],
    thumb: 0.033,
    move: { along: 0, round: 24, twist: 18, off: -2, arm: 0, fingers: 1 },
  })),
};

// Thresher. A pair of feed guides straddles the receiver under an armoured hood.
const planes = require('../../kit/planes.js');
const { sights } = require('../../kit/saturnian-sights.js');
const aim = require('../../kit/saturnian-iron.js');
function ink(t, pens) {
  planes(t, pens);
  const { K, S, G } = t;
  for (let i = 0; i < K.length; i++) {
    if (K[i] !== pens.TRIM || !G[i]) continue;
    const [x, y, z] = G[i];
    if (z < -0.025 && y > 0) S[i] = Math.abs(x) < 0.009 ? 5 : 4;
    else if (y > 0.04) S[i] = 5;
    else S[i] = Math.max(S[i], z > 0.3 ? 3 : 4);
  }
}
module.exports = {
  name: 'Thresher',
  variant: 3,
  fittings: sights,
  aim,
  eye: aim.eye,
  ink,
  mag: { solid: 'mag.glsl', ink: planes },
  moves: { ...require('./moves.js'), ink },
  clasps: require('./clasps.js'),
  feel: (q) =>
    Math.min(
      box(q, -0.024, 0.024, -0.036, 0.019, 0.226, 0.582, 0.005),
      box(q, -0.018, 0.018, -0.044, -0.025, 0.245, 0.455, 0.003),
      box(q, -0.027, 0.027, -0.028, 0.017, 0.43, 0.635, 0.005),
      tube(q, 0.015, 0.6, 0.748),
    ),
  starts: {
    guard: { along: 59, round: 25, twist: 24, off: -10, arm: 12, fingers: 95 },
    long: { along: -5, round: 24, twist: 24, off: -14, arm: 5, fingers: 97 },
  },
  span: [0.272, 0.458],
  thumb: 0.038,
  mounts: {
    rail: [0, 0, 0],
    under: [0, -0.014, 0.018],
    light: [-0.001, 0.004, 0.042],
    muzzle: [0, 0, 0],
    well: [0, 0, 0],
  },
  port: [0.03, 0.005, 0.1],
  tips: { Basic: 0.748, Silencer: 1.26, 'Muzzle brake': 1.06 },
};

// The upper lens fires. The lower one is the return on the charge slide.
// The support hand travels with the corrugated sleeve, even with a long grip.
const planes = require('../../kit/planes.js');
const { sights } = require('../../kit/saturnian-sights.js');
const aim = require('../../kit/saturnian-iron.js');
function ink(t, pens) {
  planes(t, pens);
  const { K, S, G } = t;
  for (let i = 0; i < K.length; i++) {
    if (!G[i]) continue;
    const [x, y, z] = G[i];
    if (K[i] === pens.TRIM) S[i] = z < -0.03 ? (y > 0.012 ? 6 : 4) : Math.max(4, S[i]);
    // Give the long enamel crown two broad bands of light.
    if (K[i] === pens.PLATE && y > 0.009 && z > 0.226 && z < 0.602) {
      S[i] = Math.abs(x) < 0.009 ? 5 : x < -0.016 ? 3 : 4;
    }
  }
}
module.exports = {
  name: 'Sickle',
  variant: 6,
  fittings: sights,
  pump: true,
  aim,
  eye: aim.eye,
  ink,
  mag: { solid: 'mag.glsl', ink: planes },
  moves: { ...require('./moves.js'), ink },
  feel: (q) =>
    Math.min(
      box(q, -0.027, 0.027, -0.059, -0.009, 0.271, 0.503, 0.008),
      box(q, -0.025, 0.025, -0.038, 0.016, 0.198, 0.587, 0.005),
      tube([q[0], q[1] - 0.004, q[2]], 0.027, 0.207, 0.652),
      tube([q[0], q[1] + 0.039, q[2]], 0.015, 0.213, 0.658),
    ),
  starts: {
    guard: { along: 47, round: 29, twist: 22, off: -6, arm: 4, fingers: 100 },
    long: { along: -7, round: 19, twist: 25, off: -16, arm: 8, fingers: 100 },
  },
  span: [0.319, 0.437],
  thumb: 0.047,
  mounts: {
    rail: [0, 0, 0],
    under: [0, -0.031, 0.018],
    light: [-0.004, 0.002, -0.006],
    muzzle: [0, 0, -0.044],
    well: [0, 0, 0],
  },
  port: [0.025, -0.003, 0.149],
  tips: { Basic: 0.704, Silencer: 1.216, 'Muzzle brake': 1.016 },
  clasps: [
    [0.063, (q) => box(q, -0.021, 0.021, -0.063, -0.025, 0.068, 0.191, 0.003)],
    [0.079, (q) => box(q, -0.021, 0.021, -0.079, -0.025, 0.068, 0.191, 0.003)],
    [0.054, (q) => box(q, -0.021, 0.021, -0.054, -0.025, 0.068, 0.191, 0.003)],
  ].map(([h, gap]) => ({
    gap,
    mid: [0, -h + 0.016, 0],
    across: 1,
    span: [0.086, 0.137],
    thumb: 0.034,
    move: { along: 0, round: 22, twist: 18, off: -2, arm: 0, fingers: 1 },
  })),
};

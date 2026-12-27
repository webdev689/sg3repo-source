// Horizon. The fore block is fixed. The white reservoir drops aft of the firing hand.
const moves = require('./moves.js');
const aim = require('../../kit/jovian-iron.js');
module.exports = {
  name: 'Horizon',
  variant: 0,
  eye: aim.eye,
  // The illuminated blade, cobalt sight lines and four steps of the
  // pressure strip are part of the solid. Preserve their glow at native scale.
  ink({ G, K, S, at, W }, { TRIM, HOT }) {
    // Project the divisions once. A subpixel groove can fall between samples.
    const lines = [1, 2, 3].map((n) => Math.floor(at([0, 0.031, -0.093 + n * 0.01325])[1]));
    G.forEach((g, i) => {
      if (!g) return;
      const [x, y, z] = g;
      if (K[i] === HOT) S[i] = y > 0.066 ? 5 : 4;
      if (K[i] === TRIM && y > 0.049) S[i] = 5;
      if (K[i] === TRIM && y > 0.03 && z < -0.035) {
        S[i] = lines.includes(Math.floor(i / W)) ? 1 : x < -0.013 ? 6 : 4;
      }
    });
  },
  aim,
  fittings: require('../../kit/jovian-sights.js'),
  mag: { solid: 'mag.glsl' },
  moves,
  clasps: moves.clasps,
  // The palm curls under the rounded foot of the near shroud.
  span: [0.275, 0.424],
  // Past this roll the wide shroud hides the supporting wrist, especially on a bionic hand.
  guardAngles: [-30, 56],
  thumb: 0.043,
  starts: {
    guard: { along: 39, round: 8, twist: 13, off: -4, arm: 8, fingers: 100 },
    long: { along: -7, round: 22, twist: 22, off: -8, arm: 8, fingers: 100 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.028, 0.028, -0.052, 0.03, 0.136, 0.649, 0.007),
      box(q, -0.023, 0.023, -0.06, -0.032, 0.21, 0.656, 0.006),
      box(q, -0.027, 0.027, -0.165, -0.047, 0.064, 0.231, 0.006),
      box(q, -0.04, 0.04, -0.025, 0.025, 0.479, 0.69, 0.004),
    ),
  port: [-0.034, 0.008, 0.096],
  slants: { 'top pad roundover': [-0.0305, -0.0275] },
  tips: { Basic: 0.701, Silencer: 1.206, 'Muzzle brake': 1.021 },
  mounts: {
    hand: [0, -0.033, 0],
    cradle: [0, -0.017, 0],
    under: [0, -0.033, 0],
    well: [0, 0, -0.281],
    light: [-0.007, 0.016, 0.039],
    muzzle: [0, 0, -0.054],
    rail: [0, 0.005, 0],
  },
};

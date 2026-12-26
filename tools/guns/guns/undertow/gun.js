// The hand contacts, eye and ready camera are those of the two SG3 pistols.
// Use the same barrel ends as the other Jovian guns, seated farther back.
const { silencer, brake } = require('../../kit/jovian-sights.js');
const { ready, moves } = require('./moves.js');

const clasp = (gap) => ({
  gap,
  across: 1,
  mid: [0, 0, 0],
  span: [-0.003, 0.003],
  thumb: 0.026,
  move: { along: 0, round: 0, twist: 6, off: -1, arm: 6, fingers: 1 },
});
module.exports = {
  name: 'Undertow',
  variant: 8,
  pistol: true,
  ready,
  eye: [0, 0.058, -0.198],
  port: [-0.026, 0.012, 0.264],
  tips: { Basic: 0.424, Silencer: 0.94, 'Muzzle brake': 0.755 },
  fittings: { silencer, brake },
  mounts: { muzzle: [0, 0, -0.32], hand: [0, 0, 0.182], well: [0, 0.03, 0.264], under: [0, 0, 0] },
  starts: { guard: { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 100 } },
  feel: (q) => box(q, -0.027, 0.027, -0.034, 0.022, 0.095, 0.418, 0.003),
  mag: { solid: 'mag.glsl', ink: moves.ink, aimed: ['basic', 'extended'] },
  clasps: [
    clasp((q) => box(q, -0.02, 0.02, -0.014, 0.014, -0.036, 0.036, 0.003)),
    clasp((q) => box(q, -0.021, 0.021, -0.014, 0.019, -0.039, 0.039, 0.003)),
  ],
  ink: moves.ink,
  moves,
};

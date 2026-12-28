// The hand contacts, eye and ready camera are those of the two SG3 pistols.
// Use the same barrel ends as the other Jovian guns, seated farther back.
const { dot, optic, silencer, brake } = require('../../kit/jovian-sights.js');
const { ready, moves } = require('./moves.js');

// Pinch the exposed cap from above. Keep the contact plate underneath clear of the palm.
const clasp = (gap) => ({
  gap,
  overhand: true,
  mid: [0, 0, 0],
  span: [0, 0.001],
  thumb: 0.026,
  move: { along: 0, round: -10, twist: 5, off: -1, arm: 35, fingers: 1 },
});
module.exports = {
  name: 'Undertow',
  variant: 8,
  pistol: true,
  ready,
  eye: [0, 0.071, -0.198],
  port: [-0.026, 0.012, 0.264],
  tips: { Basic: 0.424, Silencer: 0.94, 'Muzzle brake': 0.755 },
  fittings: { dot, optic, silencer, brake },
  mounts: {
    muzzle: [0, 0, -0.32],
    hand: [0, 0, 0.182],
    well: [0, 0.03, 0.264],
    under: [0, 0, 0],
    rail: [0, 0.0108, 0.095],
  },
  starts: { guard: { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 100 } },
  // Its own hold: the left hand cups the right one from below.
  hands: {
    trigger: {
      thumb: [
        [6, -43, 100],
        [-10, -37, 106],
        [-18, -29, 128],
        [-19, -23, 154],
      ],
    },
    support: {
      wrist: [-44, -114, 92],
      along: [0.31, -0.42, 1],
      side: [0.08, 1, 0.14],
      elbow: [2.91, 0.35],
      index: [
        [-37, -104, 176],
        [-16, -104, 202],
        [11, -105, 203],
        [28, -106, 196],
      ],
      middle: [
        [-39, -117, 177],
        [-18, -118, 198],
        [9, -119, 198],
        [28, -120, 190],
      ],
      ring: [
        [-38, -132, 172],
        [-16, -133, 195],
        [8, -134, 196],
        [25, -134, 190],
      ],
      pinky: [
        [-35, -145, 165],
        [-14, -147, 187],
        [6, -148, 188],
        [20, -148, 181],
      ],
      thumb: [
        [-32, -102, 118],
        [-30, -95, 136],
        [-27, -92, 154],
        [-25, -91, 172],
      ],
    },
  },
  // The owner's own numbers for the right hand and the left, on top of that hold.
  brace: {
    trigger: { along: -38, across: 8, thumb: -5, out: 7 },
    support: { along: -13, across: 7, height: 40, twist: -20, fingers: 0, knuckles: -12 },
  },
  feel: (q) => box(q, -0.027, 0.027, -0.034, 0.022, 0.095, 0.418, 0.003),
  mag: { solid: 'mag.glsl', ink: moves.ink, aimed: ['basic', 'extended'] },
  clasps: [
    clasp((q) => box(q, -0.02, 0.02, -0.014, 0.014, -0.036, 0.036, 0.003)),
    clasp((q) => box(q, -0.021, 0.021, -0.014, 0.019, -0.039, 0.039, 0.003)),
  ],
  ink: moves.ink,
  moves,
};

// The irons are cast into the bridge. Both hands remain braced while the
// captive cylinder steps out of its cradle and indexes through the charge.
const { ready, moves } = require('./moves.js');
const planes = require('../../kit/planes.js');
const iron = require('../../kit/saturnian-iron.js');
const { sights, muzzle } = require('../../kit/saturnian-sights.js');
const eye = [0, 0.0515, -0.175];
function ink(t, pens) {
  planes(t, pens);
  const { K, G, S } = t;
  for (let i = 0; i < K.length; i++) {
    if (!G[i]) continue;
    const [x, y, z] = G[i];
    if (K[i] === pens.TRIM) S[i] = Math.max(4, S[i]);
    if (K[i] !== pens.STEEL || !S[i]) continue;
    // Worn pewter upper flats catch more sky than the underside of the jacket.
    if (z > 0.264 && z < 0.495 && y > -0.017) S[i] = Math.max(S[i], y > 0.036 || Math.abs(x) < 0.012 ? 5 : 4);
    if (z < 0.258 && y > 0.029 && y < 0.042) S[i] = Math.max(4, S[i]);
  }
}
module.exports = {
  name: 'Equinox',
  pistol: true,
  fittings: { ...sights, ...muzzle },
  variant: 8,
  ready,
  eye,
  // The open rear gate supports a projected broken ring. It is part of
  // the aimed layer, so it follows the pistol through the entire kick.
  aim: {
    solid: iron.solid,
    eye,
    ink({ put }, { TRIM, BEAD }) {
      for (let y = -4; y <= 4; y++)
        for (let x = -4; x <= 4; x++) {
          const d = x * x + y * y;
          if (d >= 12 && d <= 19 && Math.abs(y) > 0) put(96 + x, 54 + y, y < 0 ? BEAD : TRIM, y < 0 ? 5 : 4);
        }
      for (const side of [-1, 1]) put(96 + side * 5, 54, TRIM, 6);
      put(96, 54, BEAD, 7);
    },
  },
  port: [-0.029, 0.003, 0.204],
  tips: { Basic: 0.52, Silencer: 1.038, 'Muzzle brake': 0.838 },
  mounts: { muzzle: [0, 0, -0.222], hand: [0, 0, 0.182], well: [0, 0, 0], under: [0, 0, 0], rail: [0, 0.0108, 0.122] },
  starts: { guard: { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 100 } },
  // The owner's own numbers for the right hand and the left.
  brace: {
    trigger: { along: -35, across: -2, height: 11, twist: -8, thumb: -5, out: -6 },
    support: { twist: 8, knuckles: -6 },
  },
  feel: (q) => Math.min(box(q, -0.017, 0.017, -0.028, 0.039, 0.116, 0.502, 0.004), tube(q, 0.029, 0.167, 0.254)),
  mag: { solid: 'mag.glsl', ink: planes },
  ink,
  moves: { ...moves, ink },
};

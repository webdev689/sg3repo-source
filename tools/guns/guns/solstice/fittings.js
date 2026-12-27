const { fittings } = require('../../kit/saturnian-sights.js');
const { F, CX, CY } = require('../../kit/view.js');

const file = 'guns/solstice/scope.glsl',
  eye = [0, 0.08, -0.147],
  pane = -0.069 - eye[2],
  aperture = Math.round((F * 0.0222) / pane),
  lip = Math.round((F * 0.027) / (-0.075 - eye[2]));

// Off axis the dark objective reflects a crescent of light. Its coating
// stays on the rifle when the player brings the charge cell into view.
function coating({ K, S, G }, { LENS, STEEL, TRIM }) {
  for (let i = 0; i < K.length; i++) {
    if (K[i] === TRIM) S[i] = Math.max(4, S[i]);
    if (K[i] !== LENS || !G[i]) continue;
    const [x, y, z] = G[i].map((v, j) => {
        const seat = [0, 0.037, 0.06][j];
        return seat + (v - seat) / 0.755;
      }),
      w = z < 0 ? 0.0222 : 0.0305,
      u = x / w,
      v = (y - eye[1]) / w,
      edge = Math.hypot(u - 0.36, v + 0.44);
    K[i] = edge > 1.18 || edge < 0.34 ? TRIM : STEEL;
    S[i] = edge > 1.42 ? 2 : edge > 1.32 ? 6 : edge > 1.18 ? 4 : edge > 1 ? 2 : edge > 0.34 ? 1 : edge > 0.21 ? 3 : 2;
  }
}

function penumbra({ put }, { LENS, STEEL, POLY, TRIM, BEAD }) {
  // Work in the projected eyecup, tracing the bevel and the four breaks
  // in the jade seal. The sight picture stays transparent inside the lip.
  for (let y = CY - lip; y < CY + lip; y++)
    for (let x = CX - lip; x < CX + lip; x++) {
      const u = x + 0.5 - CX,
        v = y + 0.5 - CY,
        r = Math.hypot(u, v);
      if (r > lip) continue;
      const light = (-0.6 * u - 0.8 * v) / r,
        gap = Math.min(Math.abs(u), Math.abs(v));
      if (r > lip - 1.2) put(x, y, POLY, 0, 0.072);
      else if (r > lip - 3) put(x, y, POLY, light > 0.6 ? 4 : light > 0 ? 3 : 1, 0.072);
      else if (r > lip - 4) put(x, y, STEEL, Math.round(3.5 + 2.5 * light), 0.073);
      else if (r > aperture + 5) put(x, y, POLY, gap < 2 ? 1 : 0, 0.073);
      else if (r > aperture + 4) put(x, y, STEEL, light < -0.6 ? 5 : light < 0 ? 3 : 2, 0.074);
      else if (r > aperture + 2.5 && gap > 7) put(x, y, TRIM, light > 0.6 ? 5 : light > 0 ? 4 : 3, 0.074);
      else if (r > aperture) put(x, y, POLY, 0, 0.075);
      else put(x, y, LENS, r > aperture - 1.5 ? 1 : r > aperture - 5 && light > 0.78 ? 4 : 2, pane);
    }

  // Two opposed hooks echo the open irons. Keep a clear circle around
  // the central point and leave the upper half of the field open.
  for (const sign of [-1, 1]) {
    const X = (d) => (sign < 0 ? CX - 1 - d : CX + d);
    for (let d = 12; d < aperture; d++) {
      put(X(d), CY, STEEL, 0);
      if (d >= 30) {
        put(X(d), CY - 1, TRIM, 4);
        put(X(d), CY + 1, STEEL, 0);
      }
      if (d === 18 || d === 25) for (let j = -2; j <= 2; j++) put(X(d), CY + j, STEEL, 0);
    }
    for (let i = 0; i < 4; i++) {
      put(X(7 + i), CY - 4 + i, TRIM, 5);
      put(X(7 + i), CY + 4 - i, TRIM, 4);
    }
    for (let j = 0; j < 3; j++) {
      const y = CY + 11 + 8 * j;
      for (let d = 2; d <= 5 - j; d++) put(X(d), y, STEEL, 0);
      put(X(1), y, TRIM, 4);
    }
    for (const y of [CY - 1, CY]) put(X(0), y, BEAD, 6);
  }
}

module.exports = {
  ...fittings,
  scope: { file, seat: 'scopeRail', ready: coating, aim: { file, eye, ink: penumbra } },
};

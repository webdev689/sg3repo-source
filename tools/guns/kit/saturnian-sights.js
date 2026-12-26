// The Collective's two rail sights share the same optical axis and mount.
// Local coordinates keep the coating in the glass when the receiver rolls.
const { F, CX, CY } = require('./view.js');
function sight(key, eyeZ, paneZ, width, draw) {
  const file = 'kit/parts/saturnian/' + key + '.glsl',
    eye = [0, 0.064, eyeZ],
    depth = paneZ - eyeZ;
  const ready = ({ G, K, S }, { LENS, TRIM }) => {
    for (let i = 0; i < G.length; i++) {
      if (K[i] === TRIM) S[i] = Math.max(4, S[i]);
      if (K[i] !== LENS || !G[i]) continue;
      const [x, y] = G[i],
        reflection = (x - 0.72 * (y - eye[1])) / width;
      S[i] = reflection < -0.95 ? 3 : reflection < -0.72 ? 6 : reflection < -0.62 ? 4 : reflection > 0.86 ? 3 : 2;
    }
  };
  const ink = ({ W, H, K, S, put }, materials) => {
    const { TRIM, LENS } = materials;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          u = x + 0.5 - CX,
          v = y + 0.5 - CY;
        if (K[i] === TRIM) S[i] = Math.max(4, S[i]);
        // Project the rear face of the pane, including where the bare receiver
        // would otherwise be nearer than a transparent material in the stack.
        const edge = draw.edge(Math.abs(u), v, F / depth);
        if (edge < 0 && K[i] !== LENS) continue;
        const light = u + 0.72 * v;
        const tone = edge < 1 ? 1 : edge < 5 && light < (-width * F) / depth ? 4 : edge < 3 ? 3 : 2;
        put(x, y, LENS, tone, depth);
      }
    draw.reticle(put, materials);
  };
  return { file, seat: 'rail', ready, aim: { file, eye, ink } };
}
const dot = sight('dot', -0.067, 0.037, 0.0162, {
  edge: (x, y, scale) =>
    Math.min(
      0.0162 * scale - x,
      0.0154 * scale - Math.abs(y),
      ((y < 0 ? 0.0251 : 0.0296) * scale - x - Math.abs(y)) * Math.SQRT1_2,
    ),
  reticle(put, { HOT }) {
    // A two-pixel bright centre and a saturated rim.
    for (let y = CY - 2; y < CY + 2; y++)
      for (let x = CX - 2; x < CX + 2; x++) {
        const r = Math.hypot(x + 0.5 - CX, y + 0.5 - CY);
        if (r < 2) put(x, y, HOT, r < 1 ? 7 : 4);
      }
  },
});
const optic = sight('optic', -0.092, -0.003, 0.0188, {
  edge: (x, y, scale) => 0.0188 * scale - Math.hypot(x, y),
  reticle(put, { BEAD, TRIM }) {
    // Split chevron and short side marks leave the moving target visible.
    for (const side of [-1, 1]) {
      const X = (offset) => (side < 0 ? CX - 1 - offset : CX + offset);
      for (const y of [CY - 1, CY]) put(X(0), y, BEAD, 6);
      for (let n = 1; n < 6; n++) put(X(n), CY + n + 3, TRIM, n < 3 ? 5 : 4);
      for (let n = 11; n < 25; n++) {
        put(X(n), CY, TRIM, n < 17 ? 5 : 4);
        if (n === 16 || n === 22) for (let d = -2; d <= 2; d++) put(X(n), CY + d, TRIM, 4);
      }
      for (const [y, length] of [
        [CY + 15, 3],
        [CY + 21, 2],
      ])
        for (let n = 0; n < length; n++) put(X(n), y, TRIM, 4);
    }
  },
});
const part = (name, seat) => ({ file: 'kit/parts/saturnian/' + name + '.glsl', seat });
const muzzle = Object.freeze({ silencer: part('silencer', 'muzzle'), brake: part('brake', 'muzzle') });
const sights = Object.freeze({ dot, optic });
const fittings = Object.freeze({ ...sights, ...muzzle, long: part('long', 'under'), laser: part('laser', 'light') });
module.exports = { sights, fittings, muzzle };

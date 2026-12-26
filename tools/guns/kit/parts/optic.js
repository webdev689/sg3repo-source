module.exports = (t, { STEEL, TRIM, LENS, W, H }) => {
  const { at, kind, K, S } = t,
    C = 0.0547;
  // The glass: near black, a violet bloom low on the right, a short glint high on the left.
  const [cx, cy, cd] = at([0, C, 0.0274]),
    R = (134 * 0.0137) / cd;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (kind[i] !== LENS) continue;
      const u = (x + 0.5 - cx) / R,
        v = (y + 0.5 - cy) / R,
        r = Math.hypot(u, v),
        a = (u * 0.62 + v * 0.78) / Math.max(r, 0.01);
      if (r > 0.88 && a < 0.2) {
        K[i] = STEEL;
        S[i] = 0;
      } else if (a > 0.55 && r > 0.62 && r < 0.9) {
        K[i] = TRIM;
        S[i] = a > 0.86 ? 5 : 3;
      } else if (a > 0.7 && r > 0.45 && r <= 0.62) {
        K[i] = TRIM;
        S[i] = 1;
      } else if (a < -0.8 && r > 0.52 && r < 0.8) {
        K[i] = TRIM;
        S[i] = a < -0.95 ? 7 : 5;
      } else {
        K[i] = STEEL;
        S[i] = v > 0.1 ? 2 : 1;
      }
    }
};

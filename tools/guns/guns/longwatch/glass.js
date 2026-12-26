// The glass of Longwatch's own scope, however it is held: near black, a violet bloom low on the right, a glint high
// on the left.
module.exports = (t, { STEEL, TRIM, LENS, W, H }) => {
  const { at, kind, K, S } = t,
    [cx, cy, cd] = at([0, 0.078, -0.005]),
    R = (134 * 0.016) / cd;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (kind[i] !== LENS) continue;
      const u = (x + 0.5 - cx) / R,
        v = (y + 0.5 - cy) / R,
        r = Math.hypot(u, v),
        a = (u * 0.62 + v * 0.78) / Math.max(r, 0.01),
        l = -u * 0.62 - v * 0.78,
        c = Math.abs(u * 0.78 - v * 0.62);
      if (r > 0.9 && a < 0.1) {
        K[i] = STEEL;
        S[i] = 0;
      } else if (a > 0.7 && r > 0.7 && r < 0.94) {
        K[i] = TRIM;
        S[i] = a > 0.9 ? 5 : 3;
      } else if (a > 0.86 && r > 0.54 && r <= 0.66) {
        K[i] = TRIM;
        S[i] = 1;
      } else {
        K[i] = STEEL;
        S[i] =
          l > 0.34 && l < 0.52 && c < 0.5 ? (c < 0.26 ? 6 : 4) : l > 0.6 && l < 0.7 && c < 0.26 ? 3 : v > 0.15 ? 2 : 1;
      }
    }
};

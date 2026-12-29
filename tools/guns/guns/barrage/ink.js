// Barrage at the ready: daylight in the front sight's ring, about its post; a brighter slide on the ladder sight; a
// soft sheen and two grooves on the stock, so that it reads; no lone glint, and the violet line even from end to end.
const planes = require('../../kit/planes.js');
module.exports = (t, ink) => {
  const { POLY, PLATE, STEEL, TRIM } = ink;
  planes(t, ink);
  t.drop(
    ([x, y, z]) =>
      Math.abs(z - 0.499) < 0.02 && Math.hypot(x, y - 0.0655) < 0.0118 && !(Math.abs(x) < 0.003 && y < 0.061),
  );
  t.shade((g, i, k) => {
    const [x, y, z] = g;
    if (k !== POLY && z < -0.01 && y > 0.0485 && y < 0.064) return [t.K[i], t.S[i] + 1.5];
    if (k !== POLY || z > -0.0395 || y < -0.028) return;
    const l = Math.cos(Math.atan2(x, y + 0.004) + 0.8),
      rib = (-z - 0.044 + 0.1) % 0.017 < 0.004;
    return [POLY, (l > 0.93 ? 4 : l > 0.75 ? 3.5 : l > 0.45 ? 2.5 : l > 0.1 ? 2 : 1) - (rib ? 1.5 : 0)];
  });
  const around = [1, -1, t.W - 1, 1 - t.W, t.W, -t.W, t.W + 1, -t.W - 1];
  t.K.forEach((k, i) => {
    const g = t.G[i];
    if (k === TRIM && g[1] < 0.03 && !t.rim(i)) t.S[i] = g[2] > 0.1 ? 4 : 4.5;
    if (
      (k === PLATE || k === STEEL) &&
      t.S[i] > 5 &&
      around.filter((j) => t.S[i + j] > 4 && t.K[i + j] >= 0).length < 2
    )
      t.S[i] = 3;
  });
};

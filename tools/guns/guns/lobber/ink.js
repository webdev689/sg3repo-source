// The heads of the Lobber's rounds: bright brass turned to the eye whichever way the drum is held, each with a groove
// round it and a dark primer, so that a live round is told from a spent one at a glance. `turned` is how much of a
// chamber the drum has gone round.
const BRASS = 8,
  SIXTH = Math.PI / 3;
module.exports = (t, _pens, turned = 0) =>
  t.shade((g, i, k) => {
    const [x, y, z] = [g[0] + 0.002, g[1] + 0.04, g[2] - 0.17],
      l = Math.hypot(x, y);
    if (k !== BRASS || l < 0.022 || l > 0.054 || z > 0.004) return;
    const a = Math.atan2(x, y) + turned * SIXTH,
      f = a - Math.round(a / SIXTH) * SIXTH,
      [u, v] = [l * Math.sin(f), l * Math.cos(f) - 0.038],
      e = Math.hypot(u, v);
    if (e > 0.0146) return;
    if (e < 0.0036) return [BRASS, 2];
    if (e > 0.0072 && e < 0.0102) return [BRASS, 3];
    // Lit from the upper left, as everything is.
    return [BRASS, y - x > 0.012 ? 6 : y - x > -0.03 ? 5 : 4];
  });

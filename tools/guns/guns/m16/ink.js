// The one thing the M16 adds to the reload's own look at the ready: ribs round the stock's neck and a soft sheen on
// its upper left, so that the stock reads. Its sights and everything else are the model's, as in the reload: the
// owner's choice.
const planes = require('../../kit/planes.js');
module.exports = (t, ink) => {
  const { POLY } = ink;
  planes(t, ink);
  t.shade((g, i, k) => {
    if (k !== POLY || g[2] > -0.049) return;
    const l = Math.cos(Math.atan2(g[0], g[1]) + 0.8),
      rib = ((((g[2] + 0.049) / 0.011) % 1) + 1) % 1 < 0.3;
    return [POLY, (l > 0.93 ? 4 : l > 0.75 ? 3.5 : l > 0.45 ? 2.5 : l > 0.1 ? 2 : 1) - (rib ? 1.5 : 0)];
  });
};

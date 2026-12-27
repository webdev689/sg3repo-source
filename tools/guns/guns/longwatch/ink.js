// Longwatch at the ready: its brake and barrel by brake.js; far off, and on the scope's rings, no edge glares.
const brake = require('./brake.js'),
  planes = require('../../kit/planes.js');
module.exports = (t, ink) => {
  const { kind, K, S, G } = t,
    { STEEL, PLATE, LENS } = ink;
  planes(t, ink);
  G.forEach((g, i) => {
    if (!g || kind[i] === LENS || (!t.rim(i) && brake(t, i, ink))) return;
    if ((K[i] === PLATE || K[i] === STEEL) && g[2] > 0.03 && S[i] > 5) S[i] = 5;
  });
};

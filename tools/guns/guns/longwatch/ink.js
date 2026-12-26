// Longwatch at the ready: its brake, seen from behind, is a lit frame round two black ports; far off, and on the
// scope's rings, no edge glares.
module.exports = (t, { STEEL, PLATE, LENS }) => {
  const { kind, K, S, G } = t;
  G.forEach((g, i) => {
    if (!g || kind[i] === LENS) return;
    const [x, y, z] = g,
      ax = Math.abs(x);
    if (z > 0.785 && !t.rim(i)) {
      K[i] = PLATE;
      S[i] =
        ax > 0.0205 && ax < 0.0445 && Math.abs(y) < 0.017 ? 0 : y > 0.015 ? 5.5 : ax < 0.02 ? 2.5 : x < 0 ? 4.5 : 3.5;
    } else if ((K[i] === PLATE || K[i] === STEEL) && z > 0.03 && S[i] > 5) S[i] = 5;
  });
};

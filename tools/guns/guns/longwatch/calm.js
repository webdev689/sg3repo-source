// Longwatch in its reload, its flank close before the eye: its plates in whole tones (kit/planes.js), and what is let
// into its side drawn from its own measures, so that it stays put from picture to picture: two sunk panels, dark
// under their upper edge and lit along their lower, a pin in the near one, and in the far one the slot that the
// bolt's handle runs in, which is lit above and dark below.
const planes = require('../../kit/planes.js'),
  brake = require('./brake.js'),
  PANELS = [
    [0.008, 0.2],
    [-0.23, -0.052, -0.076],
  ];
module.exports = (t, ink) => {
  const plate = planes(t, ink),
    { G, S, K, W, H } = t,
    side = (i) =>
      i >= 0 &&
      i < W * H &&
      G[i] &&
      K[i] !== ink.TRIM &&
      G[i][0] < -0.0225 &&
      G[i][0] > -0.027 &&
      G[i][1] > -0.0225 &&
      G[i][1] < 0.0105 &&
      !t.rim(i);
  const hold = (i) =>
      side(i) && G[i][1] > -0.015 && G[i][1] < 0.006 ? PANELS.find(([a, b]) => G[i][2] > a && G[i][2] < b) : null,
    tones = PANELS.map((p) => {
      const q = [];
      for (let i = 0; i < W * H; i++) if (hold(i) === p && plate(i)) q.push(plate(i).tone);
      return q.sort((a, b) => a - b)[q.length >> 1] ?? 3;
    });
  // Which edge of its panel a pixel stands on, by the gun's own measures: 1 the upper or the far one, 2 the lower or
  // the near one.
  const edge = (i, p) => {
    const x = i % W;
    let e = 0;
    for (const [j, ok] of [
      [i - 1, x > 0],
      [i + 1, x < W - 1],
      [i - W, 1],
      [i + W, 1],
    ])
      if (ok && side(j) && hold(j) !== p) {
        const [, y, z] = G[j];
        if (y >= 0.006 || z >= p[1]) return 1;
        e = 2;
      }
    return e;
  };
  const knob = (g) => g[0] < -0.0275 && Math.abs(g[1] + 0.0045) < 0.008 && g[2] > 0.05 && g[2] < 0.155;
  for (let i = 0; i < W * H; i++) {
    if (G[i] && !t.rim(i)) brake(t, i, ink);
    if (G[i] && knob(G[i]) && !t.rim(i)) {
      K[i] = ink.STEEL;
      S[i] = G[i][1] > -0.0045 ? 5.5 : 2.5;
    }
    const p = hold(i);
    if (!p) continue;
    const tone = tones[PANELS.indexOf(p)];
    K[i] = ink.PLATE;
    S[i] = tone + [-0.5, -1.5, 1][edge(i, p)];
    if (!p[2]) {
      if (!edge(i, p) && Math.abs(G[i][1] + 0.0045) < 0.0017 && G[i][2] < 0.15) S[i] = 1;
      continue;
    }
    const y = G[i][1] + 0.0045,
      z = G[i][2] - p[2],
      r = Math.hypot(y, z);
    if (r < 0.0062) {
      K[i] = ink.STEEL;
      S[i] = r > 0.0046 ? 1.5 : y * 0.6 + z * 0.8 > -0.0004 ? 5.5 : 3;
    }
  }
};

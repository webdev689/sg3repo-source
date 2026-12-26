module.exports = (t, { LENS, HOT, W }) => {
  const { put, at, kind, K, S, Z } = t;
  // Its glass: clear, with a breath of violet and one streak of light, and the ember it throws its dot from.
  const c = [
      [-0.0156, 0.0675, 0.06],
      [0.0156, 0.0675, 0.06],
      [-0.0156, 0.0421, 0.06],
      [0.0156, 0.0421, 0.06],
    ].map(at),
    lo = (k) => Math.floor(Math.min(...c.map((q) => q[k]))),
    hi = (k) => Math.max(...c.map((q) => q[k])),
    [ax, ay] = [lo(0), lo(1)],
    [bx, by] = [hi(0), hi(1)];
  for (let y = Math.max(0, Math.floor(ay)); y <= by && y < 116; y++)
    for (let x = Math.max(0, Math.floor(ax)); x <= bx && x < W; x++) {
      const i = y * W + x;
      if (kind[i] >= 0 || K[i] >= 0) continue;
      let e = 0;
      for (let a = x; a >= 0 && kind[y * W + a] < 0; a--) e = a;
      let f = x;
      while (f < W && kind[y * W + f] < 0) f++;
      if (!e || f >= W) continue;
      const u = (x - ax) / (bx - ax),
        v = (y - ay) / (by - ay),
        q = u + v * 0.8;
      K[i] = LENS;
      S[i] = q > 0.62 && q < 0.74 ? 6 : q > 0.8 && q < 0.86 ? 5 : v < 0.12 ? 3 : 2;
      Z[i] = 0.0735 + 0.245 + (at([0, 0.0547, 0.0735])[2] - 0.0735 - 0.245);
    }
  {
    const p = at([-0.001, 0.0395, 0.055]),
      [x, y] = p.map(Math.floor),
      z = p[2] - 0.01;
    if (p[2] < (Z[y * W + x] || 9) + 0.02) {
      put(x, y, HOT, 4, z);
      put(x + 1, y, HOT, 6, z);
    }
  }
};

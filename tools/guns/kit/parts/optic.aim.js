// The optic before the eye: where the eye is, and what is placed by the pixel. Its round is as the owner approved it,
// "solid": a cup cut into sixteen grips, its rolled lip, the hollow, Dorset's ring, clear glass and the reticle lit
// in it. Under it, the clamp's two screws.
const rad = Math.PI / 180,
  step = (l, ...p) => (p.find(([at]) => l >= at) || p[p.length - 1])[1];
const HEAD = ['..0000..', '.076650.', '07544420', '06400420', '05400420', '05444310', '.032210.', '..0000..'];
module.exports = {
  eye: [0, 0.0547, -0.045],
  ink: ({ W, H, put }, { POLY, TRIM, STEEL, LENS, HOT }, spot) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - 96,
          dy = y + 0.5 - 54,
          r = Math.hypot(dx, dy);
        if (r > 38.2) continue;
        const l = (-dx * 0.55 - dy * 0.835) / Math.max(r, 1),
          deg = Math.atan2(dy, dx) / rad + 360,
          n = Math.floor(deg / 22.5),
          off = ((deg % 22.5) - 11.25) * rad * r,
          mid = (n + 0.5) * 22.5 * rad,
          edge = 11.25 * rad * r - Math.abs(off),
          toLight = (dx * 0.835 - dy * 0.55) * off > 0;
        const face = step(
          -Math.cos(mid) * 0.55 - Math.sin(mid) * 0.835,
          [0.8, 5],
          [0.45, 4],
          [0.05, 3],
          [-0.5, 2],
          [-1, 1],
        );
        if (r > 37.2) put(x, y, POLY, 0);
        else if (r > 32.9)
          put(
            x,
            y,
            POLY,
            edge < 1 && r > 34
              ? 0
              : edge < 2.1 && r > 34
                ? toLight
                  ? face - 1
                  : Math.min(7, face + 2)
                : r > 36.2
                  ? face + 1
                  : r < 34
                    ? step(l, [0.7, 2], [0.2, 1], [-0.6, 0], [-1, 1])
                    : face,
          );
        else if (r > 32.1) put(x, y, POLY, 0);
        else if (r > 30.9) put(x, y, POLY, step(-l, [0.8, 6], [0.5, 4], [0.1, 3], [-0.6, 2], [-1, 1]));
        else if (r > 30) put(x, y, POLY, 0);
        else if (r > 28.3)
          put(
            x,
            y,
            TRIM,
            step(l, [0.93, 7], [0.72, 6], [0.4, 5], [-0.05, 4], [-0.5, 3], [-0.85, 2], [-1, 5]) -
              (r < 29.1 && l < 0.6 ? 1 : 0),
          );
        else if (r > 27.5) put(x, y, STEEL, 0);
        else
          put(
            x,
            y,
            LENS,
            r > 26.7
              ? 0
              : r > 25.7
                ? l < -0.55
                  ? 5
                  : l < 0.2
                    ? 2
                    : 1
                : r > 24.6 && l < -0.65
                  ? 5
                  : l > 0.84 && r > 21.9 && r < 24.4
                    ? 6
                    : l > 0.94 && r > 19.6 && r < 20.7
                      ? 5
                      : r > 24
                        ? 1
                        : 2,
            0.6,
          );
      }
    const h = (x, y, s) => put(x, y, HOT, s);
    for (let d = 0; d < 6; d++)
      for (const x of [95 - d, 96 + d]) {
        h(x, 54 + d, d < 2 ? 7 : d < 4 ? 5 : 4);
        if (d < 5) h(x, 55 + d, d < 1 ? 6 : 3);
      }
    for (let i = 0; i < 9; i++) for (const x of [72 + i, 119 - i]) h(x, 54, 2);
    for (const y of [52, 53, 55, 56]) for (const x of [80, 111]) h(x, y, 2);
    for (let y = 63; y <= 76; y++) for (const x of [95, 96]) h(x, y, 2);
    for (const [y, w] of [
      [65, 4],
      [69, 3],
      [73, 2],
    ])
      for (let x = 95 - w; x <= 96 + w; x++) h(x, y, 2);
    for (const X of [-0.0126, 0.0126]) {
      const [x, y] = spot(X, -0.0258, 0.067).map(Math.round);
      HEAD.forEach((r, j) =>
        [...r].forEach((c, i) => {
          if (c !== '.') put(x - 4 + i, y - 4 + j, STEEL, +c);
        }),
      );
    }
  },
};

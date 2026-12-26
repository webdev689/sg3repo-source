// Longwatch's own scope before the eye, which is close enough behind it that only the eyepiece shows: it runs off the
// screen above and below, and the world lies out of focus to each side of it. A rubber cup cut into grips, a steel
// lip, Dorset's violet, clear glass and the reticle in it.
const rad = Math.PI / 180,
  step = (l, ...p) => (p.find(([at]) => l >= at) || p[p.length - 1])[1];
// Outer edges, in pixels from the crosshair. The glass is as wide as the game keeps in focus down a sniper's scope.
const R = { cup: 61.4, seat: 55.4, lip: 49.6, ring: 48, glass: 47 };
// A fine cross, heavy posts at the glass's edge, a mark each six pixels, and a lit chevron whose tip is the crosshair.
function cross(h, k) {
  for (let i = 10; i < 47; i++)
    for (const w of i > 31 ? [-2, -1, 0, 1] : [-1, 0]) {
      const s = i > 31 && (w === -2 || w === 1) ? 1 : 0;
      k(95 - i, 54 + w, s);
      k(96 + i, 54 + w, s);
      k(96 + w, 54 + i, s);
    }
  for (const [i, n] of [
    [14, 2],
    [20, 3],
    [26, 2],
  ])
    for (let w = -n; w < n; w++) {
      k(95 - i, 54 + w, 0);
      k(96 + i, 54 + w, 0);
      k(96 + w, 54 + i, 0);
    }
  for (let d = 0; d < 5; d++)
    for (const x of [95 - d, 96 + d]) {
      h(x, 54 + d, d < 2 ? 7 : d < 4 ? 5 : 4);
      h(x, 55 + d, d < 1 ? 6 : 3);
    }
}
module.exports = {
  eye: [0, 0.078, -0.0568],
  ink: ({ W, H, put }, { POLY, TRIM, STEEL, LENS, HOT }) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - 96,
          dy = y + 0.5 - 54,
          r = Math.hypot(dx, dy);
        if (r > R.cup + 1) continue;
        const l = (-dx * 0.55 - dy * 0.835) / Math.max(r, 1),
          deg = Math.atan2(dy, dx) / rad + 360,
          n = Math.floor(deg / 15),
          edge = 7.5 * rad * r - Math.abs(((deg % 15) - 7.5) * rad * r),
          mid = (n + 0.5) * 15 * rad,
          m = -Math.cos(mid) * 0.55 - Math.sin(mid) * 0.835;
        const face = step(m, [0.75, 4], [0.3, 3], [-0.3, 2], [-1, 1]);
        if (r > R.cup) put(x, y, POLY, 0);
        else if (r > R.seat + 1)
          put(x, y, POLY, edge < 1 ? 0 : r > R.cup - 1.2 ? face + 1 : r < R.seat + 2 ? Math.max(0, face - 1) : face);
        else if (r > R.seat) put(x, y, STEEL, 0);
        // The lip: a bright bevel on the side the light comes from, a flat, and a bevel that catches it again across
        // the ring.
        else if (r > R.seat - 1.4) put(x, y, STEEL, step(l, [0.8, 7], [0.5, 6], [0.1, 4], [-0.5, 3], [-1, 2]));
        else if (r > R.lip + 1.8) put(x, y, STEEL, step(l, [0.7, 4], [0.1, 3], [-0.6, 2], [-1, 3]));
        else if (r > R.lip) put(x, y, STEEL, step(-l, [0.8, 6], [0.5, 5], [0, 3], [-0.6, 1], [-1, 1]));
        else if (r > R.ring + 0.2) put(x, y, STEEL, 0);
        else if (r > R.glass)
          Math.abs(l) > 0.5
            ? put(x, y, TRIM, step(l, [0.9, 7], [0.7, 6], [0.5, 5], [-0.7, 3], [-0.9, 4], [-1, 5]))
            : put(x, y, STEEL, 1);
        else if (r > R.glass) put(x, y, STEEL, 0);
        else
          put(
            x,
            y,
            LENS,
            r > R.glass - 1.2
              ? 0
              : r > R.glass - 2.6
                ? 1
                : l > 0.86 && r > R.glass - 7 && r < R.glass - 4
                  ? 6
                  : l > 0.95 && r > R.glass - 10 && r < R.glass - 8.6
                    ? 5
                    : l < -0.8 && r > R.glass - 5
                      ? 4
                      : 2,
            0.6,
          );
      }
    cross(
      (x, y, s) => put(x, y, HOT, s),
      (x, y, s) => put(x, y, STEEL, s),
    );
  },
};

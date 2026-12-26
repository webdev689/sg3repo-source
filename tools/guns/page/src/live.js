// How a shot throws the gun, in pixels: for how long each step holds, then where the ready and the aimed gun stand in
// it; and how strongly its own fire lights it.
const JOLT = {
  ms: [20, 20, 20, 20, 30, 30, 40, 40, 40, 60],
  ready: [
    [0, -1],
    [2, -3],
    [2, -2],
    [1, -2],
    [1, -1],
    [0, -1],
    [0, 0],
    [0, 1],
  ],
  aim: [1, 3, 3, 2, 1, 1],
};
function jolt(ms, ease = 1) {
  let i = 0,
    from = 0;
  while (i < JOLT.ms.length && ms >= from + JOLT.ms[i]) from += JOLT.ms[i++];
  return {
    kick: (JOLT.ready[i] || [0, 0]).map((v) => Math.round(v * ease) || 0),
    drop: [0, Math.round((JOLT.aim[i] || 0) * ease)],
    light: Math.max(0, 1 - from / 74),
  };
}
// What moves on a picture that otherwise stands still, a step ten times a second: a design's own light on the metal,
// and the laser's. The beam is short: it leaves the lens the way the gun points, on the gun's own lines to the
// crosshair, and tapers off within BEAM metres. It narrows as it goes and fades from white through lilac to a deep
// violet, with motes drifting up it, and shows only where nothing nearer hides it.
const BEAM = 1.5;
const LIGHT = [
  [122, 62, 214],
  [170, 104, 250],
  [214, 170, 255],
  [250, 240, 255],
]; // from the glow about it to its heart
function beam(px, { body, hand, at, rows }, lens, step) {
  const from = at.R.map((r, i) => V.dot(r, lens) + at.T[i]),
    way = at.R.map((r) => r[2]);
  if (from[2] < 0.05) return;
  const far = way[2] < 0 ? Math.min(BEAM, ((from[2] - 0.05) / -way[2]) * 0.98) : BEAM,
    to = V.add(from, V.mul(way, far)),
    onto = (p) => [CX + (F * p[0]) / p[2], CY - (F * p[1]) / p[2], p[2]],
    a = onto(from),
    b = onto(to),
    n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))),
    steep = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
  const lay = (x, y, d, c, alpha) => {
    if (x < 0 || y < 0 || x >= 192 || y >= rows) return;
    const i = y * 192 + x;
    if ((body.z[i] && body.z[i] < d) || (hand && hand.z[i] > 0 && hand.z[i] < d)) return;
    const j = i * 4,
      was = (px[j + 3] / 255) * (1 - alpha),
      all = alpha + was;
    for (let k = 0; k < 3; k++) px[j + k] = (LIGHT[c][k] * alpha + px[j + k] * was) / all;
    px[j + 3] = all * 255;
  };
  for (let i = 0; i < n; i++) {
    const t = i / n,
      d = 1 / (1 / a[2] + (1 / b[2] - 1 / a[2]) * t),
      x = Math.floor(a[0] + (b[0] - a[0]) * t),
      y = Math.floor(a[1] + (b[1] - a[1]) * t),
      mote = cell(i - Math.floor(step * 1.5), 5) < 0.2,
      side = (s, c, alpha) => lay(x + (steep ? s : 0), y + (steep ? 0 : s), d, c, alpha);
    lay(x, y, d, Math.min(3, (t < 0.35 ? 3 : t < 0.55 ? 2 : t < 0.8 ? 1 : 0) + mote), 1 - 0.75 * t * t);
    if (t < 0.65) for (const s of [-1, 1]) side(s, t < 0.45 ? 1 : 0, (0.8 - t) * (mote ? 1.2 : 1));
    if (t < 0.4) for (const s of [-2, 2]) side(s, 0, 0.2);
  }
}
// The same picture under a light (`lit`, stack.js), brought up to it.
function relight(l, g) {
  const px = l.image.data;
  for (let i = 0; i < g.v.length; i++) if (l.plain[i * 4 + 3] === 255 && g.v[i]) shine(px, g.data, i, g.v[i], g.fire);
}
// The picture as it is at a step. `log` is its paint that moves (stack.js), `plain` the picture before any of it.
function enliven(l, step) {
  if (l.step === step || (!l.log && !l.lens)) return l;
  l.step = step;
  const px = l.image.data;
  px.set(l.plain);
  if (l.log)
    for (let q = l.log, n = 0; n < q.length; n += 6) {
      const c = l.coat.shade(q[n + 1], q[n + 2], [q[n + 3], q[n + 4], q[n + 5]], 0, 0, step),
        j = q[n] * 4;
      px[j] = c[0];
      px[j + 1] = c[1];
      px[j + 2] = c[2];
    }
  if (l.lens) beam(px, l, l.lens, step);
  return l;
}
// The laser's light alone, for the play area, which lays it under the gun: light takes no colour from the room.
function ray(l, step) {
  const g = new ImageData(192, l.rows);
  beam(g.data, l, l.lens, step);
  return g;
}

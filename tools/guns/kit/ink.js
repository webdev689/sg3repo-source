// The tools every gun and part is detailed with. A baked solid comes in; every pixel knows the point of the gun it
// shows, so a rib or a line is put where it really is, keeps its depth, and stays there when the gun turns. Light
// comes from the upper left. A tone is a step from 0, the outline, to 7, a worn edge; paint() and line() keep to
// whole steps, shade() may use halves.
const { raster, seen } = require('./view.js'),
  width = 192,
  height = 116;
const STEEL = 0,
  PLATE = 1,
  TRIM = 3,
  POLY = 4,
  LENS = 5,
  HOT = 6,
  BEAD = 9,
  LET = { P: PLATE, S: STEEL, V: TRIM, G: POLY, W: BEAD },
  HALF = 'abcdefg'; // in a drawing a letter from a is the half step after a digit: a .5, b 1.5
const tone = (c) => (HALF.includes(c) ? HALF.indexOf(c) + 0.5 : +c);
const clip = (s) => Math.max(0, Math.min(7, Math.round(s))),
  half = (s) => Math.max(0, Math.min(7, Math.round(s * 2) / 2)),
  step = (v) => Math.max(0, Math.min(7, Math.floor(Math.pow(Math.max(0, v) * 1.18, 0.86) * 8.4)));
// still: the gun at rest, whose every pixel was placed by hand. In a move the worn dashes along a line are left out,
// for they would crawl.
function easel(cel, stand, still = true, scale = 1) {
  const camera = raster(scale),
    { F, CX, CY } = camera,
    W = width * scale,
    H = height * scale,
    N = W * H,
    K = Array(N).fill(-1),
    S = Array(N).fill(0),
    Z = Array(N).fill(0),
    G = Array(N).fill(null),
    { R, T } = stand,
    at = (p) => seen(stand, p, scale);
  cel.forEach((q, i) => {
    if (!q || i >= N) return;
    const u = ((i % W) + 0.5 - CX) / F,
      v = -(((i / W) | 0) + 0.5 - CY) / F,
      d = q.z / Math.hypot(u, v, 1),
      e = [u * d - T[0], v * d - T[1], d - T[2]];
    K[i] = q.k === 2 ? TRIM : q.k;
    S[i] = q.k === 9 ? 6 : step(q.v);
    Z[i] = d;
    G[i] = [0, 1, 2].map((j) => R[0][j] * e[0] + R[1][j] * e[1] + R[2][j] * e[2]);
  });
  const base = S.slice(),
    kind = K.slice(),
    on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && kind[y * W + x] >= 0;
  const rim = (i) => {
    const x = i % W,
      y = (i / W) | 0;
    return (
      (x > 0 && !on(x - 1, y)) ||
      (x < W - 1 && !on(x + 1, y)) ||
      (y > 0 && !on(x, y - 1)) ||
      (y < H - 1 && y !== 2 * CY - 1 && !on(x, y + 1))
    );
  };
  // Repaint what a rule claims. The rule sees the gun's own coordinates and gives [stuff, step] or nothing.
  const lay = (round) => (rule) =>
    G.forEach((g, i) => {
      if (!g || rim(i)) return;
      const r = rule(g, i, kind[i], base[i], i % W, (i / W) | 0, cel[i]);
      if (r) {
        K[i] = r[0];
        S[i] = round(r[1]);
      }
    });
  // A line a pixel wide between two points of the gun, hidden where the gun hides it. tone: a step, or a rule along it.
  const line = (a, b, k, tone, o = {}) => {
    const p = at(a),
      q = at(b);
    if (p[2] < 0.02 || q[2] < 0.02) return;
    const dx = q[0] - p[0],
      dy = q[1] - p[1],
      steep = Math.abs(dy) > Math.abs(dx),
      n = Math.ceil(Math.abs(steep ? dy : dx));
    let last = -1;
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0,
        x = Math.floor(p[0] + dx * t) + (o.dx || 0),
        y = Math.floor(p[1] + dy * t) + (o.dy || 0),
        j = y * W + x;
      if (x < 0 || y < 0 || x >= W || y >= H || j === last || kind[j] < 0) continue;
      last = j;
      const d = 1 / (1 / p[2] + (1 / q[2] - 1 / p[2]) * t);
      if (d > Z[j] + (o.over ?? 0.008) || rim(j)) continue;
      const s = typeof tone === 'function' ? tone(t, i) : tone;
      if (s === null) continue;
      K[j] = k;
      S[j] = (o.half ? half : clip)(s);
      if (o.solid) {
        const c = o.solid === 'up' ? j - W : j - 1;
        if (kind[c] >= 0 && !rim(c)) {
          K[c] = k;
          S[c] = clip(s);
        }
      }
    }
  };
  const put = (x, y, k, s, depth) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x;
    K[i] = k;
    S[i] = half(s);
    if (depth) Z[i] = depth;
  };
  // A small drawing put down by the pixel, its corner at one. Letters choose the stuff, digits the step, a point
  // leaves it be.
  const stamp = (x0, y0, rows, depth, k = PLATE) =>
    rows.forEach((r, j) => {
      let x = x0,
        m = k;
      for (const c of r) {
        if (LET[c] !== undefined) {
          m = LET[c];
          continue;
        }
        if (c !== '.') put(x, y0 + j, m, tone(c), depth);
        x++;
      }
    });
  // A small drawing on a sheet of the gun: its upper left corner at [x,y,z], square to the bore, `px` metres to its
  // pixel. It turns with the gun.
  const plate = (rows, [x0, y0, z0], px, lift = 0.001) => {
    const g = rows.map((r) => {
        let m = PLATE;
        const o = [];
        for (const c of r) {
          if (LET[c] !== undefined) {
            m = LET[c];
            continue;
          }
          o.push(c === '.' ? 0 : [m, tone(c)]);
        }
        return o;
      }),
      c = [0, 1, 2].map((j) => -(R[0][j] * T[0] + R[1][j] * T[1] + R[2][j] * T[2])); // the eye, in the gun's axes
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5 - CX) / F,
          v = -(y + 0.5 - CY) / F,
          d = [0, 1, 2].map((j) => R[0][j] * u + R[1][j] * v + R[2][j]),
          t = (z0 - c[2]) / d[2];
        if (!(t > 0)) continue;
        const q = g[Math.floor((y0 - c[1] - d[1] * t) / px + 1e-6)]?.[Math.floor((c[0] + d[0] * t - x0) / px + 1e-6)];
        if (q && t < (Z[y * W + x] || 9) + 0.012) put(x, y, q[0], q[1], t - lift);
      }
  };
  const drop = (test) =>
    G.forEach((g, i) => {
      if (g && test(g, i, kind[i])) {
        K[i] = -1;
        Z[i] = 0;
      }
    });
  const near4 = (i) => [i - 1, i + 1, i - W, i + W].filter((j) => j >= 0 && j < N);
  // The end of every picture: slits and pinholes close into the gun's own shadow, and no lone pixel glints.
  const tidy = () => {
    const done = new Uint8Array(N);
    for (let i = 0; i < N; i++)
      if (K[i] < 0 && !done[i]) {
        const q = [i];
        done[i] = 1;
        for (let n = 0; n < q.length; n++)
          for (const j of near4(q[n]))
            if (K[j] < 0 && !done[j]) {
              done[j] = 1;
              q.push(j);
            }
        if (q.length < 9)
          for (const j of q) {
            const by = near4(j).filter((k) => K[k] >= 0);
            K[j] = PLATE;
            S[j] = 0;
            Z[j] = Z[by[0] ?? q[0]] || Z[q[0] - 1];
          }
      }
    K.forEach((k, i) => {
      if ((k === PLATE || k === STEEL) && S[i] === 7 && near4(i).every((j) => S[j] < 6)) S[i] = 5;
    });
    if (!still) {
      const w = S.slice();
      K.forEach((k, i) => {
        if (k < 0 || k === TRIM || k === HOT || k === BEAD) return;
        const t = near4(i)
          .filter((j) => K[j] >= 0)
          .map((j) => w[j])
          .sort((a, b) => a - b);
        if (t.length > 3 && (w[i] > t[3] + 1 || w[i] < t[0] - 1)) S[i] = ((t[1] + t[2]) / 2) | 0;
      });
      sweep();
      sweep();
    }
  };
  // No grit: metal of one tone, one or two pixels large, is a speck and no part. It takes the nearest tone of what lies
  // round it. A line, three pixels long or more, stays.
  const sweep = () => {
    const metal = (i) => K[i] === PLATE || K[i] === STEEL || K[i] === POLY,
      near8 = (i) => {
        const x = i % W;
        return [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]
          .map((d) => i + d)
          .filter((j) => j >= 0 && j < N && Math.abs((j % W) - x) < 2);
      },
      size = new Uint16Array(N),
      was = S.slice();
    for (let i = 0; i < N; i++) {
      if (size[i] || !metal(i)) continue;
      const q = [i];
      size[i] = 1;
      for (let n = 0; n < q.length; n++)
        for (const j of near8(q[n]))
          if (!size[j] && metal(j) && Math.abs(was[j] - was[i]) <= 0.5) {
            size[j] = 1;
            q.push(j);
          }
      for (const j of q) size[j] = Math.min(q.length, 999);
    }
    for (let i = 0; i < N; i++) {
      if (size[i] > 2 || !metal(i) || rim(i)) continue;
      const by = near8(i).filter((j) => size[j] > 2 && was[j] > 0.5);
      if (by.length) S[i] = by.map((j) => was[j]).sort((p, q) => Math.abs(p - was[i]) - Math.abs(q - was[i]))[0];
    }
  };
  const rows = () =>
    K.map((k, i) =>
      k < 0 ? 0 : [k, S[i], +Z[i].toFixed(4), i < N && cel[i] ? cel[i].lamp : 0.2, cel[i] ? cel[i].fire : 0.1],
    );
  return {
    camera,
    W,
    H,
    R,
    K,
    S,
    Z,
    G,
    kind,
    base,
    cel,
    still,
    at,
    rim,
    near4,
    paint: lay(clip),
    shade: lay(half),
    line,
    put,
    stamp,
    plate,
    drop,
    tidy,
    rows,
    clip,
    half,
    near: (g, z0, z1) => g[2] > z0 && g[2] < z1,
  };
}
module.exports = { easel, STEEL, PLATE, TRIM, POLY, LENS, HOT, BEAD, W: width, H: height };

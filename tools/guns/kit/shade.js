// The light on an aimed sight, cut hard and clean, with no grit on it: the owner's choice.
const relief = require('./relief.js'),
  { F } = require('./view.js'),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Each face takes one whole tone from the way it leans, and a wide one breaks into three flats on a slant. The corner
// that meets the light wears bright, in runs; an inner corner is dark; and black lies wherever one part stands before
// another.
const L = [-0.5, 0.75, -0.43],
  STEPS = [
    [0.9, 5],
    [0.7, 4],
    [0.4, 3],
    [0.05, 2],
    [-9, 1],
  ],
  LIFT = { 3: 1, 4: -1, 6: 3 }; // by stuff: violet and what glows lie brighter, rubber darker
module.exports = (t, ink) => {
  const { K, S, Z, W, H, cel, near4, rim } = t,
    N = W * H,
    ray = (i) => [((i % W) + 0.5 - 96) / F, (53.5 - ((i / W) | 0)) / F, 1],
    on = (i) => cel[i] && K[i] >= 0,
    lit = (i) => dot(cel[i].n, L);
  // Is j on the same sheet of metal as i would reach there? Else it stands before (1) or behind (-1).
  const gap = (i, j) => {
    const n = cel[i].n,
      r = ray(j),
      q = ray(i),
      u = dot(n, r),
      z = Math.abs(u) > 0.04 ? (dot(n, q) * Z[i]) / u : Z[i],
      tol = 0.0016 + 0.012 * Z[i],
      d = Z[j] - (z > 0 && z < Z[i] * 1.6 ? z : Z[i]);
    if (Math.abs(d) < tol || Math.abs(Z[j] - Z[i]) < tol) return 0;
    return Z[j] < Z[i] ? 1 : -1;
  };
  const tone = Array(N).fill(0),
    mark = new Int32Array(N).fill(-1),
    area = [];
  for (let i = 0; i < N; i++)
    if (on(i)) {
      const d = lit(i);
      let s = STEPS.find((q) => d >= q[0])[1] + (LIFT[K[i]] || 0);
      if (cel[i].sh < 0.4 && d > 0.1) s -= 1;
      if (cel[i].ao < 0.3) s -= 1;
      tone[i] = Math.max(1, s);
    }
  // The sheets: what lies together and leans one way.
  for (let i = 0; i < N; i++) {
    if (!on(i) || mark[i] >= 0) continue;
    const q = [i],
      a = { x0: W, x1: 0, y0: H, y1: 0, n: 0 };
    mark[i] = area.length;
    for (let k = 0; k < q.length; k++) {
      const c = q[k],
        x = c % W,
        y = (c / W) | 0;
      a.n++;
      a.x0 = Math.min(a.x0, x);
      a.x1 = Math.max(a.x1, x);
      a.y0 = Math.min(a.y0, y);
      a.y1 = Math.max(a.y1, y);
      for (const j of near4(c))
        if (on(j) && mark[j] < 0 && K[j] === K[c] && dot(cel[c].n, cel[j].n) > 0.985 && !gap(c, j)) {
          mark[j] = area.length;
          q.push(j);
        }
    }
    area.push(a);
  }
  for (let i = 0; i < N; i++) {
    if (!on(i) || K[i] === ink.BEAD) continue;
    const x = i % W,
      y = (i / W) | 0,
      a = area[mark[i]];
    let s = tone[i];
    if (a.n > 36 && a.x1 - a.x0 > 4 && a.y1 - a.y0 > 2 && K[i] !== ink.TRIM) {
      const g = (x - a.x0 + (y - a.y0) * 1.4) / (a.x1 - a.x0 + (a.y1 - a.y0) * 1.4);
      s = Math.max(1, s + (g < 0.3 ? 1 : g > 0.72 ? -1 : 0));
    }
    // Far off a part is two or three pixels wide: its lit side is light and only its other side is dark.
    if (rim(i)) {
      const free = (j) => !on(j);
      S[i] = Z[i] > 0.4 && (free(i - 1) || free(i - W)) && !(free(i + 1) && !free(i - 1)) ? (free(i - W) ? 6 : 4) : 0;
      continue;
    }
    // Violet is cut like a stone: flat tones along it, darker by the row, a glint across it on a slant.
    if (K[i] === ink.TRIM && a.n > 8) {
      const w = (x - a.x0) / Math.max(1, a.x1 - a.x0),
        g = x - a.x0 + y - a.y0,
        top = on(i - W) && K[i - W] !== K[i],
        foot = on(i + W) && K[i + W] !== K[i];
      S[i] = Math.min(
        7,
        (top ? (w < 0.3 ? 7 : w < 0.7 ? 6 : 5) : foot ? (w < 0.5 ? 3 : 2) : w < 0.3 ? 5 : w < 0.7 ? 4 : 3) +
          (g > 8 && g < 12 ? 1 : 0),
      );
      continue;
    }
    let up = 0,
      down = 0,
      back = 0;
    for (const j of near4(i)) {
      if (!on(j)) continue;
      const g = gap(i, j);
      if (g === 1) {
        back = 1;
        continue;
      }
      if (g) continue;
      const c = dot(cel[i].n, cel[j].n);
      if (c > 0.93) continue;
      const p = ray(i).map((v) => v * Z[i]),
        q = ray(j).map((v) => v * Z[j]),
        bend = [0, 1, 2].reduce((m, k) => m + (cel[i].n[k] - cel[j].n[k]) * (p[k] - q[k]), 0);
      if (bend > 0) {
        if (lit(i) >= lit(j)) up = Math.max(up, 1 - c);
      } else if (lit(i) <= lit(j)) down = Math.max(down, 1 - c);
    }
    if (back) s = 0;
    else if (up > 0.07 && lit(i) > 0.1) {
      const w = (x - a.x0 + (y - a.y0)) / Math.max(1, a.x1 - a.x0 + a.y1 - a.y0);
      s = lit(i) > 0.6 ? (w < 0.42 ? 7 : w < 0.75 ? 6 : 5) : Math.min(6, s + (w < 0.6 ? 2 : 1));
    } else if (down > 0.07) s = Math.max(0, s - 2);
    if (cel[i].pt > 0.15) s = 0;
    S[i] = Math.max(0, Math.min(7, s));
  }
  relief(t, ink);
  // No lone pixel: one that no neighbour on its sheet comes near takes the middle of theirs.
  for (let r = 0; r < 2; r++) {
    const w = S.slice();
    for (let i = 0; i < N; i++) {
      if (!on(i) || rim(i) || K[i] === ink.BEAD) continue;
      const n = near4(i)
        .filter(on)
        .map((j) => w[j])
        .sort((p, q) => p - q);
      if (n.length === 4 && n.every((v) => Math.abs(v - w[i]) > 1)) S[i] = n[1];
    }
  }
};

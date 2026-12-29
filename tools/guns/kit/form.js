// The light on an aimed view, from the solid's own shape: a face square to the eye stands at the middle of its ramp,
// what leans to the upper left climbs, what leans away or is shut in or shaded falls, and every flat runs softly from
// light to dark. A near black line goes round the whole and wherever one thing stands before another. Where two faces
// meet: a worn line on the outer corner that faces the light, a dark one in an inner corner.
const point = (t, i) => {
  if (t.at3) return t.at3[i];
  const z = t.Z[i];
  if (t.flat) return [(i % t.W) / t.flat, -((i / t.W) | 0) / t.flat, z];
  const { CX, CY, F } = t.camera;
  return [(((i % t.W) + 0.5 - CX) / F) * z, ((CY - 0.5 - ((i / t.W) | 0)) / F) * z, z];
};
function edge(t, i, shine = 1.7) {
  const { cel, near4, Z, K } = t,
    a = cel[i],
    p = point(t, i),
    lit = (n) => n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
  let up = 0,
    down = 0;
  for (const j of near4(i)) {
    const b = cel[j];
    if (!b || K[j] < 0 || Math.abs(Z[i] - Z[j]) > 0.012 + 0.02 * Z[i]) continue;
    const c = a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2];
    if (c > 0.9) continue;
    const q = point(t, j),
      bend = (a.n[0] - b.n[0]) * (p[0] - q[0]) + (a.n[1] - b.n[1]) * (p[1] - q[1]) + (a.n[2] - b.n[2]) * (p[2] - q[2]);
    if (bend > 0) {
      if (lit(a.n) >= lit(b.n)) up = Math.max(up, Math.min(1, (1 - c) * 2.4) * Math.max(0, 0.4 + lit(a.n)));
    } else if (lit(a.n) <= lit(b.n)) down = Math.max(down, Math.min(1, (1 - c) * 2.4));
  }
  return up * shine - down * 1.5;
}
const L = [-0.507, 0.75, -0.426];
// For a gun in the hand the lamp hangs close by, up and to the left of its middle, so one long flat runs from light
// to dark.
const LAMP = [-0.355, 0.505, -0.05],
  REACH = 0.7;
function near(t, i, n) {
  const p = point(t, i),
    d = LAMP.map((v, k) => v - p[k]),
    l = Math.hypot(...d);
  return [(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l, REACH - l];
}
// The solid as it stands under the light. `as`: a stand whose light it keeps, wherever it is seen from.
const posed = (t, as) => {
  if (!as) return t;
  const cel = t.cel.map((q, i) =>
    q && t.G[i]
      ? { ...q, n: as.R.map((r) => r.reduce((s, v, k) => s + v * t.R.reduce((m, u, j) => m + u[k] * q.n[j], 0), 0)) }
      : q,
  );
  return { ...t, cel, at3: t.G.map((g) => g && as.R.map((r, k) => r[0] * g[0] + r[1] * g[1] + r[2] * g[2] + as.T[k])) };
};
module.exports = (e, { STEEL, PLATE, TRIM, POLY, BEAD }, o = {}) => {
  const t = posed(e, o.as),
    { K, S, Z, W, H, cel, rim, near4, half } = t,
    BASE = { [STEEL]: 3.2, [PLATE]: 3.4, [TRIM]: 4, [POLY]: 2.9 };
  cel.forEach((q, i) => {
    if (!q || i >= W * H || K[i] < 0 || K[i] === BEAD) return;
    const { CX, CY, scale } = t.camera,
      x = ((i % W) + 0.5 - CX) / (20 * scale),
      y = (CY - 0.5 - ((i / W) | 0)) / (40 * scale),
      [nl, by] = o.lamp && !t.flat ? near(t, i, q.n) : [q.n[0] * L[0] + q.n[1] * L[1] + q.n[2] * L[2], 0],
      flat = !o.lamp && q.n[2] < -0.97,
      d = nl - 0.426;
    let s =
      (BASE[K[i]] ?? 3.3) +
      (t.flat || K[i] === TRIM ? 0 : (o.base ?? 0)) +
      by * (o.lamp ?? 0) +
      (d > 0 ? Math.min(o.top ?? 9, d * (K[i] === POLY ? 4.5 : (o.up ?? 8))) : d * 5.5) -
      (1 - q.ao) * 2.0 -
      (1 - q.sh) * 1.2 * Math.max(0.3, nl) +
      (flat ? Math.max(-1.3, Math.min(1.5, -x * 1.1 + y * 0.6)) : 0);
    if (o.lines) s += edge(t, i, o.shine) - (q.pt > 0.1 ? q.pt * 8 : 0);
    if ((t.at3 ? t.at3[i][2] : Z[i]) > 0.45) s = 1 + (s - 1) * 0.8;
    const back = near4(i).some((j) => K[j] >= 0 && Z[i] - Z[j] > 0.012 + 0.02 * Z[i]);
    const cut = o.whole ? (v) => Math.max(0, Math.min(7, Math.round(v))) : half;
    S[i] = rim(i) ? 0 : Math.max(1, back ? Math.min(cut(s - 2.2), 1.5) : cut(s));
  });
};

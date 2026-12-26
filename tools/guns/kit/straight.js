// The perspective check, on the solid itself. Everything is seen through one camera, so a picture can only go out of
// perspective where the solid does: a face that runs along the gun must run along the bore exactly, for then every
// long edge of it runs to the crosshair. One that is nearly parallel, but not, is named here, and the build stops. A
// real taper is steeper than ten degrees, or is named in the gun's `slants`: {what it is:[the z it runs from, to]}.
const { F, CX, CY } = require('./view.js'),
  LEAST = 0.8,
  MOST = 10,
  ENOUGH = 12;
module.exports = (id, cel, { R, T }, slants = {}) => {
  const W = 192,
    found = new Map(),
    n = cel.map((q) => q && [0, 1, 2].map((j) => R[0][j] * q.n[0] + R[1][j] * q.n[1] + R[2][j] * q.n[2]));
  cel.forEach((q, i) => {
    if (!q || i % W === 0 || i % W === W - 1) return;
    const a = n[i],
      by = [i - 1, i + 1, i - W, i + W]
        .map((j) => n[j])
        .filter((b) => b && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.9994);
    if (by.length < 3) return; // only within a flat face, not on its edge
    const lean = Math.abs(Math.asin(Math.max(-1, Math.min(1, a[2])))) * 57.29578;
    if (lean < LEAST || lean > MOST) return;
    const u = ((i % W) + 0.5 - CX) / F,
      v = -(((i / W) | 0) + 0.5 - CY) / F,
      d = q.z / Math.hypot(u, v, 1),
      e = [u * d - T[0], v * d - T[1], d - T[2]],
      z = R[0][2] * e[0] + R[1][2] * e[1] + R[2][2] * e[2];
    if (Object.values(slants).some(([p, r]) => z >= p && z <= r)) return;
    const k = a.map((c) => Math.round(c * 20)).join();
    const f = found.get(k) || { n: 0, lean: 0, z0: 9, z1: -9, x: 0, y: 0 };
    f.n++;
    f.lean += lean;
    f.z0 = Math.min(f.z0, z);
    f.z1 = Math.max(f.z1, z);
    f.x += i % W;
    f.y += (i / W) | 0;
    found.set(k, f);
  });
  return [...found.values()]
    .filter((f) => f.n >= ENOUGH)
    .map(
      (f) =>
        `  ${id}: a face ${(f.lean / f.n).toFixed(1)} degrees off the bore, ${f.n} pixels about ${Math.round(f.x / f.n)},${Math.round(f.y / f.n)}, z ${f.z0.toFixed(3)} to ${f.z1.toFixed(3)}`,
    );
};

// The hand on the gun: a pose, the middle of its grasp laid on a point, turned with the gun. Its depth becomes the
// gun's own, so whichever is nearer covers the other.
const FLIP = [1, -1, -1]; // the eye's axes to the hand's: both y and z the other way
const flipped = (R) => R.map((x, j) => x.map((v, i) => v * FLIP[i] * FLIP[j]));
const palm = (h) => {
  const p = h.at(20, 2, -9);
  return h.hold && h.hold.length === 2 ? [h.hold[0], h.hold[1], p[2]] : h.hold ? h.at(...h.hold) : p;
}; // two numbers: a pixel of the pose's own drawing
// The shoulders in the eye's space, in metres: the left one forward, as a rifle is held, the right one back.
const SHOULDER = [
  [-0.17, -0.24, 0.14],
  [-0.2, -0.22, 0],
];
const FOOT = 116; // the last row of the picture, below the screen's edge
// An arm hung between a wrist and a shoulder: the elbow of two bones, `a` and `b` long, on the side the arm is
// wanted. The shoulder gives a little to a hand that is further off than the arm is long.
function hung(wrist, want, shoulder, a, b) {
  let n = V.sub(shoulder, wrist),
    d = V.len(n);
  const far = (a + b) * 0.985;
  if (d > far) {
    shoulder = V.add(wrist, V.mul(n, far / d));
    d = far;
  }
  n = V.unit(n);
  const k = (a * a - b * b + d * d) / (2 * d),
    r = Math.sqrt(Math.max(0, a * a - k * k));
  return [V.add(V.add(wrist, V.mul(n, k)), V.mul(V.unit(V.sub(want, V.mul(n, V.dot(want, n)))), r)), shoulder];
}
// pose: {wrist,turn,...}; at: the grasp in the eye's space; R: a turn on top of the pose's own; keep: how much the
// forearm stays with the shoulder; sag: how far the elbow hangs at least, and `low`, out of sight if it can; right:
// the arm drawn in a mirror; f: the lens; unit: metres to the hand's unit. Each joint goes through the lens by
// itself, so what is further off is smaller. Gives the row the hand's shader reads.
function handRow(pose, at, R, steel, { f, unit: u, hold, keep = 0.6, sag = 0, right = 0, low = 0 }) {
  const h = skeleton(pose);
  h.hold = hold || pose.hold;
  const c = palm(h),
    r = flipped(
      R || [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    ),
    back = (p) => [0, 1, 2].map((i) => r[i][0] * p[0] + r[i][1] * p[1] + r[i][2] * p[2]),
    on = (p) => [0, 1, 2].map((i) => r[0][i] * p[0] + r[1][i] * p[1] + r[2][i] * p[2]);
  const seen = (p) => {
    const q = on(V.sub(p, c)),
      k = f / Math.max(0.1, at[2] - q[2] * u);
    return [96 + (at[0] + q[0] * u) * k, 54 - (at[1] - q[1] * u) * k, (q[2] * u * f) / at[2], u * k];
  }; // where it is drawn, its depth and its size
  {
    const d = V.unit(V.sub(h.elbow, h.wrist)),
      w = V.mix(on(d), d, keep),
      eye = (p) => {
        const q = on(V.sub(p, c));
        return [at[0] + q[0] * u, at[1] - q[1] * u, at[2] - q[2] * u];
      },
      own = (e) => V.add(c, back([(e[0] - at[0]) / u, (at[1] - e[1]) / u, (at[2] - e[2]) / u]));
    // The elbow hangs lower until the arm leaves the picture by its bottom, clear of its side; a hand on the gun lets
    // it hang out of sight, if it can.
    const px = (q) => {
        const k = f / Math.max(0.1, q[2]);
        return [96 + q[0] * k, 54 - q[1] * k, k * u * (q === E ? 9 : 14)];
      },
      leaves = () => {
        const p = [eye(h.wrist), E, S].map(px);
        for (const i of [1, 2]) {
          const [a, b] = [p[i - 1], p[i]];
          if (b[1] > FOOT) {
            const t = Math.max(0, (FOOT - a[1]) / (b[1] - a[1]));
            return a[0] + (b[0] - a[0]) * t - (a[2] + (b[2] - a[2]) * t);
          }
        }
        return -1;
      };
    let E, S;
    for (let n = 0; n < 150; n++, sag += 0.02) {
      [E, S] = hung(eye(h.wrist), V.unit([w[0], -w[1] - sag, -w[2]]), SHOULDER[right], FORE * u, UPPER * u);
      if (right || (leaves() > 6 && !(low && sag < 0.8 && px(E)[1] < FOOT))) break;
    }
    // no nearer than the eye can see
    if (S[2] < 0.11) S = E[2] > 0.12 ? V.mix(E, S, (E[2] - 0.11) / (E[2] - S[2])) : V.add(E, [-0.05, -0.2, 0]);
    h.elbow = own(E);
    h.shoulder = own(S);
  }
  const d = pack(h, undefined, 0, steel),
    n = PARTS + 2 * (steel ? d[(PARTS - 1) * 4 + 2] : 0);
  for (let i = 0; i < n; i++) {
    const k = i * 4,
      p = [d[k], d[k + 1], d[k + 2]];
    if (i > FRAME && i < FRAME + 4) {
      d.set(on(p), k);
      continue;
    }
    if (i === PARTS - 1) continue;
    const [x, y, z, m] = seen(p);
    d[k] = x;
    d[k + 1] = y;
    d[k + 2] = z;
    if (i < FRAME) d[k + 3] *= m;
    else if (i >= PARTS) {
      const kind = i % 2 ? 0 : Math.floor(d[k + 3] / 32);
      d[k + 3] = (d[k + 3] - 32 * kind) * m + 32 * kind;
    }
  }
  return d;
}
if (typeof module !== 'undefined') module.exports = { handRow };

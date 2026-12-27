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
// wanted. The shoulder
// gives a little to a hand that is further off than the arm is long.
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
function handRow(pose, at, R, steel, { f, unit: u, hold, keep = 0.6, sag = 0, right = 0, low = 0, clearance = 6 }) {
  const h = skeleton(pose);
  if (pose.contacts) {
    h.joints = pose.contacts;
    h.web = true;
  }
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
    // The elbow hangs lower until the arm leaves the picture by its bottom, clear of its side; a hand on the gun
    // lets it hang out of sight, if it can.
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
    // With the stockless receiver raised, tuck the right shoulder forward into the hold.
    const brace = right && low,
      shoulder = brace ? [-0.146, -0.224, 0.028] : SHOULDER[right];
    let E, S;
    for (let n = 0; n < 150; n++, sag += 0.02) {
      [E, S] = hung(eye(h.wrist), V.unit([w[0], -w[1] - sag, -w[2]]), shoulder, FORE * u, UPPER * u);
      if ((right && !low) || (brace && sag > 1.3) || (leaves() > clearance && !(low && sag < 0.8 && px(E)[1] < FOOT)))
        break;
    }
    if (S[2] < 0.11) S = E[2] > 0.12 ? V.mix(E, S, (E[2] - 0.11) / (E[2] - S[2])) : V.add(E, [-0.05, -0.2, 0]);
    // no nearer than the eye can see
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
// The two hands on a handgun, in the gun's own axes and in millimetres: the wrist, the way the hand runs and the
// way its thumb's side faces, then the joints of each finger and of the thumb, knuckle to tip. The right hand's
// index goes through the guard, its thumb lies along the frame and its other fingers close round the front of the
// grip until their tips show on the left of it. The left palm closes over them, its thumb forward under the
// right one.
const HANDGUN = {
  ready: {
    trigger: {
      wrist: [5, -56, 90],
      along: [0.39, -0.17, 1],
      side: [-0.1, 1, 0.12],
      elbow: [2.42, 0.7],
      index: [
        [32, -45, 158],
        [25, -46, 193],
        [9, -47, 204],
        [-6, -47, 199],
      ],
      middle: [
        [33, -60, 150],
        [22, -64, 184],
        [-6, -64, 188],
        [-26, -62, 158],
      ],
      ring: [
        [33, -77, 147],
        [22, -80, 180],
        [-6, -80, 184],
        [-26, -78, 156],
      ],
      pinky: [
        [28, -92, 143],
        [19, -95, 176],
        [-5, -95, 180],
        [-25, -93, 153],
      ],
      thumb: [
        [4, -42, 100],
        [-12, -36, 108],
        [-21, -28, 132],
        [-22, -24, 158],
      ],
    },
    support: {
      wrist: [-38, -84, 66],
      along: [0.08, -0.05, 1],
      side: [-0.12, 1, 0.05],
      elbow: [3.2, 0.35],
      index: [
        [-36, -60, 166],
        [-26, -64, 198],
        [4, -66, 208],
        [30, -66, 196],
      ],
      middle: [
        [-38, -77, 166],
        [-27, -81, 196],
        [4, -82, 206],
        [31, -82, 192],
      ],
      ring: [
        [-37, -93, 162],
        [-26, -97, 191],
        [3, -98, 201],
        [29, -97, 187],
      ],
      pinky: [
        [-34, -108, 156],
        [-23, -112, 184],
        [2, -113, 194],
        [24, -111, 181],
      ],
      thumb: [
        [-34, -62, 98],
        [-34, -53, 126],
        [-32, -47, 156],
        [-30, -43, 184],
      ],
    },
  },
  // Aimed, the right wrist comes in behind the gun.
  aim: { trigger: { wrist: [14, -58, 80] } },
};
// How far each hand of a gun's hold is moved from there: in millimetres and degrees about its palm, on the gun's axes,
// its fingers opened from the knuckles, its knuckles moved out and its thumb moved from its root to its tip.
const STILL = {
    along: 0,
    across: 0,
    height: 0,
    twist: 0,
    tilt: 0,
    fingers: 100,
    knuckles: 0,
    thumb: 0,
    out: 0,
    arm: 0,
  },
  braceOf = (gun) => ({ trigger: { ...STILL, ...gun.brace?.trigger }, support: { ...STILL, ...gun.brace?.support } });
function nudged({ wrist, along, side, elbow, ...fingers }, m, right, root) {
  const rad = Math.PI / 180,
    [c, s] = [Math.cos(m.twist * rad), Math.sin(m.twist * rad)],
    [d, t] = [Math.cos(m.tilt * rad), Math.sin(m.tilt * rad)],
    spin = ([x, y, z]) => {
      const up = y * c - x * s;
      return [x * c + y * s, up * d + z * t, z * d - up * t];
    },
    palm = V.mix(root, fingers.middle[0], 0.6),
    place = (p) => V.add(V.add(palm, spin(V.sub(p, palm))), [m.across, m.height, m.along]),
    ahead = V.unit(along);
  for (const n in fingers) {
    const q = fingers[n];
    fingers[n] = q.map((p, i) => {
      if (n === 'thumb') return place(V.add(p, V.mul([m.out * (right ? -1 : 1), m.thumb, 0], i / 3)));
      if (right && n === 'index') return place(p); // it stays on the trigger
      let reach = 0;
      for (let j = 1; j <= i; j++) reach += Math.hypot(...V.sub(q[j], q[j - 1]));
      const out = i < 2 ? m.knuckles * (right ? 1 : -1) : 0;
      return place(V.add(V.mix(V.add(q[0], V.mul(ahead, reach)), p, m.fingers / 100), [out, 0, 0]));
    });
  }
  return {
    wrist: place(wrist),
    along: spin(along),
    side: spin(side),
    elbow: [elbow[0] + m.arm * rad, elbow[1]],
    ...fingers,
  };
}
// A gun can hold its hands its own way (`hands`), and move them (`brace`).
function carmineGrips(aim, gun, brace = braceOf(gun)) {
  const hand = (which, right) => {
    const sign = right ? -1 : 1,
      size = 1.04,
      held = { ...HANDGUN.ready[which], ...(aim && HANDGUN.aim[which]), ...gun.hands?.[which] },
      { wrist, along, side, elbow, ...fingers } = nudged(held, brace[which], right, HANDGUN.ready[which].wrist);
    const orient = ([x, y, z]) => [x * sign, -y, -z];
    const at = wrist.map((v, i) => (v * (i === 0 ? sign : 1)) / 1000);
    const turn = angles(orient(along), orient(side));
    const local = (p) => V.mul(orient(V.sub(p, wrist)), 0.001 / (HAND * size));
    const contacts = Object.fromEntries(Object.entries(fingers).map(([n, points]) => [n, points.map(local)]));
    return { right, size, pose: { ...GRIP.pose, turn, elbow, contacts, hold: [0, 0, 0] }, at };
  };
  return { trigger: hand('trigger', 1), support: hand('support', 0) };
}

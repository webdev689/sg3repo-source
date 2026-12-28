// A gun as a hand feels it, and a grip laid on it: where the palm sits, how it is turned, and fingers that close
// until they touch. Gun space: metres, +x right, +y up, +z to the muzzle, the bore on the axis. A view is where the
// gun stands before the eye, then the lens.
const HOLD = [13, 0, -7]; // the middle of the grasp, in the hand's own axes
const box = (q, x0, x1, y0, y1, z0, z1, r) => {
  const d = [
    Math.abs(q[0] - (x0 + x1) / 2) - (x1 - x0) / 2 + r,
    Math.abs(q[1] - (y0 + y1) / 2) - (y1 - y0) / 2 + r,
    Math.abs(q[2] - (z0 + z1) / 2) - (z1 - z0) / 2 + r,
  ];
  return Math.hypot(...d.map((v) => Math.max(v, 0))) + Math.min(Math.max(...d), 0) - r;
};
const tube = (q, r, a, b) => {
  const d = Math.hypot(q[0], q[1]) - r,
    e = Math.abs(q[2] - (a + b) / 2) - (b - a) / 2;
  return Math.min(Math.max(d, e), 0) + Math.hypot(Math.max(d, 0), Math.max(e, 0));
};
const cone = (q, r0, r1, a, b) => tube(q, r0 + (r1 - r0) * Math.min(1, Math.max(0, (q[2] - a) / (b - a))), a, b);
// The long grip: a raked column under the handguard, ribbed, flared at its foot.
const longGrip = (q) => {
  const y = q[1] + 0.03,
    x = q[0],
    z = q[2] - 0.365 + y * 0.1,
    t = -y,
    r = 0.0148 + 0.002 * Math.min(1, Math.max(0, (t - 0.095) / 0.021));
  return Math.min(
    Math.max((Math.hypot(x, z / 1.15) - r) * 0.9, Math.abs(y + 0.06) - 0.0645),
    box(q, -0.015, 0.015, -0.0345, -0.025, 0.335, 0.397, 0.0016),
  );
};
// The magazine: a box in the well, curving forward as it drops. The fist lies round it, or under it to tap it home.
const magazine = (q) => {
  const t = Math.max(0, Math.min(0.15, -0.056 - q[1]));
  return box([q[0], q[1], q[2] - 0.106 - t * t * 0.62], -0.0125, 0.0125, -0.24, -0.056, -0.0345, 0.0345, 0.003);
};
// What a hand can take hold of on a gun: its shape, the way its length runs (`turn` takes the holder's axes to the
// gun's), its middle, how far a hand may slide along it, how far off its middle the thumb lies; a fist lies square
// across what it holds. `set` puts the palm further along it than its middle, as a hand goes behind a grip and not
// before it. `size` brings a hand that holds something further off to the finger width of the owner's hold on the
// handguard. A gun's own magazines come as `clasps`; one too fat for a fist lies `across` the palm. feel is the gun's
// own shape to the hand; under and well are where the kit's parts stand on it.
const from = (p, [x, y, z] = [0, 0, 0]) => [p[0] - x, p[1] - y, p[2] - z],
  UPRIGHT = { turn: (p) => [p[1], p[2], p[0]], back: (p) => [p[2], p[0], p[1]], fist: 1 };
// The grip behind the trigger, raked back as it drops, and the end of the receiver over it, which the thumb goes
// round and not through. The right hand is a left one in a mirror.
const RAKE = [0.917, 0.4],
  trigger = (q) => {
    const y = q[1] + 0.079,
      z = q[2] + 0.025;
    return Math.min(
      box(
        [q[0], y * RAKE[0] + z * RAKE[1], z * RAKE[0] - y * RAKE[1]],
        -0.0146,
        0.0146,
        -0.05,
        0.05,
        -0.0215,
        0.0195,
        0.008,
      ),
      box(q, -0.0135, 0.0135, -0.048, 0.016, -0.052, 0.07, 0.003),
    );
  };
const holdsOf = (
  {
    feel,
    clasps = [],
    mounts: { under, well, hand = [0, 0, 0], cradle = [0, 0, 0] },
    span = [0.205, 0.45],
    thumb = 0.036,
  },
  which = 0,
) => ({
  guard: { gap: feel, turn: (p) => p, back: (p) => p, mid: cradle, span, thumb },
  long: {
    gap: (q) => Math.min(feel(q), longGrip(from(q, under))),
    ...UPRIGHT,
    mid: V.add([0, -0.0965, 0.3716], under),
    span: [-0.03, 0.01],
    thumb: 0.027,
    size: 1.25,
  },
  trigger: {
    gap: (q) => trigger(from(q, hand)),
    turn: (p) => [p[1], p[2] * RAKE[0] - p[0] * RAKE[1], p[2] * RAKE[1] + p[0] * RAKE[0]],
    back: (p) => [p[2] * RAKE[0] - p[1] * RAKE[1], p[0], p[1] * RAKE[0] + p[2] * RAKE[1]],
    fist: 1,
    mid: V.add([0, -0.079, -0.025], hand),
    set: [-0.038, 0, 0],
    span: [-0.03, 0.03],
    thumb: 0.03,
    size: 0.92,
  },
  mag: (({ gap = magazine, mid = [0, -0.128, 0.11], overhand, across, ...own } = {}) => ({
    gap: (q) => gap(from(q, well)),
    // A cell inserted from above takes the same transverse grip, half-turned about its width.
    ...(overhand ? { turn: flip, back: flip } : across ? { turn: (p) => p, back: (p) => p } : UPRIGHT),
    mid: V.add(mid, well),
    span: [-0.03, 0.03],
    thumb: 0.036,
    ...own,
  }))(clasps[which]),
});
// This many metres to the hand's unit, which is a pixel where the owner set the first grip. From there distance alone
// shrinks it.
const HAND = 0.45 / 134;
// How far a point of the hand is off the gun, in the hand's units, once its grasp is at `at`.
function sense(h, at, hold) {
  const u = HAND * (hold.size || 1),
    c = h.at(...HOLD),
    toGun = (q) => {
      const d = V.sub(q, c);
      return [at[0] + d[0] * u, at[1] - d[1] * u, at[2] - d[2] * u];
    },
    fromGun = (g) => V.add(c, [(g[0] - at[0]) / u, (at[1] - g[1]) / u, (at[2] - g[2]) / u]);
  return { u, toGun, fromGun, gap: (q, r) => hold.gap(toGun(q)) / u - r };
}
// The gun's axes as the first grip was drawn, flat: true across, leaning to the vanishing point along.
const lean = (at, view) => {
  const e = V.add(at, view);
  return V.unit([-e[0] / e[2], e[1] / e[2], -1]);
};
const flip = (g) => [g[0], -g[1], -g[2]],
  unseen = (h, Z) => {
    const z = h[2] / Z[2];
    return [h[0] - z * Z[0], -(h[1] - z * Z[1]), z];
  };
const spun = (p, a, t) =>
  V.add(V.add(V.mul(p, Math.cos(t)), V.mul(V.cross(a, p), Math.sin(t))), V.mul(a, V.dot(a, p) * (1 - Math.cos(t))));
function angles(along, side) {
  along = V.unit(along);
  side = V.unit(V.sub(side, V.mul(along, V.dot(side, along))));
  const a = Math.atan2(along[1], along[0]),
    b = Math.asin(Math.max(-1, Math.min(1, along[2]))),
    u = [-Math.sin(a), Math.cos(a), 0],
    w = V.cross(along, u);
  return [a, b, Math.atan2(V.dot(side, w), V.dot(side, u))];
}
// base: {at,pose} as solved for the camera `view`. move: along and off in millimetres (below nothing, off presses the
// hand in), round, twist and arm in degrees, fingers from 0 open to 1 closed. Gives {at,pose}.
function regrip(base, view, move, elbow, hold) {
  const rad = Math.PI / 180,
    Z0 = lean(base.at, view),
    f0 = skeleton(base.pose);
  let along = hold.fist ? [Math.cos(OUT), Math.sin(OUT), 0] : unseen(f0.along, Z0),
    side = hold.fist ? [0, 0, 1] : unseen(f0.side, Z0),
    at = hold.fist ? [Math.sin(OUT) * 0.04, -Math.cos(OUT) * 0.04, 0] : [...base.at];
  const axis = [0, 0, 1],
    r = move.round * rad;
  at = spun(at, axis, r);
  along = spun(along, axis, r);
  side = spun(side, axis, r);
  at[2] = Math.min(hold.span[1], Math.max(hold.span[0], at[2] + move.along / 1000));
  let out = V.unit([Math.sin(r + OUT), -Math.cos(r + OUT), 0]);
  along = spun(along, out, move.twist * rad);
  side = spun(side, out, move.twist * rad);
  // So far in the holder's own axes; from here on in the gun's.
  at = V.add(hold.mid, hold.turn(V.add(at, hold.set || [0, 0, 0])));
  along = hold.turn(along);
  side = hold.turn(side);
  out = hold.turn(out);
  const own = (q) => hold.back(V.sub(q, hold.mid)),
    wide = (q) => V.add(hold.mid, hold.turn(q));
  const pose = { ...base.pose, turn: angles(flip(along), flip(side)), elbow: [elbow[0] + move.arm * rad, elbow[1]] };
  // The palm slides in or out until it lies on the gun.
  for (let i = 0; i < 7; i++) {
    const h = skeleton(pose),
      s = sense(h, at, hold);
    let g = 9;
    for (const [a, b, ra, rb] of solids(h).slice(7, 14))
      for (let t = 0; t <= 1; t += 0.25) g = Math.min(g, s.gap(V.mix(a, b, t), ra + (rb - ra) * t));
    at = V.add(at, V.mul(out, move.off / 1000 - (g + 0.15) * s.u));
  }
  // Each finger bends at the knuckle and the middle joint together; a joint stops when what it carries touches, or,
  // with the palm pressed in, when it is pressed in as far.
  const press = Math.max(0, -move.off / 1000) / sense(skeleton(pose), at, hold).u;
  pose.bend = [0, 1, 2, 3].map(() => [-8, 6]);
  const touch = (i, first) => {
    const h = skeleton(pose),
      s = sense(h, at, hold),
      j = h.joints[FINGERS[i]],
      w = girth(FINGERS[i]);
    let g = 9;
    for (let k = first; k < 3; k++)
      for (const t of [0.35, 0.7, 1]) g = Math.min(g, s.gap(V.mix(j[k], j[k + 1], t), w[k] + (w[k + 1] - w[k]) * t));
    return g;
  };
  for (let i = 0; i < 4; i++) {
    const b = pose.bend[i],
      go = [1, 1];
    for (let n = 0; n < 60 && (go[0] || go[1]); n++)
      for (const k of [0, 1])
        if (go[k]) {
          b[k] += k ? 3 : 2;
          if (b[k] > (k ? 100 : 88) || touch(i, k) < -0.25 - press) {
            b[k] -= k ? 3 : 2;
            go[k] = 0;
          }
        }
    if (move.fingers < 1) {
      b[0] *= move.fingers;
      b[1] *= move.fingers;
    }
  }
  // The thumb closes the other way round: each of its bones in turn lies down on the gun, on the way to the fingertips.
  {
    const h = skeleton(pose),
      s = sense(h, at, hold),
      w = girth('thumb'),
      far = (1 - move.fingers) * 9,
      tip = own(s.toGun(h.joints.index[3])),
      root = h.joints.thumb[0],
      g0 = own(s.toGun(root));
    const turn = (q) => Math.atan2(q[0], q[1]);
    let round = turn(tip) - turn(g0);
    while (round < 0) round += 2 * Math.PI; // up the thumb's side and over
    // Where each joint should come to lie: up the side in steps, reaching forward as it goes, a thumb's width off the
    // bore.
    const wrap = Math.min(round, 1.9),
      way = [0.42, 0.74, 1].map((f) => {
        const a = turn(g0) + wrap * f;
        return s.fromGun(
          wide([Math.sin(a) * hold.thumb, Math.cos(a) * hold.thumb, g0[2] + (tip[2] + REACH - g0[2]) * f]),
        );
      });
    let p = root,
      was = null;
    const lay = [];
    BONES.thumb[0].forEach((l, i) => {
      l *= SHAPE.reach;
      let best = null;
      const weigh = (d) => {
        const end = V.add(p, V.mul(d, l)),
          off = Math.abs(s.gap(end, w[i + 1]) - far);
        let sunk = 0;
        for (const t of [0.35, 0.65, 1])
          sunk = Math.max(sunk, -0.2 - s.gap(V.add(p, V.mul(d, l * t)), w[i] + (w[i + 1] - w[i]) * t));
        if (i === 0) sunk *= 0.5;
        const bent = was ? Math.acos(Math.max(-1, Math.min(1, V.dot(d, was)))) : 0,
          c = off * 8 + sunk * 20 + V.len(V.sub(way[i], end)) * 0.8 + Math.max(0, bent - 0.15) * 5;
        if (!best || c < best.c) best = { c, d, end };
      };
      // Settle from where the joint should lie, then from the way the last bone runs, and keep the better: a hand that
      // slides a little moves its thumb a little, and none stops halfway on the wrong side.
      const settle = (d) => {
        const first = best;
        best = null;
        weigh(d);
        for (let r = 0.5; r > 0.004; r *= 0.75)
          for (let k = 0; k < 12; k++) {
            const d = best.d,
              x = V.unit(V.cross(d, Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])),
              y = V.cross(d, x),
              q = (k * Math.PI) / 6;
            weigh(V.unit(V.add(d, V.mul(V.add(V.mul(x, Math.cos(q)), V.mul(y, Math.sin(q))), r))));
          }
        if (first && first.c <= best.c + 0.5) best = first;
      };
      settle(V.unit(V.sub(way[i], p)));
      if (was) settle(was);
      p = best.end;
      was = best.d;
      lay.push(p);
    });
    pose.lay = lay.map((q) => {
      const d = V.sub(q, h.wrist);
      return [V.dot(d, h.along), V.dot(d, h.side), V.dot(d, h.back)];
    });
  }
  return { at, pose };
}
const REACH = 0.02,
  OUT = -0.5; // the palm's side of the gun in the solved grip: below, a little to the left
if (typeof module !== 'undefined') module.exports = { box, tube, cone, sense, regrip, HOLD, holdsOf, angles };

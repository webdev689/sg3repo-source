// A left hand and arm as bones: x runs right, y down and z toward the eye, in the art's own pixels.
// Grown from the game's Barrage hand (tools/stargrim/barrage_hand.py): the same bones, now with a fan to the fingers.
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  unit: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const BONES = {
  index: [
    [11.55, 7.48, 5.72],
    [3.135, 2.85, 2.565, 1.995],
  ],
  middle: [
    [12.54, 8.14, 5.94],
    [3.192, 2.907, 2.622, 2.052],
  ],
  ring: [
    [11.66, 7.59, 5.72],
    [3.021, 2.736, 2.508, 1.938],
  ],
  pinky: [
    [9.24, 5.72, 4.84],
    [2.622, 2.394, 2.223, 1.71],
  ],
  thumb: [
    [10.45, 9.24, 7.26],
    [4.2, 3.25, 3.05, 2.2],
  ],
};
// Where each knuckle stands: along the palm, toward the thumb, out of the back.
const KNUCKLE = {
  index: [22.55, 7.26, 0.66],
  middle: [23.54, 2.42, 1.21],
  ring: [22, -2.42, 0.88],
  pinky: [19.58, -6.82, 0],
};
// Shape settings the whole hand shares, whatever its pose.
const SHAPE = { arm: 1, mound: 1, palm: 1, finger: 0.82, thumb: 0.86, reach: 0.62, heel: 1.1 };
const girth = (f) => BONES[f][1].map((r) => r * (f === 'thumb' ? SHAPE.thumb : SHAPE.finger));
// A pose: wrist [x,y,z]; turn [yaw,pitch,roll] in radians; elbow [angle on the screen, lean away]; for each finger
// [knuckle, middle joint] in degrees; fan in degrees; the thumb's tip, along, toward the thumb and out of the back.
function frame([a, b, c]) {
  // the hand's own axes: along it, toward its thumb, out of its back
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cc = Math.cos(c),
    sc = Math.sin(c);
  const along = [ca * cb, sa * cb, sb],
    u = [-sa, ca, 0],
    w = V.cross(along, u);
  const side = V.add(V.mul(u, cc), V.mul(w, sc));
  return { along, side, back: V.cross(along, side) };
}
// The arm's two bones, wrist to elbow and elbow to shoulder: 25 and 29 centimetres.
const FORE = 75,
  UPPER = 86;
function skeleton(p, shape = SHAPE) {
  const wrist = p.wrist,
    { along, side, back } = frame(p.turn);
  const at = (a, b, c) => V.add(wrist, V.add(V.mul(along, a), V.add(V.mul(side, b), V.mul(back, c))));
  const [e, l] = p.elbow,
    elbow = V.add(wrist, V.mul([Math.cos(e) * Math.cos(l), Math.sin(e) * Math.cos(l), Math.sin(l)], FORE));
  // until the arm is hung from its shoulder (grip.js)
  const shoulder = V.add(elbow, V.mul(V.unit([-0.5, 0.8, 0.3]), UPPER));
  const joints = {};
  FINGERS.forEach((name, i) => {
    const [k, m] = p.bend[i],
      bends = [k, m, m * 0.55 + (p.tip ?? 0)],
      f = ((1.5 - i) * (p.fan ?? 0) * (1 - Math.min(Math.abs(k), 90) / 110) * Math.PI) / 180;
    const way = V.add(V.mul(along, Math.cos(f)), V.mul(side, Math.sin(f)));
    let q = at(...KNUCKLE[name]),
      t = 0;
    const chain = [q];
    bends.forEach((b, j) => {
      t += (b * Math.PI) / 180;
      q = V.add(q, V.mul(V.sub(V.mul(way, Math.cos(t)), V.mul(back, Math.sin(t))), BONES[name][0][j]));
      chain.push(q);
    });
    joints[name] = chain;
  });
  {
    // The thumb folds to lay its tip where it is asked.
    const [first, r0, r1] = BONES.thumb[0].map((l) => l * (shape.reach ?? 1)),
      target = at(...p.thumb),
      root = at(6, 7, -3);
    const knee = V.add(
      root,
      V.mul(
        V.unit(V.add(V.mul(V.unit(V.sub(target, root)), 0.62), V.add(V.mul(side, 0.55), V.mul(along, 0.25)))),
        first,
      ),
    );
    const gap = V.sub(target, knee),
      span = Math.min(Math.max(V.len(gap), Math.abs(r0 - r1) + 0.3), r0 + r1 - 0.05),
      line = V.unit(gap);
    const out = V.add(side, V.mul(back, 0.6)),
      lean = (r0 * r0 + span * span - r1 * r1) / (2 * r0 * span);
    const bow = V.mul(V.unit(V.sub(out, V.mul(line, V.dot(out, line)))), Math.sqrt(Math.max(0, 1 - lean * lean)));
    joints.thumb = p.lay
      ? [root, ...p.lay.map((q) => at(...q))]
      : // or lies where a grip has laid it
        [root, knee, V.add(knee, V.mul(V.add(V.mul(line, lean), bow), r0)), V.add(knee, V.mul(line, span))];
  }
  return {
    wrist,
    elbow,
    shoulder,
    along,
    side,
    back,
    at,
    joints,
    shape,
    web: !!p.lay, // the skin between a laid thumb and the palm stretches after it
    shade: p.shade || [-99, 0],
  };
}
// Which way the arm's own sides face. Down the forearm they turn from the elbow's, whose hinge is square to both
// bones, to the hand's: `out` is the thumb's side, `rear` the back of the hand and the point of the elbow. `up` runs
// up the upper arm, `fore` out of its front.
function limb({ wrist, elbow, shoulder, side, back }) {
  const arm = V.unit(V.sub(elbow, wrist)),
    long = V.len(V.sub(shoulder, elbow)),
    up = V.unit(V.sub(shoulder, elbow)),
    hinge = V.unit(V.cross(up, arm)),
    square = (v, n) => V.unit(V.sub(v, V.mul(n, V.dot(v, n))));
  const tip = V.unit(V.sub(arm, up)),
    fore = V.unit(V.cross(hinge, up)),
    front = V.dot(fore, arm) > 0 ? V.mul(fore, -1) : fore,
    point = square(tip, arm);
  const by = (t, o = 0, r = 0) => {
    const k = Math.min(1, Math.max(0, (t - 6) / 52)),
      s = k * k * (3 - 2 * k),
      a = square(V.mix(side, hinge, s), arm),
      b = square(V.mix(back, point, s), arm);
    return V.add(V.add(wrist, V.mul(arm, t)), V.add(V.mul(a, o), V.mul(b, r)));
  };
  return {
    arm,
    by,
    tip,
    hinge,
    above: (t, f = 0, o = 0) =>
      V.add(V.add(elbow, V.mul(up, Math.min(t, long))), V.add(V.mul(front, f), V.mul(hinge, o))),
  };
}
// Every piece as [from, to, radius there, radius here]: 7 of the wrist and forearm, 7 of the palm, 3 each of five
// fingers, then the muscles of the forearm, the elbow and the upper arm, and last the veins on them.
const VEINS = 40,
  PIECES = 58,
  FRAME = 2 * PIECES,
  PARTS = FRAME + 6;
function solids(h) {
  const { wrist, elbow, shoulder, along, side, at, joints, shape: s } = h,
    { arm, by: on, tip, above } = limb(h);
  let up = V.unit(V.cross(arm, [0, 0, 1]));
  if (up[1] > 0) up = V.mul(up, -1);
  const middle = on(25),
    A = s.arm,
    P = s.palm,
    M = s.mound;
  const by = (x, u, z) => V.add(V.add(wrist, V.mul(arm, x)), V.add(V.mul(up, u), [0, 0, z]));
  const out = [
    [elbow, middle, 7.8 * A, 7 * A],
    [middle, V.sub(wrist, V.mul(along, 2)), 7 * A, 5.3 * A],
  ];
  for (const k of [-1, 1])
    out.push([V.add(middle, V.mul(side, 2 * k)), V.add(wrist, V.mul(side, 2.7 * k)), 6.2 * A, 4.7 * A]);
  out.push(
    [on(14, 2.2, 0.6), on(33, 4, 0.6), 3.4 * A, 5.4 * A],
    [by(2, -1.2, 4 * A), by(30, -1.6, 3 * A), 1.9, 3.2],
    [by(6.5, 3.7 * A, 1.2), by(8.5, 3.7 * A, 1), 2.7, 2.4],
  );
  for (const f of FINGERS) {
    const [a, b, c] = KNUCKLE[f],
      t = f === 'pinky' ? 3.4 : 3.9;
    out.push([at(1.5, b * 0.6, -0.4), at(a - 1.2, b * 0.98, c - 0.7), 5.2 * P, t * P]);
  }
  const th = joints.thumb;
  out.push(
    [at(3, 4.8, -3), V.mix(th[0], th[1], 0.62), 5.2 * M, 4.1 * M],
    [
      at(2, -4.6 - 3 * ((s.heel ?? 1) - 1), -3 - 6 * ((s.heel ?? 1) - 1)),
      at(15, -6.4, -3),
      4.8 * P * (s.heel ?? 1),
      4.2 * P * (s.heel ?? 1),
    ],
    h.web
      ? [V.mix(at(9, 4, -3), th[1], 0.45), V.mix(at(20, 5.8, -1.9), th[1], 0.3), 4.2 * P, 3.4 * P]
      : [at(14, 3.6, -2.4), at(20, 5.8, -1.9), 3.9 * P, 3.2 * P],
  );
  for (const f of [...FINGERS, 'thumb']) {
    const r = BONES[f][1],
      k = f === 'thumb' ? s.thumb : s.finger,
      j = joints[f];
    for (let i = 0; i < 3; i++) out.push([j[i], j[i + 1], r[i] * k, r[i + 1] * k]);
  }
  // The long muscle on the thumb's side, over the elbow and up the arm; the flexors inside; the ulna, from the wrist
  // to the elbow's point.
  out.push(
    [on(33, 4, 0.6), on(52, 4.4, 0.4), 5.4 * A, 6.1 * A],
    [on(52, 4.4, 0.4), above(14, 0.8, 4.2), 6.1 * A, 4.6 * A],
    [on(12, -1.4, -0.4), on(44, -4.2, -1.1), 2.6 * A, 6.4 * A],
    [on(44, -4.2, -1.1), above(5, 0.4, -4.4), 6.4 * A, 5 * A],
    [on(14, -1.6, 1.4), on(50, -0.6, 3.2), 3 * A, 5.4 * A],
    [on(50, -0.6, 3.2), V.add(elbow, V.mul(tip, 4.6)), 5 * A, 4 * A],
  );
  // The upper arm: its bone, the biceps before it and the triceps behind.
  out.push(
    [elbow, shoulder, 7.4 * A, 9.6 * A],
    [above(13, 2.6), above(42, 4.4), 4.8 * A, 8.4 * A],
    [above(42, 4.4), above(82, 3), 8.4 * A, 7 * A],
    [above(7, -3.2), above(44, -4.6), 4.6 * A, 8.6 * A],
    [above(44, -4.6), above(82, -3), 8.6 * A, 8 * A],
  );
  // The veins lie on the skin: one up the thumb's side with a branch across the forearm, and one along the back of it.
  const flesh = [...out.slice(0, 7), ...out.slice(29)],
    off = (p) =>
      flesh.reduce((d, [a, b, ra, rb], i) => {
        const v = V.sub(b, a),
          t = Math.max(0, Math.min(1, V.dot(V.sub(p, a), v) / (V.dot(v, v) + 1e-9))),
          e = V.len(V.sub(p, V.mix(a, b, t))) - ra - (rb - ra) * t,
          w = i < 7 ? 3 : 4,
          h = Math.max(0, Math.min(1, 0.5 + (0.5 * (e - d)) / w));
        return e + (d - e) * h - w * h * (1 - h);
      }, 1e3), // melted as the shader melts them
    lie = (path, g) => {
      let r = 19;
      while (r > 1 && off(path(g, r)) > -0.6) r -= 0.2;
      return path(g, r);
    },
    round = (t, deg) => lie((g, r) => on(t, Math.cos(g) * r, Math.sin(g) * r), (deg * Math.PI) / 180),
    line = (way, r) => {
      const p = way
        .flatMap(([t, g], i) =>
          i
            ? [
                [(t + way[i - 1][0]) / 2, (g + way[i - 1][1]) / 2],
                [t, g],
              ]
            : [[t, g]],
        )
        .map((q) => round(...q));
      for (let i = 1; i < p.length; i++) out.push([p[i - 1], p[i], (r - 0.03 * (i - 1)) * A, (r - 0.03 * i) * A]);
    };
  line(
    [
      [7, 42],
      [19, 28],
      [31, 40],
      [43, 22],
      [55, 30],
    ],
    1.2,
  );
  line(
    [
      [31, 40],
      [40, 66],
      [51, 74],
    ],
    1.05,
  );
  line(
    [
      [9, 112],
      [21, 92],
      [33, 104],
      [44, 96],
    ],
    1.05,
  );
  return out;
}
// The bionic hand on the same bones: hard parts that never melt together, each [from, to, radius, radius, kind].
const KIND = { plate: 0, joint: 1, cable: 2, pad: 3, cuff: 4, shell: 5 };
const IRON = { gap: 0.6, joint: 0.78, plate: 0.82, thumb: 0.88, pad: 0.84, cuff: 1, cable: 1, arm: 1.1 };
function machine(h, m = IRON) {
  const { wrist, elbow, shoulder, side, back, at, joints } = h,
    arm = V.unit(V.sub(elbow, wrist)),
    out = [],
    K = KIND;
  let up = V.unit(V.cross(arm, [0, 0, 1]));
  if (up[1] > 0) up = V.mul(up, -1);
  const near = V.unit(V.cross(up, arm)),
    front = near[2] < 0 ? V.mul(near, -1) : near,
    by = (x, u, f) => V.add(wrist, V.add(V.mul(arm, x), V.add(V.mul(up, u), V.mul(front, f))));
  const A = m.arm * h.shape.arm;
  // Forearm: a dark core, a plate over the top and one beneath, open at the wrist and drawn in before the elbow.
  for (const [u, f, U, F, r, R] of [
    [2.6, 1.2, 3, 1.4, 3.5, 5.3],
    [-2.4, 2.2, -2.8, 2.4, 3.1, 4.8],
  ])
    out.push(
      [by(u > 0 ? 9.5 : 13, u * A, f), by(46, U * A, F), r * A, R * A, K.plate],
      [by(46, U * A, F), by(67, U * 0.8 * A, F * 0.8), R * A, 4.1 * A, K.plate],
    );
  out.push([by(3, 0, 0), by(75, 0, 0), 3.4 * A, 4.4 * A, K.joint]);
  // The elbow: a dark ball between the bones, a bright cap on its pin at each side. The upper arm: a dark core, a
  // plate before it and one behind.
  {
    const { above, hinge } = limb(h),
      pin = (k) => V.add(elbow, V.mul(hinge, k * A));
    out.push(
      [elbow, elbow, 5.6 * A, 5.6 * A, K.joint],
      [pin(-3.7), pin(3.7), 3 * A, 3 * A, K.cuff],
      [elbow, shoulder, 4.2 * A, 6 * A, K.joint],
    );
    for (const k of [1, -1])
      out.push(
        [above(8, 2.2 * k), above(38, 3.4 * k), 4.2 * A, 6.6 * A, K.plate],
        [above(38, 3.4 * k), above(82, 3 * k), 6.6 * A, 7.4 * A, K.plate],
      );
  }
  // A cap over the elbow's point. A ram in the gap of the forearm's plates: a bright rod in a dark sleeve. Three
  // cables over the elbow's bend, and a band round the upper arm.
  {
    const { above, tip, by: on } = limb(h),
      [a, b, c] = [by(62, 0, 5.4), by(41, 0.2, 6.6), by(15, 0, 4.6)];
    out.push(
      [a, b, 2 * A, 2 * A, K.cable],
      [b, b, 2.3 * A, 2.3 * A, K.cuff],
      [b, c, 1.25 * A, 1.25 * A, K.cuff],
      [c, c, 1.8 * A, 1.8 * A, K.cuff],
      [V.add(elbow, V.mul(tip, 3.4 * A)), V.add(elbow, V.mul(tip, 5 * A)), 3.9 * A, 2.9 * A, K.pad],
    );
    for (const k of [-1, 0, 1]) {
      const p = [on(56, 2.3 * k, -5.6), on(68, 2.4 * k, -6.5), above(9, 6.2, 2.4 * k), above(20, 6.6, 2.3 * k)];
      for (let i = 0; i < 3; i++) out.push([p[i], p[i + 1], 1.15 * m.cable, 1.15 * m.cable, K.cable]);
    }
    for (let i = 0; i < 8; i++) {
      const ring = (q) => above(50, 8.4 * A * Math.cos(q), 6.6 * A * Math.sin(q));
      out.push([ring((i * Math.PI) / 4), ring(((i + 1) * Math.PI) / 4), 1.7 * A, 1.7 * A, K.cuff]);
    }
  }
  // Cables from the cuff into the arm.
  for (let i = 0; i < 5; i++) {
    const t = -1 + i * 0.5,
      c = Math.cos(t),
      s = Math.sin(t);
    out.push([by(2, 4.1 * A * s, 3.9 * A * c), by(12, 4.6 * A * s, 4.2 * A * c), m.cable, m.cable, K.cable]);
  }
  // The cuff, a band right round the wrist.
  for (let i = 0; i < 8; i++) {
    const ring = (q) => at(-1.4 + 0.6 * Math.cos(q), 4.5 * m.cuff * Math.cos(q), -0.6 + 3.7 * m.cuff * Math.sin(q));
    out.push([ring((i * Math.PI) / 4), ring(((i + 1) * Math.PI) / 4), 1.75 * m.cuff, 1.75 * m.cuff, K.cuff]);
  }
  // The palm: a dark core, a rod to each knuckle, and the pads.
  out.push([at(4, 3, -1.4), at(18, 4, -1), 4.2, 3.8, K.joint], [at(4, -3, -1.4), at(17, -4, -1), 4.2, 3.6, K.joint]);
  for (const f of FINGERS) {
    const [a, b, c] = KNUCKLE[f];
    out.push(
      [at(7.4, b * 0.8, 0.9), at(a - 4.2, b * 0.98, c + 0.3), 2.9 * m.plate, 2.75 * m.plate, K.plate],
      [at(a, b, c), at(a, b, c), BONES[f][1][0] * 0.98, BONES[f][1][0] * 0.98, K.plate],
    );
  }
  const th = joints.thumb;
  out.push(
    [
      at(6, 1.2, -6.4),
      V.add(V.mix(th[0], th[1], 0.25), V.add(V.mul(back, -4.6), V.mul(side, -2.4))),
      4.8 * m.pad,
      3.6 * m.pad,
      h.web ? K.shell : K.pad,
    ],
    [at(3.2, 1, -6), at(5, -5, -5.2), 5.2 * m.pad, 5.2 * m.pad, K.pad],
    [at(8, -6, -4.4), at(14.5, -6.4, -3.6), 5 * m.pad, 4.4 * m.pad, K.pad],
    [at(17.5, -4.5, -2.7), at(18.5, 4.5, -2.5), 2.7, 2.7, K.pad],
    [at(10, -0.5, -2.2), at(16, 0.5, -2), 3.4, 3.2, K.pad],
  );
  // Four short rams from the cuff to the root of the thumb.
  for (let i = 0; i < 4; i++) {
    const c = 1.6 - i * 2.1;
    out.push([
      at(1.4, 5 - 0.25 * i * i * 0.5, c),
      at(9.5 - 0.5 * i, 6.6 - 0.35 * i, c * 0.8 - 0.6),
      1.1 * m.cable,
      1.05 * m.cable,
      K.cable,
    ]);
  }
  // A laid thumb stretches two plates between itself and the palm, where a hand has its web of skin.
  if (h.web)
    out.push(
      [V.mix(at(9, 4, -3), th[1], 0.3), V.mix(at(9, 4, -3), th[1], 0.8), 3.7, 3, K.shell],
      [V.mix(at(20, 5.8, -1.9), th[1], 0.1), V.mix(at(20, 5.8, -1.9), th[1], 0.62), 3.4, 2.7, K.shell],
    );
  // The root of the thumb is dark machinery, with a bright ball before the first plate.
  {
    const a = th[0],
      b = th[1],
      r = BONES.thumb[1][0] * h.shape.thumb * m.thumb;
    out.push(
      [V.mix(a, b, 0.0), V.mix(a, b, 0.42), r * 0.74, r * 0.7, K.joint],
      [V.mix(a, b, 0.36), V.mix(a, b, 0.36), r * 0.62, r * 0.62, K.cuff],
    );
  }
  // Each finger: three plates, a dark ball in every gap.
  for (const f of [...FINGERS, 'thumb']) {
    const r = BONES[f][1],
      j = joints[f],
      k = f === 'thumb' ? h.shape.thumb * m.thumb : h.shape.finger * m.plate;
    for (let i = 0; i < 3; i++) {
      const u = V.unit(V.sub(j[i + 1], j[i])),
        g = i === 0 && f !== 'thumb' ? m.gap + 1.6 : m.gap + r[i] * k * 0.42,
        e = i === 2 ? 0 : m.gap + r[i + 1] * k * 0.42;
      out.push([
        f === 'thumb' && i === 0 ? V.mix(j[0], j[1], h.web ? 0.12 : 0.6) : V.add(j[i], V.mul(u, g)),
        V.sub(j[i + 1], V.mul(u, e)),
        r[i] * k * (f === 'thumb' && i === 0 ? 0.86 : 1.04),
        r[i + 1] * k * (i === 2 ? 1.18 : 1.02),
        K.plate,
      ]);
      if (i > 0 || f === 'thumb')
        out.push([
          j[i],
          j[i],
          r[i] * k * (f === 'thumb' && i === 0 ? 0.7 : m.joint),
          r[i] * k * (f === 'thumb' && i === 0 ? 0.7 : m.joint),
          f === 'thumb' && i === 0 ? K.cuff : K.joint,
        ]);
    }
  }
  return out;
}
// The vec4 the shader reads for one hand: two for each cone, 6 of its frame, then the machine's parts, two each.
const ROW = 318;
function pack(h, into = new Float32Array(ROW * 4), row = 0, steel = 0, iron = IRON) {
  let o = row * ROW * 4;
  const put = (v, w) => {
    into[o++] = v[0];
    into[o++] = v[1];
    into[o++] = v[2];
    into[o++] = w;
  };
  for (const [a, b, ra, rb] of solids(h)) {
    put(a, ra);
    put(b, rb);
  }
  const parts = steel ? machine(h, iron) : [];
  if (PARTS + 2 * parts.length > ROW) throw Error('the arm has more parts than the shader reads');
  put(h.wrist, steel);
  put(h.along, 0);
  put(h.side, 0);
  put(h.back, 0);
  put(h.elbow, 0);
  put([h.shade[0], h.shade[1], parts.length], 0);
  for (const [a, b, ra, rb, kind] of parts) {
    put(a, ra + 32 * kind);
    put(b, rb);
  }
  return into;
}
if (typeof module !== 'undefined')
  module.exports = {
    V,
    FINGERS,
    BONES,
    girth,
    KNUCKLE,
    SHAPE,
    IRON,
    FORE,
    UPPER,
    PIECES,
    FRAME,
    PARTS,
    frame,
    skeleton,
    limb,
    solids,
    machine,
    pack,
    ROW,
  };

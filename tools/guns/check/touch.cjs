// touch.cjs : on each thing a hand can hold, nothing sunk in past a pixel, every finger that holds it on the metal,
// and the thumb's last two joints on it. Its first is under the skin between thumb and palm; gaps.py sees that
// nothing shows through there
const {
  regrip,
  GRIP,
  ELBOW,
  holdsOf,
  skeleton,
  sense,
  solids,
  V,
  FINGERS,
  girth,
  GRASP,
  GUNS,
  MAGHOLD,
  carmineGrips,
  braceOf,
  contacts,
} = require('./core.cjs');
// The holds the owner set by eye that no solver would: how deep, and how far off, each was when they set it. Every
// other keeps the strict rule.
const CHOSEN = { 'barrage guard': [-4.6, 1.8], 'barrage long': [-4.1, 7.4] };
let bad = 0;
const rows = process.argv[2]
  ? JSON.parse(process.argv[2])
  : [
      ['trigger', GRASP],
      ['guard', { along: 95, round: 60, twist: 25, off: -22, arm: 5 }],
      ['long', { along: -30, round: 31, twist: 4, off: -16, arm: 8, fingers: 0.94 }],
      ['guard', { along: -20, round: 31, twist: -25, off: -3, arm: 20 }],
      ['guard', { along: -110, round: 22, twist: 16 }],
      ['guard', {}],
      ['guard', { along: 60 }],
      ['guard', { round: 90 }],
      ['guard', { off: -10 }],
      ['long', { along: -3, round: 49, twist: -1, off: -14, arm: 15 }],
      ['long', { round: 85, off: -4, arm: 8 }],
      ['long', { along: 10, round: 85, off: -4, arm: 8 }],
      ['long', { along: 10, round: 49, twist: -1, off: -14, arm: 15 }],
      ['long', { along: -30, round: 85, off: -4, arm: 8 }],
      ['long', { round: 25, off: -8 }],
      ['long', { round: 25, off: -20 }],
      ['long', { round: 25, twist: -20 }],
      ['long', { round: 30, twist: -10 }],
      ['long', { round: 15 }],
      ['long', { round: 40, twist: -20 }],
    ];
for (const [name, gun] of Object.entries(GUNS)) {
  // A sidearm uses two sets of fixed contacts, never a sliding guard or vertical grip.
  if (gun.pistol) {
    const [x, y, z] = gun.mounts.hand;
    // The hold itself; how far the owner then moved each hand (`brace`) is a matter of looks.
    const { trigger, support } = carmineGrips(false, gun, braceOf({}));
    // The index crosses inside the common guard opening. Below it, the right fingers wrap the front strap
    // and the left curl closes over them in the opposite direction.
    const [, , a, b] = contacts(trigger, 'index');
    const index = a[0] > x && b[0] < x && b[1] > y - 0.057 && b[1] < y - 0.036 && b[2] > z && b[2] < z + 0.036;
    const wraps = (hand, f, sign) => {
      const finger = contacts(hand, f);
      return (finger[0][0] - x) * sign > 0 && (finger[3][0] - x) * sign < 0 && finger[2][2] > z - 0.006;
    };
    const closed = FINGERS.slice(1).every((f) => wraps(trigger, f, 1)) && FINGERS.every((f) => wraps(support, f, -1));
    const fail = !index || !closed;
    bad += fail;
    console.log(name, 'pistol index in guard', index, 'two-hand wrap', closed, fail ? '<-- BAD' : '');
  }
  // An ordnance weapon takes no grip, so it has the one hold.
  const single = JSON.stringify(gun.starts?.long) === JSON.stringify(gun.starts?.guard);
  const cases = gun.pistol
    ? []
    : [
        ...['guard', 'long'].map((h) => [
          h,
          { ...gun.starts[h], fingers: gun.starts[h].fingers / 100 },
          CHOSEN[name + ' ' + h],
        ]),
        ...rows.filter(([hold]) => hold !== 'long' || !single),
      ];
  if (gun.thermal && !gun.pistol) cases.push(['trigger', { ...GRASP, along: 3 }]);
  // A captive cylinder leaves the support hand in its brace.
  if (!gun.thermal && (!gun.pistol || gun.clasps)) {
    for (const [i, clasp] of (gun.clasps || [{}]).entries()) cases.push(['mag', clasp.move || MAGHOLD, undefined, i]);
  }
  for (const [hold, m, own, mag] of cases) {
    const HOLDS = holdsOf(gun, mag);
    const g = regrip(
        GRIP,
        GRIP.from,
        { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 1, ...m },
        ELBOW,
        HOLDS[hold],
      ),
      h = skeleton(g.pose),
      s = sense(h, g.at, HOLDS[hold]);
    let deep = 9,
      at;
    solids(h)
      .slice(7, 29)
      .forEach(([a, b, ra, rb], i) => {
        if (i !== 6)
          for (let t = 0; t <= 1; t += 0.1) {
            const q = s.gap(V.mix(a, b, t), ra + (rb - ra) * t);
            if (q < deep) {
              deep = q;
              at = i < 7 ? 'palm' + i : [...FINGERS, 'thumb'][((i - 7) / 3) | 0] + ((i - 7) % 3);
            }
          }
      });
    const off = FINGERS.slice(hold === 'trigger' ? 1 : 0).map((f) => {
        const j = h.joints[f],
          w = girth(f);
        return Math.min(
          ...[1, 2].flatMap((k) =>
            [0.35, 0.7, 1].map((t) => s.gap(V.mix(j[k], j[k + 1], t), w[k] + (w[k + 1] - w[k]) * t)),
          ),
        );
      }),
      tb = Math.max(...[2, 3].map((k) => s.gap(h.joints.thumb[k], girth('thumb')[k]))),
      press = Math.max(0, -(m.off || 0) / 1000) / s.u,
      [least, most] = own || [-1.3 - press, 1],
      fail = !(deep >= least && Math.max(...off, tb) <= most);
    bad += fail;
    console.log(
      name.padEnd(5),
      hold === 'mag' ? 'mag ' + mag : hold,
      JSON.stringify(m).padEnd(38),
      'deepest',
      deep.toFixed(2),
      at,
      '| fingers off',
      off.map((v) => v.toFixed(1)).join(' '),
      'thumb',
      tb.toFixed(1),
      fail ? '<-- BAD' : '',
    );
  }
}
process.exitCode = bad ? 1 : 0;

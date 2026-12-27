// steady.cjs [gun] : where the thumb's tip is drawn at each step along the gun and round it; a smooth hand has
// no jumps, by the camera the owner chose
const K = require('./core.cjs');
const runs = {
  along: [...Array(18)].map((_, i) => ({ along: -110 + i * 10, round: 31, twist: -25, off: -3, arm: 20 })),
  round: [...Array(16)].map((_, i) => ({ along: -20, round: i * 4, twist: -25, off: -3, arm: 20 })),
  held: [...Array(17)].map((_, i) => ({ along: -65 + i * 10, round: 60, twist: 25, off: -22, arm: 5 })),
  grip: [...Array(9)].map((_, i) => ({
    hold: 'long',
    along: -30 + i * 5,
    round: 31,
    twist: 4,
    off: -16,
    arm: 8,
    fingers: 0.94,
  })),
  long: [...Array(9)].map((_, i) => ({
    hold: 'long',
    along: -30 + i * 5,
    round: 49,
    twist: -1,
    off: -14,
    arm: 15,
    fingers: 0.77,
  })),
  shut: [...Array(9)].map((_, i) => ({ hold: 'long', along: -30 + i * 5, round: 49, twist: -1, off: -14, arm: 15 })),
};
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(K.GUNS)) {
  const gun = K.GUNS[name];
  // The braced pistol has no slider. Its fingers must stay planted as the wrists change for the sight picture.
  if (gun.pistol) {
    const ready = K.carmineGrips(false, gun),
      aim = K.carmineGrips(true, gun);
    for (const hand of ['trigger', 'support'])
      for (const finger of K.FINGERS) {
        const first = K.contacts(ready[hand], finger),
          second = K.contacts(aim[hand], finger);
        const delta = Math.max(...first.map((p, i) => K.V.len(K.V.sub(p, second[i]))));
        if (!(delta < 1e-6)) throw new Error(name + ' ' + hand + ' ' + finger + ' slipped on the grip');
      }
    console.log(name, 'both sets of fingers stayed on the grip');
    continue;
  }
  const HOLDS = K.holdsOf(gun),
    view = K.stand(gun.ready),
    seen = (at, h, p, o) => K.seen(view, K.sense(h, at, o).toGun(p)).slice(0, 2);
  // An ordnance weapon takes no grip, so it has the one hold.
  const single = JSON.stringify(gun.starts.long) === JSON.stringify(gun.starts.guard);
  for (const n in runs) {
    if (single && runs[n][0].hold) continue;
    let was,
      most = 0;
    const t = runs[n].map((m) => {
      const g = K.regrip(
          K.GRIP,
          K.GRIP.from,
          { along: 0, round: 0, twist: 0, off: m.hold ? -8 : 0, arm: 4, fingers: 1, ...m },
          K.ELBOW,
          HOLDS[m.hold || 'guard'],
        ),
        h = K.skeleton(g.pose),
        w = seen(g.at, h, h.joints.thumb[0], HOLDS[m.hold || 'guard']),
        q = seen(g.at, h, h.joints.thumb[3], HOLDS[m.hold || 'guard']),
        d = [q[0] - w[0], q[1] - w[1]];
      if (was) most = Math.max(most, Math.hypot(d[0] - was[0], d[1] - was[1]));
      was = d;
      return d.map((v) => v.toFixed(0)).join(',');
    });
    const fail = !(most <= (n === 'along' ? 1.3 : 5.2));
    if (fail) process.exitCode = 1;
    console.log(name, n.padEnd(6), 'biggest jump', most.toFixed(1), 'px |', t.join(' '), fail ? '<-- BAD' : '');
  }
}

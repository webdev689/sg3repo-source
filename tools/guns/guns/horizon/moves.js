// The rear socket stays to the right of the crosshair. The firing hand eases
// the stock out, checks the pull of the empty and yields to the seating blow.
const planes = require('../../kit/planes.js');
const { READY } = require('../../kit/poses.js');
const { part, rock, seen, to } = require('../../kit/film.js')(
  { turn: [-12, -12, -41], shift: [0.019, 0.128, 0.29] },
  [0, -0.03, -0.04],
  [0, -0.13, -0.175],
);
const vented = (pose, pull = 0.046) => ({ ...pose, pull });
// The gun answers the hand in a few whole stands, each held: it is jerked as the cell comes off, sinks in the one hand
// that is left, comes up to meet the next, and does not drift between them.
const exchange = part(1);
const jerked = vented(part(1, [-2, 4, -6], [-0.008, 0.012, -0.004]));
const eased = vented(part(1, [2, -2, 3], [0.01, -0.006, 0.002]));
const sunk = vented(part(1, [2, -5, 6], [0.009, -0.016, 0.003]));
const met = vented(part(1, [0, 3, -4], [0, 0.009, 0]));
const roll = part(0.5, [1, -2, 1], [0.006, -0.01, 0.05]);
const poses = {
  dip: part(0.15, [3, -2, 5], [0.005, 0, -0.002]),
  roll,
  catch: exchange,
  latch: vented(exchange, 0.02),
  strip: jerked,
  clear: eased,
  cast: eased,
  empty: sunk,
  rise: sunk,
  show: eased,
  line: met,
  dock: met,
  load: met,
  seat: vented(part(1, [3, 6, -2], [0.012, 0.026, -0.006]), 0.037),
  seal: vented(exchange, 0.012),
  lock: part(0.86, [1, -2, 3], [0, -0.004, 0]),
  slide: roll,
  recover: part(0.2, [1, -1, 2]),
  home: READY,
};
const lip = [0, -0.07, -0.121];
// The empty falls away edge first. The new cell comes in face on, rotates
// under the socket, then follows the lip straight into the body.
const pulled = {
  in: [0, 0, 0, 0],
  loose: rock(lip, 4, 0.025),
  out: seen(poses.clear, 96, 97, 0.3, 10, 5, -4),
  drop: seen(poses.cast, 76, 128, 0.29, 23, 12, -20),
  new: seen(poses.rise, 40, 118, 0.31, 10, 31, -27),
  present: seen(poses.show, 51, 75, 0.345, 7, 25, -24),
  feed: seen(poses.line, 73, 74, 0.333, 5, 13, -15),
  align: rock(lip, 8, 0.076),
  engage: rock(lip, 2, 0.023),
};
// Grip the rear spine below the collar. The thumb and fingers must land on opposite
// faces, clear of the return bottle behind the well. Include the neck in the contact surface.
const span = [-0.06, 0];
const clasps = [
  {
    gap: (q) => box(q, -0.018, 0.018, -0.19, -0.043, 0.05, 0.16, 0.004),
    mid: [0, -0.132, 0.106],
    span,
    move: { along: -42, round: -70, twist: 49, off: 0, arm: -30, fingers: 1 },
  },
  {
    gap: (q) => box(q, -0.022, 0.022, -0.232, -0.043, 0.05, 0.16, 0.004),
    mid: [0, -0.143, 0.106],
    span,
    move: { along: -54, round: -67, twist: 55, off: 0, arm: -30, fingers: 1 },
  },
  {
    gap: (q) => box(q, -0.014, 0.014, -0.174, -0.043, 0.06, 0.15, 0.004),
    mid: [0, -0.128, 0.106],
    span,
    move: { along: -24, round: -64, twist: 37, off: 1, arm: -30, fingers: 1 },
  },
];
// The strip on the body and the gauge on the reservoir live on their own
// surfaces. Use the same states for every finish and sight.
const refill = { seat: 1, seal: 2, lock: 3, slide: 4, recover: 4, home: 4 };
function ink(t, pens, name) {
  planes(t, pens);
  const { paint } = t,
    { TRIM, PLATE, HOT } = pens;
  const [pose, cell] = name.split('-');
  const level = refill[pose] || 0;
  const spent = ['dip', 'roll', 'catch', 'latch', 'strip', 'clear', 'cast'].includes(pose);
  paint(([x, y, z], i, k) => {
    if (k !== TRIM) return;
    if (cell) {
      if (spent) return y > -0.062 ? [HOT, 4] : [PLATE, 2];
      return Math.abs(y + 0.12) < 0.002 ? [PLATE, 2] : [TRIM, 5];
    }
    if (y > 0.03 && z < -0.036 && x < 0) {
      const n = (-0.04 - z) / 0.01325;
      if (n % 1 < 0.14) return [PLATE, 1];
      return n < level ? [TRIM, 5] : [PLATE, 2];
    }
    if (z > 0.016 && z < 0.11 && y < -0.028 && y > -0.041) {
      const n = (z - 0.016) / 0.022;
      return n < level ? [TRIM, 5] : [PLATE, 2];
    }
    if (z < -0.218 && y < -0.045) return level ? [TRIM, 5] : [HOT, 4];
  });
}
// Holds in thousandths of the chosen frame's duration. The latch, clear,
// fresh, seated and rest cues land at 156, 340, 426, 660 and 915.
module.exports = {
  poses,
  pulled,
  clasps,
  ink,
  ms: 1500,
  reload: [
    ['dip', 'in', 'own', 46],
    ['roll', 'in', to('roll', 'in', 'own', 'mag', 0.4), 52],
    ['catch', 'in', to('catch', 'in', 'own', 'mag', 0.84), 58],
    ['latch', 'in', 'mag', 48],
    ['strip', 'loose', 'mag', 42],
    ['clear', 'out', 'mag', 52],
    ['cast', 'drop', 'mag', 42],
    ['empty', null, null, 86],
    ['rise', 'new', 'mag', 42],
    ['show', 'present', 'mag', 59],
    ['line', 'feed', 'mag', 49],
    ['dock', 'align', 'mag', 42],
    ['load', 'engage', 'mag', 42],
    ['seat', 'in', 'mag', 65],
    ['seal', 'in', 'mag', 64],
    ['lock', 'in', to('lock', 'in', 'mag', 'own', 0.12), 42],
    ['slide', 'in', to('slide', 'in', 'mag', 'own', 0.43), 42],
    ['recover', 'in', to('recover', 'in', 'mag', 'own', 0.81), 42],
    ['home', 'in', 'own', 85],
  ],
};

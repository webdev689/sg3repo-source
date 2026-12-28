// The receiver rolls out to expose the pressure block. Keep the muzzle low
// as the support hand pulls the block, feeds a new one and cycles the primer.
const planes = require('../../kit/planes.js');
const { READY } = require('../../kit/poses.js');
const { part, rock, seen, to } = require('../../kit/film.js')(
  { turn: [-14, -6, -54], shift: [0.065, 0.076, 0.108] },
  [0, -0.045, 0.005],
  [0, -0.132, 0.17],
);
// The gun answers the support hand in a few whole stands, each held.
// Give the primer stroke its own second drawing with a moving handle.
const exchange = part(1);
const jerked = part(1, [-2, 4, -6], [-0.008, 0.012, -0.004]);
const eased = part(1, [2, -2, 3], [0.01, -0.006, 0.002]);
const sunk = part(1, [2, -5, 6], [0.009, -0.016, 0.003]);
const met = part(1, [0, 3, -4], [0, 0.009, 0]);
const prime = part(0.76, [1, -2, 10], [0.009, 0.001, 0.008]);
const poses = {
  check: part(0.14, [2, -3, 3], [0.008, 0.004, 0.002]),
  ease: part(0.46, [1, -2, 2], [0.009, 0.003, 0.003]),
  lean: exchange,
  hold: exchange,
  latch: exchange,
  free: jerked,
  draw: eased,
  clear: eased,
  cast: eased,
  empty: sunk,
  rise: sunk,
  show: eased,
  turn: eased,
  guide: met,
  feed: met,
  lock: met,
  seat: part(1, [3, 6, -2], [0.012, 0.027, -0.006]),
  brace: exchange,
  catch: prime,
  haul: { ...part(0.74, [-2, 4, 14], [0.003, -0.006, -0.012]), pull: 0.091 },
  snap: { ...part(0.52, [2, -3, 2], [0.007, -0.004, 0.017]), pull: 0.025 },
  recover: part(0.21, [0, 1, 4], [0.003, 0.007, 0.001]),
  home: READY,
};
const lip = [0, -0.056, 0.226];
const pulled = {
  in: [0, 0, 0, 0],
  crack: rock(lip, 3, 0.018),
  drop: rock(lip, 6, 0.055),
  out: seen(poses.clear, 76, 108, 0.404, 14, 7, -12),
  gone: seen(poses.cast, 72, 135, 0.384, 24, 12, -28),
  new: seen(poses.rise, 45, 109, 0.368, 12, 45, 85),
  present: seen(poses.show, 50, 67, 0.393, 11, 40, 73),
  line: seen(poses.turn, 61, 66, 0.407, 6, 27, 49),
  meet: seen(poses.guide, 75, 78, 0.443, 7, 13, 24),
  engage: rock(lip, 4, 0.043),
  push: rock(lip, 1, 0.015),
};
const move = { along: -24, round: 130, twist: 48, off: -1, arm: 40, fingers: 1 };
// Wrap the leading edge, clear of the firing hand and the skid behind the cell.
// Follow the rake of each block so the hand stays clear of the chamber.
const clasps = [
  {
    gap: (q) => box([q[0], q[1], q[2] - 0.28 * (q[1] + 0.13)], -0.028, 0.028, -0.196, -0.047, 0.048, 0.161, 0.004),
    mid: [0, -0.132, 0.106],
    move,
  },
  {
    gap: (q) => box([q[0], q[1], q[2] - 0.28 * (q[1] + 0.13)], -0.032, 0.032, -0.238, -0.047, 0.048, 0.161, 0.004),
    mid: [0, -0.147, 0.102],
    move: { ...move, twist: 54 },
  },
  {
    gap: (q) => box([q[0], q[1], q[2] - 0.28 * (q[1] + 0.13)], -0.022, 0.022, -0.168, -0.047, 0.055, 0.154, 0.004),
    mid: [0, -0.12, 0.109],
    move: { ...move, twist: 42, along: -27 },
  },
];
const charge = { seat: 1, brace: 1, catch: 2, haul: 3, snap: 4, recover: 4, home: 4, ready: 4 };
function ink(t, pens, name = 'ready') {
  planes(t, pens);
  const { paint, at, W } = t,
    { TRIM, PLATE, HOT } = pens;
  const [pose, cell] = name.split('-'),
    level = charge[pose] || 0;
  const lines = name === 'ready' ? [1, 2, 3].map((i) => Math.floor(at([0, 0.036, -0.037 - i * 0.016])[1])) : null;
  const used = ['check', 'ease', 'lean', 'hold', 'latch', 'free', 'draw', 'clear', 'cast'].includes(pose);
  paint(([x, y, z], i, k) => {
    if (k === HOT) return [HOT, 5];
    if (k !== TRIM) return;
    if (cell) return used ? (y > -0.063 ? [HOT, 4] : [PLATE, 2]) : [TRIM, 5];
    if (z < -0.033 && y > 0.027) {
      const n = (-0.037 - z) / 0.016;
      return (lines ? lines.includes(Math.floor(i / W)) : n % 1 < 0.2)
        ? [PLATE, 1]
        : n < level
          ? [TRIM, 5]
          : [PLATE, 2];
    }
    if (z < -0.045 && y < 0.007) return level ? [TRIM, 5] : [HOT, 4];
    if (z > 0.257 && y < 0.031) return level ? [TRIM, x < -0.023 ? 5 : 4] : [PLATE, 3];
    return [TRIM, 5];
  });
}
// Thousandths of the frame's reload interval. Five changes coincide with
// the Jovian depleted, clear, fresh, seated and rest recordings.
const reload = [
  ['check', 'in', 'own', 37],
  ['ease', 'in', to('ease', 'in', 'own', 'mag', 0.3), 37],
  ['lean', 'in', to('lean', 'in', 'own', 'mag', 0.74), 37],
  ['hold', 'in', 'mag', 38],
  ['latch', 'in', 'mag', 38],
  ['free', 'crack', 'mag', 38],
  ['draw', 'drop', 'mag', 38],
  ['clear', 'out', 'mag', 38],
  ['cast', 'gone', 'mag', 37],
  ['empty', null, null, 80],
  ['rise', 'new', 'mag', 40],
  ['show', 'present', 'mag', 42],
  ['turn', 'line', 'mag', 42],
  ['guide', 'meet', 'mag', 40],
  ['feed', 'engage', 'mag', 40],
  ['lock', 'push', 'mag', 40],
  ['seat', 'in', 'mag', 58],
  ['brace', 'in', to('brace', 'in', 'mag', 'bolt', 0.45), 38],
  ['catch', 'in', 'bolt', 38],
  ['haul', 'in', 'haul', 58],
  ['snap', 'in', to('snap', 'in', 'haul', 'own', 0.48), 38],
  ['recover', 'in', to('recover', 'in', 'haul', 'own', 0.88), 38],
  ['home', 'in', 'own', 70],
];
module.exports = { ms: 1800, poses, pulled, reload, clasps, ink };

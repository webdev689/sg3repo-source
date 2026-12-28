// A wrist break throws the spent cell out to the left. The support hand
// comes back underneath with the fresh one, presses the cap, then closes.
const planes = require('../../kit/planes.js');
const { READY } = require('../../kit/poses.js');
const { part, rock, seen, to } = require('../../kit/film.js')(
  { turn: [4, 3, 74], shift: [0.055, 0.003, 0.085] },
  [0, -0.033, 0.095],
  [0, 0, 0.245],
);
const pin = [0, -0.032, 0.65];
const fore = (angle) => rock(pin, -angle);
const angle = 35;
// pull turns the upper and its fittings. lift separately retracts the catch.
const tipped = (f, pull, turn, shift, lift = 1) => ({ ...part(f, turn, shift), pull, lift });
// The open action is held in three whole stands: jerked as the cell pops out,
// sunk in one hand, and up to meet the next. The cell travels along its own axis.
const open = tipped(1, angle, [1, 0, 4], [0.004, -0.008, -0.006]);
const sunk = tipped(1, angle, [2, -3, 5], [0.004, -0.017, -0.004]);
const poses = {
  dip: part(0.095, [-1, -3, 0], [0.002, 0.006, -0.007]),
  roll: tipped(0.31, 0, [0, -4, 1], [0.005, 0.001, -0.008], 0.45),
  latch: tipped(0.56, 4, [1, -4, -1], [0.007, -0.002, -0.004]),
  split: tipped(0.82, 16, [2, -2, 1], [0.004, -0.004, 0]),
  pop: tipped(1, angle, [-1, 3, -3], [-0.002, 0.004, -0.014]),
  draw: open,
  cast: open,
  spin: open,
  empty: sunk,
  wait: sunk,
  lift: sunk,
  show: open,
  align: open,
  dock: open,
  seat: tipped(1, angle, [1, 2, 0], [0.013, -0.008, 0.022]),
  brace: tipped(0.99, 33, [1, 0, 0], [0.006, -0.007, 0.009]),
  drive: tipped(0.88, 19, [1, -2, -1], [0.001, -0.003, 0]),
  lock: tipped(0.61, 0, [-2, -4, -4], [-0.008, -0.006, -0.014], 0.32),
  catch: part(0.23, [-1, 1, -4], [-0.004, 0.01, -0.004]),
  home: READY,
};

// Move along the turned bore until the nose clears the socket. Cancel the
// normal magazine drop's forward component in carried().
function extract(pose, gap = 0) {
  const a = (pose.pull * Math.PI) / 180;
  const [down, left, back, tilt, roll] = fore(pose.pull);
  const y = gap * Math.sin(a);
  return [down - y, left, back - gap * Math.cos(a) + y * 0.18, tilt, roll];
}
const pulled = {
  in: [0, 0, 0, 0],
  latch: fore(poses.latch.pull),
  split: fore(poses.split.pull),
  pop: extract(poses.pop, 0.052),
  draw: extract(poses.draw, 0.147),
  cast: seen(poses.cast, 19, 60, 0.37, -59, 14, 13),
  spin: seen(poses.spin, -16, 69, 0.306, -94, 43, 28),
  lift: seen(poses.lift, 41, 107, 0.45, -27, -4, -5),
  show: seen(poses.show, 43, 84, 0.48, -32, -2, -2),
  align: extract(poses.align, 0.155),
  dock: extract(poses.dock, 0.077),
  seat: fore(poses.seat.pull),
  brace: fore(poses.brace.pull),
  drive: fore(poses.drive.pull),
};
// Hold the cell from below so the forearm trails the insertion axis.
const move = { along: 0, round: 21, twist: 9, off: -1, arm: 13, fingers: 1 };
// Allow for the raised end collar and the corner ribs of the light cell.
// The baker serializes each contact function independently.
const basic = (q) => Math.min(tube(q, 0.025, -0.06, 0.077), tube(q, 0.027, -0.06, -0.039));
const extended = (q) => Math.min(tube(q, 0.025, -0.079, 0.077), tube(q, 0.027, -0.079, -0.038));
const light = (q) =>
  Math.min(
    tube(q, 0.025, -0.06, 0.077),
    tube(q, 0.027, -0.06, -0.039),
    box([Math.abs(q[0]), Math.abs(q[1]), q[2]], 0.012, 0.021, 0.012, 0.021, -0.046, 0.056, 0.003),
  );
const clasps = [basic, extended, light].map((gap, i) => ({
  across: 1,
  gap,
  mid: [0, 0, 0],
  span: [-0.064, i === 1 ? -0.061 : -0.047],
  thumb: 0.033,
  move,
  // Slide back to the end rim as the nose engages. Keep the fingers curled.
  cap: {
    at: [-0.018, -0.021, i === 1 ? -0.133 : -0.114],
    turn: [-20, -16, -42],
    thumb: [21, 21, -34],
    open: 0.01,
  },
}));
const CERAMIC = 8;
function ink(t, pens, name = 'ready') {
  planes(t, pens);
  const { paint, S } = t,
    { TRIM, PLATE, HOT } = pens;
  const [pose, cell] = name.split('-');
  const used = ['dip', 'roll', 'latch', 'split', 'pop', 'draw', 'cast', 'spin'].includes(pose);
  const live = ['lock', 'catch', 'home', 'ready'].includes(pose);
  paint(([, , z], i, k) => {
    if (k === CERAMIC) return [CERAMIC, Math.max(3, Math.min(7, 2 + S[i] * 0.75))];
    if (k === HOT) return [HOT, z < 0 ? 4 : 3];
    if (k !== TRIM) return;
    if (cell && used) return z < -0.05 ? [HOT, 4] : [PLATE, 2];
    if (!cell && !live && z < 0.05) return [HOT, 3];
    return [TRIM, 5];
  });
}
// Thousandths of the fitted reload. Preserve the five sound boundaries.
// The important poses each cover a range tick even on the 1.125 s reel.
const reload = [
  ['dip', 'in', 'own', 42],
  ['roll', 'in', to('roll', 'in', 'own', 'back', 0.52), 40],
  ['latch', 'latch', 'back', 34],
  ['split', 'split', null, 36],
  ['pop', 'pop', null, 47],
  ['draw', 'draw', null, 52],
  ['cast', 'cast', null, 50],
  ['spin', 'spin', null, 38],
  ['empty', null, null, 50],
  ['wait', null, null, 32],
  ['lift', 'lift', 'mag', 58],
  ['show', 'show', 'mag', 57],
  ['align', 'align', 'mag', 60],
  ['dock', 'dock', 'mag', 65],
  ['seat', 'seat', 'cap', 58],
  ['brace', 'brace', 'cap', 44],
  ['drive', 'drive', 'cap', 59],
  // Let the arm follow the hinge before peeling back under the fore-end.
  ['lock', 'in', [['drive', 'drive', 'cap'], ['catch', 'in', 'back'], 0.21], 59],
  ['catch', 'in', 'own', 43],
  ['home', 'in', 'own', 76],
];
const bounds = [-0.15, -0.28, -0.36, 0.15, 0.31, 1.46];
module.exports = { ms: 1500, bounds, fore, poses, pulled, reload, clasps, ink };

// A held receiver and a separate pressure pack. A hard cut onto the rear
// socket leaves the sight silhouette still while the left hand works.
const { READY } = require('../../kit/poses.js');
const { part, rock, seen, to } = require('../../kit/film.js')(
  { turn: [-13, -8, -36], shift: [0.001, 0.125, 0.29] },
  [0, -0.03, -0.04],
  [0, -0.113, -0.181],
);
const set = part(1);
const open = { ...set, pull: 0.068 };
const [dip, turn] = [part(0.18, [1, -3, 2]), part(0.6, [0, -2, 1])];
const poses = {
  // On the way down the spent pack is still in: the same stands, with the strip out.
  tip: dip,
  lean: turn,
  dip,
  turn,
  set,
  open,
  strike: { ...part(1, [0, 1, 0], [0.004, 0.01, -0.004]), pull: 0.068 },
  seal: { ...set, pull: 0.024 },
  home: READY,
};
const lip = [0, -0.068, -0.129];
const pulled = {
  in: [0, 0, 0, 0],
  strip: rock(lip, 0, 0.061),
  out: seen(open, 83, 122, 0.342, 0, 4, -6),
  fresh: seen(open, 68, 100, 0.365, 0, 6, -8),
  line: seen(open, 92, 91, 0.356, 0, 4, -4),
  dock: rock(lip, 0, 0.039),
};
const move = { along: -20, round: 51, twist: -13, off: -1, arm: 10, fingers: 1 };
const clasps = [
  { gap: (q) => box(q, -0.019, 0.019, -0.162, -0.074, 0.053, 0.159, 0.004), mid: [0, -0.124, 0.106], move },
  {
    gap: (q) => box(q, -0.023, 0.023, -0.209, -0.074, 0.053, 0.159, 0.004),
    mid: [0, -0.144, 0.106],
    move: { ...move, along: -22 },
  },
  {
    gap: (q) => box(q, -0.015, 0.015, -0.145, -0.074, 0.062, 0.15, 0.004),
    mid: [0, -0.107, 0.106],
    move: { ...move, along: -16 },
  },
];
// Hold each authored drawing. Cuts at 152,339,421,661 and 924 follow
// the existing Oracle sound bank, in thousandths of the selected reload.
const reload = [
  ['tip', 'in', 'own', 75],
  ['lean', 'in', to('lean', 'in', 'own', 'mag', 0.52), 77],
  ['set', 'in', 'mag', 63],
  ['open', 'strip', 'mag', 62],
  ['open', 'out', null, 62],
  ['open', null, null, 82],
  ['open', 'fresh', 'mag', 82],
  ['open', 'line', 'mag', 77],
  ['open', 'dock', 'mag', 81],
  ['strike', 'in', 'mag', 77],
  ['seal', 'in', 'mag', 64],
  ['turn', 'in', to('turn', 'in', 'mag', 'own', 0.65), 62],
  ['dip', 'in', 'own', 60],
  ['home', 'in', 'own', 76],
];
function ink({ paint, S }, { TRIM, HOT, PLATE }, name = 'ready') {
  const [pose, cell] = name.split('-');
  paint(([, y, z], i, k) => {
    if (k === 8) return [8, Math.max(3, Math.min(7, 2 + S[i] * 0.74))];
    if (k !== TRIM) return;
    if (cell && (cell === 'strip' || cell === 'out')) return [PLATE, 2];
    if (!cell && y > 0.032 && z < -0.04) return ['tip', 'lean', 'set', 'open'].includes(pose) ? [HOT, 4] : [TRIM, 6];
    return [TRIM, Math.max(3, Math.min(6, Math.round(S[i]) + 1))];
  });
}
module.exports = { poses, pulled, reload, clasps, ms: 1500, ink };

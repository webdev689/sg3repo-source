// A held receiver and a separate pressure pack. It is drawn on
// the rear socket at once, and the left hand works there.
const planes = require('../../kit/planes.js');
const { READY } = require('../../kit/poses.js');
const { part, rock, seen, to } = require('../../kit/film.js')(
  { turn: [-13, -8, -36], shift: [0.001, 0.125, 0.29] },
  [0, -0.03, -0.04],
  [0, -0.113, -0.181],
);
const set = part(1);
// The gun answers the hand in a few whole stands, each held.
const out = (...at) => ({ ...part(1, ...at), pull: 0.068 });
const jerked = out([-2, 4, -5], [-0.006, 0.012, -0.004]);
const sunk = out([2, -5, 5], [0.008, -0.016, 0.003]);
const met = out([0, 3, -4], [0, 0.009, 0]);
const open = out();
const [dip, turn] = [part(0.18, [1, -3, 2]), part(0.6, [0, -2, 1], [0.004, -0.02, 0.06])];
const poses = {
  // On the way down the spent pack is still in: the same stands, with the strip out.
  tip: dip,
  lean: turn,
  dip,
  turn,
  set,
  jerked,
  open,
  sunk,
  met,
  strike: out([2, 6, -3], [0.008, 0.026, -0.008]),
  seal: { ...set, pull: 0.024 },
  home: READY,
};
const lip = [0, -0.068, -0.129];
const pulled = {
  in: [0, 0, 0, 0],
  strip: rock(lip, 0, 0.061),
  out: seen(open, 83, 122, 0.342, 0, 4, -6),
  fresh: seen(sunk, 68, 88, 0.365, 0, 6, -8),
  line: seen(met, 92, 80, 0.356, 0, 4, -4),
  dock: rock(lip, 0, 0.039),
};
// Grip the rear spine below the collar. The thumb and fingers must land on opposite
// faces, clear of the return bottle behind the well. Include the neck in the contact surface.
const span = [-0.06, 0];
const clasps = [
  {
    gap: (q) => box(q, -0.019, 0.019, -0.162, -0.044, 0.05, 0.159, 0.004),
    mid: [0, -0.124, 0.106],
    span,
    move: { along: -47, round: -77, twist: 50, off: 1, arm: -20, fingers: 1 },
  },
  {
    gap: (q) => box(q, -0.023, 0.023, -0.209, -0.044, 0.05, 0.159, 0.004),
    mid: [0, -0.144, 0.106],
    span,
    move: { along: -48, round: -70, twist: 52, off: 1, arm: -30, fingers: 1 },
  },
  {
    gap: (q) => box(q, -0.015, 0.015, -0.145, -0.044, 0.059, 0.15, 0.004),
    mid: [0, -0.107, 0.106],
    span,
    move: { along: -30, round: -70, twist: 34, off: 1, arm: -30, fingers: 1 },
  },
];
// Hold each authored drawing. Cuts at 152,339,421,661 and 924 follow
// the existing Oracle sound bank, in thousandths of the selected reload.
const reload = [
  ['tip', 'in', 'own', 75],
  ['lean', 'in', to('lean', 'in', 'own', 'mag', 0.52), 77],
  ['set', 'in', 'mag', 63],
  ['jerked', 'strip', 'mag', 62],
  ['open', 'out', null, 62],
  ['sunk', null, null, 82],
  ['sunk', 'fresh', 'mag', 82],
  ['met', 'line', 'mag', 77],
  ['met', 'dock', 'mag', 81],
  ['strike', 'in', 'mag', 77],
  ['seal', 'in', 'mag', 64],
  ['turn', 'in', to('turn', 'in', 'mag', 'own', 0.65), 62],
  ['dip', 'in', 'own', 60],
  ['home', 'in', 'own', 76],
];
const UNLOADED = ['tip', 'lean', 'set', 'jerked', 'open', 'sunk', 'met'];
function ink(t, pens, name = 'ready') {
  planes(t, pens);
  const { paint, S } = t,
    { TRIM, HOT, PLATE } = pens;
  const [pose, cell] = name.split('-');
  paint(([, y, z], i, k) => {
    if (k === 8) return [8, Math.max(3, Math.min(7, 2 + S[i] * 0.74))];
    if (k !== TRIM) return;
    if (cell && (cell === 'strip' || cell === 'out')) return [PLATE, 2];
    if (!cell && y > 0.032 && z < -0.04) return UNLOADED.includes(pose) ? [HOT, 4] : [TRIM, 6];
    return [TRIM, Math.max(3, Math.min(6, Math.round(S[i]) + 1))];
  });
}
module.exports = { poses, pulled, reload, clasps, ms: 1500, ink };

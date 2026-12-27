// The blue reservoir sits across the top of the slide. Three held drawings
// carry the exchange. Only the catch and pressure shuttle move on them.
const planes = require('../../kit/planes.js');
const about = [0, -0.036, 0.133];
const ready = { turn: [0, 0, 0], shift: [0.0461, 0.046, -0.007], about };
const open = { turn: [-19, -7, 53], shift: [0.011, 0.08, 0.008], about };
// It is jerked as the cell flies out, and sinks in one hand till the next comes.
const pop = { turn: [-21, -3, 60], shift: [0.005, 0.087, 0.002], about };
const sunk = { turn: [-18, -10, 50], shift: [0.018, 0.072, 0.01], about };
const { seen } = require('../../kit/film.js')(open, about, [0, 0.03, 0.264]);
const poses = {
  dip: { turn: [-4, -6, 7], shift: [0.038, 0.043, 0], about },
  roll: { turn: [-12, -7, 29], shift: [0.029, 0.058, 0.006], about },
  set: open,
  open: { ...open, pull: 0.017 },
  pop: { ...pop, pull: 0.017 },
  sunk: { ...sunk, pull: 0.017 },
  strike: { ...open, turn: [-17, -11, 48], shift: [0.02, 0.07, -0.004], pull: 0.017 },
  shut: { ...open, turn: [-18, -5, 57], shift: [0.01, 0.084, 0.01], pull: 0.005 },
  home: ready,
};
// Eject straight out of the saddle, clear the left edge, then bring the
// live unit up from the left. Present the long edge first, then match the
// saddle before pressing the valve straight down. The hand follows the cap.
const lifted = (d) => [-d, 0, 0.18 * d, 0];
const pulled = {
  in: lifted(0),
  pop: lifted(0.065),
  past: seen(open, 58, 49, 0.422, -22, -29, 15),
  drop: seen(sunk, 30, 92, 0.36, -50, -61, 24),
  fresh: seen(sunk, 54, 96, 0.367, 8, -22, -16),
  show: seen(open, 62, 72, 0.405, 5, -14, -11),
  guide: seen(open, 69, 51, 0.446, 2, -7, -6),
  slide: lifted(0.057),
};
// The eight cues are fractions of the frame's own 1.8 or 1.5 second bank.
const cuts = [
  [0, 'dip', 'in', 'own'],
  [55, 'roll', 'in', 'own'],
  [103, 'set', 'in', null],
  [152, 'open', 'in', null],
  [193, 'pop', 'pop', null],
  [251, 'open', 'past', null],
  [305, 'sunk', 'drop', null],
  [361, 'sunk', null, null],
  [421, 'sunk', 'fresh', 'mag'],
  [484, 'open', 'show', 'mag'],
  [541, 'open', 'guide', 'mag'],
  [596, 'open', 'slide', 'mag'],
  [661, 'strike', 'in', 'mag'],
  [719, 'shut', 'in', null],
  [793, 'roll', 'in', 'own'],
  [864, 'dip', 'in', 'own'],
  [924, 'home', 'in', 'own'],
];
const reload = cuts.map(([t, p, m, h], i) => [p, m, h, (cuts[i + 1]?.[0] ?? 1000) - t]);
function ink(t, pens, name = 'ready') {
  planes(t, pens);
  const { paint, S } = t,
    { TRIM, HOT, PLATE } = pens;
  const [pose, pack] = name.split('-');
  const spent = pack && ['pop', 'past', 'drop'].includes(pack);
  paint(([, y, z], i, k) => {
    if (k === 8) return [8, Math.min(7, 2 + S[i] * 0.78)];
    if (k === HOT) return [HOT, Math.max(3, S[i])];
    if (k !== TRIM) return;
    if (spent) return [PLATE, 2];
    if (['open', 'pop', 'sunk'].includes(pose) && !pack && z < 0.13 && y > 0) return [HOT, 4];
    return [TRIM, Math.min(6, Math.max(3, S[i] + 1))];
  });
}
module.exports = { ready, moves: { ms: 1800, poses, pulled, reload, ink } };

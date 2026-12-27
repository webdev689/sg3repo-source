// The left hand pushes the cassette out, and lets it drop; it brings the next, and shuts it. Each pose's pull is the
// yoke's lateral travel, which also carries the cassette until it separates.
const about = [0, -0.036, 0.133],
  middle = [0, -0.012, 0.217],
  at = (turn, shift, pull = 0) => ({ about, turn, shift, pull }),
  ready = at([0, 0, 0], [0.0461, 0.046, -0.007]),
  { seen } = require('../../kit/film.js')(ready, about, middle),
  { jumps } = require('../../kit/poses.js');
const poses = {
  low: at([-3, -4, -5], [0.043, 0.039, -0.011]),
  roll: at([-5, -5, -12], [0.037, 0.041, -0.015]),
  free: at([-7, -6, -19], [0.031, 0.045, -0.022]),
  swing: at([-8, -4, -26], [0.026, 0.05, -0.027], 0.034),
  stop: at([-9, -8, -31], [0.02, 0.045, -0.033], 0.068),
  eject: at([-8, 1, -35], [0.02, 0.055, -0.042], 0.068),
  drop: at([-9, -7, -27], [0.022, 0.046, -0.03], 0.068),
  hold: at([-10, -10, -22], [0.024, 0.041, -0.026], 0.068),
  reach: at([-9, -6, -23], [0.024, 0.049, -0.031], 0.068),
  seat: at([-7, 0, -30], [0.026, 0.053, -0.042], 0.068),
  close: at([-6, -6, -12], [0.031, 0.046, -0.02], 0.034),
  lock: at([-3, -1, 7], [0.044, 0.053, -0.018]),
  return: at([-2, -2, -4], [0.043, 0.045, -0.01]),
  home: ready,
  ...jumps(ready),
};
const carried = (at, back = 0) => [0, -at.pull, back, 0],
  pulled = {
    in: carried(ready),
    half: carried(poses.swing),
    open: carried(poses.stop),
    clear: carried(poses.eject, -0.033),
    fall: seen(poses.drop, 94, 91, 0.323, -24),
    away: seen(poses.hold, 77, 122, 0.314, -43),
    fresh: seen(poses.hold, 70, 116, 0.34, 14),
    guide: seen(poses.reach, 88, 90, 0.338, 11),
    offer: carried(poses.stop, -0.057),
  };
// In thousandths of the selected frame's duration. The Marshal's recorded
// unlock, swing, stop, extract, brass, loader, seat, return and lock are
// at 114, 191, 236, 259, 307, 556, 607, 724 and 772.
const reload = [
  ['low', 'in', 'own', 55],
  ['roll', 'in', 'own', 53],
  ['free', 'in', 'open', 67],
  ['swing', 'half', 'mag', 45],
  ['stop', 'open', 'mag', 35],
  ['eject', 'clear', 'open', 40],
  ['drop', 'fall', null, 52],
  ['hold', 'away', null, 45],
  ['hold', null, null, 39],
  ['hold', 'fresh', 'mag', 49],
  ['reach', 'guide', 'mag', 58],
  ['stop', 'offer', 'mag', 53],
  ['seat', 'open', 'mag', 70],
  ['stop', 'open', 'open', 47],
  ['close', 'half', 'mag', 45],
  ['lock', 'in', 'open', 66],
  ['roll', 'in', 'own', 61],
  ['return', 'in', 'own', 57],
  ['home', 'in', 'own', 63],
];
module.exports = { ready, moves: { ms: 1800, poses, pulled, reload } };

// The M16's reload, after the owner's example: a flick to the left throws the empty magazine out, the gun swings back
// and leans over, the hand brings the next up from low on the left and sends it home, and slaps the bolt shut. The
// game's sounds fall at 141 (the magazine freed), 682 (home) and 823 (the slap). The steps are as kit/film.js has
// them; the right hand keeps the grip throughout.
const WELL = [0, -0.03, 0.11],
  film = require('../../kit/film.js')({ turn: [-3, 6, -27], shift: [0.01, 0.07, 0.036] }, WELL, [0, -0.1, 0.106]),
  { part, to } = film,
  seen = (pose, ...at) => film.seen(poses[pose], ...at),
  at = (turn, shift) => ({ turn, shift, about: WELL });
const poses = {
  lift: at([7.6, -0.2, 13], [0.006, 0.013, 0.037]),
  roll: at([9.9, 6.4, 24], [0.005, 0.045, 0.047]),
  jolt: at([9.3, 9.5, 28], [-0.003, 0.044, 0.046]),
  swing: at([9, 3.8, -7], [0.025, 0.048, 0.031]),
  sag: part(1, [3, -3, -4], [0.012, 0.002, 0.004]),
  lean: part(1, [1, 0, -9], [0.008, 0.012, 0.002]),
  meet: part(1, [0, 3, -14], [0.004, 0.022, 0]),
  seat: part(1, [0, 8, -7], [0.002, 0.036, -0.004]),
  tilt: part(1, [0, 2, -4], [0, 0.01, 0]),
  slap: at([-2, 5.5, -29], [0.018, 0.067, 0.037]),
  knock: at([0.5, 5, -32], [0.032, 0.066, 0.04]),
  b1: part(0.6),
  b2: part(0.22),
};
const pulled = {
  in: [0, 0, 0, 0],
  a: [0.02, 0, 0, 0],
  b: [0.05, 0.03, 0, -10],
  c: [0.075, 0.088, 0.01, -28],
  n1: seen('sag', 40, 118, 0.36, 24),
  n2: seen('lean', 58, 100, 0.375, 22),
  n3: seen('meet', 74, 96, 0.395, 14),
  n: [0.052, -0.004, 0, 4],
  l: [0.018, 0, 0, 0],
};
module.exports = {
  poses,
  pulled,
  ms: 1500,
  reload: [
    ['lift', 'in', 'own', 45],
    ['roll', 'in', 'own', 48],
    ['roll', 'a', 'own', 48],
    ['jolt', 'b', 'own', 45],
    ['roll', 'c', 'own', 45],
    ['swing', null, 'own', 45],
    ['swing', null, [['swing', null, 'own'], ['sag', null, 'away'], 0.65], 45],
    ['sag', null, 'away', 47],
    ['sag', 'n1', 'mag', 50],
    ['lean', 'n2', 'mag', 50],
    ['meet', 'n3', 'mag', 50],
    ['meet', 'n', 'mag', 60],
    ['lean', 'n', 'mag', 50],
    ['lean', 'l', 'mag', 54],
    ['seat', 'in', 'mag', 47],
    ['tilt', 'in', to('tilt', 'in', 'mag', 'wind', 0.55), 47],
    ['tilt', 'in', [['tilt', 'in', 'wind'], ['slap', 'in', 'hit'], 0.4], 47],
    ['slap', 'in', 'hit', 46],
    ['knock', 'in', 'hit', 44],
    ['b1', 'in', 'back', 44],
    ['b2', 'in', 'own', 43],
  ],
};

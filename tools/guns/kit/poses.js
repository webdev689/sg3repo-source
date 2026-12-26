// How a gun moves, for every gun: where it stands in each picture of a move, and where its magazine is. A gun may
// bring its own numbers. A stand is {turn:[yaw right, pitch up, roll], shift, about}, from the gun held upright
// before the eye.
if (typeof module !== 'undefined') {
  const { stand, mul } = require('./view.js');
  Object.assign(globalThis, { stand, mul });
}
const WELL = [0, -0.03, 0.11],
  TILT = { turn: [-3, 6, -27], shift: [0.01, 0.07, 0.036] };
const part = (p, f) => ({ turn: p.turn.map((v) => v * f), shift: p.shift.map((v) => v * f), about: WELL }),
  at = (turn, shift) => ({ turn, shift, about: WELL });
// At the ready the gun is where the reload's last picture, b2, leaves it and in the light it has there, but upright,
// its bore at the crosshair: the owner's choice.
const READY = at([0, 0, 0], part(TILT, 0.22).shift);
const POSES = {
  // The reload, after the owner's example: the gun is lifted and leaned a little to its left, where the magazine
  // drops out by itself,
  lift: at([7.6, -0.2, 13], [0.006, 0.013, 0.037]),
  roll: at([9.9, 6.4, 24], [0.005, 0.045, 0.047]),
  jolt: at([9.3, 9.5, 28], [-0.003, 0.044, 0.046]),
  // swung back upright, and tilted the other way to take the new one; it kicks as that seats, and is knocked aside as
  // the bolt is slapped home.
  swing: at([9, 3.8, -7], [0.025, 0.048, 0.031]),
  tilt: part(TILT, 1),
  seat: at([-3, 8.5, -26], [0.009, 0.077, 0.036]),
  slap: at([-2, 5.5, -29], [0.018, 0.067, 0.037]),
  knock: at([0.5, 5, -32], [0.032, 0.066, 0.04]),
  b1: part(TILT, 0.6),
  b2: part(TILT, 0.22),
};
// The magazine out of its well: how far down it, how far to the right and toward the eye, and its own tilt,
// with half as much roll unless it has its own.
const PULLED = {
  in: [0, 0, 0, 0],
  a: [0.02, 0, 0, 0],
  b: [0.05, 0.03, 0, -10],
  c: [0.075, 0.088, 0.01, -28],
  p: [0.15, -0.11, -0.02, -25],
  o: [0.112, -0.072, -0.02, -20],
  n: [0.078, -0.03, -0.01, -12],
  m: [0.045, -0.005, 0, -5],
  l: [0.018, 0, 0, 0],
};
// A carried cell defaults to half the tilt for roll and no yaw. Both can be keyed independently.
const carried = (g, [down, left, back, tilt, roll = tilt * 0.5, yaw = 0]) => {
  const c = stand({ turn: [yaw, tilt, roll], shift: [left, -down, back + down * 0.18], about: [0, -0.09, 0.11] }),
    z = stand(),
    o = c.T.map((v, i) => v - z.T[i]);
  return { R: mul(g.R, c.R), T: g.R.map((r, i) => r[0] * o[0] + r[1] * o[1] + r[2] * o[2] + g.T[i]) };
};
// The reload by the picture: the gun's stand, the magazine's place (none while it is off the screen), the left
// hand's, and how long it stands, in thousandths of the whole. A hand on its way is [its place in one picture, in
// another, how far between]. The right hand keeps the grip throughout. The game's sounds fall at 141 (the magazine
// freed), 682 (home) and 823 (the slap), and it shows fifteen pictures a second, so none stands less than 42.
const RELOAD = [
  ['lift', 'in', 'own', 45],
  ['roll', 'in', 'own', 48],
  ['roll', 'a', 'own', 48],
  ['jolt', 'b', 'own', 45],
  ['roll', 'c', 'own', 45],
  ['swing', null, 'own', 45],
  ['swing', null, [['swing', null, 'own'], ['tilt', null, 'away'], 0.65], 45],
  ['tilt', null, 'away', 50],
  ['tilt', null, null, 50],
  ['tilt', 'p', 'mag', 50],
  ['tilt', 'o', 'mag', 50],
  ['tilt', 'n', 'mag', 50],
  ['tilt', 'm', 'mag', 50],
  ['tilt', 'l', 'push', 61],
  ['seat', 'in', 'push', 47],
  ['tilt', 'in', 'wind', 47],
  ['tilt', 'in', [['tilt', 'in', 'wind'], ['slap', 'in', 'hit'], 0.5], 47],
  ['slap', 'in', 'hit', 46],
  ['knock', 'in', 'hit', 44],
  ['b1', 'in', 'back', 44],
  ['b2', 'in', 'own', 43],
];
// A handgun's kick: the gun and both hands turned up about the wrists and pushed back, so much of the way for each of
// JUMPS. It is drawn from the model like any other move, as the poses jump0, jump1 and on.
const JUMPS = [0.15, 0.35, 0.6, 0.8, 1, -0.06],
  jumped = (k, shift = [0, 0, 0]) => ({
    about: [0, -0.07, 0.1],
    turn: [-1.5 * k, 11 * k, -5 * k],
    shift: [0.002 * k, 0.004 * k, -0.016 * k].map((v, i) => v + shift[i]),
  }),
  jumps = (ready) => Object.fromEntries(JUMPS.map((k, i) => ['jump' + i, jumped(k, ready.shift)]));
if (typeof module !== 'undefined') module.exports = { READY, POSES, PULLED, carried, RELOAD, jumps };

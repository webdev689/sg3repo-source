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
// How a reload leaves the gun, leaned a little: the light a gun at the ready and a heavy gun are drawn in.
const POSES = { b2: part(TILT, 0.22) };
// A magazine in its well. Out of it, it is so far down, so far to the right and toward the eye, and has its own tilt,
// with half as much roll unless it has its own.
const PULLED = { in: [0, 0, 0, 0] };
// A carried cell defaults to half the tilt for roll and no yaw. Both can be keyed independently.
const carried = (g, [down, left, back, tilt, roll = tilt * 0.5, yaw = 0]) => {
  const c = stand({ turn: [yaw, tilt, roll], shift: [left, -down, back + down * 0.18], about: [0, -0.09, 0.11] }),
    z = stand(),
    o = c.T.map((v, i) => v - z.T[i]);
  return { R: mul(g.R, c.R), T: g.R.map((r, i) => r[0] * o[0] + r[1] * o[1] + r[2] * o[2] + g.T[i]) };
};
// A reload is written picture by picture (guns/*/moves.js): the gun's stand, the magazine's place (none while it is off
// the screen), the left hand's, and how long it stands, in thousandths of the whole. A hand on its way is [its place in
// one picture, in another, how far between].
// A handgun's kick: the gun and both hands turned up about the wrists and pushed back, so much of the way for each of
// JUMPS. It is drawn from the model like any other move, as the poses jump0, jump1 and on.
const JUMPS = [0.15, 0.35, 0.6, 0.8, 1, -0.06],
  jumped = (k, shift = [0, 0, 0]) => ({
    about: [0, -0.07, 0.1],
    turn: [-1.5 * k, 11 * k, -5 * k],
    shift: [0.002 * k, 0.004 * k, -0.016 * k].map((v, i) => v + shift[i]),
  }),
  jumps = (ready) => Object.fromEntries(JUMPS.map((k, i) => ['jump' + i, jumped(k, ready.shift)]));
if (typeof module !== 'undefined') module.exports = { READY, POSES, PULLED, carried, jumps };

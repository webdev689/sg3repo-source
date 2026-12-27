// The left hand lets go. A flick of the wrist throws the yoke out to the left; the rotor runs free on its own axis, a
// turn and a third, quickly and then less so; a flick back shuts it, and the left hand takes its hold again.
const { jumps } = require('../../kit/poses.js');
const about = [0, -0.036, 0.133];
const at = (turn, shift, pull = 0) => ({ turn, shift, about, pull });
const ready = at([0, 0, 0], [0.0461, 0.046, -0.007]);
const poses = {
  lower: at([-3, -3, -3], [0.04, 0.04, -0.009]),
  tip: at([-7, -5, -6], [0.029, 0.04, -0.012]),
  brace: at([-11, -8, 6], [0.026, 0.041, -0.014]),
  draw: at([-15, -5, -24], [0.014, 0.05, -0.02], 0.024),
  stop: at([-20, -9, -42], [0.002, 0.046, -0.034], 0.053),
  hold: at([-17, -6, -33], [0.008, 0.049, -0.028], 0.053),
  release: at([-17, -2, -37], [0.006, 0.056, -0.032], 0.053),
  index: at([-17, -7, -31], [0.009, 0.046, -0.028], 0.053),
  slow: at([-17, -5, -34], [0.008, 0.05, -0.03], 0.053),
  seat: at([-11, -8, -8], [0.02, 0.044, -0.018], 0.024),
  lock: at([-7, -2, 9], [0.034, 0.053, -0.02]),
  fall: at([-8, -7, -3], [0.028, 0.041, -0.015]),
  recover: at([-3, -2, -2], [0.038, 0.045, -0.01]),
  home: ready,
  ...jumps(ready),
};
// carried() rolls about the kit pivot below the bore. Cancel the translation
// that would otherwise pull the rotor away from the centre of its axle.
const onAxle = (travel, degrees) => {
  const a = (degrees * Math.PI) / 180,
    down = 0.09 * (Math.cos(a) - 1);
  return [down, 0.09 * Math.sin(a) - travel, -0.18 * down, 0, degrees];
};
const pulled = { in: onAxle(0, 0), half: onAxle(0.024, 0), out: onAxle(0.053, 0) };
for (const n of [60, 180, 280, 360, 420, 460, 480]) pulled['spin' + n] = onAxle(0.053, n);
const reload = [];
const cut = (i) => Math.round((i * 1000) / 27);
function hold(key, count, position = 'in', hand = null) {
  for (let i = 0; i < count; i++) {
    const t = reload.length;
    reload.push([key, position, hand, cut(t + 1) - cut(t)]);
  }
}
hold('lower', 1, 'in', 'own');
hold('tip', 2, 'in', 'own');
hold('brace', 2);
hold('draw', 1, 'half');
hold('stop', 2, 'out');
hold('hold', 3, 'out');
hold('release', 1, 'spin60');
hold('release', 1, 'spin180');
hold('index', 1, 'spin280');
hold('index', 1, 'spin360');
hold('slow', 1, 'spin420');
hold('slow', 1, 'spin460');
hold('slow', 2, 'spin480');
hold('seat', 1, 'half');
hold('lock', 2);
hold('fall', 2, 'in', 'own');
hold('recover', 2, 'in', 'own');
hold('home', 1, 'in', 'own');
module.exports = { ready, moves: { poses, pulled, reload, ms: 1800 } };

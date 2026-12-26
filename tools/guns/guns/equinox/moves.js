// The yoke slides left. The rotor turns on its own axis, completing a third
// of a turn (two or three chambers) before it slides back. Keep the grip level
// through the short charging holds so the wrist does not orbit the cylinder.
const { jumps } = require('../../kit/poses.js');
const about = [0, -0.036, 0.133];
const at = (turn, shift, pull = 0) => ({ turn, shift, about, pull });
const ready = at([0, 0, 0], [0.0461, 0.046, -0.007]);
const poses = {
  lower: at([-3, -3, -3], [0.04, 0.04, -0.009]),
  tip: at([-7, -5, -6], [0.029, 0.04, -0.012]),
  brace: at([-13, -5, -12], [0.016, 0.044, -0.018]),
  draw: at([-16, -7, -16], [0.012, 0.049, -0.021], 0.024),
  stop: at([-17, -7, -17], [0.011, 0.048, -0.023], 0.053),
  hold: at([-17, -6, -17], [0.011, 0.046, -0.025], 0.053),
  release: at([-17, -3, -16], [0.013, 0.048, -0.026], 0.053),
  index: at([-17, -6, -17], [0.011, 0.046, -0.025], 0.053),
  seat: at([-16, -6, -15], [0.012, 0.046, -0.022], 0.024),
  lock: at([-14, -5, -12], [0.016, 0.049, -0.021]),
  fall: at([-10, -6, -8], [0.022, 0.043, -0.017]),
  recover: at([-5, -3, -5], [0.034, 0.042, -0.012]),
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
for (const n of [15, 45, 90, 110, 120]) pulled['spin' + n] = onAxle(0.053, n);
const reload = [];
const cut = (i) => Math.round((i * 1000) / 27);
function hold(key, count, position = 'in') {
  for (let i = 0; i < count; i++) {
    const t = reload.length;
    reload.push([key, position, 'own', cut(t + 1) - cut(t)]);
  }
}
hold('lower', 1);
hold('tip', 2);
hold('brace', 2);
hold('draw', 1, 'half');
hold('stop', 2, 'out');
hold('hold', 3, 'out');
hold('release', 2, 'spin15');
hold('index', 1, 'spin45');
hold('index', 1, 'spin90');
hold('index', 1, 'spin110');
hold('index', 3, 'spin120');
hold('seat', 1, 'half');
hold('lock', 2);
hold('fall', 2);
hold('recover', 2);
hold('home', 1);
module.exports = { ready, moves: { poses, pulled, reload, ms: 1800 } };

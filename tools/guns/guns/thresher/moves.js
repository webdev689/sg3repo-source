// Roll to expose the spool, catch its rim with the palm and draw the
// charging shoe down. The sprung feed follows it through the whole stroke.
const { READY } = require('../../kit/poses.js');
const { part, to } = require('../../kit/film.js')(
  { turn: [-17, 4, -60], shift: [0.001, 0.103, 0.119] },
  [0, -0.04, 0.113],
  [0, -0.122, 0.113],
);
const poses = {};
const pulled = { in: [0, 0, 0, 0] };
const reload = [];
// A frame and its own moving contact share a single distance. Cancel
// the kit's default forward travel so the spool stays inside its rails.
function pose(name, lean, pull, hand, ticks = 1, turn, shift) {
  poses[name] = { ...part(lean, turn, shift), pull };
  const cell = pull ? name : 'in';
  if (pull) pulled[cell] = [pull, 0, -pull * 0.18, 0];
  const place = hand === 0 ? 'own' : hand === 1 ? 'mag' : to(name, cell, 'own', 'mag', hand);
  for (let i = 0; i < ticks; i++) reload.push([name, cell, place]);
}

// The four sounds are at 299, 447, 1026 and 1823 ms on the 2.4 s frame.
pose('lift', 0.13, 0, 0, 1, [1, 0, 2], [0, 0.005, 0]);
pose('roll', 0.32, 0, 0.18);
pose('reach', 0.54, 0, 0.52);
pose('catch', 0.74, 0, 0.86);
pose('brace', 0.85, 0, 1, 2); // 4
pose('tension', 0.89, 0.003, 1);
pose('draw', 0.94, 0.013, 1, 1, [1, -1, 1], [0, -0.004, 0]); // 7
pose('pull', 0.99, 0.029, 1);
pose('stop', 1.02, 0.038, 1, 2, [4, -6, 5], [0.004, -0.018, 0.002]);
pose('load', 1, 0.038, 1, 2);
pose('hold', 1, 0.038, 1, 2, [-1, 1, -2], [0, 0.002, 0]);
pose('release', 1.04, 0.038, 1, 1, [-5, 6, -10], [0.006, 0.026, -0.018]); // 15
pose('rebound', 1, 0.034, 1, 2, [3, -4, 5], [0.002, -0.008, 0]);
pose('steady', 1, 0.032, 1, 2, [2, 0, 0], [0, 0.001, 0.002]);
pose('guide', 0.98, 0.029, 1, 2, [4, 1, -1], [0, 0.003, 0]);
pose('align', 0.94, 0.024, 1, 2, [5, 2, -2], [0.004, 0.004, 0]);
pose('press', 0.92, 0.018, 1, 2, [4, 2, -2], [0.004, 0.005, 0]);
pose('seat', 0.91, 0.009, 1, 1, [3, 2, -2], [0.004, 0.005, 0]);
// Two ticks keep the lock in the shortest cycle, which samples step 28.
pose('lock', 0.91, 0, 1, 2, [3, 9, -7], [0.006, 0.036, -0.016]); // 27
pose('settle', 0.87, 0, 1, 1, [2, -2, 3], [0, -0.004, 0]);
pose('letgo', 0.81, 0, 0.85);
pose('sweep', 0.68, 0, 0.6);
pose('return', 0.49, 0, 0.25);
pose('take', 0.29, 0, 0);
pose('level', 0.13, 0, 0, 1, [0, -1, 0], [0, -0.006, 0]);
poses.rest = READY;
reload.push(['rest', 'in', 'own']);
const cut = (i) => Math.round((i * 1000) / reload.length);
reload.forEach((row, i) => row.push(cut(i + 1) - cut(i)));
module.exports = { poses, pulled, ms: 2400, reload };

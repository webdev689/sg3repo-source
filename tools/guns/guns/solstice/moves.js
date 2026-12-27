// A hinged capacitor, captured by the forward pin. The same fraction of
// travel cams the two field rings apart and opens the breech shutters.
const { READY } = require('../../kit/poses.js');
const hinge = [0, -0.04, 0.182];
const { part, rock, to } = require('../../kit/film.js')(
  { turn: [-15, 3, -55], shift: [0.002, 0.093, 0.104] },
  [0, -0.034, 0.123],
  [0, -0.114, 0.127],
);
const poses = {},
  pulled = { in: [0, 0, 0, 0] },
  reload = [];
function pose(name, lean, swing, hand, ticks = 1, turn, shift) {
  const cell = swing ? name : 'in';
  poses[name] = { ...part(lean, turn, shift), pull: swing * 0.05 };
  if (swing) pulled[cell] = rock(hinge, swing * 24);
  const contact = hand === 0 ? 'own' : hand === 1 ? 'mag' : to(name, cell, 'own', 'mag', hand);
  for (let i = 0; i < ticks; i++) reload.push([name, cell, contact]);
}
pose('lift', 0.18, 0, 0);
pose('turn', 0.45, 0, 0.31);
pose('reach', 0.74, 0, 0.79);
pose('brace', 0.87, 0, 1);
pose('draw', 0.93, 0.14, 1);
pose('open', 0.98, 0.54, 1);
pose('catch', 1, 0.87, 1);
pose('stop', 1.02, 1, 1, 1, [3, -6, 5], [0.003, -0.018, 0.002]);
pose('hold', 1, 1, 1);
pose('release', 1.03, 1, 1, 2, [-4, 7, -8], [0.005, 0.024, -0.014]);
pose('float', 1, 0.93, 1, 2, [3, -3, 4], [0.002, -0.008, 0]);
pose('close', 0.98, 0.68, 1);
pose('guide', 0.96, 0.4, 1);
pose('seat', 0.93, 0.17, 1);
pose('detent', 0.92, 0.07, 1);
pose('lock', 0.92, 0, 1, 1, [2, 9, -6], [0.005, 0.032, -0.012]);
pose('settle', 0.86, 0, 1, 1, [1, -2, 2], [0, -0.004, 0]);
pose('back', 0.69, 0, 0.72);
pose('free', 0.48, 0, 0.31);
pose('level', 0.22, 0, 0);
poses.rest = READY;
reload.push(['rest', 'in', 'own']);
const cut = (i) => Math.round((1000 * i) / reload.length);
reload.forEach((row, i) => row.push(cut(i + 1) - cut(i)));
module.exports = { poses, pulled, reload, ms: 1500 };

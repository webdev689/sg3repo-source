// Racking the captive fore-end bleeds the spent charge. Keep the hand on its
// own grip throughout. Each end of the stroke throws the gun, and it rocks once between them.
const { READY } = require('../../kit/poses.js');
const { part } = require('../../kit/film.js')(
  { turn: [-20, 2, -27], shift: [-0.033, 0.073, 0.096] },
  [0, -0.036, 0.138],
  [0, -0.048, 0.127],
);
const poses = {},
  reload = [];
function pose(name, lean, pull, exposures, turn, shift) {
  poses[name] = { ...part(lean, turn, shift), pull };
  for (let i = 0; i < exposures; i++) reload.push([name, 'in', 'own']);
}
pose('lift', 0.15, 0, 1);
pose('turn', 0.49, 0, 1);
pose('present', 0.82, 0, 1);
pose('brace', 1, 0, 1);
pose('draw', 1, 0.018, 2, [-1, 2, -2], [0, 0.004, 0.006]);
pose('rack', 0.98, 0.065, 1, [2, -3, 3], [0.004, -0.006, -0.016]);
pose('stop', 0.93, 0.098, 2, [4, -6, 7], [0.008, -0.014, -0.032]);
pose('release', 1, 0.098, 2, [-3, 6, -6], [0.002, 0.016, -0.018]);
pose('hold', 1, 0.098, 2, [1, -1, 1], [0, -0.004, -0.012]);
pose('sag', 1, 0.098, 1, [2, -3, 3], [0.002, -0.01, -0.012]);
pose('drive', 1, 0.073, 1, [-1, 1, -2], [0, 0.002, -0.004]);
pose('half', 1, 0.041, 1);
pose('seat', 1, 0.014, 1, [2, -2, 2], [0, -0.004, 0.012]);
pose('lock', 1, 0, 2, [-3, 5, -4], [0, 0.014, 0.034]);
pose('return', 0.76, 0, 1);
pose('sweep', 0.42, 0, 1);
pose('lower', 0.13, 0, 1);
poses.rest = READY;
reload.push(['rest', 'in', 'own']);
const cut = (i) => Math.round((1000 * i) / reload.length);
reload.forEach((p, i) => p.push(cut(i + 1) - cut(i)));
module.exports = { poses, reload, pulled: { in: [0, 0, 0, 0] }, ms: 1500 };

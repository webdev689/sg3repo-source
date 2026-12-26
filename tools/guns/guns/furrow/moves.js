// Captive cell: brace the saddle, pull down through the contacts, release
// the spring, drive the cell home and lock the shroud. One exposure per tick
// of the 15 Hz animation. The same mechanism fits all three charge cells.
const { READY } = require('../../kit/poses.js');
const { part, to } = require('../../kit/film.js')(
  { turn: [-12, 5, -49], shift: [0.0, 0.078, 0.051] },
  [0, -0.04, 0.119],
  [0, -0.095, 0.121],
);
const poses = {
  tip: part(0.19, [2, -2, 2]),
  turn: part(0.44, [2, 0, 1]),
  catch: part(0.7),
  brace: part(0.86),
  draw: { ...part(0.95), pull: 0.016 },
  half: { ...part(1), pull: 0.034 },
  open: { ...part(1.08, [0, -1, 1], [0, -0.004, 0.003]), pull: 0.057 },
  low: { ...part(1.1, [1, -2, 1], [0.004, -0.007, 0.003]), pull: 0.063 },
  release: { ...part(1.08, [-1, 2, -3], [0.001, 0.008, -0.008]), pull: 0.063 },
  pulse: { ...part(1.02, [-1, -2, 1], [0, -0.002, 0.002]), pull: 0.059 },
  align: { ...part(0.99), pull: 0.052 },
  engage: { ...part(0.94, [1, 0, -1]), pull: 0.028 },
  lock: part(0.92, [0, 4, -2], [-0.004, 0.015, -0.005]),
  check: part(0.83, [1, -1, 1]),
  free: part(0.68),
  sweep: part(0.48),
  settle: part(0.29),
  rest: READY,
};
const pulled = {
  in: [0, 0, 0, 0],
  first: [0.013, 0, -0.002, 0],
  mid: [0.027, 0, -0.005, 0],
  far: [0.043, 0, -0.007, 0],
  end: [0.048, 0, -0.008, 0],
  catch: [0.021, 0, -0.004, 0],
};
const reach = (name, amount) => to(name, 'in', 'own', 'mag', amount);
const reload = [
  ['tip', 'in', 'own'],
  ['turn', 'in', reach('turn', 0.34)],
  ['catch', 'in', reach('catch', 0.85)],
  ['brace', 'in', 'mag'],
  ['draw', 'first', 'mag'],
  ['half', 'mid', 'mag'],
  ['open', 'far', 'mag'],
  ['low', 'end', 'mag'],
  ['low', 'end', 'mag'],
  ['release', 'end', 'mag'],
  ['pulse', 'far', 'mag'],
  ['pulse', 'far', 'mag'],
  ['align', 'far', 'mag'],
  ['align', 'mid', 'mag'],
  ['engage', 'catch', 'mag'],
  ['engage', 'first', 'mag'],
  ['engage', 'first', 'mag'],
  ['lock', 'in', 'mag'],
  ['check', 'in', 'mag'],
  ['free', 'in', reach('free', 0.68)],
  ['sweep', 'in', reach('sweep', 0.24)],
  ['settle', 'in', 'own'],
  ['rest', 'in', 'own'],
].map((v, i) => [...v, Math.round(((i + 1) * 1000) / 23) - Math.round((i * 1000) / 23)]);
module.exports = { poses, pulled, ms: 1500, reload };

// Rouge. Squeeze out the heat through the sleeve ahead of the optical bridge.
// The shoulder and support hand stay planted while the barrel dips away.
const { PULLED } = require('../../kit/poses.js');
const READY = { turn: [0, 0, 0], shift: [0.052, -0.044, 0.094] };
const about = [0, -0.078, -0.02];
const pose = (yaw, pitch, roll, x, y, z, lift = 0) => ({
  about,
  turn: [yaw, pitch, roll],
  shift: [x / 1000, y / 1000, z / 1000],
  lift,
});
const poses = {
  dip: pose(-0.4, -1.0, -2, 51, -47, 98),
  cant: pose(-1.6, -2.7, -7, 49, -51, 108),
  unlock: pose(-2.1, -4.1, -12, 45, -52, 120, 0.35),
  draw: pose(-2.4, -4.4, -14, 44, -51, 126, 0.79),
  purge: pose(-2.2, -5.8, -15, 45, -55, 122, 1),
  hold: pose(-2.5, -4.5, -14, 44, -51, 126, 1),
  close: pose(-2, -4.1, -12, 45, -51, 120, 0.44),
  lock: pose(-1.8, -4.6, -10, 46, -53, 112),
  recover: pose(-0.9, -2.2, -5, 50, -48, 100),
  home: READY,
};
// Each clock tick selects an entire held drawing. The cooling sleeve closes
// before the shoulder returns, with a final locking beat.
const sequence = [
  ['dip', 2, 0, 0.77],
  ['cant', 2, 0, 0.9],
  ['unlock', 2, 0, 0.99],
  ['draw', 1, 1, 1],
  ['purge', 2, 2, 1],
  ['hold', 2, 3, 0.95],
  ['hold', 2, 4, 0.86],
  ['hold', 2, 5, 0.7],
  ['hold', 1, 6, 0.57],
  ['hold', 2, 7, 0.39],
  ['hold', 1, 8, 0.23],
  ['hold', 2, 9, 0.12],
  ['close', 2, 10, 0.05],
  ['lock', 2, 12, 0],
  ['recover', 3, 0, 0],
  ['home', 2, 0, 0],
];
const reload = [],
  vents = [],
  edge = (i) => Math.round((1000 * i) / 30);
for (const [id, n, age, heat] of sequence)
  for (let i = 0; i < n; i++) {
    const k = reload.length,
      lift = poses[id].lift || 0;
    reload.push([id, 'in', 'own', edge(k + 1) - edge(k)]);
    vents.push(heat || age || lift ? { age, heat, lift } : 0);
  }
module.exports = {
  name: 'Rouge',
  variant: 4,
  ready: READY,
  fittings: require('./fittings.js'),
  eye: [0, 0.07, -0.143],
  port: [0.035, 0.01, 0.125],
  tips: { Basic: 0.92, Silencer: 1.436, 'Muzzle brake': 1.251 },
  mounts: {
    rail: [0, 0.015, 0],
    scopeRail: [0, 0, 0],
    under: [0, -0.045, -0.008],
    laser: [-0.006, -0.003, 0.126],
    well: [0, 0, 0],
    hand: [0, -0.025, -0.006],
    cradle: [0, -0.046, 0],
    muzzle: [0, 0, 0.176],
  },
  span: [0.3, 0.458],
  thumb: 0.037,
  starts: {
    guard: { along: 84, round: 18, twist: 7, off: -4, arm: 11, fingers: 100 },
    long: { along: -30, round: 31, twist: 4, off: -16, arm: 8, fingers: 94 },
  },
  feel: (q) =>
    Math.min(
      box(q, -0.026, 0.026, -0.07, -0.034, 0.175, 0.545, 0.004),
      box(q, -0.034, 0.034, -0.052, 0.036, -0.072, 0.304, 0.004),
      box(q, -0.031, 0.031, -0.16, -0.045, 0.052, 0.146, 0.006),
      tube(q, 0.034, 0.296, 0.412),
      tube(q, 0.02, 0.409, 0.783),
      tube(q, 0.031, 0.778, 0.92),
    ),
  thermal: true,
  mag: { solid: 'core.glsl' },
  moves: { poses, pulled: PULLED, reload, vents },
};

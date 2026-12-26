// The grip and wrist register on the same contacts as Carmine. Only the gun moves.
const { ready, moves } = require('./moves.js');
const cartridge = (gap) => ({
  gap,
  across: 1,
  mid: [0, -0.012, 0],
  span: [0.203, 0.225],
  thumb: 0.032,
  move: { along: 0, round: 32, twist: 15, off: -2, arm: 6, fingers: 1 },
});

module.exports = {
  name: 'Marshal',
  variant: 8,
  pistol: true,
  ready,
  eye: [0, 0.058, -0.198],
  port: [0.024, 0.008, 0.229],
  tips: { Basic: 0.424, Silencer: 0.94, 'Muzzle brake': 0.74 },
  mounts: { muzzle: [0, 0, -0.32], hand: [0, 0, 0.182], well: [0, 0, 0], under: [0, 0, 0] },
  starts: { guard: { along: 0, round: 0, twist: 0, off: 0, arm: 0, fingers: 100 } },
  feel: (q) => box(q, -0.028, 0.028, -0.036, 0.03, 0.112, 0.416, 0.005),
  mag: { solid: 'mag.glsl' },
  clasps: [
    cartridge((q) => tube([q[0], q[1] + 0.012, q[2]], 0.021, 0.18, 0.254)),
    cartridge((q) => tube([q[0], q[1] + 0.012, q[2]], 0.0245, 0.175, 0.259)),
  ],
  moves,
};

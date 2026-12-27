// The M16: what is its own. Everything else comes from the kit.
module.exports = {
  name: 'M16',
  ink: require('./ink.js'),
  moves: require('./moves.js'),
  icon: 'icon.js',
  // Where the eye stands behind its own sight, on the gun's axes: every aimed view of it is drawn from there.
  eye: [0, 0.0655, -0.075],
  // Its shape to the hand, and the owner's own holds on it, by the hand and by the long grip.
  feel: (q) =>
    Math.min(
      box(q, -0.0288, 0.0265, -0.0125, 0.0095, 0.178, 0.466, 0.002),
      box(q, -0.015, 0.015, -0.0282, 0.0275, 0.178, 0.466, 0.004),
      box(
        [(q[0] + q[1]) * 0.7071, (q[1] - q[0]) * 0.7071, q[2]],
        -0.0236,
        0.0236,
        -0.0236,
        0.0236,
        0.178,
        0.466,
        0.002,
      ),
      cone(q, 0.0215, 0.0272, 0.15, 0.1725),
      tube(q, 0.0122, 0.466, 0.744),
      box(q, -0.0172, 0.0172, -0.048, 0.0235, -0.035, 0.15, 0.003),
      box(q, -0.0165, 0.0165, -0.19, -0.013, 0.062, 0.15, 0.002),
      box(q, -0.01, 0.01, 0.018, 0.058, 0.13, 0.1445, 0.002),
      box(q, -0.0112, 0.0112, 0.008, 0.055, 0.478, 0.53, 0.001),
    ),
  starts: {
    guard: { along: -43, round: 35, twist: 25, off: -22, arm: 5, fingers: 93 },
    long: { along: -7, round: 19, twist: 25, off: -16, arm: 8, fingers: 100 },
  },
  // Where the kit's parts stand on it, from where they stand on the standard gun: under the handguard, on the muzzle,
  // in the well; and, as `hand`, the grip behind the trigger.
  mounts: { under: [0, 0, 0], muzzle: [0, 0, 0], well: [0, 0, 0] },
  // Where a spent case leaves it, and how far forward each barrel ends, for a shot.
  port: [0.018, 0.006, 0.1],
  tips: { Basic: 0.755, Silencer: 1.26, 'Muzzle brake': 1.075 },
};

// The palm supports the rim. All three grips share the spool axle.
module.exports = [
  [0.055, (p) => tube([p[0], p[1] + 0.122, p[2] - 0.113], 0.055, -0.04, 0.04)],
  [0.063, (p) => tube([p[0], p[1] + 0.122, p[2] - 0.113], 0.063, -0.048, 0.048)],
  [0.043, (p) => tube([p[0], p[1] + 0.122, p[2] - 0.113], 0.043, -0.032, 0.032)],
].map(([radius, gap]) => ({
  gap,
  across: 1,
  mid: [0, -0.122, 0],
  span: [0.103, 0.117],
  thumb: radius + 0.004,
  move: { along: 0, round: 18, twist: 35, off: -1, arm: 0, fingers: 1 },
}));

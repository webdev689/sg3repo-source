// The Gatling's barrels, each with its own lit ridge and a dark gap to the next, so that six tubes read as six and are
// seen to turn. `turned` is how much of a sixth of a turn they have made.
const SIXTH = Math.PI / 3;
module.exports = (t, { PLATE, STEEL, POLY }, turned = 0) => {
  t.shade((g, i, k) => {
    const [x, y, z] = g,
      l = Math.hypot(x, y);
    if ((k !== STEEL && k !== POLY) || z < 0.119 || z > 0.655 || l > 0.0352 || (y < -0.008 && z < 0.43)) return;
    const a = Math.atan2(x, y) + turned * SIXTH,
      f = a - Math.round(a / SIXTH) * SIXTH,
      off = (l * Math.sin(f)) / 0.0095,
      // The whole bundle turns away from the lamp to the right and below; each tube has its ridge a little to the left.
      side = Math.cos(Math.atan2(x, y) + 0.7);
    if (Math.abs(off) > 0.92 || l < 0.0235) return [STEEL, 0.5];
    const ridge = 1 - Math.abs(off + 0.28);
    return [STEEL, 1.4 + (side + 1) * 0.9 + (ridge > 0.72 ? 2.4 : ridge > 0.35 ? 1 : 0)];
  });
};

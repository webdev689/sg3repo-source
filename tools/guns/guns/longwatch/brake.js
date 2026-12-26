// Longwatch's brake and the barrel behind it, by the gun's own measures and in its own light, so that they are the same
// at the ready and in the reload: a dark top whose near edge catches the light from the left, a slit for each port in
// the back, a lit lower lip, and one line of light along the barrel. Says whether it drew the pixel.
module.exports = ({ G, K, S }, i, { STEEL, PLATE }) => {
  const [x, y, z] = G[i],
    ax = Math.abs(x);
  if (z > 0.785) {
    K[i] = PLATE;
    if (y >= 0.021) S[i] = 2.5;
    else if (y > 0.0145) S[i] = x < -0.012 ? 5 : x < 0.012 ? 4 : 3;
    else if (y < -0.012) S[i] = 3.5;
    else S[i] = ax < 0.0195 ? 1.5 : ax < 0.0275 ? 0 : x < 0 ? 3 : 2;
    return true;
  }
  if (z < 0.57 || Math.hypot(x, y) > 0.0175) return false;
  K[i] = STEEL;
  S[i] = y > 0.0125 ? 3.5 : x < -0.009 && y > 0.004 ? 2.5 : 1;
  return true;
};

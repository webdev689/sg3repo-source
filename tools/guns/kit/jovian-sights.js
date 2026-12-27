// Jovian's two sights use the same rail datum and blue anti-reflective coating.
const part = (key, seat) => ({ file: 'kit/parts/jovian/' + key + '.glsl', seat });

function sight(key, eye) {
  const glass = part(key, 'rail'),
    prism = key === 'optic';

  // Pin the reflected strip to the glass so that it stays in place during
  // the held poses. Only a sight at the eye projects the reticle.
  function ready({ G, K, S }, { LENS }) {
    for (let i = 0; i < G.length; i++) {
      if (!G[i] || K[i] !== LENS) continue;
      const [x, y] = G[i],
        a = (x - (y - eye[1]) * 0.65) / (prism ? 0.024 : 0.021);
      S[i] = a < -1.04 ? 3 : a < -0.85 ? 6 : a < -0.7 ? 5 : a > 0.8 ? 1 : 2;
    }
  }

  function ink({ W, H, K, put }, { LENS, HOT }) {
    // The rear pane intercepts the ray before the housing downrange.
    // Only clear the aperture, preserving the modeled rim and controls.
    const depth = prism ? 0.129 : 0.141;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - W / 2,
          dy = y + 0.5 - H / 2,
          a = Math.abs(dx),
          b = Math.abs(dy),
          edge = prism ? Math.min(25 - a, 20 - b, 42 - a - b) : Math.min(19 - a, 15 - dy, 17 + dy);
        if (K[y * W + x] !== LENS && edge < 0) continue;
        const sheen = dx + dy * 0.65 + (prism ? 24 : 18);
        put(x, y, LENS, edge < 1 ? 1 : sheen < -2 ? 3 : sheen < 0 ? 4 : 2, depth);

        // Tide has an open field with a small illuminated point. Sounder
        // suspends the point between two split stadia and a range ladder.
        if (a < 1 && b < 1) put(x, y, HOT, 6, depth);
        else if (prism) {
          if (a + b <= 2) put(x, y, HOT, 3, depth);
          if (dy === -0.5 && ((a > 5 && a < 11) || (a > 13 && a < 20))) put(x, y, HOT, 4, depth);
          if (a === 10.5 && b < 2) put(x, y, HOT, 3, depth);
          if ((dy === 5.5 && a < 2) || (dy === 9.5 && a < 3) || (dy === 13.5 && a < 4)) put(x, y, HOT, 3, depth);
        }
      }
  }
  return { ...glass, ready, aim: { file: glass.file, eye, ink } };
}

module.exports = Object.freeze({
  dot: sight('dot', [0, 0.062, -0.089]),
  optic: sight('optic', [0, 0.073, -0.137]),
  long: part('long', 'under'),
  laser: part('laser', 'light'),
  silencer: part('silencer', 'muzzle'),
  brake: part('brake', 'muzzle'),
});

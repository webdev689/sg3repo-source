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
    const depth = prism ? 0.097 : 0.106;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - W / 2,
          dy = y + 0.5 - H / 2,
          a = Math.abs(dx),
          b = Math.abs(dy),
          edge = prism ? Math.min(33 - a, 27 - b, 56 - a - b) : Math.min(25 - a, 20 - dy, 23 + dy);
        if (K[y * W + x] !== LENS && edge < 0) continue;
        const sheen = dx + dy * 0.65 + (prism ? 32 : 24);
        put(x, y, LENS, edge < 1 ? 1 : sheen < -2 ? 3 : sheen < 0 ? 4 : 2, depth);

        // Tide has an open field with a small illuminated point. Sounder
        // suspends the point between two split stadia and a range ladder.
        if (a < 1 && b < 1) put(x, y, HOT, 6, depth);
        else if (a + b <= 2) put(x, y, HOT, 3, depth);
        else if (prism) {
          if (dy === -0.5 && ((a > 6 && a < 14) || (a > 17 && a < 26))) put(x, y, HOT, 4, depth);
          if (a === 13.5 && b < 3) put(x, y, HOT, 3, depth);
          if ((dy === 6.5 && a < 2) || (dy === 12.5 && a < 3) || (dy === 18.5 && a < 4)) put(x, y, HOT, 3, depth);
        }
      }
  }
  return { ...glass, ready, aim: { file: glass.file, eye, ink } };
}

module.exports = Object.freeze({
  dot: sight('dot', [0, 0.062, -0.054]),
  optic: sight('optic', [0, 0.073, -0.105]),
  long: part('long', 'under'),
  laser: part('laser', 'light'),
  silencer: part('silencer', 'muzzle'),
  brake: part('brake', 'muzzle'),
});

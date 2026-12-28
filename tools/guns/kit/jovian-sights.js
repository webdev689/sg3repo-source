// Jovian's two sights use the same rail datum and blue anti-reflective coating.
const { F, CX, CY } = require('./view.js');
const part = (key, seat) => ({ file: 'kit/parts/jovian/' + key + '.glsl', seat });

// The first surface returned by the baker is Tide's pane. Continue that ray
// to the inside face of either swept guard in dot.glsl. Seen from the left,
// the right guard cuts into the window, especially when the gun rolls.
function guard([x, y, z], i, W, R) {
  const u = ((i % W) + 0.5 - CX) / F,
    v = (CY - Math.floor(i / W) - 0.5) / F,
    ray = (j) => u * R[0][j] + v * R[1][j] + R[2][j],
    dx = ray(0);
  if (Math.abs(dx) < 1e-6) return false;
  const t = (Math.sign(dx) * 0.0208 - x) / dx,
    h = y + t * ray(1),
    d = z + t * ray(2);
  return t >= 0 && h >= 0.039 && h <= 0.08 && d >= 0.043 && d <= 0.079 && h + d <= 0.141 && h - d <= 0.029;
}

function sight(key, eye) {
  const glass = part(key, 'rail'),
    prism = key === 'optic';

  // Pin the reflected strip to the glass so that it stays in place during
  // the held poses. Only a sight at the eye projects the reticle.
  function ready({ G, K, S, W, R }, { LENS, STEEL, TRIM }) {
    for (let i = 0; i < G.length; i++) {
      if (!G[i] || K[i] !== LENS) continue;
      if (!prism && guard(G[i], i, W, R)) {
        K[i] = STEEL;
        S[i] = 2;
        continue;
      }
      const [x, y] = G[i],
        a = (x - (y - eye[1]) * 0.65) / (prism ? 0.024 : 0.021);
      // Off axis the sealed Sounder reflects its coating. Only the open
      // Tide combiner lets background pixels pass through at the ready.
      if (prism) {
        // The deep window returns a second, dimmer reflection below its bright lip.
        const low = (eye[1] - y) / 0.024;
        K[i] = a < -0.7 || a > 0.74 ? TRIM : STEEL;
        S[i] = a < -1.04 ? 3 : a < -0.85 ? 6 : a < -0.7 ? 5 : a > 0.92 ? 2 : a > 0.74 ? 3 : low > 0.42 ? 2 : 1;
      } else S[i] = a < -1.04 ? 3 : a < -0.85 ? 6 : a < -0.7 ? 5 : a > 0.8 ? 1 : 2;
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

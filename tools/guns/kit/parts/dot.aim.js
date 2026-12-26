// The red dot before the eye: where the eye is, and what is placed by the pixel: clear glass that shows nothing of
// the gun, the dot, the emitter, the wheels.
module.exports = {
  eye: [0, 0.0547, -0.036],
  slants: { 'the deck, which falls toward the eye': [0.038, 0.0605] },
  ink: ({ K, S, Z, W, H, put }, { LENS, HOT, STEEL }) => {
    const D = 0.107,
      m = D / 134; // the window's front edge, metres from the eye, and what a pixel is there
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const X = Math.abs((x + 0.5 - 96) * m),
          Y = (53.5 - y) * m,
          w = 0.0148 + Math.max(0, 0.013 - Y) * 0.028;
        if (X > w || Y > 0.0128 || Y < -0.0126 || X - 0.0148 + Y - 0.0128 + 0.004 > 0) continue;
        const i = y * W + x;
        if (K[i] >= 0 && Z[i] < D + 0.013) continue;
        const g = (((x + 0.5 - 96) * m) / w - Y / 0.0128) * 0.5,
          e = Math.min(w - X, 0.0128 - Y) / m;
        put(x, y, LENS, g > -0.62 && g < -0.49 ? 6 : g > -0.41 && g < -0.36 ? 5 : e < 1 ? 4 : e < 2.4 ? 3 : 2, 5);
      }
    const far = (x, y) => Math.hypot(x + 0.5 - 96, y + 0.5 - 54);
    for (let y = 52; y <= 55; y++)
      for (let x = 94; x <= 97; x++) if (far(x, y) < 2) put(x, y, HOT, far(x, y) < 1 ? 7 : 5);
    // The emitter: an even bar of light in its channel, whitest in its middle.
    let y0 = H,
      y1 = 0;
    for (let i = 0; i < K.length; i++)
      if (K[i] === HOT && far(i % W, (i / W) | 0) > 6) {
        y0 = Math.min(y0, (i / W) | 0);
        y1 = Math.max(y1, (i / W) | 0);
      }
    for (let y = y0; y <= y1; y++)
      for (let x = 92; x <= 99; x++) {
        const u = Math.abs(x + 0.5 - 96);
        if (u < 4) put(x, y, HOT, y === y0 ? (u < 2 ? 7 : u < 3 ? 5 : 3) : u < 2 ? 5 : u < 3 ? 3 : 2);
      }
    // The deck is three clean flats: a pixel that three of its neighbours differ from as one takes their tone.
    for (let r = 0; r < 3; r++) {
      const was = S.slice();
      for (let y = 69; y < 84; y++)
        for (let x = 70; x < 122; x++) {
          const i = y * W + x,
            near = [i - 1, i + 1, i - W, i + W]
              .filter((j) => K[j] === STEEL)
              .map((j) => was[j])
              .sort((a, b) => a - b);
          if (
            K[i] === STEEL &&
            was[i] &&
            near.length === 4 &&
            near[1] === near[2] &&
            (near[0] === near[1] || near[3] === near[2]) &&
            was[i] !== near[1]
          )
            S[i] = near[1];
        }
    }
    // The body's lower corners and the mount's wheels are ribbed along their width, lit from above.
    const ribbed = (i) => K[i] === STEEL && S[i] > 0 && ((i / W) | 0) > 84 && Math.abs((i % W) + 0.5 - 96) > 24,
      at = K.map((k, i) => ribbed(i)),
      top = (at.indexOf(true) / W) | 0;
    at.forEach((on, i) => {
      if (!on) return;
      const r = ((i / W) | 0) - top,
        left = i % W < 96;
      S[i] = r === 0 ? (left ? 6 : 5) : r % 2 ? 1 : Math.max(2, (left ? 5 : 4) - (r >> 1));
    });
  },
};

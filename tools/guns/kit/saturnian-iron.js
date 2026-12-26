// Same two open hooks and optical axis on every Saturnian long gun.
module.exports = {
  solid: 'kit/parts/saturnian/iron.glsl',
  rows: 116,
  eye: [0, 0.064, -0.085],
  ink({ K, W, put }, { TRIM, BEAD, STEEL }) {
    // A two-pixel fibre seated in the dark point of the front blade.
    for (let i = 0; i < K.length; i++) {
      if (K[i] !== TRIM) continue;
      const x = i % W,
        y = Math.floor(i / W);
      if (y > 50 && y < 58 && Math.abs(x - 95.5) > 11) put(x, y, TRIM, 5);
    }
    for (const x of [95, 96]) {
      put(x, 53, BEAD, 7);
      put(x, 54, TRIM, 5);
      put(x, 55, STEEL, 0);
    }
  },
};

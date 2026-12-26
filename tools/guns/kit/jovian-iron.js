// One eye and physical sight for every Jovian long gun.
const eye = [0, 0.0655, -0.091];
module.exports = {
  solid: 'kit/parts/jovian/iron.glsl',
  // Upward recoil reveals the same eight rows of receiver as the ready view.
  rows: require('./ink.js').H,
  eye,
  ink({ K, S, Z, W, put }, { TRIM, HOT, POLY }) {
    // Keep the inner tips of both light pipes visible even on the shaded side.
    for (let i = 0; i < K.length; i++) {
      if (K[i] === TRIM && Z[i] < 0.09) S[i] = Math.abs((i % W) - 95.5) < 14 ? 5.5 : 4;
    }
    const tip = 0.625 - eye[2];
    for (const x of [95, 96]) {
      put(x, 52, POLY, 0, tip);
      put(x, 53, HOT, 5, tip);
      put(x, 54, HOT, 4, tip);
      put(x, 55, POLY, 0, tip);
    }
    for (const x of [94, 97]) {
      put(x, 53, POLY, 0, tip);
      put(x, 54, POLY, 0, tip);
    }
  },
};

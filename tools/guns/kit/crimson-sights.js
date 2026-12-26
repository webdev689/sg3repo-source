// Crimson Foundry. Claret's two original sights define the family.
// A receiver only supplies its mechanical offsets in mounts.rail and mounts.scopeRail.
const part = (key, seat) => ({ file: 'guns/claret/' + key + '.glsl', seat });
function sight(key, eye) {
  const glass = part(key, 'rail'),
    prism = key === 'optic';
  // Reflection coordinates stay on the glass during the held vent frames.
  const ready = ({ G, K, S }, { LENS, TRIM, STEEL, HOT }) => {
    for (let i = 0; i < G.length; i++) {
      if (!G[i]) continue;
      if (K[i] === TRIM) {
        const [x, y] = G[i];
        if (!prism && y > 0.047 && Math.abs(x) < 0.012) {
          K[i] = STEEL;
          S[i] = 3;
        } else S[i] = Math.max(S[i], 4);
        continue;
      }
      if (K[i] === HOT) {
        S[i] = 6;
        continue;
      }
      if (K[i] !== LENS) continue;
      const [x, y] = G[i],
        u = x / (prism ? 0.019 : 0.018),
        v = (y - eye[1]) / (prism ? 0.019 : 0.0155),
        a = u - v * 0.75;
      if (prism) {
        K[i] = a < -0.72 || a > 0.6 ? TRIM : STEEL;
        S[i] = a < -1.05 ? 2 : a < -0.95 ? 6 : a < -0.72 ? 3 : a > 0.8 ? 3 : a > 0.6 ? 1 : 1;
      } else S[i] = a < -0.86 ? 5 : a < -0.7 ? 6 : 2;
    }
  };
  return { ...glass, ready, aim: { file: glass.file, eye, ink: prism ? prismView : reflexView } };
}
// Keep the modeled shell. A ray passing through the front face can see
// the target even where the rail would otherwise project into the window.
function reflexView({ K, W, H, put }, { LENS, TRIM, BEAD, STEEL, PLATE, POLY }) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x,
        dx = x + 0.5 - 96,
        dy = y + 0.5 - 54,
        a = Math.abs(dx);
      // The two illuminated cuts terminate at the chamfers. Leave a dark
      // inner rim and the brushed top face of the hood visible.
      if (K[i] === TRIM && y < 82) {
        const u = Math.max(a - 26, -dy - 23, (a - dy - 39) * 0.7071, dy - 21);
        const shade = dx < 0 ? 1 : 0;
        if (u > 2.4 || u < -0.5) put(x, y, STEEL, u > 2.4 ? 3 + shade : 1, 0.081);
        else if (a > 13 && dy < -6) put(x, y, TRIM, (dy < -19 ? 4 : 3) + shade, 0.08);
        else put(x, y, PLATE, dy < 0 ? 3 + shade : 1 + shade, 0.081);
      }
      const edge = Math.min(22.8 - a, 19.6 - Math.abs(dy), (dy < 0 ? 34.7 : 38.6) - a - Math.abs(dy));
      if (K[i] !== LENS && edge <= 0) continue;
      const glint = dx + dy * 0.72;
      put(x, y, LENS, edge < 0.8 ? 1 : glint < -23 ? 3 : glint < -21.6 ? 5 : glint < -21 ? 4 : 2, 0.099);
    }
  // The steel ribs catch the light on the rear of the windage ears.
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++) {
      const y = 69 + 3 * row;
      for (let d = 28; d <= 31; d++) {
        const x = side < 0 ? 95 - d : 96 + d;
        if (K[y * W + x] !== STEEL && K[y * W + x] !== PLATE) continue;
        put(x, y, STEEL, side < 0 ? 4 : 3);
        put(x, y + 1, POLY, 0);
      }
    }
  // A true fine dot with a saturated border and a bright 2x2 centre.
  for (let y = 52; y <= 55; y++)
    for (let x = 94; x <= 97; x++) {
      const r = Math.hypot(x - 95.5, y - 53.5);
      if (r < 2) put(x, y, r < 1 ? BEAD : TRIM, r < 1 ? 4 : 3);
    }
}
function prismView({ K, S, W, H, put }, { LENS, TRIM, STEEL, BEAD, POLY }) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - 96,
        dy = y + 0.5 - 54,
        ax = Math.abs(dx),
        ay = Math.abs(dy);
      const r = Math.max(ax, ay, (ax + ay) * 0.70710678);
      const light = (-0.5 * dx - 0.84 * dy) / Math.max(1, r);
      const i = y * W + x;
      if (K[i] === TRIM) S[i] = Math.max(3, S[i]);
      if (r > 31) {
        // Joint lines on the rolled steel outer collar and machined flats.
        if (K[i] === STEEL && r > 34.6 && r < 39) {
          const f = Math.min(ax, ay);
          if (f > 14 && f < 16) S[i] = f < 15 ? 1 : 4;
          else if (f < 8 && r > 37.6) S[i] = light > 0.2 ? 5 : 2;
          else if (f < 8 && r < 35.6) S[i] = 1;
        }
        continue;
      }
      if (r > 29.6) put(x, y, POLY, 0, 0.088);
      else if (r > 28.2) put(x, y, STEEL, light < -0.65 ? 5 : light < 0 ? 3 : 1, 0.089);
      else if (r > 27.4) put(x, y, POLY, 0, 0.09);
      else if (r > 26.1 && Math.min(ax, ay) > 6) put(x, y, TRIM, light > 0.55 ? 6 : light < -0.5 ? 3 : 4, 0.091);
      else if (r > 25.6) put(x, y, STEEL, 0, 0.092);
      else put(x, y, LENS, r > 24.6 ? 1 : r > 21.5 && light > 0.85 ? 4 : r > 23 && light < -0.4 ? 3 : 2, 0.093);
    }
  // A suspended diamond, split stadia and three drop references. The
  // centre pip is on the bore. No opaque line crosses the target.
  const px = (x, y, s = 4) => put(x, y, TRIM, s);
  for (const side of [-1, 1]) {
    const X = (d) => (side < 0 ? 95 - d : 96 + d);
    for (let n = 0; n < 5; n++) {
      px(X(n + 1), 49 + n, 5);
      px(X(n + 1), 58 - n, 4);
    }
    for (let n = 10; n <= 23; n++) px(X(n), 54, n < 14 ? 4 : 3);
    for (const n of [13, 19]) for (let d = -2; d <= 1; d++) px(X(n), 54 + d, 3);
    for (const [y, w] of [
      [64, 3],
      [69, 2],
      [74, 1],
    ])
      for (let i = 0; i <= w; i++) px(X(i), y, 3);
    for (const y of [53, 54]) put(X(0), y, BEAD, 4);
  }
}
const common = Object.freeze({
  dot: sight('dot', [0, 0.064, -0.053]),
  optic: sight('optic', [0, 0.072, -0.1]),
});
// The long sight is an additional rail option for sniper frames.
const scopeFile = 'guns/rouge/scope.glsl';
function coating({ G, K, S }, { LENS, TRIM, STEEL }) {
  for (let i = 0; i < G.length; i++) {
    if (!G[i]) continue;
    if (K[i] === TRIM) S[i] = Math.max(4, S[i]);
    if (K[i] !== LENS) continue;
    const [x, y] = G[i],
      u = (x - (y - 0.0939) * 0.61) / 0.0182;
    K[i] = u < -0.72 || u > 0.58 ? TRIM : STEEL;
    S[i] = u < -0.94 ? 2 : u < -0.84 ? 6 : u < -0.72 ? 4 : u > 0.98 ? 2 : u > 0.58 ? 3 : u < -0.46 ? 3 : 1;
  }
}
function centre(put, BEAD) {
  for (const x of [95, 96]) for (const y of [53, 54]) put(x, y, BEAD, 4);
}
// Ruby has a wide clear centre, tapered outer posts and separate hold marks.
// All distances are expressed on the native pixel grid.
function ruby({ W, H, put }, { LENS, TRIM, STEEL, POLY, BEAD }) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = x + 0.5 - 96,
        v = y + 0.5 - 54,
        r = Math.hypot(u, v);
      if (r > 45) continue;
      const l = (-v * 0.78 - u * 0.625) / r;
      if (r > 44) put(x, y, POLY, 1, 0.088);
      else if (r > 42.5) put(x, y, STEEL, Math.round(3.8 + l * 2.4), 0.089);
      else if (r > 40) put(x, y, POLY, 0, 0.09);
      else if (r > 39) put(x, y, TRIM, l > 0.34 ? 5 : 3, 0.091);
      else if (r > 37) put(x, y, STEEL, 0, 0.092);
      else put(x, y, LENS, r > 35.4 ? 1 : r > 32 && l > 0.69 ? 4 : r > 30 && l < -0.95 ? 3 : 2, 0.101);
    }
  for (const sign of [-1, 1]) {
    const X = (i) => (sign < 0 ? 95 - i : 96 + i);
    for (let i = 6; i < 37; i++) {
      const t = i > 24 ? 1 : 0;
      for (let j = -t; j <= t; j++) put(X(i), 54 + j, STEEL, 0);
      if (i % 6 === 0 && i <= 24) {
        for (let j = -2; j <= 2; j++) put(X(i), 54 + j, STEEL, 0);
        put(X(i), 52, TRIM, 5);
      }
      if (i > 25) put(X(i), 53, TRIM, 3);
    }
    for (const [row, width] of [
      [63, 2],
      [70, 4],
      [77, 6],
      [84, 8],
    ]) {
      for (let n = 0; n < width; n++) put(X(n), row, STEEL, 0);
      put(X(width), row, TRIM, 5);
    }
  }
  for (let i = 0; i < 31; i++) put(95, 18 + i, STEEL, 0);
  for (let i = 0; i < 14; i++) put(96, 18 + i, STEEL, 0);
  for (const y of [47, 60]) for (const x of [95, 96]) put(x, y, TRIM, 5);
  centre(put, BEAD);
}
const scope = {
  file: scopeFile,
  seat: 'scopeRail',
  ready: coating,
  aim: { file: scopeFile, eye: [0, 0.0939, -0.1326], ink: ruby },
};
module.exports = { common, sniper: Object.freeze({ ...common, scope }) };

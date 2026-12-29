// Final light on opaque surfaces in the hand and at the eye. Use the normals and
// visibility of the actual solid. No noise or pattern is projected onto the sprite.
const native = require('./view.js');
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const KEY = [-0.507, 0.75, -0.426];
module.exports = function relief({ cel, K, S, Z, W, H, rim, camera = native }, { STEEL, PLATE, POLY }) {
  const { F, CX, CY } = camera,
    count = W * H,
    lit = new Uint8Array(count),
    edge = new Uint8Array(count),
    metal = (k) => k === STEEL || k === PLATE || k === POLY || k === 8;
  for (let i = 0; i < count; i++) {
    const c = cel[i],
      k = K[i];
    if (!c || !metal(k) || !S[i] || rim(i) || c.k !== k || c.pt > 0.1) continue;
    const x = i % W,
      y = Math.floor(i / W),
      u = (CX - x - 0.5) / F,
      v = (y + 0.5 - CY) / F,
      n = c.n,
      range = Math.hypot(u, v, 1),
      facing = Math.max(0, (u * n[0] + v * n[1] - n[2]) / range),
      key = dot(n, KEY),
      gloss = k === STEEL || k === 8,
      matte = k === POLY;
    let s = Math.round(S[i]);
    // A real cut keeps its inner shade. Its opposite lip catches the key on
    // just one side. Extrapolate the face to distinguish a cut from a long
    // uninterrupted rail receding sharply from the eye.
    let lip = false,
      under = false;
    for (const j of [i - W, i - 1, i + W, i + 1]) {
      if (j < 0 || j >= count || Math.abs((j % W) - x) > 1 || !cel[j] || K[j] < 0) continue;
      const dz = Z[i] - Z[j],
        dx = ((x - (j % W)) * Z[j]) / F - u * dz,
        dy = ((Math.floor(j / W) - y) * Z[j]) / F - v * dz,
        h = n[0] * dx + n[1] * dy + n[2] * dz,
        m = cel[j].n,
        split = 0.0015 + Z[i] * 0.006;
      if (Math.abs(h) <= split && dot(n, m) > 0.965) continue;
      if (j < i && dz > split && -h > split && dz < 0.08) under = true;
      if (j < i && dz < -split && h > split && key > 0.18) lip = true;
      if (Math.abs(dz) > 0.012 + Z[i] * 0.02 || dot(n, m) > 0.91) continue;
      const turn = h - (m[0] * dx + m[1] * dy + m[2] * dz);
      if (turn > 0 && key > dot(m, KEY) && key > 0.26) lip = true;
      if (turn < 0 && key < dot(m, KEY)) under = true;
    }
    const exposed = c.ao > 0.69 && c.sh > 0.52 && !under;
    if (under || c.ao < 0.48) s = Math.max(1, s - 1);
    else if (exposed) {
      // A bright strip of sky reflected by a machined surface. The strip
      // breaks sharply on bare steel, less so on coated plate. Rubber only
      // takes the broad diffuse light and a low, soft edge.
      const sky = 2 * facing * n[1] - v / range,
        strip = 2 * facing * key - (u * KEY[0] + v * KEY[1] - KEY[2]) / range;
      if (!matte && sky > 0.44 && key > 0.45) s = Math.min(6, s + (gloss && strip > 0.92 ? 2 : 1));
      else if (!matte && key > 0.4 && s < 5 && facing > 0.22) s++;
      else if (facing < 0.35 && n[1] > -0.25 && s <= 2) s++;
      // The sheltered return of a roll gets one low band of reflected ground light.
      if (!matte && sky < -0.7 && facing < 0.86 && s < 3) s++;
      if (lip) {
        edge[i] = 1;
        s = Math.max(s, matte ? 4 : key > 0.65 && gloss ? 7 : key > 0.48 ? 6 : 5);
      }
    }
    lit[i] = Math.max(1, Math.min(matte ? 5 : 7, s));
  }
  // Keep connected glints (including diagonal ones), suppress single hot pixels.
  for (let i = 0; i < count; i++) {
    if (!lit[i]) continue;
    let s = lit[i];
    if (edge[i] || s >= 5) {
      let run = false;
      for (const j of [i - W - 1, i - W, i - W + 1, i - 1, i + 1, i + W - 1, i + W, i + W + 1]) {
        if (Math.abs((j % W) - (i % W)) > 1 || K[i] !== K[j]) continue;
        if (lit[j] >= s - 1 || (edge[i] && edge[j])) {
          run = true;
          break;
        }
      }
      if (!run) s = Math.min(s, Math.max(4, Math.round(S[i])));
    }
    S[i] = s;
  }
};

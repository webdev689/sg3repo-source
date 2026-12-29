// Every gun's slots. Each choice names the pictures it lays on the gun; the camera and the depth do the rest, so any
// sight goes with any grip. The first choice of each slot is the M16 as the owner approved it.
const KIT = {
  sight: [
    { name: 'Iron sight', parts: ['iron'], aim: 'iron' },
    { name: 'Red dot', parts: ['rail', 'dot'], aim: 'dot', zoom: 1.01 },
    { name: 'Optic', parts: ['rail', 'optic'], aim: 'optic', zoom: 2 },
    { name: 'Long scope', parts: ['rail', 'scope'], aim: 'scope', zoom: 2.25 },
  ],
  barrel: [
    { name: 'Basic', parts: [], fire: 'star' },
    { name: 'Silencer', parts: ['silencer'], quiet: true, fire: 'none' },
    { name: 'Muzzle brake', parts: ['brake'], fire: 'sides' },
  ],
  grip: [
    { name: 'No grip', parts: [], hold: 'guard' },
    { name: 'Long grip', does: 'less recoil', kick: 0.75, parts: ['long'], hold: 'long' },
    { name: 'Laser sight', does: 'more range', parts: ['laser'], hold: 'guard', lens: [-0.0278, 0.021, 0.31] },
  ],
  mag: [
    { name: 'Basic', part: 'mag basic' },
    { name: 'Extended', does: 'more rounds', part: 'mag extended' },
    { name: 'Light', does: 'faster reload', part: 'mag light' },
  ],
};
const LENS = 5,
  CELLS = 192 * 116;
const blank = (cells = CELLS) => ({
  own: new Uint8Array(cells),
  k: new Uint8Array(cells),
  s: new Uint8Array(cells),
  z: new Float32Array(cells),
  l: new Uint8Array(cells),
});
// Keep both the glass (1) and housing (2) in the fitting layer on export.
// Only the housing takes the gun's paint. A clear pane can contain opaque
// steel range marks, while a closed prism uses steel for its reflection.
const bought = (id) => id !== 'iron' && KIT.sight.some((s) => s.aim === id);
function housing(g) {
  const { k, z, own } = g;
  const pane = k.some((v, i) => v === LENS && own[i] && z[i]);
  for (let row = 0; row < CELLS; row += 192) {
    let left = row + 192,
      right = row - 1;
    if (pane) {
      for (let i = row; i < row + 192; i++) {
        if (k[i] !== LENS || !z[i] || !own[i]) continue;
        left = Math.min(left, i);
        right = i;
      }
    }
    for (let i = row; i < row + 192; i++) {
      if (!z[i] || !own[i] || (i >= left && i <= right)) continue;
      if (k[i] === 1 || k[i] === 4 || (pane && k[i] === 0)) own[i] = 2;
    }
  }
  return g;
}
// A packed picture, opened: stuff, tone, depth, light and fitting ownership.
function open({ box: [X, Y, w, h], px }, own = 0) {
  const b = atob(px),
    c = (i) => b.charCodeAt(i),
    g = blank();
  for (let i = 0; i < w * h; i++) {
    const j = (Y + ((i / w) | 0)) * 192 + X + (i % w);
    g.k[j] = c(i * 4) & 15;
    g.s[j] = c(i * 4) >> 4;
    g.z[j] = (c(i * 4 + 1) | (c(i * 4 + 2) << 8)) / 3e4;
    g.l[j] = c(i * 4 + 3);
    g.own[j] = own;
  }
  return own ? housing(g) : g;
}
// Parts laid together: the nearest wins, and clear glass never hides what stands behind it.
function join(parts, width = 192) {
  const cells = parts[0].z.length;
  if (parts.length === 1) return parts[0];
  const g = blank(cells),
    owner = new Uint8Array(cells);
  for (const [k, p] of parts.entries())
    for (let i = 0; i < cells; i++) {
      if (!p.z[i] || (g.z[i] && (p.k[i] === LENS || (g.k[i] !== LENS && p.z[i] > g.z[i])))) continue;
      for (const a in g) g[a][i] = p[a][i];
      owner[i] = k + 1;
    }
  // Fittings are baked separately. Cast their short contact shadow onto the
  // assembled metal, only where a nearer solid actually interrupts the light.
  // Glass, dots and gauges keep their authored transmission and brightness.
  const { s, z, k } = g;
  for (let i = 0; i < cells; i++) {
    if (!z[i] || s[i] < 4 || (k[i] !== 0 && k[i] !== 1 && k[i] !== 4 && k[i] !== 8)) continue;
    const x = i % width;
    for (const d of [width, 1, width + 1, width * 2 + 1]) {
      const j = i - d;
      if (j < 0 || (d !== width && !x) || !owner[j] || owner[j] === owner[i] || k[j] === LENS) continue;
      const gap = z[i] - z[j];
      if (gap < 0.001 || gap > 0.065 || (d > width + 1 && gap < 0.007)) continue;
      s[i] = Math.max(2, s[i] - (d <= width && gap < 0.024 ? 4 : 2));
      break;
    }
  }
  return g;
}
// A built-in scope covers only the surfaces in front of the bare rail.
function builtIn(g, bare) {
  for (let i = 0; i < CELLS; i++) if (g.z[i] && !(bare?.z[i] && bare.z[i] < g.z[i] + 0.002)) g.own[i] = 1;
  return housing(g);
}
if (typeof module !== 'undefined') module.exports = { KIT, open, join, bought, builtIn };

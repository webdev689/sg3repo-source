// The gun's colour and its design. A colour keeps Dorset's own steps of light and dark and changes only the hue, so
// every one is shaded alike and keeps the dark line round it; the violet trim stays, whatever the colour. A design is
// painted on the gun's own surface, in metres, so it lies in the same perspective as the metal under it.
const LUM = (c) => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
const tint = (ramp, c, gamma) =>
  ramp.map((s, j) => {
    if (!j) return s;
    const l = LUM(s) ** gamma,
      m = LUM(c);
    return [0, 1, 2].map((i) => Math.round(l < m ? (c[i] * l) / m : c[i] + ((255 - c[i]) * (l - m)) / (1 - m)));
  });
const COLOURS = [
  // name, the gun's hue and how bright it lies, the design's hue and how bright
  { name: 'Dorset steel', alt: [[134, 146, 182], 0.52] },
  { name: 'Black', base: [[70, 73, 84], 1.35], alt: [[120, 124, 142], 0.72] },
  { name: 'White', base: [[205, 212, 226], 0.5], alt: [[84, 94, 120], 1.1] },
  { name: 'Sand', base: [[176, 152, 112], 0.72], alt: [[94, 72, 50], 1.35] },
  { name: 'Crimson', base: [[150, 40, 56], 0.92], alt: [[66, 22, 40], 1.6] },
  { name: 'Forest', base: [[86, 112, 72], 0.88], alt: [[40, 54, 44], 1.6] },
  { name: 'Violet', base: [[112, 84, 160], 0.9], alt: [[178, 156, 222], 0.62] },
];
const cell = (a, b) => {
  let h = Math.imul(a + 91, 374761393) ^ Math.imul(b + 37, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// g: the point on the gun; x, y: its pixel. Round a corner the paint runs on, from the side up over the top.
const DESIGNS = [
  { name: 'Plain' },
  {
    name: 'Stripes',
    mark: ([x, y, z]) => {
      const u = z + (y - x) * 0.9;
      return (((u / 0.062) % 1) + 1) % 1 < 0.36;
    },
  },
  {
    name: 'Digital',
    mark: ([x, y, z]) => {
      const v = y - x,
        a = Math.floor(z / 0.024),
        b = Math.floor(v / 0.013);
      return cell(a >> 1, b >> 1) * 0.6 + cell(a, b) * 0.4 < 0.42;
    },
  },
  {
    name: 'Hex',
    mark: ([x, y, z]) => {
      const s = 0.019,
        q = z / s,
        r = ((y - x) / s) * 1.1547,
        a = [q - Math.round(q / 1.732) * 1.732, r - Math.round(r)],
        b = [q - 0.866 - Math.round((q - 0.866) / 1.732) * 1.732, r - 0.5 - Math.round(r - 0.5)],
        p = a[0] * a[0] + a[1] * a[1] < b[0] * b[0] + b[1] * b[1] ? a : b;
      return Math.max(Math.abs(p[1]), Math.abs(p[0]) * 0.866 + Math.abs(p[1]) * 0.5) > 0.36;
    },
  },
  { name: 'Fade', mark: ([, , z], x, y) => (z - 0.1) / 0.34 > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 },
];
// A skin that moves. Clouds of light drift up the gun through its own colour, thin violet at their edge and near
// white at their heart, and stars catch and go out between them. It is worked out from the point of the gun and the
// step of time alone, ten to the second, so it lies on the metal and holds still on it while the gun moves.
const ease = (t) => t * t * (3 - 2 * t),
  mix = (a, b, t) => a + (b - a) * t;
function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    u = ease(x - i),
    v = ease(y - j),
    h = (a, b, c) => cell(i + a + (k + c) * 57, j + b - (k + c) * 131);
  const f = (c) => mix(mix(h(0, 0, c), h(1, 0, c), u), mix(h(0, 1, c), h(1, 1, c), u), v);
  return mix(f(0), f(1), ease(z - k));
}
const NEBULA = {
  hues: [
    [[44, 44, 118], 1.12],
    [[98, 58, 176], 1],
    [[186, 84, 190], 0.9],
    [[168, 214, 255], 0.62],
  ],
  // Which cloud a point is in, from 1 the thinnest to 3 the heart, 4 a star, or 0 for bare metal; and how far its
  // light lifts the tone.
  at([x, y, z], step) {
    const t = step * 0.13,
      w = noise(x * 15 + t * 0.1, y * 15 - t * 0.08, z * 3 - t * 0.22),
      n =
        noise(x * 23 + w * 1.6, y * 23 + t * 0.07, z * 6.5 - t * 0.5 + w) * 0.78 +
        noise(x * 52 - t * 0.12, y * 52 + 9, z * 17 - t * 0.9) * 0.22;
    const c = Math.floor(z / 0.02),
      d = Math.floor((y - x) / 0.0042) * 31 + Math.floor((x + y) / 0.0042),
      lot = cell(c + 400, d),
      burn = Math.sin(step * (0.18 + lot * 3) + cell(d, c) * 40);
    if (n < 0.56 && lot < 0.022 && burn > 0.3) return [4, burn > 0.8 ? 8 : 4];
    return n < 0.4 ? [0, 0] : n < 0.53 ? [1, 1] : n < 0.7 ? [2, 2] : [3, 3];
  },
};
DESIGNS.push({ name: 'Nebula', live: NEBULA });
// A coat: every stuff's ramp, in eight steps and in halves, plain and as the design has it, and `tone`, which of them
// a pixel of paint takes and how far it is lifted. Outlines and worn edges are left bare.
function skinned(colour, design) {
  const c = COLOURS[colour],
    { mark, live } = DESIGNS[design],
    on = ([h, g]) =>
      STEEL.map((r, k) =>
        k === 0 || k === 1 || k === 4 ? tint(STEEL[k === 4 ? 4 : 1], h, g * (k === 4 ? 1.12 : 1)) : r,
      );
  const steps = [c.base ? on(c.base) : STEEL, ...(live ? live.hues : [c.alt]).map(on)],
    finishes = steps.map((r) => r.map(halves));
  const paint = (k, s) => s > 0 && s < 14 && (k === 0 || k === 1 || k === 4),
    tone = (k, s, g, x, y, step = 0) =>
      !paint(k, s) ? [0, 0] : live ? live.at(g, step) : [mark && mark(g, x, y) ? 1 : 0, 0];
  return {
    steps,
    finishes,
    finish: finishes[0],
    live: !!live,
    paint,
    tone,
    shade: (k, s, g, x, y, step) => {
      const [n, up] = tone(k, s, g, x, y, step);
      return finishes[n][k][up ? Math.min(15, s + up) : s];
    },
  };
}
// What keeps the finish it came with, whatever the gun's colour: every sight with glass in it.
const FACTORY = skinned(0, 0);
if (typeof module !== 'undefined') module.exports = { COLOURS, DESIGNS, skinned, FACTORY };

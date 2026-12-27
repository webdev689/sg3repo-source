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
function skinned(colour, design, foundry = 'Dorset') {
  const steel =
    foundry === 'Crimson'
      ? CLARET_METAL
      : foundry === 'Jovian'
        ? JOVIAN_METAL
        : foundry === 'Saturnian'
          ? SATURNIAN_METAL
          : foundry === 'Ordnance'
            ? ORDNANCE_METAL
            : STEEL;
  const c = COLOURS[colour],
    { mark, live } = DESIGNS[design],
    on = ([h, g]) =>
      steel.map((r, k) =>
        k === 0 || k === 1 || k === 4 ? tint(steel[k === 4 ? 4 : 1], h, g * (k === 4 ? 1.12 : 1)) : r,
      );
  const steps = [c.base ? on(c.base) : steel, ...(live ? live.hues : [c.alt]).map(on)],
    finishes = steps.map((r) => r.map(halves));
  const paint = (k, s) => s > 0 && s < 14 && (k === 0 || k === 1 || k === 4),
    tone = (k, s, g, x, y, step = 0) =>
      !paint(k, s) ? [0, 0] : live ? live.at(g, step) : [mark && mark(g, x, y) ? 1 : 0, 0];
  return {
    optics:
      foundry === 'Crimson'
        ? CLARET_GLASS
        : foundry === 'Jovian'
          ? JOVIAN_GLASS
          : foundry === 'Saturnian'
            ? SATURNIAN_GLASS
            : null,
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

// The ordnance weapons' metal, the Flamethrower's and the Lobber's own: amber where Dorset has violet, dark glass on a
// gauge, and brass.
const ORDNANCE_METAL = [
  ...STEEL.slice(0, 3),
  row('1c1008 40250b 70430f a16718 d08b28 efb24c fbd37e fff0b8'),
  ...STEEL.slice(4, 6),
  row('0b0a10 1d1719 382a28 5a4238 82614c a98462 cfae88 f1dcba'),
  row('2a2418 5a4f38 857a58 a89d78 c6bb94 dbd1ad ebe4c8 fbf7e4'),
  row('1c1210 3f281b 6e4627 9a6a35 c39447 e0bb62 f3da90 fff3c6'),
  row('0a2329 124049 1d6a74 2fa0a8 49cfd6 7ff0f0 c9f4f3 ffffff'),
  row('060d12 0a161b 10222a 183038 21414a 2f5a62 4b7f86 8fb9bc'),
];
const FOUNDERS = {
  Saturnian: ['furrow', 'thresher', 'solstice', 'sickle', 'equinox'],
  Dorset: ['m16', 'barrage', 'longwatch', 'breacher', 'marshal'],
  Crimson: ['claret', 'sanguine', 'rouge', 'insurgent', 'carmine'],
  Jovian: ['horizon', 'firmament', 'warden', 'oracle', 'undertow'],
  Ordnance: ['gatling', 'flamethrower', 'lobber'],
};
const maker = (id) => Object.keys(FOUNDERS).find((s) => FOUNDERS[s].includes(id)) || 'Dorset';
const CLARET_COPPER = row('160e11 391a1c 6d3027 9e4c36 c96c48 e99669 fdbd87 ffe1ba');
// Claret has a blued shell with small copper inlays. The light bars use Crimson's trim.
const CLARET_METAL = STEEL.map(
  (r, i) =>
    ({
      0: row('070b10 171d25 2d363f 434e59 65717a 89959b b8c1c2 e6edeb'),
      1: row('06080e 10141a 1b232c 2b353e 434f5b 64717c 98a6b0 dbe0e4'),
      3: row('230d16 43121c 641622 96222c c6393d ff554a ffa290 ffe9dc'),
      4: row('05060a 0a1018 131923 1d2631 2c3741 435055 7c8786 adbbc3'),
      8: CLARET_COPPER,
      9: row('490814 9d0a13 d51b22 fc3424 ff6751 ffb694 fff1cd fffffa'),
    })[i] || r,
);

// Fixed graphite, silver and ruby optics. This palette is independent of the
// moving paint on the receiver and is shared by ready, sighted and vent views.
const CLARET_GLASS = (() => {
  const tones = CLARET_METAL.map(halves);
  tones[5] = halves(row('120d16 23101e 5e2133 842943 ae4954 db756b ffa47d fff6ed'));
  tones[6] = halves(row('510614 8f0a1b ba0e20 ee1022 ff2f2f ff634a ffb482 fff5d5'));
  return { shade: (k, s) => tones[k][s] };
})();

// Basalt receiver, cool slate shroud, ceramic reservoir, cobalt controls.
const JOVIAN_METAL = STEEL.map(
  (r, i) =>
    ({
      0: row('090b13 1b1e2b 303345 46495d 626679 87899c b3b6c6 e8eafa'),
      1: row('060711 101321 1a1d2b 282c3d 3d4358 606982 939fb6 d8def0'),
      3: row('070d32 0b186c 142cad 1e3feb 355dff 587fff 89b9ff e1f7ff'),
      4: row('04060c 090c14 111521 1b2030 282e41 464d62 727d94 aeb7cb'),
      5: row('060e20 092040 0d375a 18527b 2686ab 51bed5 a0eef2 eaffff'),
      6: row('510617 890319 c0141e ee1925 ff3834 ff654a ffa480 fff4c8'),
      8: row('171c29 475160 818d9e b1bec8 cad7da dce5e4 eff4f1 fffffa'),
      9: row('301800 6f3407 a55d0d e18a16 ffb628 ffd856 fceba3 fffbda'),
    })[i] || r,
);
const JOVIAN_GLASS = (() => {
  const tones = JOVIAN_METAL.map(halves);
  return { shade: (k, s) => tones[k][s] };
})();

// Saturnian carbon covers, pewter frame and recessed jade charge strips.
const SATURNIAN_METAL = STEEL.map(
  (r, i) =>
    ({
      0: row('06090c 15191e 272e34 414a51 65737a 92a0a3 c0cccb f5f6e8'),
      1: row('06090b 0e1419 1b232a 2b373e 435357 677b7b 99b1ac d8e2d8'),
      3: row('021712 063428 065638 008650 09c472 32ef91 89ffc4 e1fff2'),
      4: row('06080a 101517 171f23 22292c 303d41 485759 71817e a6b1a8'),
      5: row('061413 0c2527 123e3b 236459 468a77 7dba9e abddbf f4fff9'),
      9: row('032a1f 075338 029754 02ce68 36f7a0 7cffc7 ccffe4 ffffff'),
    })[i] || r,
);
const SATURNIAN_GLASS = (() => {
  const tones = SATURNIAN_METAL.map(halves);
  return { shade: (k, s) => tones[k][s] };
})();

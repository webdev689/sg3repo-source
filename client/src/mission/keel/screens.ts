// The Keel's console screens, as ChatGPT drew them inside `displays` in The Hollow Orbit's `assets/keel.js`: the ship
// schematic, the star chart, the system monitor, the crew's suit projection and the cargo grid, in the displays'
// palette.
import type { Console, Pen } from './displays.ts';

export const deep = 0x091215,
  bg = 0x0e191c,
  field = 0x142528,
  grid = 0x1b3335,
  dim = 0x284346,
  muted = 0x436265,
  blue = 0x638483,
  cyan = 0x86aca5,
  ice = 0xb8cdc1,
  white = 0xe1e6d6,
  sun = 0xe6b46f,
  amber = 0xb57e4a,
  gold = 0x8d613e,
  brown = 0x463725;
const TAU = Math.PI * 2,
  clamp = (x: number) => Math.max(0, Math.min(1, x));

/** The ship's schematic, its three modules' witness marks lit by their tiers, and its name. */
export function screenShip(
  { rect, box, path, line, poly, text, brackets, bar, mesh, disc, ellipse }: Pen,
  { bridge, drives, bays, name }: Console,
): void {
  rect(0, 0, 256, 128, deep);
  mesh(4, 18, 248, 89, 10);
  for (let j = 0; j < 48; j++) rect(9 + j * 5, 102, 1, j % 4 === 0 ? 5 : 2, j % 4 === 0 ? blue : dim);
  for (let y = 22; y < 103; y += 5) {
    rect(5, y, 3, 1, muted);
    rect(248, y, 3, 1, muted);
  }
  brackets(4, 18, 248, 90, blue, 6);
  line(11, 67, 244, 67, muted, 2);
  // The broad pressure hull, docking collar and drive manifold.
  poly([21, 53, 28, 44, 121, 44, 128, 48, 128, 82, 112, 86, 95, 91, 29, 91, 21, 82], field, ice);
  poly([25, 55, 31, 48, 119, 48, 119, 53, 27, 57], dim, blue);
  poly([24, 79, 39, 81, 103, 81, 91, 88, 32, 88], dim, blue);
  for (const x of [31, 42, 63, 82, 101, 117]) path([x, 45, x + 2, 53, x + 2, 80, Math.min(x, 99), 89], muted);
  rect(110, 45, 6, 38, muted);
  rect(107, 45, 1, 39, cyan);
  rect(23, 54, 4, 26, muted);
  rect(23, 61, 4, 1, ice);
  rect(23, 73, 4, 1, ice);
  box(27, 64, 92, 5, deep, muted);
  for (let i = 0; i < 28; i++) rect(29 + i * 3, 66, 2, 1, i % 5 ? cyan : blue);
  box(34, 71, 62, 8, grid, blue);
  rect(39, 74, 26, 1, blue);
  rect(39, 76, 34, 1, muted);
  for (let i = 0; i < 10; i++) rect(92 - i * 2, 73, 1, 4, blue);
  for (let i = 0; i < 3; i++) line(78 + i * 3, 56, 76 + i * 3, 61, cyan);
  for (let i = 0; i < 3; i++) rect(94 + i * 3, 56, 2, 1, cyan);
  rect(37, 42, 62, 2, blue);
  rect(74, 40, 13, 2, cyan);
  for (const x of [121, 125, 129]) box(x, 47, 3, 36, grid, blue);
  box(132, 50, 36, 31, dim, cyan);
  for (let i = 0; i < 5; i++) rect(135 + i * 7, 51, 1, 29, muted);
  box(135, 57, 30, 18, grid, blue);
  box(138, 60, 24, 11, field, muted);
  bar(141, 64, 7, 7, cyan, 2, 2);
  poly([135, 48, 140, 41, 156, 41, 162, 46, 162, 49, 135, 49], dim, cyan);
  box(139, 35, 22, 6, field, ice);
  bar(141, 37, 6, 6, cyan, 2, 2);
  poly([143, 34, 150, 26, 158, 26, 159, 34], dim, cyan);
  rect(151, 24, 8, 2, blue);
  rect(163, 28, 1, 21, blue);
  box(144, 81, 14, 5, field, cyan);
  box(146, 86, 10, 3, field, blue);
  box(168, 54, 25, 23, deep, muted);
  for (let i = 0; i < 5; i++) rect(168, 56 + i * 4, 23, 2, i % 2 ? dim : blue);
  for (let i = 0; i < 4; i++) box(169 + i * 6, 51, 3, 29, grid, muted);
  poly([191, 48, 198, 43, 225, 43, 231, 51, 231, 79, 226, 87, 197, 87, 191, 83], dim, ice);
  for (const y of [44, 76]) poly([186, y + 5, 193, y, 207, y, 207, y + 9, 192, y + 9], field, cyan);
  box(190, 54, 21, 21, grid, blue);
  for (let j = 0; j < 6; j++) line(193 + j * 2, 58, 196 + j * 2, 70, muted);
  rect(216, 43, 5, 44, blue);
  rect(223, 43, 1, 44, ice);
  rect(228, 48, 1, 34, blue);
  for (const y of [53, 68]) {
    box(231, y, 6, 11, grid, cyan);
    rect(237, y + 1, 2, 9, ice);
    rect(233, y + 1, 1, 9, muted);
  }
  for (let i = 0; i < 2; i++) {
    const x = 97 + i * 21;
    box(x, 83, 20, 10, dim, cyan);
    box(x + 3, 86, 14, 6, grid, blue);
    rect(x + 7, 88, 6, 1, blue);
    rect(x + 1, 83, 2, 10, ice);
  }
  // Three witness marks follow the actual physical sockets.
  for (const [x, y, a, b, tier] of [
    [151, 39, 118, 18, bridge],
    [113, 88, 74, 112, bays],
    [212, 60, 229, 26, drives],
  ] as const) {
    const dy = b < y ? -1 : 1,
      dx = a < x ? -1 : 1;
    path([x, y, x + dx * 7, y + dy * 7, a - dx * 8, b, a, b], tier ? sun : muted);
    disc(x, y, 3, deep);
    ellipse(x, y, 3, 3, tier ? sun : muted);
    rect(x, y, 1, 1, ice);
    for (let i = 0; i < 2; i++) line(a + dx * 4 + 3 * i, b - 2, a + dx * 4 + 3 * i, b + 2, i <= tier ? sun : dim);
  }
  text(name, 12, 9, ice);
  for (let j = 0; j < 52; j++) rect(12 + j * 2, 119, 1, 1 + Number(j % 5 === 0), j % 5 === 0 ? blue : dim);
  for (let j = 0; j < 19; j++) rect(165 + j * 4, 110, 1 + (j % 2), 2 + ((j * 5) % 8), midColor(j));
  function midColor(j: number) {
    return j % 6 ? muted : blue;
  }
}

/** The chart: a spiral of dust and stars, the lanes between the plotted systems, and the route's course lit. */
export function screenMap(
  { rect, px, line, path, star, disc, ellipse, random }: Pen,
  { route, fractal }: Console,
): void {
  const shades = [
    0x081114, 0x0a1619, 0x0e1c20, 0x112327, 0x172f33, 0x203e41, 0x2f4f50, 0x3d6161, 0x517371, 0x6f8b84, 0x97a798,
    0xc2c1a3, 0xf2ddaf,
  ];
  const put = (x: number, y: number, n: number) => px(x, y, shades[Math.min(12, Math.max(0, n | 0))]!);
  const field = new Float32Array(432 * 192);
  const ct = Math.cos(-0.23),
    st = Math.sin(-0.23);
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 432; x++) {
      const dx = x - 203,
        dy = y - 99,
        u = (dx * ct + dy * st) / 176,
        v = (-dx * st + dy * ct) / 61;
      const radius = Math.sqrt(u * u + v * v),
        theta = Math.atan2(v, u);
      const cloud = fractal(x * 0.017, y * 0.03, 4);
      let bands = Math.cos(3 * theta - 8.7 * Math.sqrt(radius) + cloud * 1.4);
      bands = Math.pow(clamp(0.5 + bands * 0.5), 1.6);
      const g = clamp(1 - radius * 0.83 + 0.18 * cloud);
      const wisps = fractal(x * 0.091, y * 0.15, 4);
      let val = 0.52 + 0.42 * cloud + g * (1.5 + bands * 4.8 + wisps * 1.3) + 6.8 * Math.exp(-radius * 9);
      if ((x + 12) % 32 === 0 || (y + 16) % 32 === 0) val += 1.1;
      field[y * 432 + x] = val;
      put(x, y, val + random() * 0.74);
    }
  for (let k = 0; k < 7700; k++) {
    const r = random() ** 1.1,
      a = (TAU * (k % 3)) / 3 + 2.9 * Math.sqrt(r) + (random() - 0.5) * 1.18;
    const u = Math.cos(a) * 180 * r,
      v = Math.sin(a) * 62 * r;
    const x = Math.round(203 + u * ct - v * st + random() * 22 - 11),
      y = Math.round(99 + u * st + v * ct + random() * 13 - 6);
    put(x, y, (field[y * 432 + x] || 1) + random() ** 2 * 4);
  }
  for (let i = 0; i < 800; i++) {
    const x = 3 + random() * 426,
      y = 3 + random() * 186,
      f = random();
    if (f > 0.976) star(x, y, 1, 0xb4c7bd, 0x5a7d7d);
    else put(x, y, 2 + f * 6);
  }
  for (const r of [55, 108, 169, 219]) ellipse(203, 99, r, r * 0.38, 0x658889, 0.03, TAU, 5, -0.23);
  for (let x = 19; x < 425; x += 8) for (const y of [8, 183]) rect(x, y, 1, x % 32 === 19 ? 4 : 1, muted);
  for (const x of [10, 420]) for (let y = 16; y < 180; y += 8) rect(x, y, y % 32 === 16 ? 4 : 1, 1, muted);
  // prettier-ignore
  const points = [[39,115],[89,128],[135,100],[162,58],[232,80],[270,65],[324,37],[389,52],[347,102],[287,119],
    [230,141],[146,148],[96,57],[78,74],[368,133],[197,115],[273,30],[166,29]] as const;
  // prettier-ignore
  const lanes = [[0,1],[0,13],[13,12],[12,3],[3,17],[1,2],[2,3],[3,4],[2,15],[4,15],[15,10],[15,11],[11,10],[4,5],
    [5,6],[5,9],[6,16],[6,7],[6,8],[7,8],[8,9],[9,10],[8,14]] as const;
  for (const [i, j] of lanes) {
    const [x0, y0] = points[i],
      [x1, y1] = points[j];
    line(x0, y0, x1, y1, 0x87a8a2, 2);
  }
  const course = [
    [1, 2, 3, 4],
    [4, 5, 6],
    [4, 15, 10, 9, 8],
  ][route] || [4];
  path(
    course.flatMap((i) => points[i]!),
    sun,
  );
  for (let j = 0; j < points.length; j++) {
    const [x, y] = points[j]!,
      hot = course.includes(j),
      sel = course.at(-1) === j;
    disc(x, y, 3, deep);
    star(x, y, 2, white, hot ? sun : ice);
    if (sel) {
      ellipse(x, y, 10, 10, sun);
      ellipse(x, y, 14, 14, amber, 0.1, TAU, 3);
      for (const i of [-1, 1]) {
        line(x + 8 * i, y, x + 19 * i, y, sun);
        line(x, y + 8 * i, x, y + 19 * i, sun);
      }
      ellipse(x, y, 4, 4, white);
    } else if (hot) ellipse(x, y, 5, 5, sun);
  }
}

/** The system monitor: the capacity dial, two signal traces and three loads. */
export function screenData({ line, text, header, mesh, ellipse, brackets, bar, random }: Pen): void {
  header('SYSTEM MONITOR', 'LINK 01');
  mesh(4, 18, 100, 105, 10);
  brackets(4, 18, 100, 105, blue);
  for (let i = 0; i < 48; i++) {
    const t = TAU * (i / 62 + 0.375),
      a = Math.cos(t),
      b = Math.sin(t),
      r = i % 6 === 0 ? 31 : 34;
    line(54 + a * r, 68 + b * r, 54 + a * 40, 68 + b * 40, i < 40 ? cyan : dim);
    line(54 + a * 37 - b, 68 + b * 37 + a, 54 + a * 40 - b, 68 + b * 40 + a, i < 40 ? blue : dim);
  }
  ellipse(54, 68, 29, 29, muted, TAU * 0.375, TAU * 1.125);
  ellipse(54, 68, 31, 31, sun, TAU * 0.96, TAU * 1.09);
  text('84%', 40, 61, ice, 2);
  text('CAPACITY', 34, 80, blue);
  for (let i = -1; i < 2; i++) bar(26, 105 + i * 3, 14, 12 - i, i ? blue : ice, 3, 2);
  for (let r = 0; r < 2; r++) {
    const y = 19 + r * 39,
      c = r ? sun : cyan;
    mesh(108, y, 144, 37, 8);
    text(r ? 'B-02' : 'A-01', 111, y + 3, c);
    let old = y + 20;
    for (let i = 0; i < 141; i++) {
      const v =
        y +
        20 +
        Math.round(
          r
            ? Math.sin(i * 0.23) * 5 + Math.cos(i * 0.056) * 4 + random() * 2
            : Math.sin(i * 0.4) * 3 + Math.sin(i * 0.77) * 2 + (i % 37 === 18 ? -13 : i % 37 === 20 ? 9 : 0),
        );
      line(110 + i, old, 110 + i, v, c);
      old = v;
    }
    line(108, y + 36, 251, y + 36, muted);
  }
  for (let j = 0; j < 3; j++) {
    const y = 99 + j * 9;
    text('0' + (j + 1), 109, y, blue);
    bar(124, y, 26, [18, 22, 12][j]!, j === 2 ? sun : cyan, 3, 5);
    text(['69%', '85%', '46%'][j]!, 235, y, ice);
  }
}

/** The cargo grid: a freight case in three planes and the hold's twenty bays. */
export function screenCargo({ rect, line, path, text, header, mesh, poly, box, brackets, bar }: Pen): void {
  header('CARGO GRID', 'BAY INDEX');
  mesh(4, 18, 106, 105, 10);
  brackets(4, 18, 106, 105, blue);
  // Freight case built from three reading planes and edge braces.
  poly([17, 48, 62, 34, 96, 50, 51, 65], blue, ice);
  poly([17, 48, 51, 65, 51, 97, 17, 80], dim, ice);
  poly([51, 65, 96, 50, 96, 82, 51, 97], grid, ice);
  for (let i = 0; i < 3; i++) {
    const x = 21 + i * 10,
      y = 50 + i * 5;
    poly([x, y, x + 44, y - 14, x + 47, y - 13, x + 3, y + 1], muted, cyan);
    poly([x, y, x + 3, y + 1, x + 3, y + 33, x, y + 31], muted, cyan);
  }
  for (let i = 0; i < 2; i++) {
    const x = 55 + i * 33,
      y = 64 - i * 11;
    poly([x, y, x + 4, y - 1, x + 4, y + 30, x, y + 32], blue, ice);
  }
  poly([62, 68, 85, 60, 85, 77, 62, 85], dim, blue);
  path([64, 69, 75, 73, 83, 63], blue);
  path([64, 82, 73, 72, 83, 75], blue);
  path([68, 65, 68, 72, 78, 69, 78, 62], sun);
  rect(71, 66, 5, 3, sun);
  text('HOLD', 17, 24, blue);
  text('01', 73, 24, sun);
  bar(17, 105, 20, 14, blue);
  text('14 / 20', 39, 114, ice);
  for (let i = 0; i < 20; i++) {
    const x = 115 + (i % 5) * 28,
      y = 19 + Math.floor(i / 5) * 26;
    const occupied = ![4, 9, 12, 16, 17, 19].includes(i);
    box(x, y, 25, 24, occupied ? field : bg, occupied ? muted : grid);
    if (!occupied) {
      line(x + 5, y + 11, x + 19, y + 11, dim);
      line(x + 12, y + 5, x + 12, y + 18, dim);
      continue;
    }
    const c = i === 0 ? sun : cyan;
    if (i === 0) {
      rect(x + 1, y + 1, 23, 22, brown);
      brackets(x, y, 25, 24, sun, 4);
    }
    if (i % 5 === 3) {
      box(x + 4, y + 5, 17, 14, grid, blue);
      rect(x + 11, y + 7, 3, 9, ice);
      rect(x + 8, y + 10, 9, 3, ice);
    } else if (i % 3 === 1) {
      box(x + 8, y + 4, 9, 16, dim, c);
      rect(x + 10, y + 2, 5, 2, c);
      rect(x + 8, y + 10, 9, 3, blue);
      rect(x + 10, y + 6, 1, 10, ice);
    } else {
      box(x + 4, y + 5, 17, 14, grid, c);
      rect(x + 7, y + 6, 2, 12, c);
      rect(x + 16, y + 6, 2, 12, c);
      rect(x + 4, y + 10, 16, 2, c);
      rect(x + 11, y + 11, 3, 3, amber);
    }
  }
}

/** The crew member's suit in two elevations, the helmet's profile, the utility pack, and a quiet biometric trace.
 *  Its suit and rank change the drawing; nothing on the glass is text. */
export function screenCrew(
  { rect, px, line, path, disc, poly, box, ellipse, random }: Pen,
  { index, active, setup }: Console,
): void {
  const suit = setup.suit ?? [0, 2, 1, 0][index],
    rank = setup.rank ?? 0;
  const accent = active[index] ? sun : blue;
  const [ink, lo, mid, hi, rim] = [0x101d20, 0x1f393a, 0x406160, 0x72968c, 0xc7d4bd] as const;
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < 432; x++) {
      const n = (x - 208) / 295,
        m = (y - 99) / 165,
        v = 1.2 - n * n - m * m + random() * 0.29;
      px(x, y, v < 0.21 ? 0x091316 : v < 0.64 ? 0x0c191b : v < 0.91 ? 0x102023 : 0x122427);
    }
  }
  for (let x = 8; x < 432; x += 16)
    for (let y = 8; y < 192; y += 16) {
      px(x, y, mid);
      if (!((x - 8) % 64)) {
        px(x + 1, y, lo);
        px(x - 1, y, lo);
      }
    }
  for (const y of [18, 44, 84, 125, 171]) line(15, y, 416, y, 0x335053, 3);
  for (let i = 0; i < 41; i++) {
    const y = 15 + i * 4;
    rect(111, y, i % 5 ? 3 : 8, 1, i % 5 ? mid : hi);
    rect(320 - (i % 5 ? 3 : 8), y, i % 5 ? 3 : 8, 1, i % 5 ? mid : hi);
  }
  // Two elevations of the same suit on a common scale.
  function figure(cx: number, back: boolean) {
    line(cx, 5, cx, 187, hi, 3);
    ellipse(cx, 172, 36, 5, mid);
    const X = (v: readonly number[], s: number) => v.map((a, i) => (i % 2 ? a : cx + a * s));
    const half = (s: number) => {
      const p = (a: readonly number[], c: number = lo, d: number = hi) => poly(X(a, s), c, d),
        l = (a: readonly number[], c: number = mid) => path(X(a, s), c);
      const b = (x: number, y: number, w: number, h: number, c: number) =>
        rect(s > 0 ? cx + x : cx - x - w + 1, y, w, h, c);
      p([0, 35, 8, 32, 23, 39, 25, 52, 18, 58, 15, 77, 17, 90, 8, 99, 0, 95], lo, rim);
      // Boot, shin guard, knee, thigh, seam binding.
      p([7, 157, 17, 156, 18, 164, 24, 168, 24, 172, 8, 172, 5, 168], ink, rim);
      l([7, 167, 10, 169, 23, 169], hi);
      p([5, 126, 18, 124, 19, 138, 16, 159, 7, 159, 5, 145], lo, rim);
      p([9, 132, 17, 130, 15, 152, 9, 155], back ? ink : mid, hi);
      l([11, 134, 11, 149, 14, 146]);
      b(6, 156, 11, 2, hi);
      p([2, 86, 15, 85, 20, 95, 18, 117, 15, 124, 6, 124, 2, 108], lo, rim);
      p([6, 117, 16, 116, 18, 125, 14, 130, 7, 129, 5, 122], back ? ink : mid, hi);
      l([8, 120, 15, 119, 15, 125, 9, 126], back ? mid : rim);
      for (let i = 0; i < 3; i++) l([6, 111 + i * 2, 13, 113 + i * 2, 17, 111 + i * 2], mid);
      p([16, 92, 21, 94, 20, 109, 15, 110, 14, 95], ink, hi);
      b(15, 97, 5, 2, mid);
      b(8, 89, 3, 19, mid);
      // Sleeves, wrist closures and gloves.
      p([19, 40, 27, 40, 30, 52, 33, 69, 27, 72, 23, 64, 20, 55], lo, rim);
      p([19, 39, 25, 38, 30, 44, 30, 51, 22, 55, 20, 51], suit === 0 ? lo : mid, hi);
      l([22, 42, 26, 42, 28, 48, 23, 50], hi);
      for (let j = 0; j < 4; j++) l([25, 56 + j * 3, 31, 54 + j * 3]);
      p([26, 69, 32, 65, 36, 73, 41, 88, 34, 92, 29, 83], lo, rim);
      p([29, 72, 34, 70, 39, 84, 34, 86], mid, hi);
      l([34, 88, 40, 86], accent);
      p([35, 91, 41, 89, 45, 98, 43, 104, 40, 105, 37, 100, 35, 100, 34, 98], ink, hi);
      l([37, 94, 41, 99, 41, 103]);
      l([40, 94, 43, 99]);
      // Shoulders, thermal collar, webbing and load belt.
      p([0, 31, 9, 31, 15, 38, 6, 42, 0, 42], ink, hi);
      p([2, 44, 12, 41, 17, 45, 14, 61, 2, 62], suit === 0 ? lo : mid, hi);
      for (let k = 0; k < 3; k++) l([4, 64 + k * 4, 14, 62 + k * 4, 13, 65 + k * 4]);
      l([13, 37, 18, 43, 13, 69, 11, 81], rim);
      l([10, 39, 15, 42, 11, 64, 9, 76], mid);
      p([0, 79, 16, 77, 16, 85, 0, 87], ink, hi);
      b(5, 79, 7, 6, mid);
      b(2, 82, 14, 1, hi);
      if (rank > 0 || suit === 2) {
        b(12, 76, 7, 13, ink);
        b(12, 76, 7, 2, accent);
        b(15, 81, 2, 6, hi);
      }
      if (suit === 1) {
        l([5, 47, 12, 45, 11, 52, 4, 53, 5, 47], rim);
        b(6, 49, 4, 1, accent);
      }
      if (suit === 2) {
        l([3, 48, 11, 48, 8, 59, 3, 59], accent);
        l([5, 137, 18, 134], rim);
      }
      if (back) {
        p([1, 39, 12, 40, 14, 46, 12, 72, 0, 73], ink, rim);
        b(2, 45, 9, 19, lo);
        for (let i = 0; i < 5; i++) b(3, 47 + 3 * i, 7, 1, hi);
      }
    };
    for (const s of [-1, 1]) half(s);
    box(cx - 2, 80, 5, 6, ink, rim);
    const hood = [-9, 21, -6, 15, 1, 13, 7, 15, 10, 22, 9, 31, 4, 35, -5, 35, -9, 29, -9, 21];
    poly(X(hood, 1), mid, rim);
    if (back) {
      box(cx - 6, 20, 14, 10, lo, hi);
      rect(cx - 3, 24, 6, 2, rim);
    } else {
      poly(X([-8, 21, 7, 21, 9, 25, 5, 30, -5, 30, -8, 26, -8, 21], 1), ink, rim);
      rect(cx - 5, 23, 8, 1, hi);
      rect(cx - 5, 31, 11, 2, lo);
    }
    for (const s of [-1, 1]) box(cx + s * 10 - 1, 23, 3, 7, ink, hi);
  }
  figure(165, false);
  figure(267, true);
  // Profile of the sealed helmet, with its comms ring, liner and visor.
  ellipse(57, 78, 42, 42, mid, 0, TAU, 3);
  ellipse(57, 78, 39, 39, hi, 0.33, 2.35);
  poly(
    [26, 71, 30, 54, 42, 44, 62, 43, 75, 49, 85, 62, 85, 70, 80, 77, 84, 93, 75, 101, 49, 103, 37, 97, 30, 86, 26, 71],
    lo,
    rim,
  );
  poly([42, 53, 51, 47, 65, 48, 78, 57, 81, 62, 57, 63, 49, 68, 32, 66], mid, hi);
  poly([54, 67, 82, 64, 88, 69, 81, 82, 65, 86, 54, 78, 54, 67], ink, rim);
  path([58, 70, 78, 68, 82, 70], hi);
  line(60, 72, 68, 71, mid);
  for (const r of [14, 10, 5]) ellipse(42, 77, r, r, r === 10 ? accent : hi);
  path([37, 77, 42, 71, 47, 77, 42, 83, 37, 77], hi);
  path([55, 87, 71, 90, 73, 85, 80, 84, 82, 93, 68, 97, 52, 95, 49, 90], hi);
  for (let i = 0; i < 5; i++) line(55 + 3 * i, 92, 56 + 3 * i, 95, mid);
  path([28, 64, 23, 63, 23, 81, 27, 84, 30, 95, 35, 98], rim);
  path([78, 55, 97, 38, 119, 38, 149, 48], accent, 2);
  // Isometric utility pack. Harness level changes its installed cells.
  const q = [339, 53, 368, 44, 400, 52, 402, 112, 372, 123, 341, 114, 339, 53];
  poly(q, ink, rim);
  poly([339, 53, 368, 44, 400, 52, 371, 62, 339, 53], mid, hi);
  poly([371, 62, 400, 52, 402, 112, 372, 123, 371, 62], lo, hi);
  path([345, 60, 365, 66, 367, 115, 345, 110, 345, 60], hi);
  for (let i = 0; i < 7; i++) line(348, 69 + 3 * i, 362, 73 + 3 * i, hi);
  for (let i = 0; i < 3; i++) {
    const x = 376 + i * 8,
      y = 66 - i * 3;
    poly([x, y, x + 5, y - 2, x + 6, y + 38, x + 1, y + 40, x, y], i <= rank ? mid : ink, i <= rank ? rim : hi);
    if (i <= rank) line(x + 1, y + 2, x + 5, y + 1, accent);
  }
  line(348, 96, 364, 100, accent);
  path([344, 89, 324, 93, 307, 75, 280, 66], accent, 2);
  for (const [x, y] of [
    [149, 48],
    [280, 66],
  ] as const) {
    disc(x, y, 2, accent);
    ellipse(x, y, 5, 5, accent);
  }
  // Quiet biometric trace. No switches, menus or legends on the glass.
  const beat: Readonly<Record<number, number>> = { 7: -4, 9: 5, 10: -13, 11: 6, 12: 3, 17: -3, 18: -4, 19: -3 };
  for (const start of [17, 335]) {
    let y = 148;
    for (let x = 0; x < 80; x++) {
      const t = (x + index * 4) % 31;
      let v = 148 + Math.round(Math.sin(x * 0.48) * 1.4);
      if (active[index]) v += beat[t] || 0;
      line(start + x - 1, y, start + x, v, x > 54 ? hi : mid);
      y = v;
    }
  }
}

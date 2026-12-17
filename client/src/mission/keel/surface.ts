// One procedural surface of ChatGPT's pixel library (`surface` inside `makeMaterials` in The Hollow Orbit's
// `assets/keel.js`): its structure, its wear and its finish, painted from the seeded streams of its key.
import { cap, rgb, wrapMap } from './ink.ts';
import type { Tile } from './pixels.ts';

/** What a surface is painted from: the ship's colours, whether it is the outside, its age (0 to 1), a seeded stream
 *  for any key, and the tiles it is kept among. */
export interface Shop {
  colors: Readonly<Record<string, string>>;
  exterior: boolean;
  age: number;
  rng: (key: string) => () => number;
  tiles: Record<string, Tile>;
}

/** A colour by its step in the surface's palette, or itself. */
type Shade = number | readonly number[];

/** Paints the surface `key` into `shop.tiles`. */
export function surface(key: string, { colors, exterior, age, rng, tiles }: Shop): void {
  const paint = /^(paint|stripe|amber|hazard|caution|wall|service|ceiling|hull|seam|band|floor|mark|ivory)/.test(key);
  const soft = ['rubber', 'seat', 'coal'].includes(key),
    glass = key === 'glass' || key === 'darkGlass';
  const brass = ['brass', 'copper', 'trim'].includes(key);
  const panel = key === 'wall' || key === 'floor' || key === 'ceiling';
  const band = key === 'hazard' || key === 'caution',
    keys = key === 'keys';
  const micro = [
    'plate',
    'plateEdge',
    'hull',
    'hullA',
    'hullB',
    'hullC',
    'band',
    'paint',
    'paintDark',
    'paintLight',
  ].includes(key);
  const count = panel || micro ? 2 : 1;
  const size = panel ? 128 : band || keys ? 32 : 64,
    n = count * size;
  const meters = (n / 64) * (exterior ? 0.95 : 1);
  const N = n * n,
    R = rng(key + '/assembly'),
    wearR = rng(key + '/wear'),
    grain = rng(key + '/finish');
  const col = rgb(colors[key]!),
    pick = (h: number) => Math.floor(R() * h),
    wr = (h: number) => Math.floor(wearR() * h);
  const metal = glass || soft ? 2 : brass ? 219 : paint ? 26 : keys || key === 'circuit' ? 36 : 153;
  const rough = glass ? 64 : soft ? 211 : brass ? 123 : paint ? 158 : keys ? 133 : 145;
  const color = new Uint8ClampedArray(4 * N),
    heights = new Int16Array(N),
    surfaceM = new Uint8ClampedArray(N),
    surfaceR = new Uint8ClampedArray(N);
  const output = new Uint8ClampedArray(4 * N),
    normal = new Uint8ClampedArray(4 * N),
    emission = new Uint8ClampedArray(4 * N);
  const pal = [0.18, 0.32, 0.48, 0.65, 0.79, 0.91, 1, 1.1, 1.23, 1.43, 1.64].map((f) =>
    col.map((v, j) => cap(v * f + (f > 1 ? (f - 1) * 29 : 0) * (j === 2 ? 0.86 : 1))),
  );
  const voidColor = [12, 21, 30],
    gold = exterior ? [203, 150, 72] : [166, 127, 69],
    white = [208, 213, 197],
    brassColor = [166, 117, 66];
  const lcd = [
    [95, 214, 222],
    [241, 173, 76],
    [180, 221, 234],
    [110, 165, 185],
  ];
  let ox = 0,
    oy = 0;
  function fill(x: number, y: number, w: number, h: number, s: Shade = 6, d = 0, mt = metal, rg = rough, em = 0) {
    const c = typeof s === 'number' ? pal[s]! : s;
    const x0 = Math.max(0, x | 0),
      y0 = Math.max(0, y | 0),
      x1 = Math.min(size, (x + w) | 0),
      y1 = Math.min(size, (y + h) | 0);
    for (let j = y0; j < y1; j++)
      for (let i = x0, u = (j + oy) * n + x0 + ox; i < x1; i++, u++) {
        const o = u * 4;
        color[o] = c[0]!;
        color[o + 1] = c[1]!;
        color[o + 2] = c[2]!;
        color[o + 3] = 255;
        heights[u] = d;
        surfaceR[u] = rg;
        surfaceM[u] = mt;
        if (!em && emission[o + 3]) emission.fill(0, o, o + 4);
        if (em) {
          for (let k = 0; k < 3; k++) emission[o + k] = c[k]! * em;
          emission[o + 3] = 255;
        }
      }
  }
  function lip(x: number, y: number, w: number, h: number, a = 8, b = 2, d = 2) {
    fill(x, y, w - 1, 1, a, d);
    fill(x, y + 1, 1, h - 2, a, d);
    fill(x + w - 1, y, 1, h, b, d);
    fill(x, y + h - 1, w - 1, 1, b, d);
  }
  function socket(x: number, y: number, w: number, h: number, f = 5) {
    fill(x, y, w, h, 2, -5);
    lip(x, y, w, h, 2, 8, -4);
    fill(x + 2, y + 2, w - 4, h - 4, f, -1);
    lip(x + 2, y + 2, w - 4, h - 4, 7, 3, -1);
  }
  function stud(x: number, y: number, lit = false) {
    fill(x - 1, y - 2, 3, 5, 2, -4);
    fill(x - 2, y - 1, 5, 3, 2, -4);
    fill(x - 1, y - 1, 3, 3, lit ? 9 : 7, 2, 189, 118);
    fill(x - 1, y + 1, 3, 1, 4, 2, 188, 148);
    fill(x, y - 1, 1, 2, 2, -2);
    fill(x - 1, y - 1, 1, 1, 9, 2, 192, 132);
  }
  function vent(x: number, y: number, w: number, rows: number) {
    fill(x - 1, y - 1, w + 2, 4 * rows + 1, 2, -5);
    for (let i = 0; i < rows; i++) {
      const t = y + 4 * i;
      fill(x, t, w, 2, 0, -6);
      fill(x + 1, t + 2, w - 2, 1, 7, 2);
      fill(x, t + 3, w, 1, 4, 0);
    }
  }
  function code(x: number, y: number, num = 14) {
    fill(x, y, num + 2, 5, 4, -1);
    for (let i = 1; i < num; i += 2) fill(x + i, y + 1, pick(2) + 1, 1 + pick(3), i < 4 ? gold : 8, 0);
  }
  function boltPanel(type: string, index: number) {
    fill(0, 0, 128, 128, 1, -6);
    fill(1, 1, 126, 126, 6);
    lip(1, 1, 126, 126, 8, 2, 1);
    lip(2, 2, 124, 124, 7, 4);
    for (let i = 0; i < 7; i++)
      for (const x of [0, 1])
        for (const y of [0, 1]) {
          fill(x ? 121 + i : 0, y ? 127 - i : i, 7 - i, 1, 1, -6);
          fill(x ? 120 + i : 7 - i, y ? 127 - i : i, 1, 1, 8, 1);
        }
    for (const x of [9, 118]) for (const y of [9, 118]) stud(x, y);
    if (type === 'floor') {
      for (const x of [19, 91])
        for (const y of [5, 119]) {
          fill(x, y, 18, 4, 3, -3);
          fill(x + 1, y, 16, 3, 1, -6);
          fill(x + 3, y + 2, 12, 1, 7, -2);
        }
      lip(13, 13, 102, 102, 4, 7, -2);
      for (const side of [5, 119]) {
        for (let j = 0; j < 6; j++) fill(side, 49 + j * 5, 4, 2, 4, -3);
        for (const y of [36, 91]) fill(side, y, 4, 1, 7, 1);
      }
      for (let j = 0; j < 6; j++) {
        for (const x of [17, 110])
          for (const y of [17, 110]) {
            const sx = x === 17 ? 1 : -1,
              sy = y === 17 ? 1 : -1;
            fill(x + j * sx, y, 1, 1, 8, 1);
            fill(x, y + j * sy, 1, 1, 8, 1);
          }
      }
      // Inlaid non-slip teeth. Leave the center flat enough for the route stencils.
      for (let j = 0; j < 11; j++)
        for (let i = 0; i < 2; i++) {
          const x = i ? 96 : 26,
            y = 32 + j * 6;
          for (let k = 0; k < 3; k++) {
            fill(x + k, y + 2 - k, 3, 1, 5, 0);
            fill(x + k, y + 3 - k, 3, 1, 7, 1);
          }
        }
      if (index === 0 || index === 3) {
        for (const x of [35, 77]) for (const y of [6, 119]) fill(x, y, 8, 2, 5, -1);
        for (const x of [17, 104]) for (const y of [26, 100]) fill(x, y, 7, 1, 5, -1);
      }
      if (index === 2) {
        code(51, 5, 22);
        fill(53, 118, 22, 2, 4, -2);
      }
    } else if (type === 'wall') {
      for (const y of [5, 121]) {
        fill(35, y, 58, 2, 2, -4);
        fill(40, y, 48, 1, 6, -2);
      }
      lip(12, 14, 104, 99, 4, 7, -3);
      for (const x of [5, 119])
        for (const y of [29, 89]) {
          fill(x, y, 4, 10, 2, -3);
          fill(x + 1, y + 2, 2, 6, 7, 2);
        }
      if (index === 0 || index === 3) {
        socket(76, 81, 34, 24);
        vent(81, 86, 24, 3);
        code(17, 20, 20);
      }
      if (index === 1) {
        socket(19, 79, 40, 25);
        for (let i = 0; i < 3; i++) {
          fill(24, 86 + i * 4, 28 - i * 3, 2, 4, -2);
        }
        code(85, 19);
      }
      if (index === 2) {
        for (const y of [21, 94]) {
          fill(17, y, 24, 2, 4, -3);
          fill(18, y + 2, 21, 1, 7, 0);
        }
      }
      for (let j = 0; j < 3; j++) {
        fill(48 + j * 5, 118, 3, 3, 4, -2);
        fill(49 + j * 5, 118, 2, 1, 7);
      }
    } else {
      socket(12, 12, 104, 104, 5);
      for (const y of [19, 96]) vent(29, y, 70, 3);
      lip(22, 36, 84, 54, 3, 7, -2);
      for (const x of [29, 98]) for (const y of [42, 83]) stud(x, y);
      if (index === 2) socket(38, 46, 52, 33);
      if (index === 3) for (const x of [39, 85]) fill(x, 48, 4, 32, 4, -2);
    }
  }
  function detail(type: string, idx: number) {
    fill(0, 0, size, size, 6);
    if (panel) boltPanel(type, idx);
    else if (type === 'service' || type === 'hatch' || type === 'seam') {
      socket(0, 0, 64, 64, 6);
      for (const x of [6, 57]) for (const y of [6, 57]) stud(x, y);
      if (type === 'hatch') {
        socket(9, 9, 46, 46, 5);
        vent(15, 14, 34, 4);
        fill(20, 40, 24, 7, 1, -5);
        fill(23, 42, 18, 3, 7, 1);
        fill(13, 35, 7, 2, gold);
      }
      if (type === 'service') {
        socket(9, 10, 46, 43, 5);
        socket(14, 17, 22, 27, 4);
        vent(18, 21, 14, 5);
        fill(40, 17, 9, 24, 2, -4);
        for (let r = 0; r < 3; r++) fill(42, 19 + 7 * r, 5, 5, r === 0 ? gold : 7, 2);
        code(15, 47, 25);
        fill(46, 49, 4, 2, white);
      }
    } else if (type === 'tread') {
      for (let y = 0; y < 64; y += 8)
        for (let x = 0; x < 64; x += 8) {
          for (let j = 0; j < 4; j++) {
            const xx = x + 1 + (((x + y) / 8) % 2 ? j : 3 - j);
            fill(xx, y + j + 1, 3, 1, 8, 2);
            fill(xx, y + j + 2, 3, 1, 7, 3);
            fill(xx, y + j + 3, 3, 1, 3, 0);
          }
        }
    } else if (type === 'circuit') {
      for (let j = 0; j < 10; j++) {
        const x = 2 + pick(40),
          y = 2 + j * 6,
          len = 7 + pick(14);
        fill(x, y, len, 1, brassColor, 1, 172);
        fill(x + len - 1, y, 1, 7, brassColor, 1, 172);
      }
      for (const [x, y, w, h] of [
        [6, 5, 18, 13],
        [31, 6, 25, 26],
        [7, 33, 18, 21],
        [36, 42, 19, 14],
      ] as const) {
        for (let j = y + 2; j < y + h - 1; j += 3) fill(x - 2, j, w + 4, 1, brassColor, 2, 178);
        fill(x, y, w, h, voidColor, 3, 34);
        lip(x, y, w, h, 7, 1, 3);
        fill(x + 3, y + 3, 4, 2, 9, 3);
        for (let j = 0; j < 4; j++) fill(x + 4 + j * 2, y + h - 5, 1, 2, 4, 3);
      }
      for (let j = 0; j < 4; j++) fill(7 + j * 5, 23, 3, 4, lcd[j], 3, 0, 116, 0.54);
    } else if (type === 'grate') {
      fill(0, 0, 64, 64, 0, -6);
      for (let y = 0; y < 64; y += 8) {
        fill(0, y, 64, 2, 6, 2);
        fill(0, y + 2, 64, 1, 3, 1);
      }
      for (let x = 0; x < 64; x += 4) {
        fill(x, 0, 1, 64, 8, 2);
        fill(x + 1, 0, 1, 64, 3, 1);
      }
      lip(0, 0, 64, 64, 5, 2, 1);
      lip(1, 1, 62, 62, 6, 5);
      for (const x of [4, 59]) for (const y of [4, 59]) stud(x, y);
    } else if (type === 'rib' || type === 'vent') {
      vent(1, 0, 62, 16);
      for (const x of [1, 61]) fill(x, 0, 2, 64, 4, 1);
    } else if (band) {
      if (type === 'caution') fill(0, 0, 32, 32, [36, 45, 54]);
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          if (type === 'hazard' && (x + y) % 32 < 16) fill(x, y, 1, 1, [33, 42, 52]);
          if (type === 'caution' && y >= 10 && y < 22 && (x + y) % 16 < 8) fill(x, y, 1, 1, gold);
        }
      if (type === 'hazard') {
        fill(0, 0, 32, 1, [243, 202, 110]);
        fill(0, 31, 32, 1, voidColor);
      } else for (const y of [7, 24]) fill(0, y, 32, 1, gold);
    } else if (keys) {
      fill(0, 0, 32, 32, 2, -3);
      for (let y = 1; y < 32; y += 5)
        for (let x = 1; x < 31; x += 5) {
          if (y === 31) continue;
          const bright = pick(9) < 2,
            ink = bright
              ? lcd[pick(4)]!
              : [
                  [60, 74, 89],
                  [77, 93, 108],
                  [48, 66, 81],
                  [126, 153, 164],
                ][pick(4)]!;
          fill(x, y, 4, 4, ink, 2, 12, 116, bright ? 0.67 : 0);
          fill(x, y + 3, 4, 1, 3, 1);
          fill(
            x,
            y,
            3,
            1,
            ink.map((v) => v * 1.22),
            3,
            32,
            111,
            bright ? 0.8 : 0,
          );
        }
    } else if (glass) {
      for (let i = 0; i < 64; i++) {
        fill(i, 0, 1, 64, 4 + (i < 18 ? 0 : i < 38 ? 1 : 2));
        fill(i, (i + 2) % 64, 1, 2, 7);
        fill(i, (i + 7) % 64, 1, 1, 6);
      }
    } else if (type === 'rubber' || type === 'seat') {
      for (let i = 0; i < 64; i += 8) {
        fill(0, i, 64, 1, 5, -1);
        fill(0, i + 1, 64, 1, 7, 1);
      }
    } else if (type === 'brushed') {
      for (let i = 0; i < 59; i++) fill(pick(55), pick(64), 3 + pick(16), 1, pick(2) ? 5 : 7, 0, 186, 110);
    } else if (micro) {
      // Sparse countersunk fasteners on the large castings. Quiet flats on small fittings.
      const body = type.startsWith('hull') || type === 'band';
      if (exterior && body) {
        for (const y of [0, 63]) fill(0, y, 64, 1, y ? 4 : 7, -1);
        fill(0, 0, 1, 64, 4, -1);
        fill(1, 1, 1, 62, 7, 0);
        for (const x of [4, 59])
          for (const y of [4, 59]) {
            fill(x - 1, y - 1, 3, 3, 5, -1);
            fill(x, y, 1, 1, 3, -2);
            fill(x, y + 1, 1, 1, 8, 1);
          }
        if (idx === 1 || idx === 2) {
          fill(19, 4, 19, 1, 5);
          fill(22, 5, 12, 1, 7);
        }
        if (idx === 3) {
          fill(10, 58, 8, 1, 8);
          fill(20, 58, 4, 1, 5);
        }
      } else if (body) {
        if (idx === 0 || idx === 3)
          for (const x of [6, 57]) {
            fill(x, 5, 2, 2, 4, -2);
            fill(x, 7, 2, 1, 7, 1);
          }
        if (idx === 1) {
          fill(49, 57, 6, 1, 5, -1);
          fill(49, 58, 6, 1, 7, 1);
        }
      }
    }
  }
  for (let b = 0; b < count; b++)
    for (let a = 0; a < count; a++) {
      ox = a * size;
      oy = b * size;
      detail(key, a + count * b);
      const tint = pick(5) - 2;
      for (let y = oy; y < oy + size; y++)
        for (let x = ox; x < ox + size; x++) {
          const off = (y * n + x) * 4;
          for (let k = 0; k < 3; k++) color[off + k]! += tint;
        }
    }
  // All wear sites have stable addresses. Raising the condition slider adds
  // marks without relocating old ones or disturbing the structural engraving.
  const at = (x: number, y: number) => ((y + n) & (n - 1)) * n + ((x + n) & (n - 1));
  const worn = new Uint8Array(N);
  const susceptibility = glass ? 0.06 : keys ? 0.17 : soft ? 0.19 : paint ? 1 : 0.71;
  const marks = Math.floor(N / 123);
  for (let j = 0; j < marks; j++) {
    const x = wr(n),
      y = wr(n),
      steps = 2 + wr(panel ? 11 : 6),
      slope = (wearR() - 0.5) * 1.38,
      dir = wr(2) ? 1 : -1,
      gate = wearR();
    const chip = wr(4) === 1;
    for (let k = 0; k < steps; k++) {
      const t = at(x + k * dir, y + Math.round(k * slope)),
        visible = wearR() > 0.18;
      if (gate > age * susceptibility || !visible || heights[t]! < -2) continue;
      worn[t] = Math.max(worn[t]!, chip ? 3 : 1);
      if (chip && k === 2) {
        const adj = at(x + k * dir, y + Math.round(k * slope) + 1);
        if (heights[adj]! >= -2) worn[adj] = Math.max(worn[adj]!, 2);
      }
    }
  }
  // Fine abrasion follows the lips of actual recessed features.
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const d = heights[i]!,
        near = Math.min(heights[at(x - 1, y)]!, heights[at(x + 1, y)]!, heights[at(x, y - 1)]!, heights[at(x, y + 1)]!);
      if (d - near >= 3 && d >= 0 && wearR() < age * 0.26 * susceptibility) worn[i] = 2;
    }
  // The lip test must read the original heightfield at every site.
  for (let i = 0; i < N; i++) {
    if (worn[i]) {
      heights[i]! -= 1;
      if (worn[i] === 1) {
        for (let k = 0; k < 3; k++) color[i * 4 + k]! *= 0.72;
        surfaceR[i]! += 18;
      } else {
        for (let k = 0; k < 3; k++) color[i * 4 + k] = color[i * 4 + k]! * 0.55 + [170, 182, 185][k]! * 0.45;
        surfaceR[i] = 117;
        surfaceM[i] = 190;
      }
    }
  }
  // Use periodic low-frequency fields rather than independent salt noise.
  // Long metal surfaces develop wipe marks while recessed surfaces trap dust.
  const weather = rng(key + '/weather');
  const fields = [4, 8, 16].map((res) => Float32Array.from({ length: res * res }, () => weather() * 2 - 1));
  function patina(x: number, y: number, k: number) {
    const a = fields[k]!,
      s = 4 << k,
      u = (x * s) / n,
      v = (y * s) / n,
      i = u | 0,
      j = v | 0,
      t = u - i,
      r = v - j;
    const idx = (x: number, y: number) => a[(x & (s - 1)) + (y & (s - 1)) * s]!;
    return ((1 - t) * idx(i, j) + t * idx(i + 1, j)) * (1 - r) + ((1 - t) * idx(i, j + 1) + t * idx(i + 1, j + 1)) * r;
  }
  const stain = new Float32Array(N);
  if (!exterior && !keys && !glass) {
    // Leaching from the lip of each lightly corroded fitting.
    for (let i = 0; i < N; i++)
      if (heights[i]! < -2 && weather() < 0.12) {
        const h = 2 + ((weather() * (panel ? 30 : 11)) | 0),
          a = 0.06 + weather() * 0.21;
        for (let j = 0; j < h; j++) {
          const o = i + j * n;
          stain[o % N]! += a * (1 - j / h);
          stain[(o + 1) % N]! += a * (1 - j / h) * 0.41;
        }
      }
  }
  const blocks = new Int8Array(N / 16);
  for (let j = 0; j < blocks.length; j++) blocks[j] = Math.floor(grain() * 7) - 3;
  // Wrap the sampling kernel across both axes. Albedo changes never masquerade as relief.
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const p = i * 4,
        d = heights[i]!,
        L = heights[at(x - 1, y)]!,
        R = heights[at(x + 1, y)]!,
        T = heights[at(x, y - 1)]!,
        B = heights[at(x, y + 1)]!;
      const dx = (L - R) * 0.108,
        dy = (B - T) * 0.108,
        norm = 127 / Math.sqrt(1 + dx * dx + dy * dy);
      normal[p] = Math.round(128 + norm * dx);
      normal[p + 1] = Math.round(128 + norm * dy);
      normal[p + 2] = Math.round(128 + norm);
      normal[p + 3] = 255;
      const cavity = Math.min(1, Math.max(0, (L + T + R + B - 4 * d) / 16));
      const field = blocks[(y >> 2) * (n >> 2) + (x >> 2)]!,
        noise = grain();
      const fleck = noise < 0.014 ? -10 : noise < 0.043 ? 7 : noise < 0.17 ? -3 : noise < 0.33 ? 3 : 0;
      const dust = age * cavity * 0.32,
        scuff = (field + fleck) * (glass ? 0.32 : 0.88);
      const aged = !exterior && !glass && !keys;
      const cloud = aged ? patina(x, y, 0) * 0.52 + patina(x, y, 1) * 0.34 + patina(x, y, 2) * 0.23 : 0;
      const streak = aged ? patina((x * 4) % n, y, 2) : 0;
      const edge = panel ? Math.max(0, 1 - Math.min(x % 128, y % 128, 127 - (x % 128), 127 - (y % 128)) / 18) : 0;
      const film = aged ? age * (0.2 * edge + Math.max(0, cloud + 0.1) * 0.26 + Math.min(stain[i]!, 0.66)) : 0;
      const gain = aged ? (1 + cloud * 0.1 + streak * 0.027) * (1 - film) : 1;
      const directional = Math.max(-0.098, Math.min(0.105, (dx + dy) * 0.117));
      for (let k = 0; k < 3; k++) {
        const c = color[p + k]! * (1 + directional - dust) * gain + scuff + film * (k === 0 ? 13 : k === 1 ? 5 : -2);
        color[p + k] = Math.min(255, Math.round(Math.max(0, c) / 3) * 3);
      }
      output[p] = 255 - Math.round(86 * cavity);
      output[p + 1] = surfaceR[i]! + Math.round(dust * 68 + film * 52 + cloud * 11) + field * 2;
      output[p + 2] = surfaceM[i]!;
      output[p + 3] = 255;
    }
  const lit = keys || key === 'circuit';
  tiles[key] = {
    key,
    w: n,
    h: n,
    metres: meters,
    emission: lit ? 'keys' : false,
    alpha: false,
    canvas: wrapMap(color, n, n),
    normal: wrapMap(normal, n, n),
    orm: wrapMap(output, n, n),
    emit: lit ? wrapMap(emission, n, n) : null,
  };
}

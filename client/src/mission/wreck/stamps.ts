// The wreck's cut-out plates and decals, each painted once on a 128×128 OffscreenCanvas the renderer draws with its
// alpha cutoff, and `markFloor`, which lays one flat on the deck.
import type { G } from '../render/g.ts';
import { abyss, bone, brass, mark, verdigris } from './insignia.ts';
import type { P3 } from './kit.ts';
import {
  TAU,
  abs,
  black,
  cold,
  copper,
  cos,
  dark,
  edge,
  floor,
  iron,
  max,
  seed,
  sin,
  steel,
  tint,
  warm,
} from './kit.ts';
import { tiles } from './skins.ts';

// Board markings are stamped in native texel space with a binary wear mask.
// These plates and cutouts work in the alpha-tested room and the GLB.
/** The plate or decal number `id`, 0 to 11. */
export function stamp(id: number): OffscreenCanvas {
  const key = 'stamp' + id;
  if (tiles.has(key)) return tiles.get(key)!;
  const c = new OffscreenCanvas(128, 128);
  const b = c.getContext('2d')!,
    random = seed(9345 + id * 471);
  function R(x: number, y: number, w: number, h: number, col: string) {
    b.fillStyle = col;
    b.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }
  function L(x: number, y: number, u: number, v: number, t: number, col: string, drop = 0) {
    const n = Math.ceil(max(1, abs(u - x), abs(v - y)));
    for (let j = 0; j <= n; j++)
      if (!drop || random() >= drop) R(x + ((u - x) * j) / n - t * 0.5, y + ((v - y) * j) / n - t * 0.5, t, t, col);
  }
  const spread = (x: number, y: number, w: number, h: number, n: number, size: number, colors: readonly string[]) => {
    for (let i = 0; i < n; i++) {
      const a = random() * TAU,
        r = Math.pow(random(), 0.63),
        u = x + cos(a) * r * w,
        v = y + sin(a) * r * h;
      const q = max(1, size * (1.19 - r) * random());
      R(u, v, q, q * (0.42 + random() * 0.73), colors[floor(random() * colors.length)]!);
    }
  };
  const rust = ['#16181e', '#211f21', '#2f2724', '#514338', '#201f23', '#392823'];
  if (id < 3) {
    // Impact soot, the red trace of a dragged pack and a torn floor tile.
    const ink = id === 1 ? ['#2d0e1d', '#341924', '#521726', '#390f1b', '#210d1b'] : rust;
    spread(58, 61, 53, 52, id === 2 ? 420 : 1380, 14, ink);
    if (id === 1)
      for (let i = 0; i < 35; i++) {
        const y = random() * 8,
          x = 33 + random() * 41;
        L(x, y + random() * 30, x - 14 + random() * 27, 104 + random() * 23, 1 + random() * 2, ink[i % 5]!, 0.25);
      }
    if (id === 0) {
      for (let i = 0; i < 55; i++) {
        const a = random() * TAU,
          d = 12 + random() * 49;
        L(63, 62, 63 + cos(a) * d, 62 + sin(a) * d, random() * 2, '#14141b', 0.22);
      }
      spread(64, 64, 24, 22, 130, 8, ['#0d101a', '#100f16', '#0e1117']);
    }
    if (id === 2) {
      for (let j = 0; j < 18; j++) {
        const y = 15 + random() * 92,
          x = 60 + random() * 17;
        L(x - 44, y + 3, x + 32, y, 1, black, 0.12);
        L(x - 41, y + 4, x + 32, y + 1, 1, steel, 0.35);
      }
      for (const s of [-1, 1])
        for (let k = 0; k < 4; k++) {
          const x = 63 + s * 17 + s * random() * 3,
            y = (s < 0 ? 2 : 17) + k * 31;
          for (let n = 0; n < 6; n++) {
            L(x - 4, y + 3 * n, x, y + 3 * n + 2, 2, black, 0.43);
            L(x, y + 3 * n + 2, x + 6, y + 3 * n, 2, black, 0.33);
          }
          R(x - 3, y + 19, 8, 3, '#201e23');
        }
    }
  } else if (id === 3) {
    // Paired Deep Reach wayfinding chevrons. Only segments of paint survive.
    for (const y of [15, 51]) {
      for (const s of [-1, 1])
        for (let j = 0; j < 19; j++) {
          L(64, y + j, 64 + s * 55, y + 32 + j, 1, j <= 2 ? '#53483a' : j <= 4 ? '#ecd796' : '#af8654', 0.19);
        }
    }
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 14; i++) if (i !== 7 && i !== 6 && random() > 0.2) R(11 + i * 8, 111 + j, 6, 1, '#967443');
  } else if (id === 4) {
    // Expedition field box. The split corners are molded into the lid.
    R(0, 0, 128, 128, '#141a23');
    R(4, 4, 120, 120, '#35454a');
    R(8, 8, 112, 112, '#212d36');
    for (let i = 0; i < 21; i++) R(9, 9 + 5 * i, 110, 3, '#414c50');
    for (const s of [3, 114]) R(s, 3, 10, 122, iron);
    R(28, 29, 72, 70, black);
    R(31, 32, 66, 64, '#373d3f');
    R(35, 37, 58, 9, '#d17845');
    const strokes = [
      [39, 51, 18, 6],
      [39, 51, 6, 32],
      [52, 51, 6, 32],
      [39, 78, 18, 6],
      [76, 50, 6, 35],
      [65, 51, 6, 23],
      [65, 68, 24, 6],
    ] as const;
    for (const [x, y, w, h] of strokes) R(x, y, w, h, bone);
    for (let i = 0; i < 230; i++) R(random() * 124, random() * 126, 1 + 3 * random(), 1, i % 3 ? dark : steel);
  } else if (id === 5 || id === 6) {
    // Ceiling-hung, fire-cut votive folds. A seam and a glyph survive.
    for (let x = 4; x < 124; x++) {
      const k = 1 + 0.19 * cos(x * 0.17 + id) + 0.07 * sin(x * 0.42 + id * 2);
      const y = floor(
        114 + sin(0.18 * x) * 4 + random() * 6 - abs(63 - x) * 0.16 - (random() > 0.83 ? random() * 21 : 0),
      );
      R(x, 0, 1, y, tint(id === 5 ? '#1d4751' : '#344554', k));
      if (x < 12 || x > 115 || (x >= 27 && x < 31) || (x > 96 && x < 101)) R(x, 0, 1, y, tint(brass, k * 0.93));
      if (x % 13 === 0) R(x, 18 + random() * 61, 1, random() * 35, '#121b27');
      if (x % 21 === 2) R(x, y, 1, random() * 8, '#8b684e');
    }
    mark((x, y, X, Y, t, col) => L(64 + x * 38, 33 - y * 21, 64 + X * 38, 33 - Y * 21, t * 27, col, 0.12));
    for (let j = 0; j < 9; j++) L(38 + j * 6, 62, 38 + j * 6, 87 - abs(j - 4) * 3, 2, j % 2 ? '#749c95' : brass, 0.28);
    spread(id === 6 ? 34 : 77, 98, 29, 17, 165, 7, rust);
  } else if (id === 7) {
    // A torn thermal blanket clinging to the wall behind the open conductors.
    for (let x = 0; x < 126; x++) {
      const h = 39 + random() * 10 + 18 * sin(x * 0.063),
        y = 65 - h * 0.43 - 22 * sin(x * 0.113);
      R(x, y, 2, h, '#0b0e16');
      R(x, y + 4, 2, h - 9, '#181627');
    }
    spread(62, 64, 55, 58, 730, 8, ['#070c13', '#121723', '#1f1b23', '#12151c']);
    for (let j = 0; j < 18; j++) {
      const x = 9 + random() * 105,
        y = 40 + random() * 32;
      L(x, y, x + random() * 6 - 3, y + random() * 47, 1 + random() * 2, '#151720', 0.06);
    }
  } else if (id === 8) {
    // Veined skirt and pressure knots, seen on the vertical surfaces.
    for (let i = 0; i < 22; i++) {
      let x = 53 + random() * 18,
        y = 99 + random() * 22;
      for (let n = 0; n < 5; n++) {
        const u = x + sin(i * 1.73 + n * 0.29) * 15 + (random() - 0.5) * 22,
          v = y - random() * 23;
        L(x, y, u, v, 6 - n, '#280f1a');
        L(x, y, u, v, 3.5 - 0.45 * n, i % 2 ? '#612334' : '#491328');
        L(x - 1, y, u - 1, v, 1, i % 2 ? '#9b3545' : '#76213b', 0.3);
        x = u;
        y = v;
      }
    }
    spread(64, 94, 48, 29, 603, 7, ['#481727', '#3a1524', '#642235', '#270d18']);
  } else if (id === 10) {
    // Cut brass geodetic calendar under cracked enamel. The needle and axle
    // are separate metal geometry so they cast convincing edge silhouettes.
    for (let j = 0; j < 128; j++)
      for (let i = 0; i < 128; i++) {
        const x = (i - 64) / 63,
          y = (j - 64) / 63,
          r = Math.hypot(x, y);
        if (r > 1) continue;
        const light = 0.93 + 0.12 * random() - 0.11 * r - 0.19 * y;
        R(
          i,
          j,
          1,
          1,
          tint(r > 0.97 ? steel : r > 0.9 ? '#17212a' : r > 0.78 ? '#223845' : r > 0.69 ? '#162330' : '#263143', light),
        );
      }
    for (let i = 0; i < 72; i++) {
      const a = (i * TAU) / 72,
        j = i % 6;
      const k = j ? 54 : 46;
      L(64 + 60 * cos(a), 64 + 60 * sin(a), 64 + k * cos(a), 64 + k * sin(a), j ? 1 : 2, j ? verdigris : bone, 0.067);
      if (!j) L(64 + 42 * cos(a), 64 + 42 * sin(a), 64 + 36 * cos(a), 64 + 36 * sin(a), 1, copper);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      const x = 64 + 28 * cos(a),
        y = 64 + 28 * sin(a);
      R(x - 2, y - 2, 4, 4, black);
      R(x - 1, y - 1, 2, 2, i === 4 ? cold : brass);
    }
    for (let n = 0; n < 4; n++) {
      let x = 82,
        y = 92;
      for (let i = 0; i < 6; i++) {
        const u = x - 9 + random() * 18,
          v = y + 8 - random() * 23;
        L(x, y, u, v, 1, black);
        L(x + 1, y, u + 1, v, 1, edge, 0.37);
        x = u;
        y = v;
      }
    }
  } else if (id === 11) {
    // Narrow hinged control bank at the hatch. Redundant status plates
    // have no text, prompts or interactive affordances.
    R(0, 0, 128, 128, abyss);
    R(4, 2, 120, 124, iron);
    R(8, 4, 112, 120, black);
    for (let i = 0; i < 6; i++) {
      R(11 + i * 18, 8, 14, 29, dark);
      R(11 + i * 18, 9, 13, 17, i === 2 ? brass : '#354454');
      R(12 + i * 18, 28, 11, 2, i === 2 ? warm : steel);
    }
    R(12, 40, 104, 43, '#142e38');
    for (let x = 14; x < 114; x++) {
      const r = x < 61 ? sin(x * 0.16) : cos(x * 0.39) * 0.18;
      R(x, 74 + r * 6 - 22 * Math.pow(sin(0.041 * x + 0.42), 8), 1, 1, verdigris);
    }
    for (let j = 0; j < 4; j++) {
      L(10, 90 + j * 8, 117, 90 + j * 8, 1, iron);
      for (let i = 0; i < 10; i++) if (random() > 0.19) R(12 + 10 * i, 92 + j * 8, 6, 4, j === 2 ? verdigris : steel);
    }
    for (let i = 0; i < 70; i++) {
      const x = 4 + random() * 120,
        y = 9 + random() * 106;
      L(x, y, x + random() * 5, y + random() * 13, 1, black, 0.51);
    }
  } else {
    // Hazard strip with destroyed blocks.
    for (let i = -1; i < 7; i++)
      for (let j = 0; j < 17; j++)
        L(i * 22 + j, 1, i * 22 + j - 17, 125, 1, j > 9 ? '#2a2a2e' : j === 9 ? '#b89668' : '#a57949', 0.035);
    for (let i = 0; i < 94; i++)
      R(random() * 128, random() * 128, 1 + 6 * random(), 1 + 4 * random(), i % 4 ? dark : edge);
  }
  tiles.set(key, c);
  return c;
}

/** Lays decal `id` flat on the deck at `(x, z)`, `w` by `d` metres, turned by `angle`, `y` above the plates. */
export function markFloor(g: G, id: number, x: number, z: number, w: number, d: number, angle = 0, y = 0.014): void {
  const a = (u: number, v: number): P3 => [
    x + u * w * cos(angle) - v * d * sin(angle),
    y,
    z + u * w * sin(angle) + v * d * cos(angle),
  ];
  g.tile(stamp(id), a(-0.5, -0.5), a(0.5, -0.5), a(0.5, 0.5), a(-0.5, 0.5));
}

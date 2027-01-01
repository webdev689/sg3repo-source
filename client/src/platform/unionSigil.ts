import type { Sigil } from '../../../shared/union/types.ts';
import { tints, validSigil } from '../../../shared/union/catalog.ts';

// Same low-bit-first convention as the foundry counter stencils in marketSigns.
// Eleven pixels of device, four pixels of ground and trim on each side.
const devices = [
  [32, 32, 112, 112, 2047, 1022, 508, 476, 396, 774, 1026],
  [112, 112, 112, 112, 2047, 2047, 2047, 112, 112, 112, 112],
  [0, 1025, 1539, 1847, 2047, 1022, 508, 112, 112, 32, 0],
  [0, 384, 704, 1136, 1048, 1164, 386, 226, 29, 6, 0],
  [448, 224, 112, 56, 28, 510, 248, 112, 56, 28, 6],
  [32, 112, 216, 396, 774, 1539, 112, 248, 476, 774, 1539],
  [32, 546, 292, 112, 248, 1531, 248, 112, 292, 546, 32],
  [0, 32, 1073, 1659, 2047, 2047, 1022, 0, 1022, 0, 0],
  [248, 216, 248, 32, 508, 112, 1137, 1651, 1022, 248, 32], // Anchor
  [240, 60, 30, 270, 903, 263, 7, 14, 1086, 1020, 240], // Crescent
  [32, 1137, 626, 248, 1707, 248, 112, 762, 248, 216, 508], // Beacon
  [0, 1539, 1799, 942, 508, 1273, 1022, 248, 112, 216, 396], // Falcon
  [1536, 1792, 896, 448, 224, 116, 60, 56, 108, 70, 3], // Sabre
  [1920, 480, 1144, 972, 414, 1087, 819, 435, 191, 30, 0], // Comet
  [112, 508, 910, 806, 1651, 1571, 1539, 1539, 1799, 910, 216], // Gate
  [32, 32, 372, 216, 396, 1831, 396, 216, 372, 32, 32], // Compass
  [16, 48, 120, 632, 954, 990, 1935, 1863, 806, 396, 112], // Flame
  [32, 260, 112, 508, 806, 1651, 806, 508, 112, 260, 32], // Eye
  [112, 508, 1022, 1022, 774, 942, 762, 806, 428, 168, 32], // Helm
  [32, 112, 80, 216, 136, 428, 372, 806, 514, 1651, 248], // Peak
  [886, 886, 1022, 508, 248, 216, 248, 248, 508, 508, 1022], // Rook
  [1025, 1539, 1799, 1935, 1022, 886, 942, 508, 248, 80, 112], // Wolf
  [32, 112, 248, 112, 806, 1967, 1273, 248, 112, 428, 32], // Fleur
  [32, 626, 1831, 546, 806, 1022, 248, 32, 112, 32, 112], // Trident
];

// Bright edge, shaded edge, device, deep metal, device shade. Primary dye remains
// ink 2 for the garment painter and the original six inks keep their positions.
const trim = [
  ['#ecdabc', '#ffc96d', '#fff7dc', '#9f622e', '#f6c870'],
  ['#e5f4fd', '#9baec4', '#ffffff', '#536981', '#bbd6e8'],
  ['#ffc29a', '#de7751', '#fff2d7', '#943b31', '#ff9665'],
  ['#99ffda', '#48b59d', '#e2fff5', '#226268', '#7de0c7'],
  ['#a9e4ff', '#659ada', '#ecfbff', '#31588d', '#8edfff'],
  ['#f5cbff', '#b288e2', '#fff1fc', '#6a407b', '#d79dee'],
];
const inlays = ['#203a69', '#76253d', '#194937', '#493279', '#252337', '#8c4032', '#12636f', '#815d19'];
export function sigilColors({ tint, metal = 0, accent = 0 }: Sigil) {
  const alloy = trim[metal] ?? trim[0]!;
  return [
    'transparent',
    '#101924',
    tints[tint] ?? tints[0]!,
    ...alloy.slice(0, 3),
    inlays[accent] ?? inlays[0]!,
    alloy[3]!,
    alloy[4]!,
    '#172f45',
  ];
}

// A seven-character design code. Positions 2 and 4 use letters without I or O.
// All other positions are one-based digits. Never import anything but approved indexes.
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function sigilKey({ base, mark, tint, pattern = 0, accent = 0, metal = 0, frame = 0 }: Sigil) {
  return `${base + 1}${letters[mark]}${tint + 1}-${letters[pattern]}${accent + 1}${metal + 1}${frame + 1}`;
}
export function readSigil(code: string): Sigil | undefined {
  const match = /^(\d)([A-Z])(\d)-?([A-Z])(\d)(\d)(\d)$/.exec(code.trim().toUpperCase());
  if (!match) return;
  const sigil = {
    base: Number(match[1]) - 1,
    mark: letters.indexOf(match[2]!),
    tint: Number(match[3]) - 1,
    pattern: letters.indexOf(match[4]!),
    accent: Number(match[5]) - 1,
    metal: Number(match[6]) - 1,
    frame: Number(match[7]) - 1,
  };
  return validSigil(sigil) ? sigil : undefined;
}
function inside(base: number, x: number, y: number, etched: boolean) {
  const span = Math.abs(x - 9);
  switch (base) {
    case 1:
      return span ** 2 + (y - 9) ** 2 <= 89;
    case 2:
      return span + Math.abs(y - 9) <= (etched ? 12 : 10);
    case 3:
      return span <= 8 && y <= 17 - Math.min(3, span);
    case 4:
      return span + Math.abs(y - 9) <= 14;
    case 5:
      return span * 2 + Math.abs(y - 9) <= 18 && span <= 8;
    case 6:
      return span <= 8 && y < 15 + Math.floor(span / 2);
    case 7:
      return (
        (y >= Math.floor((9 - span) / 3) || span <= 1) &&
        span <= (18 - y) * 1.8 &&
        (span <= 7 || y <= 10 - Math.floor((span - 6) * 1.5))
      );
    default:
      return span <= 9 && span <= Math.floor(1.6 * (18 - y)) && y >= Math.floor(span / 4);
  }
}
function inlay(pattern: number, x: number, y: number) {
  switch (pattern) {
    case 1:
      return x >= 9;
    case 2:
      return Math.abs(x + y - 18) <= 3;
    case 3:
      return x >= 9 !== y >= 9;
    case 4:
      return y >= 5 + Math.abs(x - 9);
    case 5:
      return y >= 6 && y <= 12;
    case 6:
      return Math.abs(Math.abs(x - 9) - 4) <= 1;
    case 7:
      return Math.abs(Math.abs(x - 9) - Math.abs(y - 9)) <= 2;
    case 8:
      return Math.cos(8 * Math.atan2(y - 9, x - 9)) >= 0;
    case 9:
      return x >= Math.floor(y / 3) * 3;
    case 10:
      return (Math.floor(x / 3) + Math.floor(y / 3)) % 2 === 0;
    case 11:
      return (y + Math.abs((x % 6) - 3)) % 6 < 3;
    default:
      return false;
  }
}
function edge(frame: number, x: number, y: number) {
  const bright = x + y < 17;
  const tick = (x + 2 * y) % 4;
  switch (frame) {
    case 1:
      return tick === 1 ? '5' : '7';
    case 2:
      return tick === 0 ? '1' : tick === 1 ? '3' : '4';
    case 3:
      return bright ? '5' : x + y < 23 ? '4' : '7';
    case 4:
      return (Math.max(Math.abs(x - 9), Math.abs(y - 9)) + Math.min(x, y)) % 3 === 0 ? '4' : '1';
    case 5:
      return (x + Math.floor(y / 2)) % 2 ? '6' : '3';
    default:
      return y < 10 ? '3' : '4';
  }
}
const cache = new Map<string, string[]>();
// Strip only the device when comparing fields in the editor. The cut, trim
// and inlay still come from the same stamp carried by vessels and uniforms.
export function sigilGrid({ base, mark, pattern = 0, metal = 0, frame = 0 }: Sigil, blank = false): string[] {
  const etched = base >= 4 || mark >= 8 || pattern !== 0 || metal !== 0 || frame !== 0;
  const key = [base, blank ? -1 : mark, pattern, frame, Number(etched)].join('/');
  const saved = cache.get(key);
  if (saved) return saved;
  const device = devices[mark]!;
  const drawn = (x: number, y: number) => x >= 4 && x <= 14 && ((device?.[y - 4] ?? 0) & (1 << (x - 4))) !== 0;
  function pixel(x: number, y: number) {
    if (!inside(base, x, y, etched)) return '0';
    const inset = (depth: number) =>
      base === 2 && etched
        ? Math.abs(x - 9) + Math.abs(y - 9) <= 12 - depth && Math.max(Math.abs(x - 9), Math.abs(y - 9)) <= 9 - depth
        : x >= depth &&
          x < 19 - depth &&
          y >= depth &&
          y < 19 - depth &&
          inside(base, x < 9 ? x - depth : x + depth, y < 9 ? y - depth : y + depth, etched);
    if (!inset(1)) return '1';
    if (!inset(2)) return edge(frame, x, y);
    if (blank) return inlay(pattern, x, y) ? '6' : '2';
    if (drawn(x, y)) return etched && drawn(x, y - 1) && !drawn(x, y + 1) ? '8' : '5';
    if (drawn(x, y - 1)) return '1';
    if (etched && (drawn(x + 1, y) || drawn(x - 1, y) || drawn(x, y + 1))) return '9';
    return inlay(pattern, x, y) ? '6' : '2';
  }
  const rows = Array.from({ length: 19 }, (_value, y) =>
    Array.from({ length: 19 }, (_value, x) => pixel(x, y)).join(''),
  );
  if (cache.size >= 384) cache.delete(cache.keys().next().value!);
  cache.set(key, rows);
  return rows;
}

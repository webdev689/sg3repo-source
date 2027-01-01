import type { Sigil } from '../../../shared/union/types.ts';
import { tints } from '../../../shared/union/catalog.ts';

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
];
export const sigilColors = ({ tint }: Sigil) => [
  'transparent',
  '#101924',
  tints[tint] ?? tints[0]!,
  '#ecdabc',
  '#ffc96d',
  '#fff7dc',
];
function inside(base: number, x: number, y: number) {
  const span = Math.abs(x - 9);
  switch (base) {
    case 1:
      return span ** 2 + (y - 9) ** 2 <= 89;
    case 2:
      return span + Math.abs(y - 9) <= 10;
    case 3:
      return span <= 8 && y <= 17 - Math.min(3, span);
    default:
      return span <= 9 && span <= Math.floor(1.6 * (18 - y)) && y >= Math.floor(span / 4);
  }
}
const cache = new Map<number, string[]>();
export function sigilGrid({ base, mark }: Sigil): string[] {
  const key = base * 16 + mark;
  const saved = cache.get(key);
  if (saved) return saved;
  function pixel(x: number, y: number) {
    if (!inside(base, x, y)) return '0';
    const inset = (depth: number) =>
      x >= depth &&
      x < 19 - depth &&
      y >= depth &&
      y < 19 - depth &&
      inside(base, x < 9 ? x - depth : x + depth, y < 9 ? y - depth : y + depth);
    if (!inset(1)) return '1';
    if (!inset(2)) return y < 10 ? '3' : '4';
    const drawn = (row: number) => x >= 4 && x <= 14 && ((devices[mark]?.[row - 4] ?? 0) & (1 << (x - 4))) !== 0;
    if (drawn(y)) return '5';
    if (drawn(y - 1)) return '1';
    return '2';
  }
  const rows = Array.from({ length: 19 }, (_value, y) =>
    Array.from({ length: 19 }, (_value, x) => pixel(x, y)).join(''),
  );
  cache.set(key, rows);
  return rows;
}

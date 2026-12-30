import { bladeInk, cuttingEdge, lengths } from '../../platform/meleeArt.ts';
import type { MeleeId } from '../../../../shared/crew/melee.ts';
import { contact } from './bladeReach.ts';
import { cutBox } from './bladeMargin.ts';

// First-person socket, tip and projected breadth. Registered against the 93 held
// gun-kit drawings on both sheets. The sign follows the lit side as the guard rolls.
// Missing keys have only the hilt on screen, or a retracted edge in the socket.
type Projection = readonly [x: number, y: number, tipX: number, tipY: number, breadth: number];
const sockets: Partial<Record<number, Projection>> = {
  0: [134, 77, 99, -10, 1],
  1: [131, 81, 65, -9, 1],
  2: [128, 86, 46, 17, 1],
  3: [127, 92, 38, 48, 1],
  4: [170, 34, 222, -32, 0.85],
  6: [98, 80, -15, 6, 0.88],
  8: [16, 92, -68, 140, -1],
  9: [13, 88, -62, 125, -1],
  10: [64, 91, -24, 65, -1],
  11: [118, 81, 47, -9, 1],
  12: [11, 87, -66, 120, -1],
  15: [103, 73, 78, -19, -1.12],
  16: [172, 73, 252, 86, 1],
  17: [185, 85, 234, 83, 1],
  18: [67, 77, -4, 24, 0.44],
  19: [154, 74, 191, -22, 1.18],
  20: [185, 94, 234, 137, -0.9],
  23: [168, 94, 252, 94, -1.2],
  24: [100, 74, 49, -16, 1.1],
  25: [29, 29, -35, -7, 0.48],
  26: [26, 27, -35, -7, 0.48],
  27: [25, 26, -35, -7, 0.48],
  28: [112, 66, 73, -12, 0.96],
  29: [173, 77, 248, 70, 1],
  36: [135, 77, 112, 36, 1],
  37: [134, 76, 99, -9, 1],
  38: [135, 70, 112, -13, 1],
  39: [136, 77, 107, -9, 1],
  40: [135, 77, 103, -9, 1],
  41: [135, 77, 100, -9, 1],
  42: [132, 78, 86, -9, 1],
  43: [131, 78, 82, -9, 1],
  44: [131, 79, 94, 14, 1],
  45: [133, 79, 112, 44, 1],
  52: [166, 72, 171, 9, 0.94],
  53: [177, 33, 247, -19, 0.85],
  54: [186, 22, 229, -25, 0.95],
  55: [104, 85, -17, 3, 1.25],
  56: [31, 104, -53, 108, 0.5],
  57: [90, 100, 25, 62, 1.05],
  58: [112, 107, 69, 69, 0.85],
  59: [124, 47, 119, -9, 0.7],
  60: [122, 34, 122, -18, 0.42],
  65: [99, 75, 76, -16, 0.93],
  66: [103, 93, 72, 43, 0.98],
  67: [102, 94, 72, 44, 1],
  68: [102, 95, 72, 45, 1],
  69: [102, 94, 72, 43, 1],
  70: [108, 85, 72, 15, 1],
  71: [123, 79, 84, -8, 1],
  72: [133, 77, 99, -10, 1],
  73: [152, 82, 97, 33, 1],
  74: [159, 83, 97, 40, 1.05],
  75: [169, 85, 99, 43, 1.1],
  76: [172, 85, 100, 45, 1.1],
  77: [124, 74, 96, 54, 0.95],
  78: [117, 71, 94, 53, 0.9],
  79: [118, 73, 93, 50, 0.9],
  80: [129, 74, 99, 2, 1],
  81: [134, 77, 100, -10, 1],
  82: [120, 70, 24, -17, 1.1],
  83: [114, 69, 59, 111, -1.1],
  84: [122, 50, 70, 95, -1.1],
  85: [129, 36, 77, 85, -1.1],
  86: [133, 29, 76, 77, -1.12],
  87: [111, 68, 81, 120, -1],
  88: [105, 97, 92, 136, -1.1],
  89: [106, 92, 91, 135, -1.1],
  90: [112, 75, 77, 120, -1.14],
  91: [121, 83, 50, 16, 1],
  92: [132, 78, 89, -12, 1],
};

type Steel = Exclude<MeleeId, 'honorblade'>;

// The R5 arc follows the point. Move the translucent inks as a group around the new socket
// while preserving opaque skin, steel and scenery. No readback or allocation of a screen-sized buffer.
function trail(dst: Uint32Array, x: number, y: number, ratio: number) {
  const { w, h, left, top } = cutBox;
  const arc: number[] = [];
  for (let i = 0; i < dst.length; i++) {
    const shade = dst[i]!;
    if (!shade || shade >>> 24 === 255) continue;
    dst[i] = 0;
    const col = Math.round(left + x + ((i % w) - left - x) * ratio);
    const row = Math.round(top + y + (Math.floor(i / w) - top - y) * ratio);
    if (col >= 0 && col < w && row >= 0 && row < h) arc.push(row * w + col, shade);
  }
  for (let i = 0; i < arc.length; i += 2) {
    const at = arc[i]!,
      shade = arc[i + 1]!;
    if (shade >>> 24 > dst[at]! >>> 24) dst[at] = shade;
  }
}

// Install the new edge between the old guard and the point in the same indexed picture.
// Keep both hands, their guard, the grip and the pixels of the authored swing trail.
// Only the terminal thrust is end-on: all three points reach the eye's ray there.
export function mountEdge(dst: Uint32Array, src: Uint32Array, key: number, ramp: Uint32Array, id: Steel) {
  const pose = sockets[key];
  if (!pose) return;
  const [x, y, endX, endY, width] = pose;
  const { left, top, w, h } = cutBox;
  const span = Math.hypot(endX - x, endY - y);
  const ux = (endX - x) / span,
    uy = (endY - y) / span;
  const point = key >= 77 && key <= 79;
  const aim = contact[key];
  let best = Infinity;
  let strike: [number, number] | undefined;
  if (
    id === 'shiv' &&
    !point &&
    (key === 6 || key === 15 || key === 24 || key === 55 || key === 65 || (key >= 87 && key <= 91))
  ) {
    trail(dst, x, y, lengths[id] / lengths.honorblade);
  }
  const scale = span / (point ? lengths[id] : lengths.honorblade);
  // The emitter's star is baked at the end of an extending or retracting blade.
  // Carry it to the new point before drawing the metal beneath it.
  if (key === 36 || key === 37 || key === 44 || key === 45) {
    const glint =
      key === 36
        ? ([107, 36] as const)
        : key === 37
          ? ([99, 0] as const)
          : key === 44
            ? ([89, 15] as const)
            : ([107, 45] as const);
    const toX = Math.round(x + ux * scale * lengths[id]);
    const toY = Math.round(y + uy * scale * lengths[id]);
    for (let j = -5; j <= 5; j++)
      for (let i = -5; i <= 5; i++) {
        const col = glint[0] + i,
          row = glint[1] + j;
        if (row < 0) continue;
        const code = src[row * 192 + col]!;
        if (code < 85 || code > 97) continue;
        dst[(row + top) * w + left + col] = 0;
        if (top + toY + j >= 0) dst[(toY + top + j) * w + left + toX + i] = ramp[code]!;
      }
  }
  const count = Math.max(span, scale * lengths[id]);
  const xMin = Math.max(-left, Math.floor(x + Math.min(0, ux * count)) - 15);
  const xMax = Math.min(w - left - 1, Math.ceil(x + Math.max(0, ux * count)) + 15);
  const yMin = Math.max(-top, Math.floor(y + Math.min(0, uy * count)) - 15);
  const yMax = Math.min(h - top - 1, Math.ceil(y + Math.max(0, uy * count)) + 15);
  for (let row = yMin; row <= yMax; row++)
    for (let col = xMin; col <= xMax; col++) {
      const axial = (col - x) * ux + (row - y) * uy;
      const side = (row - y) * ux - (col - x) * uy;
      if (axial < -3 || Math.abs(side) > 15) continue;
      const old = row >= 0 && row < 108 && col >= 0 && col < 192 ? src[row * 192 + col]! : 0;
      // The blade's metal and its highlight share no inks with a hand or the guard.
      const edge = (old >= 17 && old <= 30) || old === 54 || old === 55 || old === 66 || old === 67 || old === 72;
      if (old && !edge && old < 58) continue;
      const pixel = (row + top) * w + col + left;
      const shade = bladeInk(id, Math.max(0, axial / scale), side / width);
      if (shade || edge) dst[pixel] = ramp[shade]!;
      if (aim && shade === 23) {
        const d = (col - aim[0]) ** 2 + (row - aim[1]) ** 2;
        if (d < best) {
          best = d;
          strike = [col, row];
        }
      }
    }
  return strike;
}

// In R5 the solid light of the curved blade occupies 16 and 17. Its steel backing
// occupies 11 and 12, with 18 as the glow around it. A glow washing over clothing
// inherits the material under it. Leave covered sections behind a back or a pack.
const squared = (a: number, b: number) => ((a % 96) - (b % 96)) ** 2 + (Math.floor(a / 96) - Math.floor(b / 96)) ** 2;
export function soldierEdge(dst: Uint32Array, tags: Uint8Array, sheet: Uint8Array, ramp: Uint32Array, id: Steel) {
  const line: number[] = [];
  const grip: number[] = [];
  const arc: number[] = [];
  for (let i = 0; i < sheet.length; i++) {
    const ink = sheet[i]!;
    if (ink === 16 || ink === 17) line.push(i);
    if (ink >= 26 && ink <= 30) grip.push(i);
    if (id === 'shiv' && ink >= 18 && ink <= 22 && dst[i]) arc.push(i, dst[i]!);
  }
  if (line.length < 5) return;
  const farthest = (from: number) => line.reduce((prev, at) => (squared(at, from) > squared(prev, from) ? at : prev));
  const a = farthest(line[0]!),
    b = farthest(a);
  const distance = (end: number) => grip.reduce((prev, at) => Math.min(prev, squared(end, at)), Infinity);
  const [start, end] = distance(a) <= distance(b) ? [a, b] : [b, a];
  const x = start % 96,
    y = Math.floor(start / 96);
  const dx = (end % 96) - x,
    dy = Math.floor(end / 96) - y;
  const span = Math.hypot(dx, dy);
  if (span < 5) return;
  const scale = lengths[id] / lengths.honorblade;
  const breadth = id === 'cleaver' ? 0.3 : id === 'estoc' ? 0.35 : 0.28;
  for (const at of line) {
    for (let row = -2; row <= 2; row++)
      for (let col = -2; col <= 2; col++) {
        const i = at + row * 96 + col;
        const ink = sheet[i];
        if (ink === 16 || ink === 17 || ink === 11 || ink === 12 || ink === 18) {
          dst[i] = 0;
          tags[i] = 0;
        }
      }
  }
  if (id === 'shiv') {
    for (let i = 0; i < arc.length; i += 2) dst[arc[i]!] = 0;
    for (let i = 0; i < arc.length; i += 2) {
      const index = arc[i]!;
      const col = Math.round(x + ((index % 96) - x) * scale);
      const row = Math.round(y + (Math.floor(index / 96) - y) * scale);
      const target = row * 96 + col;
      if (arc[i + 1]! >>> 24 > dst[target]! >>> 24) {
        dst[target] = arc[i + 1]!;
        tags[target] = 1;
      }
    }
  }
  const xMin = Math.max(0, Math.floor(x + Math.min(0, dx * scale)) - 4);
  const xMax = Math.min(95, Math.ceil(x + Math.max(0, dx * scale)) + 4);
  const yMin = Math.max(0, Math.floor(y + Math.min(0, dy * scale)) - 4);
  const yMax = Math.min(79, Math.ceil(y + Math.max(0, dy * scale)) + 4);
  for (let row = yMin; row <= yMax; row++)
    for (let col = xMin; col <= xMax; col++) {
      const i = row * 96 + col;
      if (dst[i] && tags[i] !== 1) continue;
      const axial = ((col - x) * dx + (row - y) * dy) / span;
      if (axial < -0.5 || axial > span * scale + 0.4) continue;
      const side = ((row - y) * dx - (col - x) * dy) / span;
      const texel = Math.min(lengths[id] - 1, (Math.max(0, axial) * lengths.honorblade) / span);
      const colour = bladeInk(id, texel, side / breadth);
      if (!colour && Math.abs(side) > 0.55) continue;
      const heat = -cuttingEdge(id, texel) * breadth;
      dst[i] = ramp[Math.abs(side - heat) < 0.52 ? 23 : colour || 37]!;
      tags[i] = 1;
    }
  return [Math.round(x + dx * scale * 0.8), Math.round(y + dy * scale * 0.8)] as [number, number];
}

// Only repaint the two original enamel materials, retaining each triangle's
// baked incident light, the unpainted fittings and every Foundry drive.
import { tints } from '../../../shared/union/catalog.ts';
import { flagshipHull, type HullFace, type Point } from './capitalHulls.ts';
import type { Sigil } from '../../../shared/union/types.ts';
import { sigilColors, sigilGrid, sigilKey } from '../platform/unionSigil.ts';

export function frigateColor(face: HullFace, paint: number): string {
  const tone = tints[paint];
  if (!tone || face.enamel === undefined) return face.color;
  const rgb = Number.parseInt(tone.slice(1), 16);
  const channel = (offset: number) => Math.min(255, Math.round(((rgb >> offset) & 255) * face.enamel!));
  return '#' + (channel(16) * 65536 + channel(8) * 256 + channel(0)).toString(16).padStart(6, '0');
}

// The same die stamps cloth in the hall and the armour plates outside.
// Run-length encode it once even on a deck full of standards.
type Band = readonly [left: number, right: number, row: number, ink: string];
const dies = new Map<string, Band[]>();
export function bands(mark: Sigil): readonly Band[] {
  const key = sigilKey(mark);
  let runs = dies.get(key);
  if (runs) return runs;
  runs = [];
  const colors = sigilColors(mark);
  for (const [y, row] of sigilGrid(mark).entries()) {
    for (let x = 0; x < row.length;) {
      let end = x + 1;
      while (row[end] === row[x]) end++;
      if (row[x] !== '0') runs.push([x, end, y, colors[Number(row[x])]!]);
      x = end;
    }
  }
  if (dies.size >= 48) dies.delete(dies.keys().next().value!);
  dies.set(key, runs);
  return runs;
}

// Broadside centres, outboard faces and usable diameters in the opening kit's
// 32-unit fleet coordinates. Use the armoured bow of Crimson and the aft
// plates of Jovian, Saturnian and Dorset, clear of their engines and drums.
const plates = [
  [12.55, 0.84, 2.74, 1.95],
  [-11.28, 0.39, 5.39, 1.94],
  [-11.37, 0, 3.36, 1.82],
  [-11.7, 0.29, 9.26, 1.3],
] as const;

export function frigateFaces(faction: number, mark?: Sigil): readonly HullFace[] {
  const { faces } = flagshipHull(faction);
  if (!mark) return faces;
  const [along, high, out, span] = plates[faction]!;
  const painted = faces.slice();
  for (const side of [-1, 1]) {
    const point = (x: number, y: number): Point => [
      along + (side * (x - 9.5) * span) / 19,
      high + ((9.5 - y) * span) / 19,
      side * out,
    ];
    for (const [start, end, row, color] of bands(mark)) {
      const a = point(start, row),
        b = point(start, row + 1),
        third = point(end, row + 1);
      painted.push({ a, b, c: third, color }, { a, b: third, c: point(end, row), color });
    }
  }
  return painted;
}

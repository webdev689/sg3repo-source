import { factions } from '../../../shared/crew/portrait.ts';
import { tints } from '../../../shared/union/catalog.ts';
import type { Sigil } from '../../../shared/union/types.ts';
import { sigilKey } from '../platform/unionSigil.ts';
import type { Point } from '../gpu/capitalHulls.ts';
import { frigateColor, frigateFaces } from '../gpu/unionPaint.ts';
import type { HullPortrait } from '../platform/union.ts';

// One static view per foundry. Send only 2D points and the palette to the page,
// keeping the same hull, paint and lit panels used by the worker's formation.
const cache = new Map<string, { key: string; model: HullPortrait }>();
export function unionPortrait(foundry: (typeof factions)[number], mark?: Sigil): HullPortrait {
  const cached = cache.get(foundry);
  const design = mark ? sigilKey(mark) : '';
  if (cached?.key === design) return cached.model;
  const hull = frigateFaces(factions.indexOf(foundry), mark);
  const inks = new Map<string, number>();
  const colors: string[][] = [];
  const project = ([x, y, z]: Point) => [Math.round(352 + x * 18 + z * 8), Math.round(164 - y * 20 + z * 11 - x * 3)];
  const depth = ([x, y, z]: Point) => y + z * 0.91 - x * 0.37;
  const list = hull.map((face) => {
    const { a, b, c, color, lit } = face;
    const key = color + !!lit + !!face.drive + face.enamel;
    if (!inks.has(key)) {
      inks.set(key, inks.size);
      colors.push(tints.map((_value, paint) => frigateColor(face, paint)));
    }
    return { z: depth(a) + depth(b) + depth(c), path: [inks.get(key)!, ...project(a), ...project(b), ...project(c)] };
  });
  const paths = Int16Array.from(list.sort((one, two) => one.z - two.z).flatMap((face) => face.path));
  const model = { foundry, colors, paths };
  cache.set(foundry, { key: design, model });
  return model;
}

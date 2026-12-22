// The painters' mesh as plain numbers, for tests that check what they draw.
import { box, face, rod } from '../render/geometry.ts';
import type { G } from '../render/g.ts';

export function capture(paint: (g: G) => void): number[] {
  const data: number[] = [];
  const g: Pick<G, 'box' | 'quad' | 'tri' | 'rod'> = {
    box: (...args) => box(data, ...args),
    rod: (...args) => rod(data, ...args),
    quad: (...args) => face(data, ...args),
    tri: (a, b, c, t) => face(data, a, b, c, null, t),
  };
  paint(g as G);
  return data;
}

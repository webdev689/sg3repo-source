// What stops a shot or a shoulder inside a city, from the same plan the painters read. Local frame, a part an axis box
// turned by its yaw. Only wall bays, shutters and barricades break; the rest is shell.
import type { Colour } from '../render/g.ts';
import { bay } from './buildings.ts';
import { stacks } from './cityYards.ts';
import { spanX, storey, type Building, type CarKind, type City } from './cityPlan.ts';
import { posts } from './cityFringe.ts';
import { checkpoint } from './cityStreets.ts';
import { parapets } from './cityRails.ts';
import { rings } from './ramparts.ts';

export interface CityPart {
  id: string;
  kind: 'shell' | 'bay';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  paint: Colour;
}
/** `[x, z, width, depth, base, top]` in the building's own frame. */
type Solid = [number, number, number, number, number, number];

export function solids(b: Building): Solid[] {
  const { w, d, form } = b,
    h = b.floors * storey;
  if (form === 'crater') return [[0, 0, 15, 15, 0, 30]];
  if (b.damage === 3) return [[0, 0, w * 0.94, d * 0.94, 0, 5]];
  switch (form) {
    case 'shed': {
      if (!b.dock) return [[0, 0, w, d, 0, 10]];
      const top = bay.base + bay.height,
        side = (w - bay.width) / 2,
        z = d / 2 - bay.depth / 2;
      return [
        [0, -bay.depth / 2, w, d - bay.depth, 0, 10],
        [0, z, w, bay.depth, top, 10],
        [-(bay.width + side) / 2, z, side, bay.depth, 0, top],
        [(bay.width + side) / 2, z, side, bay.depth, 0, top],
      ];
    }
    case 'tower':
      return [
        [0, 0, w, d, 0, 2 * storey],
        [0, 0, w * 0.8, d * 0.8, 2 * storey, h],
      ];
    case 'spire':
      return [
        [0, 0, w - 7, d - 7, 0, 10],
        [0, 0, w, d, 10, h],
      ];
    case 'plant': {
      const r = Math.min(15.5, w * 0.22, d * 0.22),
        deep = Math.min(19, d - 2 * r - 8);
      return [
        [-(w / 2 - r - 1.5), -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
        [w / 2 - r - 1.5, -d / 2 + r + 1.5, r * 1.75, r * 1.75, 0, 47],
        [0, d / 2 - deep / 2 - 2, w - 6, deep, 0, 15],
      ];
    }
    case 'hall':
      return [
        [0, 0, w - 12, d - 12, 7.2, 14],
        ...[-1, 1].flatMap((s): Solid[] =>
          [-1, 1].map((e): Solid => [s * (w / 2 - 6), e * (d / 2 - 6) * 0.6, 0.8, (d / 2 - 6) * 0.7, 0, 5.6]),
        ),
      ];
    case 'yard':
      return stacks(b)
        .filter((s) => s.n > 0)
        .map((s): Solid => [s.x, s.z, 12.1, 2.44, 0, s.n * 2.6]);
    case 'park':
      return [[0, 0, 4.6, 1.8, 0, 8]];
    case 'crane':
      return [
        [0, -(d / 2 - 1.4) * 0.2, 6, 6, 0, h + 7],
        ...Array.from({ length: b.floors }, (_, j): Solid => [
          0,
          0,
          w - 2.8,
          d - 2.8,
          (j + 1) * storey - 0.33,
          (j + 1) * storey,
        ]),
      ];
    case 'parking':
      return Array.from({ length: 4 }, (_, j): Solid => [0, 0, w, d, (j + 1) * 3.1 - 0.18, (j + 1) * 3.1 + 0.18]);
    case 'office':
    case 'slab':
    case 'row':
      return [[0, 0, w, d, 0, h]];
  }
}

const bulk: Record<CarKind, readonly [number, number, number]> = {
  car: [4.5, 1.4, 1.86],
  van: [5.6, 2.2, 2.1],
  truck: [8.4, 3.2, 2.5],
  bus: [12, 3.2, 2.6],
};

/** Every solid of a city, wall bays first and in wall order. */
export function cityParts(city: City): CityPart[] {
  const parts: CityPart[] = rings(city)
    .flat()
    .map(({ fixed, ...p }) => ({
      ...p,
      kind: fixed ? 'shell' : 'bay',
      paint: 0x858581,
    }));
  const shell = (id: string, x: number, z: number, w: number, d: number, base: number, top: number, yaw = 0) =>
    parts.push({ id, kind: 'shell', x, z, y: (base + top) / 2, w, d, h: top - base, yaw, paint: 0x858581 });
  for (const b of city.blocks.flatMap((k) => k.buildings)) {
    const yaw = (b.spin * Math.PI) / 2,
      cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    solids(b).forEach(([u, v, w, d, base, top], i) =>
      shell(`lot-${b.id}-${i}`, b.x + u * cos - v * sin, b.z + u * sin + v * cos, w, d, base, top, yaw),
    );
    if (b.dock && b.damage < 3)
      parts.push({
        id: 'shutter-' + b.id,
        kind: 'bay',
        x: b.x - (b.d / 2) * sin,
        z: b.z + (b.d / 2) * cos,
        y: bay.base + bay.height / 2,
        w: bay.width,
        h: bay.height,
        d: 0.45,
        yaw,
        paint: 0x98633d,
      });
  }
  city.cars.forEach((c, i) => {
    const [w, h, d] = bulk[c.kind];
    shell('car-' + i, c.x, c.z, w, d, 0, h, c.yaw);
  });
  posts(city).forEach((p, i) => shell('post-' + i, p.x, p.z, 1.5, 1.5, 0, 1.25, p.yaw));
  checkpoint(city).forEach((p, i) => shell('checkpoint-' + i, p.x, p.z, p.w, p.d, 0, p.h, p.yaw));
  if (spanX(city.cut)) parapets(city).forEach((p, i) => shell('parapet-' + i, p.x, p.z, p.w, p.d, 0, 1.2));
  const { x, piers, deck } = city.line;
  piers.forEach((z, i) => shell('pier-' + i, x, z, 1.9, 2.3, 0, deck - 1));
  return parts;
}

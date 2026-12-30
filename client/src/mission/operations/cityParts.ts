// What stops a shot or a shoulder inside a city, from the same plan the painters read. Local frame, a part an axis box
// turned by its yaw. Wall bays, shutters and barricades break by themselves, and most buildings and parked cars as one
// (`breakable.ts`); the rest is shell.
import type { Colour } from '../render/g.ts';
import {
  breakable,
  carOf,
  interiorPart,
  solids,
  type InteriorPart,
  type Breakable,
  type Make,
  type Solid,
} from './breakable.ts';
import { isStock } from './cityCover.ts';
import type { Loose } from './fieldFixtures.ts';
import { bay } from './buildings.ts';
import { spanX, carSize, type City } from './cityPlan.ts';
import { posts } from './cityFringe.ts';
import type { XZ } from './land.ts';
import { checkpoint } from './cityStreets.ts';
import { parapets } from './cityRails.ts';
import { cuttingDecks, cuttingSolids } from './cityCutting.ts';
import { rings } from './ramparts.ts';

export interface Built {
  readonly of: string;
  readonly make: Make;
  readonly stages: number;
}
export interface CityPart extends InteriorPart {
  id: string;
  kind: 'shell' | 'bay' | 'piece' | 'deck';
  /** The building a piece is of, and at which stages it stands. */
  built?: Built;
  loose?: Loose;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  paint: Colour;
}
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
  /** A building of its pieces, or one shell for each solid it has where nothing brings it down. */
  const raise = (of: string, at: XZ, yaw: number, breaks: Breakable | null, whole: () => Solid[]) => {
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const all = breaks ? breaks.pieces.map(([solid]) => solid) : whole();
    all.forEach(([u, v, w, d, base, top], i) => {
      shell(`${of}-${i}`, at.x + u * cos - v * sin, at.z + u * sin + v * cos, w, d, base, top, yaw);
      const solid = all[i]!;
      Object.assign(parts.at(-1)!, interiorPart(of, solid));
      if (isStock(solid)) {
        const { id, loose, paint } = solid;
        Object.assign(parts.at(-1)!, { id, loose, paint, kind: 'bay' });
      } else if (breaks)
        Object.assign(parts.at(-1)!, {
          kind: 'piece',
          built: { of, make: breaks.make, stages: breaks.pieces[i]![1] },
        });
    });
  };
  for (const b of city.blocks.flatMap((k) => k.buildings)) {
    const yaw = (b.spin * Math.PI) / 2,
      cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    raise('lot-' + b.id, b, yaw, breakable(b), () => solids(b));
    if (b.dock && b.damage < 3)
      parts.push({
        id: 'shutter-' + b.id,
        building: 'lot-' + b.id,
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
    const [w, h, d] = carSize[c.kind];
    raise('car-' + i, c, c.yaw, carOf(c.wreck, carSize[c.kind]), () => [[0, 0, w, d, 0, h]]);
  });
  posts(city).forEach((p, i) => shell('post-' + i, p.x, p.z, 1.5, 1.5, 0, 1.25, p.yaw));
  checkpoint(city).forEach((p, i) => shell('checkpoint-' + i, p.x, p.z, p.w, p.d, 0, p.h, p.yaw));
  if (spanX(city.cut)) {
    // Those along the cutting stand out over it as far as its buttresses do, so they go on down to its bed: a head that
    // comes up a ramp beside the wall would catch under one.
    parapets(city).forEach((p, i) => shell('parapet-' + i, p.x, p.z, p.w, p.d, p.w > p.d ? 0 : -city.cut.depth, 1.2));
    cuttingDecks(city).forEach(([x, z, w, d, low, high], i) => {
      shell('cutting-deck-' + i, x, z, w, d, low, high);
      parts.at(-1)!.kind = 'deck';
    });
    cuttingSolids(city).forEach(({ solid: [x, z, w, d, low, high], yaw }, i) =>
      shell('cutting-' + i, x, z, w, d, low, high, yaw),
    );
  }
  const { x, piers, deck } = city.line;
  piers.forEach((z, i) => shell('pier-' + i, x, z, 1.9, 2.3, 0, deck - 1));
  return parts;
}

// The same flights, holes, landings and fittings feed movement and drawing. The smallest tier of a tower
// sets the stairwell once. Losing its crown cannot move any of the flights below the break.
import type { Solid } from './breakable.ts';
import { storey, type Building } from './cityPlan.ts';
import { hash } from './facades.ts';
import { cityRoom, furnish, townRoom, type Room } from './interiors.ts';
import { envelope, type Aperture } from './apertures.ts';
import type { Lot } from './townPlan.ts';

export interface Floor {
  readonly room: Room;
  readonly base: number;
  readonly walls: Solid[];
  readonly windows: readonly Aperture[];
  readonly slab: Solid[];
  readonly guards: Solid[];
  readonly flight?: Solid;
  readonly open: boolean;
}

/** How thick a floor is. */
export const PLATE = 0.24;

export const lostFloors = (form: Building['form']) =>
  form === 'tower' || form === 'slab' ? 2 : form === 'office' ? 1 : 0;

/** Storeys, counted up from the street, at which the silhouette changes. */
export function towerShape({ seed, floors }: Building) {
  const form = Math.floor(hash(seed, 6) * 4),
    foot = 2 + Math.floor(hash(seed, 7) * 2),
    above = floors - foot,
    neck = foot + Math.round(above / 1.35),
    low = foot + Math.round(above / 1.5),
    step = Math.round(above / 3);
  return { form, foot, neck, low, step };
}

export const promenade = (b: Building) => 3 + Math.round(0.6 * b.floors);

type Size = Pick<Room, 'w' | 'd' | 'z'>;
const tier = (b: Building, room: Room, i: number): Size => {
  const { w, d } = b;
  if (b.form === 'spire' && i >= 3)
    return i < promenade(b) ? { w: w - 6, d: d - 6, z: 0 } : { w: w - 12, d: d - 10.8, z: 0 };
  if (b.form !== 'tower') return room;
  const { form, foot, neck, low, step } = towerShape(b);
  if (i < foot) return room;
  if (form === 1) {
    // The two blades share their central passage. The street blade stops short of the crown.
    const depth = d * 0.44;
    return i < low ? { w: w * 0.8, d: depth * 1.86, z: 0 } : { w: w * 0.8, d: depth, z: -depth * 0.43 };
  }
  const k =
    form === 0
      ? i < neck
        ? 0.8
        : 0.8 * 0.74
      : form === 2
        ? 0.92 - Math.min(2, Math.floor((i - foot) / step)) * 0.19
        : 0.78;
  return { w: w * k, d: d * k, z: 0 };
};

export function shedHeight(b: Building) {
  return 9.2 + hash(b.seed, 21) * 3.4;
}

interface Well {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Four rectangles meet at the edges of the flight, leaving both full-width landings intact. */
function plate({ w, d, z }: Size, y: number, well?: Well, torn = false): Solid[] {
  const slab = (x: number, v: number, wide: number, deep: number): Solid =>
    Object.assign([x, v, wide, deep, y - PLATE, y] as Solid, { ceiling: true });
  // Torn roofs lose the street corner, keeping a contiguous rear and stair-side canopy.
  if (torn) return [slab(-w / 4, z, w / 2, d), slab(w / 4, z - d / 4, w / 2, d / 2)];
  if (!well) return [slab(0, z, w, d)];
  const panels: Solid[] = [];
  for (const side of [-1, 1]) {
    const wide = (w - well.w) / 2 - side * well.x,
      deep = (d - well.d) / 2 - side * (well.z - z);
    panels.push(slab((side * (w - wide)) / 2, z, wide, d), slab(well.x, z + (side * (d - deep)) / 2, well.w, deep));
  }
  return panels;
}

function levels(
  lobby: Room,
  sizes: Size[],
  count: number,
  rise: number,
  open: boolean,
  roofed: boolean,
  top: number,
  torn = false,
  form?: Building['form'],
): Floor[] {
  const narrow = Math.min(...sizes.map(({ w }) => w)),
    end = Math.min(...sizes.map(({ z, d }) => z + d / 2)),
    back = Math.max(...sizes.map(({ z, d }) => z - d / 2)),
    well = { x: -Math.min(3.5, narrow / 2 - 1.82), z: (end + back) / 2, w: 2.4, d: Math.min(5.6, end - back - 3.84) };
  return sizes.slice(0, count).map((size, i): Floor => {
    const { w, z, d } = size;
    const last = i === count - 1,
      base = i ? rise * i : 0.12,
      next = last ? top : rise * (i + 1);
    const room = {
      ...lobby,
      w,
      d,
      z,
      height: next - PLATE - base,
      fittings: i || open ? furnish(size, lobby.seed, lobby.use, i, open, form) : lobby.fittings,
    };
    const { walls, windows } = envelope(room, i, open, torn);
    const { x, z: v, w: wide, d: run } = well,
      guards: Solid[] = [];
    if (count > 1) {
      for (const side of [-1, 1])
        guards.push([x + side * (wide / 2 + 0.08), v, 0.16, run, 0, last ? 1.1 : next - base]);
      if (last) guards.push([x, v + run / 2 - 0.08, wide, 0.16, 0, 1.1]);
    }
    return {
      room,
      base,
      walls,
      windows,
      guards,
      open,
      slab: last ? (roofed ? plate(size, top, undefined, torn) : []) : plate(size, next, well),
      ...(!last && { flight: Object.assign([x, v, wide, run, base, next] as Solid, { stair: -1 as const }) }),
    };
  });
}

/** The parking roof and the working platform under the crane are outdoor floors. */
export function cityFloors(b: Building): Floor[] {
  if (b.damage === 3) return [];
  const { form, floors, seed } = b;
  const open = form === 'parking' || form === 'crane' || form === 'hall';
  const inset = form === 'crane' ? 2.8 : form === 'hall' ? 12 : 0;
  const lobby: Room | undefined = open
    ? {
        w: b.w - inset,
        d: b.d - inset,
        z: 0,
        height: 3.1,
        seed,
        door: 0,
        dock: false,
        use: form === 'hall' ? 'market' : 'freight',
        fittings: [],
      }
    : cityRoom(b);
  if (!lobby) return [];
  const full = form === 'parking' ? 5 : form === 'crane' ? floors + 1 : floors;
  const count = full - (b.damage === 2 ? lostFloors(form) : 0);
  const rise =
    form === 'parking'
      ? 3.1
      : form === 'hall'
        ? 3.18
        : form === 'shed'
          ? shedHeight(b) / full
          : form === 'plant'
            ? 15 / full
            : storey;
  return levels(
    lobby,
    Array.from({ length: full }, (_, i) => tier(b, lobby, i)),
    count,
    rise,
    open,
    form !== 'parking' && form !== 'crane' && form !== 'hall',
    rise * count,
    b.damage === 2,
    b.form,
  );
}

export function dispatchFloors(room: Room): Floor[] {
  return levels(room, [room], 1, 4.4, false, true, 4.4);
}

export function townFloors(lot: Lot, size: readonly [number, number, number], torn = false): Floor[] {
  const lobby = townRoom(lot, size);
  if (!lobby) return [];
  const height = lot.kind === 'tower' ? 9.7 : lot.kind === 'hall' ? 6.4 : size[2],
    full = lot.kind === 'tower' ? 3 : lot.kind === 'cabin' ? 1 : 2,
    rise = height / full,
    count = torn ? 1 : full;
  return levels(
    lobby,
    Array.from({ length: full }, () => lobby),
    count,
    rise,
    false,
    !torn,
    rise * count,
    torn || lot.broken,
  );
}

/** Walls, side guards and furnishings are relative to the deck. Slabs and flights already use lot heights. */
export function floorSolids(all: readonly Floor[]): Solid[] {
  const first = all[0]!;
  const parts: Solid[] = [[0, first.room.z, first.room.w, first.room.d, 0, first.base]];
  for (const { walls, guards, base, room, slab, flight } of all) {
    for (const part of [...walls, ...room.fittings.map(({ solid }) => solid), ...guards]) {
      const [x, z, w, d, low, high] = part;
      const copy: Solid = [x, z, w, d, low + base, high + base];
      if (part.storage) Object.assign(copy, { storage: part.storage, storey: part.storey ?? 0 });
      parts.push(copy);
    }
    if (flight) parts.push(flight);
    parts.push(...slab);
  }
  return parts;
}

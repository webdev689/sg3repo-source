// What stands inside a building, on the very flights and slabs a soldier walks. By them it is dressed in full. From
// across a street it is the plain shape of all that stops a round, so an opening never looks emptier than it is.
import { colony, type Colony } from './colony.ts';
import { drawWindows } from './apertures.ts';
import { dressRoom, furnishing } from './furnishings.ts';
import { casing, lining, livedIn, seams, skirting } from './roomFinish.ts';
import type { Solid } from './breakable.ts';
import type { Floor } from './storeys.ts';
import { tone } from './ecology.ts';
import type { Room } from './interiors.ts';
import type { Colour } from '../render/g.ts';
import { roomLight } from './roomLight.ts';
import { castConcrete, filterKit, coal, frame, lamp, steel, trim, yellow } from './siteKit.ts';

/** How much of a building's inside is drawn: none of it, the outlines of what stops a round, for one who sees it
 *  through a window some streets off, the plain shapes themselves, or all its dressing. */
export type Inside = 'none' | 'outlines' | 'plain' | 'dressed';

/** The frame of the street door, which the outside shows as well. From `afar` it is no more than its face. */
export function doorway(c: Colony, { w, d, z, height, door, dock }: Room, base: number, lit: boolean, afar = false) {
  const front = z + d / 2,
    top = base + height;
  const post = (x: number, y0: number, y1: number, wide: number, deep: number, col: Colour) => {
    const v = front + deep / 2;
    if (afar) c.quad([x - wide / 2, y0, v], [x + wide / 2, y0, v], [x + wide / 2, y1, v], [x - wide / 2, y1, v], col);
    else c.box(x, (y0 + y1) / 2, front, wide, y1 - y0, deep, col);
  };
  post(0, top - 0.24, top, w, 0.34, steel);
  for (const s of [-1, 1]) {
    // A centimetre into the opening, off the end of the wall, and as far under the lintel's top.
    const x = (s * (door + 0.16)) / 2;
    post(x, base, top - 0.01, 0.18, 0.38, frame);
    if (dock) post(s * 3.12, base, base + 3.16, 0.2, 0.38, steel);
    if (!afar) c.box(x, base + 1.89, front + 0.2, 0.11, 0.48, 0.02, lit ? lamp : trim);
  }
}

/** The door's guards, lamps and marks, for whoever stands before it. */
function threshold(c: Colony, { d, z, height, door, use }: Room, lit: boolean) {
  const { box, accent, quad } = c;
  const front = z + d / 2;
  const strip = use === 'plant' || use === 'freight' ? yellow : accent;
  for (const s of [-1, 1]) {
    const edge = s * (door / 2 + 0.16);
    box(edge, 0.28, front + 0.024, 0.31, 0.56, 0.46, steel);
    for (const level of [0.23, 0.36]) box(edge, level, front + 0.26, 0.26, 0.076, 0.038, strip);
    box(edge, 1.35, front + 0.185, 0.25, 0.51, 0.13, coal);
    box(edge, 1.45, front + 0.26, 0.16, 0.16, 0.045, lit ? lamp : strip);
    box(edge, 1.28, front + 0.26, 0.14, 0.04, 0.04, trim);
    box(s * (door / 2 - 0.28), 0.018, front - 0.42, 0.1, 0.02, 0.81, strip);
  }
  const [u, v, low] = [door / 2, front + 0.19, height - 0.22];
  quad([-u, low, v], [u, low, v], [u, low + 0.08, v], [-u, low + 0.08, v], strip);
}

/** Translate within this pen, preserving damage and collapse filters already on it. What stands there in a frame of its
 *  own, as a car does, starts from the deck too. */
export function onDeck(c: Colony, y: number, paint?: ReturnType<typeof roomLight>['paint']) {
  const deck = filterKit(c, (raw) => ({
    box: (x, a, z, w, h, d, col, ...rest) => raw.box(x, a + y, z, w, h, d, paint ? paint(x, a, z, col) : col, ...rest),
    bar: (a, b, ...rest) => raw.bar([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], ...rest),
    quad: (a, b, d, e, col) =>
      raw.quad(
        [a[0], a[1] + y, a[2]],
        [b[0], b[1] + y, b[2]],
        [d[0], d[1] + y, d[2]],
        [e[0], e[1] + y, e[2]],
        paint ? paint((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, (a[2] + d[2]) / 2, col) : col,
      ),
    tri: (a, b, d, col) => raw.tri([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], [d[0], d[1] + y, d[2]], col),
  }));
  return colony({ ...deck, p: (u, v, w) => c.p(u, v + y, w) }, c.terrain, c.cleared);
}

/** Closed risers, tread nosings and handrails between the two cheeks of the stair. The collision
 * ramp passes through the middle of each tread so the eye never bobs on individual steps. */
function steps(c: Colony, flight: Solid, detailed: boolean) {
  const [x, z, w, d, base, top] = flight;
  const n = Math.ceil((top - base) / 0.19),
    run = d / n,
    rise = (top - base) / n,
    left = x - w / 2,
    right = x + w / 2,
    front = z + d / 2,
    back = z - d / 2;
  const tread = (v: number, y: number, end: number, h: number, col: Colour) =>
    c.quad([left, y, v], [right, y, v], [right, h, end], [left, h, end], col);
  for (let i = 0; i < n; i++) {
    const v = front - run * i,
      y = base + rise * (i + 0.5);
    tread(v, Math.max(base, y - rise), v, y, frame);
    tread(v, y, v - run, y, i % 2 ? 0x7a8582 : 0x8d9491);
    if (detailed || i % 5 === 0) tread(v, y + 0.003, v - 0.043, y + 0.003, i % 5 ? trim : yellow);
  }
  tread(back + 0.01, top - rise / 2, back + 0.01, top, frame);
  tread(back, top - 0.16, front, base - 0.16, steel);
  for (const side of [-1, 1]) {
    const u = x + side * (w / 2 - 0.075);
    c.bar([u, base + 0.89, front], [u, top + 0.89, back], 0.046, yellow, 4);
    if (detailed)
      for (const end of [0, 1]) {
        const y = end ? top : base,
          v = end ? back : front;
        c.bar([u, y, v], [u, y + 0.9, v], 0.042, steel, 4);
      }
  }
}

const shade = (c: Colony, lit: boolean) => tone(c.paint, 0x2b3538, lit ? 0.44 : 0.74);

/** A flight as one slope between its two landings. */
function slope(c: Colony, [x, z, w, d, low, high]: Solid) {
  const [u, v] = [w / 2, d / 2];
  c.quad([x - u, low, z + v], [x + u, low, z + v], [x + u, high, z - v], [x - u, high, z - v], steel);
}

export function drawInside(
  c: Colony,
  floors: readonly Floor[],
  lit: boolean,
  inside: Inside,
  eye?: number,
  rail?: (storey: number) => Colour,
) {
  if (inside === 'none' || !floors.length) return;
  if (inside === 'dressed') drawFloors(c, floors, lit, eye, false, rail);
  else plainFloors(c, floors, lit, inside === 'outlines', rail);
}

/** All that stops a round behind the outer walls, with no more faces than it takes. An open floor has no such walls, so
 *  its slabs are drawn as thick as they are. */
function plainFloors(
  c: Colony,
  floors: readonly Floor[],
  lit: boolean,
  outlines: boolean,
  rail = (_: number): Colour => steel,
) {
  const plate = lit ? 0x4e575a : 0x393937,
    wall = shade(c, lit);
  /** What stands on a floor: its front, its ends and its top, or one sheet from corner to corner, as wide as it is from
   *  the street and as deep as it is from the side. */
  const stand = (base: number, [x, z, w, d, low, high]: Solid, col: Colour) => {
    const [y0, y1] = [base + low, base + high],
      [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    const upright = (ax: number, az: number, bx: number, bz: number) =>
      c.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], col);
    if (outlines) return upright(x0, z0, x1, z1);
    upright(x0, z1, x1, z1);
    upright(x0, z0, x0, z1);
    upright(x1, z0, x1, z1);
    sheet(c, x, z, w, d, y1, col);
  };
  for (const [i, { base, room, walls, guards, slab, flight, open }] of floors.entries()) {
    if (!i || !open) sheet(c, 0, room.z, room.w, room.d, base, i ? plate : 0x42494a);
    if (open) {
      for (const part of walls) stand(base, part, rail(i));
      for (const [x, z, w, d, low, high] of slab) c.box(x, (low + high) / 2, z, w, high - low, d, plate);
    }
    for (const [x, z, , d, low, high] of guards) {
      const [a, b] = [z - d / 2, z + d / 2];
      if (d > 0.16) c.quad([x, base + low, a], [x, base + low, b], [x, base + high, b], [x, base + high, a], wall);
    }
    if (flight) slope(c, flight);
    for (const { type, solid } of room.fittings) stand(base, solid, type === 'partition' ? wall : steel);
  }
}

/** The top of a slab. */
export function sheet(c: Colony, x: number, z: number, w: number, d: number, y: number, col: Colour) {
  c.quad(
    [x - w / 2, y, z - d / 2],
    [x + w / 2, y, z - d / 2],
    [x + w / 2, y, z + d / 2],
    [x - w / 2, y, z + d / 2],
    col,
  );
}

/** Every storey as a soldier in it sees it. Only those near `eye`, the height they stand at, get their small things. */
export function drawFloors(
  c: Colony,
  floors: readonly Floor[],
  lit: boolean,
  eye?: number,
  compact = false,
  rail = (_: number): Colour => steel,
) {
  const first = floors[0]!;
  c.box(0, first.base / 2, first.room.z, first.room.w, first.base, first.room.d, 0x42494a);
  for (const [i, floor] of floors.entries()) {
    const { base, room, walls, guards, slab, flight, open, windows } = floor;
    const detailed = eye === undefined ? i < 3 : Math.abs(base + 1.6 - eye) < 6.6;
    const lights = detailed && !compact && !open ? roomLight(floor) : undefined;
    const here = onDeck(c, base, lights?.paint);
    // Build the real fixtures first, so dark lamps and missing slabs contribute nothing.
    if (detailed && !compact) seams(here, slab, room, first.flight, i, lit, lights);
    const wall = open ? rail(i) : lining(c, room, i, lit);
    if (!i && compact) doorway(c, room, base, lit);
    if (!i && !open && detailed) threshold(here, room, lit);
    for (const part of walls) {
      const [x, v, wide, deep, low, high] = part;
      here.box(x, (low + high) / 2, v, wide, high - low, deep, wall);
      if (detailed && !open && !compact) skirting(here, part, room, lit);
    }
    drawWindows(here, windows, detailed && !compact, i);
    const plate = lit ? 0x4e575a : 0x393937;
    const slabColour = open || room.use === 'plant' ? castConcrete(plate) : plate;
    for (const [x, v, wide, deep, low, high] of slab) c.box(x, (low + high) / 2, v, wide, high - low, deep, slabColour);
    // A casing hides where a guard meets the slab's edge. With none, the guard stands a centimetre proud of it.
    const proud = compact ? 0.02 : 0;
    for (const [x, v, wide, deep, low, high] of guards)
      here.box(x, (low + high) / 2, v, wide + proud, high - low, deep + proud, shade(c, lit));
    if (flight && !detailed) slope(c, flight);
    else if (flight) steps(c, flight, !compact);
    for (const { type, solid } of room.fittings) {
      if (detailed && (!compact || solid.storage)) furnishing(here, type, solid, room, i, lit);
      else here.box(solid[0], (solid[5] + solid[4]) / 2, solid[1], solid[2], solid[5] - solid[4], solid[3], steel);
    }
    if (!detailed) continue;
    if (compact) {
      if (slab.length) here.box(1.1, room.height - 0.06, room.z, 1.2, 0.08, 0.2, lit ? lamp : steel);
      continue;
    }
    livedIn(here, room, i, lit);
    dressRoom(here, room, i, lit);
    if (first.flight) casing(here, floor, first.flight, i, lit);
  }
}

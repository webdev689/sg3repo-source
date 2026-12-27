// What is left of a painter's work once the rooms behind it are real. All it laid inside the walls goes, an opening is
// cut clean out of whatever lies across it, and what stands outside keeps its foot on the ground. The floor plan's own
// walls then take the colours the painter had closed each side with, so a building looks alike from any distance.
import type { Colour, Point } from '../render/g.ts';
import {
  around,
  axes,
  meets,
  moved,
  outside,
  TOUCH,
  trimmed,
  turned,
  within,
  type Block,
  type Order,
} from './blocks.ts';
import { colony, type Colony } from './colony.ts';
import { outerWalls, type Coat } from './outerWalls.ts';
import { doorway } from './roomArt.ts';
import { filterKit, type Raw } from './siteKit.ts';
import { PLATE, type Floor } from './storeys.ts';

/** How far before a window stays clear, how far before an opening one walks through, and how high a door is cut. */
const REACH = 1.54,
  STEP = 3.8,
  DOOR = 2.54;
/** What is left beside a room is drawn if it is this thick, and beside an opening if it is a piece to look at. */
const [SKIN, PIECE] = [0.04, 0.16];
/** A painted window or a poster that is cut keeps only what is at least this wide and high, a bar only an end this
 *  long, and an upright over some storeys only what is this long. */
const [SCRAP, END, STUB] = [0.9, 1.5, 3];
/** From afar a face narrower than this is not worth drawing. */
const NARROW = 0.2;
/** A painter's wall this far behind the real one still gives it its colour. */
const BEHIND = 0.75;

/** The storeys that share one outline, as the space inside their walls. It takes in the slab they stand on, and where
 *  the roof is gone it has no end. */
function spaces(floors: readonly Floor[]): Block[] {
  const all: Block[] = [];
  for (const [i, { room, base }] of floors.entries()) {
    const top = floors[i + 1]?.base ?? floors.at(-1)!.slab[0]?.[5] ?? Infinity,
      low = i ? base - PLATE : -Infinity;
    const now: Block = [-room.w / 2, low, room.z - room.d / 2, room.w / 2, top, room.z + room.d / 2];
    const last = all.at(-1);
    if (last && [0, 2, 3, 5].every((k) => last[k] === now[k])) all[all.length - 1] = moved(last, 4, top);
    else all.push(now);
  }
  return all;
}

/** What must stay clear before each opening, right before it (`near`) and for as far as one steps out of it, and what
 *  is cut from a thing that stands in it. */
function openings(floors: readonly Floor[]) {
  const all: { near: Block; clear: Block; cut: Block }[] = [];
  const add = (x0: number, x1: number, y0: number, y1: number, face: number, side: number, reach: number) => {
    const inner = face - side * 0.4,
      block = (far: number): Block => [x0, y0, Math.min(inner, far), x1, y1, Math.max(inner, far)];
    all.push({ near: block(face + side * REACH), clear: block(face + side * reach), cut: block(side * Infinity) });
  };
  for (const [i, { room, base, windows }] of floors.entries()) {
    const face = (side: number) => room.z + (side * room.d) / 2;
    if (!i && room.door) add(-room.door / 2, room.door / 2, base, base + DOOR, face(1), 1, STEP);
    for (const { x, width, sill, head, side } of windows)
      add(x - width / 2, x + width / 2, base + sill, base + head, face(side), side, i || sill ? REACH : STEP);
  }
  const last = floors.at(-1)!;
  if (last.slab.length === 2) {
    // The street corner of a torn roof lies open to the sky.
    const { w, d, z } = last.room,
      corner: Block = [0, last.slab[0]![4], z, w / 2, Infinity, z + d / 2];
    all.push({ near: corner, clear: corner, cut: corner });
  }
  return all;
}

/** A kit to draw a building's outside with, and `close`, which then stands the plan's own walls and door in it. One
 *  that is not `fine` is for the distance: it leaves out the small things and every face that nobody sees. */
export function carving(
  c: Colony,
  floors: readonly Floor[],
  fine: boolean,
): { kit: Colony; close: (lit: boolean) => void } {
  const rooms = spaces(floors),
    ways = openings(floors),
    [first] = floors,
    ground = first!.base,
    ceiling = ground + first!.room.height,
    coats: Coat[][] = [[], [], [], []];

  /** Whether a room's space takes in a thing that begins at `y`. What lies on the topmost slab stays. */
  const under = (room: Block, y: number) => y < room[4] - PLATE - TOUCH;
  const remember = (b: Block, room: Block, col: Colour) => {
    const back = [room[5] - b[5], room[3] - b[3], b[2] - room[2], b[0] - room[0]];
    for (const [side, by] of back.entries()) {
      if (by < -0.03 || by > BEHIND) continue;
      const k = side % 2 ? 2 : 0;
      const [u0, u1] = [Math.max(b[k], room[k]), Math.min(b[k + 3]!, room[k + 3]!)],
        [y0, y1] = [Math.max(b[1], room[1]), Math.min(b[4], room[4])];
      if (u1 - u0 > 0.5 && y1 - y0 > 0.5) coats[side]!.push({ u0, u1, y0, y1, back: by, col });
    }
  };
  /** What is left of a piece, or the piece itself. `size` is the block round it, `take` gives what of one part of it
   *  lies outside a block, and an opening is taken out along `order`. */
  const left = <Part>(
    whole: Part,
    size: Block,
    take: (part: Part, b: Block, order: Order, least: number) => readonly Part[],
    order: Order,
  ) => {
    let parts: readonly Part[] = [whole];
    if (size[4] > ground + 0.01)
      for (const room of rooms)
        if (under(room, size[1]) && meets(size, room))
          parts = parts.flatMap((part) => take(part, room, [2, 0, 1], SKIN));
    for (const { clear, cut } of ways)
      if (meets(size, clear))
        parts = parts.flatMap((part) =>
          take(part, clear, order, PIECE)[0] === part ? [part] : take(part, cut, order, PIECE),
        );
    return parts;
  };
  /** Whether what a window leaves of a piece is worth drawing: of an upright over some storeys only what is long, and
   *  of a painted window or a poster only what is large or stands on the ground. */
  const shows = (part: Block, whole: Block, least = 0) => {
    const long = (b: Block, k: 0 | 1 | 2) => b[k + 3]! - b[k];
    if (long(whole, 1) > 2 * STUB && Math.min(long(whole, 0), long(whole, 2)) < 1.5) return long(part, 1) > STUB;
    return part[1] < ground + 0.3 || axes.every((k) => long(part, k) >= Math.min(least, long(whole, k) * 0.9));
  };
  /** The faces of a cut box that one can tell from afar and that do not lie against a room. */
  const faces = (raw: Raw, b: Block, col: Colour) => {
    for (const k of axes) {
      const [i, j] = axes.filter((axis) => axis !== k) as [0 | 1 | 2, 0 | 1 | 2];
      if (Math.min(b[i + 3]! - b[i], b[j + 3]! - b[j]) < NARROW) continue;
      for (const side of [k, k + 3]) {
        const at = b[side]!;
        if (rooms.some((room) => at === room[k] || at === room[k + 3])) continue;
        const corner = (u: number, v: number) => axes.map((axis) => (axis === k ? at : b[axis === i ? u : v]!));
        const [p, q, r, s] = [corner(i, j), corner(i + 3, j), corner(i + 3, j + 3), corner(i, j + 3)];
        raw.quad(...([p, q, r, s] as unknown as [Point, Point, Point, Point]), col);
      }
    }
  };
  const flat = (raw: Raw, points: readonly Point[], col: Colour) => {
    const whole = around(points);
    for (const part of left(points, whole, trimmed, [0, 1, 2])) {
      if (part !== points && !shows(around(part), whole, SCRAP)) continue;
      const [a] = part;
      for (let i = 1; i < part.length - 1; i += 2)
        if (part[i + 2]) raw.quad(a!, part[i]!, part[i + 1]!, part[i + 2]!, col);
        else raw.tri(a!, part[i]!, part[i + 1]!, col);
    }
  };
  const kit = colony(
    filterKit(c, (raw) => ({
      box(x, y, z, w, h, d, col, spin, pitch, roll) {
        if (spin || pitch || roll) {
          const block = turned([x, y, z], [w, h, d], spin ?? 0, pitch ?? 0, roll ?? 0),
            spot: Block = [x, y, z, x, y, z],
            { room } = first!;
          // Loose rubble before a wall would hide what stands in its openings, and it stops nobody.
          const loose = y <= ceiling && Math.abs(x) < room.w / 2 + 2.5 && Math.abs(z - room.z) < room.d / 2 + STEP;
          if (loose || rooms.some((space) => under(space, y) && meets(spot, space))) return;
          if (!ways.some(({ clear }) => meets(block, clear))) raw.box(x, y, z, w, h, d, col, spin, pitch, roll);
          return;
        }
        const whole: Block = [x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2];
        for (const room of rooms) if (under(room, whole[1]) && meets(whole, room)) remember(whole, room, col);
        for (const part of left(whole, whole, outside, [1, 0, 2])) {
          const [x0, y0, z0, x1, y1, z1] = part;
          if (part === whole) raw.box(x, y, z, w, h, d, col);
          else if (!shows(part, whole)) continue;
          else if (fine) raw.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col);
          else faces(raw, part, col);
        }
      },
      tri(a, b, d, col) {
        flat(raw, [a, b, d], col);
      },
      quad(a, b, d, e, col) {
        flat(raw, [a, b, d, e], col);
      },
      bar(a, b, r, col, n) {
        const run = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        let parts: (readonly [number, number])[] = [[0, 1]];
        // Its middle would hang between two windows, and a loose end beside one.
        const lose = (span: readonly [number, number] | null) => {
          if (span)
            parts = parts.flatMap(([from, to]) =>
              [[from, Math.min(to, span[0])] as const, [Math.max(from, span[1]), to] as const].filter(
                ([p, q]) => (p === 0 || q === 1) && (q - p) * run > END,
              ),
            );
        };
        const low = Math.min(a[1], b[1]);
        for (const room of rooms) if (under(room, low)) lose(within(a, b, 0, room));
        // One walks round a post, and what stands at the rim of a torn roof's open corner stays.
        const post = a[0] === b[0] && a[2] === b[2];
        for (const { near, clear } of ways) lose(within(a, b, clear[4] < Infinity ? r : 0, post ? near : clear));
        const at = (t: number): Point =>
          t === 0 ? a : t === 1 ? b : (axes.map((k) => a[k] + (b[k] - a[k]) * t) as unknown as Point);
        for (const [from, to] of parts) raw.bar(at(from), at(to), r, col, n);
      },
    })),
    c.terrain,
    c.cleared,
  );
  const close = (lit: boolean) => {
    outerWalls(c, floors, coats, fine);
    doorway(c, first!.room, ground, lit, !fine);
  };
  // An awning hangs clear of the openings of a whole home, and over those of a broken one its cloth is all there is.
  return { kit: { ...kit, awning: c.awning }, close };
}

// The outer face of a building's real walls, laid over the plan's own by a hair and up to the top of the roof's slab.
import type { Colour } from '../render/g.ts';
import { drawWindows } from './apertures.ts';
import { TOUCH } from './blocks.ts';
import type { Colony } from './colony.ts';
import { walls } from './facades.ts';
import { sheet } from './roomArt.ts';
import { steel } from './siteKit.ts';
import { PLATE, type Floor } from './storeys.ts';

/** A stretch of wall on one side of a building: along it, and up. */
interface Panel {
  readonly u0: number;
  readonly u1: number;
  readonly y0: number;
  readonly y1: number;
}
/** What a painter had closed that side with, and how far behind the real wall it lay. */
export interface Coat extends Panel {
  readonly back: number;
  readonly col: Colour;
}
type Sides<T> = readonly [front: T[], right: T[], back: T[], left: T[]];

const size = ({ u0, u1, y0, y1 }: Panel) => (u1 - u0) * (y1 - y0);
const flush = (a: number, b: number) => Math.abs(a - b) < TOUCH;

/** Panels that stand on each other become one, so a window's post runs from the street to the roof. */
function stacked(panels: readonly Panel[]): Panel[] {
  const all: Panel[] = [];
  for (const panel of panels) {
    const under = all.findIndex((p) => flush(p.u0, panel.u0) && flush(p.u1, panel.u1) && flush(p.y1, panel.y0));
    if (under < 0) all.push(panel);
    else all[under] = { ...all[under]!, y1: panel.y1 };
  }
  return all;
}

/** What of a panel each coat covers, the nearest first, and what none does. */
function painted(panel: Panel, coats: readonly Coat[], own: Colour, lay: (part: Panel, col: Colour) => void) {
  let open = [panel];
  for (const coat of coats) {
    const next: Panel[] = [];
    for (const part of open) {
      const { u0, u1, y0, y1 } = part,
        [a, b] = [Math.max(u0, coat.u0), Math.min(u1, coat.u1)],
        [low, high] = [Math.max(y0, coat.y0), Math.min(y1, coat.y1)];
      if (b - a < TOUCH || high - low < Math.min(0.3, (y1 - y0) / 2)) {
        next.push(part);
        continue;
      }
      // A sliver over or beside a coat takes its colour with it.
      const [left, right] = [a - u0 < 0.1 ? u0 : a, u1 - b < 0.1 ? u1 : b],
        [foot, head] = [low - y0 < 0.3 ? y0 : low, y1 - high < 0.3 ? y1 : high];
      lay({ u0: left, u1: right, y0: foot, y1: head }, coat.col);
      if (foot > y0) next.push({ u0, u1, y0, y1: foot });
      if (head < y1) next.push({ u0, u1, y0: head, y1 });
      if (left > u0) next.push({ u0, u1: left, y0: foot, y1: head });
      if (right < u1) next.push({ u0: right, u1, y0: foot, y1: head });
    }
    open = next;
    if (!open.length) return;
  }
  for (const part of open) lay(part, own);
}

/** Draws them in the colours the painter had, `coats`, side by side: front, right, back and left. */
export function outerWalls(c: Colony, floors: readonly Floor[], coats: readonly Coat[][], framed: boolean) {
  for (const list of coats) list.sort((a, b) => a.back - b.back);
  const widest = coats.map((list) => [...list].sort((a, b) => size(b) - size(a))[0]);
  const same = (i: number, j: number) => {
    const [a, b] = [floors[i]?.room, floors[j]?.room];
    return a && b && a.w === b.w && a.d === b.d && a.z === b.z;
  };
  let tier: Sides<Panel> = [[], [], [], []];
  for (const [i, { base, room, walls: posts, slab, windows }] of floors.entries()) {
    const last = i === floors.length - 1,
      [w, d, z] = [room.w / 2, room.d / 2, room.z];
    const add = (side: number, u0: number, u1: number, y0: number, y1: number) => tier[side]!.push({ u0, u1, y0, y1 });
    // A storey of the same outline covers the edge of the slab it stands on. Nothing covers a roof's or a terrace's.
    const torn = last && slab.length > 1,
      lid = torn || same(i, i + 1) ? 0 : PLATE,
      foot = i && same(i, i - 1) ? base - PLATE : i ? base : 0;
    for (const [x, v, wide, , low, high] of posts) {
      const y0 = low ? base + low : foot,
        y1 = base + high + (high > room.height - TOUCH ? lid : 0);
      // A side wall runs the whole depth of the room, and its middle is the room's.
      if (v === z) add(x > 0 ? 1 : 3, z - d, z + d, y0, y1);
      else add(v > z ? 0 : 2, x - wide / 2, x + wide / 2, y0, y1);
    }
    if (torn)
      // The edges of its two pieces.
      for (const [x, v, wide, deep, low, high] of slab) {
        if (flush(v + deep / 2, z + d)) add(0, x - wide / 2, x + wide / 2, low, high);
        if (flush(x + wide / 2, w)) add(1, v - deep / 2, v + deep / 2, low, high);
        if (flush(v - deep / 2, z - d)) add(2, x - wide / 2, x + wide / 2, low, high);
        if (flush(x - wide / 2, -w)) add(3, v - deep / 2, v + deep / 2, low, high);
      }
    if (last || !same(i, i + 1)) {
      const f = walls(c, w, d, 0, z);
      for (const [side, panels] of tier.entries())
        for (const panel of stacked(panels))
          painted(
            panel,
            coats[side]!,
            widest[side]?.col ?? widest.find((coat) => coat)?.col ?? c.wallTint,
            // Seen from outside, a right hand or a back wall runs the other way.
            ({ u0, u1, y0, y1 }, col) => {
              const [a, b] =
                side === 0 ? [u0, u1] : side === 1 ? [z - u1, z - u0] : side === 2 ? [-u1, -u0] : [u0 - z, u1 - z];
              // What one can stand before is a box, whose faces show their plates and wear.
              if (framed && y0 < TOUCH) f.slab(side, (a + b) / 2, y1 / 2, 0, b - a, y1, 0.02, col);
              else f.pane(side, a, b, y0, y1, 0.01, col);
            },
          );
      tier = [[], [], [], []];
      for (const [x, v, wide, deep, , y] of slab) sheet(c, x, v, wide, deep, y + 0.01, steel);
    }
    if (framed)
      drawWindows(
        c,
        windows.map((window) => ({ ...window, sill: window.sill ? window.sill + base : 0, head: window.head + base })),
        false,
      );
  }
}

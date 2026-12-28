// A window is empty space, bounded by the same jambs, sill and lintel for sight, bullets and movement.
import type { Solid } from './breakable.ts';
import type { Room } from './interiors.ts';
import type { Colony } from './colony.ts';
import { hash } from './facades.ts';
import { bone, coal, frame, rust, steel, trim, glazed } from './siteKit.ts';

export interface Aperture {
  readonly x: number;
  readonly z: number;
  readonly side: 1 | -1;
  readonly width: number;
  readonly sill: number;
  readonly head: number;
}

export function envelope(room: Room, floor: number, open: boolean, torn: boolean) {
  const { w, d, z, door, height, use, fittings } = room;
  const walls: Solid[] = [],
    windows: Aperture[] = [];
  const h = open ? 1 : height;
  if (!open || floor)
    for (const side of [-1, 1] as const) {
      walls.push([side * (w / 2 - 0.16), z, 0.32, d - 0.64, 0, h]);
      if (open) walls.push([0, z + side * (d / 2 - 0.16), w, 0.32, 0, h]);
    }
  if (!open) {
    const bank = (x: number, span: number, side: 1 | -1, limit: number, breach = false) => {
      const v = z + side * (d / 2 - 0.16);
      // Reserve space for both reveals. In a narrow tower or cabin a centred rear opening can
      // cut directly through the locker and its lamp, or the bed on the other side of the aisle.
      let left = x - span / 2 + 0.32,
        right = x + span / 2 - 0.32;
      if (side < 0)
        for (const {
          solid: [u, at, wide, deep],
        } of fittings) {
          if (at - deep / 2 > v + 0.88) continue;
          if (u > x) right = Math.min(right, u - wide / 2 - 0.22);
          else left = Math.max(left, u + wide / 2 + 0.22);
        }
      const width = Math.min(limit, right - left);
      if (span < 1.36 || width < 0.61) {
        walls.push([x, v, span, 0.32, 0, h]);
        return;
      }
      const mid = Math.max(left + width / 2, Math.min(right - width / 2, x));
      const sill = breach ? 0 : use === 'market' ? 0.77 : use === 'home' ? 0.92 : 1.04;
      const head = Math.min(h - 0.18, breach ? 2.54 : use === 'freight' ? 2.65 : 2.27);
      windows.push({ x: mid, z: v, side, width, sill, head });
      for (const end of [-1, 1]) {
        const post = (span - width) / 2 + end * (x - mid);
        walls.push([mid + (end * (width + post)) / 2, v, post, 0.32, 0, h]);
      }
      if (sill) walls.push([mid, v, width, 0.32, 0, sill]);
      walls.push([mid, v, width, 0.32, head, h]);
    };
    if (floor) {
      bank(0, w, 1, use === 'home' ? 4.4 : 7.2, torn);
      bank(0, w, -1, Math.max(1.2, Math.min(4, w - 5)));
    } else {
      const wing = (w - door) / 2;
      for (const end of [-1, 1]) bank((end * (door + wing)) / 2, wing, 1, 5.4, torn && end < 0);
      if (wing < 1.7) bank(0, w, -1, 2.4, torn);
      else walls.push([0, z - (d - 0.32) / 2, w, 0.32, 0, h]);
    }
  }
  return { walls, windows };
}

export function drawWindows(c: Colony, windows: readonly Aperture[], detailed: boolean, floor = 0) {
  for (const { x, z, side, width, sill, head } of windows) {
    const v = z + side * 0.18,
      left = x - width / 2,
      right = x + width / 2;
    const strip = (y: number, col: string | number) =>
      c.quad([left - 0.11, y, v], [right + 0.11, y, v], [right + 0.11, y + 0.12, v], [left - 0.11, y + 0.12, v], col);
    if (!detailed) {
      strip(head, sill ? c.paint : rust);
      if (sill) strip(sill - 0.12, trim);
      continue;
    }
    for (const end of [-1, 1]) {
      // Jambs and lintel stand a centimetre into the opening, off the ends of the wall itself.
      const u = x + end * (width / 2 + 0.048);
      c.box(u, (head + sill) / 2, z, 0.116, head - sill, 0.4, sill ? frame : rust);
      c.box(u, (head + sill) / 2, v + side * 0.035, 0.047, head - sill, 0.045, sill ? c.accent : frame);
    }
    c.box(x, head + 0.05, z, width + 0.32, 0.12, 0.53, sill ? steel : frame);
    if (sill) {
      c.box(x, sill - 0.068, z, width + 0.4, 0.135, 0.6, trim);
      const count = Math.ceil(width / 1.3);
      for (let i = 0; i < count; i++) {
        const a = left + (i * width) / count + 0.025,
          b = left + ((i + 1) * width) / count - 0.025;
        const t = v + side * 0.102;
        c.quad(
          [a, head + 0.024, t],
          [b, head + 0.024, t],
          [b, head + 0.108, t],
          [a, head + 0.108, t],
          glazed(i % 2 ? 0x659795 : 0x456b73),
        );
      }
    } else {
      for (const end of [-1, 1]) {
        const u = x + (end * width) / 2;
        // Both sides of a torn jamb show exposed aggregate. Keep the fractures entirely on
        // the standing post so the visible edge is also the edge a round will strike.
        for (const facing of [-1, 1]) {
          const plane = z + side * facing * 0.221;
          for (let j = 0; j < 5; j++) {
            const depth = 0.13 + 0.17 * hash(c.seed, 310 + end, floor, j);
            const y = (j * head) / 5;
            const split = y + head * (0.04 + 0.1 * hash(c.seed, 315 + end, floor, j));
            c.tri([u, y, plane], [u + end * depth, split, plane], [u, y + head * 0.19, plane], j % 2 ? bone : frame);
            c.tri([u, y, plane], [u + end * depth, split, plane], [u + end * depth * 0.59, y, plane], coal);
          }
        }
      }
    }
  }
}

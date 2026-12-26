// Keep the lot's own cladding, weathering and roof. At street distance only the entrance is visible.
// Close up, remove the facade's backing boxes and dress the very same flights and slabs a soldier walks on.
import { colony, type Colony } from './colony.ts';
import { drawWindows } from './apertures.ts';
import { dressRoom, furnishing } from './furnishings.ts';
import { casing, lining, livedIn, seams, skirting } from './roomFinish.ts';
import type { Solid } from './breakable.ts';
import type { Floor } from './storeys.ts';
import { tone } from './ecology.ts';
import type { Room } from './interiors.ts';
import { filterKit, coal, frame, lamp, steel, trim, yellow, type Raw } from './siteKit.ts';

export function upstairs(c: Colony, { height, z, d, w }: Room, hollowTo = 0) {
  const outside = (x: number, v: number) => Math.abs(x) > w / 2 + 2.5 || Math.abs(v - z) > d / 2 + 3.8;
  return colony(
    filterKit(c, (raw): Raw => ({
      box(x, y, v, wide, high, deep, tint, spin, pitch, roll) {
        const bottom = y - high / 2,
          top = y + high / 2;
        if (hollowTo && bottom < hollowTo - 0.24 && !outside(x, v) && wide > 3.2 && deep > 3.2) {
          // Retain the projecting edges of the original cornices. A stripe across the whole
          // volume would also run across every landing and the opening in the floor.
          if (high < 1.6 && top > height) {
            for (const side of [-1, 1]) {
              raw.box(x, y, v + side * (deep / 2 - 0.1), wide, high, 0.2, tint);
              raw.box(x + side * (wide / 2 - 0.1), y, v, 0.2, high, deep - 0.4, tint);
            }
          }
          return;
        }
        if (bottom >= height || (outside(x, v) && wide < w && deep < d))
          return raw.box(x, y, v, wide, high, deep, tint, spin, pitch, roll);
        if (top <= height) return;
        raw.box(x, (top + height) / 2, v, wide, top - height, deep, tint, spin, pitch, roll);
      },
      bar(a, b, r, tint, sides) {
        const low = a[1] < b[1] ? a : b,
          high = low === a ? b : a;
        if (low[1] >= height || outside(low[0], low[2])) return raw.bar(a, b, r, tint, sides);
        if (high[1] <= height) return;
        const f = (height - low[1]) / (high[1] - low[1]);
        raw.bar([low[0] + (high[0] - low[0]) * f, height, low[2] + (high[2] - low[2]) * f], high, r, tint, sides);
      },
      tri(a, b, d, tint) {
        if (Math.min(a[1], b[1], d[1]) >= height || outside(a[0], a[2])) raw.tri(a, b, d, tint);
      },
      quad(a, b, d, e, tint) {
        if (Math.min(a[1], b[1], d[1], e[1]) >= height || outside(a[0], a[2])) raw.quad(a, b, d, e, tint);
      },
    })),
    c.terrain,
  );
}

function entrance(c: Colony, room: Room, detailed: boolean, lit: boolean) {
  const { box, accent, quad } = c;
  const panel = (x: number, y: number, z: number, w: number, h: number, ink: Parameters<Raw['box']>[6]) => {
    const a = x - w / 2,
      b = x + w / 2,
      low = y - h / 2,
      high = y + h / 2;
    quad([a, low, z], [b, low, z], [b, high, z], [a, high, z], ink);
  };
  const { w, d, z, height, door, use, dock } = room;
  const front = z + d / 2;
  box(0, height - 0.12, front, w, 0.24, 0.34, steel);
  for (const s of [-1, 1]) {
    const x = (s * (door + 0.18)) / 2;
    box(x, height / 2, front, 0.18, height, 0.38, frame);
    panel(x, 1.89, front + 0.21, 0.11, 0.48, lit ? lamp : trim);
  }
  if (!detailed) return;
  const strip = use === 'plant' || use === 'freight' ? yellow : accent;
  for (const s of [-1, 1]) {
    const edge = s * (door / 2 + 0.16);
    box(edge, 0.28, front + 0.024, 0.31, 0.56, 0.46, steel);
    for (const level of [0.23, 0.36]) box(edge, level, front + 0.26, 0.26, 0.076, 0.038, strip);
    box(edge, 1.35, front + 0.185, 0.25, 0.51, 0.13, coal);
    box(edge, 1.45, front + 0.26, 0.16, 0.16, 0.045, lit ? lamp : strip);
    box(edge, 1.28, front + 0.26, 0.14, 0.04, 0.04, trim);
    box(s * (door / 2 - 0.28), 0.018, front - 0.42, 0.1, 0.02, 0.81, strip);
    if (dock) box(s * 3.12, 1.58, front, 0.2, 3.16, 0.38, steel);
  }
  panel(0, height - 0.18, front + 0.19, door, 0.08, strip);
}

/** Translate within this pen, preserving damage and collapse filters already on it. */
function onDeck(c: Colony, y: number) {
  return colony(
    filterKit(c, (raw) => ({
      box: (x, a, z, ...rest) => raw.box(x, a + y, z, ...rest),
      bar: (a, b, ...rest) => raw.bar([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], ...rest),
      quad: (a, b, d, e, col) =>
        raw.quad([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], [d[0], d[1] + y, d[2]], [e[0], e[1] + y, e[2]], col),
      tri: (a, b, d, col) => raw.tri([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], [d[0], d[1] + y, d[2]], col),
    })),
    c.terrain,
  );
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
  const tread = (v: number, y: number, end: number, h: number, col: Parameters<Raw['box']>[6]) =>
    c.quad([left, y, v], [right, y, v], [right, h, end], [left, h, end], col);
  for (let i = 0; i < n; i++) {
    const v = front - run * i,
      y = base + rise * (i + 0.5);
    tread(v, Math.max(base, y - rise), v, y, frame);
    tread(v, y, v - run, y, i % 2 ? 0x7a8582 : 0x8d9491);
    if (detailed || i % 5 === 0) tread(v, y + 0.003, v - 0.043, y + 0.003, i % 5 ? trim : yellow);
  }
  tread(back, top - rise / 2, back, top, frame);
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

export function drawFloors(c: Colony, floors: readonly Floor[], lit: boolean, eye?: number, compact = false) {
  const first = floors[0]!;
  c.box(0, first.base / 2, first.room.z, first.room.w, first.base, first.room.d, 0x42494a);
  for (const [i, floor] of floors.entries()) {
    const { base, room, walls, guards, slab, flight, open, windows } = floor;
    const here = onDeck(c, base);
    const detailed = eye === undefined ? i < 3 : Math.abs(base + 1.6 - eye) < 6.6;
    const wall = open ? steel : lining(c, room, i, lit);
    if (!i && !open) entrance(here, room, detailed, lit);
    for (const part of walls) {
      const [x, v, wide, deep, low, high] = part;
      here.box(x, (low + high) / 2, v, wide, high - low, deep, wall);
      if (detailed && !open && !compact) skirting(here, part, room, lit);
    }
    drawWindows(here, windows, detailed && !compact, i);
    for (const [x, v, wide, deep, low, high] of slab)
      c.box(x, (low + high) / 2, v, wide, high - low, deep, lit ? 0x4e575a : 0x393937);
    for (const [x, v, wide, deep, low, high] of guards)
      here.box(x, (low + high) / 2, v, wide, high - low, deep, tone(c.paint, 0x2b3538, lit ? 0.44 : 0.74));
    if (flight && !detailed) {
      const [x, v, w, d, low, high] = flight;
      const u = w / 2,
        j = d / 2;
      c.quad([x - u, low, v + j], [x + u, low, v + j], [x + u, high, v - j], [x - u, high, v - j], steel);
    } else if (flight) steps(c, flight, !compact);
    for (const { type, solid } of room.fittings) {
      if (detailed && (!compact || solid.storage)) furnishing(here, type, solid, room, i, lit);
      else here.box(solid[0], (solid[5] + solid[4]) / 2, solid[1], solid[2], solid[5] - solid[4], solid[3], steel);
    }
    if (!detailed) continue;
    if (compact) {
      if (slab.length) here.box(1.1, room.height - 0.06, room.z, 1.2, 0.08, 0.2, lit ? lamp : steel);
      continue;
    }
    seams(here, slab, room, first.flight, i, lit);
    livedIn(here, room, i, lit);
    dressRoom(here, room, i, lit);
    if (first.flight) casing(here, floor, first.flight, i, lit);
  }
}

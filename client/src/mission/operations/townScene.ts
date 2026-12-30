// The rooms of a region's towns and yards. They are kept apart from the outside of the lots, which is made once: plain
// for a whole town together, and dressed lot by lot round the eye, so nobody's step makes a town again.
import type { Camera, G, Usage } from '../render/g.ts';
import type { Damage } from './cityScene.ts';
import type { Cleared } from './clearance.ts';
import { nearRooms } from './nearRooms.ts';
import type { Region } from './regions.ts';
import type { Inside } from './roomArt.ts';
import { drawFalls, drawRoomsAt, lotGaps } from './settlements.ts';
import { planOf } from './townPlan.ts';

/** How near its walls the eye must come before a lot's rooms are dressed, and how far it may then go. */
const [COME, GO] = [9, 13];

type Settled = Parameters<typeof drawRoomsAt>[1];
/** What a lot of the place `name` goes by, to the rules that bring it down and among the rooms near the eye. */
const called = (name: string, lot: number) => `${name}-lot-${lot}`;

export function townScene(
  { province: { terrain }, landmarks, outskirts }: Region,
  revision: string,
  damage?: Damage,
  cleared?: Cleared,
) {
  const rooms = nearRooms();
  /** Every town and yard, with the name its lots go by in the damage done to them. */
  const settled: { h: Settled & { radius: number }; name: string }[] = [
    ...landmarks.filter(({ kind }) => kind === 'village' || kind === 'overrun').map((h) => ({ h, name: h.kind })),
    ...outskirts.map((h, i) => ({ h, name: 'yard' + i })),
  ];
  const down = (name: string) => (lot: number) => damage?.stage(called(name, lot)) ?? 0;
  return {
    down,
    /** Finds the lots near the eye, once for each frame. */
    look(eye: Camera) {
      for (const { h, name } of settled) {
        const gaps = Math.hypot(eye.x - h.x, eye.z - h.z) < h.radius + 20 ? lotGaps(h, eye) : [];
        for (const lot of planOf(h).lots.keys()) rooms.see(called(name, lot), gaps[lot] ?? Infinity, COME, GO);
      }
    },
    /** The rooms of the place `name`, beside the batch `key` that holds its outside. */
    furnish(g: G, key: string, h: Settled, name: string, usage: Usage) {
      const seats = planOf(h).lots.map((_, lot) => rooms.at(called(name, lot))),
        marks = damage?.marks(name + '-lot-') ?? '';
      const paint = (inside: (lot: number) => Inside) => () => drawRoomsAt(g, h, terrain, down(name), inside);
      g.cache(
        key + '-rooms',
        paint((lot) => (seats[lot]! < 0 ? 'plain' : 'none')),
        [revision, marks, ...seats.map((seat) => Number(seat < 0))].join('/'),
        usage,
      );
      for (const [lot, seat] of seats.entries())
        if (seat >= 0)
          g.cache(
            'ops-room' + seat,
            paint((of) => (of === lot ? 'dressed' : 'none')),
            [revision, name, lot, down(name)(lot)].join('/'),
            usage,
          );
    },
    /** Its lots that are on their way down. Only from close by can anybody see into one. */
    fall(g: G, h: Settled, name: string, time: number) {
      if (damage)
        drawFalls(
          g,
          h,
          name + '-lot-',
          terrain,
          damage,
          time,
          (lot) => (rooms.at(called(name, lot)) < 0 ? 'none' : 'dressed'),
          cleared,
        );
    },
  };
}

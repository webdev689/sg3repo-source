// The decks of a region's road bridges: the solids a road goes over a gorge or a channel on, and which of them is over
// a point. `land/decks.rs` finds a mission's again from the same solids.
import { interchange } from './interchange.ts';
import type { Region } from './regions.ts';
import type { Stand } from './structures.ts';

/** How far a bridge's road reaches from its middle, how far under its line its deck is, and how thick it is drawn,
 *  metres. Only a major road has bridges (`alignments.ts`, `roadside.ts`). The rules have the ground of every road 0.22
 *  under its line: a deck is a little lower, so that nobody trips on the end of one. */
const edge = 5,
  sunk = 0.27,
  thick = 0.43;
/** Metres from the surveyed centre line to the underside of the slab. */
export const deckDepth = sunk + thick;
/** How far in from the two ends of its road's bridge a deck begins, where the ground has come level and not yet dropped
 *  away, and how much longer a stretch is where the next goes on from it, for the outside of a bend, metres. */
const inset = 2,
  lap = 0.6;

/** Every stretch of deck between two stations of a road. */
export const decks = (region: Region): Stand[] =>
  region.roads
    .flatMap(({ line }) =>
      line.slice(1).flatMap((b, i): Stand[] => {
        const a = line[i]!;
        if (!a.bridge || !b.bridge) return [];
        const long = Math.hypot(b.x - a.x, b.z - a.z),
          [before, after] = [line[i - 1], line[i + 2]].map((next) => (next?.bridge ? lap : -inset)) as [number, number],
          along = 0.5 + (after - before) / 2 / long;
        return [
          {
            x: a.x + (b.x - a.x) * along,
            y: (a.y + b.y) / 2 - sunk - thick / 2,
            z: a.z + (b.z - a.z) * along,
            w: long + before + after,
            h: thick,
            d: 2 * edge,
            yaw: Math.atan2(a.z - b.z, b.x - a.x),
          },
        ];
      }),
    )
    .concat(interchange(region)?.deck ?? []);

/** Squares this wide, metres, say which decks are by a point. */
const square = 16;

/** How high the deck over a point is, or nothing where none of `stands` is over it. */
export function deckOver(stands: readonly Stand[]): (x: number, z: number) => number | undefined {
  const by = new Map<string, Stand[]>(),
    name = (i: number, j: number) => `${i}/${j}`;
  for (const stand of stands) {
    const reach = Math.hypot(stand.w, stand.d) / 2,
      [west, east, north, south] = [stand.x - reach, stand.x + reach, stand.z - reach, stand.z + reach].map((at) =>
        Math.floor(at / square),
      ) as [number, number, number, number];
    for (let i = west; i <= east; i++)
      for (let j = north; j <= south; j++) by.set(name(i, j), [...(by.get(name(i, j)) ?? []), stand]);
  }
  if (!by.size) return () => undefined;
  return (x, z) => {
    let top: number | undefined;
    for (const stand of by.get(name(Math.floor(x / square), Math.floor(z / square))) ?? []) {
      const [u, v, cos, sin] = [x - stand.x, z - stand.z, Math.cos(stand.yaw), Math.sin(stand.yaw)];
      if (Math.abs(u * cos - v * sin) > stand.w / 2 || Math.abs(u * sin + v * cos) > stand.d / 2) continue;
      top = Math.max(top ?? -Infinity, stand.y + stand.h / 2);
    }
    return top;
  };
}

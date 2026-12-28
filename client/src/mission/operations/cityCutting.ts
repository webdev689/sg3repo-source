// A city's rail cutting as the rules have it. They know the ground by a sample each 2 m, which can hold no sheer wall:
// one in the cutting and the next on the street made a slope of what is drawn level, and nothing at all can be under a
// bridge. So the ground is the cutting's bed everywhere in it and a little way past its walls, and the bridges, the
// ramps and the edges of the streets are decks over it.
import type { Solid } from './breakable.ts';
import { cityGround, inside, middle, spanX, spanZ, type City } from './cityPlan.ts';
import type { XZ } from './land.ts';

/** How far past its walls the bed goes on, metres: more than from one sample to the next across a square. */
const sunk = 3;
/** How wide the decks beside it are: past the slope that the ground has from the bed up to the street. */
const quay = 6;
/** How long a deck is along the wall, and how much longer than its place, so that no crack is between two. */
const stretch = 12,
  lap = 0.1;
/** How long each step of a ramp is: 7 cm high, which nobody trips on or feels. */
const tread = 0.5;
/** The bottom of what stands on the bed, under it. */
const root = 0.5;

/** Whether the ground at a point is the cutting's bed, which is walked from wall to wall beneath the bridges. */
export const cutAway = ({ cut, inner }: City, x: number, z: number) =>
  spanX(cut) > 0 && inside({ ...cut, z0: -inner.z, z1: inner.z }, x, z, sunk);
/** The ground under every deck, from the street's level. */
export const cityBed = (city: City, x: number, z: number) =>
  cutAway(city, x, z) ? -city.cut.depth : cityGround(city, x, z);

/** The bridges, the ramps and the edges of the streets, as `[x, z, width, depth, bottom, top]`. */
export function cuttingDecks({ cut, inner }: City): Solid[] {
  const { x0, x1, depth, bridges, ramps } = cut,
    low = -depth - root,
    // The walls behind the gates that shut the line stand a hand inside it.
    end = inner.z - 0.2,
    { x } = middle(cut),
    all: Solid[] = [];
  const count = Math.ceil((2 * end) / stretch),
    long = (2 * end) / count;
  for (let i = 0; i < count; i++)
    for (const side of [x0 - quay / 2, x1 + quay / 2])
      all.push([side, -end + (i + 0.5) * long, quay, long + lap, low, 0]);
  for (const s of [-1, 1]) all.push([x, s * (end + quay / 2), spanX(cut) + 2 * quay, quay + lap, low, 0]);
  for (const b of bridges) all.push([x, middle(b).z, spanX(b) + lap, spanZ(b) + lap, -1.17, 0]);
  for (const r of ramps) {
    // As far as the outer face of the wall at its open side.
    const [a, b] = r.x0 === x0 ? [r.x0 - lap, r.x1 + 0.3] : [r.x0 - 0.3, r.x1 + lap],
      steps = Math.ceil(spanZ(r) / tread),
      deep = spanZ(r) / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      all.push([(a + b) / 2, r.z0 + spanZ(r) * t, b - a, deep + 0.02, low, r.from + (r.to - r.from) * t]);
    }
  }
  return all;
}

/** The columns under each bridge, three on either side of the tracks. */
export const columns = ({ cut }: City): XZ[] =>
  cut.bridges.flatMap((b) =>
    [cut.x0 + 7.3, cut.x1 - 7.3].flatMap((x) => [-1, 0, 1].map((i) => ({ x, z: middle(b).z + i * spanZ(b) * 0.36 }))),
  );

/** The middles of the two tracks. */
export const tracks = ({ cut }: City) => [middle(cut).x - 2.4, middle(cut).x + 2.4] as const;

/** The freight train that stopped halfway: an engine, flats, tanks, and three cars `over` on their sides. */
export function train(city: City): (XZ & { i: number; over: boolean })[] {
  const start = city.plaza.z1 + 62;
  return Array.from({ length: 9 }, (_, i) => {
    const over = i > 4 && i < 8;
    return { i, over, x: tracks(city)[0] + (over ? 1.4 + (i % 2) * 2 : 0), z: start - i * 14.2 };
  }).filter(({ z }) => Math.abs(z) <= city.inner.z - 10);
}
/** Which way a car that is over on its side lies, off the line of the track. */
export const askew = (i: number) => 0.16 * (i % 2 ? 1 : -1);

/** The platform of the halt under the middle bridge. */
export const halt = ({ cut }: City): Solid => [
  cut.x1 - 4.1,
  middle(cut.bridges[1]!).z,
  3.2,
  40,
  -cut.depth,
  -cut.depth + 1,
];

/** What stands on the bed, each with its turn. */
export function cuttingSolids(city: City): { solid: Solid; yaw: number }[] {
  const bed = -city.cut.depth;
  return [...columns(city).map(({ x, z }): Solid => [x, z, 0.9, 1.1, bed - 0.1, -0.9]), halt(city)]
    .map((solid) => ({ solid, yaw: 0 }))
    .concat(
      train(city).map(({ x, z, i, over }) =>
        over
          ? { solid: [x, z, 3, 12.4, bed - 0.1, bed + 3.1], yaw: askew(i) }
          : { solid: [x, z, 2.7, 13, bed, bed + 3.8], yaw: 0 },
      ),
    );
}

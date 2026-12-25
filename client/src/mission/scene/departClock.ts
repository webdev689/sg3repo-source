// The clock of the drive out of the yard: when the player is up in the turret, when the Panther pulls away and goes
// through the fence, and where it is at each second. The picture (departFilm.ts) and the sound both keep to it.
import { clamp, cos, ease, hypot, min, mix, sin } from './shared.ts';

/** The film's marks, in seconds: it revs, the player is up in the turret, the Panther pulls away, breaks
 *  the fence, and is on the road, as the rules have it (`ON_THE_ROAD` in `finale.rs`). */
export const DRIVE = { revs: 0.5, up: 2.1, pulls: 2.4, breaks: 6.6, road: 7.6, ends: 13 } as const;

type Spot = readonly [x: number, z: number];
/** From where it stood, past the east relay and through the north fence, on to the road beyond and away east. */
const YARD: readonly Spot[] = [
  [39.2, -103.6],
  [41.4, -112.5],
  [38.9, -127],
  [38.6, -143],
];
const TURN = 11;
/** The bay of the north fence it goes through, counted from the west: its middle, and the fence's own line. */
export const GAP = { bay: 19, x: 38.57, z: -142 } as const;

const curve = (f: number): Spot => {
  const g = 1 - f,
    part = (i: 0 | 1) =>
      g ** 3 * YARD[0]![i] + 3 * g * g * f * YARD[1]![i] + 3 * g * f * f * YARD[2]![i] + f ** 3 * YARD[3]![i];
  return [part(0), part(1)];
};
/** The way it goes, a place every so many metres. */
const way: { readonly at: Spot; readonly s: number }[] = [];
{
  let last = curve(0),
    s = 0;
  const lay = (at: Spot) => {
    s += hypot(at[0] - last[0], at[1] - last[1]);
    way.push({ at, s });
    last = at;
  };
  for (let i = 0; i <= 60; i++) lay(curve(i / 60));
  const [x, z] = YARD[3]!;
  for (let i = 1; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2);
    lay([x + TURN * (1 - cos(a)), z - TURN * sin(a)]);
  }
  for (let i = 1; i <= 20; i++) lay([x + TURN + i * 4, z - TURN]);
}
/** Metres from where it stood to the fence, and the pull that brings it there on time. */
const RUN_UP = way.find(({ at }) => at[1] <= GAP.z)!.s;
const PULL = (2 * RUN_UP) / (DRIVE.breaks - DRIVE.pulls) ** 2;

/** Metres rolled, and how fast it is going. The fence takes a little off it. */
export function rolledOut(u: number) {
  const gone = clamp(min(u, DRIVE.breaks) - DRIVE.pulls, 0, 99),
    after = clamp(u - DRIVE.breaks, 0, 99);
  const speed = PULL * gone;
  return { s: 0.5 * PULL * gone * gone + (speed - 1.6) * after, speed: after ? speed - 1.6 : speed };
}

/** Where it is `s` metres on, and its heading there. */
export function placeAt(s: number) {
  let i = way.findIndex((each) => each.s >= s);
  if (i < 1) i = i < 0 ? way.length - 1 : 1;
  const [a, b] = [way[i - 1]!, way[i]!],
    f = clamp((s - a.s) / (b.s - a.s || 1));
  const heading = (k: number) => {
    const [p, q] = [way[clamp(k - 1, 0, way.length - 1)]!.at, way[clamp(k + 1, 0, way.length - 1)]!.at];
    return Math.atan2(q[0] - p[0], p[1] - q[1]);
  };
  return { x: mix(a.at[0], b.at[0], f), z: mix(a.at[1], b.at[1], f), yaw: mix(heading(i - 1), heading(i), f) };
}

/** How far round the turret has come from where it stood to the way behind, 0 to 1. */
export const slewed = (u: number) => ease((u - 3.4) / 2.6);

/** Where the film looks from in the yard, and until when: by the way out, and beyond the fence. */
export const STANDS = [
  { until: 4.75, x: 37.1, z: -115 },
  { until: DRIVE.road, x: 31.4, z: -150.5 },
] as const;
/** The roadside it goes past next: how far off the road, and until when it is seen from there. */
export const VERGE = { off: 12, until: 10, short: 9 } as const;

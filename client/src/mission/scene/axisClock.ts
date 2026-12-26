// The clock of the Axis's film: its marks, how the Panther rolls to a stop, everyone's way to the ring, and what the
// sky does. The picture (axisStage.ts), the sound (axisSound.ts) and the music all keep to it.
import { clamp, ease, hypot, min, mix } from './shared.ts';

/** The film's marks, in seconds: the Panther stops, the sky goes dark, the Axis shows and strikes, the ring takes the
 *  player the moment they are on it, and the wave closes over the others. */
export const MARK = {
  parks: 4.4,
  dims: 16.6,
  shows: 17.8,
  strikes: 31,
  takes: 34,
  struck: 35.4,
  ends: 56,
} as const;

/** From when to when the change climbs each of the three, and when they first stir after it. */
export const CHANGE = { Adair: [39.6, 42.5], Kovac: [43.2, 46.1], Moss: [44.1, 46.6] } as const;
export const WAKES = 47.5;

/** Metres from the parked Panther on to the ring, and from the ring on to where the Axis strikes. */
export const SHORT = 30;
export const STRIKE = 290;
/** Metres a second the wave crosses the land, and how far round the ring it leaves alone. */
export const PACE = 70;
export const SPARED = 4.7;

/** The shock lags the first light by a quarter second. Distance in metres since the strike. */
export const waveDistance = (seconds: number) => Math.max(0.1, (seconds - 0.25) * PACE);

/** Metres the Panther rolls by `u`: on at its pace for a second, then braking to a stop. */
export function rolled(pace: number, u: number) {
  const brake = clamp((u - 1) / (MARK.parks - 1)) * (MARK.parks - 1);
  return pace * (min(u, 1) + brake - (brake * brake) / (2 * (MARK.parks - 1)));
}

/** How fast it is going by then. */
export const rolling = (pace: number, u: number) => (u < 1 ? pace : pace * clamp(1 - (u - 1) / (MARK.parks - 1)));

/** Someone's way through the film: when, across and ahead. They stand still where two places in a row are the same. */
type Way = readonly (readonly [at: number, across: number, ahead: number])[];

/** The player reaches the ring. The strike throws the others down, and nobody else gets there. */
export const ways: Readonly<Record<'You' | 'Kovac' | 'Adair' | 'Moss', Way>> = {
  You: [
    [5.2, 1.7, -32.4],
    [8.8, 0.7, -27.4],
    [11.2, 0.7, -27.4],
    [16.8, 0.2, -19.2],
    [28.9, 0.2, -19.2],
    [31.1, 0.2, -8.6],
    [32, 0.2, -8.6],
    [33.9, 0, 0],
  ],
  Kovac: [
    [4.8, 1.6, -28.3],
    [7.4, -1.9, -25.2],
    [11, -1.9, -25.2],
    [16.6, -2.3, -16.2],
    [30, -2.3, -16.2],
    [31.1, -2.2, -11.9],
    [32.7, -2.2, -11.9],
    [35.4, -1.8, -6.9],
  ],
  Adair: [
    [6.2, 5.7, -29.6],
    [9.8, 2.9, -24.4],
    [11.4, 2.9, -24.4],
    [16.9, 2.4, -17.6],
    [29.1, 2.4, -17.6],
    [31.1, 1.9, -8.9],
    [33.1, 1.9, -8.9],
    [35.4, 0.7, -5.6],
  ],
  Moss: [
    [7.1, 1.3, -34],
    [10.8, -0.7, -28.6],
    [11.9, -0.7, -28.6],
    [17.1, -1, -21.3],
    [29.3, -1, -21.3],
    [31.1, -0.7, -12.8],
    [33.7, -0.7, -12.8],
    [35.4, -0.5, -8.4],
  ],
};
export type Who = keyof typeof ways;

/** How far along their way one of them is: across the road and on past the ring, the way they face from the road's own
 *  heading, their pace and the metres they have walked. Before their way starts they are still inside. */
export function walkOf(who: Who, u: number) {
  const way = ways[who];
  if (u < way[0]![0]) return undefined;
  let walked = 0,
    k = 1;
  while (k < way.length && way[k]![0] <= u) {
    walked += hypot(way[k]![1] - way[k - 1]![1], way[k]![2] - way[k - 1]![2]);
    k++;
  }
  const from = way[k - 1]!,
    to = way[k] ?? from;
  const f = to === from ? 0 : (u - from[0]) / (to[0] - from[0]);
  const long = hypot(to[1] - from[1], to[2] - from[2]);
  return {
    across: mix(from[1], to[1], f),
    ahead: mix(from[2], to[2], f),
    turn: Math.atan2(to[1] - from[1], to[2] - from[2]),
    pace: to === from ? 0 : long / (to[0] - from[0]),
    walked: walked + f * long,
  };
}

/** How dark the sky is, how far down the Axis has come, how open it is, how hard it burns and strikes, 0 to 1 each
 *  but for its light, which is 1 at rest. */
export function skyAt(u: number) {
  const charge = ease((u - 28.6) / 2.4),
    strike = ease((u - MARK.strikes) / 0.16) * (1 - ease((u - 40) / 2.2));
  return {
    dark: ease((u - MARK.dims) / 4),
    red: ease((u - 18.6) / 5),
    down: ease((u - MARK.shows) / 7.4),
    open: 0.12 + 0.88 * ease((u - 23.4) / 4.6),
    power: (1 + 1.5 * charge) * (u > MARK.strikes ? mix(1.25, 1, ease((u - 40) / 3)) : 1),
    strike,
  };
}

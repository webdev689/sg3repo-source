// What the Axis's film sounds like at each second. Its flash is seen before it is heard: the blow and the wave take
// their time over the land, and the wave's roar grows until it closes over the ring. Then what it does to the three.
import type { HeldSound } from '../../platform/strikeSounds.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { CHANGE, MARK, rolling, STRIKE, WAKES, walkOf } from './axisClock.ts';
import type { FilmSound } from './filmSound.ts';
import { clamp, ease } from './shared.ts';

/** Metres a second sound goes. */
const SOUND = 340;
const HEARD = MARK.strikes + STRIKE / SOUND;

/** The change of one of them, from the first of it to the moment it bursts: it takes hold, it cracks as it climbs, they
 *  cry out, and what they were gives way. */
function change([from, to]: readonly [number, number], pan: number): FilmSound['moments'] {
  const long = to - from;
  return [
    [from, 'nestRustle', pan, 0.5],
    [from + 0.15, 'axis.flesh', pan, 0.45],
    [from + 0.3 * long, 'axis.crystal', pan, 0.5],
    [from + 0.52 * long, 'foe.huskHurt', pan, 0.55],
    [from + 0.7 * long, 'axis.crystal', pan, 0.75],
    [to - 0.1, 'axis.flesh', pan, 0.95],
    [to, 'hullFlex', pan, 0.4],
    [to + 0.12, 'axis.crystal', pan, 0.9],
  ];
}

const moments: FilmSound['moments'] = [
  [MARK.parks - 1.3, 'drive.brake', 0.1, 0.9],
  [MARK.parks + 0.5, 'board', 0.2, 0.8],
  [MARK.parks + 0.7, 'ring.wake', 0, 0.7],
  [9.4, 'ring.wake', 0, 1],
  [MARK.shows - 0.9, 'axis.wake', 0, 1],
  [22.8, 'axis.open', 0, 1],
  [MARK.strikes - 2.9, 'axis.charge', 0, 1],
  [HEARD, 'axis.strike', 0, 1],
  [MARK.takes - 0.8, 'ring.wake', 0, 1],
  [MARK.takes, 'transmat', 0, 1],
  [MARK.struck - 0.15, 'axis.crystal', -0.5, 0.49],
  [MARK.struck, 'axis.front', 0, 1],
  [MARK.struck + 0.1, 'axis.flesh', 0.2, 0.62],
  [MARK.struck + 0.7, 'axis.crystal', 0.55, 0.7],
  [MARK.struck + 2.1, 'looseGlass', -0.3, 0.35],
  ...change(CHANGE.Adair, -0.1),
  ...change(CHANGE.Kovac, -0.35),
  ...change(CHANGE.Moss, 0.35),
  // They stir, and turn to it.
  [WAKES - 0.3, 'axis.open', 0, 0.3],
  [WAKES + 0.4, 'foe.huskCall', -0.3, 0.8],
  [WAKES + 1.3, 'foe.huskCall', 0.4, 0.7],
  [WAKES + 2.3, 'foe.huskCall', 0.05, 0.6],
  ...[0.9, 1.5, 2.1, 2.7, 3.3, 3.9].map(
    (after, k) => [WAKES + after, 'foe.huskStep', k % 2 ? 0.25 : -0.25, 1] as const,
  ),
];

/** The player's feet on the way to the ring, one sound for each. */
function steps(from: number, to: number) {
  const [was, now] = [walkOf('You', from), walkOf('You', to)];
  if (!was || !now) return [];
  const stride = now.pace > 2.5 ? 1.35 : 0.78;
  if (Math.floor(now.walked / stride) <= Math.floor(was.walked / stride)) return [];
  // Let the first few footfalls out of the blast emerge through the rolling tail.
  const cover = ease((to - HEARD + 0.08) / 0.08) * (1 - ease((to - HEARD - 0.4) / 1.1));
  return [['step', 0, 1 - 0.69 * cover]] as const;
}

/** The ride's own motion `u` seconds in, for its motor to be heard by. */
export function rolledTo(ride: VehicleState, u: number): VehicleState {
  const speed = rolling(ride.speed, u);
  const share = speed / Math.max(1, ride.speed);
  return { ...ride, speed, throttle: 0, rpm: 0.16 + (ride.rpm - 0.16) * share, running: u < 9.4 };
}

/** What goes on under the film: the ring until it has taken the player, the Axis and its wave. */
function held(u: number): HeldSound[] {
  const after = clamp((u - MARK.struck) / 4),
    out = 1 - ease((u - MARK.ends + 1.6) / 1.5);
  const calls = ease((u - WAKES + 0.6) / 1.2) * (1 - ease((u - 52) / 3));
  const down = ease((u - MARK.shows) / 7.4) * (1 - 0.78 * after + 0.35 * calls) * out,
    charge = ease((u - 28.6) / 2.4) * (1 - ease((u - 39) / 3)),
    wave = u < HEARD ? 0 : u < MARK.struck ? ease((u - HEARD) / (MARK.struck - HEARD)) ** 1.6 : 1 - ease(after);
  const taking = ease((u - MARK.takes + 2.4) / 2.2);
  const ring = clamp((u - MARK.parks - 1) / 6) * (0.45 + 0.55 * taking) * (1 - ease((u - MARK.takes - 0.5) / 1.4));
  const throat = down * (0.35 + 0.65 * Math.max(charge, 0.7 * calls, ease((u - 23) / 5) * 0.5));
  // Pull the continuous sounds back at the flash, keeping every loop alive through the delay.
  // The ring comes back for the transmat first. Leave room for the low tail of the strike.
  const hush = ease((u - MARK.strikes + 0.04) / 0.14);
  const air = (back: number) => 1 - 0.88 * hush * (1 - ease((u - HEARD) / (back - HEARD)));
  const sky = air(MARK.struck - 0.4);
  const on = (id: string, voice: string, gain: number, rate: number) =>
    gain > 0.01 ? [{ id, voice, gain, pan: 0, rate }] : [];
  return [
    ...on('ring', 'ring.hold', ring * air(MARK.takes - 0.6), 0.9 + 0.35 * taking),
    ...on('deep', 'axis.deep', down * sky, 0.8 + 0.3 * charge),
    ...on('throat', 'axis.throat', throat * sky, 0.9 + 0.5 * charge - 0.15 * calls),
    ...on('wave', 'axis.wave', 0.67 * wave, 0.7 + 0.5 * wave),
  ];
}

export const axisSound: FilmSound = {
  ...{ moments, steps, held },
  rolling: ({ age, p, vehicles, pursuit }) =>
    (vehicles ?? []).filter((car) => car.id === pursuit?.ride).map((ride) => [rolledTo(ride, age), p, true] as const),
};

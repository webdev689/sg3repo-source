// What the Axis's film sounds like at each second. Its flash is seen before it is heard: the blow and the wave take
// their time over the land, and the wave's roar grows until it closes over the ring.
import type { HeldSound } from '../../platform/strikeSounds.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { MARK, rolling, STRIKE, walkOf } from './axisClock.ts';
import { clamp, ease } from './shared.ts';

/** Metres a second sound goes. */
const SOUND = 340;
const HEARD = MARK.strikes + STRIKE / SOUND;

/** Each sound of the film, at its second: its name, its side, and how much of its level. */
const MOMENTS: readonly (readonly [at: number, voice: string, pan: number, gain: number])[] = [
  [MARK.parks - 1.3, 'drive.brake', 0.1, 0.9],
  [MARK.parks + 0.5, 'board', 0.2, 0.8],
  [MARK.parks + 0.7, 'ring.wake', 0, 0.7],
  [9.4, 'ring.wake', 0, 1],
  [MARK.shows - 0.9, 'axis.wake', 0, 1],
  [22.8, 'axis.open', 0, 1],
  [MARK.strikes - 2.9, 'axis.charge', 0, 1],
  [HEARD, 'axis.strike', 0, 1],
  [MARK.struck - 0.15, 'axis.crystal', -0.5, 1],
  [MARK.struck + 0.1, 'axis.flesh', 0.2, 1],
  [MARK.struck + 0.7, 'axis.crystal', 0.55, 0.7],
  [38.6, 'axis.crystal', -0.3, 0.3],
  [39.4, 'foe.huskCall', -0.4, 0.8],
  [42.2, 'foe.huskCall', 0.5, 0.6],
  [46, 'foe.huskCall', 0.1, 0.35],
  [MARK.takes, 'transmat', 0, 0.8],
];

/** The film's sounds that begin after `from`, up to `to`. */
export const axisMoments = (from: number, to: number) =>
  MOMENTS.filter(([at]) => from < at && to >= at).map(([, voice, pan, gain]) => [voice, pan, gain] as const);

/** The player's feet on the way to the ring, one sound for each. */
export function axisSteps(from: number, to: number) {
  const [was, now] = [walkOf('You', from), walkOf('You', to)];
  if (!was || !now) return [];
  const stride = now.pace > 2.5 ? 1.35 : 0.78;
  return Math.floor(now.walked / stride) > Math.floor(was.walked / stride) ? ([['step', 0, 1]] as const) : [];
}

/** The ride's own motion `u` seconds in, for its motor to be heard by. */
export function rolledTo(ride: VehicleState, u: number): VehicleState {
  const speed = rolling(ride.speed, u);
  const share = speed / Math.max(1, ride.speed);
  return { ...ride, speed, throttle: 0, rpm: 0.16 + (ride.rpm - 0.16) * share, running: u < 9.4 };
}

/** What goes on under the film `u` seconds in: the ring, the Axis and its wave. */
export function axisHeld(u: number): HeldSound[] {
  const after = clamp((u - MARK.struck) / 4);
  const down = ease((u - MARK.shows) / 7.4) * (1 - 0.78 * after),
    charge = ease((u - 28.6) / 2.4) * (1 - ease((u - 39) / 3)),
    wave = u < HEARD ? 0 : u < MARK.struck ? ease((u - HEARD) / (MARK.struck - HEARD)) ** 1.6 : 1 - ease(after);
  const ring = clamp((u - MARK.parks - 1) / 6) * (0.45 + 0.55 * clamp((u - 46) / 4));
  const throat = down * (0.35 + 0.65 * Math.max(charge, ease((u - 23) / 5) * 0.5));
  const held = (id: string, voice: string, gain: number, rate: number) =>
    gain > 0.01 ? [{ id, voice, gain, pan: 0, rate }] : [];
  return [
    ...held('ring', 'ring.hold', ring, 0.9 + 0.35 * clamp((u - 46) / 4.4)),
    ...held('deep', 'axis.deep', down, 0.8 + 0.3 * charge),
    ...held('throat', 'axis.throat', throat, 0.9 + 0.5 * charge),
    ...held('wave', 'axis.wave', wave, 0.7 + 0.5 * wave),
  ];
}

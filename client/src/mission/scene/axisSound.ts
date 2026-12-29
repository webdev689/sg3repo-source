// What the Axis's film sounds like at each second. Its flash is seen before it is heard: the blow and the wave take
// their time over the land, and the wave's roar grows until it closes over the ring. Then what it does to the three.
import type { HeldSound } from '../../platform/strikeSounds.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { CHANGE, HEARD, MARK, rolling, skyAt, WAKES, walkOf } from './axisClock.ts';
import type { FilmSound } from './filmSound.ts';
import { clamp, ease } from './shared.ts';

/** The same stressed metal heard through the moving Panther, at park, and finally in the sky. The page
 *  keeps a single running source through the cut from the Meerkat fight. */
export function resonance(gain: number, pan: number, open: number): HeldSound {
  return {
    id: 'ribs',
    voice: 'hullFlex',
    gain,
    pan,
    bus: 'axis',
    rate: 0.54 + 0.37 * open,
    cut: 690 + 2250 * open,
  };
}

/** The change of one of them, from the first of it to the moment it bursts: it takes hold, it cracks as it climbs, they
 *  cry out, and what they were gives way. */
function change([from, to]: readonly [number, number], pan: number): FilmSound['moments'] {
  const long = to - from;
  return [
    [from, 'nestRustle', pan, 0.55],
    [from + 0.15, 'axis.flesh', pan, 0.6],
    [from + 0.3 * long, 'axis.crystal', pan, 0.65],
    [from + 0.52 * long, 'foe.huskHurt', pan, 0.72],
    [from + 0.7 * long, 'axis.crystal', pan, 0.85],
    [to - 0.1, 'axis.flesh', pan, 0.95],
    [to, 'hullFlex', pan, 0.4],
    [to + 0.12, 'axis.crystal', pan, 0.9],
  ];
}

const moments: FilmSound['moments'] = [
  [MARK.parks - 1.3, 'drive.brake', 0.1, 0.9],
  [MARK.parks + 0.5, 'board', 0.2, 0.8],
  [MARK.parks + 0.7, 'ring.wake', 0, 0.7],
  [5.3, 'boot', -0.24, 0.95],
  [6.05, 'board', 0.56, 0.69],
  [6.35, 'boot', 0.48, 0.9],
  [7.1, 'cloth', -0.34, 0.95],
  [7.25, 'boot', -0.37, 0.78],
  [9.4, 'ring.wake', 0, 1],
  // The first things to move are loose parts on the parked Panther, behind the crew.
  [MARK.dims - 1.65, 'looseGlass', 0.57, 0.38],
  [MARK.dims - 0.59, 'hullHit', 0.51, 0.78],
  [MARK.shows - 0.9, 'axis.wake', -0.09, 1.15],
  [MARK.shows + 1.7, 'hullFlex', 0.64, 0.6],
  [22.8, 'axis.open', -0.14, 1.12],
  [25.35, 'crack', 0.63, 0.9],
  [26.1, 'crack', -0.46, 0.72],
  [MARK.strikes - 2.9, 'axis.charge', 0, 1.12],
  [28.91, 'cloth', 0.16, 1],
  [29.37, 'boot', -0.35, 1.1],
  [HEARD, 'axis.strike', 0, 1],
  [HEARD + 0.5, 'doorHit2', -0.59, 0.65],
  [HEARD + 1.04, 'looseGlass', 0.68, 0.87],
  [HEARD + 1.54, 'crack', -0.74, 0.77],
  [MARK.takes - 0.8, 'ring.wake', 0, 1],
  [MARK.takes, 'transmat', 0, 1],
  [MARK.struck - 0.15, 'axis.crystal', -0.5, 0.49],
  [MARK.struck, 'axis.front', 0, 1],
  [MARK.struck + 0.06, 'wireSnap', -0.52, 0.74],
  [MARK.struck + 0.1, 'axis.flesh', 0.2, 0.62],
  [MARK.struck + 0.29, 'hullFlex', 0.65, 0.8],
  [MARK.struck + 0.7, 'axis.crystal', 0.55, 0.92],
  [MARK.struck + 1.26, 'scrape', -0.58, 1],
  [MARK.struck + 2.1, 'looseGlass', -0.3, 0.49],
  [MARK.struck + 3.1, 'crack', 0.49, 0.38],
  ...change(CHANGE.Adair, -0.1),
  ...change(CHANGE.Kovac, -0.56),
  ...change(CHANGE.Moss, 0.47),
  // They stir, and turn to it.
  [WAKES - 0.3, 'axis.open', 0, 0.46],
  [WAKES + 0.4, 'foe.huskCall', -0.3, 0.8],
  [WAKES + 1.3, 'foe.huskCall', 0.4, 0.7],
  [WAKES + 2.3, 'foe.huskCall', 0.05, 0.6],
  [WAKES + 3.5, 'looseGlass', -0.34, 0.52],
  [WAKES + 4.4, 'axis.crystal', 0.33, 0.48],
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
  return [['step', 0, (now.pace > 2.5 ? 2.3 : 1.5) * (1 - 0.69 * cover)]] as const;
}

/** The ride's own motion `u` seconds in, for its motor to be heard by. */
export function rolledTo(ride: VehicleState, u: number): VehicleState {
  const pace = Math.max(6, ride.speed);
  const speed = rolling(pace, u);
  const share = speed / pace;
  // The rules hold their last frame through the film. Settle the final skid and turn with the
  // tyres, and leave the motor idling alone until the crew switches it off.
  return {
    ...ride,
    speed,
    throttle: 0,
    skid: ride.skid * share,
    slip: ride.slip * share,
    yawRate: ride.yawRate * share,
    rpm: 0.16 + (ride.rpm - 0.16) * share,
    running: u < 9.4,
    ...(ride.roam && { roam: { ...ride.roam, traverse: 0 } }),
  };
}

/** What goes on under the film: the ring until it has taken the player, the Axis and its wave. */
function held(u: number): HeldSound[] {
  const { down: descent, open } = skyAt(u);
  const after = clamp((u - MARK.struck) / 4),
    out = 1 - ease((u - MARK.ends + 1.6) / 1.5);
  const calls = ease((u - WAKES + 0.6) / 1.2) * (1 - ease((u - 52) / 3));
  const down = descent * (1 - 0.78 * after + 0.45 * calls) * out,
    charge = ease((u - 28.6) / 2.4) * (1 - ease((u - 39) / 3)),
    wave = u < HEARD ? 0 : u < MARK.struck ? ease((u - HEARD) / (MARK.struck - HEARD)) : 1 - ease(after);
  const taking = ease((u - MARK.takes + 2.4) / 2.2);
  const ring = clamp((u - MARK.parks - 1) / 6) * (0.45 + 0.55 * taking) * (1 - ease((u - MARK.takes - 0.5) / 1.4));
  const throat = down * (0.62 + 0.35 * open + 0.17 * charge);
  // Pull the continuous sounds back at the flash, keeping every loop alive through the delay.
  // The ring comes back for the transmat first. Leave room for the low tail of the strike.
  const hush = ease((u - MARK.strikes + 0.04) / 0.14);
  const air = (back: number) => 1 - 0.88 * hush * (1 - ease((u - HEARD) / (back - HEARD)));
  const sky = air(MARK.struck - 0.4);
  const strain =
    0.37 * (1 - ease(u / MARK.parks)) +
    ease((u - MARK.dims + 3.3) / 3.4) * (0.45 + 0.35 * descent) * (1 - ease((u - MARK.struck) / 1.1));
  const turn = Math.sin((u - MARK.shows) * 0.55);
  const on = (id: string, voice: string, gain: number, rate: number, pan = 0, cut?: number): HeldSound[] =>
    gain > 0.01 ? [{ id, voice, gain, pan, rate, bus: 'axis', ...(cut && { cut }) }] : [];
  return [
    ...(strain > 0.01 ? [resonance(strain * sky, 0.48 * turn, open)] : []),
    ...on('ring', 'ring.hold', 1.17 * ring * air(MARK.takes - 0.6), 0.9 + 0.35 * taking, -0.14 * (1 - taking)),
    ...on('deep', 'axis.deep', 1.17 * down * sky, 0.8 + 0.3 * charge),
    ...on('throat', 'axis.throat', throat * sky, 0.9 + 0.5 * charge - 0.15 * calls, -0.28 * turn),
    // Opposite the throat, the plates pull back. The low note remains in the centre on a mono downmix.
    ...on('plates', 'hatchDrag', 0.67 * open * down * sky, 0.57 + 0.38 * charge, 0.67 * turn, 840 + 2340 * open),
    ...on('wave', 'axis.wave', 0.67 * wave, 0.7 + 0.5 * wave, -0.4 * (1 - wave), 910 + 4100 * wave),
  ];
}

export const axisSound: FilmSound = {
  ...{ moments, steps, held },
  rolling: ({ age, p, vehicles, pursuit }) =>
    (vehicles ?? []).filter((car) => car.id === pursuit?.ride).map((ride) => [rolledTo(ride, age), p, true] as const),
};

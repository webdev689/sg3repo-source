// What every kind of mission tells the player alike: a place's bearing on the compass, a clock, and the way out. The
// words are stand-ins.
import type { WayOut } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { length } from '../operations/ways.ts';
import { field } from './frame.ts';
import type { PromptLook } from './prompt.ts';
import { strip } from './strip.ts';
import type { Place } from './sortieTasks.ts';
import type { Orders, Stop } from './watchOrders.ts';

export type { Place };

export type Seen = { readonly p: Place };
/** What to press, as `hint` takes it. */
export type Prompt = [string, Pick<PromptLook, 'progress' | 'reading'>?];

export const far = ({ p }: Seen, { x, z }: Place) => Math.hypot(x - p.x, z - p.z);

/** The one of `places` nearest a point as it is flown. There is always one. */
export const nearest = (from: Place, places: readonly Place[]): Place =>
  places.reduce((one, other) => (far({ p: from }, other) < far({ p: from }, one) ? other : one));

/** The way on foot, where the ground knows one: both instruments tell its length. */
const way = ({ p }: Seen, to: Place): [number, number][] => field?.route?.(p, to) ?? [[to.x, to.z]];

/** A place on the compass. Whoever calls, a breach and one who is down are as far as they are, for a shot or a run. */
export const pin = (run: Seen, to: Place, focus: boolean, more?: Partial<Waypoint>): Waypoint => ({
  id: 0,
  focus,
  bearing: Math.atan2(to.x - run.p.x, run.p.z - to.z),
  distance: Math.ceil(more?.threat || more?.aid ? far(run, to) : length(run.p, way(run, to))),
  progress: 0,
  ...more,
});

export function stop(run: Seen, to: Place, title: string, hint: string, more?: Partial<Stop>): Stop {
  const path = way(run, to);
  return { x: to.x, z: to.z, title, hint, done: false, path, distance: length(run.p, path), ...more };
}

export const clock = (seconds: number) => {
  const whole = Math.ceil(seconds);
  return whole < 100 ? `${whole} S` : `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** The way out under the compass, once the squad may take it. `done` is what there is no more of to do. */
export function wayStrip({ phase, clock: left, span }: WayOut, done: string) {
  if (phase === 'arriving') strip('TRANSMAT ARRIVES', clock(left), 1 - left / span);
  else if (phase === 'closing') strip('TRANSMAT LEAVES', clock(left), 1 - left / span);
  else strip(`${done} / CALL TRANSMAT`, '', 1);
}

export const wayHint = (run: Seen, exit: WayOut): Prompt | undefined =>
  exit.phase === 'closing' && far(run, exit) > exit.radius ? ['Get inside the ring'] : undefined;

export function wayOrders(run: Seen, exit: WayOut, use: string): Orders {
  const called = exit.phase !== 'ready';
  return [
    'Get out',
    [stop(run, exit, 'Transmat', called ? 'Called' : 'Ready to call')],
    called ? 'Be inside the ring when it leaves.' : `${use}   Call it from the pad`,
    called ? 'It leaves whether or not you are there.' : '',
  ];
}

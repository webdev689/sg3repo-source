// What every kind of mission tells the player alike: a place's bearing on the compass, a clock, and the way out.
import type { WayOut } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { insideLanding } from '../operations/shiftLimits.ts';
import { length } from '../operations/ways.ts';
import { gold, ice, red } from './draw.ts';
import { field } from './frame.ts';
import type { PromptLook } from './prompt.ts';
import { strip } from './strip.ts';
import type { Place } from './sortieTasks.ts';
import type { MotorState } from '../../rules/vehicles.ts';
import type { Orders, Stop } from './watchOrders.ts';

export type { Place };

export type Seen = { readonly p: Place & { readonly inRing?: boolean } };
/** What to press, as `hint` takes it. */
export type Prompt = [string, Pick<PromptLook, 'progress' | 'reading' | 'pilot'>?];

export const far = ({ p }: Seen, { x, z }: Place) => Math.hypot(x - p.x, z - p.z);

/** The one of `places` nearest a point as it is flown. There is always one. */
export const nearest = (from: Place, places: readonly Place[]): Place =>
  places.reduce((one, other) => (far({ p: from }, other) < far({ p: from }, one) ? other : one));

/** The way on foot, where the ground knows one: both instruments tell its length. */
const way = ({ p }: Seen, to: Place): [number, number][] => field?.route?.(p, to) ?? [[to.x, to.z]];

/** Steer for the next turn on the wrist map, but count the whole trip.
 * Threats and downed soldiers keep their actual bearing and range. */
export function pin(run: Seen, to: Place, focus: boolean, more?: Partial<Waypoint>): Waypoint {
  const path = more?.threat || more?.aid ? undefined : way(run, to);
  const [x, z] = path?.[0] ?? [to.x, to.z];
  return {
    id: 0,
    focus,
    bearing: Math.atan2(x - run.p.x, run.p.z - z),
    distance: Math.ceil(path?.length ? length(run.p, path) : far(run, to)),
    ...more,
  };
}

export function stop(run: Seen, to: Place, title: string, hint: string, more?: Partial<Stop>): Stop {
  const path = way(run, to);
  return {
    x: to.x,
    z: to.z,
    title,
    hint,
    done: false,
    path,
    distance: path.length ? length(run.p, path) : far(run, to),
    ...more,
  };
}

export const clock = (seconds: number) => {
  const whole = Math.ceil(seconds);
  return whole < 100 ? `${whole} S` : `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

// Only older recordings need a local estimate. The live room tests height as well as distance.
export const outside = (run: Seen, exit: WayOut) => {
  if (run.p.inRing !== undefined) return !run.p.inRing;
  return field?.shift ? !insideLanding(field.shift, run.p, exit) : far(run, exit) > exit.radius;
};

/** The way out under the compass. The ring says where the player stands, never who will get out. */
export function wayStrip(run: Seen, exit: WayOut, done: string) {
  const { phase, clock: left, span } = exit;
  if (phase === 'ready') return strip(done, 'CALL TRANSMAT', 1, { tone: gold });
  if (phase !== 'arriving' && phase !== 'closing') return;
  const closing = phase === 'closing',
    away = outside(run, exit);
  strip(closing ? 'TRANSMAT LEAVES' : 'TRANSMAT ARRIVES', clock(left), 1 - left / span, {
    position: away ? 'OUTSIDE' : 'IN RING',
    tone: away ? (closing ? red : gold) : ice,
  });
}

export const wayHint = (run: Seen, exit: WayOut): Prompt | undefined =>
  exit.phase === 'closing' && outside(run, exit) ? ['Get inside the ring'] : undefined;

export function wayOrders(run: Seen & Pick<MotorState, 'ride'>, exit: WayOut, use: string): Orders {
  if (exit.phase === 'gone') return ['Extraction', [], 'The transmat has left.', ''];
  const called = exit.phase !== 'ready';
  return [
    'Extract',
    [stop(run, exit, 'Transmat', called ? 'Called' : 'Ready to call')],
    called
      ? 'Be inside the ring when it leaves.'
      : run.ride
        ? 'Get out at the pad to call the transmat.'
        : `${use}   Hold to call the transmat at the pad`,
    called ? `${exit.phase === 'closing' ? 'Leaves' : 'Arrives'} in ${clock(exit.clock)}` : '',
  ];
}

// One watch aboard the vessel. An actor's position is a function of the deck clock, so even when the camera
// turns away, they keep walking, finish their task and meet their relief on time.
import { shortest } from '../../gpu/raumData.ts';
import { BRIDGE_MOUTH, BRIDGE_Z } from '../../platform/vessel.ts';
import { type ModuleId, tiersOf } from '../../platform/vesselModules.ts';
import { watchStations } from '../../platform/watchStations.ts';
import { ease, mix } from '../scene/shared.ts';

export interface WatchPost {
  /** Place in the caller's roster of fit recruits. */
  readonly index: number;
  readonly x: number;
  readonly z: number;
  /** Clockwise from the bow (-Z), as for the commanders walking the same deck. */
  readonly yaw: number;
  readonly action: 'walk' | 'idle' | 'work' | 'talk';
  readonly age: number;
  /** Metres into this walk for the actor's stride. */
  readonly distance?: number;
  readonly station?: ModuleId;
  /** Sample the console reach in reverse as the recruit releases the controls. */
  readonly consoleTime?: number;
  readonly line?: string;
}

type Feet = Pick<WatchPost, 'x' | 'z'>;
type Stop = Feet & {
  yaw: number;
  at: number;
  via: [number, number][];
  slot?: ModuleId;
  tier?: number;
};

// Each pair trades places every half turn. Keep the two lanes separate all the way through the passage,
// pass inside the four transmat pads and leave the middle free in front of Operations and the crew console.
// A refit changes the work at a stop, never the ground under someone already walking to it.
const HALF = 72;
const [bay, coupling, chart, lift, rack, sensors] = watchStations;
const neck = BRIDGE_MOUTH - 0.55;
const stops: Stop[] = [
  { at: 0, x: 0.98, z: 8.6, yaw: -Math.PI / 2, via: [[4.3, 10.6]] },
  {
    at: 13.6,
    ...coupling,
    via: [
      [4.1, 16.9],
      [2.75, 18.7],
    ],
  },
  {
    at: 29.5,
    ...lift,
    via: [
      [2, 18.85],
      [-2, 18.85],
    ],
  },
  { at: 44, ...bay, via: [[-4.25, 18.6]] },
  {
    at: 57.5,
    ...rack,
    via: [
      [-2.85, 13.8],
      [-2.65, 10.1],
    ],
  },
  {
    at: HALF,
    x: -0.98,
    z: 8.6,
    yaw: Math.PI / 2,
    via: [
      [-0.72, 6],
      [-0.72, neck],
      [-2.45, -9.5],
    ],
  },
  {
    at: 97,
    ...chart,
    via: [
      [-2.1, -13.8],
      [-1, -15.1],
    ],
  },
  {
    at: 110,
    x: 0,
    z: BRIDGE_Z - 4.75,
    yaw: 0,
    via: [
      [1, -15.1],
      [2.1, -13.8],
    ],
  },
  {
    at: 119,
    ...sensors,
    via: [
      [2.45, -9.5],
      [0.72, neck],
      [0.72, 6],
    ],
  },
];

// Measure each walk just once. Walking distance, including the first and last half stride, drives the native rig.
const walks = stops.map((stop, index) => {
  const next = stops[(index + 1) % stops.length]!;
  const [x, z] = stops[(index + stops.length - 1) % stops.length]!.via.at(-1)!;
  const arrival = Math.atan2(stop.x - x, z - stop.z);
  const path = [stop, ...stop.via.map(([x, z]) => ({ x, z })), next];
  let length = 0;
  const legs = path.slice(1).map((b, i) => {
    const a = path[i]!;
    const from = length;
    length += Math.hypot(b.x - a.x, b.z - a.z);
    return { a, b, from, to: length, yaw: Math.atan2(b.x - a.x, a.z - b.z) };
  });
  return { stop, next, arrival, until: next.at || HALF * 2, length, legs };
});

type Tiers = ReturnType<typeof tiersOf>;

// The other recruit answers after the first has finished. A lone watch never talks to an empty passage.
function exchange(tiers: Tiers, n: number): [string, string] {
  switch (n % 8) {
    case 0:
      return tiers.bays
        ? ['Who left the hoist up?', 'I did. We need the clearance.']
        : ['You going down next?', 'If my number comes up.'];
    case 1:
      return ['You get any sleep?', 'Two hours. Best I’ve had all week.'];
    case 2:
      return tiers.drives >= 3
        ? ['Feel that through your boots?', 'The coils. I felt it too.']
        : ['Coffee still hot?', 'It was when I left.'];
    case 3:
      return ['Your sleeve’s torn.', 'I know. I like the breeze.'];
    case 4:
      if (tiers.bridge >= 3) return ['How’s the command gallery?', 'Quieter behind all that plating.'];
      return tiers.bridge >= 2
        ? ['How’s the new sensor array?', 'Picks up every tug in orbit.']
        : ['Still got my wrench?', 'Left it by your bunk.'];
    case 5:
      return ['You still owe me a rematch.', 'You still owe me ten Credits.'];
    case 6:
      return tiers.bays >= 3
        ? ['Where did you put the spares?', 'Top shelf. Past the crane.']
        : ['Who keeps taking my mug?', 'The red one? That’s mine.'];
    default:
      return ['Save me a seat at mess?', 'Better hurry.'];
  }
}

const STEP = 0.32;
const ramp = (t: number) => (t < STEP ? (t * t) / (2 * STEP) : t - STEP / 2);
// Turn on planted feet, carrying just the last quarter of a pivot into the first step.
const TURN = 0.6;
const PIVOT = TURN * 0.75;
const SETTLE = 0.5;

function post(index: number, count: number, tiers: Tiers, clock: number): WatchPost {
  const t = (clock + (index % 2) * HALF) % (HALF * 2);
  const { stop, next, arrival, until, length, legs } = walks.find((part) => part.until > t)!;
  const { x, z, yaw, at, slot, tier } = stop;
  const speed = 1.33 + ((index * 5 + at) % 8) * 0.023;
  const span = length / speed + STEP;
  const left = until - t;
  if (left > span) {
    const age = t - at;
    const wait = left - span;
    if (slot && tier && tiers[slot] >= tier && age >= SETTLE && wait > SETTLE) {
      const consoleTime = Math.min(age, wait) - SETTLE;
      return { index, x, z, yaw, action: 'work', station: slot, age: age - SETTLE, consoleTime };
    }
    if ((at === 0 || at === HALF) && (index ^ 1) < count) {
      const meeting = Math.floor(clock / HALF) - 2;
      const pair = index >> 1;
      const turn = at === 0 ? 0 : 1;
      const speaking = age - (turn ? 4.25 : 0.8);
      // A full deck leaves quiet intervals between handovers.
      if (speaking >= 0 && speaking < 2.95 && (count < 6 || meeting % 2 === pair >> 1)) {
        // In order of arrival, the first two pairs relieve one another, then the second two.
        const topic = count < 4 ? meeting : 2 * meeting + (pair < 2 ? 1 - pair : pair - 2);
        const line = exchange(tiers, topic)[turn];
        return { index, x, z, yaw, action: 'talk', line, age: speaking };
      }
    }
    const facing =
      age < PIVOT
        ? shortest(yaw, arrival, ease((PIVOT - age) / TURN))
        : shortest(yaw, legs[0]!.yaw, ease((PIVOT - wait) / TURN));
    return { index, x, z, yaw: facing, action: 'idle', age };
  }

  const age = span - left;
  const distance = age < left ? ramp(age) * speed : length - ramp(left) * speed;
  const legIndex = legs.findIndex((edge) => distance <= edge.to);
  const leg = legs[legIndex]!;
  const fraction = (distance - leg.from) / (leg.to - leg.from);
  const from = legs[legIndex - 1]?.yaw ?? yaw;
  const to = legs[legIndex + 1]?.yaw ?? next.yaw;
  const entering = shortest(from, leg.yaw, ease(legIndex ? 0.5 + (distance - leg.from) / 0.72 : (age + PIVOT) / TURN));
  const facing = shortest(
    entering,
    to,
    ease(legIndex + 1 < legs.length ? 0.5 - (leg.to - distance) / 0.72 : 1 - (left + PIVOT) / TURN),
  );
  return {
    index,
    x: mix(leg.a.x, leg.b.x, fraction),
    z: mix(leg.a.z, leg.b.z, fraction),
    yaw: facing,
    action: 'walk',
    age,
    distance,
  };
}

/** All eight berths can be on watch at once. Additional hires do not move the recruits already on deck. */
const starts = [98, 132.25, 114.7, 79.7];
export function deckWatch(count: number, fitted: number, seconds: number): WatchPost[] {
  if (!(count > 0) || !Number.isFinite(seconds)) return [];
  const tiers = tiersOf(fitted);
  const positions: WatchPost[] = [];
  for (let index = 0; index < Math.min(count, 2 * starts.length); index++) {
    positions.push(post(index, count, tiers, Math.max(0, seconds) + starts[index >> 1]!));
  }
  return positions;
}

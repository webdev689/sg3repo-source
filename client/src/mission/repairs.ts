// What the Repair Tool reaches, as the rules measure it (`repairs.rs`), and the road out of the relay's yard: the
// tool, the disabled Panther and the crew who climb aboard it.
import { fieldKeys } from '../platform/keyBindings.ts';
import type { Prefs } from '../platform/messages.ts';
import type { FieldUtility } from './arms/fieldUtility.ts';
import { hullPercent, withGear, worn } from './mount.ts';
import { SCALE } from './field/meerkatGauge.ts';
import { frameName, type MotorState, type VehicleState } from '../rules/vehicles.ts';

/** Half a hull's width and length, and how near it the tool works, metres. */
export const hullHalf = { panther: [1.3, 2.52], meerkat: [1.1 * SCALE, 1.75 * SCALE], mastiff: [1.35, 1.15] } as const;
/** Top of the hull without its turret, as in Frame::size. */
export const hullHeight = { panther: 2.18, meerkat: 1.35 * SCALE, mastiff: 2.5 } as const;
export const REACH = 2.1;

/** Where the Repair Tool lands, on the far side of the ring, and how many seconds into the repairs, as the rules send
 *  it (`TOOL` and `DELIVERED` in `finale.rs`). */
export const landing = { x: 0, z: -102.7 } as const;
export const delivered = 5.4;

type Place = { readonly x: number; readonly z: number };
export type Bench = MotorState & {
  readonly p: Place;
  readonly utility?: FieldUtility;
  readonly conquest?: Parameters<typeof withGear>[1];
};
type Yard = Bench & {
  readonly wave: number;
  readonly soldier?: { readonly low: boolean; readonly bionicArm: boolean };
  readonly action?: string;
  readonly thrown?: unknown;
  readonly support?: { readonly flight?: unknown } | null;
};

/** How far a place is from a vehicle's hull. */
export function hullGap(car: VehicleState, { x, z }: Place) {
  const [dx, dz] = [x - car.x, z - car.z],
    [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
  const [wide, long] = hullHalf[car.frame];
  return Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - wide), Math.max(0, Math.abs(dz * c - dx * s) - long));
}

/** The room checks sight lines and height. Older recordings only have the hull positions. */
export function mendable({ tool, vehicles, p, ride, utility, conquest }: Bench): VehicleState | undefined {
  if (!tool || ride) return;
  const near = utility?.item.kind === 'repairTool' ? utility.item.near : undefined;
  if (near === null) return;
  let closest: VehicleState | undefined;
  let reach = REACH;
  for (const hull of vehicles ?? []) {
    if (hull.wrecked !== null || hull.hostile || hull.hp <= 0) continue;
    if (near !== undefined) {
      if (hull.id === near) return withGear(hull, conquest);
      continue;
    }
    const gap = hullGap(hull, p);
    if (gap >= reach) continue;
    const car = withGear(hull, conquest);
    if (worn(car) <= 0) continue;
    closest = car;
    reach = gap;
  }
  return closest;
}

/** Whether the Repair Tool is in the player's hand. */
export const toolUp = ({ utility }: Pick<Bench, 'utility'>) => utility?.item.kind === 'repairTool' && utility.held;

/** Whether the utility slot's key takes the tool out for a machine beside the player, as they are told it does. */
export const toolOffered = (run: Bench) => !toolUp(run) && run.utility?.item.kind === 'repairTool' && !!mendable(run);

/** The utility slot's key and the one that runs the tool, by how the game is played. */
const keysOf = (touch: boolean, pad: boolean, prefs?: Pick<Prefs, 'keyPreset'>) =>
  touch
    ? (['Utility', 'REPAIR'] as const)
    : pad
      ? (['D-pad ←', 'RT'] as const)
      : ([fieldKeys(prefs).utility, 'Click'] as const);

/** What a press does with the tool from here, and how whole the hull it is held to is. */
interface ToolPrompt {
  readonly prompt: string;
  readonly reading?: string;
  readonly progress?: number;
}
export function toolPrompt(
  run: Bench,
  touch: boolean,
  pad: boolean,
  prefs?: Pick<Prefs, 'keyPreset'>,
): ToolPrompt | undefined {
  const [draw, works] = keysOf(touch, pad, prefs);
  // Badly hurt, the slot hands over a Medpatch first.
  if (!toolUp(run)) return toolOffered(run) ? { prompt: draw + '   Repair Tool' } : undefined;
  const car = mendable(run);
  if (!car) return { prompt: 'Stand beside a damaged vehicle' };
  const progress = 1 - worn(car);
  return {
    prompt: `Hold ${works}   Repair the ${frameName[car.frame]}`,
    reading: hullPercent(car) + '%',
    progress,
  };
}

interface YardGuide {
  readonly order: string;
  readonly stop: Place & { readonly title: string; readonly hint: string };
  readonly action: string;
  readonly hint: string;
}

/** What the player is to do in the yard once the riflemen are down, by the keys they play with. */
export function yardGuide(
  run: Yard,
  touch: boolean,
  pad: boolean,
  prefs?: Pick<Prefs, 'keyPreset'>,
): Partial<ToolPrompt> & YardGuide {
  const key = touch ? 'Use' : pad ? 'A' : 'E';
  const car = run.vehicles?.[0];
  const ring = { x: 0, z: -101 };
  if (!car || run.wave < 1)
    return {
      order: 'Hold the yard',
      stop: { ...ring, title: 'Transmat', hint: 'Coils cut' },
      action: 'The ring cannot send you home.',
      hint: 'Wait for the commander.',
    };
  const panther = { x: car.x, z: car.z };
  const near = hullGap(car, run.p) < REACH;
  const [draw, works] = keysOf(touch, pad, prefs);
  const done = Math.floor((100 * car.hp) / car.full);
  if (!run.tool)
    return {
      order: 'Take the Repair Tool',
      stop: { ...landing, title: 'Repair Tool', hint: 'On the ring' },
      action: 'Pick it up from the ring.',
      hint: 'The Panther by the east fence needs it.',
      ...(Math.hypot(run.p.x - landing.x, run.p.z - landing.z) < 3.45 && { prompt: key + '   Take the Repair Tool' }),
    };
  if (car.hp < car.full) {
    // The recruit can still have Medpatches. The same key hands one over first when badly hurt.
    const patch = run.utility?.item.kind === 'medkit';
    const heal = patch && run.soldier?.low && !run.soldier.bionicArm;
    const drawTool = toolUp(run) ? `Hold ${works} beside the hull.` : `Take out the Repair Tool with ${draw}.`;
    return {
      order: 'Repair the Panther',
      stop: { ...panther, title: 'Panther', hint: `Hull ${done}%` },
      action: heal ? `Use a Medpatch with ${draw} first.` : patch ? 'Stand beside the Panther.' : drawTool,
      hint: run.wave > 3 ? 'The recruits cover you.' : 'Stay within reach of it.',
      ...(near &&
        (heal && !run.utility?.held ? { prompt: draw + '   Use Medpatch' } : toolPrompt(run, touch, pad, prefs))),
    };
  }
  if (run.wave === 5)
    return {
      order: 'Clear the north fence',
      stop: { x: 0, z: -134, title: 'North fence', hint: 'Riflemen' },
      action: 'Help the recruits finish them.',
      hint: 'The crew board once the yard is quiet.',
      ...(near && { prompt: 'Clear the fence first' }),
    };
  const all = !!run.allies?.length && run.allies.every((ally) => ally.aboard);
  // What the player has thrown or called down lands before the rules let them leave.
  const called = run.action === 'throw' || !!run.thrown || !!run.support?.flight;
  return {
    order: 'Board the Panther',
    stop: { ...panther, title: 'Panther', hint: all ? 'Ready to leave' : 'Crew boarding' },
    action: 'Take the gun on its roof.',
    hint: 'The second ring is ten klicks out.',
    ...(near && { prompt: !all ? 'Wait for the crew' : called ? 'Wait for your orbital' : key + '   Take the gun' }),
  };
}

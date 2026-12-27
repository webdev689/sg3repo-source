// The same observer impact for the ground, escape arrow, tally and wrist map.
import type { OrdnanceEvent, StrikeWork } from '../../rules/ordnance.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { hullGap, hullHeight } from '../repairs.ts';
import { BOMB, OPENS, PIECE } from './clock.ts';

export type Position = { readonly x: number; readonly y?: number; readonly z: number; readonly hull?: VehicleState };

export function exposed(run: {
  readonly p: Position;
  readonly vehicles?: readonly VehicleState[] | undefined;
  readonly ride?: { readonly id: number } | undefined;
}): Position {
  const id = run.ride?.id;
  const hull = id === undefined ? undefined : run.vehicles?.find((car) => car.id === id && car.wrecked === null);
  return hull ? { x: hull.x, z: hull.z, hull } : run.p;
}

// conquest/battery.rs measures from the nearest point on a hull and weights height differently on foot.
function exposedTo(player: Position, x: number, y: number, z: number, radius: number) {
  const hull = player.hull;
  if (hull) {
    const vertical = Math.max(0, hull.y - y, y - hull.y - hullHeight[hull.frame]);
    return Math.hypot(hullGap(hull, { x, z }), vertical) < radius;
  }
  return Math.hypot(player.x - x, ((player.y ?? y) - y) / 2, player.z - z) <= radius;
}

/** Whether a round from orbit is an enemy observer's: the event says the way up to the guns that fired it, and the
 *  enemy's are on the other side of the sky from the squad's own vessel (`guns.rs`). */
export const enemyRound = ({ dx }: Pick<OrdnanceEvent, 'dx'>) => dx < 0;

/** The first incoming round that threatens us, otherwise the next to land. Once fired its foot accounts for roofs. */
export function observerImpact(work: StrikeWork, player?: Position) {
  if (!work.army || work.age < 0) return;
  const rail = work.slot === PIECE.railcannon;
  const radius = rail ? 4 : 12;
  const impact = (x: number, y: number, z: number, hit: number, number: number) => {
    if (work.age >= hit) return;
    const danger = work.army === 'theirs' && !!player && exposedTo(player, x, y, z, radius);
    return { x, y, z, hit, radius, number, danger, progress: work.age / hit };
  };
  if (work.slot === PIECE.artillery) return impact(work.x, work.y, work.z, BOMB.hits, 1);
  if (rail && !work.rounds?.length) return impact(work.x, work.y, work.z, OPENS[work.slot]!, 1);
  if (!rail && work.slot !== PIECE.barrage) return;
  let first: ReturnType<typeof impact>;
  for (const round of work.rounds ?? []) {
    const [x, y, z] = round.foot ?? [round.x, work.y, round.z];
    const shot = impact(x, y, z, round.at, round.gun + 1);
    if (shot?.danger) return shot;
    first ??= shot;
  }
  return first;
}

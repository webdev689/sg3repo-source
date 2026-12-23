// The hold prototype's mission: the gates, the machine and the way out in the place it is held in.
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import { distance, random, shuffled, type XZ } from '../../client/src/mission/operations/land.ts';
import { Flow, planSortie, stand, type Ground, type Plan, type Spot } from './sortiePlan.ts';

/** Half a gate's opening. */
export const opening = 6;

export interface Gate extends Spot {
  inner: boolean;
  /** Along the wall, one metre. */
  along: XZ;
  /** Out through the gate, one metre. */
  out: XZ;
}
export interface Stand {
  core: XZ;
  /** The four in the outer wall, then the four in the inner one. */
  gates: Gate[];
}

/** A region's mission: a hold where it has a place for one, else the jobs in the open. */
export const planMission = (ground: Ground, seed: number, spots?: Spot[]) =>
  heldPlace(ground.region) ? planStand(ground, seed) : planSortie(ground, seed, spots);

/** The mission on that ground: its gates by the compass, a machine in the middle, supplies and a way out between the
 * two walls. */
export function planStand(ground: Ground, seed: number): Plan {
  const place = heldPlace(ground.region)!,
    r = random(seed ^ ground.region.seed ^ 0x40bd),
    { plan, world } = place,
    core = world(plan.centre);
  const gates = [plan, plan.keep!].flatMap(({ gates: four }, at) => {
    const made = four.map((g): Gate => {
      const here = world(g),
        toward = (yaw: number, step: number): XZ => {
          const to = world({ x: g.x + step * Math.cos(yaw), z: g.z + step * Math.sin(yaw) });
          return { x: to.x - here.x, z: to.z - here.z };
        };
      return { ...here, name: '', inner: at > 0, along: toward(g.yaw, 1), out: toward(g.yaw + Math.PI / 2, 1) };
    });
    for (const gate of made) {
      const quarter = Math.round(Math.atan2(gate.out.x, -gate.out.z) / (Math.PI / 2)) & 3;
      gate.name = (gate.inner ? 'inner ' : '') + ['north', 'east', 'south', 'west'][quarter]! + ' gate';
    }
    return made;
  });
  const reach = new Flow(ground, core, 180, (x, z) => distance({ x, z }, core) < 178),
    // On the road inside the outer wall, far enough along it that the gate's own use never covers it.
    beside = ({ x, z, out, along }: Gate, name: string): Spot => {
      const side = r() < 0.5 ? -17 : 17,
        at = { x: x - out.x * 10.5 + along.x * side, z: z - out.z * 10.5 + along.z * side };
      return { name, ...stand(ground, at, 0, 6, reach)! };
    },
    [exit, ...stops] = shuffled(gates.slice(0, 4), r);
  const first = gates[4]!.out;
  return {
    ...{ seed, ground, reach, centre: core, radius: 128, jobs: [] },
    // Beside the machine, with an inner gate ahead.
    landing: stand(ground, { x: core.x + first.x * 7, z: core.z + first.z * 7 }, 0, 8, reach)!,
    exit: beside(exit!, 'Way out'),
    extras: stops.slice(0, 2).map((gate) => beside(gate, 'Supplies')),
    hold: { core, gates },
  };
}

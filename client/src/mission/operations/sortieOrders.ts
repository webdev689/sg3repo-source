// Assign tasks only after the region has proved it has the necessary places and a walk between them.
import { After } from '../../../../shared/war/aftermath.ts';
import { distance, type XZ } from './land.ts';
import { digBunker } from './bunker.ts';
import { campRadius, type Camp, type Job, type Refusal, type SortiePlan, type Spot } from './sortiePlan.ts';

/** Only one camp may fit on an island. The first weapon then stays with the main guard. */
export function guardedCamp(camps: readonly Camp[]) {
  return camps
    .slice(2)
    .reduce((one, other) => (campRadius[other.size] > campRadius[one.size] ? other : one), camps[1] ?? camps[0]!);
}

/** Sortie::read builds the mission's machine and nests after the terrain survey.
 * Keep the four-metre landing area clear of those footprints on every assignment. */
export function padRefusal({ ground, jobs, camps }: SortiePlan, id: number, top: number): Refusal | undefined {
  const why = ground.refuses(id, top);
  if (why) return why;
  const at = ground.place(id);
  const hits = (solid: XZ, half: number) => {
    const dx = Math.max(0, Math.abs(solid.x - at.x) - half);
    const dz = Math.max(0, Math.abs(solid.z - at.z) - half);
    return dx * dx + dz * dz <= 16;
  };
  if (jobs.some((job) => job.task === 'machine' && hits(job, 1.6))) return 'No room to land';
  if (camps.some((camp) => camp.nests.some((nest) => hits(nest, 0.95)))) return 'No room to land';
  return undefined;
}

export function assign(plan: SortiePlan, seed: number, drill?: number): SortiePlan {
  const intel = ((plan.field.after ?? 0) & After.intel) !== 0;
  // A raw named survey remains the classic drill. Daily orders and numbered practice rotate together.
  const order = intel ? 7 : (drill ?? (seed === plan.region.seed ? 0 : seed % 8));
  if (!order && seed === plan.region.seed) return plan;
  // An optional powered shelter must not take the second colony away from a purge order.
  const keepBoth = order === 1 && plan.camps.filter((c) => c.nests.length > 0).length === 2;
  const site = keepBoth ? plan : digBunker(plan, seed, order === 5);
  const [machine, camp, cell] = site.jobs;
  if (machine?.task !== 'machine' || camp?.task !== 'nest' || cell?.task !== 'carry') return site;
  const station = ({ x, z, name }: Spot): Job => ({ task: 'station', x, z, name });
  const nest = (id: number): Job => {
    const { x, z } = site.camps[id]!;
    return { task: 'nest', camp: id, x, z };
  };
  // The radio log and the power cell need separate approaches. Use a spare guard post, then clear ground.
  const radio = () => {
    const reserved = [machine, cell, cell.to, site.exit, ...site.caches, ...site.finds, ...site.containers];
    const clear = (at: XZ) =>
      reserved.every((spot) => distance(spot, at) > 7) &&
      site.finds.every((spot) => spot.kind !== 'shards' || distance(spot, at) > 40);
    const post = site.camps.find((p) => p.size === 'post' && clear(p));
    if (post) return station({ x: post.x, z: post.z, name: 'Roadblock' });
    const origin = site.ground.near(cell);
    for (let n = 4; n <= 18; n++)
      for (let turn = 0; turn < 8; turn++) {
        const id = site.ground.step(
          origin,
          Math.round(n * Math.cos((turn * Math.PI) / 4)),
          Math.round(n * Math.sin((turn * Math.PI) / 4)),
        );
        if (id < 0 || !site.ground.outdoors(id) || !site.ground.flat(id)) continue;
        const at = site.ground.place(id);
        if (clear(at)) return station({ ...at, name: cell.name });
      }
    return undefined;
  };
  const jobs = (...steps: Job[]): SortiePlan => ({ ...site, order, jobs: steps });
  switch (order) {
    case 1: {
      const other = site.camps.findIndex((held, i) => i !== camp.camp && held.nests.length && i !== site.bunker?.camp);
      return other >= 0 ? jobs(camp, nest(other), machine) : site;
    }
    case 2:
    case 3: {
      const log = radio();
      if (!log) return site;
      return order === 2 ? jobs(log, cell, machine) : jobs(cell, log, machine);
    }
    case 4:
    case 7:
      return jobs(station(cell), station(cell.to), station(machine));
    case 5: {
      const bunker = site.bunker;
      if (!bunker || bunker.camp === camp.camp) return site;
      return jobs(camp, nest(bunker.camp), station(machine));
    }
    case 6:
      return jobs(station(cell), station(cell.to), machine);
    default:
      return site;
  }
}

// Fortify roads between jobs only once the landing is chosen. A cached survey must still support a different
// landing later on. Keep existing solid numbers (including Extraction's furniture) by appending the new pieces.
import { diverted } from './afterRoad.ts';
import { fromLine } from './conquestPlan.ts';
import { fortify, type Outpost } from './conquestWorks.ts';
import { sections } from './fieldOrders.ts';
import { distance, random, type XZ } from './land.ts';
import { buildings, solids } from './missionGround.ts';
import { OpenGround, type SortiePlan } from './sortiePlan.ts';

export function lineWorks(plan: SortiePlan, drop: XZ, seed: number) {
  const { ground, jobs, exit, field, camps, finds, caches, containers } = plan,
    // March out to the nearest task, across the country between the other two and back to the pad.
    ahead = jobs.toSorted((a, b) => distance(a, drop) - distance(b, drop)),
    route = [drop, ...ahead, exit],
    keep = [
      ...route,
      ...(plan.bunker ? [plan.bunker.entry] : []),
      ...jobs.flatMap((job) => (job.task === 'carry' ? [job.to] : [])),
      ...camps,
      ...camps.flatMap((camp) => camp.nests),
      ...caches,
      ...finds,
      ...containers,
    ],
    posts = sections(
      ground,
      route.slice(1).map((end, i) => [route[i]!, end]),
      keep,
      ({ x, z }) => ground.within(x, z) > 40,
    );
  const roads = posts.flatMap((post) => (post.road ? [[post, post.road]] : [])),
    clear = (at: XZ, radius: number) =>
      ground.within(at.x, at.z) > radius + 12 &&
      (!plan.bunker || Math.min(distance(plan.bunker, at), distance(plan.bunker.entry, at)) > radius + 26) &&
      keep.every((p) => distance(p, at) > radius + 9) &&
      posts.every((p) => distance(p, at) > radius + 5) &&
      roads.every((line) => fromLine(line, at) > radius + 4),
    // On a broken line only the first position retains a shelter.
    yards = field.region === 'held' ? 3 : field.region === 'contested' ? 2 : 1,
    repairs = solids - plan.parts.length >= 4 ? diverted(plan, clear) : [],
    works = fortify(
      ground,
      posts.slice(0, yards),
      { ours: field.ours, theirs: field.ours },
      (at, radius) => clear(at, radius) && repairs.every((panel) => distance(at, panel) > radius + 2),
      solids - plan.parts.length - repairs.length,
      random(seed ^ 0x46524e54),
    ),
    bare = { plan, posts, outposts: [] as Outpost[] };
  if (!works?.parts.length && !repairs.length) return bare;
  const parts = [...plan.parts, ...repairs, ...(works?.parts ?? [])];
  if (new Set(parts.flatMap(({ built }) => (built ? [built.of] : []))).size > buildings) return bare;
  // A camp in a pass must never close the only route to a task, container approach or the way home.
  const built = new OpenGround(plan.region, plan.centre, parts);
  built.flood(built.near(drop), 1, 2);
  if ([...keep, ...posts].some((at) => ground.room[ground.near(at)] === 2 && built.room[built.near(at)] !== 2))
    return bare;
  return { plan: { ...plan, parts, ground: built }, posts, outposts: works?.outposts ?? [] };
}

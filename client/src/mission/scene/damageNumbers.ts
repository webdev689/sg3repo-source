// Like muzzle kick, the numbers follow this run's effects through fixed ticks.
// Nothing is inferred from a rendered enemy (it can die and disappear between frames).
import type { MissionEvent } from '../../rules/mission.ts';
import type { G } from '../render/g.ts';
import type { Particle, Run } from '../run.ts';
import { shotClearance } from './cameraClearance.ts';
import type { Edges } from './screen.ts';
import { abs, ease, max, min } from './shared.ts';

type Impact = Extract<MissionEvent, { kind: 'damage' }>;
const history = new WeakMap<Particle[], Impact[]>();
const lifetime = 0.78;
const limit = 12;

/** Group very fast contacts on one target before rounding. The window starts at
 * the first impact so a sustained burst can never keep a number alive forever. */
export function trackDamage(
  previous: Particle[] | undefined,
  now: Particle[],
  t: number,
  events: readonly MissionEvent[],
  enabled: boolean,
) {
  let hits = previous && enabled ? history.get(previous) : undefined;
  if (hits) hits = hits.filter((hit) => t >= hit.born && t - hit.born < lifetime);
  if (enabled) {
    for (const event of events) {
      if (event.kind === 'clear' || event.kind === 'scene') hits = undefined;
      if (event.kind !== 'damage' || !(event.amount > 0)) continue;
      hits ??= [];
      const last = hits.findLastIndex((h) => h.id === event.id);
      const prior = hits[last];
      if (prior && prior.result === event.result && event.born - prior.born < 0.16) {
        hits[last] = { ...prior, amount: prior.amount + event.amount };
      } else {
        if (hits.length === limit) hits.shift();
        hits.push(event);
      }
    }
  }
  if (hits?.length) history.set(now, hits);
  else history.delete(now);
}

interface Label {
  x: number;
  y: number;
  value: string;
  result: Impact['result'];
  alpha: number;
  size: number;
}

/** Keep the point of impact fixed in the world even if the victim moves.
 * Newest first, so the fresh hit keeps the closest spot to the target. */
export function damageLabels(
  run: Run,
  view: Pick<G, 'cam' | 'project'>,
  edge: Edges,
  steady: boolean,
  drill = false,
  meter = false,
): Label[] {
  const hits = history.get(run.fx);
  const labels: Label[] = [];
  if (!hits) return labels;
  const { cam } = view;
  for (let i = hits.length - 1; i >= 0; i--) {
    const hit = hits[i]!;
    const age = run.t - hit.born;
    if (age < 0 || age >= lifetime) continue;
    const point = view.project(hit.x, hit.y, hit.z);
    if (point.depth <= 0.04 || point.x < edge.l || point.x > 768 + edge.r || point.y < edge.t || point.y > 432 + edge.b)
      continue;
    if (shotClearance(run, cam, hit, drill) < 0.9999) continue;

    const rise = steady ? 0 : 32 * (1 - (1 - age / lifetime) ** 2);
    const x = Math.round(point.x + (point.x > 768 + edge.r - 76 ? -38 : 38));
    const start = Math.round(min(432 + edge.b - 66, point.y - 28 - rise));
    // Resolve overlaps upwards, leaving the cross and the Bulwark's warnings clear.
    const top = edge.t + (meter && x >= 233 + edge.l && x <= 616 + edge.r ? 120 : 82);
    let y = start;
    while (y >= top && y >= start - 63) {
      if (abs(x - 384 - edge.x) < 47 && abs(y - 216 - edge.y) < 31) y = 185 + edge.y;
      const above = labels.find((a) => abs(a.x - x) < 52 && abs(a.y - y) < 21);
      if (!above) break;
      y = above.y - 21;
    }
    if (y < top || y < start - 63) continue;
    const value = hit.amount < 1 - 1e-9 ? '<1' : String(Math.round(hit.amount));
    const alpha = 1 - ease((age - 0.46) / (lifetime - 0.46));
    const size = (hit.result === 'hit' ? 15 : 17) + (steady ? 0 : Math.round(3 * max(0, 1 - age / 0.12)));
    labels.push({ x, y, result: hit.result, value, alpha, size });
  }
  return labels;
}

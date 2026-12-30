// The run's sparks, which the rules leave to the page (`run.fx` in ChatGPT's build): made from each burst the rules
// send, by its seed, and burnt out each tick of a step played by hand, as the reference's tick filtered them.
import { noteShot } from '../mission/arms/kick.ts';
import type { Particle } from '../mission/run.ts';
import { burst, expire, seeded } from '../mission/scene/burst.ts';
import { trackDamage } from '../mission/scene/damageNumbers.ts';
import { trackLattice } from '../mission/scene/latticeMotion.ts';
import { trackHits } from '../mission/scene/shotMarks.ts';
import { stain } from '../mission/scene/trauma.ts';
import { trackOrdnance } from '../mission/ordnance/strikes.ts';
import { stageOf } from '../platform/introStage.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

/** The sparks after a tick that took the run from `before` to `after` and said `events`. */
export function sparked(
  sparks: Particle[],
  before: Pick<MissionState, 't' | 'step'> | null,
  after: Pick<MissionState, 't'> | MissionState,
  events: readonly MissionEvent[],
  damageNumbers = true,
): Particle[] {
  // A tick that stepped a step played by hand burns them out before it makes any.
  let now = before && after.t !== before.t && stageOf(before.step).play ? expire(sparks, after.t) : sparks;
  let cleared = false;
  for (const event of events) {
    if (event.kind === 'clear') {
      now = [];
      cleared = true;
    } else if (event.kind === 'burst') {
      const { born, seed, x, y, z, color, count, speed } = event;
      burst(now, born, seeded(seed), x, y, z, color, count, speed);
    }
  }
  trackDamage(
    before && after.t >= before.t ? sparks : undefined,
    now,
    after.t,
    events,
    damageNumbers && !('dead' in after && after.dead),
  );
  if ('host' in after) {
    trackLattice(sparks, now, after, cleared);
    stain(sparks, now, after, cleared);
    trackHits(sparks, now, after, cleared);
    noteShot(sparks, now, after, cleared);
    trackOrdnance(events, after);
  }
  return now;
}

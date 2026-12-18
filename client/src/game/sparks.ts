// The run's sparks, which the rules leave to the page (`run.fx` in ChatGPT's build): made from each burst the rules
// send, by its seed, and burnt out each tick of a step played by hand, as the reference's tick filtered them.
import type { Particle } from '../mission/run.ts';
import { burst, expire, seeded } from '../mission/scene/burst.ts';
import { manual } from '../mission/scene/shared.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

/** The sparks after a tick that took the run from `before` to `after` and said `events`. */
export function sparked(
  sparks: Particle[],
  before: Pick<MissionState, 't' | 'step'> | null,
  after: Pick<MissionState, 't'>,
  events: readonly MissionEvent[],
): Particle[] {
  // A tick that stepped a step played by hand burns them out before it makes any.
  let now = before && after.t !== before.t && manual.includes(before.step) ? expire(sparks, after.t) : sparks;
  for (const event of events) {
    if (event.kind === 'clear') now = [];
    else if (event.kind === 'burst') {
      const { born, seed, x, y, z, color, count, speed } = event;
      burst(now, born, seeded(seed), x, y, z, color, count, speed);
    }
  }
  return now;
}

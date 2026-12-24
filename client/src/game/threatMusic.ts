// The story controls films, the boss and the siege. Inside the wreck a nearby, exposed
// threat can interrupt the exploration bed. Crossing a scene boundary needn't start a fight.
import { runs } from '../mission/passages.ts';
import { MARK } from '../mission/scene/axisClock.ts';
import { phases } from '../platform/introStage.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState, Step } from '../rules/mission.ts';

type Listener = Pick<
  MissionState,
  't' | 'step' | 'age' | 'host' | 'p' | 'walls' | 'dead' | 'contactClosed' | 'hold' | 'sortie' | 'conquest'
> & {
  profile?: Pick<MissionState['profile'], 'intro'>;
};
const variable: readonly Step[] = ['breach', 'survivors', 'throw', 'inbound', 'heavy', 'vault'];

// Short rays against the same high partitions and breakable seals as the route.
// Low obstacles and broken plates do not hide a fight. The encounter can't be
// given away by an actor only a few metres away on the other side of steel.
function exposed({ p, walls }: Listener, foe: MissionEnemy): boolean {
  const spanX = foe.x - p.x;
  const spanZ = foe.z - p.z;
  for (const wall of walls) {
    if (wall.broken >= 0 || (wall.kind !== 'hull' && wall.kind !== 'frag')) continue;
    const left = wall.x - wall.w * 0.5 - p.x;
    const right = left + wall.w;
    const far = wall.z - wall.d * 0.5 - p.z;
    const near = far + wall.d;
    if (
      left > Math.max(0, spanX) ||
      right < Math.min(0, spanX) ||
      far > Math.max(0, spanZ) ||
      near < Math.min(0, spanZ)
    )
      continue;
    const start = Math.max(
      0,
      spanX ? (spanX > 0 ? left : right) / spanX : 0,
      spanZ ? (spanZ > 0 ? far : near) / spanZ : 0,
    );
    const end = Math.min(
      1,
      spanX ? (spanX > 0 ? right : left) / spanX : 1,
      spanZ ? (spanZ > 0 ? near : far) / spanZ : 1,
    );
    if (start <= end) return false;
  }
  // Both rails and the listener-to-enemy segment are linear between successive
  // stations. Testing their shared endpoints exactly also catches shallow corners.
  if (spanZ !== 0)
    for (const stops of runs)
      for (const node of stops) {
        const fraction = (node.z - p.z) / spanZ;
        if (fraction > 0 && fraction < 1 && Math.abs(p.x + fraction * spanX - node.x) > node.r) return false;
      }
  return true;
}

// A quiet section gets the room microphones by themselves. Distance along
// the wreck, rather than seconds played, decides when a crossing is audible.
function atmosphere(run: Listener) {
  if (run.step === 'search') return run.p.z > 305 ? 'triage' : 'signal';
  if (run.step === 'breach' || run.step === 'survivors') {
    if (run.p.z < 62) return 'ossuary';
    if (run.p.z < 189) return 'quarantine';
    if (run.p.z < 277) return 'pumps';
  }
  return 'signal';
}

export class ThreatMusic {
  private until = -Infinity;
  private fieldUntil = -Infinity;
  private previous = -Infinity;
  private cue = '';
  private current?: Step;

  /** Advance on mission time, once per simulation update. Return only audible changes. */
  update(run: Listener): string | undefined {
    const before = this.cue;
    this.current = run.step;
    if (!variable.includes(run.step) || run.dead || run.contactClosed || run.t < this.previous) this.until = -Infinity;
    if (run.step !== 'pad' || run.dead || run.t < this.previous) this.fieldUntil = -Infinity;
    this.previous = run.t;
    const open = run.sortie ?? run.conquest;
    if (run.hold) this.cue = run.hold.phase === 'ready' ? 'sky' : 'siege';
    // Open country is quiet until something is after the soldier or the way out is called, and so is a fight for posts.
    else if (open) this.cue = open.hunted || !['locked', 'ready'].includes(open.exit.phase) ? 'siege' : 'sky';
    else if (run.step === 'pad') {
      // Keep the sky theme over the reveal. Lift only on the visible aiming glint
      // or actual contact. A 6.4-second tail rides out a reload or a dash between
      // barriers, then leaves the flats quiet again if the firing line has broken.
      if (
        !run.dead &&
        run.host.some((foe) => {
          if (foe.kind !== 'soldier' || foe.t < 0) return false;
          if (foe.hp <= 0) return foe.downAt !== null && run.t - foe.downAt < 0.1;
          return foe.hurt > 0 || (foe.status === 'attack' && foe.age >= 0.28);
        })
      )
        this.fieldUntil = run.t + 6.4;
      this.cue = run.t < this.fieldUntil ? 'siege' : 'sky';
    } else if (variable.includes(run.step)) {
      const range = run.t < this.until ? 21 : 15;
      if (
        // The opening is scored to the pressure lock, not the first pair of vent scouts.
        // Keep the blows on the door exposed and reserve the lift for the rush.
        !run.contactClosed &&
        !run.dead &&
        run.host.some(
          (foe) =>
            foe.hp > 0 &&
            foe.t >= 0 &&
            foe.status !== 'death' &&
            foe.appearance >= 0.34 &&
            foe.contact !== 'scout' &&
            (foe.x - run.p.x) ** 2 + (foe.z - run.p.z) ** 2 <= range ** 2 &&
            exposed(run, foe),
        )
      )
        this.until = run.t + 3.25;
      this.cue = run.t < this.until ? 'hunt' : atmosphere(run);
    } else if (run.profile?.intro && (run.step === 'create' || run.step === 'history')) {
      // The editor stays on the bridge. Continue the vessel's theme and its deck ambience.
      this.cue = 'vessel';
    } else if (run.profile?.intro && run.step === 'eyes') this.cue = 'wreck';
    // The music stops as the sky goes dark, and nothing plays under the Axis.
    else if (run.step === 'axis') this.cue = run.age < MARK.dims ? 'sky' : 'axis';
    else this.cue = run.step === 'search' ? atmosphere(run) : phases[run.step]!;
    return before && this.cue !== before ? this.cue : undefined;
  }

  scene(step: Step): string {
    return step === this.current && this.cue ? this.cue : phases[step]!;
  }
}

// What the planet's music is to be on a mission, from how the mission stands.
import { missionOf } from '../mission/activeMission.ts';
import type { Mood } from '../platform/planetMusic.ts';
import type { MissionState } from '../rules/mission.ts';

/** A fight's music plays on this long after the last enemy has lost the soldier, seconds. */
const BREATH = 5;

export class MissionMood {
  /** When the fight's music stops. */
  private until = -Infinity;
  private previous = -Infinity;
  /** Whether a held place or a job was near last tick: it is farther to leave one than to come to it. */
  private close = false;

  /** The mood of a tick, or nothing where the run is no mission. It is quiet until something is after the soldier, or a
   *  place the enemy holds or a job is near, and at its height from the call for the way out until it is over. */
  read(
    run: Pick<MissionState, 't' | 'p' | 'dead' | 'hold' | 'sortie' | 'conquest' | 'expedition'> &
      Partial<Pick<MissionState, 'host'>>,
  ): Mood | undefined {
    const { t, hold, sortie, conquest, p } = run,
      open = sortie ?? conquest;
    if ((!open && !run.expedition) || run.dead || t < this.previous) this.until = -Infinity;
    this.previous = t;
    const mission = run.expedition ?? missionOf(run);
    if (!mission) return;
    if (mission.outcome) return 'calm';
    if (mission.exit.phase !== 'locked' && mission.exit.phase !== 'ready') return 'last';
    if (hold) return hold.phase === 'ready' ? 'near' : 'fight';
    if (run.expedition) {
      if (
        run.expedition.warning ||
        run.host?.some((foe) => foe.hp > 0 && foe.t >= 0 && Math.hypot(foe.x - p.x, foe.z - p.z) < 20)
      )
        this.until = t + BREATH;
      return this.until > t ? 'fight' : run.expedition.charge !== null ? 'near' : 'calm';
    }
    if (open!.hunted) this.until = t + BREATH;
    if (t < this.until) return 'fight';
    const { camps, jobs } = sortie ?? { camps: [], jobs: [] },
      near = (place: { x: number; z: number }, within: number) => Math.hypot(place.x - p.x, place.z - p.z) < within;
    const held = [
        ...camps.filter((camp) => camp.cleared === null),
        ...(conquest?.posts.filter((post) => post.holder !== 'ours') ?? []),
      ].some((place) => near(place, place.radius + (this.close ? 55 : 40))),
      work = jobs.some((job) => job.state !== 'done' && near(job, this.close ? 45 : 32));
    this.close = held || work;
    return this.close ? 'near' : 'calm';
  }
}

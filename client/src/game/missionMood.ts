// What the planet's music is to be on a mission, from how the mission stands.
import { missionOf } from '../mission/activeMission.ts';
import { contested } from '../mission/operations/battleAir.ts';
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
    run: Pick<MissionState, 't' | 'p' | 'dead' | 'hold' | 'sortie' | 'conquest' | 'front' | 'host' | 'expedition'>,
  ): Mood | undefined {
    const { t, hold, sortie, conquest, front, p } = run,
      mission = missionOf(run);
    if (!mission || run.dead || t < this.previous) {
      this.until = -Infinity;
      this.close = false;
    }
    this.previous = t;
    if (!mission) return;
    if (mission.outcome) return 'calm';
    if (mission.exit.phase !== 'locked' && mission.exit.phase !== 'ready') return 'last';
    if (run.expedition) {
      if (
        run.expedition.warning ||
        run.host.some((foe) => foe.hp > 0 && foe.t >= 0 && Math.hypot(foe.x - p.x, foe.z - p.z) < 20)
      )
        this.until = t + BREATH;
      return this.until > t ? 'fight' : run.expedition.charge !== null ? 'near' : 'calm';
    }
    if (hold && !front) return hold.phase === 'ready' ? 'near' : 'fight';
    const near = (place: { x: number; z: number }, within: number) => Math.hypot(place.x - p.x, place.z - p.z) < within;
    const field = conquest?.theater;
    if (field && !run.dead && conquest?.won === null) {
      if (field.phase === 4) return 'last';
      // The score falls away between engagements during the blackout. A threatened
      // landing or an approaching strike brings the combat layer back up locally.
      const defending = conquest.posts.some((post) => contested(post) && near(post, post.radius + 38));
      if (field.event === 5 && !defending && !conquest.hunted && t >= this.until) return 'calm';
      if (
        defending ||
        (field.event !== 0 && field.event !== 5 && near(field, 115)) ||
        conquest.combined?.assets.some(
          (asset) =>
            asset.side === 'theirs' &&
            (asset.action === 1 || asset.action === 2) &&
            near({ x: asset.tx, z: asset.tz }, 42),
        )
      )
        this.until = t + BREATH;
    }
    // A remote patrol may be hunted on the far side of the district. Let the listener hear that
    // fighting in the distance without scoring it as their own, even in a split Company.
    const danger = front
      ? (hold?.phase === 'held' && front.phase === 'surge') ||
        front.sites.some(
          (site) =>
            site.state !== 'lost' &&
            (site.state !== 'held' || site.kind === 'post') &&
            (site.contested ?? site.alarm) &&
            near(site, 32),
        ) ||
        run.host.some((foe) => foe.kind !== 'nest' && foe.hp > 0 && foe.t >= 0 && near(foe, sortie?.hunted ? 36 : 19))
      : (sortie ?? conquest)?.hunted;
    if (!run.dead && danger) this.until = t + BREATH;
    if (t < this.until) return 'fight';
    if (hold) return hold.phase === 'done' && front?.phase === 'quiet' ? 'calm' : 'near';
    const { camps, jobs } = sortie ?? { camps: [], jobs: [] };
    const held = [
        ...camps.filter((camp) => camp.cleared === null),
        ...(conquest?.posts.filter((post) => post.holder !== 'ours') ?? []),
      ].some((place) => near(place, place.radius + (this.close ? 55 : 40))),
      work = jobs.some((job) => job.state !== 'done' && near(job, this.close ? 45 : 32));
    this.close = held || work;
    const tense = field && conquest?.won === null && (field.phase >= 2 || field.event !== 0);
    return this.close || tense ? 'near' : 'calm';
  }
}

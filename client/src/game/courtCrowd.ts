import { resident, shortest, type City, type Person, type ResidentFrame } from '../gpu/raumData.ts';
import { courtObstructed } from '../gpu/courtSight.ts';

type Feet = { x: number; z: number };
type Street = City['blocks'];

// A guard acknowledges a commander entering from the square once. Walk away
// before they can greet you again. The gate wall blocks their view too.
class Watch {
  private began = -Infinity;
  private greeted = false;
  private facing = 0;

  react(pose: ResidentFrame['pose'], player: Feet, t: number, period: number, sight: Street): void {
    const deltaX = player.x - pose.x;
    const deltaZ = player.z - pose.z;
    const distance = Math.hypot(deltaX, deltaZ);
    if (distance > 9) this.greeted = false;
    if (
      !this.greeted &&
      distance < 6.8 &&
      t - this.began > 8 &&
      deltaX * Math.sin(pose.yaw) + deltaZ * Math.cos(pose.yaw) > distance * 0.45 &&
      !courtObstructed(sight, pose.x, pose.z, player.x, player.z)
    ) {
      this.began = t;
      this.greeted = true;
      this.facing = Math.atan2(deltaX, deltaZ);
    }
    const turn = 0.28;
    const age = t - this.began;
    if (age >= period + 2 * turn) return;
    pose.yaw = shortest(pose.yaw, this.facing, Math.min(1, age / turn, (period + turn * 2 - age) / turn));
    pose.action = age < turn || age >= turn + period ? 'idle' : 'salute';
    pose.age = Math.max(0, age - turn);
  }
}

// Pause the route clock, not the actor's animation. A carrier keeps both hands
// on the load and resumes the same stride once the commander steps out of its path.
class Walker {
  private delay = 0;
  private stopped: number | null = null;

  sample(person: Person, t: number, player?: Feet) {
    const pose = resident(person, (this.stopped ?? t) - this.delay);
    if (pose.action !== 'walk' && pose.action !== 'carry') return pose;
    if (player) {
      const deltaX = player.x - pose.x;
      const deltaZ = player.z - pose.z;
      const ahead = deltaX * Math.sin(pose.yaw) + deltaZ * Math.cos(pose.yaw);
      const side = deltaX * Math.cos(pose.yaw) - deltaZ * Math.sin(pose.yaw);
      const stopped = this.stopped !== null;
      if (ahead > 0 && ahead < (stopped ? 1.7 : 1.36) && Math.abs(side) < (stopped ? 0.86 : 0.71)) {
        this.stopped ??= t;
        pose.action = pose.action === 'carry' ? 'carryIdle' : 'idle';
        pose.age = t - this.stopped;
        return pose;
      }
    }
    if (this.stopped !== null) {
      this.delay += t - this.stopped;
      this.stopped = null;
    }
    return pose;
  }
}

/** Sample once for conversation, speech, sprite and shadow. Never shift one
 * participant's clock independently of a partner or a scripted handoff. */
export class CourtCrowd {
  private readonly cast;
  private readonly salute;
  constructor(city: City) {
    this.salute = city.cutData.periods.salute ?? 0;
    this.cast = city.people.map((person) => {
      const gate = person.id.startsWith('detail-') && person.id.endsWith('-gate');
      const independent =
        !gate &&
        !person.id.startsWith('squad/') &&
        !person.track.some((row) => row[3] === 'talk') &&
        person.track.some((row) => row[3] === 'walk' || row[3] === 'carry');
      return { person, watch: gate ? new Watch() : null, walker: independent ? new Walker() : null };
    });
  }
  sample(t: number, sight: Street, player?: Feet): ResidentFrame[] {
    return this.cast.map(({ person, watch, walker }) => {
      const pose = walker ? walker.sample(person, t, player) : resident(person, t);
      if (watch && player) watch.react(pose, player, t, this.salute, sight);
      return { person, pose };
    });
  }
}

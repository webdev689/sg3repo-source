// Hold contacts from every simulation tick, including the ones between two frames.
// Bind to geometry only after the scene has taken the room's current damage snapshot.
import type { MissionState } from '../../rules/mission.ts';
import { arrivalOf, lookOf } from '../arms/shotProjection.ts';
import { FLIGHT } from '../vehicles/rounds.ts';
import { stationGun } from '../mount.ts';
import { rifleTravel } from '../hostiles/soldierIssue.ts';
import { Marks, surfaceBrush, type StrikePoint } from '../ordnance/marks.ts';
import type { Particle, Run } from '../run.ts';
import { field, g, prefs, profile, run } from './frame.ts';
import { wreckMark } from './wreckMarks.ts';

type Hit = StrikePoint & { id?: number };
class Contacts {
  readonly pending: Hit[] = [];
  readonly marks = new Marks();
  time = -Infinity;
  take(s: MissionState) {
    const fresh = (born: number) => born > this.time && born <= s.t && s.t - born < 0.26;
    const send = (point: Hit) => {
      const c = s.land?.contact;
      if (c && c.x === point.at[0] && c.y === point.at[1] && c.z === point.at[2]) point.id = c.id;
      this.pending.push(point);
    };
    const shot = (
      {
        trace,
        p,
        armory,
      }: Pick<MissionState, 'trace'> & {
        p: Pick<MissionState['p'], 'x' | 'y' | 'z' | 'yaw'>;
        armory?: Parameters<typeof lookOf>[1];
      },
      slot: number,
      mine: boolean,
      mounted: boolean,
    ) => {
      if (!trace?.impact || trace.organic || !fresh(trace.born)) return;
      const { x, y, z, born, kind } = trace;
      const distance = Math.hypot(x - p.x, y - p.y, z - p.z);
      const seed = Math.round(born * 60) + 7.3 * slot;
      const delay = mounted
        ? FLIGHT
        : mine
          ? arrivalOf({ ...trace, distance, yaw: p.yaw, seed })
          : rifleTravel(distance);
      send({ at: [x, y, z], size: 0.092 * Math.sqrt(lookOf(kind, armory).punch), born: born + delay, seed });
    };
    shot(s, s.squad?.me ?? 0, true, !!s.pursuit || !!s.ride);
    for (const mate of s.squad?.mates ?? []) shot(mate, mate.slot, false, mate.aboard !== undefined);
    const army = (people: MissionState['host']) => {
      for (const { rifle, x, z, id } of people) {
        if (!rifle || rifle.blade || rifle.fired === null || !fresh(rifle.fired) || rifle.impact === 'body') continue;
        // An open Conquest ray has a launch and no contact flag.
        if (rifle.launch && rifle.impact !== 'surface') continue;
        const { tracer: at, fired } = rifle;
        const delay = rifleTravel(Math.hypot(x - at[0], z - at[2]));
        send({ at, born: fired + delay, size: rifle.class === 'heavy' ? 0.105 : 0.084, seed: id + fired * 71 });
      }
    };
    army(s.host);
    const friends = s.conquest?.friends ?? s.front?.friends;
    if (friends) army(friends);
    for (const ally of s.allies ?? []) {
      if (ally.fired !== undefined && ally.tracer && fresh(ally.fired))
        send({ at: ally.tracer, born: ally.fired, size: 0.086, seed: ally.fired * 72 });
    }
    // Army crews and raiders have their own firing clock. A gun already
    // represented by the pilot's or a squadmate's trace only marks once.
    const crews = s.pursuit?.raiders ?? s.conquest?.armour?.crews ?? s.front?.crews;
    if (crews)
      for (const car of s.vehicles ?? []) {
        const fired = car.turret?.fired;
        if (fired === undefined || fired === null || !fresh(fired) || stationGun(car) !== 'roof') continue;
        if (car.id === s.ride?.id || car.id === s.pursuit?.ride) continue;
        const crew = crews.find((other) => other.id === car.id);
        if (!crew?.tracer || ('pad' in crew && crew.pad !== null)) continue;
        send({ at: crew.tracer, size: 0.118, born: fired + FLIGHT, seed: car.id + fired * 59 });
      }
    if (this.pending.length > 160) this.pending.splice(0, this.pending.length - 160);
    this.time = s.t;
  }
  draw(s: Run) {
    for (const hit of this.pending) {
      if (field) this.marks.hit(hit, field, hit.id);
      else wreckMark(this.marks, hit, s, !!profile.drill);
    }
    this.pending.length = 0;
    if (!this.marks.count) return;
    const brush = surfaceBrush(g);
    if (brush) this.marks.draw(brush, field, s.t, prefs.steady, s);
  }
}

const records = new WeakMap<Particle[], Contacts>();
export function trackHits(previous: Particle[], now: Particle[], s: MissionState, clear: boolean) {
  const old = records.get(previous);
  const contacts = old && !clear && old.time <= s.t ? old : new Contacts();
  if (contacts.time < s.t) contacts.take(s);
  records.set(now, contacts);
}

export function drawHits() {
  records.get(run.fx)?.draw(run);
}

import type { Pilot } from '../../../shared/commanders.ts';
import type { Visitor } from '../net/courtLink.ts';
import { BRIDGE_MOUTH, BRIDGE_Z } from '../platform/vessel.ts';
import { absentPilots, type Traffic } from './pilotTraffic.ts';
import { pilotWalk, toward, type Position, type Stop } from './pilotWalk.ts';
import { nearestPad } from './transmatPads.ts';

function briefing(pilot: Pilot, post: number) {
  // Keep the chart's 1.91 m clearance and the passage's two walk lanes. Stand back from controls so a
  // player can reach the glass, the pads and the starboard Crew recess while others get ready.
  const side = post === 1 ? -1 : 1;
  const start = { x: side * (post === 2 ? 2.65 : 1.38), z: post === 2 ? -9 : -8.3 };
  const stops: Position[] = [start];
  let end: Stop;
  if (pilot.task === 'Checking equipment') {
    const lane = side * 0.64;
    const z = (post - 1) * 0.98;
    stops.push({ x: lane, z: BRIDGE_MOUTH - 0.65 }, { x: lane, z });
    end = { x: 1.35, z, yaw: Math.PI / 2 };
  } else if (pilot.task === 'At the chart') {
    const x = side * 2.65;
    stops.push({ x, z: BRIDGE_Z + 2.25 });
    const mark = { x, z: BRIDGE_Z + (post === 2 ? -0.85 : 0.55) };
    end = { ...mark, yaw: toward(mark, { x: 0, z: BRIDGE_Z }) };
  } else {
    const x = side * 3.2;
    stops.push({ x, z: BRIDGE_Z + 1.5 }, { x, z: BRIDGE_Z - 1.25 });
    if (pilot.task === 'At the pads') {
      const pad = nearestPad({ x, z: BRIDGE_Z - (post === 2 ? 3.7 : 1.3) });
      end = { ...pad, yaw: toward(pad, { x: 0, z: BRIDGE_Z }) };
    } else {
      end = { x: side * (post === 2 ? 0.6 : 1.74), z: BRIDGE_Z - 3.8, yaw: 0 };
    }
  }
  return pilotWalk(pilot, [...stops, end], end, true)!;
}

export class PilotDeck {
  private last = -Infinity;
  private readonly waiting = new Map<
    string,
    { post: number; task: string; walk: ReturnType<typeof briefing>; joined?: number }
  >();

  reset() {
    this.last = -Infinity;
    this.waiting.clear();
  }

  occupants(traffic: ReturnType<Traffic>, people: readonly Visitor[], friends: number): readonly Visitor[] {
    const places = Math.max(0, 3 - Math.max(people.length, friends));
    const arriving = traffic && traffic.seconds - this.last < 2;
    this.last = traffic?.seconds ?? -Infinity;
    if (!traffic || !places || !traffic.watch.party.length) {
      this.waiting.clear();
      return people;
    }
    const { watch, seconds } = traffic;
    const absent = absentPilots(watch);
    const aboard = watch.party.filter((pilot) => pilot.online && !absent.has(pilot.id)).slice(0, places);
    const posts = new Set([0, 1, 2]);
    for (const [id, berth] of this.waiting) {
      if (aboard.some((pilot) => pilot.id === id)) posts.delete(berth.post);
      else this.waiting.delete(id);
    }
    const occupants = [...people];
    for (const pilot of aboard) {
      let berth = this.waiting.get(pilot.id);
      if (!berth) {
        const post = [...posts][0]!;
        posts.delete(post);
        berth = { post, task: pilot.task, walk: briefing(pilot, post), ...(arriving && { joined: seconds }) };
        this.waiting.set(pilot.id, berth);
      }
      let pose = berth.walk(seconds, berth.joined);
      if (berth.task !== pilot.task && pose.along === 0) {
        berth.task = pilot.task;
        berth.walk = briefing(pilot, berth.post);
        berth.joined = seconds;
        pose = berth.walk(seconds, berth.joined);
      }
      occupants.push({ ...pose, level: pilot.level });
    }
    return occupants;
  }
}

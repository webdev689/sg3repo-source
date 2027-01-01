import type { Visitor } from '../net/courtLink.ts';
import { BRIDGE_MOUTH, BRIDGE_Z } from '../platform/vessel.ts';
import { absentPilots, type Traffic } from './pilotTraffic.ts';
import { pilotWalk, separation, toward, type Position, type Stop } from './pilotWalk.ts';
import { nearestPad } from './transmatPads.ts';

/** How fast they cross the bridge, metres a second. */
const PACE = 1.64;

/** The way from where a pilot comes aboard to their task's place on the bridge, for the post they have there. */
function wayTo(task: string, post: number): readonly [...Position[], Stop] {
  // Keep the chart's 1.91 m clearance and the passage's two walk lanes. Stand back from controls so a
  // player can reach the glass, the pads and the starboard Crew recess while others get ready.
  const side = post === 1 ? -1 : 1;
  const start = { x: side * (post === 2 ? 2.65 : 1.38), z: post === 2 ? -9 : -8.3 };
  if (task === 'Checking equipment') {
    const lane = side * 0.64;
    const z = (post - 1) * 0.98;
    return [start, { x: lane, z: BRIDGE_MOUTH - 0.65 }, { x: lane, z }, { x: 1.35, z, yaw: Math.PI / 2 }];
  }
  const chart = { x: 0, z: BRIDGE_Z };
  const beside = { x: side * 3.2, z: BRIDGE_Z + 1.5 };
  if (task === 'At the chart') {
    const mark = { x: side * 2.65, z: BRIDGE_Z + (post === 2 ? -0.85 : 0.55) };
    return [start, beside, { ...mark, yaw: toward(mark, chart) }];
  }
  const past = { x: beside.x, z: BRIDGE_Z - 1.25 };
  if (task !== 'At the pads')
    return [start, beside, past, { x: side * (post === 2 ? 0.6 : 1.74), z: BRIDGE_Z - 3.8, yaw: 0 }];
  const pad = nearestPad({ x: beside.x, z: BRIDGE_Z - (post === 2 ? 3.7 : 1.3) });
  return [start, beside, past, { ...pad, yaw: toward(pad, chart) }];
}

const last = (way: ReturnType<typeof wayTo>) => way.at(-1) as Stop;
/** From the end of one way to the end of the other: back to where the two part, and on from there. */
function across(from: ReturnType<typeof wayTo>, to: ReturnType<typeof wayTo>): readonly Position[] {
  const parts = from.findIndex((spot, i) => !to[i] || separation(spot, to[i]) > 0.001);
  return parts < 0 ? [] : [...from.slice(Math.max(0, parts - 1)).reverse(), ...to.slice(parts)];
}

interface Berth {
  readonly post: number;
  task: string;
  walk: NonNullable<ReturnType<typeof pilotWalk>>;
}

export class PilotDeck {
  private last = -Infinity;
  private readonly waiting = new Map<string, Berth>();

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
        // One here as the player comes aboard is at their task already.
        const way = wayTo(pilot.task, post),
          began = arriving ? seconds : seconds - 3600;
        berth = { post, task: pilot.task, walk: pilotWalk(pilot, way, last(way), began, way[0], PACE)! };
        this.waiting.set(pilot.id, berth);
      }
      let pose = berth.walk(seconds);
      const { post, task } = berth,
        here = wayTo(task, post);
      if (task !== pilot.task && separation(pose, last(here)) < 0.01) {
        const way = wayTo(pilot.task, post);
        berth.walk = pilotWalk(pilot, across(here, way), last(way), seconds, pose, PACE) ?? berth.walk;
        berth.task = pilot.task;
        pose = berth.walk(seconds);
      }
      occupants.push(pose);
    }
    return occupants;
  }
}

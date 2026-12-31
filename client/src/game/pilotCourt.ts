import type { Pilot } from '../../../shared/commanders.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { COURT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { courtSeats } from '../gpu/courtAnnex.ts';
import { terminals } from '../gpu/courtMonument.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import { shortest, type City } from '../gpu/raumData.ts';
import { arrival } from './arrivalShots.ts';
import { LANDINGS, landing } from './courtActors.ts';
import { type CourtGuide, goals } from './courtGuide.ts';
import { absentPilots, type Traffic } from './pilotTraffic.ts';
import { pilotWalk, separation, toward, type Position, type Stop, type Walker } from './pilotWalk.ts';

interface Errand {
  task: string;
  dock: Position;
  end: Stop;
  walk: NonNullable<ReturnType<typeof pilotWalk>>;
  joined?: number;
  returning?: (seconds: number) => Walker | undefined;
  last?: Walker;
  greeting?: { at: number; kind: 'wave' | 'salute'; yaw: number };
}

type Paths = ReturnType<CourtGuide['pathsFrom']>;
type Player = Position & { yaw: number };

// Use the same counter, bench, terminal and arrival marks as the player's guide and camera.
function destination(pilot: Pilot): Stop {
  const seed = pilot.seed >>> 0;
  const vendor = goals[factions.indexOf(pilot.pledge)]!;
  if (pilot.task === 'Recruiting' || pilot.task === 'Visiting the market') {
    return { ...vendor, yaw: vendor.z < 0 ? 0 : Math.PI };
  }
  if (pilot.task === 'On leave') {
    const bench = courtSeats[(seed >>> 5) % 4]!;
    return { ...bench, sit: true };
  }
  if (pilot.task === 'Meeting the squad') {
    const yaw = ((seed % 30) * Math.PI) / 15;
    return { x: 2 * Math.sin(yaw) + (seed % 2 ? 6 : -6), z: 11 - 2 * Math.cos(yaw), yaw: yaw + Math.PI };
  }
  const face = terminals[(seed >>> 7) % terminals.length]!;
  const radius = pilot.task === 'Checking Sol Relay' ? 6.65 : 8.75;
  return { x: face.nx * radius, z: face.nz * radius, yaw: face.yaw };
}

function dockFor(pilot: Pilot, origin: Position, reserved: readonly Errand[]) {
  const first = (pilot.seed >>> 0) % (LANDINGS - 1);
  for (let i = 0; i < LANDINGS - 1; i++) {
    const mark = landing(1 + ((first + i) % (LANDINGS - 1)));
    const dock = { x: origin.x + mark.x, z: origin.z + mark.z };
    if (!reserved.some((other) => separation(other.dock, dock) < 0.8)) return dock;
  }
  return;
}

function* destinations(pilot: Pilot): Generator<Stop> {
  const stop = destination(pilot);
  yield stop;
  if (stop.sit) {
    for (const seat of courtSeats) if (separation(seat, stop) > 0.8) yield { ...seat, sit: true };
  }
  // Each row of the queue stands a little farther from the counter.
  const { x, z, yaw } = stop;
  const sine = Math.sin(yaw);
  const cosine = Math.cos(yaw);
  for (const back of [0, 1.2, 2.4, 3.6]) {
    for (const side of [0, 1.22, -1.22, 2.44, -2.44]) {
      if (!back && !side) continue;
      yield { x: x + side * cosine - back * sine, z: z + side * sine + back * cosine, yaw };
    }
  }
}

function plan(paths: Paths, pilot: Pilot, reserved: readonly Errand[], dock: Position) {
  for (const end of destinations(pilot)) {
    if (reserved.some((other) => separation(other.end, end) < 0.9)) continue;
    const points = paths(end, dock);
    if (!points.length) continue;
    const walk = pilotWalk(pilot, points, end);
    if (walk) return { walk, end, dock };
  }
  return undefined;
}

export class PilotCourt {
  private readonly origin = arrival();
  private paths: Paths | undefined;
  private readonly active = new Map<string, Errand>();
  private answered = -Infinity;
  private readonly retry = new Map<string, number>();
  private readonly leaving = new Map<string, (seconds: number) => Walker | undefined>();
  private initial: Set<string> | undefined;

  frame(
    traffic: ReturnType<Traffic>,
    guide: CourtGuide,
    sight: City['blocks'],
    humans: readonly Position[],
    player: Player,
    gesture?: 'wave' | 'salute',
  ): Walker[] {
    if (!traffic || humans.length + 1 >= COURT_PLACES) {
      this.active.clear();
      this.retry.clear();
      this.leaving.clear();
      this.initial = undefined;
      return [];
    }
    const { watch, seconds } = traffic;
    const capacity = COURT_PLACES - 1 - humans.length;
    const absent = absentPilots(watch);
    const visiting = watch.court.filter((pilot) => pilot.online && !absent.has(pilot.id)).slice(0, capacity);
    const here = new Set(visiting.map((pilot) => pilot.id));
    this.initial ??= new Set(here);
    for (const [id, errand] of this.active) {
      if (here.has(id)) continue;
      if (errand.last) this.leaving.set(id, errand.walk.leave(errand.last, seconds));
      this.active.delete(id);
    }
    for (const id of this.initial) if (!here.has(id)) this.initial.delete(id);
    for (const id of this.leaving.keys()) {
      if (here.has(id) || absent.has(id) || watch.party.some((pilot) => pilot.id === id)) this.leaving.delete(id);
    }
    for (const [id, deadline] of this.retry) if (seconds >= deadline) this.retry.delete(id);
    const output: Walker[] = [];
    let available = true;
    let closest = 9;
    let reply;
    for (const pilot of visiting) {
      let errand = this.active.get(pilot.id);
      let pose = errand?.walk(seconds, errand.joined);
      // Bake at most one itinerary per frame. Keep walking to Arrivals before changing a route.
      const changed =
        errand && !errand.returning && !errand.greeting && pilot.task !== errand.task && pose?.along === 0;
      if (available && !this.retry.has(pilot.id) && (!errand || changed)) {
        available = false;
        this.paths ??= guide.pathsFrom(this.origin);
        const reserved = [...this.active.values()].filter((each) => each !== errand);
        const dock = errand?.dock ?? dockFor(pilot, this.origin, reserved);
        const trip = dock && plan(this.paths, pilot, reserved, dock);
        if (trip) {
          // People present when we arrived are already going about their business. Fresh arrivals
          // start on their own landing marks, a few steps apart even if Social delivered a whole squad.
          const prior = this.initial.delete(pilot.id);
          const delay = errand ? 0 : ((pilot.seed >>> 6) % 19) / 10;
          errand = { ...trip, task: pilot.task, ...(!prior && { joined: seconds + delay }) };
          this.active.set(pilot.id, errand);
          pose = errand.walk(seconds, errand.joined);
        } else this.retry.set(pilot.id, seconds + 10);
      }
      if (!pose || !errand) continue;
      // A person can claim a bench at any time. Turn and walk back from the real pose,
      // keeping this visitor on the local roster throughout.
      const { end } = errand;
      if (
        end.sit &&
        !errand.returning &&
        !errand.greeting &&
        separation(end, pose) < 1.6 &&
        (separation(player, end) < 0.85 || humans.some((each) => separation(each, end) < 0.85))
      )
        errand.returning = errand.walk.leave(pose, seconds);
      if (errand.returning) {
        const returning = errand.returning(seconds);
        if (returning) {
          errand.last = { ...returning, id: pose.id, level: pilot.level };
          output.push(errand.last);
          continue;
        }
        delete errand.returning;
        errand.joined = seconds;
        pose = errand.walk(seconds, seconds);
      }
      const { x, z } = pose;
      const range = separation(player, pose);
      const hello = errand.greeting;
      const age = hello ? seconds - hello.at : Infinity;
      if (hello && age >= 0 && age < 2.35) {
        const frozen = errand.walk(hello.at, errand.joined);
        const ease = Math.min(1, age * 3.5, (2.35 - age) * 3.5);
        errand.last = {
          ...frozen,
          walking: false,
          yaw: shortest(frozen.yaw, hello.yaw, ease),
          gesture: hello.kind,
          gestureAge: age - 0.26,
        };
        output.push(errand.last);
        continue;
      }
      if (hello && age >= 2.35) {
        // Resume from the same step after the acknowledgement instead of snapping down the street.
        const held = Math.max(0, 2.35 - (age - 2.35) * 0.2);
        if (held) pose = errand.walk(seconds - held, errand.joined);
        else delete errand.greeting;
      }
      errand.last = { ...pose, level: pilot.level };
      output.push(errand.last);
      if (!gesture || pose.gesture || hello || seconds - this.answered < 3 || range < 0.8 || range > closest) continue;
      if (Math.cos(toward(player, pose) - player.yaw) < 0.8 || courtObstructed(sight, player.x, player.z, x, z))
        continue;
      closest = range;
      reply = { errand, yaw: toward(pose, player), delay: pilot.trait === 'Quiet' ? 0.72 : 0.3 };
    }
    // Outgoing footsteps are presentation only. Leave headroom for every real player and incoming pilot.
    const spare = capacity - visiting.length;
    let extra = 0;
    for (const [id, depart] of this.leaving) {
      const pose = depart(seconds);
      if (!pose || extra >= spare) this.leaving.delete(id);
      else {
        output.push(pose);
        extra++;
      }
    }
    if (reply && gesture) {
      this.answered = seconds;
      reply.errand.greeting = { at: seconds + reply.delay, kind: gesture, yaw: reply.yaw };
    }
    return output;
  }
}

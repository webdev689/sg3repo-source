import { onCourt, type Pilot } from '../../../shared/commanders.ts';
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
  pilot: Pilot;
  task: string;
  /** Which stop of the task it is, by the clock. */
  leg: number;
  dock: Position;
  end: Stop;
  walk: NonNullable<ReturnType<typeof pilotWalk>>;
  last?: Walker;
  greeting?: { at: number; kind: 'wave' | 'salute'; yaw: number };
}

type Paths = ReturnType<CourtGuide['pathsFrom']>;
type Player = Position & { yaw: number };

/** Seconds at most at one stop, the walk there included, before a pilot goes on to the next. */
const LEG = 53;
const HOMEWARD = onCourt.at(-1);
const counter = (index: number): Stop => {
  const { x, z } = goals[index]!;
  return { x, z, yaw: z < 0 ? 0 : Math.PI };
};
const faces = (radius: number) => terminals.map(({ nx, nz, yaw }): Stop => ({ x: nx * radius, z: nz * radius, yaw }));
const relay = faces(6.65),
  memorial = faces(8.75);
const benches = (near: (seat: Position) => boolean) =>
  courtSeats.filter(near).map((seat): Stop => ({ ...seat, sit: true }));
/** Where somebody on leave spends it: on one side of the square, in either gallery or at the lookout's rail. */
const quiet = [
  benches(({ x, z }) => x < 0 && z > -74),
  benches(({ x, z }) => x > 0 && z > -74),
  benches(({ x, z }) => x < 0 && z < -74),
  benches(({ x, z }) => x > 0 && z < -74),
  [-6, 6, -2, 2].map((x): Stop => ({ x, z: goals[5]!.z, yaw: 0 })),
];
/** Where a squad meets, each squad at its own: the square, the four streets, the galleries and the lookout. */
export const musters: readonly Position[] = [
  ...[-6, 6].map((x) => ({ x, z: 11 })),
  ...[-15.5, 15.5].flatMap((x) => [-36, 36].map((z) => ({ x, z }))),
  ...[-21.7, 21.7].map((x) => ({ x, z: -76.8 })),
  { x: 0, z: -77 },
];

/** The stops of a pilot's task: the same counters, benches, terminals and rails that a player's guide and camera go
 *  by. One who sees to it at several goes on from each to the next. */
export function stopsOf(pilot: Pick<Pilot, 'id' | 'seed' | 'task' | 'pledge' | 'wing' | 'courtStop'>): readonly Stop[] {
  const seed = pilot.seed >>> 0,
    own = factions.indexOf(pilot.pledge);
  switch (pilot.task) {
    case 'Recruiting':
      return [counter(own)];
    case 'Visiting the market':
      return [counter(own), counter(own ^ 1)];
    case 'On leave':
      return quiet[(pilot.courtStop ?? seed >>> 5) % quiet.length]!;
    case 'Paying respects':
      return [memorial[(seed >>> 7) % memorial.length]!];
    case 'Meeting the squad': {
      const squad = Array.from(pilot.wing || pilot.id).reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7);
      const place = pilot.courtStop === undefined ? Math.abs(squad | 0) : Math.floor(pilot.courtStop / 2);
      const { x, z } = musters[place % musters.length]!;
      const yaw = pilot.courtStop === undefined ? ((seed % 12) * Math.PI) / 6 : (pilot.courtStop % 2) * Math.PI;
      return [{ x: x + 1.3 * Math.sin(yaw), z: z - 1.3 * Math.cos(yaw), yaw: yaw + Math.PI }];
    }
    default:
      return relay;
  }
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

function* destinations(pilot: Pilot, leg: number, dock: Position): Generator<Stop> {
  if (pilot.task === HOMEWARD) {
    yield { ...dock, yaw: 0 };
    return;
  }
  const stops = stopsOf(pilot);
  const first = ((pilot.seed >>> 0) + leg) % stops.length;
  for (let i = 0; i < stops.length; i++) yield stops[(first + i) % stops.length]!;
  const stop = stops[first]!;
  if (stop.sit) for (const seat of courtSeats) yield { ...seat, sit: true };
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

/** The pilots in Sol Court: each goes about their task from one stop straight on to the next, and is at Arrivals only
 *  as they come and as they go. */
export class PilotCourt {
  private readonly origin = arrival();
  private paths: Paths | undefined;
  private readonly active = new Map<string, Errand>();
  private answered = -Infinity;
  private readonly retry = new Map<string, number>();
  private readonly leaving = new Map<string, (seconds: number) => Walker | undefined>();
  private initial: Set<string> | undefined;

  /** Sends a pilot from `pose`, or from their landing mark, to the first stop of their task nobody has. */
  private send(
    pilot: Pilot,
    leg: number,
    seconds: number,
    guide: CourtGuide,
    people: readonly Position[],
    errand?: Errand,
    pose?: Walker,
  ): Errand | undefined {
    const reserved = [...this.active.values()].filter((each) => each !== errand);
    const dock = errand?.dock ?? dockFor(pilot, this.origin, reserved);
    if (!dock) return;
    const paths = pose ? guide.pathsFrom(pose) : (this.paths ??= guide.pathsFrom(this.origin));
    // Whoever is here as the player comes is already about their business. Others arrive on their own landing marks,
    // a few steps apart even if Social brought a whole squad.
    const prior = !pose && this.initial?.delete(pilot.id);
    const began = prior ? seconds - 3600 : pose ? seconds : seconds + ((pilot.seed >>> 6) % 19) / 10;
    for (const end of destinations(pilot, leg, dock)) {
      if (errand && separation(errand.end, end) < 0.01 && !people.some((each) => separation(each, end) < 0.85))
        return { ...errand, pilot, task: pilot.task, leg };
      if (reserved.some((other) => separation(other.end, end) < 0.9)) continue;
      if (people.some((each) => separation(each, end) < 0.85)) continue;
      const points = paths(end, pose ?? dock);
      const walk = points.length ? pilotWalk(pilot, points, end, began, pose) : undefined;
      if (walk) return { pilot, task: pilot.task, leg, dock, end, walk };
    }
    return;
  }

  /** Out by Arrivals from wherever they stand. Nobody can speak to them any more. */
  private departs({ pilot, dock, last }: Errand, seconds: number) {
    const points = last && this.paths?.(last, dock).reverse();
    const walk = points?.length && pilotWalk(pilot, points, { ...dock, yaw: 0 }, seconds, last);
    if (!walk) return;
    this.leaving.set(pilot.id, (now) => {
      const pose = walk(now);
      return separation(pose, dock) < 0.01 ? undefined : { ...pose, id: 'departing:' + pilot.id };
    });
  }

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
    const people = [player, ...humans];
    this.initial ??= new Set(here);
    for (const [id, errand] of this.active) {
      if (here.has(id)) continue;
      this.departs(errand, seconds);
      this.active.delete(id);
    }
    for (const id of this.initial) if (!here.has(id)) this.initial.delete(id);
    // One who has boarded a Union frigate still walks out by Arrivals. One blocked or on a mission is gone at once.
    if (this.leaving.size) {
      const blocked = watch.contacts.filter((contact) => contact.bond === 'blocked');
      for (const { id } of [...visiting, ...watch.party, ...(watch.deployed ?? []), ...blocked])
        this.leaving.delete(id);
    }
    for (const [id, deadline] of this.retry) if (seconds >= deadline) this.retry.delete(id);
    const output: Walker[] = [];
    let available = true;
    let closest = 9;
    let reply;
    for (const pilot of visiting) {
      let errand = this.active.get(pilot.id);
      let pose = errand?.walk(seconds);
      const leg = Math.floor((seconds + ((pilot.seed >>> 0) % LEG)) / LEG);
      const arrived = !!errand && !!pose && separation(errand.end, pose) < 0.01;
      // A person can claim a bench at any time. The pilot gets up for them and finds another.
      const claimed =
        !!errand?.end.sit &&
        !!pose &&
        separation(errand.end, pose) < 1.6 &&
        people.some((each) => separation(each, errand!.end) < 0.85);
      const due = claimed || (arrived && (pilot.task !== errand!.task || leg !== errand!.leg));
      // Bake at most one itinerary per frame.
      if (available && !this.retry.has(pilot.id) && (!errand || (due && !errand.greeting))) {
        available = false;
        const next = this.send(pilot, leg, seconds, guide, people, errand, pose);
        if (next) {
          this.active.set(pilot.id, (errand = next));
          pose = errand.walk(seconds);
        } else this.retry.set(pilot.id, seconds + 10);
      }
      if (!pose || !errand) continue;
      // Back at Arrivals they have gone to their ship.
      if (errand.task === HOMEWARD && separation(errand.end, pose) < 0.01) {
        errand.last = pose;
        continue;
      }
      const { x, z } = pose;
      const range = separation(player, pose);
      const hello = errand.greeting;
      const age = hello ? seconds - hello.at : Infinity;
      if (hello && age >= 0 && age < 2.35) {
        const frozen = errand.walk(hello.at);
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
        if (held) pose = errand.walk(seconds - held);
        else delete errand.greeting;
      }
      errand.last = pose;
      output.push(pose);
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

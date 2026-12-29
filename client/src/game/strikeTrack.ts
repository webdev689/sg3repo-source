// What a commander's strikes sound like from where the player stands: each at the moment the rules say it happens, or
// at the time of its call a thing is due, and those that go on for as long as they burn.
import { fleetfall } from '../platform/battle.ts';
import { beamBy, BOMB, FALL, PASS, PIECE, callClock, cased, resolvedRounds } from '../mission/ordnance/clock.ts';
import { enemyRound } from '../mission/ordnance/observer.ts';
import { mastiffDue } from '../mission/mount.ts';
import { lands } from '../mission/operations/fallClock.ts';
import { HeavyTrack, heavyBeds, type HeavyRun } from './heavyTrack.ts';
import { motorsHeard, type MotorRun } from './motorTrack.ts';
import { brokenOff, TOLD } from './runClock.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { LESS, MASTIFF_SHEET, type HeldSound, type StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';
import type { OrdnanceEvent, StrikeWork } from '../rules/ordnance.ts';

type Run = Pick<MissionState, 't' | 'dead' | 'paused' | 'p' | 'host' | 'brought' | 'works' | 'fire'> &
  HeavyRun &
  MotorRun;
/** The jet comes from this far behind the start of its lane, at this speed. */
const COMES = { from: 84, speed: 62 } as const;
/** Its guns are this far off however near its rounds land. */
const GUNS_FAR = 70;
/** What breaks is heard falling this long after, seconds. */
const DROPS = 0.25;

/** How far off a place on the ground is, metres, and to which side. */
export function heardAt(ear: Run['p'], x: number, z: number): { far: number; pan: number } {
  const [across, ahead] = [x - ear.x, ear.z - z];
  return { far: Math.hypot(across, ahead), pan: Math.sin(Math.atan2(across, ahead) - ear.yaw) };
}

/** What sounds as `work`'s beacon locks: its own thud, and all that is timed from then. */
function locked(work: StrikeWork, run: Run): StrikeSound[] {
  const { slot, age, x, z, lane } = work;
  const { far, pan } = heardAt(run.p, x, z);
  const altitude = (work.bomber ?? work.jet)?.crossingY;
  const overhead = altitude === undefined ? far : Math.hypot(far, altitude - run.p.y);
  const thud: StrikeSound = { voice: 'strike.thud', far, pan, rate: 1.4, gain: 0.6 };
  switch (slot) {
    case PIECE.artillery:
      return [thud, { voice: 'strike.flyby', after: BOMB.over - age, far: overhead, pan }];
    case PIECE.strafe: {
      if (!lane) return [thud];
      const along = (run.p.x - lane.x) * lane.dx + (run.p.z - lane.z) * lane.dz;
      const over = Math.max(0.2, Math.min(3, (COMES.from + along) / COMES.speed));
      const start = PASS.opens - age;
      return [
        thud,
        { voice: 'strike.flyby', after: start + over, far: overhead, pan },
        { voice: 'strike.guns', after: start, far: Math.max(GUNS_FAR, overhead), pan },
      ];
    }
    case PIECE.beam:
      return [thud, { voice: 'beam.charge', after: 0.05, far: 0, pan, exact: true }];
    case PIECE.railcannon:
      // Only the player's own vessel hangs overhead. An enemy's guns are heard from the mark they are laid on.
      return [thud, { voice: 'vessel.aim', far: work.army === 'theirs' ? far : 0, pan, exact: true }];
    default:
      return [thud];
  }
}

// Two commanders can throw on the same tick. Their beacons do not share a first impact.
const same = (one: StrikeWork) => (other: StrikeWork) =>
  one.slot === other.slot &&
  one.seed === other.seed &&
  one.x === other.x &&
  one.z === other.z &&
  one.army === other.army;

/** The strikes whose beacons lock in the tick that made `run`, after the one that made `last`. */
const locking = (run: Run, last: Run) => {
  const down = (from: Run) => (from.works ?? []).filter(({ age }) => age >= callClock.land);
  return down(run).filter((work) => !down(last).some(same(work)));
};

/** What is yet to come of a strike whose beacon locked while the page was away. Its thud is past, and what is timed to
 *  the lock itself can't start part way in. */
const toCome = (work: StrikeWork, run: Run) => locked(work, run).filter(({ after = 0, exact }) => after > 0 && !exact);

/** Whether anyone brought a Flamethrower: a strike's own fire has its own sounds. */
const burns = ({ brought, squad }: HeavyRun) =>
  brought?.some(({ slot }) => slot === PIECE.flamethrower) || squad?.mates.some(({ gun }) => gun === 'Flamethrower');

/** Whether a Mastiff may be heard now. A shared mission goes on behind an open menu, but there the page plays nothing
 *  and drops what is asked of it, so the walker's sounds are asked for once the menu is closed. */
const hearsMastiff = (run: Run) => !run.paused && mastiffDue(run);

/** What one thing the rules say happened sounds like. */
function happened(event: OrdnanceEvent, run: Run): StrikeSound[] {
  const { what, x, z, size, on } = event;
  const place = heardAt(run.p, x, z);
  switch (what) {
    case 'bomb':
      return [{ voice: 'strike.bomb', ...place }];
    case 'shellHit':
      return [{ voice: 'strike.shell', ...place }];
    case 'slugHit':
      return [{ voice: 'strike.slug', ...place }];
    case 'shell':
      return [
        { voice: 'vessel.gun', ...(enemyRound(event) ? place : { far: 0, pan: place.pan * 0.4 }), after: 0.18, gap: 0 },
        { voice: 'strike.whistle', after: FALL, ...place },
      ];
    case 'slug':
      return [{ voice: 'vessel.rail', ...place, far: place.far * (enemyRound(event) ? 1 : 0.4) }];
    case 'roundOff':
      return [{ voice: 'strike.whine', ...place, gap: 0.11, rate: 0.85 + 0.4 * share(x + z) }];
    case 'roundFlesh':
      return [{ voice: 'strike.thud', ...place, rate: 0.8, gap: 0.07 }];
    case 'beamOn':
      return [{ voice: 'beam.slam', ...place, far: place.far * 0.55 }];
    case 'beamOff':
      return [
        { voice: 'beam.stop', ...place },
        ...[0, 1, 2, 3, 4].map((nth) => ({
          voice: 'beam.cool',
          ...place,
          after: 0.7 + nth * 0.75 + 0.5 * share(x + nth),
          gap: 0,
          gain: 0.9 - 0.12 * nth,
        })),
      ];
    case 'lob':
      return [{ voice: 'lobber.burst', ...place, gap: 0.03 }];
    case 'grenade':
      return [{ voice: 'called.burst', ...place, gap: 0.03 }];
    case 'tankShell':
      return [{ voice: 'called.burst', ...place, gap: 0.03, rate: 0.78 }];
    case 'lobBounce': {
      const gain = Math.max(0.15, Math.min(1, size / 9));
      return [{ voice: 'lobber.bounce', ...place, gain, rate: on === 'soil' ? 0.9 : 1.06, gap: 0.04 }];
    }
    case 'lobThump':
      return [{ voice: 'lobber.thump', ...place }];
    case 'splash':
      // A jet's fuel hisses out where it strikes, and here and there where a drop of it falls.
      if (!burns(run) || (on === 'loose' && share(x + z) > 0.3)) return [];
      return [{ voice: 'flame.sear', ...place, gain: 0.55, gap: 0.16 }];
    case 'lit':
      return burns(run) ? [{ voice: 'fire.catch', ...place, gain: 0.8, gap: 0.08 }] : [];
    case 'ash':
      return [{ voice: 'fire.catch', ...place, gain: 0.8, gap: 0.1 }];
    case 'wrecked':
      return [{ voice: 'called.ram', ...place, gain: 0.8, gap: 0.083 }];
    case 'torn':
      return [
        { voice: 'strike.rubble', ...place, after: DROPS, rate: 0.9, gain: LESS.orbital },
        { voice: 'strike.rock', ...place, after: 0.7, rate: 0.9, gain: LESS.orbital },
      ];
    case 'collapse': {
      // Its floors give way, it comes down through them, and the ground takes its weight.
      const [heavy, down] = [Math.max(0.35, Math.min(1, size / 26)), lands(size)];
      return [
        { voice: 'strike.body', ...place, rate: 0.62, gain: 0.5 * heavy },
        { voice: 'strike.rubble', ...place, after: DROPS, rate: 0.72, gain: LESS.orbital },
        { voice: 'strike.deep', ...place, after: down, rate: 0.6, gain: 0.8 * heavy },
        { voice: 'strike.rock', ...place, after: down + 0.1, rate: 0.75, gain: LESS.orbital },
        { voice: 'strike.rubble', ...place, after: down + 0.35, rate: 0.95, gain: 0.7 * LESS.orbital },
      ];
    }
    case 'thud': {
      if (size <= 4) return [];
      const fell = run.host.find((foe) => Math.hypot(foe.x - x, foe.z - z) < 0.5);
      return [{ voice: 'strike.thud', ...place, rate: fell?.kind === 'skitter' ? 1.1 : 0.7, gap: 0.09 }];
    }
    default:
      return [];
  }
}
/** A share from 0 to 1 that a place always gives. */
const share = (place: number) => Math.abs(Math.sin(place * 12.9898));

/** What burns now, for as long as it does: the nearest beam, the ground under it, and the fires round the player. */
export function strikeBeds(run: Pick<Run, 'p' | 'host' | 'works' | 'fire'> & HeavyRun): HeldSound[] {
  const beds: HeldSound[] = heavyBeds(run, (x, z) => heardAt(run.p, x, z));
  const foot = beamBy(run.works, run.p);
  if (foot) {
    const { far, pan } = heardAt(run.p, foot[0], foot[2]);
    beds.push(
      {
        ...{ id: 'beam', voice: 'beam.loop', rate: 1 },
        gain: 0.75 / (1 + (far / 20) ** 1.3),
        cut: 1800 + 13000 / (1 + (far / 13) ** 1.4),
        pan: pan * Math.min(0.75, far / 8),
      },
      {
        ...{ id: 'beamGround', voice: 'beam.burn', rate: 1 },
        gain: 0.8 / (1 + (far / 11) ** 1.5),
        cut: 1200 + 14000 / (1 + (far / 12) ** 1.5),
        pan: pan * Math.min(0.8, far / 6),
      },
    );
  }
  let [sum, side] = [0, 0];
  const burns = (x: number, z: number, heat: number) => {
    const { far, pan } = heardAt(run.p, x, z);
    const near = heat / (1 + (far / 5) ** 2);
    sum += near;
    side += near * pan;
  };
  for (const [x = 0, , z = 0, , , , , heat = 0] of run.fire?.patches ?? []) burns(x, z, heat);
  for (const foe of run.host) if ((foe.ordeal?.burn ?? 0) > 0) burns(foe.x, foe.z, 1.6);
  const all = sum / (sum + 5);
  if (all > 0.004)
    beds.push({
      ...{ id: 'fires', voice: 'fire.ground', rate: 1 },
      ...{ gain: 0.6 * all, cut: 2200 + 9000 * all, pan: (side / sum) * 0.8 },
    });
  return beds;
}

// The impact, falling whistle and gun run are compound sounds. Only the strike mixer
// builds them. Fleetfall's bomb already includes the deep report and falling rubble.
function battleStrikes(run: Run, previous: Run, say: (sound: StrikeSound) => void) {
  const now = run.conquest,
    last = previous.conquest;
  if (!now || !last || now.won !== null || now.outcome) return;
  const field = now.theater;
  if (field?.event === 2) {
    const impact = field.started + fleetfall.delay;
    const crosses = (time: number) => last.t < time && now.t >= time;
    if (crosses(impact - 2.4))
      say({ voice: 'strike.flyby', after: impact - now.t - 0.35, ...heardAt(run.p, field.x, field.z) });
    if (crosses(impact)) say({ voice: 'strike.bomb', ...heardAt(run.p, field.x, field.z) });
  }
  for (const shot of now.armour.shells ?? []) {
    const left = shot.lands - now.t;
    if (!shot.rise || left <= 0 || left > 0.92 || shot.lands - last.t <= 0.92) continue;
    const where = heardAt(run.p, shot.to[0], shot.to[2]);
    if (where.far < 260) say({ voice: 'strike.whistle', after: left, ...where });
  }
  for (const ship of now.combined?.assets ?? []) {
    if (ship.kind !== 'gunship') continue;
    const prior = last.combined?.assets.find((one) => one.kind === 'gunship' && one.id === ship.id);
    const { far, pan } = heardAt(run.p, ship.x, ship.z);
    const range = Math.hypot(far, ship.y - run.p.y);
    if (ship.action === 1 && ship.eta <= 0.9 && (prior?.eta ?? Infinity) > 0.9)
      say({ voice: 'strike.flyby', after: ship.eta + 1.5, far: range, pan });
    if (ship.action === 2 && prior?.action !== 2) say({ voice: 'strike.guns', far: Math.max(GUNS_FAR, range), pan });
  }
}

export class StrikeTrack {
  private last: Run | null = null;
  /** The strikes that locked in a tick that caught up with the mission. What is yet to come of them is said on the next
   *  tick, unless that one catches up as well and they are over. */
  private missed: readonly StrikeWork[] = [];
  private readonly hands = new HeavyTrack();
  /** The called vehicles whose motors are worked hard enough to be heard let go, by their ids. */
  private readonly worked = new Set<number>();
  private readonly settling = new Map<number, number>();
  private readonly send: (command: ScoreCommand) => void;

  constructor(send: (command: ScoreCommand) => void) {
    this.send = send;
  }

  /** What the rules said happened in the tick that made `run`. */
  heard(run: Run, events: readonly MissionEvent[]): void {
    const { last, missed } = this;
    [this.last, this.missed] = [run, []];
    const cases = cased.splice(0);
    if (!run.brought && !run.conquest && !run.front) {
      this.settling.clear();
      this.worked.clear();
      return;
    }
    if (!last?.brought && !last?.conquest && !last?.front) this.send({ kind: 'strike', sound: 'prepare' });
    if (hearsMastiff(run) && !(last && hearsMastiff(last))) this.send({ kind: 'strike', sound: MASTIFF_SHEET });
    if (!last || brokenOff(last.t, run.t, TOLD)) {
      if (last && run.t > last.t) this.missed = locking(run, last);
      this.settling.clear();
      return this.worked.clear();
    }
    if (run.paused) return;
    const say = (sound: StrikeSound) => this.send({ kind: 'strike', sound });
    battleStrikes(run, last, say);
    const from = (x: number, z: number) => heardAt(run.p, x, z);
    motorsHeard(run, last, events, from, this.worked, this.settling).forEach(say);
    if (!run.brought) return;
    const now = locking(run, last);
    for (const work of run.works ?? []) {
      const was = last.works?.find(same(work));
      if (now.includes(work)) locked(work, run).forEach(say);
      else if (missed.some(same(work))) toCome(work, run).forEach(say);
      // An elevated pass can keep its first round in flight long after a low one would have struck. Start
      // the impact track once, at the first resolution in this lane, even when two passes overlap.
      if (work.lane && was && !resolvedRounds(was) && resolvedRounds(work)) {
        const { x, z, dx, dz } = work.lane;
        const middle = PASS.long * 0.45;
        say({ voice: 'strike.hits', after: 0, ...heardAt(run.p, x + dx * middle, z + dz * middle) });
      }
      // The Railcannon ticks over to each enemy it turns to while it aims.
      if (work.slot === PIECE.railcannon && was && work.target !== undefined && work.target !== was.target)
        say({ voice: 'strike.tick', far: 0, pan: 0, rate: 1.5, gap: 0.25 });
    }
    this.hands.heard(run, last, events, from).forEach(say);
    for (const event of events) {
      if (event.kind === 'ordnance') happened(event, run).forEach(say);
      else if (event.kind === 'fx' && event.name === 'crack') this.fell(run, say);
    }
    for (const { at, whole } of cases) {
      const place = heardAt(run.p, at[0], at[2]);
      say(whole ? { voice: 'lobber.case', ...place, gap: 0.06 } : { voice: 'strike.ring', ...place });
    }
  }

  /** Something the beam cut through comes down. A blast's own debris is in its sound. */
  private fell(run: Run, say: (sound: StrikeSound) => void): void {
    const foot = beamBy(run.works, run.p);
    if (!foot) return;
    const place = heardAt(run.p, foot[0], foot[2]);
    say({ voice: 'strike.rubble', ...place, after: DROPS, gain: 0.7 * LESS.beam, gap: 0.12 });
  }
}

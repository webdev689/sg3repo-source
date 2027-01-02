// The moments of a run that the rules send no sound for, heard from the state each tick leaves: enemies' footsteps,
// their calls as they come and their cries as they are hurt, a round passing close, low health, the fall, a crouch, an
// orbital call chosen or ready again, and a drop landing.
import { fullHealth } from '../platform/fieldSoldier.ts';
import { stageOf } from '../platform/introStage.ts';
import { injury } from '../platform/portrait/portraitMood.ts';
import { shrikeBeats } from '../mission/hostiles/shrikeFlight.ts';
import { rifleTravel } from '../mission/hostiles/soldierIssue.ts';
import { flight } from '../mission/scene/worldLoot.ts';
import { crossesCue, hollowCues } from '../mission/hollowCues.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';
import { brokenOff, TOLD } from './runClock.ts';

type Send = (voice: string, pan: number, gain: number) => void;
type Place = (voice: string, x: number, z: number, half: number) => void;
type Run = Pick<
  MissionState,
  | 't'
  | 'step'
  | 'dead'
  | 'paused'
  | 'p'
  | 'soldier'
  | 'host'
  | 'hollow'
  | 'support'
  | 'loot'
  | 'incoming'
  | 'brought'
  | 'conquest'
  | 'front'
>;

const allies = ({ conquest, front }: Run) => conquest?.friends ?? front?.friends;

/** For each enemy: its footstep, how far it goes to each, metres, and how far off it is heard at half its level. A
 *  skitterling's is one run of many legs, and a nest has none. */
const FEET: Partial<Record<MissionEnemy['kind'], readonly [voice: string, stride: number, half: number]>> = {
  soldier: ['foe.soldierStep', 1.3, 5],
  husk: ['foe.huskStep', 0.8, 4],
  skitter: ['foe.skitterRun', 1.4, 4],
  bulwark: ['foe.bulwarkStep', 1.7, 16],
};
/** For each of the Lattice's creatures with a voice: its call as it comes, its cry when hurt, and how far off they are
 *  heard at half their level, metres. The boss's are the rules' to time, and a soldier is silent. */
const VOICES: Partial<Record<MissionEnemy['kind'], readonly [call: string, hurt: string, half: number]>> = {
  husk: ['foe.huskCall', 'foe.huskHurt', 8],
  skitter: ['foe.skitterCall', 'foe.skitterHurt', 8],
};
/** An enemy calls this many seconds apart, at least and at most: each its own, so a pack is never in step. */
const CALLS = [3.5, 7] as const;
/** Farther than this many times its half distance, an enemy is not heard at all. */
const HEARD = 3;
/** A round is heard passing within this many metres. */
const CLOSE = 1.8;
/** A heart beats this often, seconds, while health is low. */
const BEAT_S = 1.24;

/** Each sound's nearest maker of the tick: a crowd's at once are one, and never one from its far side. */
class Nearest {
  private readonly makers = new Map<string, readonly [distance: number, foe: MissionEnemy, half: number]>();
  private readonly ear: Run['p'];

  constructor(ear: Run['p']) {
    this.ear = ear;
  }

  add(voice: string, foe: MissionEnemy, half: number): void {
    const distance = Math.hypot(foe.x - this.ear.x, foe.z - this.ear.z);
    if (distance <= half * HEARD && distance < (this.makers.get(voice)?.[0] ?? Infinity))
      this.makers.set(voice, [distance, foe, half]);
  }

  sound(place: Place): void {
    for (const [voice, [, foe, half]] of this.makers) place(voice, foe.x, foe.z, half);
  }
}

// A take contains several wingbeats. Leave air between them, even for a nearby hovering Shrike.
function wingPass(foe: MissionEnemy): number {
  return Math.floor(shrikeBeats(foe.t, foe.id) / 6);
}

export class MomentTrack {
  private last: Run | null = null;
  private readonly walked = new Map<number, number>();
  /** When each enemy calls next, by its id. */
  private readonly calls = new Map<number, number>();
  private beat = -Infinity;

  follow(run: Run, send: Send): void {
    const last = this.last;
    this.last = run;
    const goesOn = last && run.t >= last.t && run.step === last.step && stageOf(run.step).play;
    // However much of it was missed, that the squad was lost is told.
    if (goesOn && !run.paused && run.dead && !last.dead) return send('fight.defeat', 0, 1);
    // A run joined, caught up with, made again or put on to its next scene only sets where the next tick is heard from.
    if (!goesOn || brokenOff(last.t, run.t, TOLD)) {
      this.walked.clear();
      this.calls.clear();
      this.beat = -Infinity;
      return;
    }
    if (run.paused || last.dead) return;
    const place: Place = (voice, x, z, half) => {
      const [across, ahead] = [x - run.p.x, run.p.z - z];
      const gain = 1 / (1 + (Math.hypot(across, ahead) / half) ** 2);
      send(voice, Math.sin(Math.atan2(across, ahead) - run.p.yaw) * 0.8, gain);
    };
    const nowSignal = run.hollow;
    const oldSignal = last.hollow;
    if (nowSignal && oldSignal) {
      if (nowSignal.cuts > oldSignal.cuts) {
        const gate = nowSignal.seals[nowSignal.cuts - 1];
        if (gate) place('flesh', gate.x, gate.z, 3);
      }
      for (const cue of hollowCues) if (crossesCue(nowSignal, oldSignal, cue)) place(cue.voice, cue.x, cue.z, cue.half);
    }
    const nearest = new Nearest(run.p),
      before = new Map(last.host.map((foe) => [foe.id, foe]));
    this.steps(run.host, before, nearest);
    const friends = allies(run),
      earlier = allies(last);
    if (friends && earlier) this.steps(friends, new Map(earlier.map((ally) => [ally.id, ally])), nearest, true);
    this.voices(run, before, nearest);
    nearest.sound(place);
    rounds(run, last, place);
    if (run.p.hp > 0 && injury(run.p.hp, fullHealth(run)) === 'critical') {
      if (run.t - this.beat >= BEAT_S) {
        this.beat = run.t;
        send('fight.low', 0, 1);
      }
    } else this.beat = -Infinity;
    const [now, was] = [run.p.motion, last.p.motion];
    if (now?.kind === 'ground' && was?.kind === 'ground' && now.low !== was.low) send('move.crouch', 0, 1);
    const [calls, had] = [run.support, last.support];
    if (calls && had) {
      if (calls.selected && calls.selected !== had.selected) send('fight.pick', 0, 1);
      if (had.cooldown.some((wait, slot) => wait > 0 && calls.cooldown[slot] === 0)) send('fight.ready', 0, 1);
      else if (last.brought?.some((piece, place) => !piece.ready && run.brought?.[place]?.ready))
        send('fight.ready', 0, 1);
    }
    for (const drop of run.loot?.drops ?? []) {
      const lands = drop.born + flight;
      if (last.t < lands && run.t >= lands) place('loot.land', drop.x, drop.z, 5);
    }
  }

  private steps(
    army: readonly MissionEnemy[],
    last: Map<number, MissionEnemy>,
    nearest: Nearest,
    friendly = false,
  ): void {
    for (const foe of army) {
      const key = friendly ? -1 - foe.id : foe.id;
      const was = last.get(foe.id);
      // The room sends the attack and stun. Wingbeats follow the same clock as the flight cels.
      const flight = foe.shrike?.phase;
      if (
        (flight === 'cruise' || flight === 'recover') &&
        was?.shrike &&
        was.t >= 0 &&
        foe.hp > 0 &&
        was.hp > 0 &&
        !(foe.hurt > 0) &&
        wingPass(foe) > wingPass(was)
      )
        nearest.add('shrike.wing', foe, 6);
      const feet = FEET[foe.kind];
      if (!feet || !was || foe.hp <= 0 || foe.t < 0 || foe.flicker || foe.shrike) {
        this.walked.delete(key);
        continue;
      }
      const [voice, stride, half] = feet;
      const walked = (this.walked.get(key) ?? 0) + Math.hypot(foe.x - was.x, foe.z - was.z);
      this.walked.set(key, walked % stride);
      if (walked >= stride) nearest.add(voice, foe, half);
    }
  }

  /** Each creature's call as its time comes, and its cry when a shot leaves it alive. */
  private voices(run: Run, last: Map<number, MissionEnemy>, nearest: Nearest): void {
    for (const foe of run.host) {
      const [call, hurt, half] = VOICES[foe.kind] ?? [];
      const was = last.get(foe.id);
      if (!call || !hurt || !half || !was || foe.hp <= 0 || foe.t < 0 || foe.flicker || foe.shrike) continue;
      if (Math.hypot(foe.x - run.p.x, foe.z - run.p.z) > half * HEARD) continue;
      const due = this.calls.get(foe.id);
      const cried = foe.hp < was.hp;
      if (cried) nearest.add(hurt, foe, half);
      else if (due !== undefined && run.t >= due) nearest.add(call, foe, half);
      else if (due !== undefined) continue;
      // Its own share of the wait, from its id and the moment, so the same run sounds the same.
      const share = Math.abs(Math.sin(foe.id * 12.9898 + run.t * 78.233));
      const wait = CALLS[0] + (CALLS[1] - CALLS[0]) * share;
      this.calls.set(foe.id, run.t + (due === undefined && !cried ? wait * share : wait));
    }
  }
}

/** Play only the closest pass and hard impact per tick. A round in free flight cannot sound a hit. */
function rounds(run: Run, last: Run, place: Place): void {
  const { p, t } = run;
  const hurt = run.incoming?.some((hit) => hit.born > last.t);
  let gap = CLOSE,
    nearX = 0,
    nearZ = 0;
  let surface = 22,
    hitX = 0,
    hitZ = 0;
  for (const army of [run.host, allies(run) ?? []]) {
    for (const { rifle, x, z } of army) {
      if (!rifle || rifle.fired === null || rifle.fired > t) continue;
      const { launch, tracer, fired, impact } = rifle;
      if (fired <= last.t && !(launch && impact === 'surface')) continue;
      // Old snapshots and the relay encounter only give the marksman's feet.
      const [fromX, fromY, fromZ] = launch ?? [x, p.y, z];
      const [toX, toY, toZ] = tracer;
      const rayX = toX - fromX,
        rayY = toY - fromY,
        rayZ = toZ - fromZ;
      if (impact === 'surface' && launch) {
        const arrival = fired + rifleTravel(Math.hypot(rayX, rayY, rayZ));
        if (arrival > last.t && arrival <= t) {
          const range = Math.hypot(toX - p.x, toY - p.y, toZ - p.z);
          if (range < surface) [surface, hitX, hitZ] = [range, toX, toZ];
        }
      }
      if (hurt || fired <= last.t) continue;
      const share = ((p.x - fromX) * rayX + (p.z - fromZ) * rayZ) / (rayX * rayX + rayZ * rayZ);
      if (!(share > 0 && share < 1)) continue;
      const passX = fromX + rayX * share,
        passZ = fromZ + rayZ * share;
      const height = launch ? fromY + rayY * share - p.y : 0;
      const distance = Math.hypot(passX - p.x, height, passZ - p.z);
      if (distance < gap) [gap, nearX, nearZ] = [distance, passX, passZ];
    }
  }
  if (gap < CLOSE) place('fight.near', nearX, nearZ, 2);
  if (surface < 22) place('ricochet', hitX, hitZ, 6);
}

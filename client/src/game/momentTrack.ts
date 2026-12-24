// The moments of a run that the rules send no sound for, heard from the state each tick leaves: enemies' footsteps,
// their calls as they come and their cries as they are hurt, a round passing close, low health, the fall, a crouch, an
// orbital call chosen or ready again, and a drop landing.
import { fullHealth } from '../platform/fieldSoldier.ts';
import { stageOf } from '../platform/introStage.ts';
import { injury } from '../platform/portrait/portraitMood.ts';
import { flight } from '../mission/scene/worldLoot.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';

type Send = (voice: string, pan: number, gain: number) => void;
type Run = Pick<
  MissionState,
  't' | 'step' | 'dead' | 'paused' | 'p' | 'soldier' | 'host' | 'support' | 'loot' | 'incoming' | 'brought'
>;

/** For each enemy: its footstep, how far it goes to each, metres, and how far off it is heard at half its level. A
 *  skitterling's is one run of many legs. */
const FEET: Readonly<Record<MissionEnemy['kind'], readonly [voice: string, stride: number, half: number]>> = {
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

export class MomentTrack {
  private last: Run | null = null;
  private readonly walked = new Map<number, number>();
  /** When each enemy calls next, by its id. */
  private readonly calls = new Map<number, number>();
  private beat = -Infinity;

  follow(run: Run, send: Send): void {
    const last = this.last;
    this.last = run;
    // A run joined, made again or put on to its next scene only sets where the next tick is heard from.
    if (!last || run.t < last.t || run.step !== last.step || !stageOf(run.step).play) {
      this.walked.clear();
      this.calls.clear();
      this.beat = -Infinity;
      return;
    }
    if (run.paused || last.dead) return;
    if (run.dead) return send('fight.defeat', 0, 1);
    const place = (voice: string, x: number, z: number, half: number) => {
      const [across, ahead] = [x - run.p.x, run.p.z - z];
      const gain = 1 / (1 + (Math.hypot(across, ahead) / half) ** 2);
      send(voice, Math.sin(Math.atan2(across, ahead) - run.p.yaw) * 0.8, gain);
    };
    this.steps(run, last, place);
    this.voices(run, last, place);
    if (!run.incoming?.some((hit) => hit.born > last.t)) nearRound(run, last, place);
    if (run.p.hp > 0 && injury(run.p.hp, fullHealth(run)) === 'critical') {
      if (run.t - this.beat >= BEAT_S) {
        this.beat = run.t;
        send('fight.low', 0, 1);
      }
    } else this.beat = -Infinity;
    const [now, was] = [run.p.motion, last.p.motion];
    if (now?.kind === 'ground' && was?.kind === 'ground' && now.low !== was.low) send('move.crouch', 0, 1);
    const [calls, before] = [run.support, last.support];
    if (calls && before) {
      if (calls.selected && calls.selected !== before.selected) send('fight.pick', 0, 1);
      if (before.cooldown.some((wait, slot) => wait > 0 && calls.cooldown[slot] === 0)) send('fight.ready', 0, 1);
      else if (last.brought?.some((piece, place) => !piece.ready && run.brought?.[place]?.ready))
        send('fight.ready', 0, 1);
    }
    for (const drop of run.loot?.drops ?? []) {
      const lands = drop.born + flight;
      if (last.t < lands && run.t >= lands) place('loot.land', drop.x, drop.z, 5);
    }
  }

  /** Each kind's nearest step of the tick: two feet at once are one sound. */
  private steps(run: Run, last: Run, place: (voice: string, x: number, z: number, half: number) => void): void {
    const nearest = new Map<string, readonly [distance: number, foe: MissionEnemy, half: number]>();
    for (const foe of run.host) {
      const was = last.host.find((other) => other.id === foe.id);
      // A Flicker walks on nothing, and has its own voice.
      if (!was || foe.hp <= 0 || foe.t < 0 || foe.flicker) {
        this.walked.delete(foe.id);
        continue;
      }
      const [voice, stride, half] = FEET[foe.kind];
      const walked = (this.walked.get(foe.id) ?? 0) + Math.hypot(foe.x - was.x, foe.z - was.z);
      this.walked.set(foe.id, walked % stride);
      const distance = Math.hypot(foe.x - run.p.x, foe.z - run.p.z);
      if (walked >= stride && distance < half * HEARD && distance < (nearest.get(voice)?.[0] ?? Infinity))
        nearest.set(voice, [distance, foe, half]);
    }
    for (const [voice, [, foe, half]] of nearest) place(voice, foe.x, foe.z, half);
  }

  /** Each creature's call as its time comes, and its cry when a shot leaves it alive. */
  private voices(run: Run, last: Run, place: (voice: string, x: number, z: number, half: number) => void): void {
    for (const foe of run.host) {
      const [call, hurt, half] = VOICES[foe.kind] ?? [];
      const was = last.host.find((other) => other.id === foe.id);
      if (!call || !hurt || !half || !was || foe.hp <= 0 || foe.t < 0 || foe.flicker) continue;
      if (Math.hypot(foe.x - run.p.x, foe.z - run.p.z) > half * HEARD) continue;
      const due = this.calls.get(foe.id);
      const cried = foe.hp < was.hp;
      if (cried) place(hurt, foe.x, foe.z, half);
      else if (due !== undefined && run.t >= due) place(call, foe.x, foe.z, half);
      else if (due !== undefined) continue;
      // Its own share of the wait, from its id and the moment, so the same run sounds the same.
      const share = Math.abs(Math.sin(foe.id * 12.9898 + run.t * 78.233));
      const wait = CALLS[0] + (CALLS[1] - CALLS[0]) * share;
      this.calls.set(foe.id, run.t + (due === undefined && !cried ? wait * share : wait));
    }
  }
}

/** A round fired this tick whose way passes the player: heard where it passes, not where it ends. */
function nearRound(run: Run, last: Run, place: (voice: string, x: number, z: number, half: number) => void): void {
  for (const { rifle, x, z } of run.host) {
    if (!rifle || rifle.fired === null || rifle.fired <= last.t) continue;
    const [alongX, alongZ] = [rifle.tracer[0] - x, rifle.tracer[2] - z];
    const share = ((run.p.x - x) * alongX + (run.p.z - z) * alongZ) / (alongX ** 2 + alongZ ** 2);
    const [passX, passZ] = [x + alongX * share, z + alongZ * share];
    if (share > 0 && share < 1 && Math.hypot(passX - run.p.x, passZ - run.p.z) < CLOSE)
      return place('fight.near', passX, passZ, 2);
  }
}

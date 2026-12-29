// Edge detection only. A recovering, interrupted or skipped beat must never invent a fresh blow.
// The shared room hands us the same cast even when the spectator changes soldiers.
import type { AttackCue, AttackPhase } from '../platform/attackCue.ts';
import type { ScoreCommand, Spot } from '../platform/messages.ts';
import type { Assault, AttackName, MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';
import { brokenOff, TOLD } from './runClock.ts';

type Seen = { cast: Assault; actor: number; hold: number };
type Run = Pick<MissionState, 't' | 'step' | 'paused' | 'dead' | 'p' | 'host' | 'front' | 'conquest' | 'squad'>;
type Send = (command: ScoreCommand) => void;
type Note = { cue: AttackCue; at: Spot; distance: number; gain: number; priority: number };
const atGround = new Set<AttackName>([
  'eruption',
  'debris',
  'detonate',
  'corruption',
  'barrage',
  'grenade',
  'trap',
  'salvo',
  'breach',
]);
const local = new Set<AttackName>(['discharge', 'stomp', 'rupture']);
const beatSpot = ({ lanes, target, beat }: Assault): Spot => {
  const [x, , z] = lanes[beat - 1] ?? target;
  return [x, z];
};
const gap = (run: Run, [x, z]: Spot) => Math.hypot(run.p.x - x, run.p.z - z);
const keyOf = ({ move, phase }: AttackCue) => 'attack.' + move + '.' + phase;

export class AttackTrack {
  private last = -1;
  private step: Run['step'] | undefined;
  private seen = new Map<number, Seen>();

  follow(run: Run, send: Send, open: () => void): void {
    if (run.paused) return;
    if (this.step === run.step && this.last >= run.t && this.last - run.t < TOLD && !run.dead) return;
    const reset = run.dead || this.step !== run.step || brokenOff(this.last, run.t, TOLD);
    this.step = run.step;
    this.last = run.t;
    const stop = (old: Seen) => {
      const attack = { actor: old.actor, move: old.cast.move, phase: 'stop', priority: 0, variation: 0 } as const;
      send({ kind: 'fx', voice: keyOf(attack), pan: 0, attack });
    };
    if (reset) {
      for (const old of this.seen.values()) stop(old);
      this.seen.clear();
    }
    if (run.dead) return;
    const notes: Note[] = [];
    const live = new Map<number, Seen>();
    const observe = (enemy: MissionEnemy, ally: boolean) => {
      const cast = enemy.assault;
      if (!cast || enemy.hp <= 0 || enemy.t < 0) return;
      const actor = ally ? -1 - enemy.id : enemy.id;
      const before = this.seen.get(actor);
      this.seen.delete(actor);
      const prior =
        before?.cast.move === cast.move && Math.abs(before.cast.born - cast.born) < 0.001 ? before : undefined;
      if (before && (!prior || (before.cast.held && !cast.held))) stop(before);
      const { move, age, beat, held, hit, wind, victim } = cast;
      // Each tick carries one count. Following a dropped frame only the latest attack remains audible.
      const hold = held ? Math.floor(Math.max(0, age - wind) / 0.35) : -1;
      live.set(actor, { actor, cast, hold });
      if (reset && age > 0.09) return;
      const origin: Spot = [enemy.x, enemy.z];
      const own = !ally && victim === (run.squad?.me ?? 0);
      const target = beatSpot(cast);
      const cue = (phase: AttackPhase, spot: Spot, level: number) => {
        const distance = gap(run, spot);
        if (distance > 64) return;
        const variation = actor + Math.round(cast.born * 60) + beat + Math.max(0, hold);
        const priority = (own ? 8 : 0) + (phase === 'wind' ? 4 : phase === 'strike' ? 2 : 1);
        notes.push({
          cue: { actor, move, phase, variation, priority },
          distance,
          at: spot,
          priority,
          // A warning addressed to us carries out to 14 m. Keep the panner active during the tail.
          gain: level * (own ? (phase === 'wind' ? Math.min(3.5, Math.max(1, distance / 4)) : 1) : ally ? 0.45 : 0.67),
        });
      };
      if (!prior && beat === 0 && age < wind && age < 0.32) {
        // The old growl or cry is still the animal's voice. This layer is physical movement.
        cue('wind', origin, move === 'bite' || move === 'swipe' ? 0.54 : 1);
      }
      if (beat > (prior?.cast.beat ?? 0) && (prior || age - (cast.triggeredAt ?? wind) < 0.22)) {
        cue('strike', atGround.has(move) ? target : origin, 1);
        if (hit) cue('hit', local.has(move) ? origin : target, 1);
      }
      if (held && hold > (prior?.hold ?? -1)) {
        const body = own ? run.p : run.squad?.mates.find((member) => member.slot === victim)?.p;
        cue('held', body ? [body.x, body.z] : target, 0.86);
      }
    };
    for (const enemy of run.host) observe(enemy, false);
    for (const friend of run.conquest?.friends ?? run.front?.friends ?? []) observe(friend, true);
    for (const old of this.seen.values()) stop(old);
    this.seen = live;
    if (!notes.length) return;
    // Bound a wave's transients before they reach the shared mixer. Same-move attacks on opposite
    // sides keep their own direction. A nearby tell wins against distant overlapping troop fire.
    notes.sort((a, b) => b.priority - a.priority || a.distance - b.distance);
    open();
    const heard: Note[] = [];
    for (const note of notes) {
      const { cue: attack, at: spot, gain } = note;
      if (
        heard.some(
          (old) =>
            old.cue.move === attack.move &&
            old.cue.phase === attack.phase &&
            Math.hypot(old.at[0] - spot[0], old.at[1] - spot[1]) < 1.4,
        )
      )
        continue;
      send({ kind: 'fx', voice: keyOf(attack), pan: 0, attack, at: spot, gain });
      heard.push(note);
      if (heard.length === 6) break;
    }
  }
}

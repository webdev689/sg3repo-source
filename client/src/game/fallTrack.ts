// Deaths v2 plays impact on cel 1. Send each wound, fall or interrupted fall just once,
// even while the soldier and their final pose remain on the field for thousands of ticks.
import type { FallSound } from '../platform/soundSaid.ts';
import type { MissionState } from '../rules/mission.ts';
import { stageOf } from '../platform/introStage.ts';

export class FallTrack {
  private readonly heard = new Map<number, number>();
  private previous = -1;
  private readonly fell: ((run: MissionState) => void) | undefined;

  /** `fell` is told as each soldier's sound begins, for the ear to follow the player while it plays. */
  constructor(fell?: (run: MissionState) => void) {
    this.fell = fell;
  }

  follow(run: MissionState, send: (cue: FallSound | 'prepare' | null) => void): void {
    const { outside, screen } = stageOf(run.step);
    const outdoors = outside && screen !== 'transit';
    if (this.previous >= 0 && (!outdoors || run.dead || run.t < this.previous)) {
      this.heard.clear();
      this.previous = -1;
      send(null);
    }
    if (!outdoors || run.dead || run.paused) return;
    if (this.previous < 0) send('prepare');
    this.previous = run.t;
    for (const enemy of run.host) {
      if (enemy.kind !== 'soldier' || enemy.t < 0) continue;
      const born = enemy.fall ? enemy.downAt : enemy.wounds?.at(-1)?.born;
      if (born === null || born === undefined) continue;
      const hit = born + (enemy.finishAt ?? 0);
      if (this.heard.get(enemy.id) === hit || run.t - hit > 0.16) continue;
      this.heard.set(enemy.id, hit);
      // The interrupt suffix begins with the second impact. A direct explosion
      // instead has its own shorter scattering cue.
      const take =
        enemy.finishAt === undefined ? (enemy.fall ?? 'wound') : enemy.finishZone === 'blast' ? 'gib' : 'interrupt';
      const yaw = enemy.downYaw ?? run.p.yaw;
      const facing = Math.round(((Math.PI + yaw - (enemy.rifle?.facing ?? yaw)) * 4) / Math.PI) & 7;
      // A fall turned left for right is the one drawn from the opposite side.
      const direction = enemy.mirror ? (8 - facing) & 7 : facing;
      this.fell?.(run);
      send({ actor: enemy.id, take, direction, at: [enemy.x, enemy.z], gain: take === 'wound' ? 0.29 : 0.56 });
    }
  }
}

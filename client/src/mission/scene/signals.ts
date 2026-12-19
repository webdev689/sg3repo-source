// Aiming indicators and wounds all use the simulation clock. A pause, seek, or repeated
// frame must never apply an extra hit or restart a flash.
import type { Host, Player, Run } from '../run.ts';
import { angle, atan2, clamp, hypot } from './shared.ts';

type Confirm = 'guard' | 'hit' | 'kill' | 'weak' | 'break' | '';

/** Echoes only belong to the round that produced them. A later hit on an add is a normal hit. */
export function confirmed(s: Pick<Run, 't' | 'hit' | 'hitKind' | 'host'>): Confirm {
  if (s.hit <= 0) return '';
  if (s.hitKind !== 'hit') return s.hitKind;
  const boss = s.host.find((e) => e.kind === 'bulwark');
  if (!boss?.echo) return 'hit';
  const then = s.t - (1 - s.hit) / 5.2;
  if (!boss.echo.some((echo) => echo && Math.abs(echo.born - then) < 0.008)) return 'hit';
  return Math.abs((boss.shattered ?? -1) - then) < 0.008 ? 'break' : 'weak';
}

/** A world-space bearing swings with the camera. A second contact from the same
 * direction refreshes the arc and contributes to the health change exactly once. */
export function injuries(s: Pick<Run, 't' | 'hurt' | 'from' | 'incoming' | 'p'>) {
  const marks: { yaw: number; power: number }[] = [];
  let loss = 0;
  if (s.hurt > 0) {
    for (const hit of s.incoming ?? []) {
      const age = s.t - hit.born;
      if (age < 0 || age >= 0.65) continue;
      loss += hit.loss;
      const yaw = angle(hit.bearing - s.p.yaw);
      const power = clamp(1 - age / 0.65);
      const mark = marks.find((m) => Math.abs(angle(m.yaw - yaw)) < 0.56);
      if (!mark) marks.push({ yaw, power });
      else if (power >= mark.power) Object.assign(mark, { yaw, power });
    }
    if (!s.incoming && typeof s.from === 'number') marks.push({ yaw: s.from, power: s.hurt });
  }
  return { loss: Math.round(loss * 10) / 10, marks };
}

// On a level deck the semi-implicit steps in traversal.rs integrate this ballistic arc.
// Resolve the attack at tick boundaries. Flight under a low ceiling can only end sooner.
export function feetAt(p: Player, seconds: number): number {
  const m = p.motion;
  if (!m) return 0;
  if (m.velocity === undefined || !['jump', 'boost', 'fall'].includes(m.kind)) return m.height;
  const dt = Math.ceil(Math.max(0, seconds) * 60) / 60;
  const gravity = m.kind === 'boost' ? 17 : 70 / 3;
  return Math.max(0, m.height + dt * (m.velocity - 0.5 * gravity * dt));
}

/** Contact and reach follow foes.rs. Only telegraph a live bite or swing during
 * its 0.45 s windup. The target that will connect first owns a crowded bearing. */
export function swipes(p: Player, enemies: readonly Host[], blocked: (enemy: Host) => boolean) {
  const marks: { yaw: number; progress: number }[] = [];
  for (const e of enemies) {
    if (e.hp <= 0 || e.t < 0 || e.status !== 'attack' || e.dealt || e.age >= 0.45) continue;
    if (e.kind !== 'skitter' && e.kind !== 'husk') continue;
    const dx = e.x - p.x,
      dz = p.z - e.z;
    if (hypot(dx, dz) >= (e.kind === 'skitter' ? 1.7 : 2.18) || blocked(e)) continue;
    const height = feetAt(p, 0.45 - e.age);
    if (Math.abs(height - (e.lift ?? 0)) >= (e.kind === 'skitter' ? 0.7 : 1.52)) continue;
    const yaw = angle(atan2(dx, dz) - p.yaw);
    const progress = clamp(e.age / 0.45);
    const existing = marks.find((m) => Math.abs(angle(m.yaw - yaw)) < 0.58);
    if (!existing) marks.push({ yaw, progress });
    else if (progress > existing.progress) Object.assign(existing, { yaw, progress });
  }
  return marks;
}

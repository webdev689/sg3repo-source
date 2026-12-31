import type { FlickerState } from '../../rules/enemies.ts';
import type { Host } from '../run.ts';
import { clamp } from '../scene/shared.ts';
import { indexAt } from './anim.ts';
import { contactTime, flickerPose } from './assaultPose.ts';

// The dense V3 bank has 36 idle, 20 stride and 44 turn drawings. Sample it on
// the Husk's idle (~9 Hz) and walk (~17 Hz) clocks, and at 20 Hz for actions.
// Keep the room's stride distance and the first and last poses of a one-shot.
const idle = { base: 0, count: 16, duration: 1.8, loop: true };
const stride = { base: 0, count: 10, duration: 1.06 / 1.8, loop: true };
const turn = { base: 0, count: 13, duration: 39 / 60, loop: false };
const recover = { base: 0, count: 16, duration: 48 / 60, loop: false };
const hurt = { base: 0, count: 3, duration: 0.16, loop: false };
const ticks = { charge: 69, fire: 41, shift: 29, stun: 65 };

type Exposure = readonly [clip: string, phase: number, yaw: number, progress: number];

/** Only the painted body and its sockets hold. The tell, beam and aim use the live room clock. */
export function flickerCel(e: Pick<Host, 'hp' | 'hurt' | 'age' | 'assault'>, f: FlickerState): Exposure {
  const a = e.hp > 0 && e.assault;
  if (a) {
    // Time-warped specials can spend a whole recoil between two pulses.
    // Restart the hold at each contact so even an off-grid pulse fires on time.
    const [clip, progress, yaw] = flickerPose(a);
    const start =
      clip === 'recover'
        ? a.wind + a.active
        : clip !== 'fire'
          ? 0
          : a.move === 'pulse' && a.beat
            ? contactTime(a, a.beat - 1)
            : a.wind;
    const age = start + Math.floor(Math.max(0, a.age - start) * 20 + 1e-6) / 20;
    const [held, phase] = flickerPose(a, age);
    return [clip, held === clip ? phase : 0, yaw, progress];
  }
  const pose = (clip: string, phase: number, progress = phase): Exposure => [clip, phase, f.yaw, progress];
  if (e.hp <= 0 || f.state === 'death') return pose(f.burst ? 'burst' : 'death', clamp(e.age / 2.4));
  if (e.hurt > 0 && (f.state === 'idle' || f.state === 'walk' || f.state === 'listen')) {
    const time = hurt.duration - e.hurt;
    return pose('hurt', indexAt(hurt, time) / (hurt.count - 1), clamp(time / hurt.duration));
  }
  // While the pilot is uphill the room keeps ticking, but the gallery turn
  // only starts once the pilot rounds the bend or fires early.
  if (f.state === 'idle' || (f.state === 'listen' && f.ready === 39))
    return pose('idle', indexAt(idle, f.tick / 60) / idle.count);
  if (f.state === 'listen' || f.state === 'recover') {
    const anim = f.state === 'listen' ? turn : recover;
    const time = (f.state === 'listen' && f.ready !== undefined ? 39 - f.ready : f.tick) / 60;
    return pose(f.state, indexAt(anim, time) / (anim.count - 1), clamp(time / anim.duration));
  }
  if (f.state === 'walk') {
    const step = indexAt(stride, f.tick / 60);
    return pose('walk', (f.backing ? (stride.count - step) % stride.count : step) / stride.count);
  }
  // The original charge, recoil, shift, stun and falls already run at their native cadence.
  return pose(f.state, clamp(f.tick / ticks[f.state]));
}

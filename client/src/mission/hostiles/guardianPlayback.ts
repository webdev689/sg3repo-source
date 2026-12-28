// The room selects a damage-socket sample on the authored clip. The visible
// contact also needs the *unwarped* clock: Charge and Pincers can spend
// several simulation ticks on that sample before the lock actually expires.
import type { Host } from '../run.ts';
import type { Anatomy } from './guardianPose.ts';
import { bulwarkTime, clamp, cos, sin } from '../scene/shared.ts';

type Clock = Pick<Host, 'form' | 'status' | 'dealt' | 'age' | 'bearing' | 'travel' | 'stride' | 'mask' | 'volley'>;

function sickle(e: Clock) {
  const v = e.volley;
  if (e.form !== 'ravager' || v?.phase !== 1) return 0;
  if (e.mask === 1) return 1;
  if (e.mask === 2) return -1;
  // Project the locked hook onto the shoulder axis. Clipping can omit the
  // short backward segment, in which case the forward elbow has opposite sign.
  const yaw = e.bearing ?? 0;
  for (const [a, b] of v.tracks ?? []) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const across = dx * cos(yaw) - dz * sin(yaw),
      forward = dx * sin(yaw) + dz * cos(yaw);
    if (Math.abs(across) < 1e-6) continue;
    return Math.sign(across) * (forward > 0 ? -1 : 1);
  }
  return -1;
}

export function playback(e: Clock, track: { action: string; frame: number; time: number }) {
  // guard_slam emits a zero-age walk for a single tick even if the room
  // never accepts a step. Start at the attack recovery stance instead.
  if (track.action === 'walk' && e.dealt && e.age === 0)
    return { action: 'idle', strideTime: undefined, frame: 0, time: 0, travel: 0, lead: 0, rush: 0 };
  const { action } = track;
  let { frame, time } = track;
  // A flinch or roar can play while the room keeps closing the distance.
  const strideTime =
    e.status === 'walk' && e.stride !== undefined && (action === 'rage' || action === 'hit')
      ? (e.stride / 2) % 1
      : undefined;
  const travel = action === 'walk' || strideTime !== undefined ? Math.round((e.travel ?? 0) * 64) / 64 : 0;
  const lead = action === 'attack' || action === 'windup' ? sickle(e) : 0;
  let rush = 0;
  if (action === 'attack') {
    const { contact } = bulwarkTime;
    const landed = e.dealt ?? e.age >= contact;
    // A first 20 Hz sample after contact can already be on cel ten.
    // Hold the landing for one full exposure, even after a fractional lock.
    if (!landed) frame = Math.min(8, frame);
    else if (e.age < contact + 1 / 20 - 1e-9) frame = 9;
    else frame = Math.max(9, frame);
    time = frame / 24;
    if (e.volley?.phase === 4) rush = landed ? 1 : clamp(e.age / contact);
  }
  // Between atlas samples the feet still have to cancel the distance the
  // room traveled. Keep the original sites even when the limb phase differs.
  if (action === 'walk' && e.stride !== undefined) time = (e.stride / 2) % 1;
  return { action, frame, time, travel, lead, rush, strideTime };
}

export function guardianFlash(e: Pick<Host, 'hp' | 'hurt' | 'age'>, steady: boolean) {
  // At death the room freezes hurt and advances only the fall clock.
  return steady ? 0 : clamp((e.hurt - (e.hp <= 0 ? e.age : 0)) * 6);
}

// Expedition tells ride the existing joints. The room still owns every weak
// point, footfall and landing frame. Each preparatory movement releases fully
// before the attack clip starts, even after an interrupted warning.
export function anticipate(e: Pick<Host, 'pursuit' | 'bearing' | 'graft' | 'x' | 'z' | 'volley'>, m: Anatomy) {
  if (!e.pursuit || m.dead) return;
  if (m.walk && m.form === 'ravager' && e.pursuit === 'stalk') {
    // Hunt low, elbow first. Keep the tips carrying weight on their tracks.
    const low = 0.77 + 0.23 * cos(2 * m.cycle);
    m.head[1] -= 6.2 * low;
    m.head[2] += 3.1 * low;
    for (const arm of m.arms) {
      arm.elbow[0] += arm.s * low * 2.8;
      arm.elbow[1] -= 5.8 * low;
      arm.wrist[2] += 4.5 * arm.footfall * low;
    }
    return;
  }
  if (m.action !== 'windup' || m.t <= 0 || m.t >= 1) return;
  const gather = sin(Math.PI * m.t) ** 2;
  const yaw = e.bearing ?? 0;
  const old = e.graft;
  const linked = old && e.volley?.tracks.some(([, b]) => b.x === old.x && b.z === old.z);
  const side = linked && old ? Math.sign((old.x - e.x) * cos(yaw) - (old.z - e.z) * sin(yaw)) : 0;
  if (m.form === 'tyrant') {
    // Raise the jaw in two beats, echoed by the escorts' new crests.
    m.jaw = clamp(m.jaw + 0.24 * gather);
    m.head[1] += (5.3 + 2 * sin(m.t * 4 * Math.PI)) * gather;
  } else if (m.form === 'amalgamation') {
    m.head[0] += 5.2 * side * gather;
    m.head[1] -= 4.1 * gather;
  } else if (m.form === 'bulwark') m.head[1] -= 5.4 * gather;
  else m.head[2] += 4.3 * gather;
  for (const arm of m.arms) {
    const s = arm.s;
    const load = gather * (m.damage(s) ? 0.24 : 1);
    const released = arm.opening * load;
    switch (m.form) {
      case 'tyrant':
        arm.elbow[0] += s * 7.8 * load;
        arm.wrist[1] += 9.2 * released;
        arm.twist += s * 0.24 * released;
        break;
      case 'amalgamation': {
        // The side facing the last live graft reels in first.
        const pull = side * s * 0.55 + sin(m.t * 2 * Math.PI + s * 1.18);
        arm.elbow[2] -= 7.3 * load * pull;
        arm.wrist[0] -= s * 6.1 * released * pull;
        arm.twist += 0.27 * pull * released;
        break;
      }
      case 'bulwark':
        arm.elbow[0] -= s * 5.5 * load;
        arm.elbow[1] += 5.4 * load;
        arm.wrist[2] -= 7.6 * released;
        break;
      case 'ravager':
        arm.elbow[2] -= 8.1 * load;
        arm.wrist[0] += s * 6.8 * released;
        arm.twist += s * 0.39 * released;
        break;
    }
  }
}

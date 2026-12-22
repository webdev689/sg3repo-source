// Use the authored exposure at the room's shot age. Hands and receiver already contain
// recoilPx. Only the world takes sceneOffset and the firing impulse from the range.
import { equip } from './firearmMotion.ts';
import { handguns } from './handgunKick.ts';
import { guns, type WeaponState } from './guns.ts';
import type { Particle, Trace } from '../run.ts';
import { cycle, frame, ports } from './pose.ts';

type Shot = Pick<WeaponState, 'armory' | 'gun' | 'age' | 'action' | 'ammo' | 'aim' | 'steady'>;

export function shotClock(s: Shot) {
  const gun = guns[s.gun!];
  if (s.action !== 'fire' || !gun) return;
  const age = s.age ?? 0;
  if (age < 0 || age >= gun.interval) return;
  const clip = gun.clips[s.aim > 0.5 ? 'AimFire' : 'Fire'];
  if (!clip) return;
  const t = cycle(s, age);
  const cel = frame(clip, t);
  // Select only the latest fired barrel from a multi-shot sequence.
  const fire = clip.events?.findLast((e) => e.id === 'fire' && e.frame <= cel);
  if (!fire) return;
  return { elapsed: Math.max(0, t - fire.atMs / 1000), offset: clip.sceneOffset?.[cel], cel };
}

export type Pulse = Trace & { start: number; seed: number; yaw: number; distance: number };
/** The first-person R5 sheets skip their blank ignition frame, including
 * on the original starter guns. Other views keep their authored delay. */
export function ignition(shot: Pulse, firstPerson: boolean) {
  return firstPerson && shot.kind !== 'Gatling' ? shot.born : shot.start;
}

const history = new WeakMap<Particle[], Pulse[]>();
const empty: readonly Pulse[] = [];
export const shotsFor = (fx: Particle[]) => history.get(fx) ?? empty;

/** Keep the room's last three seconds of confirmed shots with its effect buffer.
 * Multipass rendering and a paused clock cannot stack the same kick twice. */
export function noteShot(
  previous: Particle[],
  next: Particle[],
  s: {
    t: number;
    armory?: WeaponState['armory'];
    trace: Trace | null;
    p: { x: number; y: number; z: number; yaw: number };
  },
  clear: boolean,
) {
  const a = s.trace;
  if (!a || s.t < a.born) {
    history.delete(next);
    return;
  }
  let shots = !clear && history.get(previous);
  if (!shots || (shots.at(-1)?.born ?? -1) > a.born) shots = [];
  while (shots.length && s.t - shots[0]!.start > 3.1) shots.shift();
  if (shots.at(-1)?.born !== a.born && s.t - a.born < 0.25) {
    const p = s.p;
    // The selected R5 action skips its blank pre-ignition frame in clock().
    const start = a.born + (equip(a.kind, s.armory) ? 0 : ports[a.kind]!.lead);
    shots.push({
      ...a,
      start,
      seed: Math.round(a.born * 60),
      yaw: p.yaw,
      distance: Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z),
    });
    if (shots.length > 24) shots.shift();
  }
  history.set(next, shots);
}

// The sum of closed-form spring impulses is independent
// of presentation rate, including a burst which crossed a skipped frame.
const degree = Math.PI / 180;
function stray(seed: number, frame: number, axis: number) {
  let mixed = 0x9e3779b9;
  for (const part of [seed, frame, axis]) mixed = Math.imul(mixed ^ part, 0x85ebca6b) ^ (mixed >>> 13);
  return (((mixed >>> 0) % 2001) - 1000) / 1000;
}

export function kickOf(shots: readonly Pulse[], time: number, aim: number, firstPerson = false) {
  let pitch = 0,
    yaw = 0,
    bloom = 0;
  for (let j = shots.length - 1; j >= 0; j--) {
    const shot = shots[j]!;
    const age = time - ignition(shot, firstPerson);
    if (age < 0) continue;
    if (age > 0.8) break;
    const phase = age * 25,
      spring = 1.5 * degree * phase * Math.exp(1 - phase);
    const lean = (8 + 5 * stray(shot.seed, 0, 0)) * degree;
    const shake = 0.3 * degree * Math.max(0, 1 - age / 0.08) ** 2;
    const frame = Math.floor(age * 60);
    pitch += spring * Math.cos(lean) + shake * stray(shot.seed, frame, 1);
    yaw += spring * Math.sin(lean) + shake * stray(shot.seed, frame, 2);
    bloom += 3 * Math.exp(-age / 0.12);
  }
  const share = aim > 0.5 ? 0.6 : 1;
  return { pitch: pitch * share, yaw: yaw * share, bloom: Math.min(9, bloom) };
}

// Single-shot camera transfer, unchanged from the Foundry range.
const EYE = 0.85;

/** The spring turns the eye. The authored offset moves scenery beneath it
 * in native 192 by 108 texels, independent of field of view. */
export function impulse(s: Shot, fov: number, shots: readonly Pulse[], time: number) {
  if (s.steady) return { pitch: 0, yaw: 0 };
  const at = equip(s.gun, s.armory) ? undefined : shotClock(s);
  const [x, y] = at?.offset ?? [0, 0];
  const pixel = Math.tan(fov * 0.5) / 54;
  const kick = kickOf(shots, time, s.aim);
  return { pitch: EYE * (kick.pitch - Math.atan(y * pixel)), yaw: EYE * (kick.yaw - Math.atan(x * pixel)) };
}

type ViewShot = Pick<Shot, 'aim' | 'steady' | 'armory'> & { gun?: Shot['gun'] };

/** The fitted rifles (auto and burst), both machine guns and the orbital rotary
 * feed one continuous lift. Legacy Dorset auto uses its original feed label. */
export function sustained(s: ViewShot) {
  const kit = equip(s.gun ?? null, s.armory);
  return kit ? kit.variant <= 3 : s.gun === 'Gatling' || guns[s.gun!]?.fx === 'auto';
}

// Use the room's time, so a pause, a slow frame or a second render pass cannot
// charge the spring. A soft ceiling turns overlapping impulses into a hold.
// The R5 cels still carry each individual report and the gun's lateral travel.
function burstLift(s: ViewShot, shots: readonly Pulse[], time: number) {
  let pressure = 0;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i]!;
    const age = time - ignition(shot, true);
    if (age < 0) continue;
    if (age > 0.46 || shot.kind !== s.gun) break;
    const phase = age / 0.056;
    pressure += phase * Math.exp(1 - phase);
  }
  const limit = s.gun === 'Gatling' ? 2 : 3;
  return limit * (1 - 0.38 * s.aim) * Math.tanh(1.35 * pressure);
}

/** Keep the same whole logical pixels for the range and the game. */
export function recoilPixels(s: ViewShot, shots: readonly Pulse[], time: number, shake = 1) {
  if (s.steady || shake === 0) return { x: 0, y: 0 };
  if (sustained(s)) return { x: 0, y: Math.round(shake * burstLift(s, shots, time)) };
  const kick = kickOf(shots, time, s.aim, true);
  return { x: Math.round(380 * shake * (EYE * kick.yaw)), y: Math.round(380 * shake * (EYE * kick.pitch)) };
}

/** Turn the lens so the original centre ray lands at the film offset.
 * Yaw moves scenery the opposite way and depends on the look's elevation.
 * Inverting both axes keeps a magnified sight from multiplying the kick. */
export function recoilLens(pitch: number, fov: number, offset: { x: number; y: number }) {
  if (!offset.x && !offset.y) return { yaw: 0, pitch };
  const perPixel = Math.tan(fov / 2) / 216;
  const x = offset.x * perPixel,
    y = offset.y * perPixel;
  // Pitch limits normally keep the ray away from the poles. Near a pole,
  // clamp the offset to what a yaw rotation can physically reach.
  const horizontal = Math.max(Math.cos(pitch), 1e-8);
  const sine = -x / (Math.hypot(1, x, y) * horizontal);
  const yaw = Math.asin(Math.max(-1, Math.min(1, sine)));
  return { yaw, pitch: Math.atan2(Math.sin(pitch), horizontal * Math.cos(yaw)) + Math.atan(y) };
}

/** The overlay is rasterised at two physical pixels per logical pixel. Fit iron
 * sights to the centre of every aspect ratio with whole raster texels. Never
 * translate the hand, muzzle or reservoir separately. */
export function ironView(aim: boolean, h: number, gun: string | null, armory?: WeaponState['armory']) {
  if (!aim || guns[gun!]?.type !== 'rifle') return { scale: 1, y: h - 432 };
  const arm = equip(gun, armory);
  const mark = arm ? (handguns[arm.weapon]?.mark ?? 54) : 54;
  // The four pistol sights sit lower on their original cels. Align their
  // mark to the eye, while still covering the player-side edge of the view.
  const unit = Math.ceil(h / (108 - mark)) / 2;
  return { scale: unit / 4, y: Math.round(h / 2) - mark * unit };
}

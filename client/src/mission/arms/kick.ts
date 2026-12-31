// The room controls the bore. Remember its impulse with each discharge, including
// through skipped frames, for the brief camera vibration and reticle bloom.
import { equip } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';
import type { Particle, Trace } from '../run.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import { cycle, frame } from './pose.ts';
import { sightRow } from './sightMotion.ts';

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

type Issue = Pick<NonNullable<WeaponState['armory']>, 'foundry' | 'weapon' | 'variant' | 'secondaryActive'>;
export type Pulse = Trace & { seed: number; yaw: number; distance: number; power?: number; issue?: Issue };

/** Two issued weapons may be identical, even down to their foundry, model and cadence. */
export function firedBy(shot: Pulse, gun: string | null, armory?: Issue) {
  if (shot.kind !== gun) return false;
  const issued = shot.issue;
  return issued
    ? armory?.foundry === gun &&
        issued.variant === armory.variant &&
        !!issued.secondaryActive === !!armory.secondaryActive
    : true;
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
    trace: Trace | null;
    p: { x: number; y: number; z: number; yaw: number };
    kick?: { power: number; shotYaw: number };
    armory?: Issue;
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
  while (shots.length && s.t - shots[0]!.born > 3.1) shots.shift();
  if (shots.at(-1)?.born !== a.born && s.t - a.born < 0.25) {
    const p = s.p;
    const kit = s.armory;
    // A round can strike after a weapon change. Retain its model without holding its entire state.
    shots.push({
      ...a,
      ...(kit &&
        kit.foundry === a.kind && {
          issue: {
            foundry: kit.foundry,
            weapon: kit.weapon,
            variant: kit.variant,
            secondaryActive: !!kit.secondaryActive,
          },
        }),
      seed: Math.round(a.born * 60),
      yaw: s.kick?.shotYaw ?? p.yaw,
      ...(s.kick && { power: s.kick.power }),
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

export function kickOf(
  shots: readonly Pulse[],
  time: number,
  aim: number,
  source?: { gun: Shot['gun']; armory?: Issue },
) {
  let pitch = 0,
    yaw = 0,
    bloom = 0;
  for (let j = shots.length - 1; j >= 0; j--) {
    const shot = shots[j]!;
    const age = time - shot.born;
    if (age < 0) continue;
    if (age > 0.8) break;
    if (source && !firedBy(shot, source.gun, source.armory)) continue;
    bloom += 3 * (shot.power ?? 1) * Math.exp(-age / 0.12);
    // Only old recordings need the range's simulated angular spring.
    if (shot.power !== undefined) continue;
    const phase = age * 25,
      spring = 1.5 * degree * phase * Math.exp(1 - phase);
    const lean = (8 + 5 * stray(shot.seed, 0, 0)) * degree;
    const shake = 0.3 * degree * Math.max(0, 1 - age / 0.08) ** 2;
    const frame = Math.floor(age * 60);
    pitch += spring * Math.cos(lean) + shake * stray(shot.seed, frame, 1);
    yaw += spring * Math.sin(lean) + shake * stray(shot.seed, frame, 2);
  }
  const share = aim > 0.5 ? 0.6 : 1;
  return { pitch: pitch * share, yaw: yaw * share, bloom: Math.min(9, bloom) };
}

// Single-shot camera transfer, unchanged from the Foundry range.
const EYE = 0.85;

type ViewShot = Pick<Shot, 'aim' | 'steady' | 'armory'> & { gun?: Shot['gun'] };

/** The fitted rifles (auto and burst), both machine guns and the orbital rotary
 * feed one continuous lift. Legacy Dorset auto uses its original feed label. */
export function sustained(s: ViewShot) {
  const kit = equip(s.gun ?? null, s.armory);
  return kit ? kit.variant <= 3 || kit.archetype === 'burst' : s.gun === 'Gatling' || guns[s.gun!]?.fx === 'auto';
}

// Use the room's time, so a pause, a slow frame or a second render pass cannot
// charge the spring. A soft ceiling turns overlapping impulses into a hold.
// The R5 cels still carry each individual report and the gun's lateral travel.
function burstLift(s: ViewShot, shots: readonly Pulse[], time: number) {
  let pressure = 0;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i]!;
    const age = time - shot.born;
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
  const last = shots.at(-1);
  if (last && !firedBy(last, s.gun ?? null, s.armory)) return { x: 0, y: 0 };
  if (last?.power !== undefined) {
    // The room already raised the aim and applied the grip. A brief hip jolt
    // clears before the next shot, leaving the sight on the exact firing ray.
    const age = time - last.born;
    if (s.aim > 0.5 || age < 0 || age >= 0.05) return { x: 0, y: 0 };
    return { x: 0, y: Math.round(shake * Math.min(3, 2 * last.power) * (1 - age / 0.05)) };
  }
  shake *= 1 - (equip(s.gun ?? null, s.armory)?.tuning?.recoil ?? 0) / 100;
  if (sustained(s)) return { x: 0, y: Math.round(shake * burstLift(s, shots, time)) };
  const kick = kickOf(shots, time, s.aim);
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
  // An ordnance weapon stands by the middle of the view, from the hip as well, so that its barrel's line and the
  // ladder's marks run to the reticle on every shape of screen.
  if (!isHeavy(gun) && (!aim || guns[gun!]?.type !== 'rifle')) return { scale: 1, y: h - 432 };
  // Align the sight to the eye, while still covering the player-side edge of the view.
  const mark = sightRow((equip(gun, armory)?.variant ?? 0) >= 8);
  const unit = Math.ceil(h / (108 - mark)) / 2;
  return { scale: unit / 4, y: Math.round(h / 2) - mark * unit };
}

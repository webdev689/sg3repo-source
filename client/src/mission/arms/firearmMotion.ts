// Where the gun in the hand stands and which of its cels shows, on the room's clocks.
import { finishStep } from '../../platform/weaponMotion.ts';
import type { Clip, Firearm, Point as Shift } from './firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import type { WeaponState } from './guns.ts';
import { guns } from './guns.ts';
import { reloadTime } from './reload.ts';
import { usesJumpGrip } from './jump.ts';
import { lookOf } from './shotProjection.ts';
import { sightMotion, sightRow } from './sightMotion.ts';

type Point = [number, number];
// The hip motion every gun had before the armory, which the owner kept for all of them: each old Idle, Walk and
// Sprint cel was the resting cel shifted by these pixels of the 192 × 108 cel, the same for all four old guns.
type Step = Clip & { pos: Point[] };
const idle: Step = {
  ms: [360, 290, 320, 350, 330, 300],
  total: 1950,
  pos: [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ],
};
const walk: Step = {
  ms: Array<number>(8).fill(110),
  total: 880,
  pos: [
    [0, 0],
    [3, -2],
    [4, 1],
    [2, 2],
    [0, 0],
    [-3, -2],
    [-4, 1],
    [-2, 2],
  ],
};
const sprint: Step = {
  ms: Array<number>(8).fill(80),
  total: 640,
  pos: [
    [0, 18],
    [3, 15],
    [5, 18],
    [3, 21],
    [0, 18],
    [-3, 15],
    [-5, 18],
    [-3, 21],
  ],
};
export function frame(c: Clip, t: number) {
  for (let i = 0; i < c.ms.length - 1; i++) {
    if (t < c.ms[i]!) return i;
    t -= c.ms[i]!;
  }
  return c.ms.length - 1;
}

/** The hands' shift as the old clips timed it: one walk or sprint cycle per step, idle from the start of the rest. */
export function gait(s: WeaponState, idleAge = s.action === 'idle' ? (s.age ?? 0) : 0): Point {
  if (s.steady || usesJumpGrip(s)) return [0, 0];
  if ((s.walk ?? 0) > 0.05) {
    const step = s.sprint ? sprint : walk;
    const t = Number.isFinite(s.stepPhase) ? ((s.stepPhase! % 1) + 1) % 1 : ((s.time ?? 0) * 1000) / step.total;
    return step.pos[frame(step, (t % 1) * step.total)]!;
  }
  return idle.pos[frame(idle, (Math.max(0, idleAge) * 1000) % idle.total)]!;
}

const durationOf = (c: Clip, interval: number) => Math.min(c.total, interval > 0 ? Math.max(56, interval) : c.total);

// A short first exposure remains visible through rapid bursts at 30 Hz.
export function clock(c: Clip, shot: number, interval: number) {
  const duration = durationOf(c, interval);
  const active = shot >= 0 && shot < duration;
  const first = c.ms[0]!,
    hold = Math.min(duration * 0.25, 32, first);
  const phase =
    duration === c.total ? shot : shot < hold ? 0 : first + ((c.total - first) * (shot - hold)) / (duration - hold);
  return { active, phase };
}

export function equip(gun: string | null, s?: ArmoryState) {
  return s && gun === s.foundry ? s : undefined;
}

/** The hand and the lens must agree on the tick a throw, call or reload owns the view. */
export const canSight = (action: string, blade: boolean) => !blade && (action === 'fire' || action === 'idle');

/** The stock comes back toward the eye in the first two frames and
 * seats before the next round. Use the same class weights as the muzzle. */
export function setback(
  v: Firearm,
  gun: ArmoryState | { shot: number; interval: number },
  power: number,
  aim: boolean,
) {
  const ms = gun.shot * 1000;
  const duration = Math.min(160, durationOf(v, gun.interval * 1000));
  if (ms < 0 || ms >= duration) return 1;
  const peak = Math.min(18, duration / 4);
  const pulse = ms < peak ? 0.6 + (0.4 * ms) / peak : ((duration - ms) / (duration - peak)) ** 2;
  const force = ('foundry' in gun ? lookOf(gun.foundry, gun).punch : 1) * power;
  return 1 + Math.min(0.15, force * (aim ? 0.048 : 0.065)) * pulse;
}

export function firing(s: WeaponState, v: Firearm) {
  const gun = guns[s.gun!]!;
  const arm = equip(s.gun, s.armory);
  const age = s.age ?? 0,
    reload = arm?.reload ?? gun.reload;
  const loading = s.action === 'reload' && age < reload;
  const aim = s.aim > 0.5 && canSight(s.action, !!s.blade);
  const shot = arm?.shot ?? (s.action === 'fire' ? age : -1);
  const { active, phase } = clock(v, shot * 1000, (arm?.interval ?? gun.interval) * 1000);
  const moving = active && !loading;
  // The room restarts its action clock on the first 60 Hz tick after the
  // firing interval. Keep the range's shot clock through that transition,
  // without inheriting an earlier shot after reload, traversal or a swap.
  const settled =
    arm &&
    shot >= arm.interval &&
    (s.action === 'fire' || (s.action === 'idle' && Math.abs(shot - age - arm.interval) <= 1 / 60 + 1e-6));
  const tick = frame(v, phase);
  const steady = !!s.steady;
  const side = ((arm?.variant ?? 0) & 1) as 0 | 1;
  const kick = v.kick[side][aim ? 1 : 0][tick]!;
  // A handgun's exposures already hold its turn.
  const shift: Shift = moving
    ? steady || v.turns
      ? [0, 0]
      : kick
    : aim
      ? [0, 0]
      : gait(s, settled ? shot : undefined);
  const load = v.reload[side];
  const rounds = arm?.rounds ?? s.ammo ?? arm?.mag ?? gun.mag;
  return {
    aim,
    setback:
      moving && !steady && s.power !== undefined && canSight(s.action, !!s.blade)
        ? setback(v, arm ?? { shot, interval: gun.interval }, s.power, aim)
        : undefined,
    moving,
    steady,
    tick,
    shift,
    /** How far the muzzle stands from where it rests. */
    thrown: moving && !steady ? kick : shift,
    frame: side,
    finish: arm?.skin,
    step: finishStep(s.time ?? 0, steady),
    reloadCel: loading ? frame(load, load.total * (reloadTime(age, reload) / reload)) : -1,
    rounds,
    fill: rounds / (arm?.mag ?? gun.mag),
  };
}
export type Firing = ReturnType<typeof firing>;

/** One transform for receiver, hands, glass, flash and tracer. At the hip
 * brace against the shoulder. In ADS bring the moving sight back to the
 * room's bore, preserving the wrist's authored turn on every exposure. */
export function receiverPose(f: Firing, v: Firearm) {
  if (f.setback === undefined) return;
  if (!f.aim) return { scale: f.setback, x: 96 * (1 - f.setback), y: 108 * (1 - f.setback) };
  const sight = sightMotion(v, f);
  const row = sightRow(v.turns);
  // The pistol briefly dips below its rest. Keep the last row off screen.
  const scale = Math.max(f.setback, (108 - row) / (108 - sight.y));
  return { scale, x: 96 - sight.x * scale, y: row - sight.y * scale };
}

/** The end of the barrel on the cel. Down a sight that hides it, the lower edge of the glass a shot comes up from. */
export function firearmPort(f: Firing, view: Firearm): Shift {
  const [x, y] = view.port[f.aim ? 1 : 0];
  const px = x + f.thrown[0],
    py = y + f.thrown[1];
  const pose = receiverPose(f, view);
  return pose ? [px * pose.scale + pose.x, py * pose.scale + pose.y] : [px, py];
}

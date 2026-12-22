// Timings and registration from Stargrim Armory v13 R5. Every point on a
// handgun, including the muzzle effect, travels with the palms.
import type { Clip, Firearm } from './firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import type { WeaponState } from './guns.ts';
import { guns } from './guns.ts';
import { aimedPort, longwatch } from './sightFlash.ts';
import { handguns } from './handgunKick.ts';
import { reloadTime } from './reload.ts';
import { usesJumpGrip } from './jump.ts';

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

// A short first exposure remains visible through rapid bursts at 30 Hz.
export function clock(start: number, c: Clip, shot: number, interval: number) {
  const exposed = c.total - start;
  const duration = Math.min(exposed, interval > 0 ? Math.max(56, interval) : exposed);
  const active = shot >= 0 && shot < duration;
  const first = c.ms[start ? 1 : 0]!,
    hold = Math.min(duration * 0.25, 32, first);
  const phase =
    start +
    (duration === exposed ? shot : shot < hold ? 0 : first + ((exposed - first) * (shot - hold)) / (duration - hold));
  return { active, phase };
}

export function equip(gun: string | null, s?: ArmoryState) {
  return s && gun === s.foundry ? s : undefined;
}

export function firing(s: WeaponState, v: Firearm) {
  const gun = guns[s.gun!]!;
  const arm = equip(s.gun, s.armory);
  const age = s.age ?? 0,
    reload = arm?.reload ?? gun.reload;
  const loading = s.action === 'reload' && age < reload;
  const aim = s.aim > 0.5 && !s.blade && (s.action === 'fire' || s.action === 'idle');
  const shot = arm?.shot ?? (s.action === 'fire' ? age : -1);
  const { active, phase } = clock(v.start, aim ? v.aim : v.fire, shot * 1000, (arm?.interval ?? gun.interval) * 1000);
  const weapon = arm?.weapon ?? gun.name;
  const shape = handguns[weapon];
  const moving = active && !loading;
  // The room restarts its action clock on the first 60 Hz tick after the
  // firing interval. Keep the range's shot clock through that transition,
  // without inheriting an earlier shot after reload, traversal or a swap.
  const settled =
    arm &&
    shot >= arm.interval &&
    (s.action === 'fire' || (s.action === 'idle' && Math.abs(shot - age - arm.interval) <= 1 / 60 + 1e-6));
  const [dx, dy] = moving ? [0, 0] : gait(s, settled ? shot : undefined);
  const tick = frame(aim ? v.aim : v.fire, phase);
  const pose = moving && shape ? (aim ? shape.aim : shape.ready)[tick] : undefined;
  const capacity = arm?.mag ?? gun.mag;
  const rounds = arm?.rounds ?? s.ammo ?? capacity;
  const fresh = arm?.loadedRounds ?? capacity;
  return {
    weapon,
    sight: arm?.sight ?? 0,
    aim,
    moving,
    phase,
    dx,
    dy,
    tick,
    reload: loading ? Math.max(0, age / reload) : -1,
    reloadCel: loading ? frame(v.reload, v.reload.total * (reloadTime(age, reload) / reload)) : -1,
    rounds,
    fresh,
    capacity,
    fill: rounds / capacity,
    refill: fresh / capacity,
    baked: pose?.baked ?? 0,
    arc: s.steady ? undefined : pose?.arc,
  };
}
export type Firing = ReturnType<typeof firing>;

export function handgunPort(f: Firing): Point | undefined {
  const gun = handguns[f.weapon];
  if (!gun) return;
  if (f.aim) return f.arc?.port ?? [96, gun.bore - f.baked];
  const [x, y] = f.arc?.port ?? gun.tip;
  return [x + f.dx, y + f.dy];
}

// Barrel registration in the 192 × 108 R5 cels. The projectile starts just
// inside the painted muzzle, behind the flash. Dorset bakes its translation
// directly into the body tiles, where the other foundries use frame offsets.
const barrels: Record<string, [number, number, number, Point[]?]> = {
  Claret: [110, 68, 59],
  Sanguine: [111, 70, 59],
  Rouge: [109, 68, 60],
  Insurgent: [112, 71, 59],
  Horizon: [110, 68, 57],
  Firmament: [108, 67, 57],
  Oracle: [105, 65, 56],
  Warden: [108, 68, 57],
  Furrow: [110, 68, 59],
  Thresher: [111, 67, 59],
  Solstice: [107, 65, 59],
  Sickle: [110, 68, 59],
  Sentry: [
    110,
    68,
    58,
    [
      [0, -1],
      [2, -3],
      [2, -2],
      [1, -2],
      [1, -1],
      [0, -1],
      [0, 0],
      [0, 1],
    ],
  ],
  Barrage: [
    111,
    70,
    58,
    [
      [0, -1],
      [1, -2],
      [1, -3],
      [1, -2],
      [1, -1],
      [1, -1],
      [0, -1],
      [0, 0],
      [0, 1],
    ],
  ],
  Longwatch: longwatch,
  Breacher: [
    110,
    68,
    58,
    [
      [0, -2],
      [1, -5],
      [1, -6],
      [1, -5],
      [1, -4],
      [1, -2],
      [0, -1],
      [1, 1],
    ],
  ],
};

export function firearmPort(f: Firing, view: Firearm): Point | undefined {
  const barrel = barrels[f.weapon];
  if (!barrel) return handgunPort(f);
  const [x, y, bore, baked] = barrel;
  if (f.aim) return aimedPort(f.weapon, f.sight, f.moving ? f.tick : -1, bore);
  const shift = f.moving ? (baked?.[f.tick] ?? view.fire.frames[f.tick]) : undefined;
  return [x + f.dx + (shift?.[0] ?? 0), y + f.dy + (shift?.[1] ?? 0)];
}

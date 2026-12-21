// Timings and registration from Stargrim Armory v13 R5. Every point on a
// handgun, including the muzzle effect, travels with the palms.
import type { Clip, Firearm } from './firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import type { WeaponState } from './guns.ts';
import { guns } from './guns.ts';

type Point = [number, number];
type Handgun = { tip: Point; bore: number; mark: number; lift: number };
export const handguns: Record<string, Handgun> = {
  Carmine: { tip: [110, 61], bore: 72, mark: 62, lift: 21 },
  Undertow: { tip: [108, 61], bore: 73, mark: 64, lift: 18 },
  Equinox: { tip: [106, 59], bore: 74, mark: 64, lift: 18 },
  Marshal: { tip: [108, 60], bore: 76, mark: 62, lift: 25 },
};

// HandgunSprites/Source/catalog.cjs and track.cjs, indexed by the fire cel.
// Keep the original travel but start at each R5 muzzle instead of (115, 62).
const recoil = [0.15, 0.66, 1, 0.95, 0.79, 0.56, 0.33, 0.13, -0.045, -0.061, -0.012, 0];
export const rear = { x: 141, y: 73 };
function readyArc(gun: Handgun, k: number) {
  const x = Math.round(3 * k),
    y = Math.round(-4 * k);
  const tipX = gun.tip[0] + Math.round(2 * k),
    tipY = gun.tip[1] + Math.round(-gun.lift * k + y * 0.56);
  if (!x && !y && tipX === gun.tip[0] && tipY === gun.tip[1]) return;
  // Map the rear-to-muzzle vector onto the two animated endpoints with
  // one rotation and uniform scale. Both palms and the flash stay joined.
  const u = gun.tip[0] - rear.x,
    v = gun.tip[1] - rear.y;
  const p = tipX - rear.x - x,
    q = tipY - rear.y - y;
  const lengthSq = u * u + v * v;
  return { x, y, a: (u * p + v * q) / lengthSq, b: (u * q - v * p) / lengthSq, tipX, tipY };
}
const idle = {
  ms: [360, 290, 320, 350, 330, 300],
  total: 1950,
  pos: [
    [0, 0],
    [0, 0],
    [0, 1],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
};
const stride = {
  ms: Array<number>(8).fill(110),
  total: 880,
  pos: [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, 2],
    [0, 1],
    [-1, 0],
    [-1, 1],
    [-1, 2],
  ],
};
export function frame(c: Clip, t: number) {
  for (let i = 0; i < c.ms.length - 1; i++) {
    if (t < c.ms[i]!) return i;
    t -= c.ms[i]!;
  }
  return c.ms.length - 1;
}

export function gait(walk: boolean, t: number) {
  const step = walk ? stride : idle;
  return step.pos[frame(step, Math.max(0, t * 1000) % step.total)]! as Point;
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
  const walk = (s.walk ?? 0) > 0.05 && !s.steady;
  const [dx, dy] = gait(walk, s.steady ? 0 : (s.time ?? 0));
  const weapon = arm?.weapon ?? gun.name;
  const shape = handguns[weapon];
  const moving = active && !loading;
  const tick = frame(aim ? v.aim : v.fire, phase);
  const k = shape && moving ? (recoil[tick] ?? 0) : 0;
  // R5 already lifts the aimed cel by two pixels and the Marshal's front
  // blade by another two. Apply just the remaining travel to the whole cel.
  const baked = aim ? Math.round(2 * k) * (weapon === 'Marshal' ? 2 : 1) : 0;
  const aimRise = aim && !s.steady ? Math.round(7 * k) : baked;
  const capacity = arm?.mag ?? gun.mag;
  const rounds = arm?.rounds ?? s.ammo ?? capacity;
  const fresh = arm?.loadedRounds ?? capacity;
  return {
    weapon,
    aim,
    moving,
    phase,
    dx,
    dy,
    tick,
    reload: loading ? Math.max(0, age / reload) : -1,
    rounds,
    fresh,
    capacity,
    fill: rounds / capacity,
    refill: fresh / capacity,
    aimRise,
    aimOffset: baked - aimRise,
    arc: shape && !aim && k && !s.steady ? readyArc(shape, k) : undefined,
  };
}
export type Firing = ReturnType<typeof firing>;

export function handgunPort(f: Firing): Point | undefined {
  const gun = handguns[f.weapon];
  if (!gun) return;
  if (f.aim) return [96, gun.bore - f.aimRise];
  return [(f.arc?.tipX ?? gun.tip[0]) + f.dx, (f.arc?.tipY ?? gun.tip[1]) + f.dy];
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
  Longwatch: [
    108,
    66,
    58,
    [
      [0, -1],
      [2, -5],
      [2, -7],
      [1, -5],
      [1, -3],
      [1, -2],
      [0, -1],
      [0, 1],
    ],
  ],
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
  if (f.aim) return [96, bore];
  const shift = f.moving ? (baked?.[f.tick] ?? view.fire.frames[f.tick]) : undefined;
  return [x + f.dx + (shift?.[0] ?? 0), y + f.dy + (shift?.[1] ?? 0)];
}

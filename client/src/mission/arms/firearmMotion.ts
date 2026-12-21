// Timings and registration from Stargrim Armory v13 R5. Every point on a
// handgun, including the muzzle effect, travels with the palms.
import type { Clip, Firearm } from './firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import type { WeaponState } from './guns.ts';
import { guns } from './guns.ts';

type Point = [number, number];
export const handguns: Record<string, { tip: Point; bore: number; mark: number }> = {
  Carmine: { tip: [110, 61], bore: 72, mark: 62 },
  Undertow: { tip: [108, 61], bore: 73, mark: 64 },
  Equinox: { tip: [106, 59], bore: 74, mark: 64 },
  Marshal: { tip: [108, 60], bore: 76, mark: 62 },
};
// Marshal R4, Source/Marshal/pitch.cjs. The original twelve exposures
// share the shot clock with the flash. Rotate the finished R5 sprite once,
// so adjacent parts never sample the wrist at different pixel positions.
// Ready angle (degrees), setback, rise and baked axial sight displacement.
const recoil = [
  [1.6, 0, 1, 0],
  [7, 1, 2, 1],
  [11.6, 1, 3, 2],
  [13, 1, 3, 2],
  [10.6, 1, 2, 2],
  [7.2, 1, 2, 1],
  [4.2, 0, 1, 1],
  [1.3, 0, 0, 0],
  [-0.8, 0, 0, 0],
  [-1.35, 0, 0, 0],
  [-0.4, 0, 0, 0],
  [0, 0, 0, 0],
] as const;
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
  const [degrees, back, rise] = recoil[tick] ?? recoil[11];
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
    arc:
      shape && !aim && moving && !s.steady && (degrees || back || rise)
        ? { x: back, y: -rise, angle: (degrees * Math.PI) / 180 }
        : undefined,
  };
}
export type Firing = ReturnType<typeof firing>;

export function handgunPort(f: Firing): Point | undefined {
  const gun = handguns[f.weapon];
  if (!gun) return;
  if (f.aim) {
    // The axial R5 cels already contain the original sight travel.
    const correction = f.moving ? recoil[f.tick]![3] : 0;
    return [96, gun.bore - correction];
  }
  const [x, y] = gun.tip;
  if (!f.arc) return [x + f.dx, y + f.dy];
  const r = f.arc.angle,
    c = Math.cos(r),
    s = Math.sin(r);
  const u = x - 141,
    w = y - 91;
  return [141 + f.dx + f.arc.x + u * c - w * s, 91 + f.dy + f.arc.y + u * s + w * c];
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

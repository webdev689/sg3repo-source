// What the hands show of the ordnance weapon carried, as the world has it: the fires that light it, where a grenade
// fired now would land, and how low each distance stands on its ladder.
import { ironView } from '../arms/kick.ts';
import type { HeavyHands } from '../arms/guns.ts';
import { basis, EYE_FOV, zoom } from '../render/geometry.ts';
import { aglow } from '../ordnance/lamps.ts';
import type { Run } from '../run.ts';
import type { Edges } from './screen.ts';
import { clamp, cos, hypot, min, sin } from './shared.ts';

/** How the rules throw a grenade: its speed, its fall, where its line meets the eye's, and how far below the eye it
 *  starts (`crates/mission/src/ordnance/lobber.rs`). */
const LOB = { speed: 29, gravity: 9.81, meet: 26, under: 0.045, ahead: 0.4 } as const;
const RUNGS = [10, 20, 30, 40] as const;
/** The row of the cel the eye looks along, and the rows the ladder's bead can ride. */
const ROW = 53.5;
const [TOP, FOOT] = [50, 86];
/** How near an enemy a grenade must land for the reticle to say so. */
const NEAR = 2.4;

/** How much lower than the eye's line a grenade is `far` metres out, as the slope it is seen at. */
function drop(far: number): number {
  const fallen = (LOB.gravity * ((far - LOB.ahead) / LOB.speed) ** 2) / 2;
  return (LOB.under * (1 - far / LOB.meet) + fallen) / far;
}
const lens = (fov: number) => 1 / Math.tan(fov / 2);

export function heavyHands(run: Run, screen: Pick<Edges, 'w' | 'h'>): HeavyHands | undefined {
  const { heavy, p, gun, ahead, fire, aim } = run;
  if (!heavy) return;
  const torch = gun === 'Flamethrower';
  const press = heavy.press ?? 0;
  let lit = torch ? press * 0.85 + ((fire?.alight ?? 0) > 0 ? 0.4 : 0) : 0;
  for (const [x, y, z, bright] of aglow.near) {
    const far = hypot(x - p.x, y - p.y + 0.21, z - p.z);
    lit += torch
      ? ((bright * 0.55) / (1 + (far / 2.2) ** 2)) * (press > 0.05 ? 0.2 : 0.7)
      : ((bright * 1.1) / (1 + (far / 6) ** 2)) * 0.55;
  }
  const hands: HeavyHands = {
    ...heavy,
    lit: min(torch ? 1 : 1.2, lit),
    lean: clamp((p.vx * cos(p.yaw) + p.vz * sin(p.yaw)) / 5, -1, 1),
  };
  if (gun !== 'Lobber') return hands;
  // Half the view, in the pixels of the cel while it is aimed, and in the display's own at the hip.
  const high = screen.h * zoom(screen.w, screen.h)[1];
  const cel = high / (8 * ironView(true, screen.h, gun).scale);
  const sighted = lens(EYE_FOV - 0.35) * cel;
  hands.ticks = RUNGS.slice(0, 3).map((far) => (drop(far) * lens(EYE_FOV) * high) / 2);
  const rungs = RUNGS.map((far) => ({ far, y: ROW + drop(far) * sighted }));
  if (!ahead) {
    hands.sight = { far: Infinity, armed: false, mark: FOOT, rungs };
    return hands;
  }
  const { U, F } = basis({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, fov: EYE_FOV - 0.35 * aim });
  const to = [ahead.x - p.x, ahead.y - p.y, ahead.z - p.z] as const;
  const along = (way: readonly number[]) => to[0] * way[0]! + to[1] * way[1]! + to[2] * way[2]!;
  const low = (-along(U) / Math.max(0.5, along(F))) * sighted;
  hands.sight = {
    far: hypot(to[0], to[2]),
    armed: ahead.armed || !!heavy.bounce,
    mark: clamp(ROW + low, TOP, FOOT),
    rungs,
  };
  hands.reach = run.host.some(
    ({ hp, x, z, lift = 0 }) => hp > 0 && hypot(x - ahead.x, lift + 0.8 - ahead.y, z - ahead.z) < NEAR,
  );
  return hands;
}

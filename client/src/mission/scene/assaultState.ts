// All state markers live on their owner. The spectator can see the grown plates
// and damaged joints, but never receives another soldier's escape prompt.
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { crystal, out, up } from './assaultMatter.ts';
import { clearance, right, along } from './ribbon.ts';
import { clamp, pi, sin } from './shared.ts';

export function restrainedBy(enemies: readonly Host[], slot: number) {
  return enemies.find((e) => e.hp > 0 && e.t >= 0 && e.assault?.held && e.assault.victim === slot)?.assault;
}

export function showCondition(g: G, e: Host, t: number, steady: boolean) {
  if (e.hp <= 0 || e.t < 0 || e.appearance < 0.75) return;
  const p: Point = [e.x, e.lift ?? 0, e.z];
  const d = clearance(g, p);
  if (d < 0 || d > 46) return;
  const h = e.kind === 'skitter' ? 0.68 : e.kind === 'bulwark' ? 3.92 : 1.88;
  const side = right(g.cam.yaw);
  if (e.guardedUntil !== undefined && e.guardedUntil > t) {
    const grow = clamp((e.guardedUntil - t) * 6);
    for (const sign of [-1, 1]) {
      const plate = along(up(p, 0.47 * h), side, 0.23 * h * sign);
      crystal(
        g,
        plate,
        along(up(plate, 0.39 * h * grow), side, 0.07 * h * sign),
        0.088 * h * grow,
        '#9989ff',
        (sign * pi) / 3,
      );
      g.glow(...up(plate, 0.22 * h), 0.52 * h, '#a780ff', 0.33 * grow);
    }
  }
  if (e.ralliedUntil !== undefined && e.ralliedUntil > t) {
    const grow = clamp((e.ralliedUntil - t) * 7);
    for (let j = -1; j <= 1; j++) {
      const base = along(up(p, h * 0.83), side, j * h * 0.09);
      const peak = out(base, g.cam.yaw + (j * pi) / 2, 0.065, h * grow * (0.33 - 0.083 * Math.abs(j)));
      crystal(g, base, peak, 0.052 * h * grow, '#fb89ec', j);
    }
    g.glow(...up(p, h), 0.74, '#cb5cea', grow * (steady ? 0.32 : 0.35 + 0.13 * sin(t * 11)));
  }
  // Limb flags describe function, not a particular left/right amputation.
  // Keep the wound decals. A failing knee shortens stance in creature.ts.
  if (e.limbs && d < 16) {
    const arm = e.limbs & 1;
    const twinge = steady ? 0.19 : 0.22 + 0.1 * sin(t * 7 + e.id);
    const flare = (at: Point) => g.glow(...at, 0.27, '#ed6e39', twinge);
    if (arm) for (const s of [-1, 1]) flare(along(up(p, h * 0.57), side, 0.21 * h * s));
    if (e.limbs & 2) flare(up(p, 0.28 * h));
  }
}

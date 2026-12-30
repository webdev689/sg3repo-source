// The welding light on a hull where somebody runs a Repair Tool: the player, or another commander on their mission.
import { repairContact } from '../arms/repairTool.ts';
import type { G, Point } from '../render/g.ts';
import { g, prefs, run } from './frame.ts';
import { cos, sin } from './shared.ts';

/** How far ahead of the eyes the cutter works, metres. */
const REACH = 1.25;

export function sparks(g: G, at: Point, t: number, steady: boolean) {
  const flick = steady ? 0.7 : 0.55 + 0.45 * Math.abs(sin(t * 47) * sin(t * 31));
  g.glow(...at, 0.34, '#8fe8ff', 0.9 * flick);
  g.glow(...at, 0.1, '#ffffff', 1.7 * flick);
  if (steady) return;
  g.light(...at, '#8fdcff', 0.2 * flick, 3.4);
  for (let i = 0; i < 9; i++) {
    const u = (t * 2.7 + i / 9) % 1,
      a = i * 2.4 + Math.floor(t * 2.7 + i / 9) * 1.7;
    const p = (q: number): Point => [
      at[0] + cos(a) * 0.55 * q,
      at[1] + (0.42 + 0.3 * sin(a * 3)) * q - 1.9 * q * q,
      at[2] + sin(a) * 0.55 * q,
    ];
    g.rod(p(Math.max(0, u - 0.06)), p(u), 0.004, i % 2 ? '#ffcf74' : '#fff3cf', 3);
  }
}

export function drawRepairs() {
  const item = run.utility?.item;
  const own = run.utility?.held && item?.kind === 'repairTool' && repairContact(item);
  const others = run.squad?.mates.filter((mate) => mate.repairing) ?? [];
  for (const p of [...(own ? [run.p] : []), ...others.map((mate) => mate.p)])
    sparks(g, [p.x + sin(p.yaw) * REACH, p.y - 0.05 + p.pitch * REACH, p.z - cos(p.yaw) * REACH], run.t, prefs.steady);
}

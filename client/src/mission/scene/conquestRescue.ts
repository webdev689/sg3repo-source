// A walking casualty gets the helper's pace and a short extraction sling. Both
// uniforms, their wounds and the feet under them remain the two actual soldiers'.
import { sideInk } from '../../platform/postMark.ts';
import { hypot, sin } from '../field/kit.ts';
import { coal, shining, trim } from '../operations/siteKit.ts';
import type { G, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { aidCase } from './aidCase.ts';
import type { BattleView } from './conquestEffects.ts';
import { boots } from './level.ts';

export function evacuation(g: G, run: Run, see: BattleView, steady: boolean) {
  const state = run.conquest;
  if (!state?.theater?.rescues?.length) return;
  for (const link of state.theater.rescues) {
    const line: readonly Host[] = link.side === 'ours' ? state.friends : run.host;
    const front = line.find((e) => e.id === link.helper);
    const back = line.find((e) => e.id === link.patient);
    if (!front || !back || front.hp <= 0 || back.hp <= 0) continue;
    const y = boots(front);
    if (!see([front.x, y + 1, front.z], 3, 90)) continue;
    const dx = back.x - front.x,
      dz = back.z - front.z;
    const gap = hypot(dx, dz);
    if (gap < 0.2 || gap > 1.75) continue;
    const lower = boots(back);
    if (Math.abs(lower - y) > 0.72) continue;
    const swing = steady ? 0 : 0.025 * sin((front.rifle?.step ?? 0) * 5.67);
    const at = (t: number, h: number, w: number): Point => [
      front.x + dx * t + (w * dz) / gap,
      y + (lower - y) * t + h + swing,
      front.z + dz * t - (w * dx) / gap,
    ];
    // The twin handles cross the space between a load belt and the injured
    // soldier's chest. Only the buckles pick up the army's signal colour.
    for (const s of [-1, 1]) {
      const shoulder = at(1, 1.32, s * 0.16),
        grip = at(0.42, 1.06, s * 0.23),
        belt = at(0, 1.01, s * 0.19);
      g.rod(shoulder, grip, 0.026, trim, 4);
      g.rod(grip, belt, 0.033, coal, 5);
      g.rod(grip, at(0.46, 1.08, s * 0.22), 0.048, shining(parseInt(sideInk[link.side].slice(1), 16)), 5);
    }
    aidCase(g, ...at(0.12, 0.77, 0.28), 0.37);
  }
}

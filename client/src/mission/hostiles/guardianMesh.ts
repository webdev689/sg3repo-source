// The live and inspection views use the same rig and the same vertex layout.
import type { BossForm, GuardianStrain } from '../../rules/enemies.ts';
import type { Point } from '../render/g.ts';
import { body } from './guardianBody.ts';
import { mantleGrowth } from './guardianStrain.ts';
import { limbs } from './guardianLimbs.ts';
import { nodes, localNode } from './guardianNodes.ts';
import { pose, type Anatomy } from './guardianPose.ts';
import type { Sculpt } from './guardianSculpt.ts';
export interface RigFrame {
  action: string;
  time: number;
  rush?: number;
  lead?: number;
  strideTime?: number | undefined;
  adjust?: (m: Anatomy) => void;
  sites: readonly Point[];
}
export function sculpt(
  g: Sculpt,
  cel: RigFrame,
  form: BossForm,
  mask: number,
  phase: number,
  travel: number,
  strain?: GuardianStrain,
) {
  g.reset();
  const m = pose(
    cel.action,
    cel.time,
    mask,
    cel.sites.map(localNode),
    form,
    phase,
    travel,
    cel.rush,
    cel.lead,
    cel.strideTime,
  );
  cel.adjust?.(m);
  body(g, m, form);
  limbs(g, m, form);
  nodes(g, m);
  if (strain) mantleGrowth(g, m, strain);
  return m;
}

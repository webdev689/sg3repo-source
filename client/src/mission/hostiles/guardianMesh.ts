// The live and inspection views use the same rig and the same vertex layout.
import type { BossForm } from '../../rules/enemies.ts';
import type { Point } from '../render/g.ts';
import { body } from './guardianBody.ts';
import { limbs } from './guardianLimbs.ts';
import { nodes, localNode } from './guardianNodes.ts';
import { pose } from './guardianPose.ts';
import type { Sculpt } from './guardianSculpt.ts';
export interface RigFrame {
  action: string;
  time: number;
  sites: readonly Point[];
}
export function sculpt(g: Sculpt, cel: RigFrame, form: BossForm, mask: number, phase: number, travel: number) {
  g.reset();
  const m = pose(cel.action, cel.time, mask, cel.sites.map(localNode), form, phase, travel);
  body(g, m, form);
  limbs(g, m, form);
  nodes(g, m);
  return m;
}

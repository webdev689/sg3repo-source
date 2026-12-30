// Same order as the four Foundry berths and the opening's fleet::model.
import { CapitalKit, type CapitalHull, type Detail } from './capitalKit.ts';
import { crimson } from './crimsonHull.ts';
import { jovian } from './jovianHull.ts';
import { saturnian } from './saturnianHull.ts';
import { dorset } from './dorsetHull.ts';

export type { CapitalHull, HullFace, Point } from './capitalKit.ts';
const builders = [crimson, jovian, saturnian, dorset];
const fleet: Record<Detail, CapitalHull[]> = { portrait: [], formation: [], sky: [] };

function built(faction: number, detail: Detail): CapitalHull {
  const cached = fleet[detail][faction];
  if (cached) return cached;
  const build = builders[faction];
  if (!build) throw new RangeError('Unknown capital vessel');
  const kit = new CapitalKit(faction, detail);
  build(kit);
  return (fleet[detail][faction] = kit.finish());
}

/** +X bow, +Y dorsal, 32 units from stem to stern. Only the detail varies with range. */
export const capitalHull = (faction: number, far = false): CapitalHull => built(faction, far ? 'sky' : 'formation');
export const flagshipHull = (faction: number): CapitalHull => built(faction, 'portrait');

/** The opening's two habitat drums counter-rotate once per 19.2-second cue. */
export function drumAngle(seconds: number, direction: number): number {
  return ((seconds % 19.2) * direction * Math.PI) / 9.6;
}

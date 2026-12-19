// Rust owns inventory and the Use action. The HUD, touch controls, caption
// director and pause menu all ask the same question about the nearest tag.
import { lostTeam, type Lost } from './scene/shared.ts';

interface Pose {
  readonly step: string;
  readonly p: { readonly x: number; readonly z: number };
}

const distance = (p: Pose['p'], m: Lost) => Math.hypot(m.x - p.x, m.z - p.z);

export const besideFallen = ({ p }: Pick<Pose, 'p'>): Lost | undefined =>
  p && lostTeam.find((member) => distance(p, member) < 5);

export function tagAction(run: Pose, tags: number): Lost | null {
  if (!['survivors', 'vault', 'breach'].includes(run.step)) return null;
  const kept = (m: Lost) => tags & (1 << (m.id - 1));
  const here = besideFallen(run);
  if (here) return !kept(here) && distance(run.p, here) < 2.72 ? here : null;
  return lostTeam.find((m) => kept(m) && distance(run.p, m) < 12) ?? null;
}

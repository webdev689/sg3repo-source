// Rust owns inventory and the Use action. The HUD, touch controls, caption
// director and pause menu all ask the same question about the nearest tag.
import { lostTeam, type Lost } from './scene/shared.ts';
import type { MissionState } from '../rules/mission.ts';

interface Pose {
  readonly step: string;
  readonly p: { readonly x: number; readonly z: number };
}

const distance = (p: Pose['p'], m: Lost) => Math.hypot(m.x - p.x, m.z - p.z);

export const recorderRange = 12;

// A completed recorder is a local copy. A replay needs an intentional press
// inside its transfer circle. It can never award progress or summon a patrol.
type Archive = Pose &
  Pick<MissionState, 'sites' | 'paused'> & { readonly note: unknown; readonly dead: number | boolean };
export function replaySite(run: Archive) {
  if (run.step !== 'survivors' || run.dead || run.paused || run.note) return;
  return run.sites?.find((site) => site.linked && Math.hypot(run.p.x - site.x, run.p.z - site.z) < site.radius);
}

export const besideFallen = ({ p }: Pick<Pose, 'p'>): Lost | undefined =>
  p && lostTeam.find((member) => distance(p, member) < 5);

export function tagAction(run: Pose, tags: number): Lost | null {
  if (!['survivors', 'vault', 'breach'].includes(run.step)) return null;
  const kept = (m: Lost) => tags & (1 << (m.id - 1));
  const here = besideFallen(run);
  if (here) return !kept(here) && distance(run.p, here) < 2.72 ? here : null;
  return lostTeam.find((m) => kept(m) && distance(run.p, m) < 12) ?? null;
}

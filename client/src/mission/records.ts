// The archive's recorders and the search team's bodies, as the HUD, the touch controls and the caption director ask
// about the nearest one.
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

// A local presentation clock. The shortcut itself never waits for a hand animation.
import type { MissionState } from '../../rules/mission.ts';
import { ramp, sat } from '../crew/timing.ts';
import type { Edges } from '../scene/screen.ts';

type Hands = Pick<MissionState, 'action' | 'act' | 'dead' | 'paused'> & {
  p: { motion?: Pick<NonNullable<MissionState['p']['motion']>, 'kind'> };
};

export function advanceOrbitalWrist(previous: number, seconds: number, open: boolean, run: Hands, steady: boolean) {
  const motion = run.p.motion?.kind;
  if (run.dead || run.paused || motion === 'climb' || motion === 'mantle' || run.action === 'frag') return 0;
  // The first 160 ms of a beacon cast normally lower the rifle. If already
  // stowed, use that interval to drop the wrist straight into the beacon pose.
  if (run.action === 'throw') return Math.min(previous, sat(1 - run.act / 0.16));
  if (steady) return Number(open);
  if (!open && run.action === 'fire') return 0;
  return sat(previous + Math.max(0, seconds) / (open ? 0.32 : -0.24));
}

/** How far the wrist map has put the weapon out of view, `progress` of the way up. It is gone before the map opens. */
export const mapStow = (progress: number) => ramp(progress, 0, 0.36);

/** How far down a blade goes to be out of view: past the height of its picture, which covers the screen. */
export const bladeStow = ({ w, h }: Pick<Edges, 'w' | 'h'>) => 1.25 * Math.max(h, (w * 9) / 16);

/** The hand follows the weapon off the bottom edge. Both tracks reverse on release. */
export function orbitalPose(progress: number, casting: boolean) {
  return {
    stow: casting && progress > 0 ? 1 : ramp(progress, 0, 0.46),
    lift: sat(progress),
  };
}

// The Commander v5 cell, in its original 96 by 80 coordinates. The game never pastes the radio portrait onto this
// skeleton.
import type { Clip, Rig } from '../../platform/portrait/rig.ts';
export { height, nativeHead, wardrobe, width, type Uniform } from '../../platform/portrait/fieldHead.ts';
export { validateRig, type Clip, type Limb, type Pose, type Vec, type Rig } from '../../platform/portrait/rig.ts';

export const pivot = [48, 72] as const;

/** Times are seconds. The six clips retain their frame durations and their hold, loop and one-shot rules. */
export function frameOf(rig: Rig, clip: Clip, time: number): number {
  const clock = rig.timing[clip];
  const frame = Math.max(0, Math.floor((time * 1000 + 1e-6) / clock.ms));
  return clock.play === 'loop' ? frame % clock.frames : Math.min(frame, clock.frames - 1);
}

/** Local character view in creation and pause. This value never enters a mission input or a saved look. */
export let facing = 0;
export function turn(direction: -1 | 0 | 1) {
  facing = direction === 0 ? 0 : (facing + direction + 8) % 8;
}
export const scale = 1.85 / 60;

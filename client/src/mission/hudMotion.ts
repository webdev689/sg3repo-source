import { UiMotion } from '../platform/uiMotion.ts';
import type { Frame } from './scene/frame.ts';

// The field has one overlay, including the intro and the title. Exits replay only label and panel
// painters. Hands, sights, hit feedback and projectiles stay on their own gameplay clocks.
export const fieldMotion = new UiMotion();
let pen: Frame['ctx'] | undefined;
let last: Frame['screen'] | undefined;

export function beginFieldMotion({ ctx, screen, run, prefs }: Frame) {
  if (
    ctx !== pen ||
    screen.width !== last?.width ||
    screen.height !== last.height ||
    screen.safe.some((value, index) => value !== last?.safe[index])
  )
    fieldMotion.clear();
  pen = ctx;
  last = screen;
  // The final frame may stay frozen behind a menu until the player resumes or retries.
  fieldMotion.begin(run.t, prefs.steady || !!run.dead || run.paused);
}

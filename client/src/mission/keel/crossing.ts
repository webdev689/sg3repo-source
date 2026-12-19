import type { DeckCamera } from './frame.ts';

/** The bow is at x = -8.56, the twin drives at +8.2. A fixed lens passes the near rail.
 *  The distance to the hull stays constant, so the ship's own bulk wipes the title. */
export function crossing(age: number, aspect: number): DeckCamera {
  const phase = Math.min(1, Math.max(0, age / 2.42));
  const horizontal = Math.min(86, (360 / Math.PI) * Math.atan(0.375 * aspect));
  const end = 8.75 + 5.1 * Math.tan((horizontal * Math.PI) / 360);
  return { eye: [end * (2 * phase - 1), -0.12 + 0.26 * phase, 4.68], yaw: 0, pitch: 0.025, hfov: horizontal };
}

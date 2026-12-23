// What one kind of mission adds to the scene, the compass and the corner list, and the brush it draws with.
import type { XZ } from '../../client/src/mission/operations/land.ts';
import type { G, Point } from '../../client/src/mission/render/g.ts';

export const tones = { open: '#ffd082', now: '#85f8db', extra: '#c4d1d7', danger: '#ff8261' };
export const clock = (seconds: number) => {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

export interface Brush {
  g: G;
  t: number;
  /** The ground at a point. */
  floor: (at: XZ) => number;
  /** Whether a point is close enough to the soldier to draw. */
  near: (at: XZ, far?: number) => boolean;
  /** A box standing `u` and `v` metres from a point, `y` over its ground. */
  box: (at: XZ, u: number, y: number, v: number, size: Point, ink: string) => void;
}
/** Somewhere the soldier is wanted. `name` is written over its distance. */
export interface Aim {
  at: XZ;
  id: number;
  now: boolean;
  tone?: string;
  name?: string;
}
/** A line of the corner list. No mark is drawn for an `id` under 0. */
export interface Row {
  id: number;
  words: string;
  reading: string;
  tone: string;
}
export interface MissionView {
  draw(brush: Brush): void;
  aims(): Aim[];
  rows(): Row[];
  /** A count that stays at the head of the screen. */
  count(): { words: string; seconds: number } | undefined;
}

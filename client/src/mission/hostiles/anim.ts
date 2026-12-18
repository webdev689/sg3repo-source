// The hostiles' clips run on a sample clock: a clip's cel at a time is the same in the body, its organ overlays, its
// contact shadows and the awakening's sockets.

/** A clip of an atlas page: its first cel, its number of cels, its length in seconds and whether it loops. */
export interface Anim {
  base: number;
  count: number;
  duration: number;
  loop: boolean;
}

/** The cel of the page `anim` shows `timeSeconds` into it: a loop wraps, a one-shot holds its last cel. The Bulwark's
 *  own pages sample with the smaller `epsilon` its build uses. */
export function indexAt({ base, count, duration, loop }: Anim, timeSeconds: number, epsilon = 1e-6): number {
  const sample = Math.floor((Math.max(0, timeSeconds || 0) * count) / duration + epsilon);
  return base + (loop ? sample % count : Math.min(sample, count - 1));
}

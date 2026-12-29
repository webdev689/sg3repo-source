import type { CourtGesture } from '../../../shared/rooms/courtGestures.ts';

// Another commander between the room's words of them, ported from No Shores: drawn a little behind the newest, along a
// clock that keeps the frames' pace, so they walk on smoothly however the words arrive.

/** Where a commander was, and when by their own page's clock, milliseconds. */
export interface Walked {
  readonly gesture?: CourtGesture;
  readonly gestureAge?: number;
  readonly sprint?: boolean;
  readonly when: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly walking: boolean;
}

/** How long a word may wait for the room to pass it on, milliseconds: a tick of the room's. */
const PASSED_ON_MS = 100;
/** Past this gap between the draw clock and its place (a pause, or a commander seen again), it jumps there. */
const RESET_MS = 1200;
/** The share of that gap the clock closes each millisecond, so it keeps the frames' pace and drifts onto the words'. */
const EASE = 0.0018;
/** How long one drawn at the newest word of them waits for the next in their stride, milliseconds: longer than words
 *  come late, so a link lost mid-walk does not leave them marching on the spot. */
const STRIDE_MS = 400;
/** The words kept, newest last: enough to draw between however far behind the newest the clock runs. */
const KEPT = 8;

/** A frame that takes no new word, or two, still moves the commander on by its own pace, where drawing at the newest
 *  would stop them for a frame and lurch them on the next. A word come late leaves them at the newest until the next,
 *  and the clock eases back into place. */
export class Glide {
  private readonly words: Walked[] = [];
  private clock = -Infinity;
  /** How long the clock has stood at the newest word. */
  private waited = 0;
  private silence = 0;

  /** Where to draw them now, `elapsed` milliseconds after the last frame: `to` is the room's newest word of them. */
  follow(to: Walked, elapsed: number): Walked {
    const newest = this.words.at(-1)?.when ?? -Infinity;
    // One unheard of for longer than the clock eases over is placed anew, not walked across the gap.
    if (to.when - newest > RESET_MS) this.words.length = 0;
    this.silence = to.when > newest ? 0 : this.silence + elapsed;
    if (to.when > newest) this.words.push(to);
    if (this.words.length > KEPT) this.words.shift();
    const [prior, last] = [this.words.at(-2)?.when ?? to.when, this.words.at(-1)?.when ?? to.when];
    const wanted = prior - PASSED_ON_MS;
    this.clock += elapsed;
    const gap = wanted - this.clock;
    this.clock = Math.abs(gap) > RESET_MS ? wanted : this.clock + gap * Math.min(1, EASE * elapsed);
    // Never past the newest: one waiting on a late word walks on from where they stand, not with a jump.
    this.waited = this.clock < last ? 0 : this.waited + elapsed;
    this.clock = Math.min(this.clock, last);
    return this.placed(to);
  }

  // Between packets the local animation advances with this same clock. If a link
  // drops mid-salute its last pose still completes and returns to idle.
  private pose(word: Walked) {
    if (word.gestureAge === undefined) return {};
    // A tab restored after a long pause resets its interpolation clock. The
    // elapsed time since the last fresh packet still expires a one-shot.
    const elapsed = Math.max(this.clock + this.waited - word.when, this.silence - STRIDE_MS);
    return { gestureAge: Math.max(0, word.gestureAge + elapsed / 1000) };
  }

  /** Between the words either side of the clock; the first's before them all. */
  private placed(to: Walked): Walked {
    const after = this.words.findIndex((word) => word.when >= this.clock);
    const later = this.words[after] ?? to;
    const earlier = this.words[after - 1];
    if (!earlier) return { ...later, walking: false, ...this.pose(later) };
    const share = (this.clock - earlier.when) / (later.when - earlier.when);
    const between = (from: number, to: number) => from + (to - from) * share;
    // Their legs move as they do: one who stopped since the earlier word walks the last of the way.
    const moves = later.x !== earlier.x || later.z !== earlier.z;
    return {
      ...later,
      ...this.pose(later),
      walking: moves && this.waited < STRIDE_MS,
      x: between(earlier.x, later.x),
      z: between(earlier.z, later.z),
    };
  }
}

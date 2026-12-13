// The blade's arcs in third person, as No Shores keeps its swings' arcs: each swing begins its own when it starts,
// keeping the mirror its figure began with so an eye moving round never turns it about mid-sweep, and follows the
// figure's feet; a swing given up (the blade put away, or a new swing begun over it) stops where its blade was and
// fades from there; and an arc is let go once its streak has faded.
import { type Direction, SWING_SECONDS } from './blade.ts';
import { type ArcLook, type Course, courseOf, faded, layStreak, type Vector } from './swingArc.ts';
import { STRIKE_S } from './swingFeel.ts';

const DEGREE = Math.PI / 180;
/** How far the blade reaches, centre to centre (metres): a sword's 1.8 as far again as a player's weapon reaches
 *  (No Shores' `PLAYER_REACH`, 1.1), the body it strikes (0.35) besides; and each stroke's own reach past it and
 *  sweep either side, for the strokes the figure is drawn swinging. */
const SWORD_REACH = 1.8 * 1.1;
const BODY_M = 0.35;
const STROKES: Readonly<Record<'left' | 'down' | 'up', { readonly reach: number; readonly halfArc: number }>> = {
  left: { reach: -0.1, halfArc: 70 * DEGREE },
  down: { reach: 0, halfArc: 35 * DEGREE },
  up: { reach: 0.5, halfArc: 20 * DEGREE },
};

/** A smear on the figure's card for the first frames of its strike (seconds), this many figure pixels behind, for a
 *  blade crossing the eye's view at least this much (No Shores' numbers). */
const SMEAR = { lasts: 2 / 60, pixels: 4, across: 0.35 } as const;

/** The smear behind the figure's card `time` into a blow along `course`, for an eye whose right is `right` (east and
 *  south): figure pixels across the view, back against the way its blade travels, as its strike is first drawn;
 *  null at any other time. */
export function smearOf(course: Course, time: number, right: readonly [number, number]): number | null {
  const since = time - course.strike;
  if (since < 0 || since >= SMEAR.lasts) return null;
  // Only a blade crossing the eye's view smears: one coming down or driving away would trail over the head.
  const across = course.travel[0] * right[0] + course.travel[1] * right[1];
  return Math.abs(across) < SMEAR.across ? null : -Math.sign(across) * SMEAR.pixels;
}

/** The way the figure is drawn swinging a blow: the overhead, the thrust, and the side cut for any other. */
export const drawnWay = (direction: Direction): 'left' | 'down' | 'up' =>
  direction === 'down' || direction === 'up' ? direction : 'left';

/** The blow under way as the arcs read it: which swing it is (its count), its way and how far into it (seconds). */
export interface Blow {
  readonly count: number;
  readonly direction: Direction;
  readonly elapsed: number;
}

interface Arc {
  readonly count: number;
  readonly course: Course;
  feet: Vector;
  time: number;
  stopped: number;
}

/** The course of a blow drawn `way`, its figure `mirrored`, aimed `aim` (clockwise from north). */
export function bladeCourse(way: 'left' | 'down' | 'up', mirrored: boolean, aim: number): Course {
  const stroke = STROKES[way];
  const reach = SWORD_REACH + stroke.reach + BODY_M;
  return courseOf({ way, mirrored, strike: STRIKE_S, end: SWING_SECONDS, reach, halfArc: stroke.halfArc, aim });
}

export class SwingArcs {
  private arcs: Arc[] = [];

  /** Takes the blow under way (`blow`, null with none) `seconds` after the last frame, the figure's feet at `feet`,
   *  drawn `mirrored` and facing `aim`: a new swing begins its arc; one no longer under way stops and runs on. */
  seen(seconds: number, blow: Blow | null, feet: Vector, mirrored: boolean, aim: number): void {
    for (const arc of this.arcs) {
      if (blow?.count === arc.count) arc.time = blow.elapsed;
      else {
        arc.stopped = Math.min(arc.stopped, arc.time);
        arc.time += Math.max(0, seconds);
      }
      arc.feet = feet;
    }
    if (!blow || this.arcs.some((arc) => arc.count === blow.count)) return;
    const course = bladeCourse(drawnWay(blow.direction), mirrored, aim);
    this.arcs.push({ count: blow.count, course, feet, time: blow.elapsed, stopped: Infinity });
  }

  /** How many arcs are kept. */
  get count(): number {
    return this.arcs.length;
  }

  /** The vertices of every arc, seen from `eye`, as `look` sets them; arcs whose streaks have faded are let go. */
  mesh(eye: Vector, look: ArcLook): Float32Array {
    const out: number[] = [];
    this.arcs = this.arcs.filter((arc) => {
      if (faded(arc.course, arc.time, look, arc.stopped)) return false;
      if (look.brightness > 0) layStreak(out, eye, arc.course, arc.feet, arc.time, look, arc.stopped);
      return true;
    });
    return new Float32Array(out);
  }

  /** Lets every arc go: the view went into the eyes, which draws none. */
  clear(): void {
    this.arcs = [];
  }
}

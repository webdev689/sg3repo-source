// A swing's arc in third person, as No Shores draws one: the streak of light the blade leaves through the air along
// the blow's course, the way the figure is drawn swinging it, laid as pixel art for `SWING_WGSL`. The blade's band
// runs hilt to tip, a strip runs across the tip's path turned to the eye, a thrust leaves a streak along its drive and
// a stab as it lands, and the head glints while it moves. Each part steps down its ramp by how long ago the blade
// passed and burns by how fast. Pure: the same blow at the same time lays the same vertices.
import { PIXELS_PER_METRE } from '../forge/views.ts';
import type { Direction } from './blade.ts';

export type Vector = readonly [number, number, number];

/** A blow as the arc reads it: its way as the figure is drawn swinging it, whether that figure is mirrored (which
 *  swings it left-handed, the other way), its time from its start to its blow landing and to its end (seconds), how far
 *  it reaches from the feet and how wide it sweeps either side (radians), and its aim, clockwise from north. */
export interface Swing {
  readonly way: Direction;
  readonly mirrored: boolean;
  readonly strike: number;
  readonly end: number;
  readonly reach: number;
  readonly halfArc: number;
  readonly aim: number;
}

/** A sword's weight, the blade's: its streak's width and trail, its head's glint (metres), a sharp head. */
const WEIGHT = { wide: 1, trail: 1, head: 0.1 } as const;
const DEGREE = Math.PI / 180;
/** The pivot: the striking shoulder this high over the feet, this far to the hand's side, this far ahead (metres). */
const SHOULDER_M = 1.3;
const SHOULDER_SIDE_M = 0.18;
const AHEAD_M = 0.15;
/** The blade within a stroke's reach: its tip this share of the reach less the body it strikes (held between these),
 *  and its hilt this share of the tip in. */
const BODY_RADIUS_M = 0.35;
const TIP_SHARE = 0.75;
const TIP_M = [0.7, 2.2] as const;
const BLADE_SHARE = 0.62;
/** The fast part of a swing is its figure's: from the last of a blow's wind-up frames (this share of the time to the
 *  landing) to the last of its follow-through (this share after it). The head gathers speed to the landing as an
 *  ease-in of this power. */
const SWING_FROM = 1 - 0.75 / 4;
const SWEEP_ON = 0.55;
const GATHER = 2.2;
/** A thrust: drawn back to this share of the tip before it drives, and back to this share after. */
const THRUST = { from: 0.3, back: 0.6 } as const;
/** Each cut's path in the striker's frame (ahead, right, up) for its right hand: where it lands, the way the blade
 *  travels as it lands, and how far round it sweeps before and after (radians), a slant's and a sweep's widened by the
 *  stroke's own arc. */
const PATHS: Readonly<
  Record<Exclude<Direction, 'up'>, { land: Vector; travel: Vector; before: number; after: number }>
> = {
  down: { land: [1, 0, -0.3], travel: [0, -0.45, -1], before: 95 * DEGREE, after: 65 * DEGREE },
  downLeft: { land: [1, 0, -0.25], travel: [0, -1, -1], before: 35 * DEGREE, after: 15 * DEGREE },
  downRight: { land: [1, 0, -0.25], travel: [0, 1, -1], before: 35 * DEGREE, after: 15 * DEGREE },
  left: { land: [1, 0, -0.12], travel: [0, -1, -0.2], before: 25 * DEGREE, after: 20 * DEGREE },
  right: { land: [1, 0, -0.12], travel: [0, 1, -0.2], before: 25 * DEGREE, after: 20 * DEGREE },
};
const MIRRORED: Readonly<Record<Direction, Direction>> = {
  down: 'down',
  downLeft: 'downRight',
  left: 'right',
  right: 'left',
  downRight: 'downLeft',
  up: 'up',
};
const THRUST_ALONG: Vector = [1, 0, -0.1];

/** Each vertex's numbers: x, y, z; its shape (age along the streak, across it, the blade's speed there, its part);
 *  its strength; and how many figure pixels it spans across. */
export const SWING_FLOATS = 9;
/** The parts the shader draws: the blade's band, a strip, a flare. */
export const PART = { band: 0, strip: 1, flare: 2 } as const;
/** How long a streak trails at a sword's weight (seconds), and the samples it is laid in. */
export const TRAIL_S = 0.16;
const SAMPLES = 40;
const RIM_PAST = 1.06;
const TAIL_NARROWS = 0.55;
const RIBBON_M = 0.12;
const RIBBON_TAIL = 0.25;
const THRUST_WIDTH_M = 0.11;
const GLINT = { grows: 0.14, strength: 0.75 } as const;
const STAB = { size: 0.3, grows: 0.5, before: 0.02, lasts: 0.2, strength: 2 } as const;

const add = (a: Vector, b: Vector, scale = 1): Vector => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];
const scaled = (a: Vector, scale: number): Vector => [a[0] * scale, a[1] * scale, a[2] * scale];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector): Vector => scaled(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/** A blow's course through the air: its pivot off the feet, the way it lands and travels as it lands, how far round
 *  it sweeps either side, its blade's tip and hilt, and its timing: its fast part begins, lands and stops. */
export interface Course {
  readonly offset: Vector;
  readonly land: Vector;
  readonly travel: Vector;
  readonly before: number;
  readonly after: number;
  readonly tip: number;
  readonly hilt: number;
  readonly thrust: boolean;
  readonly from: number;
  readonly strike: number;
  readonly to: number;
}

/** A blow's course, from the swing as drawn. */
export function courseOf(swing: Swing): Course {
  const direction = swing.mirrored ? MIRRORED[swing.way] : swing.way;
  const forward: Vector = [Math.sin(swing.aim), -Math.cos(swing.aim), 0];
  const right: Vector = [Math.cos(swing.aim), Math.sin(swing.aim), 0];
  const world = (local: Vector): Vector => add(add(scaled(forward, local[0]), right, local[1]), [0, 0, local[2]]);
  const hand = swing.mirrored ? -1 : 1;
  const offset = world([AHEAD_M, SHOULDER_SIDE_M * hand, SHOULDER_M]);
  const tip = Math.min(TIP_M[1], Math.max(TIP_M[0], (swing.reach - BODY_RADIUS_M) * TIP_SHARE));
  const hilt = tip * (1 - BLADE_SHARE * WEIGHT.wide);
  const strike = Math.max(swing.strike, 1e-3);
  const timing = {
    from: strike * SWING_FROM,
    strike,
    to: Math.min(Math.max(swing.end, strike), strike * (1 + SWEEP_ON)),
  };
  if (direction === 'up') {
    const land = unit(world(THRUST_ALONG));
    return { offset, land, travel: land, before: 0, after: 0, tip, hilt, thrust: true, ...timing };
  }
  const path = PATHS[direction];
  const land = unit(world(path.land));
  // An overhead drifts toward the striking hand's far side.
  const drift = direction === 'down' ? path.travel[1] * hand : path.travel[1];
  const raw = world([path.travel[0], drift, path.travel[2]]);
  const travel = unit(add(raw, land, -dot(raw, land)));
  const widen = direction === 'down' ? 0 : swing.halfArc;
  return {
    offset,
    land,
    travel,
    before: path.before + widen,
    after: path.after + widen,
    tip,
    hilt,
    thrust: false,
    ...timing,
  };
}

/** Where a blow's head is `time` seconds into it, and how fast it goes there as a share of its speed as it lands: an
 *  angle round from the landing for a cut, a distance out from the pivot for a thrust. It gathers speed to the landing
 *  and sheds it through the sweep, its speed unbroken as it lands. */
export function headAt(course: Course, time: number): { readonly along: number; readonly speed: number } {
  const { from, strike, to } = course;
  const span = Math.max(strike - from, 1e-6);
  const start = course.thrust ? course.tip * THRUST.from : -course.before;
  const landed = course.thrust ? course.tip : 0;
  const finish = course.thrust ? course.tip * THRUST.back : course.after;
  if (time <= from) return { along: start, speed: 0 };
  if (time < strike) {
    const share = (time - from) / span;
    return { along: start + (landed - start) * share ** GATHER, speed: share ** (GATHER - 1) };
  }
  const landing = (GATHER * Math.abs(landed - start)) / span;
  const sweep = Math.max(to - strike, 1e-6);
  const turn = Math.abs(finish - landed);
  const power = turn > 1e-9 ? Math.min(12, Math.max(1.2, (landing * sweep) / turn)) : 1;
  const share = Math.min(1, (time - strike) / sweep);
  return {
    along: landed + (finish - landed) * (1 - (1 - share) ** power),
    speed: share >= 1 || landing <= 0 ? 0 : (power * turn * (1 - share) ** (power - 1)) / sweep / landing,
  };
}

/** The way out from the pivot to a cut's head at angle `turn` round from its landing. */
const outward = (course: Course, turn: number): Vector =>
  add(scaled(course.land, Math.cos(turn)), course.travel, Math.sin(turn));

/** Where a blow's tip is `time` seconds into it, struck from feet at `feet`. */
export function tipAt(course: Course, feet: Vector, time: number): Vector {
  const pivot = add(feet, course.offset);
  const { along } = headAt(course, time);
  return course.thrust ? add(pivot, course.land, along) : add(pivot, outward(course, along), course.tip);
}

type Corner = { readonly point: Vector; readonly age: number; readonly across: number; readonly speed: number };

/** Two triangles from four corners in order round, as `part` across `cells` figure pixels, at `strength`. */
function layQuad(out: number[], corners: readonly Corner[], part: number, cells: number, strength: number): void {
  const [first, second, third, fourth] = corners;
  if (!first || !second || !third || !fourth) return;
  for (const corner of [first, second, third, first, third, fourth])
    out.push(...corner.point, corner.age, corner.across, corner.speed, part, strength, cells);
}

/** A flare `size` metres across at `point`, facing `eye`, its cells a figure pixel each. */
function layFlare(out: number[], eye: Vector, point: Vector, size: number, strength: number): void {
  const toward = unit(add(eye, point, -1));
  const across = Math.abs(toward[2]) > 0.99 ? ([1, 0, 0] as Vector) : unit(cross(toward, [0, 0, 1]));
  const upward = unit(cross(across, toward));
  const corner = (x: number, y: number): Corner => ({
    point: add(add(point, across, (x * 2 - 1) * (size / 2)), upward, (y * 2 - 1) * (size / 2)),
    age: x,
    across: y,
    speed: 1,
  });
  const cells = Math.max(1, size * PIXELS_PER_METRE);
  layQuad(out, [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], PART.flare, cells, strength);
}

/** An arc's streak `time` into its blow from feet at `feet`, seen from `eye`, as `look` sets it, the blow given up
 *  `stopped` into it (Infinity for one that ran its course): sampled back along the head's own course from where it
 *  last moved, so a fast stretch is long and a slow one short; a cut as its blade's band and the strip across its
 *  tip, a thrust as a streak along its drive and a stab as it lands; and the head's glint while it moves. */
export function layStreak(
  out: number[],
  eye: Vector,
  course: Course,
  feet: Vector,
  time: number,
  look: ArcLook,
  stopped = Infinity,
) {
  const trail = TRAIL_S * Math.max(0.05, look.trail) * WEIGHT.trail;
  const strength = look.brightness;
  const pivot = add(feet, course.offset);
  const normal = unit(cross(course.land, course.travel));
  const samples: { along: number; age: number; speed: number }[] = [];
  const last = Math.min(time, course.to, stopped);
  for (let step = 0; step <= SAMPLES; step += 1) {
    const when = last - (step / SAMPLES) * trail;
    const age = time - when;
    if (when < course.from || age > trail) break;
    const head = headAt(course, when);
    samples.push({ along: head.along, age: age / trail, speed: head.speed });
  }
  const bandCells = (course.tip * RIM_PAST - course.hilt) * PIXELS_PER_METRE;
  const stripCells = 2 * (course.thrust ? THRUST_WIDTH_M : RIBBON_M) * PIXELS_PER_METRE;
  for (let step = 0; step + 1 < samples.length; step += 1) {
    const [near, far] = [samples[step], samples[step + 1]];
    if (!near || !far) continue;
    if (course.thrust) {
      const along = (sample: typeof near, across: number): Corner => {
        const point = add(pivot, course.land, sample.along);
        const side = unit(cross(course.land, add(eye, point, -1)));
        const width = THRUST_WIDTH_M * (1 - 0.6 * sample.age) * (0.7 + 0.5 * sample.speed);
        return { point: add(point, side, (across * 2 - 1) * width), age: sample.age, across, speed: sample.speed };
      };
      layQuad(out, [along(near, 0), along(far, 0), along(far, 1), along(near, 1)], PART.strip, stripCells, strength);
      continue;
    }
    const band = (sample: typeof near, across: number): Corner => {
      const inner = course.hilt + (course.tip - course.hilt) * TAIL_NARROWS * sample.age ** 1.3;
      const radius = inner + (course.tip * RIM_PAST - inner) * across;
      return { point: add(pivot, outward(course, sample.along), radius), age: sample.age, across, speed: sample.speed };
    };
    layQuad(out, [band(near, 0), band(far, 0), band(far, 1), band(near, 1)], PART.band, bandCells, strength);
    const strip = (sample: typeof near, across: number): Corner => {
      const tip = add(pivot, outward(course, sample.along), course.tip);
      // Across the path's way at the tip and across the line to the eye: the ribbon faces the eye.
      const way = add(scaled(course.land, -Math.sin(sample.along)), course.travel, Math.cos(sample.along));
      const toward = cross(way, add(eye, tip, -1));
      const side = Math.hypot(...toward) > 1e-9 ? unit(toward) : normal;
      const half = RIBBON_M * (1 - (1 - RIBBON_TAIL) * sample.age) * (0.6 + 0.4 * sample.speed);
      return { point: add(tip, side, (across * 2 - 1) * half), age: sample.age, across, speed: sample.speed };
    };
    layQuad(out, [strip(near, 0), strip(far, 0), strip(far, 1), strip(near, 1)], PART.strip, stripCells, strength);
  }
  const head = samples[0];
  if (head && time < Math.min(course.to, stopped) && head.speed > 0.05) {
    const point = course.thrust
      ? add(pivot, course.land, head.along)
      : add(pivot, outward(course, head.along), course.tip);
    layFlare(out, eye, point, WEIGHT.head + GLINT.grows * head.speed, strength * GLINT.strength * head.speed);
  }
  const since = time - course.strike + STAB.before;
  if (course.thrust && since >= 0 && since < STAB.lasts && course.strike < stopped) {
    const share = since / STAB.lasts;
    const size = STAB.size * WEIGHT.wide + STAB.grows * share;
    layFlare(out, eye, add(pivot, course.land, course.tip), size, strength * STAB.strength * (1 - share));
  }
}

/** How the arcs look, as the panel sets them: how bright, and how long a streak trails; 1 each as made. */
export interface ArcLook {
  readonly brightness: number;
  readonly trail: number;
}

/** Whether a blow's streak has faded `time` into it, trailing as `look` has it, the blow given up `stopped` in. */
export const faded = (course: Course, time: number, look: ArcLook, stopped = Infinity): boolean =>
  time > Math.min(course.to, stopped) + TRAIL_S * Math.max(0.05, look.trail) * WEIGHT.trail;

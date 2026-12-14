// The rifle's shots as No Shores draws a ball's: a tracer raced out from the muzzle to the point under the crosshair,
// its head a glint with a streak behind it and a thin trace back to the muzzle, breaking up once it arrives; the
// muzzle's flash in held frames (a star, then a cooler star and three tongues along the barrel, then sparks thrown
// ahead, the ground lit under it for the first two); and where the shot stops, a star for two frames, dust thrown off
// the ground or chips off a block, and a hole left in the ground. Over them, the owner's energy shot: a hard glow at
// the muzzle, a bolt gone in a few frames, and where it stops a burst of sparks and a scorch that fades. Each as the
// panel's feel has it. Pure: laid as mark vertices for `EffectsDraw`.
import { FEEL, type Feel } from '../platform/testgroundFeel.ts';
import {
  add,
  BODY,
  CELL_M,
  CLEAR,
  cooled,
  crossStar,
  DARK,
  FRAME_S,
  groundRing,
  hashOf,
  HOT,
  type Layer,
  layPicture,
  LIGHT,
  minus,
  type Point,
  type Ramp,
  ribbon,
  type Sprite,
  sprite,
  unit,
  UNSHOWN,
} from './markKit.ts';

export { hashOf, type Ramp } from './markKit.ts';
/** The ramps the shots are drawn in: the shot's light, the ground's dust, a block's chips and a scorch. */
export interface ShotRamps {
  readonly shot: Ramp;
  readonly dust: Ramp;
  readonly chips: Ramp;
  readonly scorch: Ramp;
}
/** What a shot stopped on. */
export type Surface = 'ground' | 'stone' | null;
/** Where a shot lands: the point, what it lies on, and the way that face looks (up for the ground). */
export interface Landing {
  readonly at: Point;
  readonly surface: Surface;
  readonly facing: Point;
}

/** A ball's tracer: its head races out this fast (m/s), a streak this long behind it (metres) breaking up over this
 *  long (seconds) once it arrives. */
const BALL = { speed: 350, streak: 6, fade: 0.32 } as const;
const CORE: Layer = { width: 0.03, least: 0.0026, most: 0.0075, stop: HOT, core: true };
const GLOW: Layer = { width: 0.11, least: 0.0052, most: 0.015, stop: BODY, core: false };
const TRACE: Layer = { ...GLOW, width: CORE.width, least: CORE.least, most: CORE.most };
/** A tracer breaks into pieces this long (metres), in this order four at a time, keeping this share of them through
 *  each quarter of its going. */
const PIECE_M = 0.35;
const PIECE_ORDER = [0, 2, 1, 3] as const;
const KEPT = [1, 0.75, 0.5, 0.25] as const;
/** The flash's star across (metres), its tongues' length, the most of the eye's view each may take (radians): a
 *  light gun's, as the chainbell's is. */
const STAR_M = 0.6;
const TONGUES_M = 0.9;
const MOST_VIEW = 0.25;
const STAR_REACH = 4;
const TONGUES = { across: 9, along: 15 } as const;
/** How nearly the shot's way may point at or from the eye before its tongues are left out (a cosine). */
const END_ON = 0.995;
/** Sparks thrown ahead in frames 3 and 4: how many, how fast (m/s), how far off the shot's line (a share). */
const SPARKS = { count: 6, speed: 9, spread: 0.45 } as const;
/** The ground lit under the muzzle for the first two frames: its radius (metres), its three steps' light, and how
 *  high a muzzle may stand over the ground and still light it. */
const POOL = { radius: 0.9, light: [0.16, 0.24, 0.34], highest: 3 } as const;
/** Where a shot stops: its star (metres across) for two frames; the bits it throws (how many, how fast, how long);
 *  the hole it leaves in the ground (cells), kept this long (seconds), this many at most. */
const STOP_STAR_M = 0.3;
const THROWN = { dust: { count: 8, speed: 2.4, life: 0.5 }, chips: { count: 7, speed: 3.2, life: 0.45 } } as const;
const GRAVITY = 9.81;
const HOLE_CELLS = 5;
const KEPT_S = 8;
const MOST_KEPT = 24;
/** How near the ground or a block a stopped shot touches it (metres). */
export const TOUCH_M = 0.12;

/** The owner's energy shot, calls tuned to read strongly. The muzzle's glow: a hard disc this wide (metres) for the
 *  flash's first two frames, held to this share of the eye's view. The bolt: its head racing out this fast (m/s), as
 *  long as this behind it (metres), held this many frames once it arrives, its core and its body as wide as these. */
const GLOW_M = 0.45;
const GLOW_VIEW = 0.2;
const BOLT = { speed: 1500, streak: 25, after: 2 } as const;
const BOLT_CORE: Layer = { width: 0.04, least: 0.0026, most: 0.006, stop: HOT, core: true };
const BOLT_BODY: Layer = { width: 0.1, least: 0.0052, most: 0.012, stop: LIGHT, core: false };
/** Where it stops: sparks of its own light thrown off the face (how many, how fast, how long); a scorch (cells
 *  across) fading in four steps over this long (seconds), this many at most. */
const BURST = { count: 10, speed: 6, life: 0.3 } as const;
const SCORCH = { cells: 7, lasts: 3, most: 24 } as const;

const FLASH_STARS = [0, 1].map((steps) => cooled(crossStar(STAR_REACH), steps));
const STOP_STARS = [0, 1].map((steps) => cooled(crossStar(3), steps));
/** Three tongues from the muzzle (the picture's foot) along the barrel, white-hot at the root, cooling to the tips. */
const TONGUE_SPRITE = sprite(TONGUES.across, TONGUES.along, (across, up) => {
  const along = up + (TONGUES.along - 1) / 2;
  const share = along / (TONGUES.along - 1);
  const middle = Math.abs(across) <= Math.max(0, 1.5 * (1 - share)) + 0.25;
  const sides = along > 1 && along < TONGUES.along * 0.6 && Math.abs(Math.abs(across) - along * 0.55) < 0.6;
  if (!middle && !sides) return CLEAR;
  if (share < 0.2) return HOT;
  return share < 0.55 ? LIGHT : BODY;
});
const HEAD_GLINT = sprite(3, 3, (across, up) =>
  across === 0 && up === 0 ? HOT : across === 0 || up === 0 ? LIGHT : -1,
);
const HEAD_CELL = { metres: 0.04, least: 0.0026 } as const;
const HOLE = sprite(HOLE_CELLS, HOLE_CELLS, (across, up) => {
  const apart = Math.hypot(across, up);
  if (apart > 2.3) return CLEAR;
  return apart > 1.4 ? BODY : DARK;
});
const BITS = [DARK, BODY, LIGHT, HOT].map((stop) => sprite(1, 1, () => stop));
/** The glow's disc: white-hot in the middle, then its light and body, each ring hard-edged. */
const GLOW_DISC = sprite(9, 9, (across, up) => {
  const apart = Math.hypot(across, up);
  return apart > 4.3 ? CLEAR : apart > 3 ? BODY : apart > 1.6 ? LIGHT : HOT;
});
/** The scorch: dark through, its edge a step lighter; thinned a quarter at a time by an ordered dither. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const SCORCHES = [1, 0.75, 0.5, 0.25].map((kept) =>
  sprite(SCORCH.cells, SCORCH.cells, (across, up) => {
    const apart = Math.hypot(across, up);
    const [column, row] = [across + (SCORCH.cells - 1) / 2, (SCORCH.cells - 1) / 2 - up];
    if (apart > SCORCH.cells / 2 - 0.2 || (DITHER[(row % 4) * 4 + (column % 4)] ?? 0) >= kept * 16) return CLEAR;
    return apart > SCORCH.cells / 2 - 1.4 ? BODY : DARK;
  }),
);

/** The share of a tracer kept `since` seconds after it began to break up over `fade`: whole before, then a step down
 *  each quarter, then none. */
export function keptShare(since: number, fade: number): number {
  if (since < 0) return 1;
  return KEPT[Math.floor((since / fade) * 4)] ?? 0;
}

/** The pieces of a line kept from `start` to `end` (metres along it) at `kept`: whole, or every piece the order
 *  keeps. */
export function piecesAlong(start: number, end: number, kept: number): [number, number][] {
  if (kept >= 1) return end > start ? [[start, end]] : [];
  const pieces: [number, number][] = [];
  for (let index = Math.floor(start / PIECE_M); index * PIECE_M < end; index++) {
    if ((PIECE_ORDER[index % 4] ?? 0) >= kept * 4) continue;
    const [low, high] = [Math.max(start, index * PIECE_M), Math.min(end, (index + 1) * PIECE_M)];
    if (high > low) pieces.push([low, high]);
  }
  return pieces;
}

/** The bolt's frame `frame` along a line `length` long, held `linger` as long once it arrives: how far out its head
 *  and its tail are (metres) and its width's share, or null once it is gone. */
export function boltAt(length: number, frame: number, linger = 1) {
  const step = BOLT.speed * FRAME_S;
  const arrives = Math.max(0, Math.ceil(length / step) - 1);
  const held = Math.round(BOLT.after * linger);
  if (frame > arrives + held) return null;
  const head = Math.min(length, (frame + 1) * step);
  const past = frame - arrives;
  return { head, tail: Math.max(0, head - BOLT.streak), width: past <= 0 ? 1 : 1 - past / (held + 1) };
}

/** A shot on its way: its tracer's age from 0, its bolt's from its first frame seen, and whether it has struck. */
interface Shot {
  readonly from: Point;
  readonly landing: Landing;
  age: number;
  boltAge: number;
  struck: boolean;
}
interface Flash {
  readonly muzzle: Point;
  readonly way: Point;
  readonly seed: number;
  readonly ground: number;
  age: number;
}
interface Bit {
  readonly from: Point;
  readonly velocity: Point;
  readonly life: number;
  readonly ramp: 'dust' | 'chips' | 'shot';
  age: number;
}
interface Stopped {
  readonly at: Point;
  readonly facing: Point;
  age: number;
}

const lengthOf = (shot: Shot) => Math.hypot(...minus(shot.landing.at, shot.from));

/** The rifle's shots in flight, their flashes, and what they left where they stopped. */
export class Shots {
  private shots: Shot[] = [];
  private flashes: Flash[] = [];
  private bits: Bit[] = [];
  private stops: Stopped[] = [];
  private holes: Stopped[] = [];
  private scorches: Stopped[] = [];
  private fired = 0;

  /** A shot leaving `muzzle` for `landing`, the ground `ground` high under the muzzle. */
  fire(muzzle: Point, landing: Landing, ground: number): void {
    this.fired += 1;
    this.shots.push({ from: muzzle, landing, age: 0, boltAge: UNSHOWN, struck: false });
    const way = unit(minus(landing.at, muzzle));
    this.flashes.push({ muzzle, way, seed: this.fired, ground, age: UNSHOWN });
  }

  /** Whether anything still shows. */
  get showing(): boolean {
    const counts = [this.shots, this.flashes, this.bits, this.stops, this.holes, this.scorches].map(
      (list) => list.length,
    );
    return counts.some((count) => count > 0);
  }

  /** Runs everything on by `seconds`: a shot strikes where it stops as its bolt arrives, or its tracer without one. */
  update(seconds: number, feel: Feel = FEEL): void {
    for (const shot of this.shots) {
      const arrives = lengthOf(shot) / (feel.bolt ? BOLT.speed : BALL.speed);
      if (!shot.struck && shot.age + seconds >= arrives) {
        shot.struck = true;
        this.strike(shot, feel);
      }
      shot.age += seconds;
      shot.boltAge = shot.boltAge === UNSHOWN ? 0 : shot.boltAge + seconds;
    }
    const fade = BALL.fade * feel.tracerLinger;
    this.shots = this.shots.filter(
      (shot) =>
        !shot.struck ||
        shot.age < lengthOf(shot) / BALL.speed + fade ||
        boltAt(lengthOf(shot), Math.floor(shot.boltAge / FRAME_S), feel.boltLinger),
    );
    for (const each of [...this.flashes, ...this.bits, ...this.stops, ...this.holes, ...this.scorches])
      each.age = each.age === UNSHOWN ? 0 : each.age + seconds;
    this.flashes = this.flashes.filter((flash) => flash.age < 4 * FRAME_S);
    this.bits = this.bits.filter((bit) => bit.age < bit.life);
    this.stops = this.stops.filter((stop) => stop.age < 2 * FRAME_S);
    this.holes = this.holes.filter((hole) => hole.age < KEPT_S * feel.holesLinger);
    this.scorches = this.scorches.filter((scorch) => scorch.age < SCORCH.lasts * feel.scorchLinger);
  }

  private strike(shot: Shot, feel: Feel): void {
    const { at: point, surface, facing } = shot.landing;
    if (!surface) return;
    this.stops.push({ at: point, facing, age: UNSHOWN });
    const way = unit(minus(point, shot.from));
    const ground = surface === 'ground';
    this.throw(point, way, ground ? THROWN.dust : THROWN.chips, ground ? 'dust' : 'chips', feel.thrownSpeed);
    this.throw(point, way, BURST, 'shot', feel.burstSpeed);
    this.scorches.push({ at: point, facing, age: UNSHOWN });
    if (this.scorches.length > SCORCH.most) this.scorches.shift();
    if (!ground) return;
    this.holes.push({ at: point, facing, age: UNSHOWN });
    if (this.holes.length > MOST_KEPT) this.holes.shift();
  }

  /** Bits thrown from `from` back the way `way` came, and up, `look`'s many at `look`'s speed times `faster`. */
  private throw(
    from: Point,
    way: Point,
    look: { readonly count: number; readonly speed: number; readonly life: number },
    ramp: Bit['ramp'],
    faster: number,
  ): void {
    const seed = ramp === 'shot' ? 1 : 0;
    for (let bit = 0; bit < look.count; bit++) {
      const random = (axis: number) => hashOf(from[0] * 97, from[1] * 89, bit, axis, seed);
      const speed = look.speed * faster * (0.6 + 0.8 * random(0));
      const velocity: Point = [
        (-way[0] + (random(1) - 0.5) * 1.6) * speed * 0.6,
        (-way[1] + (random(2) - 0.5) * 1.6) * speed * 0.6,
        (0.6 + random(3)) * speed,
      ];
      this.bits.push({ from, velocity, life: look.life * (0.7 + 0.6 * random(4)), ramp, age: UNSHOWN });
    }
  }

  /** Every shot's marks seen from `eye`, in `ramps`, as `feel` has them: what lies on the ground and the blocks
   *  first, then the lines, the flashes, the bits and the stars; the flashes, the head's glint and the lines' least
   *  and most held to `narrow` of their share of the eye's view, the share the view is zoomed to. */
  mesh(eye: Point, ramps: ShotRamps, feel: Feel = FEEL, narrow = 1): Float32Array {
    const out: number[] = [];
    if (feel.scorch)
      for (const scorch of this.scorches) {
        const step = Math.min(3, Math.floor((Math.max(0, scorch.age) / (SCORCH.lasts * feel.scorchLinger)) * 4));
        layFlat(out, SCORCHES[step] ?? (SCORCHES[0] as Sprite), ramps.scorch, scorch, eye);
      }
    if (feel.holes) for (const hole of this.holes) layFlat(out, HOLE, ramps.dust, hole, eye);
    for (const shot of this.shots) {
      if (feel.tracer) this.tracerMesh(out, eye, shot, ramps.shot, feel, narrow);
      if (feel.bolt) this.boltMesh(out, eye, shot, ramps.shot, feel, narrow);
    }
    for (const flash of this.flashes) this.flashMesh(out, eye, flash, ramps.shot, feel, narrow);
    for (const bit of this.bits) {
      if (!(bit.ramp === 'shot' ? feel.burst : feel.thrown)) continue;
      const time = Math.max(0, bit.age);
      const place: Point = add(add(bit.from, bit.velocity, time), [0, 0, -(GRAVITY * time * time) / 2]);
      const stop = 3 - Math.min(3, Math.floor((time / bit.life) * 4));
      const picture = BITS[stop];
      if (picture) layPicture(out, picture, ramps[bit.ramp], place, eye, { cell: CELL_M });
    }
    if (feel.star)
      for (const stop of this.stops) {
        const star = STOP_STARS[Math.floor(Math.max(0, stop.age) / FRAME_S + 1e-6)];
        const cell = (STOP_STAR_M * feel.starSize) / (star?.width ?? 1);
        if (star) layPicture(out, star, ramps.shot, stop.at, eye, { cell });
      }
    return new Float32Array(out);
  }

  /** A ball's line: its head raced out as a glint with a streak behind it and a thin trace back to the muzzle, both
   *  breaking up once the head arrives. */
  private tracerMesh(out: number[], eye: Point, shot: Shot, ramp: Ramp, feel: Feel, narrow: number): void {
    const length = lengthOf(shot);
    if (length < 1e-6) return;
    const along = (distance: number) => add(shot.from, minus(shot.landing.at, shot.from), distance / length);
    const head = Math.min(length, shot.age * BALL.speed);
    const arrives = length / BALL.speed;
    const kept = keptShare(shot.age - arrives, BALL.fade * feel.tracerLinger);
    if (kept <= 0) return;
    const tail = Math.max(0, head - BALL.streak * feel.tracerStreak);
    const strength = feel.tracerBrightness;
    for (const [layer, start] of [
      [TRACE, 0],
      [GLOW, tail],
      [CORE, tail],
    ] as const)
      for (const [low, high] of piecesAlong(start, head, kept))
        ribbon(out, eye, along(low), along(high), layer, ramp, strength, narrow);
    if (shot.age >= arrives) return;
    const place = along(head);
    // Kept its size on the screen as the view zooms, as the flash it leaves is: at the muzzle it would fill a lens.
    const cell = Math.max(HEAD_CELL.metres, Math.hypot(...minus(place, eye)) * HEAD_CELL.least) * narrow;
    layPicture(out, HEAD_GLINT, ramp, place, eye, { cell, strength });
  }

  /** The bolt: a hard line of the shot's light raced out from the muzzle, gone a few frames after it arrives. */
  private boltMesh(out: number[], eye: Point, shot: Shot, ramp: Ramp, feel: Feel, narrow: number): void {
    const length = lengthOf(shot);
    const now = length > 1e-6 && boltAt(length, Math.floor(Math.max(0, shot.boltAge) / FRAME_S), feel.boltLinger);
    if (!now) return;
    const along = (distance: number) => add(shot.from, minus(shot.landing.at, shot.from), distance / length);
    const wide = now.width * feel.boltWidth;
    for (const layer of [BOLT_BODY, BOLT_CORE])
      ribbon(
        out,
        eye,
        along(now.tail),
        along(now.head),
        {
          ...layer,
          width: layer.width * wide,
          least: layer.least * wide,
          most: layer.most * wide,
        },
        ramp,
        1,
        narrow,
      );
  }

  /** The muzzle's glow and flash in their held frames, each size held to a share of the eye's view. */
  private flashMesh(out: number[], eye: Point, flash: Flash, ramp: Ramp, feel: Feel, narrow: number): void {
    const frame = Math.floor(Math.max(0, flash.age) / FRAME_S + 1e-6);
    // How far off the muzzle stands as the view sees it, nearer as the view zooms.
    const seen = Math.hypot(...minus(flash.muzzle, eye)) * narrow;
    const held = (metres: number) => Math.min(metres, seen * MOST_VIEW) * feel.flashSize;
    const strength = feel.flashBrightness;
    if (frame < 2 && feel.glow) {
      const across = Math.min(GLOW_M, seen * GLOW_VIEW) * feel.glowSize;
      layPicture(out, GLOW_DISC, ramp, flash.muzzle, eye, { cell: across / GLOW_DISC.width });
    }
    if (frame < 2 && feel.flash) {
      const picture = FLASH_STARS[frame];
      const star = held(STAR_M) * (frame === 0 ? 1 : 0.7);
      if (picture) layPicture(out, picture, ramp, flash.muzzle, eye, { cell: star / picture.width, strength });
    }
    if (frame < 2 && feel.pool && flash.muzzle[2] - flash.ground <= POOL.highest)
      POOL.light.forEach((light, step) => {
        const rgb = ramp[step + 1] ?? ramp[3] ?? [1, 1, 1];
        const [inner, outer] = [(POOL.radius * (2 - step)) / 3, (POOL.radius * (3 - step)) / 3];
        const centre: Point = [flash.muzzle[0], flash.muzzle[1], flash.ground];
        const lit = light * feel.poolBrightness;
        groundRing(out, centre, inner, outer, [rgb[0] * lit, rgb[1] * lit, rgb[2] * lit, -1]);
      });
    // Tongues seen end on, the shot leaving straight away from the eye as at the sights, lie behind the star.
    const toEye = unit(minus(eye, flash.muzzle));
    const endOn = Math.abs(toEye[0] * flash.way[0] + toEye[1] * flash.way[1] + toEye[2] * flash.way[2]) > END_ON;
    if (frame === 1 && feel.flash && !endOn) {
      const length = held(TONGUES_M);
      const middle = add(flash.muzzle, flash.way, length / 2);
      layPicture(out, TONGUE_SPRITE, ramp, middle, eye, { cell: length / TONGUES.along, up: flash.way, strength });
    }
    if ((frame === 2 || frame === 3) && feel.sparks) {
      const cell = Math.min(STAR_M, seen * MOST_VIEW) / (2 * STAR_REACH + 1);
      for (let spark = 0; spark < SPARKS.count; spark++) {
        const off = (axis: number) => (hashOf(flash.seed, spark, axis) - 0.5) * 2 * SPARKS.spread;
        const way: Point = [flash.way[0] + off(0), flash.way[1] + off(1), flash.way[2] + off(2) + 0.1];
        const place = add(flash.muzzle, way, SPARKS.speed * feel.sparksSpeed * Math.max(0, flash.age));
        layPicture(out, BITS[BODY] as Sprite, ramp, place, eye, { cell });
      }
    }
  }
}

/** `picture` laid flat on the face `mark` stopped on, a hair off it, in `ramp`. */
function layFlat(out: number[], picture: Sprite, ramp: Ramp, mark: Stopped, eye: Point): void {
  const { at, facing } = mark;
  const lifted = add(at, facing, 0.01);
  const flat = Math.abs(facing[2]) > 0.9;
  const up: Point = flat ? [0, 1, 0] : [0, 0, 1];
  const right: Point = flat ? [1, 0, 0] : [facing[1], -facing[0], 0];
  layPicture(out, picture, ramp, lifted, eye, { cell: CELL_M, up, right });
}

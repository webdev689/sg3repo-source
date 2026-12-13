// The owner's shooting feel laid over No Shores' shot: each shot kicks the view up and a little aside on a spring that
// settles back to the aim held before it, shakes it for a moment, punches the rifle's picture back and lifts it,
// blooms the crosshair, and lights the hands and the rifle for a frame or two. The numbers are calls tuned to read
// strongly, each scaled by the panel's feel; a shot only ever moves the drawing, never where the player aims.
import type { Feel } from '../platform/testgroundFeel.ts';
import type { Kick } from './camera.ts';

const DEGREE = Math.PI / 180;
/** A frame of the drawing, 60 a second, as the shots' own frames are. */
const FRAME_S = 1 / 60;
const UNSHOWN = -1;

/** The view's kick: how far one shot turns it up at its peak (radians), how far its way leans off straight up to the
 *  right and the most one shot strays from that lean either way (radians), and its spring's rate. Critically damped,
 *  the spring peaks 1/rate after the shot (40 ms) and is back within a tenth of it by 200 ms. */
export const VIEW_KICK = { peak: 1.5 * DEGREE, lean: 8 * DEGREE, stray: 5 * DEGREE, rate: 25 } as const;
/** At the sights the view kicks this share as far; in third person the camera, a third. */
export const AIMED_SHARE = 0.6;
export const THIRD_SHARE = 1 / 3;
/** The shake: how far it jolts the view at its start (radians), dying away over how long (seconds). */
export const SHAKE = { most: 0.3 * DEGREE, lasts: 0.08 } as const;
/** The rifle's own kick in design pixels: its rise (No Shores' 2.5, made stronger) and its punch back along the line
 *  from the view's middle to its muzzle, home again on a spring of this rate (back within 70 ms). */
export const RIFLE_KICK = { rise: 4, punch: 3, rate: 60 } as const;
/** The crosshair's bloom from the hip: how far a shot spreads it (CSS pixels), the most it spreads, and how long it
 *  takes to fall back to about a third (seconds: the spread falls as e to the minus time over this). */
export const BLOOM = { spread: 3, most: 9, settle: 0.12 } as const;
/** The flash's light on the hands and the rifle, in each frame it lasts: the steps each texel climbs its own ramp,
 *  the share of texels shown in the shot's ramp at that step instead, and the steps the rifle's own glowing texels
 *  climb beyond. */
export const FLASH_LIGHT = { lift: [2, 1], tint: [0.25, 0], flare: 8 } as const;

/** One channel of a critically damped spring at `place` moving at `speed`, `seconds` on at `rate`: exact for any
 *  step, so a slow frame never throws it. */
export function critical(place: number, speed: number, rate: number, seconds: number): [number, number] {
  const fade = Math.exp(-rate * seconds);
  const carried = speed + rate * place;
  return [(place + carried * seconds) * fade, (speed - rate * carried * seconds) * fade];
}

/** A number from -1 to 1 for `parts`, the same each time. */
function strayOf(...parts: readonly number[]): number {
  let mixed = 0x9e3779b9;
  for (const part of parts) mixed = Math.imul(mixed ^ (Math.floor(part) | 0), 0x85ebca6b) ^ (mixed >>> 13);
  return (((mixed >>> 0) % 2001) - 1000) / 1000;
}

/** How a shot's light falls on what the eye holds this frame: steps up, share tinted, and the rifle's glow's steps. */
export interface Lit {
  readonly lift: number;
  readonly tint: number;
  readonly flare: number;
}
export const UNLIT: Lit = { lift: 0, tint: 0, flare: 0 };

/** The view's kick, shake and bloom and the flash's light, from the shots fired. */
export class ShotKick {
  private pitch: [number, number] = [0, 0];
  private yaw: [number, number] = [0, 0];
  private shakeAge = Infinity;
  private litAge = Infinity;
  private shots = 0;
  /** The crosshair's spread now, CSS pixels. */
  bloom = 0;

  /** A shot left the rifle, felt as `feel` has it. */
  shot(feel: Feel): void {
    this.shots += 1;
    if (feel.viewKick) {
      const rate = VIEW_KICK.rate * feel.viewKickSpeed;
      const speed = VIEW_KICK.peak * feel.viewKickStrength * Math.E * rate;
      const way = VIEW_KICK.lean + VIEW_KICK.stray * strayOf(this.shots);
      this.pitch[1] -= speed * Math.cos(way);
      this.yaw[1] += speed * Math.sin(way) * feel.viewKickSide;
    }
    if (feel.shake) this.shakeAge = UNSHOWN;
    if (feel.lit) this.litAge = UNSHOWN;
    if (feel.bloom) this.bloom = Math.min(BLOOM.most * feel.bloomSpread, this.bloom + BLOOM.spread * feel.bloomSpread);
  }

  /** Moves everything on by `seconds`, as `feel` has it. */
  update(seconds: number, feel: Feel): void {
    const rate = VIEW_KICK.rate * feel.viewKickSpeed;
    this.pitch = critical(...this.pitch, rate, seconds);
    this.yaw = critical(...this.yaw, rate, seconds);
    this.shakeAge = this.shakeAge === UNSHOWN ? 0 : this.shakeAge + seconds;
    this.litAge = this.litAge === UNSHOWN ? 0 : this.litAge + seconds;
    this.bloom *= Math.exp(-seconds / (BLOOM.settle * feel.bloomSettle));
    if (this.bloom < 0.05) this.bloom = 0;
  }

  /** The view's turn now, `share` of it (less at the sights and in third person): the kick, and the shake jolting a
   *  frame at a time. */
  kick(feel: Feel, share: number): Kick {
    const [pitch, yaw] = feel.viewKick ? [this.pitch[0], this.yaw[0]] : [0, 0];
    const lasts = SHAKE.lasts * feel.shakeLength;
    const left = feel.shake && this.shakeAge < lasts ? (1 - Math.max(0, this.shakeAge) / lasts) ** 2 : 0;
    const jolt = SHAKE.most * feel.shakeStrength * left;
    const frame = Math.floor(Math.max(0, this.shakeAge) / FRAME_S);
    return {
      yaw: (yaw + jolt * strayOf(this.shots, frame, 1)) * share,
      pitch: (pitch + jolt * strayOf(this.shots, frame, 2)) * share,
      ahead: 0,
    };
  }

  /** The flash's light on what the eye holds this frame, as `feel` has it. */
  lit(feel: Feel): Lit {
    const frame = Math.floor(Math.max(0, this.litAge) / FRAME_S);
    const [lift, tint] = [FLASH_LIGHT.lift[frame], FLASH_LIGHT.tint[frame]];
    if (!feel.lit || lift === undefined || tint === undefined) return UNLIT;
    return {
      lift: Math.round(lift * feel.litLift),
      tint: Math.min(1, tint * feel.litTint),
      flare: Math.round(FLASH_LIGHT.flare * Math.min(1, feel.litLift)),
    };
  }
}

/** The rifle's punch back: its distance along its way in design pixels, home on a critically damped spring. */
export class Punch {
  private place: [number, number] = [0, 0];

  punched(pixels: number): void {
    this.place[0] += pixels;
  }

  step(seconds: number): number {
    this.place = critical(...this.place, RIFLE_KICK.rate, seconds);
    return this.place[0];
  }
}

/** The punch's way on the design screen: out from the view's middle `middle` through the muzzle at `muzzle`, or
 *  straight down at the sights (a muzzle within `near` design pixels of the middle). */
export function punchWay(
  muzzle: readonly [number, number] | null,
  middle: readonly [number, number],
  near = 8,
): readonly [number, number] {
  if (!muzzle) return [0, 1];
  const [across, down] = [muzzle[0] - middle[0], muzzle[1] - middle[1]];
  const length = Math.hypot(across, down);
  return length < near ? [0, 1] : [across / length, down / length];
}

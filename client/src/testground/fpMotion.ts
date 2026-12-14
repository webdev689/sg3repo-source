// How the first person's hands move on the design screen, as No Shores' do: they bob with each step, sway behind the
// look as it turns and aside with the stride, sink out of sight and come back, the running arms swing with the
// stride, and a carried rifle comes up into its run.

/** The design screen every first-person picture is placed on, scaled to the canvas. */
export const DESIGN_WIDTH = 320;
export const DESIGN_HEIGHT = 200;

/** How far one step carries the body, metres; a stride is two. */
const STEP_M = 2.5;
/** The running arms' frames through one stride, and a carried rifle's. */
export const RUN_FRAMES = 8;
export const CARRY_FRAMES = 6;

/** The running arm's frame at `stride` metres run: the right arm's, or the left's half a stride behind. */
export function runFrameAt(stride: number, left: boolean): number {
  const turn = stride / (2 * STEP_M) + (left ? 0.5 : 0);
  return (((Math.round(turn * RUN_FRAMES) % RUN_FRAMES) + RUN_FRAMES) % RUN_FRAMES) | 0;
}

/** A carried rifle's frame at `stride` metres run. */
export function carryFrameAt(stride: number): number {
  const turn = stride / (2 * STEP_M) - 0.25;
  return Math.min(CARRY_FRAMES - 1, Math.floor((((turn % 1) + 1) % 1) * CARRY_FRAMES));
}

/** The rifle's lowering's frames, the forge's, from just off the ready to tipped down. */
export const LOWER_FRAMES = 4;

/** The lowering's frame for a rifle `weight` of the way down (0 up, 1 down), or null while it is all the way up. */
export const lowerFrameAt = (weight: number): number | null =>
  weight <= 0 ? null : Math.min(LOWER_FRAMES - 1, Math.floor(weight * LOWER_FRAMES));

/** The bob's depth in design pixels at a walk and at a run, and how quickly it comes and goes. */
const BOB = { walk: 2, run: 4, ease: 0.15 } as const;

/** The hands' bob: a dip each step, deeper at a run, easing out when they stop. */
export class Bob {
  private depth = 0;

  /** The drop in design pixels after `seconds`, at `stride` metres walked. */
  step(seconds: number, stride: number, moving: boolean, running: boolean): number {
    const target = !moving ? 0 : running ? BOB.run : BOB.walk;
    this.depth += (target - this.depth) * (1 - Math.exp(-Math.max(0, seconds) / BOB.ease));
    return (this.depth * (1 - Math.cos((2 * Math.PI * stride) / STEP_M))) / 2;
  }
}

/** The sway: how far it lags a radian a second of turning or tilting, at most, how quickly it catches up (seconds),
 *  and how far aside it swings once each two steps at a walk and at a run. */
const SWAY = { lag: 4, most: 12, ease: 0.1, walk: 2, run: 4 } as const;

/** The weapon's sway: it lags behind the look as it turns or tilts and settles as the look does, and swings aside with
 *  the steps, wider at a run, easing out when they stop. */
export class Sway {
  private x = 0;
  private y = 0;
  private depth = 0;
  private last: { readonly yaw: number; readonly pitch: number } | null = null;

  /** The sway (design pixels across and down) after `seconds`, the look as it is now (`look`), at `stride`. */
  step(
    seconds: number,
    look: { readonly yaw: number; readonly pitch: number },
    stride: number,
    moving: boolean,
    running: boolean,
  ): readonly [number, number] {
    const time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    const was = this.last ?? look;
    this.last = look;
    const rate = (now: number, then: number) =>
      time > 0 ? Math.atan2(Math.sin(now - then), Math.cos(now - then)) / time : 0;
    const lag = (speed: number) => Math.max(-SWAY.most, Math.min(SWAY.most, -speed * SWAY.lag));
    const ease = 1 - Math.exp(-time / SWAY.ease);
    this.x += (lag(rate(look.yaw, was.yaw)) - this.x) * ease;
    this.y += (lag(rate(look.pitch, was.pitch)) - this.y) * ease;
    const target = !moving ? 0 : running ? SWAY.run : SWAY.walk;
    this.depth += (target - this.depth) * (1 - Math.exp(-time / BOB.ease));
    return [this.x + this.depth * Math.sin((Math.PI * stride) / STEP_M), this.y];
  }
}

/** How quickly a gun comes into its carry at a run and out of it, a whole change a second times this, and how far it
 *  dips below the view as its hold changes. */
const CARRY = { ease: 5, dip: 70 } as const;

/** A rifle carried at a run: its weight eases up while running with the rifle loaded, and down otherwise. Past
 *  halfway the carry's frames show; the rifle dips most at the swap, so no picture changes in sight. */
export class Carry {
  weight = 0;

  step(seconds: number, wanted: boolean): void {
    const change = Math.max(0, Math.min(0.1, seconds)) * CARRY.ease;
    this.weight = Math.max(0, Math.min(1, this.weight + (wanted ? change : -change)));
  }

  get carried(): boolean {
    return this.weight >= 0.5;
  }

  /** The dip in design pixels. */
  get dip(): number {
    return CARRY.dip * (1 - Math.abs(2 * this.weight - 1));
  }
}

/** How far a weapon `lower` of the way out of sight (0 in hand, 1 gone) has sunk, design pixels: a smooth step over
 *  the screen's height. */
export function lowerDrop(lower: number): number {
  const share = Math.min(1, Math.max(0, lower));
  return share * share * (3 - 2 * share) * DESIGN_HEIGHT;
}

/** How far a picture whose own place is `quad`, `lifted` design pixels up by a kick, may sway by `sway` without an
 *  edge it is cut at (one off the screen's left, right or foot) coming into sight. Whether it is cut at the foot is
 *  judged where it stands unkicked; a kick lifting it past the room the forge drew below the screen is held back. */
export function swayed(
  quad: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  sway: readonly [number, number],
  lifted = 0,
): [number, number] {
  const [left, right] = [-quad.x, quad.x + quad.width - DESIGN_WIDTH];
  const below = quad.y + quad.height - DESIGN_HEIGHT;
  let across = sway[0];
  if (left >= 0) across = Math.min(across, left);
  if (right >= 0) across = Math.max(across, -right);
  return [across, below + lifted >= 0 ? Math.max(sway[1], -below) : sway[1]];
}

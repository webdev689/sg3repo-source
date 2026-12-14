// Aiming the rifle, held on the right button. In third person as No Shores aims: the camera eases over the right
// shoulder and zooms a little, and the figure faces ahead holding its shot's aimed frame. In first person down the
// sights, as the owner asked: the rifle rises through its raise to the fitted sight and the view zooms with it; let go,
// it lowers through the same frames backwards. A reload, a run or a weapon swap leaves the sights at once, and the
// rifle comes back up after them while the button is held.
import type { Sight } from '../platform/testground.ts';
import { AIM_PLACE } from '../platform/testgroundAim.ts';
import { FEEL } from './rifle.ts';

/** No Shores' third-person aim: the camera this far right of the head, back and up (metres), the view zoomed this
 *  much, easing there and back at this rate a second (`AIM` in its player camera). */
export const AIM = { ...AIM_PLACE, ease: 12 } as const;
/** How much each sight zooms the first-person view at the sights. The lead's calls, not the owner's. */
export const SIGHT_ZOOM: Readonly<Record<Sight, number>> = { iron: 1.3, reddot: 1.5, optic: 3 };
/** How much of its sway and bob the first-person rifle keeps at the sights: a quarter, so the sight sits nearly still
 *  on what it looks at. A call, not the owner's. */
export const STEADY_AIMED = 0.25;
/** The forge's first-person raise in frames, played at the rifle's own frames a second. */
export const AIM_FRAMES = { raise: 4 } as const;
/** The aimed shot's frame for each of the rifle's shot frames: at the sights, the shot leaving and settled going
 *  round while clicks keep coming, settled a frame more, then back at the sights. The forge draws the aimed shot in
 *  three (at the sights, the shot, settled) and the hip's in six; a frame past either's end holds its last. A call. */
export const AIMED_SHOT = [0, 1, 2, 2, 0, 0] as const;

/** The forge's first-person moves aimed with `sight`: its raise, its hold at the sights and its shot. */
export const aimMoves = (sight: Sight) =>
  ({ raise: `rifle_aim_in_${sight}`, hold: `rifle_aim_${sight}`, shot: `rifle_aim_shot_${sight}` }) as const;

/** How far into third person's aim a camera is, 0 to 1, eased toward aiming or not over `seconds`. */
export const aimEased = (share: number, aiming: boolean, seconds: number): number =>
  share + ((aiming ? 1 : 0) - share) * Math.min(1, Math.max(0, seconds) * AIM.ease);

/** What can hold the aim this frame: the button, the rifle in hand and ready, and nothing that leaves it. */
export interface Aiming {
  readonly held: boolean;
  readonly rifle: boolean;
  readonly reloading: boolean;
  readonly running: boolean;
}

export class Aim {
  /** How far into third person's aim the camera is, 0 to 1. */
  third = 0;
  /** How far the first-person rifle is raised to its sights, 0 at the hip to 1 at the sights. */
  raised = 0;
  /** Whether the aim is held now: the figure faces ahead, holding its aimed frame in third person. */
  holding = false;

  /** Moves the aim on by `seconds`. Third person keeps its aim through a reload, as No Shores' does. */
  step(seconds: number, aiming: Aiming): void {
    const ready = aiming.held && aiming.rifle && !aiming.running;
    this.holding = ready;
    this.third = aimEased(this.third, ready, seconds);
    if (!aiming.rifle || aiming.running || aiming.reloading) {
      this.raised = 0;
      return;
    }
    const pace = (FEEL.fps / AIM_FRAMES.raise) * Math.max(0, seconds);
    this.raised = Math.min(1, Math.max(0, this.raised + (aiming.held ? pace : -pace)));
  }

  /** At the sights, the rifle all the way up. */
  get atSights(): boolean {
    return this.raised >= 1;
  }

  /** The raise's frame for how far the rifle is up, or null at the hip or at the sights. */
  get raiseFrame(): number | null {
    if (this.raised <= 0 || this.raised >= 1) return null;
    return Math.min(AIM_FRAMES.raise - 1, Math.floor(this.raised * AIM_FRAMES.raise));
  }

  /** How far the first-person view is zoomed with `sight` fitted: with the rifle as it rises. */
  firstZoom(sight: Sight): number {
    return 1 + (SIGHT_ZOOM[sight] - 1) * this.raised;
  }

  /** The share of its sway and bob the first-person rifle keeps, steadier as it rises. */
  get steadiness(): number {
    return 1 - (1 - STEADY_AIMED) * this.raised;
  }
}

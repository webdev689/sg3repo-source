// Aiming the rifle, held on the right button, as it shows; combat holds the aim and raises the rifle. In third person
// as No Shores aims: the camera eases over the right shoulder and zooms a little, and the figure faces ahead holding
// its shot's aimed frame. In first person down the sights, as the owner asked: the rifle rises through its raise to
// the fitted sight and the view zooms with it; let go, it lowers through the same frames backwards.
import type { Sight } from '../platform/testground.ts';
import { AIM_PLACE } from '../platform/testgroundAim.ts';
import type { ArmsReading } from '../rules/combat.ts';

/** No Shores' third-person aim: the camera this far right of the head, back and up (metres), the view zoomed this
 *  much, easing there and back at this rate a second (`AIM` in its player camera). */
export const AIM = { ...AIM_PLACE, ease: 12 } as const;
/** How much each sight zooms the first-person view at the sights. The lead's calls, not the owner's. */
export const SIGHT_ZOOM: Readonly<Record<Sight, number>> = { iron: 1.3, reddot: 1.5, optic: 3 };
/** How much of its sway and bob the first-person rifle keeps at the sights: a quarter, so the sight sits nearly still
 *  on what it looks at. A call, not the owner's. */
export const STEADY_AIMED = 0.25;
/** The forge's first-person raise in frames, over the ticks combat raises the rifle in. */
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

/** The aim as the figure shows it: held now, the figure facing ahead; how far into third person's aim the camera is
 *  and how far the first-person rifle is raised to its sights, each 0 to 1; at the sights, the rifle all the way up;
 *  the raise's frame, null at the hip or at the sights; the first-person zoom with a sight fitted; and the share of
 *  its sway and bob the first-person rifle keeps, steadier as it rises. */
export interface AimView {
  readonly holding: boolean;
  readonly third: number;
  readonly raised: number;
  readonly atSights: boolean;
  readonly raiseFrame: number | null;
  firstZoom(sight: Sight): number;
  readonly steadiness: number;
}

/** How the aim of `arms` shows, third person's camera `third` into it. */
export function aimOf({ aim }: ArmsReading, third: number): AimView {
  const { holding, raised } = aim;
  const between = raised > 0 && raised < 1;
  return {
    holding,
    third,
    raised,
    atSights: raised >= 1,
    raiseFrame: between ? Math.min(AIM_FRAMES.raise - 1, Math.floor(raised * AIM_FRAMES.raise)) : null,
    firstZoom: (sight) => 1 + (SIGHT_ZOOM[sight] - 1) * raised,
    steadiness: 1 - (1 - STEADY_AIMED) * raised,
  };
}

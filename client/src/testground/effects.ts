// What the testground lays over the figure's swings and shots, as No Shores' attack feel does, each as the panel's
// feel sets it: the view's lean into the player's own swing as its blow lands, the figure's lunge into it (the eye
// carried half as far in first person), the blade's arcs in third person, and the rifle's shots, each fired from the
// muzzle as the frame drawn holds it, to the point under the crosshair.
import { type Palette, rampOf, type Rgb, unit } from '../forge/palette.ts';
import { FEEL, type Feel } from '../platform/testgroundFeel.ts';
import type { Block } from '../rules/walker.ts';
import type { Kick, Seen, Vec3 } from './camera.ts';
import { STILL } from './camera.ts';
import type { OverlayInks } from './crosshair.ts';
import { crosshairPoint, groundUnder } from './muzzles.ts';
import type { Player } from './player.ts';
import { Shots, type ShotRamps } from './shots.ts';
import { SwingArcs } from './swingArcs.ts';
import { leanOf, lungeOf, OWN_LUNGE_EYE, ViewKick } from './swingFeel.ts';

const NONE = { ahead: 0, down: 0 } as const;

/** The palette's steps each effect is drawn in, dark to white-hot: the arc in the blade's ember, the shot in the
 *  photon rifle's own ramp, dust off the slate field and chips off the gunmetal blocks; and the overlay's inks, the
 *  crosshair's white and its dark edge, the red dot's ember and its glow, and the optic's lines. Calls, not the
 *  owner's. */
export const STOPS = {
  arc: ['ember', [6, 9, 12, 15]],
  shot: ['photon', [6, 10, 13, 15]],
  dust: ['slate', [1, 5, 9, 13]],
  chips: ['gunmetal', [2, 6, 10, 14]],
} as const;
export const INKS = {
  ink: ['void', 15],
  edge: ['void', 0],
  dot: ['ember', 10],
  glow: ['ember', 8],
  lines: ['void', 1],
} as const;

/** Every colour the effects take from `palette`. */
export function inksOf(palette: Palette) {
  const stops = ([name, steps]: readonly [string, readonly number[]]) =>
    steps.map((step): Rgb => rampOf(palette, name)[step] ?? [0, 0, 0]);
  const units = (stop: readonly [string, readonly number[]]) =>
    stops(stop).map((rgb) => [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255] as const);
  const ink = ([name, step]: readonly [string, number]) => unit(palette, name, step);
  const overlay: OverlayInks = {
    ink: ink(INKS.ink),
    edge: ink(INKS.edge),
    dot: ink(INKS.dot),
    glow: ink(INKS.glow),
    lines: ink(INKS.lines),
  };
  const shots: ShotRamps = { shot: units(STOPS.shot), dust: units(STOPS.dust), chips: units(STOPS.chips) };
  return { arc: stops(STOPS.arc), shots, overlay };
}

export class Effects {
  feel: Feel = FEEL;
  private readonly arcs = new SwingArcs();
  private readonly shots = new Shots();
  private readonly kick = new ViewKick();
  /** A round left the rifle since the last frame was drawn: it is fired from the muzzle as the next is drawn. */
  private due = false;

  /** Takes what the figure did in a step `seconds` long. */
  stepped(seconds: number, player: Player): void {
    if (player.shotLeft) this.due = true;
    const striking = player.blade.striking;
    if (this.feel.kick && player.bladeLanded && striking) this.kick.push(leanOf(striking), this.feel.kickStrength);
    this.kick.update(seconds);
    this.shots.update(seconds);
  }

  /** How far the figure is driven into its blow now, ahead along its facing and down (metres). */
  lunge(player: Player): { readonly ahead: number; readonly down: number } {
    const [striking, elapsed] = [player.blade.striking, player.blade.elapsed];
    if (!this.feel.lunge || !striking || elapsed === null) return NONE;
    return lungeOf(striking, elapsed, this.feel.lungeDistance);
  }

  /** The view's kick: the lean, never turning it while a crosshair `sights` (so it stays where shots land), and the
   *  player's own lunge carrying the eye in first person. */
  viewKick(player: Player, sights: boolean): Kick {
    const push = this.feel.kick ? this.kick.now : STILL;
    const carried = player.firstPerson ? this.lunge(player).ahead * OWN_LUNGE_EYE : 0;
    return { yaw: sights ? 0 : push.yaw, pitch: sights ? 0 : push.pitch, ahead: push.ahead + carried };
  }

  /** Fires the round due, if one is, from `muzzle` (where the frame drawn holds it; none without one) to the point
   *  under the view's middle as `seen` sees it among `blocks`. */
  fire(muzzle: Vec3 | null, seen: Seen, blocks: readonly Block[]): void {
    if (!this.due) return;
    this.due = false;
    if (!muzzle) return;
    const { at, surface } = crosshairPoint(seen, blocks);
    this.shots.fire(muzzle, at, surface, groundUnder(muzzle, blocks));
  }

  /** The arcs' and the shots' vertices this frame, seen from `seen`'s eye, `seconds` after the last: the blade's blow
   *  begins or follows its arc at feet `feet`, drawn `mirrored`, facing `aim`, in third person only. */
  meshes(seconds: number, seen: Seen, player: Player, feet: Vec3, mirrored: boolean, aim: number, ramps: ShotRamps) {
    const { swings, striking, elapsed } = player.blade;
    if (player.firstPerson || !this.feel.arc) this.arcs.clear();
    else {
      const struck = striking && elapsed !== null ? { count: swings, direction: striking, elapsed } : null;
      this.arcs.seen(seconds, struck, feet, mirrored, aim);
    }
    const look = { brightness: this.feel.arcBrightness, trail: this.feel.arcTrail };
    return { arcs: this.arcs.mesh(seen.eye, look), marks: this.shots.mesh(seen.eye, ramps) };
  }
}

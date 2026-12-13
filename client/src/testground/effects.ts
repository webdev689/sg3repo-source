// What the testground lays over the figure's swings and shots, as No Shores' attack feel does, each as the panel's
// feel sets it: the view's lean into the player's own swing as its blow lands, the figure's lunge into it (the eye
// carried half as far in first person), the blade's arcs in third person, and the rifle's shots, each fired from the
// muzzle as the frame drawn holds it, to the point under the crosshair as it was when the shot left. Each shot then
// kicks and shakes the view, less at the sights and a third as much in third person, blooms the crosshair and
// lights what the eye holds.
import { type Palette, rampOf, type Rgb, unit } from '../forge/palette.ts';
import { FEEL, type Feel } from '../platform/testgroundFeel.ts';
import type { Block } from '../rules/walker.ts';
import type { Kick, Seen, Vec3 } from './camera.ts';
import { FIRST_FOV, STILL } from './camera.ts';
import type { OverlayInks } from './crosshair.ts';
import { crosshairPoint, groundUnder } from './muzzles.ts';
import type { Player } from './player.ts';
import { Shots, type ShotRamps } from './shots.ts';
import { bladeCourse, drawnWay, smearOf, SwingArcs } from './swingArcs.ts';
import { AIMED_SHARE, type Lit, ShotKick, THIRD_SHARE } from './shotKick.ts';
import { leanOf, lungeOf, OWN_LUNGE_EYE, ViewKick } from './swingFeel.ts';

const NONE = { ahead: 0, down: 0 } as const;

/** The palette's steps each effect is drawn in, dark to white-hot: the arc in the blade's ember, the shot in the
 *  photon rifle's own ramp, dust off the slate field, chips off the gunmetal blocks and the scorch in the darkest
 *  greys; and the overlay's inks, the crosshair's white and its dark edge, the red dot's ember and its ring's lower
 *  step, the optic's lines, and the rifle counter's bars in its own photon. Calls, not the owner's; the dot's vivid
 *  ember the lead's. */
export const STOPS = {
  arc: ['ember', [6, 9, 12, 15]],
  shot: ['photon', [6, 10, 13, 15]],
  dust: ['slate', [1, 5, 9, 13]],
  chips: ['gunmetal', [2, 6, 10, 14]],
  scorch: ['void', [0, 1, 3, 5]],
} as const;
export const INKS = {
  ink: ['void', 15],
  edge: ['void', 0],
  dot: ['ember', 11],
  glow: ['ember', 8],
  lines: ['void', 1],
  counter: ['photon', 11],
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
    counter: ink(INKS.counter),
  };
  const shots: ShotRamps = {
    shot: units(STOPS.shot),
    dust: units(STOPS.dust),
    chips: units(STOPS.chips),
    scorch: units(STOPS.scorch),
  };
  // A swing's smear in its arc's body colour, as No Shores' is.
  const [, body] = units(STOPS.arc);
  return { arc: stops(STOPS.arc), shots, overlay, smear: body ?? ([1, 1, 1] as const) };
}

export class Effects {
  feel: Feel = FEEL;
  /** The player asked for reduced motion: the view stays still, no kick, no shake and no lunge carrying the eye. */
  still = false;
  private readonly arcs = new SwingArcs();
  private readonly shots = new Shots();
  private readonly kick = new ViewKick();
  private readonly shot = new ShotKick();
  /** A round left the rifle since the last frame was drawn: it is fired from the muzzle as the next is drawn. */
  private due = false;

  /** Takes what the figure did in a step `seconds` long. */
  stepped(seconds: number, player: Player): void {
    if (player.shotLeft) this.due = true;
    const striking = player.blade.striking;
    if (this.feel.kick && player.bladeLanded && striking) this.kick.push(leanOf(striking), this.feel.kickStrength);
    this.kick.update(seconds);
    this.shot.update(seconds, this.feel);
    this.shots.update(seconds, this.feel);
  }

  /** How far the figure is driven into its blow now, ahead along its facing and down (metres). */
  lunge(player: Player): { readonly ahead: number; readonly down: number } {
    const [striking, elapsed] = [player.blade.striking, player.blade.elapsed];
    if (!this.feel.lunge || !striking || elapsed === null) return NONE;
    return lungeOf(striking, elapsed, this.feel.lungeDistance);
  }

  /** The view's kick: the lean, never turning it while a crosshair `sights` (so it stays where shots land), the
   *  player's own lunge carrying the eye in first person, and the shots' kick and shake, less as the rifle is raised
   *  to the sights and a third as much in third person. */
  viewKick(player: Player, sights: boolean): Kick {
    if (this.still) return STILL;
    const push = this.feel.kick ? this.kick.now : STILL;
    const carried = player.firstPerson ? this.lunge(player).ahead * OWN_LUNGE_EYE : 0;
    const share = player.firstPerson ? 1 + (AIMED_SHARE - 1) * player.aim.raised : THIRD_SHARE;
    const shot = this.shot.kick(this.feel, share);
    const [yaw, pitch] = sights ? [0, 0] : [push.yaw, push.pitch];
    return { yaw: yaw + shot.yaw, pitch: pitch + shot.pitch, ahead: push.ahead + carried };
  }

  /** The smear behind the figure's card this frame, figure pixels across an eye's right `right`, as its blow's
   *  strike is first drawn, its card `mirrored` and facing `aim`; none in first person, or with the arcs off. */
  smear(player: Player, mirrored: boolean, aim: number, right: readonly [number, number]): number | null {
    const { striking, elapsed } = player.blade;
    if (player.firstPerson || !this.feel.arc || !striking || elapsed === null) return null;
    return smearOf(bladeCourse(drawnWay(striking), mirrored, aim), elapsed, right);
  }

  /** How far the crosshair is bloomed, CSS pixels. */
  get bloom(): number {
    return this.feel.bloom ? this.shot.bloom : 0;
  }

  /** The flash's light on what the eye holds this frame. */
  get lit(): Lit {
    return this.shot.lit(this.feel);
  }

  /** Fires the round due, if one is, from `muzzle` (where the frame drawn holds it; none without one) to the point
   *  under the view's middle as `seen` sees it among `blocks`, then kicks: the kick shows from the next frame, so the
   *  shot lands where the crosshair was as it left. */
  fire(muzzle: Vec3 | null, seen: Seen, blocks: readonly Block[]): void {
    if (!this.due) return;
    this.due = false;
    if (muzzle) this.shots.fire(muzzle, crosshairPoint(seen, blocks), groundUnder(muzzle, blocks));
    this.shot.shot(this.feel);
  }

  /** The arcs' and the shots' vertices this frame, seen from `seen`'s eye, `seconds` after the last: the blade's blow
   *  begins or follows its arc at feet `feet`, drawn `mirrored`, facing `aim`, in third person only. In first person
   *  the muzzle's flash keeps its size on the screen as the view zooms, as the hands' pictures do. */
  meshes(seconds: number, seen: Seen, player: Player, feet: Vec3, mirrored: boolean, aim: number, ramps: ShotRamps) {
    const { swings, striking, elapsed } = player.blade;
    if (player.firstPerson || !this.feel.arc) this.arcs.clear();
    else {
      const struck = striking && elapsed !== null ? { count: swings, direction: striking, elapsed } : null;
      this.arcs.seen(seconds, struck, feet, mirrored, aim);
    }
    const look = { brightness: this.feel.arcBrightness, trail: this.feel.arcTrail };
    const narrow = player.firstPerson ? Math.tan(seen.fov / 2) / Math.tan(FIRST_FOV / 2) : 1;
    return { arcs: this.arcs.mesh(seen.eye, look), marks: this.shots.mesh(seen.eye, ramps, this.feel, narrow) };
  }
}

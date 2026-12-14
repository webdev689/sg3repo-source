// What the first person shows over the view: the forge's first-person pictures of the hands and what they hold, as
// No Shores' first person chooses them. Empty hands show only running, the arms swinging; the blade rests low and
// right of the crosshair and strikes from its own place; the rifle shows its shot, its reload, its carry at a run, its
// muzzle tipped down in the air or at a wall, and aimed its raise to the fitted sight, its hold there and its aimed
// shot. A weapon drawn or put away rises into sight or sinks out of it. Every picture bobs with the steps and sways.
import { BLADE, type Carry as WeaponCarry, RIFLE, type WeaponLayers } from '../forge/figure.ts';
import type { Sight, Weapon } from '../platform/testground.ts';
import { AIMED_SHOT, aimMoves } from './aim.ts';
import type { Direction } from './blade.ts';
import { Bob, Carry, carryFrameAt, lowerDrop, runFrameAt, Sway } from './fpMotion.ts';
import type { Feel } from '../platform/testgroundFeel.ts';
import { Recoil } from './rifle.ts';
import { Punch, RIFLE_KICK } from './shotKick.ts';

/** The forge's first-person moves this page shows, by what each is. */
export const FP_MOVES = {
  run: 'run',
  bladeRest: 'blade_idle',
  rifleShot: 'rifle_shot',
  rifleRun: 'rifle_run',
  rifleReload: 'rifle_reload',
  rifleLower: 'rifle_lower',
} as const;
/** The forge's first-person strike for each way a blow comes: No Shores' six strike pictures, in their order. */
const STRIKES: Readonly<Record<Direction, string>> = {
  down: 'blade_over',
  downLeft: 'blade_over_left',
  left: 'blade_side',
  right: 'blade_side_back',
  downRight: 'blade_over_right',
  up: 'blade_thrust',
};
/** The blade's strike in each way. */
export const strikeMove = (way: Direction): string => STRIKES[way];

/** How far below and right of its own place the blade rests, design pixels, clear of the crosshair (No Shores'). */
export const BLADE_REST = { down: 60, right: 40 } as const;

/** One picture on the design screen: the move and frame, the weapon's layer over the hands (null: the hands alone),
 *  whether it is mirrored for the left hand, and how far from its own place it is moved, design pixels. */
export interface FpPicture {
  readonly move: string;
  readonly frame: number;
  readonly weapon: string | null;
  readonly flip: boolean;
  readonly across: number;
  readonly down: number;
  /** Swayed with the look and the steps; the running arms are not. */
  readonly sways: boolean;
}

/** What the first person's pictures are chosen from this frame. */
export interface FpState {
  /** The weapon in hand, or coming to it or going from it, and how far out of sight it is (0 in hand, 1 gone). */
  readonly weapon: Weapon;
  readonly lower: number;
  readonly carry: WeaponCarry;
  readonly running: boolean;
  readonly stride: number;
  readonly blade: { readonly striking: Direction | null; readonly frame: number };
  /** The rifle's shot frame, its reload's frame, whether it is carried at a run, its lowering's frame (null: up), and
   *  how far its carry's dip and its kick move it down, design pixels. */
  readonly rifle: {
    readonly frame: number;
    readonly change: number | null;
    readonly carried: boolean;
    readonly lowered: number | null;
    readonly down: number;
  };
  /** The sight fitted, the raise's frame while the rifle rises or lowers, and whether it is at the sights. */
  readonly aim: { readonly sight: Sight; readonly frame: number | null; readonly atSights: boolean };
  /** Whether the first person draws a layer in a move. */
  readonly draws: (layer: string, move: string) => boolean;
}

/** The rifle's aimed picture, the move and frame, while it rises, lowers or stands at the sights; null at the hip. */
function aimedPicture(state: FpState): readonly [string, number] | null {
  const { sight, frame, atSights } = state.aim;
  const moves = aimMoves(sight);
  if (frame !== null) return [moves.raise, frame];
  if (!atSights) return null;
  const shot = state.rifle.frame;
  return shot > 0 ? [moves.shot, AIMED_SHOT[Math.min(AIMED_SHOT.length - 1, shot)] ?? 0] : [moves.hold, 0];
}

/** The weapon's layer as the first person draws it in `move`: through a draw or a holster the first of its moving
 *  layers drawn, else the one in hand. */
function weaponLayer(weapon: WeaponLayers, carry: WeaponCarry, move: string, state: FpState): string {
  if (carry !== 'moving') return weapon.held;
  return weapon.moving.find((layer) => state.draws(layer, move)) ?? weapon.held;
}

/** The pictures `state` shows, bottom first; their drop by the bob and the lowering is added by the caller. */
export function fpPictures(state: FpState): FpPicture[] {
  const lowered = lowerDrop(state.lower);
  if (state.weapon === 'blade') {
    const { striking, frame } = state.blade;
    const move = striking ? strikeMove(striking) : FP_MOVES.bladeRest;
    const rest = striking ? { across: 0, down: 0 } : { across: BLADE_REST.right, down: BLADE_REST.down };
    const weapon = weaponLayer(BLADE, state.carry, move, state);
    return [
      { move, frame: striking ? frame : 0, weapon, flip: false, ...rest, down: rest.down + lowered, sways: true },
    ];
  }
  if (state.weapon === 'rifle') {
    const { frame, change, carried, lowered: tipped } = state.rifle;
    const [move, shown] = carried
      ? [FP_MOVES.rifleRun, carryFrameAt(state.stride)]
      : change !== null
        ? [FP_MOVES.rifleReload, change]
        : tipped !== null
          ? [FP_MOVES.rifleLower, tipped]
          : (aimedPicture(state) ?? [FP_MOVES.rifleShot, frame]);
    const weapon = weaponLayer(RIFLE, state.carry, move, state);
    return [{ move, frame: shown, weapon, flip: false, across: 0, down: lowered + state.rifle.down, sways: true }];
  }
  if (!state.running) return [];
  return [false, true].map((left) => ({
    move: FP_MOVES.run,
    frame: runFrameAt(state.stride, left),
    weapon: null,
    flip: left,
    across: 0,
    down: 0,
    sways: false,
  }));
}

/** The first person's motion kept from frame to frame: the bob, the sway, the rifle's carry and its kick, its rise
 *  on No Shores' spring and its punch back, each in whole design pixels so the picture's pixels never swim. */
export class FpMotion {
  private readonly bob = new Bob();
  private readonly sway = new Sway();
  readonly carry = new Carry();
  private readonly recoil = new Recoil();
  private readonly punch = new Punch();
  /** The drop and the sway this frame, design pixels; the rifle's rise and how far back it is punched. */
  drop = 0;
  swayed: readonly [number, number] = [0, 0];
  rise = 0;
  back = 0;

  /** A shot left the rifle: it kicks, as `feel` has it. */
  kicked(feel: Feel): void {
    if (feel.rise) this.recoil.punch(RIFLE_KICK.rise * feel.riseStrength);
    if (feel.punch) this.punch.punched(RIFLE_KICK.punch * feel.punchStrength);
  }

  /** The punch's whole design pixels along `way` (across, down). */
  punched(way: readonly [number, number]): readonly [number, number] {
    return [Math.round(way[0] * this.back), Math.round(way[1] * this.back)];
  }

  /** Moves the motion on by `seconds`: walking or running at `stride`, the look as it is, the rifle carried where it
   *  is loaded at a run, the bob and the sway kept to `steady` of themselves (less at the sights). */
  step(
    seconds: number,
    look: { readonly yaw: number; readonly pitch: number },
    walk: { readonly stride: number; readonly moving: boolean; readonly running: boolean },
    carries: boolean,
    steady = 1,
  ): void {
    this.drop = this.bob.step(seconds, walk.stride, walk.moving, walk.running) * steady;
    const [across, down] = this.sway.step(seconds, look, walk.stride, walk.moving, walk.running);
    this.swayed = [across * steady, down * steady];
    this.carry.step(seconds, carries && walk.moving && walk.running);
    this.rise = Math.round(this.recoil.step(seconds));
    this.back = this.punch.step(seconds);
  }
}

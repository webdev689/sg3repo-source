// The move the figure plays and its frame, by No Shores' law for the player's figure, from how the walker holds the
// body and what the hands do: a move the panel plays first; over a lip, the mantle or the vault by how far through;
// in the air the jump by how fast it rises, or the fall; landing, the land; a draw or a holster; the blade's blow for
// its way, or the rifle's reload or shot, or its aimed frame held; then the walker's pose, with the weapon in hand's
// own rest, walk and run where the forge draws them. The rest and the walk loop at the pace the feet keep; every
// other move is played by progress.
import { runFrameSeconds, WALK_FRAME_SECONDS, walkFrameSeconds } from '../forge/views.ts';
import type { Weapon } from '../platform/testground.ts';
import type { ArmsReading } from '../rules/combat.ts';
import type { Pose } from '../rules/walker.ts';
import { armsOf } from './arms.ts';
import { bladeOf, type Direction, STRIKE_PACE } from './blade.ts';
import { SHOT_FRAMES } from './rifle.ts';

/** What the figure is doing, as its move is chosen. */
export interface Doing {
  readonly pose: Pose;
  /** A mantle's or a vault's progress, 0 to 1. */
  readonly progress: number;
  /** How fast it rises, metres a second: falling below 0. */
  readonly rising: number;
  readonly speed: number;
  /** How long it has been landing, seconds. */
  readonly landing: number;
  /** The weapon in hand and ready. */
  readonly ready: Weapon;
  /** A draw or a holster, or a move the panel plays: the move and how far through it. */
  readonly arming: { readonly move: string; readonly progress: number } | null;
  readonly act: { readonly move: string; readonly progress: number } | null;
  /** The blade's swing: its way, how far through and how far through its blow lands. */
  readonly blow: { readonly direction: Direction; readonly progress: number; readonly lands: number } | null;
  /** The rifle's shot as the first person shows it (the first person's frame of it), and its reload's progress. */
  readonly shot: number | null;
  readonly reload: number | null;
  /** Whether the rifle is aimed: the figure holds its shot's aimed frame. */
  readonly aimed?: boolean;
}

/** What the hands of `arms` are doing, as the move is chosen: the weapon ready, a draw or a holster, the blade's
 *  blow, the rifle's shot and reload, and whether it is aimed. */
export function handsDoing(arms: ArmsReading): Pick<Doing, 'ready' | 'arming' | 'blow' | 'shot' | 'reload' | 'aimed'> {
  const { ready, rifle, aim } = arms;
  const { striking, progress, lands } = bladeOf(arms);
  const rifleReady = ready === 'rifle';
  return {
    ready,
    arming: armsOf(arms).act,
    blow: striking && { direction: striking, progress: progress ?? 0, lands },
    shot: rifleReady && rifle.firing ? rifle.frame : null,
    reload: rifleReady ? rifle.reloading : null,
    aimed: rifleReady && aim.holding,
  };
}

/** A move to show: its name, and a fixed frame or how long each frame lasts as it loops. */
export interface Shown {
  readonly move: string;
  readonly frame: number | null;
  readonly frameSeconds: number;
}

/** The weapon's own moves at rest, walking and running. */
const KITS: Readonly<Record<Weapon, { readonly idle: string; readonly walk: string; readonly run: string }>> = {
  none: { idle: 'idle', walk: 'walk', run: 'run' },
  blade: { idle: 'blade_idle', walk: 'blade_walk', run: 'blade_run' },
  rifle: { idle: 'rifle_ready', walk: 'rifle_walk', run: 'rifle_run' },
};
/** The blade's blows for each way: down the overhead, up the thrust, any other the side cut. */
const BLOWS: Readonly<Record<Direction, string>> = {
  down: 'blade_over',
  up: 'blade_thrust',
  downLeft: 'blade_side',
  left: 'blade_side',
  right: 'blade_side',
  downRight: 'blade_side',
};
/** The rifle's shot's frame held while it is aimed: the one before its first round leaves (No Shores' `loose - 1`). */
export const AIMED_FRAME = 1;
/** The forge's blows: nine frames, the blade landing on the fifth. */
const BLOW = { frames: 9, lands: 4 } as const;
/** How long the landing lasts, seconds: the walker's settle. */
export const LANDING_SECONDS = 0.1;

/** The jump's frame in the air by how fast the body rises: rising, at the top, falling. */
export const jumpFrame = (rising: number) => (rising > 1.5 ? 0 : rising < -1.5 ? 2 : 1);

/** How far through its wind-up's frames, 0 to 1, a blow `progress` through its swing is, landing at `lands`. */
function woundUp(progress: number, lands: number): number {
  const start = lands * (1 - STRIKE_PACE.windup);
  return Math.max(0, (progress - start) / Math.max(lands - start, 1e-6));
}

/** A blow's frame `progress` through its swing: the frames before the landing one through the wind-up, the landing
 *  one as it lands, the rest over the follow-through, the last held. */
export function blowFrame(progress: number, lands: number): number {
  const now = Math.max(0, progress);
  if (lands > 0 && now < lands) return Math.min(BLOW.lands - 1, Math.floor(woundUp(now, lands) * BLOW.lands));
  const recover = lands * STRIKE_PACE.recover;
  if (!(recover > 0)) return BLOW.frames - 1;
  return Math.min(BLOW.frames - 1, BLOW.lands + Math.floor(((now - lands) / recover) * (BLOW.frames - BLOW.lands)));
}

/** The frame of a stroke `span` frames long at `progress` through its swing: run through the wind-up to land the
 *  last on the blow, held through the follow-through. */
export function strokeFrame(progress: number, lands: number, span: number): number {
  if (span <= 1 || progress >= lands) return span - 1;
  return Math.floor(woundUp(progress, lands) * (span - 1));
}

/** The move `doing` shows, `frames` saying how many frames the forge draws of a move for the figure (0: none). */
export function shownMove(doing: Doing, frames: (move: string) => number): Shown {
  const has = (move: string) => frames(move) > 0;
  const byProgress = (move: string, progress: number): Shown => ({
    move,
    frame: Math.max(0, Math.min(frames(move) - 1, Math.floor(progress * frames(move)))),
    frameSeconds: 0,
  });
  const loop = (move: string, frameSeconds: number): Shown => ({ move, frame: null, frameSeconds });
  const moving = doing.pose === 'walk' || doing.pose === 'run' || doing.pose === 'crouch_walk';
  // On the move, an action plays its own walking twin where the forge draws one.
  const moved = (move: string) => (moving && has(`${move}_walk`) ? `${move}_walk` : move);
  if (doing.act) return byProgress(doing.act.move, doing.act.progress);
  const over = doing.pose === 'mantle' || doing.pose === 'vault';
  if (over && has(doing.pose)) return byProgress(doing.pose, doing.progress);
  if (doing.pose === 'fall' && has('fall')) return loop('fall', WALK_FRAME_SECONDS);
  if ((doing.pose === 'jump' || doing.pose === 'fall') && has('jump'))
    return { move: 'jump', frame: Math.min(frames('jump') - 1, jumpFrame(doing.rising)), frameSeconds: 0 };
  if (doing.pose === 'land' && has('land')) return byProgress('land', doing.landing / LANDING_SECONDS);
  if (doing.arming) return byProgress(moved(doing.arming.move), doing.arming.progress);
  const { blow } = doing;
  if (blow && doing.ready === 'blade') {
    const struck = BLOWS[blow.direction];
    // Its frames played, a blow struck on the move walks on while the swing runs out.
    const played = blow.progress >= blow.lands * (1 + STRIKE_PACE.recover);
    if (has(struck) && !(moving && played)) {
      const move = moved(struck);
      return { move, frame: Math.min(frames(move) - 1, blowFrame(blow.progress, blow.lands)), frameSeconds: 0 };
    }
    if (!has(struck) && has('blade_attack')) {
      const strokes = frames('blade_attack') >= 6 ? 2 : 1;
      const span = Math.floor(frames('blade_attack') / strokes);
      return { move: 'blade_attack', frame: strokeFrame(blow.progress, blow.lands, span), frameSeconds: 0 };
    }
  }
  if (doing.ready === 'rifle' && doing.reload !== null && has('rifle_reload'))
    return byProgress(moved('rifle_reload'), doing.reload);
  if (doing.ready === 'rifle' && doing.shot !== null && has('rifle_shot')) {
    const frame = SHOT_FRAMES[Math.min(SHOT_FRAMES.length - 1, doing.shot)] ?? 0;
    return { move: moved('rifle_shot'), frame: Math.min(frames(moved('rifle_shot')) - 1, frame), frameSeconds: 0 };
  }
  if (doing.ready === 'rifle' && doing.aimed && has('rifle_shot')) {
    const move = moved('rifle_shot');
    return { move, frame: Math.min(frames(move) - 1, AIMED_FRAME), frameSeconds: 0 };
  }
  if (doing.pose === 'crouch' && has('crouch')) return loop('crouch', WALK_FRAME_SECONDS);
  if (doing.pose === 'crouch_walk' && has('crouch_walk')) return loop('crouch_walk', walkFrameSeconds(doing.speed));
  const kit = KITS[doing.ready];
  if (doing.pose === 'run') {
    if (has(kit.run)) return loop(kit.run, runFrameSeconds(doing.speed));
    if (has('run')) return loop('run', runFrameSeconds(doing.speed));
  }
  if (moving) return loop(has(kit.walk) ? kit.walk : 'walk', walkFrameSeconds(doing.speed));
  return loop(has(kit.idle) ? kit.idle : 'idle', WALK_FRAME_SECONDS);
}

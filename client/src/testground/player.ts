// The testground's figure as it plays, apart from its drawing: dressed by the panel and the keys, and moved a tick at
// a time to the fighter the room's link predicts, its body and its arms (the weapon drawn, swung, fired, aimed and
// reloaded, as combat steps them), with the move and frame it shows chosen from all of it. The look turns it to face
// where it strikes, shoots or aims, as No Shores' figure does; else it faces where it last moved.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import type { Figure } from '../forge/figure.ts';
import { Loop } from '../forge/views.ts';
import type { Ask, Dress, Shown, Sight } from '../platform/testground.ts';
import { type ArmsReading, type Fighter, readArms } from '../rules/combat.ts';
import { type Reading, readBody } from '../rules/walker.ts';
import { type AimView, aimEased, aimOf } from './aim.ts';
import { type ArmsView, armsOf, carriedBy } from './arms.ts';
import { type BladeView, bladeOf } from './blade.ts';
import type { Controls } from './controls.ts';
import type { FpState } from './firstPerson.ts';
import { handsDoing, shownMove } from './moves.ts';
import { type RifleView, rifleOf } from './rifle.ts';

const TICK_SECONDS = 1 / TICK_HZ;

/** How long each frame of a move the panel plays lasts, seconds (No Shores' testground's). */
export const ACT_FRAME_SECONDS = 0.2;

/** What the figure stands as before the panel says otherwise: mid skin, in the patrol's watch suit and its helmet. */
export const FIRST_DRESS: Dress = { body: 'unisex', skin: 'skin_mid', outfit: 'usc_patrol', helmet: true };

/** The body as the walker reads it, and how fast it rises, metres a second: falling below 0. */
export interface Walked extends Reading {
  readonly rising: number;
}

/** The sight on the rifle's rail before the panel fits another: a test switch's start, not game design. */
export const FIRST_SIGHT: Sight = 'iron';

/** What the arms did over a frame's ticks: a blow landed, a round's shot showed, the trigger let a round go. */
interface Did {
  landed: boolean;
  shot: boolean;
  pulled: boolean;
}

const NOTHING_DONE: Readonly<Did> = { landed: false, shot: false, pulled: false };

export class Player {
  dress: Dress = FIRST_DRESS;
  firstPerson = false;
  sight: Sight = FIRST_SIGHT;
  walked: Walked;
  /** Metres walked, which the steps' bob and the running arms keep time by. */
  stride = 0;
  private fighter: Fighter;
  private read: ArmsReading;
  private readonly framesOf: (body: string, move: string) => number;
  private act: { readonly move: string; elapsed: number; readonly seconds: number } | null = null;
  private landing = 0;
  /** How far into third person's aim the camera is, 0 to 1, eased on the page. */
  private third = 0;
  private readonly loop = new Loop();
  private shownMove = { move: 'idle', frame: 0 };
  /** What the arms did over the ticks since the last frame, and over the last frame's. */
  private doing: Did = { ...NOTHING_DONE };
  private done: Readonly<Did> = NOTHING_DONE;

  /** A figure standing as `fighter` where it starts, whose moves have as many frames as `framesOf` says. */
  constructor(fighter: Fighter, framesOf: (body: string, move: string) => number) {
    [this.fighter, this.framesOf] = [fighter, framesOf];
    this.walked = { ...readBody(fighter), rising: 0 };
    this.read = readArms(fighter);
  }

  /** The arms as the figure shows them. */
  get arms(): ArmsView {
    return armsOf(this.read);
  }

  get blade(): BladeView {
    return bladeOf(this.read);
  }

  get rifle(): RifleView {
    return rifleOf(this.read);
  }

  get aim(): AimView {
    return aimOf(this.read, this.third);
  }

  /** The figure as the panel shows it. */
  get shown(): Shown {
    return { dress: this.dress, weapon: this.read.wanted, firstPerson: this.firstPerson, sight: this.sight };
  }

  /** The panel's ask: all but the weapon wanted, which the controls ask of combat. */
  asked(ask: Exclude<Ask, { kind: 'arm' }>): void {
    if (ask.kind === 'dress') this.dress = { ...this.dress, ...ask.dress };
    else if (ask.kind === 'person') this.firstPerson = ask.first;
    else if (ask.kind === 'sight') this.sight = ask.sight;
    else if (ask.kind === 'play') this.play(ask.move);
  }

  /** Plays `move` once where the figure stands, at the panel's pace. */
  play(move: string): void {
    const frames = this.framesOf(this.dress.body, move);
    if (frames > 0) this.act = { move, elapsed: 0, seconds: frames * ACT_FRAME_SECONDS };
  }

  /** The keys pressed this frame that are the page's alone: whose eyes, and the helmet. */
  keyed(controls: Controls): void {
    if (controls.wasPressed('person')) this.firstPerson = !this.firstPerson;
    if (controls.wasPressed('helmet')) this.dress = { ...this.dress, helmet: !this.dress.helmet };
  }

  /** Moves the figure a tick on, to `fighter`, the fighter after it: none, or the one it stands as already, while no
   *  tick moved it. */
  moved(fighter: Fighter | null): void {
    if (!fighter || fighter === this.fighter) return;
    this.fighter = fighter;
    const read = readBody(fighter);
    this.walked = { ...read, rising: (read.z - this.walked.z) / TICK_SECONDS };
    this.stride += this.walked.speed * TICK_SECONDS;
    this.read = readArms(fighter);
    const { landed, shot, pulled } = this.read.did;
    this.doing = {
      landed: this.doing.landed || landed,
      shot: this.doing.shot || shot,
      pulled: this.doing.pulled || pulled,
    };
  }

  /** Moves everything but the fighter `seconds` on: what its arms did over the ticks since the last frame shows. */
  step(seconds: number): void {
    [this.done, this.doing] = [this.doing, { ...NOTHING_DONE }];
    this.landing = this.walked.pose === 'land' ? this.landing + seconds : 0;
    this.third = aimEased(this.third, this.read.aim.holding, seconds);
    if (this.act) {
      this.act.elapsed += seconds;
      if (this.act.elapsed >= this.act.seconds) this.act = null;
    }
    const doing = {
      pose: this.walked.pose,
      progress: this.walked.progress,
      rising: this.walked.rising,
      speed: this.walked.speed,
      landing: this.landing,
      act: this.act && { move: this.act.move, progress: this.act.elapsed / this.act.seconds },
      ...handsDoing(this.read),
    };
    const shown = shownMove(doing, (move) => this.framesOf(this.dress.body, move));
    const frames = this.framesOf(this.dress.body, shown.move);
    const frame = shown.frame ?? this.loop.frame(frames, seconds, shown.frameSeconds);
    this.shownMove = { move: shown.move, frame: Math.max(0, Math.min(frames - 1, frame)) };
  }

  /** Whether a round's shot showed this frame. */
  get shotLeft(): boolean {
    return this.done.shot;
  }

  /** Whether the blade's blow landed this frame: the view leans into it. */
  get bladeLanded(): boolean {
    return this.done.landed;
  }

  /** Whether the trigger let a round go this frame: the view kicks as it is pulled. */
  get pulledTrigger(): boolean {
    return this.done.pulled;
  }

  /** The move and frame the figure shows. */
  get move(): { readonly move: string; readonly frame: number } {
    return this.shownMove;
  }

  /** The way the figure faces: the look's while it strikes, shoots or aims, else where it last moved. */
  facing(yaw: number): number {
    const { swing, rifle, aim } = this.read;
    return swing !== null || rifle.firing || aim.holding ? yaw : this.walked.facing;
  }

  /** The figure as the forge stacks it: its body, what it wears, and both weapons where each is. */
  get figure(): Figure {
    const { body, outfit, helmet } = this.dress;
    return { body, outfit, helmet, carried: carriedBy(this.arms), sight: this.sight };
  }

  /** What the first person's pictures are chosen from, `rifleDown` the rifle's carry dip and kick, `draws` whether
   *  the first person draws a layer in a move. */
  firstPersonState(rifleDown: number, carried: boolean, draws: FpState['draws']): FpState {
    const [arms, blade, rifle, aim] = [this.arms, this.blade, this.rifle, this.aim];
    const moving = arms.act;
    const weapon = moving ? (moving.move.startsWith('blade') ? 'blade' : 'rifle') : arms.ready;
    const lower = !moving ? 0 : moving.move.endsWith('_draw') ? 1 - moving.progress : moving.progress;
    const pose = this.walked.pose;
    return {
      weapon,
      lower,
      carry: weapon === 'none' ? 'stowed' : arms.carryOf(weapon),
      running: pose === 'run',
      stride: this.stride,
      blade: { striking: blade.striking, frame: blade.frame },
      rifle: { frame: rifle.frame, change: rifle.changeFrame, carried, down: rifleDown },
      aim: { sight: this.sight, frame: aim.raiseFrame, atSights: aim.atSights },
      draws,
    };
  }
}

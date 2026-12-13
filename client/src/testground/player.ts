// The testground's figure as it plays, apart from its drawing: dressed and armed by the panel and the keys, moved by
// the walker a tick at a time, its weapon drawn, swung, fired and reloaded, and the move and frame it shows chosen
// from all of it. The look turns it to face where it strikes or shoots, as No Shores' figure does; else it faces
// where it last moved.
import { TICK_HZ } from '../../../generated/messages/ts/layout.ts';
import { BLADE, type Figure, RIFLE } from '../forge/figure.ts';
import { Loop } from '../forge/views.ts';
import type { Ask, Dress, Shown } from '../platform/testground.ts';
import { Arms } from './arms.ts';
import { Blade } from './blade.ts';
import type { Controls } from './controls.ts';
import type { FpState } from './firstPerson.ts';
import { shownMove } from './moves.ts';
import { type Body, type Held, type Reading, readBody, type Walker } from '../rules/walker.ts';
import { Rifle } from './rifle.ts';

const TICK_SECONDS = 1 / TICK_HZ;

/** How long each frame of a move the panel plays lasts, seconds (No Shores' testground's). */
export const ACT_FRAME_SECONDS = 0.2;

/** What the figure stands as before the panel says otherwise: the man, mid skin, in the patrol outfit and helmet. */
export const FIRST_DRESS: Dress = { body: 'man', skin: 'skin_mid', outfit: true, helmet: true };

/** The body as the walker reads it, and how fast it rises, metres a second: falling below 0. */
export interface Walked extends Reading {
  readonly rising: number;
}

export class Player {
  dress: Dress = FIRST_DRESS;
  firstPerson = false;
  walked: Walked;
  /** Metres walked, which the steps' bob and the running arms keep time by. */
  stride = 0;
  readonly arms: Arms;
  readonly blade = new Blade();
  readonly rifle = new Rifle();
  private readonly walker: Walker;
  private body: Body;
  private readonly framesOf: (body: string, move: string) => number;
  private act: { readonly move: string; elapsed: number; readonly seconds: number } | null = null;
  private landing = 0;
  private readonly loop = new Loop();
  private shownMove = { move: 'idle', frame: 0 };
  private shot = false;

  /** A figure moved by `walker`, its body `body` where it starts, whose moves have as many frames as `framesOf`
   *  says. */
  constructor(walker: Walker, body: Body, framesOf: (body: string, move: string) => number) {
    [this.walker, this.body, this.framesOf] = [walker, body, framesOf];
    this.walked = { ...readBody(body), rising: 0 };
    this.arms = new Arms((move) => this.framesOf(this.dress.body, move));
  }

  /** The figure as the panel shows it. */
  get shown(): Shown {
    return { dress: this.dress, weapon: this.arms.shown, firstPerson: this.firstPerson };
  }

  /** The panel's ask. */
  asked(ask: Ask): void {
    if (ask.kind === 'dress') this.dress = { ...this.dress, ...ask.dress };
    else if (ask.kind === 'arm') this.arms.wanted = ask.weapon;
    else if (ask.kind === 'person') this.firstPerson = ask.first;
    else this.play(ask.move);
  }

  /** Plays `move` once where the figure stands, at the panel's pace. */
  play(move: string): void {
    const frames = this.framesOf(this.dress.body, move);
    if (frames > 0) this.act = { move, elapsed: 0, seconds: frames * ACT_FRAME_SECONDS };
  }

  /** The keys pressed this frame: whose eyes, the weapons, the helmet and the reload. */
  keyed(controls: Controls): void {
    if (controls.wasPressed('person')) this.firstPerson = !this.firstPerson;
    if (controls.wasPressed('blade')) this.arms.toggled('blade');
    if (controls.wasPressed('rifle')) this.arms.toggled('rifle');
    if (controls.wasPressed('ready')) this.arms.readied();
    if (controls.wasPressed('helmet')) this.dress = { ...this.dress, helmet: !this.dress.helmet };
    if (controls.wasPressed('reload') && this.arms.ready === 'rifle') this.rifle.reload();
  }

  /** Moves the figure on: `ticks` of the walker with `held` held, then everything else `seconds` on. */
  step(seconds: number, ticks: number, held: Held, controls: Controls): void {
    for (let tick = 0; tick < ticks; tick++) {
      this.body = this.walker.step(this.body, held);
      const read = readBody(this.body);
      this.walked = { ...read, rising: (read.z - this.walked.z) / TICK_SECONDS };
      this.stride += this.walked.speed * TICK_SECONDS;
    }
    this.landing = this.walked.pose === 'land' ? this.landing + seconds : 0;
    this.arms.step(seconds);
    const ready = this.arms.ready;
    if (ready !== 'blade') this.blade.cancel();
    this.blade.update(
      seconds,
      ready === 'blade' && controls.wasPressed('swing'),
      ready === 'blade' && controls.isHeld('swing'),
    );
    if (ready === 'rifle' && controls.wasPressed('fire')) this.rifle.fire();
    this.shot = this.rifle.step(seconds);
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
      ready,
      arming: this.arms.act,
      act: this.act && { move: this.act.move, progress: this.act.elapsed / this.act.seconds },
      blow: this.blade.striking && {
        direction: this.blade.striking,
        progress: this.blade.progress ?? 0,
        lands: this.blade.lands,
      },
      shot: ready === 'rifle' && this.rifle.firing ? this.rifle.frame : null,
      reload: ready === 'rifle' ? this.rifle.reloading : null,
    };
    const shown = shownMove(doing, (move) => this.framesOf(this.dress.body, move));
    const frames = this.framesOf(this.dress.body, shown.move);
    const frame = shown.frame ?? this.loop.frame(frames, seconds, shown.frameSeconds);
    this.shownMove = { move: shown.move, frame: Math.max(0, Math.min(frames - 1, frame)) };
  }

  /** Whether a round's shot showed this frame. */
  get shotLeft(): boolean {
    return this.shot;
  }

  /** The move and frame the figure shows. */
  get move(): { readonly move: string; readonly frame: number } {
    return this.shownMove;
  }

  /** The way the figure faces: the look's while it strikes or shoots, else where it last moved. */
  facing(yaw: number): number {
    const acting = this.blade.striking !== null || this.rifle.firing;
    return acting ? yaw : this.walked.facing;
  }

  /** The figure as the forge stacks it: its body, what it wears, and both weapons where each is. */
  get figure(): Figure {
    const { body, outfit, helmet } = this.dress;
    const carried = [
      { weapon: BLADE, carry: this.arms.carryOf('blade') },
      { weapon: RIFLE, carry: this.arms.carryOf('rifle') },
    ];
    return { body, outfit, helmet, carried };
  }

  /** What the first person's pictures are chosen from, `rifleDown` the rifle's carry dip and kick, `draws` whether
   *  the first person draws a layer in a move. */
  firstPersonState(rifleDown: number, carried: boolean, draws: FpState['draws']): FpState {
    const moving = this.arms.act;
    const weapon = moving ? (moving.move.startsWith('blade') ? 'blade' : 'rifle') : this.arms.ready;
    const lower = !moving ? 0 : moving.move.endsWith('_draw') ? 1 - moving.progress : moving.progress;
    const pose = this.walked.pose;
    return {
      weapon,
      lower,
      carry: weapon === 'none' ? 'stowed' : this.arms.carryOf(weapon),
      running: pose === 'run',
      stride: this.stride,
      blade: { striking: this.blade.striking, frame: this.blade.frame },
      rifle: { frame: this.rifle.frame, change: this.rifle.changeFrame, carried, down: rifleDown },
      draws,
    };
  }
}

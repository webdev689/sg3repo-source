// The testground's figure as it plays, apart from its drawing: dressed and armed by the panel and the keys, moved a
// tick at a time to the walker's body the room's link predicts, its weapon drawn, swung, fired, aimed and reloaded,
// and the move and frame it shows chosen from all of it. The look turns it to face where it strikes, shoots or aims,
// as No Shores' figure does; else it faces where it last moved. A click with the hands empty draws the last weapon
// held, and a click while a weapon comes to hand is kept and swings or fires as it arrives, as No Shores' drawing
// click and swap click do.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { BLADE, type Figure, RIFLE } from '../forge/figure.ts';
import { Loop } from '../forge/views.ts';
import type { Ask, Dress, Shown, Sight } from '../platform/testground.ts';
import { Aim } from './aim.ts';
import { Arms } from './arms.ts';
import { Blade } from './blade.ts';
import type { Controls } from './controls.ts';
import type { FpState } from './firstPerson.ts';
import { Carry, lowerFrameAt } from './fpMotion.ts';
import { shownMove } from './moves.ts';
import { type Body, type Reading, readBody } from '../rules/walker.ts';
import { Rifle } from './rifle.ts';

const TICK_SECONDS = 1 / TICK_HZ;

/** How long each frame of a move the panel plays lasts, seconds (No Shores' testground's). */
export const ACT_FRAME_SECONDS = 0.2;

/** What the figure stands as before the panel says otherwise: mid skin, in the patrol's watch suit and its helmet. */
export const FIRST_DRESS: Dress = {
  body: 'unisex',
  skin: 'skin_mid',
  hair: 'crop',
  outfit: 'usc_patrol',
  helmet: true,
};

/** The body as the walker reads it, and how fast it rises, metres a second: falling below 0. */
export interface Walked extends Reading {
  readonly rising: number;
}

/** The sight on the rifle's rail before the panel fits another: a test switch's start, not game design. */
export const FIRST_SIGHT: Sight = 'iron';

export class Player {
  dress: Dress = FIRST_DRESS;
  firstPerson = false;
  sight: Sight = FIRST_SIGHT;
  walked: Walked;
  /** Metres walked, which the steps' bob and the running arms keep time by. */
  stride = 0;
  readonly arms: Arms;
  readonly blade = new Blade();
  readonly rifle = new Rifle();
  readonly aim = new Aim();
  /** How far the first person's rifle is lowered, 0 up to 1 down, eased as its carry at a run is. */
  readonly lowered = new Carry();
  private body: Body;
  private readonly framesOf: (body: string, move: string) => number;
  private act: { readonly move: string; elapsed: number; readonly seconds: number } | null = null;
  private landing = 0;
  private readonly loop = new Loop();
  private shownMove = { move: 'idle', frame: 0 };
  private shot = false;
  private pulled = false;
  private landed = false;
  /** A click heard while a weapon came to hand, kept until it arrives. */
  private kept: 'swing' | 'fire' | null = null;

  /** A figure standing as `body` where it starts, whose moves have as many frames as `framesOf` says. */
  constructor(body: Body, framesOf: (body: string, move: string) => number) {
    [this.body, this.framesOf] = [body, framesOf];
    this.walked = { ...readBody(body), rising: 0 };
    this.arms = new Arms((move) => this.framesOf(this.dress.body, move));
  }

  /** The figure as the panel shows it. */
  get shown(): Shown {
    return { dress: this.dress, weapon: this.arms.shown, firstPerson: this.firstPerson, sight: this.sight };
  }

  /** The panel's ask. */
  asked(ask: Ask): void {
    if (ask.kind === 'dress') this.dress = { ...this.dress, ...ask.dress };
    else if (ask.kind === 'arm') this.arms.wanted = ask.weapon;
    else if (ask.kind === 'person') this.firstPerson = ask.first;
    else if (ask.kind === 'sight') this.sight = ask.sight;
    else if (ask.kind === 'play') this.play(ask.move);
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

  /** Moves the figure a tick on, to `body`, the walker's body after it: none, or the body it stands as already, while
   *  no tick moved it. */
  moved(body: Body | null): void {
    if (!body || body === this.body) return;
    this.body = body;
    const read = readBody(body);
    this.walked = { ...read, rising: (read.z - this.walked.z) / TICK_SECONDS };
    this.stride += this.walked.speed * TICK_SECONDS;
  }

  /** Moves everything but the body `seconds` on, with `controls` as the keys stand, `walled` with a wall or block
   *  just ahead of the eyes. */
  step(seconds: number, controls: Controls, walled = false): void {
    this.landing = this.walked.pose === 'land' ? this.landing + seconds : 0;
    this.arms.step(seconds);
    const ready = this.arms.ready;
    this.clicked(controls);
    if (ready !== 'blade') this.blade.cancel();
    this.landed = this.blade.update(
      seconds,
      ready === 'blade' && controls.wasPressed('swing'),
      ready === 'blade' && controls.isHeld('swing'),
    );
    const fired = controls.wasPressed('fire') || (controls.isHeld('fire') && this.rifle.ready);
    if (ready === 'rifle' && fired && this.rifle.fire()) this.pulled = true;
    this.shot = this.rifle.step(seconds);
    // In first person the rifle tips down in the air or against a wall, off the sights; a shot brings it back up.
    const aloft = this.walked.pose === 'jump' || this.walked.pose === 'fall';
    const lowers = this.firstPerson && ready === 'rifle' && (aloft || walled) && !this.rifle.firing;
    this.lowered.step(seconds, lowers);
    this.aim.step(seconds, {
      held: controls.isHeld('aim'),
      rifle: ready === 'rifle',
      reloading: this.rifle.reloading !== null,
      running: this.walked.pose === 'run' || lowers,
    });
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
      aimed: ready === 'rifle' && this.aim.holding,
    };
    const shown = shownMove(doing, (move) => this.framesOf(this.dress.body, move));
    const frames = this.framesOf(this.dress.body, shown.move);
    const frame = shown.frame ?? this.loop.frame(frames, seconds, shown.frameSeconds);
    this.shownMove = { move: shown.move, frame: Math.max(0, Math.min(frames - 1, frame)) };
  }

  /** A click with the hands empty draws the last weapon held; a click while a weapon comes to hand is kept, and
   *  swings the blade or fires the rifle as it arrives. */
  private clicked(controls: Controls): void {
    this.pulled = false;
    const click = controls.wasPressed('swing') ? 'swing' : controls.wasPressed('fire') ? 'fire' : null;
    const ready = this.arms.ready;
    if (click && ready === 'none') {
      if (this.arms.wanted === 'none') this.arms.wanted = this.arms.last;
      this.kept = click;
    }
    if (ready === 'none' || !this.kept) return;
    if (this.kept === 'swing' && ready === 'blade') this.blade.swing();
    if (this.kept === 'fire' && ready === 'rifle') this.pulled = this.rifle.fire();
    this.kept = null;
  }

  /** Whether a round's shot showed this frame. */
  get shotLeft(): boolean {
    return this.shot;
  }

  /** Whether the blade's blow landed this frame: the view leans into it. */
  get bladeLanded(): boolean {
    return this.landed;
  }

  /** Whether the trigger let a round go this frame: the view kicks as it is pulled. */
  get pulledTrigger(): boolean {
    return this.pulled;
  }

  /** The move and frame the figure shows. */
  get move(): { readonly move: string; readonly frame: number } {
    return this.shownMove;
  }

  /** The way the figure faces: the look's while it strikes, shoots or aims, else where it last moved. */
  facing(yaw: number): number {
    const acting = this.blade.striking !== null || this.rifle.firing || this.aim.holding;
    return acting ? yaw : this.walked.facing;
  }

  /** The figure as the forge stacks it: its body, what it wears, and both weapons where each is. */
  get figure(): Figure {
    const { body, hair, outfit, helmet } = this.dress;
    const carried = [
      { weapon: BLADE, carry: this.arms.carryOf('blade') },
      { weapon: RIFLE, carry: this.arms.carryOf('rifle') },
    ];
    return { body, hair, outfit, helmet, carried, sight: this.sight };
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
      rifle: {
        frame: this.rifle.frame,
        change: this.rifle.changeFrame,
        carried,
        lowered: lowerFrameAt(this.lowered.weight),
        down: rifleDown,
      },
      aim: { sight: this.sight, frame: this.aim.raiseFrame, atSights: this.aim.atSights },
      draws,
    };
  }
}

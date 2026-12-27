import type { Registry } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
// Walk locally in the Court. Boarding after the first visit asks the room for its
// cleared orbit checkpoint under cover of the same transit used for later visits.
import { Passage, TRANSFER } from '../gpu/passage.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import type { Profile } from '../mission/run.ts';
import { commandDeck, courtAccess } from './vesselAccess.ts';
import type { Shell } from './shell.ts';
import { HOME_TIMING, HomeInput, type HomeFrame } from './homeInput.ts';
import { directoryAnnouncement, inside, landingAnnouncement } from './courtDirectory.ts';
import { envoyMenu } from './envoyMenu.ts';
import { deckControls, vesselHud } from './vesselHud.ts';
import { courtRoster } from './courtRoster.ts';
import { TravelHold } from './travelHold.ts';
import { stageOf } from '../platform/introStage.ts';
import { debriefed } from '../platform/missionAccess.ts';
import { CourtSpeech } from './homeSpeech.ts';
import type { CourtPresence } from './homecoming.ts';

interface Arrival {
  readonly presence?: CourtPresence;
  draw(target: GPUTexture, ctx: OffscreenCanvasRenderingContext2D, frame: HomeFrame, signal: Signal): void;
  reset?(): void;
  /** Lets go of what the court holds per screen, once it is left. */
  release?(): void;
  canBoard(): boolean;
}

export class HomeRoute {
  private readonly platform: Platform;
  private readonly vessel: { readonly berth: string };
  private readonly load: () => Promise<Arrival>;
  private readonly hear = (voice: string) => this.platform.sound.score({ kind: 'fx', voice, pan: 0 });
  private readonly input = new HomeInput(this.hear);
  private readonly speech: CourtSpeech;
  private scene: Arrival | null = null;
  private pending = false;
  private source: 'meeting' | 'orbit' | null = null;
  private hideSkip = false;
  private cancelShown = false;
  private started = false;
  private time = 0;
  private frame: HomeFrame | null = null;
  private error: unknown = null;
  private hidden = false;
  private blocked = false;
  private envoy = false;
  /** The bridge goes down to the city as soon as its menu is closed. */
  private called = false;
  private leaveDesk() {
    if (this.envoy) this.platform.menus({ kind: 'envoy', data: null });
    this.envoy = false;
  }
  private readonly deckHold = new TravelHold(this.hear);
  private boarding: 'requested' | 'waiting' | null = null;
  private free = false;
  private passage = new Passage();
  private clock = 0;
  private crossing: 'down' | 'up' | null = null;
  private deck = false;
  private queuedSkip = false;
  private age = -1;

  get showsHome(): boolean {
    return this.active && !this.deck;
  }

  /** The city renderer handles the inward half on the court itself. */
  get transferAge(): number {
    return this.crossing === 'down' && !this.deck ? -1 : this.age;
  }

  private travel(direction: 'down' | 'up', touch = this.frame?.touch): void {
    if (this.crossing) return;
    this.crossing = direction;
    if (direction === 'up') this.scene?.presence?.leave();
    this.age = 0;
    this.input.reset(touch, this.platform.pad);
    this.speech.stop();
    this.platform.sound.score({ kind: 'home', action: 'transmit' });
    this.passage.begin(this.clock, () => {
      this.deck = direction === 'up';
      if (!this.deck) {
        this.time = HOME_TIMING.skip + TRANSFER.cover;
        this.started = true;
        this.platform.sound.score({ kind: 'home', action: HOME_TIMING.score });
      } else if (!this.boarding) {
        // The first boarding step cues the vessel's itself. Repeat visits restore the underlying score.
        this.platform.sound.score({ kind: 'home', action: 'stop' });
        this.platform.sound.score({ kind: 'cue', name: 'vessel' });
      }
    });
  }

  constructor(platform: Platform, load: () => Promise<Arrival>, vessel = { berth: 'Raum' }) {
    [this.platform, this.vessel] = [platform, vessel];
    this.speech = new CourtSpeech((command) => platform.sound.score(command));
    this.load = load;
  }

  /** Start fetching in extraction so Venn's line can cut straight to orbit. From the deck, at `step`, the way to the
   *  city shows no flight, and needs none of its music. */
  prepare(step: string): void {
    // Asked each time, as the sound lets go of the flight's music once it has played, and another commander may fly.
    this.platform.sound.score({ kind: 'home', action: stageOf(step).screen === 'hub' ? 'court' : 'prepare' });
    if (this.pending || this.scene) return;
    this.pending = true;
    this.error = null;
    void this.load().then(
      (scene) => {
        this.pending = false;
        this.scene = scene;
      },
      (error: unknown) => {
        this.pending = false;
        this.error = error;
      },
    );
  }

  get active(): boolean {
    return this.source !== null;
  }

  /** Who is in the city now, for the menu open over it; null out of it. */
  court(alias: string) {
    return this.active && this.scene ? courtRoster(alias, this.scene.presence) : null;
  }

  /** Whether the commander can go to a friend's city: from the bridge at Raum, as by its key, or from the city. */
  canVisit(shell: Shell): boolean {
    if (this.active) return this.free && !!this.scene?.presence;
    const run = shell.run;
    return !!run && !run.dead && courtAccess(run, this.vessel.berth);
  }

  /** From the bridge, closes the menu and goes down; in the city already, only its link moves. */
  visit(shell: Shell): void {
    if (this.active) return;
    this.called = true;
    shell.choose({ kind: 'resume' });
  }

  enter(shell: Shell): void {
    this.called = false;
    const run = shell.run;
    if (
      this.active ||
      !run ||
      run.dead ||
      shell.route ||
      shell.wrist.active ||
      (stageOf(run.step).screen === 'hub' ? shell.paused : !run.paused || !debriefed(run)) ||
      run.profile.practice ||
      !run.profile.cleared
    )
      return;
    this.deckHold.reset(this.platform.pad);
    this.prepare(run.step);
    this.source = stageOf(run.step).screen === 'hub' ? 'orbit' : 'meeting';
    this.blocked = false;
    this.boarding = null;
    this.free = false;
    this.time = 0;
    this.queuedSkip = false;
    this.deck = this.source === 'orbit';
    this.age = -1;
    this.crossing = null;
    this.passage = new Passage();
    this.started = false;
    this.frame = null;
    this.scene?.reset?.();
    this.input.clearGuide();
    shell.release();
    shell.bindings = this.platform.pad?.pressed ?? [];
    this.input.reset(shell.touchMode, this.platform.pad);
    if (this.deck) this.travel('down', shell.touchMode);
    this.hideSkip = this.deck;
    // A scene not yet streamed cannot be skipped: until it comes, the button leaves, so a stalled download keeps an
    // exit on the meeting's route as on the deck's.
    this.cancelShown = !this.deck && !this.scene;
    this.platform.menus({ kind: 'skip', label: this.hideSkip ? null : this.cancelShown ? 'cancel' : 'scene' });
    this.platform.menus({ kind: 'playing', where: 'court' });
    this.platform.menus({
      kind: 'announce',
      text: this.deck
        ? 'Transmitting to Sol Court.'
        : shell.touchMode
          ? 'Returning to Raum. Tap Skip to land.'
          : shell.padMode
            ? 'Returning to Raum. Press A to land.'
            : 'Returning to Raum. Enter skips the flight.',
    });
    this.platform.menus({ kind: 'cursor', cursor: 'default' });
  }

  /** Keep the clock still while the page's audio context is suspended. */
  shown(hidden: boolean): void {
    this.hidden = hidden;
    this.deckHold.reset(this.platform.pad);
    this.input.reset(this.frame?.touch, this.platform.pad);
  }

  /** Called also on reconnection, before the room restores its checkpoint. */
  stop(shell?: Shell): void {
    this.deckHold.reset(this.platform.pad);
    if (!this.source) return;
    this.leaveDesk();
    this.speech.stop();
    this.scene?.presence?.leave();
    const source = this.source;
    const boarded = this.boarding === 'waiting' && !!shell?.run && stageOf(shell.run.step).screen === 'hub';
    const restored = boarded || (this.deck && this.started);
    this.source = null;
    this.scene?.release?.();
    this.cancelShown = false;
    this.boarding = null;
    this.input.reset();
    this.age = -1;
    this.crossing = null;
    this.frame = null;
    this.platform.menus({ kind: 'skip', label: null });
    if (!restored) this.platform.sound.score({ kind: 'home', action: 'stop' });
    if (!shell) return;
    if (!restored) this.platform.sound.score({ kind: 'cue', name: 'vessel' });
    shell.bindings = this.platform.pad?.pressed ?? [];
    shell.release();
    if (boarded) return;
    if (source === 'meeting') shell.debrief();
    else this.platform.menus({ kind: 'playing', where: 'orbit' });
  }

  /** An uncapped flight clock keeps music in sync under load. Input caps movement independently. */
  step(shell: Shell, elapsed: number, events: readonly InputEvent[], choices: readonly Choice[] = []): void {
    if (!this.source) return;
    // The unlock requested on entry often arrives during the scan, while hear() is bypassed.
    for (const event of events) if (event.kind === 'lock') shell.locked = event.held;
    for (const choice of choices) {
      // The local crew desk also returns owner-scoped outfit changes outside the pause menu, and boarding
      // asks a commander with no Foundry for one.
      const taken = shell.route === 'paused' || (shell.route === 'foundry' && choice.kind === 'signPledge');
      if (!taken && !(choice.kind === 'wardrobe' && choice.owner)) continue;
      shell.choose(choice);
      if (['saveTitle', 'switchCommander'].includes(choice.kind)) return this.stop();
      if (choice.kind === 'resume') {
        // Consume the menu's closing press, including held pad buttons and touch releases.
        this.input.waits(events, shell.touchMode, this.platform.pad);
        return shell.handBack(true);
      }
    }
    const skipPressed = choices.some((choice) => choice.kind === 'skip');
    if (this.error) {
      const error = this.error;
      this.error = null;
      this.stop(shell);
      this.platform.fault(error);
      return;
    }
    if (this.hidden) return;
    this.blocked = !!shell.route || shell.wrist.active || (this.source === 'orbit' && shell.paused);
    this.scene?.presence?.frame(this.blocked);
    if (this.blocked) {
      this.input.waits(events, this.frame?.touch ?? shell.touchMode, this.platform.pad);
      return;
    }
    if (this.cancelShown) {
      // A tap belongs to the button the player saw, even if streaming completed on the same frame.
      if (skipPressed) return this.stop(shell);
      if (this.scene) {
        this.cancelShown = false;
        this.platform.menus({ kind: 'skip', label: this.hideSkip ? null : 'scene' });
      }
    }
    if (!this.scene) {
      // A stalled download can leave the deck completely covered. Keep an exit on both routes.
      const buttons = this.platform.pad?.pressed ?? [];
      const cancel = [1, 9].some((i) => buttons[i] && !shell.bindings[i]);
      shell.bindings = buttons;
      if (
        cancel ||
        events.some((event) => event.kind === 'key' && event.down && !event.repeat && event.key === 'Escape')
      )
        return this.stop(shell);
    }
    this.clock += elapsed;
    const inTransit = this.crossing;
    const onDeck = this.deck;
    if (this.crossing) {
      // A first return must not reveal the meeting, a film or the debrief while the room
      // is still mounting the saved deck. Repeat visits already have a live orbit behind them.
      const ready =
        !this.boarding || (this.boarding === 'waiting' && !!shell.run && stageOf(shell.run.step).screen === 'hub');
      this.age = this.passage.sample(this.clock, !!this.scene && ready);
      if (!this.scene && !this.cancelShown && this.crossing === 'down' && this.age === TRANSFER.cover) {
        this.cancelShown = true;
        this.platform.menus({ kind: 'skip', label: 'cancel' });
      }
      if (this.boarding && !ready && this.age === TRANSFER.cover) {
        const waiting = this.boarding === 'waiting';
        // The page and room apply the same act. Until take() drains it, even a long frame
        // is not a refusal. Once drained, a still-paused meeting must release the cover.
        if (waiting ? !shell.boarding : !shell.boardVessel()) {
          if (waiting) this.platform.sound.score({ kind: 'home', action: this.time + elapsed });
          this.passage = new Passage();
          this.boarding = null;
          this.age = -1;
          this.input.reset(this.frame?.touch, this.platform.pad);
          this.platform.menus({ kind: 'announce', text: 'Vessel unavailable. Remaining in Sol Court.' });
        } else if (!waiting) {
          this.boarding = 'waiting';
          this.platform.sound.score({ kind: 'home', action: 'stop' });
        }
      }
      if (this.age < 0) {
        this.crossing = null;
        if (this.deck) return this.stop(shell);
      }
      if (this.deck) return;
    }
    this.queuedSkip ||= skipPressed;
    if (!this.scene) return;
    // The cover can be held for streaming. Begin the same four-second arrival shot on the
    // first court frame, then let it continue beyond the shorter screen transfer.
    if (!this.started) {
      this.started = true;
      this.platform.sound.score({ kind: 'home', action: this.time });
    } else if (!onDeck) this.time += elapsed;
    const skip = () => {
      if (this.time >= HOME_TIMING.skip) return;
      this.time = HOME_TIMING.skip;
      this.platform.sound.score({ kind: 'home', action: this.time });
    };
    if (this.queuedSkip) skip();
    this.queuedSkip = false;
    const profile = shell.profile;
    // Finishing the meeting deliberately pauses the underlying mission for the whole first visit.
    // A pause on a later visit, or a real menu on either visit, still blocks a fresh hold.
    const run = shell.run;
    this.free =
      !inTransit &&
      run?.step === this.source &&
      run.profile.cleared &&
      !run.profile.practice &&
      !run.dead &&
      (stageOf(run.step).screen === 'hub' ||
        (run.paused && debriefed(run) && stageOf(run.profile.save).screen === 'hub'));
    // Track Y through arrival. The player must release it before returning.
    let closing = false;
    let openPause = false;
    const atDesk = this.envoy;
    const exit = atDesk && choices.some((choice) => choice.kind === 'envoy' && choice.action === 'leave');
    const next = atDesk && choices.some((choice) => choice.kind === 'envoy' && choice.action === 'next');
    if (atDesk) {
      if (exit) this.leaveDesk();
      this.input.waits(events, this.frame?.touch, this.platform.pad);
    }
    const frame = this.input.pull(
      inTransit || atDesk ? [] : events,
      atDesk || (inTransit === 'up' && this.crossing) ? null : this.platform.pad,
      this.platform.view,
      {
        time: this.time,
        dt: elapsed,
        desk: atDesk,
        steady: shell.prefs.steady,
        sens: shell.prefs.sens,
        padSens: shell.prefs.padSens ?? 1,
        invertY: !!shell.prefs.invertY,
        alias: profile?.alias ?? '',
        ...(this.free && {
          pause: () => {
            openPause = true;
          },
        }),
        ...(this.free &&
          this.scene.canBoard() && {
            board: () => {
              closing = true;
              if (this.source === 'meeting') this.boarding = 'requested';
              this.platform.menus({ kind: 'announce', text: 'Transmitting to your vessel.' });
            },
          }),
        mute: () => shell.action('u'),
        skip,
      },
    );
    if (atDesk) this.input.waits([], frame.touch, this.platform.pad);
    const [listed, lists] = [this.frame, frame].map((shown) => (shown?.city?.cursor ?? -1) >= 0);
    if (lists && !listed) {
      shell.release();
      this.platform.lock(false);
    }
    if (frame.city && !openPause) {
      const text = directoryAnnouncement(frame.city, this.frame?.city);
      if (text) this.platform.menus({ kind: 'announce', text });
    }
    const shut = listed && !lists;
    if (shut || openPause || closing) [shell.touchMode, shell.padMode] = [frame.touch, !!frame.padMode];
    if (openPause || closing) {
      if (openPause) {
        this.blocked = true;
        shell.togglePause(undefined, courtRoster(frame.alias, this.scene.presence));
        return;
      }
      this.travel('up', frame.touch);
    } else if (frame.lock) shell.takeLock();
    else if (shut || exit) shell.handBack(true);
    if (this.time >= HOME_TIMING.skip && !this.hideSkip) {
      this.hideSkip = true;
      this.platform.menus({ kind: 'skip', label: null });
    }
    if (this.time >= HOME_TIMING.control && (this.frame?.time ?? 0) < HOME_TIMING.control)
      this.platform.menus({
        kind: 'announce',
        text: landingAnnouncement(frame),
      });
    const largeCaptions = !!shell.prefs.largeCaptions;
    this.frame = {
      ...frame,
      time: this.time,
      speech: this.speech,
      largeCaptions,
      ...(atDesk && { visitingEnvoy: !exit, nextLine: next, back: exit }),
      ...(!atDesk &&
        this.free &&
        profile && {
          meet: (index, name, lines, market) => {
            if (this.envoy) return;
            this.envoy = true;
            [shell.touchMode, shell.padMode] = [frame.touch, !!frame.padMode];
            shell.release();
            this.platform.lock(false);
            this.input.waits([], frame.touch, this.platform.pad);
            this.platform.menus({
              kind: 'envoy',
              data: envoyMenu(
                { index, name, lines, localCrew: shell.localCrew, steady: frame.steady, largeCaptions },
                market,
                profile,
              ),
            });
          },
        }),
      hear: this.hear,
      ...(profile && { look: profile.look, title: profile.title }),
      ...(this.crossing === 'up' && { departure: this.age }),
    };
  }

  private onDeck(shell: Shell): boolean {
    const run = shell.run;
    return (
      !this.active &&
      !this.hidden &&
      !!run &&
      stageOf(run.step).screen === 'hub' &&
      !run.dead &&
      !shell.paused &&
      !shell.route &&
      !shell.wrist.active &&
      shell.playable()
    );
  }

  /** Other bridge controls must consume a pending hold, including a still-held pad button. */
  leaveDeckInput(): void {
    this.deckHold.reset(this.platform.pad);
  }

  private deckMode(shell: Shell) {
    return { touch: this.deckHold.layout(shell.touchMode), padMode: shell.padMode };
  }

  /** Reserve the drawn cells before the glass can mistake a direct press for a table tap. */
  deckInput(
    shell: Shell,
    screen: Screen,
    elapsed: number,
    events: readonly InputEvent[],
    choices: readonly Choice[] = [],
  ): readonly InputEvent[] {
    const { pad, view } = this.platform;
    if (!this.onDeck(shell) || choices.length || !(view.width > 0 && view.height > 0 && view.ratio > 0)) {
      this.deckHold.reset(pad);
      return events;
    }
    const mode = this.deckMode(shell);
    const { strip, hit } = deckControls(screen, mode, view);
    const land = courtAccess(shell.run!, this.vessel.berth);
    this.deckHold.frame(elapsed, land, (x, y) => inside(hit, x, y));
    let interrupted = !!(pad?.pressed[9] || pad?.pressed[8] || pad?.pressed[0]);
    const rest = events.filter((event) => {
      if (land && this.deckHold.read(event, shell.locked, mode.touch)) {
        if (
          (event.kind === 'key' && event.down && !event.repeat) ||
          (event.kind === 'pointer' && event.phase === 'down')
        ) {
          [shell.touchMode, shell.padMode] = [event.kind === 'pointer' && event.type === 'touch', false];
        }
        return false;
      }
      if (
        event.kind === 'key' &&
        event.down &&
        !event.repeat &&
        ['p', 'escape', 'e', 'm'].includes(event.key.toLowerCase())
      )
        interrupted = true;
      if (event.kind === 'pointer' && event.phase === 'down' && (!shell.locked || event.type !== 'mouse')) {
        interrupted = true;
        if (event.button === 0 && inside(strip.pause, event.x, event.y)) {
          shell.touchMode = event.type === 'touch';
          shell.padMode = false;
          shell.togglePause();
          return false;
        }
      }
      return true;
    });
    if (this.deckHold.finish(pad, interrupted) || this.called) this.enter(shell);
    return rest;
  }

  deckPrompt(
    ctx: OffscreenCanvasRenderingContext2D,
    screen: Screen,
    shell: Shell,
    signal: Signal,
    shipIcon?: OffscreenCanvas,
    aboard?: Profile,
    landing?: boolean,
  ): void {
    const run = shell.run;
    if (!run || !this.onDeck(shell)) return;
    const hold = courtAccess(run, this.vessel.berth)
      ? { key: this.deckHold.binding(shell.touchMode, shell.padMode), progress: this.deckHold.progress }
      : null;
    vesselHud(
      ctx,
      screen,
      signal,
      { p: { ...run.p, ...shell.facing() }, profile: aboard ?? run.profile, age: run.age },
      this.deckMode(shell),
      hold,
      this.platform.view,
      shipIcon,
      commandDeck(run) && (landing ? 'pads' : 'table'),
    );
  }

  /** Reuse the existing world layer and 2D overlay. All submission stays under the game's frame guard. Behind a menu
   *  the last picture stays. Layers just `resized` have lost it, so it is painted again, with no time or input. */
  draw(
    target: GPUTexture,
    ctx: OffscreenCanvasRenderingContext2D,
    signal: Signal,
    resized = false,
    registry?: Registry,
  ): void {
    const held = this.hidden || this.blocked;
    if (held && !resized) return;
    ctx.save();
    try {
      ctx.clearRect(0, 0, target.width, target.height);
      if (this.frame && this.scene) {
        const { view } = this.platform;
        const { city } = this.frame;
        const still = { dt: 0, turn: 0, tilt: 0, use: false, back: false, nextLine: false };
        this.scene.draw(
          target,
          ctx,
          {
            ...this.frame,
            ...(held && { ...still, ...(city && { city: { ...city, view } }) }),
            safe: this.input.insets(view, target.width),
            ...(registry && { registry }),
          },
          signal,
        );
        if (this.frame.time >= HOME_TIMING.control && !this.crossing && !this.envoy)
          this.input.paint(ctx, view, target.width, this.free && this.scene.canBoard(), signal);
      } else {
        ctx.fillStyle = '#070f17';
        ctx.fillRect(0, 0, target.width, target.height);
        ctx.fillStyle = '#c2e4de';
        ctx.textAlign = 'center';
        ctx.font = '13px DM, monospace';
        ctx.fillText('RAUM   /   ACQUIRING SIGNAL', target.width / 2, target.height / 2);
      }
    } catch (error) {
      this.error = error;
    } finally {
      ctx.restore();
    }
  }
}

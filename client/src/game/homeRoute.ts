import { unionLink } from '../net/unionLink.ts';
import { arrivalText, embarkText, onFrigate, visitRoster } from './unionTravel.ts';
import { CommanderView } from './commanderView.ts';
import { CourtView, stockSignal, type Arrival } from './courtView.ts';
import type { WarLink } from '../net/warLink.ts';
import type { FirstWatch } from './firstWatch.ts';
import type { Registry } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
// The first visit mounts the room's orbit checkpoint during the same transit used for later visits.
import { noTitle } from '../../../shared/crew/titles.ts';
import { Passage, TRANSFER } from '../gpu/passage.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { courtAccess, courtFree } from './vesselAccess.ts';
import { FrigateChart } from './frigateChart.ts';
import type { Shell } from './shell.ts';
import { HOME_TIMING, HomeInput, type HomeFrame } from './homeInput.ts';
import { directoryAnnouncement } from './courtDirectory.ts';
import { envoyMenu } from './envoyMenu.ts';
import { DeckTravel } from './deckTravel.ts';
import { badgeBusy } from './courtRoster.ts';
import { TravelHold } from './travelHold.ts';
import { stageOf } from '../platform/introStage.ts';
import { debriefed } from '../platform/missionAccess.ts';
import type { CourtReports } from './courtReports.ts';
import { CourtSpeech } from './homeSpeech.ts';

export class HomeRoute {
  readonly commander = new CommanderView();
  private readonly watch: FirstWatch | undefined;
  private readonly platform: Platform;
  private readonly vessel: { readonly berth: string };
  private readonly load: () => Promise<Arrival>;
  private readonly hear = (voice: string) => this.platform.sound.score({ kind: 'fx', voice, pan: 0 });
  private readonly input = new HomeInput(this.hear);
  private readonly speech: CourtSpeech;
  private readonly view: CourtView;
  /** The galaxy map aboard a Union's frigate. */
  readonly map = new FrigateChart(this);
  private scene: Arrival | null = null;
  private pending = false;
  private source: 'meeting' | 'orbit' | null = null;
  private hideSkip = false;
  private cancelShown = false;
  private started = false;
  private fromVessel = false;
  private onShip = false;
  time = 0;
  private frame: HomeFrame | null = null;
  private error: unknown = null;
  private hidden = false;
  private blocked = false;
  private envoy = false;
  private guidedDesk = -1;
  private readonly bridge: DeckTravel;
  private leaveDesk() {
    if (this.envoy) this.platform.menus({ kind: 'envoy', data: null });
    this.envoy = false;
    this.guidedDesk = -1;
  }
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

  constructor(
    platform: Platform,
    load: () => Promise<Arrival>,
    vessel = { berth: 'Raum' },
    watch?: FirstWatch,
    war: WarLink | null = null,
    reports?: CourtReports,
  ) {
    this.view = new CourtView(platform, war, this.map);
    this.watch = watch;
    [this.platform, this.vessel] = [platform, vessel];
    this.speech = new CourtSpeech((command) => platform.sound.score(command), reports);
    this.load = load;
    this.bridge = new DeckTravel(
      platform,
      new TravelHold(this.hear),
      () => this.commander.toggle(),
      () => !this.active && !this.hidden,
      () => this.vessel.berth,
      (shell) => this.enter(shell),
      watch,
    );
  }

  /** Fetch during extraction for Venn's cut to orbit. The trip from the deck has no flight or music. */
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

  get canChat(): boolean {
    const { active, free, crossing, envoy, watch, frame } = this;
    return !onFrigate() && active && free && !crossing && !envoy && !watch?.modal && (frame?.city?.cursor ?? -1) < 0;
  }

  /** Who is in the city now, for the menu open over it; null out of it. */
  court(alias: string) {
    return this.active && this.scene ? visitRoster(alias, this.scene.presence) : null;
  }

  /** Whether the commander can go to a friend's city: from the bridge at Raum, as by its key, or from the city. */
  canVisit(shell: Shell): boolean {
    if (onFrigate()) return false;
    if (this.active) return this.free && !this.watch?.modal && !this.envoy && !!this.scene?.presence;
    const run = shell.run;
    return !!run && !run.dead && courtAccess(run, this.vessel.berth);
  }

  /** From the bridge, closes the menu and goes down; in the city already, only its link moves. */
  visit(shell: Shell): void {
    if (this.active) return;
    this.bridge.called = true;
    shell.choose({ kind: 'resume' });
  }

  enter(shell: Shell): void {
    this.bridge.called = this.bridge.turnedBack = false;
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
    this.leaveDeckInput();
    this.prepare(run.step);
    this.source = stageOf(run.step).screen === 'hub' ? 'orbit' : 'meeting';
    this.view.subscribe(run.profile.alias, shell.localCrew);
    this.watch?.follow(run.profile, this.source === 'meeting');
    this.blocked = false;
    this.boarding = null;
    this.free = false;
    this.time = 0;
    this.queuedSkip = false;
    this.deck = this.source === 'orbit';
    this.fromVessel = this.deck && !!onFrigate();
    this.onShip = false;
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
    this.platform.menus({ kind: 'announce', text: embarkText(shell, this.deck) });
    this.platform.menus({ kind: 'cursor', cursor: 'default' });
  }

  /** Keep the clock still while the page's audio context is suspended. */
  shown(hidden: boolean): void {
    this.hidden = hidden;
    this.leaveDeckInput();
    this.input.reset(this.frame?.touch, this.platform.pad);
  }

  /** Called also on reconnection, before the room restores its checkpoint. */
  stop(shell?: Shell): void {
    this.leaveDeckInput();
    if (!this.source) return;
    this.view.subscribe();
    this.leaveDesk();
    this.watch?.leave();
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
    this.bridge.turnedBack ||= !this.scene || !!this.error;
    if (!restored) this.platform.sound.score({ kind: 'cue', name: 'vessel' });
    shell.bindings = this.platform.pad?.pressed ?? [];
    shell.release();
    if (!boarded) {
      if (source === 'meeting') shell.debrief();
      else this.platform.menus({ kind: 'playing', where: 'orbit' });
    }
    shell.handBack();
  }

  private busy(shell: Shell) {
    return unionLink.active || !!shell.route || shell.wrist.active || (this.source === 'orbit' && shell.paused);
  }
  /** Whether the commander has the walk, with nothing else over it. */
  walks(shell: Shell) {
    return this.free && !this.crossing && !this.hidden && this.time >= HOME_TIMING.control && !this.busy(shell);
  }

  /** An uncapped flight clock keeps music in sync under load. Input caps movement independently. */
  step(shell: Shell, elapsed: number, events: readonly InputEvent[], choices: readonly Choice[] = []): void {
    if (!this.source) return;
    // The unlock requested on entry often arrives during the scan, while hear() is bypassed.
    for (const event of events) if (event.kind === 'lock') shell.locked = event.held;
    for (const choice of choices) {
      if (choice.kind === 'courtRecords') {
        this.view.receive(choice, shell.profile?.alias);
        continue;
      }
      // The local crew desk also returns owner-scoped outfit changes outside the pause menu, and boarding
      // asks a commander with no Foundry for one.
      const taken = shell.route === 'paused' || (shell.route === 'foundry' && choice.kind === 'signPledge');
      if (!taken && !(choice.kind === 'wardrobe' && choice.owner)) continue;
      shell.choose(choice);
      if (['saveTitle', 'switchCommander'].includes(choice.kind)) return this.stop();
      if (choice.kind === 'resume' || (choice.kind === 'firstWatch' && !shell.route)) {
        if (choice.kind === 'firstWatch' && choice.action === 'stop') this.input.releaseGuide();
        // Consume the menu's closing press, including held pad buttons and touch releases.
        this.input.waits(events, shell.touchMode, this.platform.pad);
        return shell.handBack(true);
      }
    }
    const skipPressed = choices.some((choice) => choice.kind === 'skip');
    if (this.error) {
      const error = this.error;
      this.stop(shell);
      this.error = null;
      return this.platform.fault(error);
    }
    if (this.hidden) return;
    this.view.poll();
    const aboard = !!onFrigate();
    if (this.fromVessel && !aboard) return this.stop(shell);
    if (this.onShip !== aboard) {
      this.onShip = aboard;
      if (aboard) this.scene?.presence?.leave();
      this.input.reset(shell.touchMode, this.platform.pad);
      this.speech.stop();
    }
    this.blocked = this.busy(shell) || this.map.open;
    if (!aboard)
      this.scene?.presence?.frame(
        this.blocked || !!this.watch?.modal,
        badgeBusy(shell),
        shell.run?.profile.title ?? noTitle,
      );
    if (this.blocked) {
      if (this.map.open) this.time += elapsed;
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
      const left = events.some((next) => next.kind === 'key' && next.down && !next.repeat && next.key === 'Escape');
      if (cancel || left) return this.stop(shell);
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
          this.platform.menus({ kind: 'announce', text: 'Your vessel is unavailable, so try again shortly.' });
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
    // Begin the four-second arrival on the first streamed frame, continuing past the shorter screen transfer.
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
    this.free = !inTransit && courtFree(shell.run, this.source);
    // Track Y through arrival. The player must release it before returning.
    let closing = false;
    let openPause = false;
    const atDesk = this.envoy;
    const landed = this.time >= HOME_TIMING.control;
    const arriving = landed && (this.frame?.time ?? 0) < HOME_TIMING.control;
    const wasOpen = this.watch?.modal;
    if (wasOpen) {
      for (const choice of choices) if (choice.kind === 'pointer' || choice.kind === 'click') shell.choose(choice);
      if (this.platform.pad?.pressed.some(Boolean)) [shell.touchMode, shell.padMode] = [false, true];
    }
    const mode = !wasOpen && this.frame ? this.frame : { touch: shell.touchMode, padMode: shell.padMode };
    const letter = !aboard && this.free && landed && !atDesk && this.watch?.welcome(shell.prefs, choices, mode);
    if (letter) {
      if (!wasOpen) {
        [shell.touchMode, shell.padMode] = [mode.touch, !!mode.padMode];
        shell.release();
        this.platform.lock(false);
        this.speech.stop();
      } else if (!this.watch?.modal) shell.handBack(true);
      this.input.reset(mode.touch, this.platform.pad);
    }
    // A late store read can finish after the landing. Never replace a pin the player has set since then.
    if (
      landed &&
      !this.frame?.guideActive &&
      this.watch &&
      this.watch.destination >= 0 &&
      (this.frame?.city?.target ?? -1) < 0
    )
      this.input.guide(this.watch.destination);
    const exit = atDesk && choices.some((choice) => choice.kind === 'envoy' && choice.action === 'leave');
    const next = atDesk && choices.some((choice) => choice.kind === 'envoy' && choice.action === 'next');
    let stock: HomeFrame['stock'];
    if (atDesk) {
      stock = stockSignal(choices);
      if (
        this.guidedDesk >= 0 &&
        choices.some((choice) => choice.kind === 'envoy' && choice.action === 'browse') &&
        this.watch?.browse(this.guidedDesk)
      ) {
        if (this.frame?.city?.target === this.guidedDesk) this.input.guide(-1);
        this.guidedDesk = -1;
      }
      if (exit) this.leaveDesk();
      this.input.waits(events, this.frame?.touch, this.platform.pad);
    }
    const frame = this.input.pull(
      inTransit || atDesk || letter ? [] : events,
      atDesk || letter || (inTransit === 'up' && this.crossing) ? null : this.platform.pad,
      this.platform.view,
      {
        time: this.time,
        suggestion: this.watch?.suggestion ?? -1,
        guided: !aboard && !!this.watch?.active,
        frigate: aboard,
        dt: elapsed,
        desk: atDesk,
        steady: shell.prefs.steady,
        sens: shell.prefs.sens,
        padSens: shell.prefs.padSens ?? 1,
        invertY: !!shell.prefs.invertY,
        alias: profile?.alias ?? '',
        ...(this.free && {
          toggleView: () => this.commander.toggle(),
          pause: () => {
            openPause = true;
          },
        }),
        ...(this.free &&
          !aboard &&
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
    if (atDesk || letter) this.input.waits([], frame.touch, this.platform.pad);
    const [listed, lists] = [this.frame, frame].map((shown) => (shown?.city?.cursor ?? -1) >= 0);
    if (lists && !listed) {
      shell.release();
      this.platform.lock(false);
    }
    if (frame.city && !openPause) {
      this.watch?.city(frame.city);
      const text = directoryAnnouncement(frame.city, this.frame?.city);
      if (text) {
        const goal = !lists && this.watch?.objective(frame, frame.city);
        if (goal) this.watch?.announce(goal, text);
        else this.platform.menus({ kind: 'announce', text });
      }
    }
    const shut = listed && !lists;
    if (shut || openPause || closing) [shell.touchMode, shell.padMode] = [frame.touch, !!frame.padMode];
    if (openPause || closing) {
      if (openPause) {
        this.blocked = true;
        shell.togglePause(undefined, visitRoster(frame.alias, this.scene.presence));
        return;
      }
      this.travel('up', frame.touch);
    } else if (frame.lock) shell.takeLock();
    else if (shut || exit) shell.handBack(true);
    if (this.time >= HOME_TIMING.skip && !this.hideSkip) {
      this.hideSkip = true;
      this.platform.menus({ kind: 'skip', label: null });
    }
    if (arriving && !letter) {
      this.platform.menus({
        kind: 'announce',
        text: arrivalText(frame),
      });
      shell.handBack(true);
    }
    const largeCaptions = !!shell.prefs.largeCaptions;
    // A finished stop hands its pin to the next. Any other pin is the commander's own.
    const pinNext = (stop: number | undefined) => {
      const pin = frame.city?.target ?? -1;
      if (pin < 0 || pin === stop) this.input.guide(this.watch?.destination ?? -1);
    };
    this.frame = {
      ...frame,
      commander: this.commander,
      ...this.view.state(),
      ...(!atDesk &&
        !letter &&
        this.free && {
          visitPlace: (place, id, outfits) => {
            if (this.envoy || shell.route) return;
            [shell.touchMode, shell.padMode] = [frame.touch, !!frame.padMode];
            this.speech.stop();
            shell.release();
            this.input.waits([], frame.touch, this.platform.pad);
            const stop = this.watch?.suggestion;
            const reviewShop = place === 'terminal' && this.watch?.visitTerminal();
            if (reviewShop) pinNext(stop);
            this.blocked = true;
            shell.togglePause(
              undefined,
              {
                ...visitRoster(frame.alias, this.scene?.presence),
                ...(id && { inspectId: id }),
              },
              place === 'terminal' ? { outfits: outfits ?? [], ...(reviewShop && { reviewShop }) } : undefined,
            );
          },
        }),
      ...(letter && { touch: mode.touch, padMode: !!mode.padMode }),
      time: this.time,
      ...(this.watch?.modal ? { welcome: true } : { speech: this.speech }),
      ...(landed && this.watch?.active && { guideActive: true }),
      largeCaptions,
      ...(atDesk && { visitingEnvoy: !exit, nextLine: next, back: exit }),
      ...(!atDesk &&
        !letter &&
        this.free &&
        profile && {
          meet: (index, name, lines) => {
            if (this.envoy) return;
            this.envoy = true;
            const reviewTrade = this.watch?.meet(index);
            this.guidedDesk = reviewTrade ? index : -1;
            [shell.touchMode, shell.padMode] = [frame.touch, !!frame.padMode];
            shell.release();
            this.platform.lock(false);
            this.input.waits([], frame.touch, this.platform.pad);
            const data = envoyMenu(
              { index, name, lines, localCrew: shell.localCrew, steady: frame.steady, largeCaptions },
              profile,
            );
            this.platform.menus({ kind: 'envoy', data: reviewTrade ? { ...data, reviewTrade } : data });
          },
        }),
      hear: this.hear,
      ...(profile && { look: profile.look, title: profile.title, marketPledge: profile.pledge }),
      ...(stock && { stock }),
      ...(this.crossing === 'up' && { departure: this.age }),
    };
  }

  leaveDeckInput(): void {
    this.bridge.leaveDeckInput();
  }

  deckInput(...args: Parameters<DeckTravel['deckInput']>) {
    return this.bridge.deckInput(...args);
  }

  deckPrompt(...args: Parameters<DeckTravel['deckPrompt']>) {
    this.bridge.deckPrompt(...args);
  }

  draw(...args: [GPUTexture, OffscreenCanvasRenderingContext2D, Signal, boolean?, Registry?]) {
    try {
      const { frame, scene, clock, input, free, watch } = this;
      // Interacting with a desk or the board changes ownership of input during the draw.
      const showControls = () => !this.crossing && !this.envoy && !this.blocked && !watch?.modal;
      this.view.draw(
        { frame, scene, clock, input, free, watch, showControls, hidden: this.hidden, held: this.blocked },
        ...args,
      );
    } catch (error) {
      this.error = error;
    }
  }
}

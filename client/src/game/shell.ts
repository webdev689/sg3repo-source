// Maps controls, menus and sound hooks to the mission clock. Input is read in controls.ts,
// and the room applies each change to the run on the next tick.
import { rescueCanMove, rescueStep } from '../mission/scene/rescueGuide.ts';
import { bodySound } from './bodySound.ts';
import { Refit } from './refit.ts';
import { creationChoice, needsFoundry } from './foundry.ts';
import { followCargo, cargoView } from './cargoView.ts';
import { CLOSE_CARGO } from '../../../shared/fieldCargo.ts';
import { ActQueue } from './actQueue.ts';
import { BladeInput, Interaction, WheelGesture } from './controls.ts';
import { drillLine } from './drillLine.ts';
import { CommanderSelect } from './commanderSelect.ts';
import { OrbitDialogue, originalCall } from '../mission/dialogue.ts';
import { pickupCue } from '../mission/loot.ts';
import { mountOf } from '../mission/mount.ts';
import { Wrist, type WristKey } from '../mission/wrist.ts';
import { turn } from '../mission/crew/native.ts';
import type { Finger } from '../mission/scene/frame.ts';
import { angle, clamp } from '../mission/scene/shared.ts';
import { fieldEffects } from '../platform/fieldEffects.ts';
import { handOf } from '../platform/fieldIdentity.ts';
import { stageOf } from '../platform/introStage.ts';
import type { InputEvent } from '../platform/input.ts';
import type { MissionStage } from '../platform/missionStage.ts';
import { debriefed, pauseContext } from '../platform/missionAccess.ts';
import type { SocialSnapshot } from '../platform/social.ts';
import type { Choice, Commanders, Menu, Prefs, SkipLabel, Spot } from '../platform/messages.ts';
import type { MissionAct, MissionInput } from '../rules/input.ts';
import type { MissionEvent, MissionFile, Step } from '../rules/mission.ts';
import { canDress, packAction, playedAt, syncReturn, type FieldRun, type Kit, menuOf, pausedOf } from './menuState.ts';
import { wardrobeAct } from './pauseChoices.ts';
import { QuickCall, type Caller } from './quickCall.ts';
import { SquadCall } from './squadCall.ts';
import { shellAction } from './shellAction.ts';
import { ThreatMusic } from './threatMusic.ts';
import { SoundTracks } from './soundTracks.ts';
import { SpeechTrack } from './speechTrack.ts';
import type { ShellOut } from './shellOut.ts';

type Route = Menu['kind'];
/** What the shell opens by name: the commander screen opens itself, and a mission's end stands in for a defeat. */
type Opened = Exclude<Route, 'commanders' | 'outcome'>;

export class Shell {
  private dialogue = new OrbitDialogue();
  private music = new ThreatMusic();
  private readonly tracks = new SoundTracks((command) => this.out.score(command));
  private readonly speech = new SpeechTrack(
    (command) => this.out.score(command),
    () => {
      // Keep the channel open for Venn's final answer during the hand release.
      if (this.run?.rescue?.phase !== 'loss') this.effect('comm');
    },
  );
  readonly commanders: CommanderSelect;
  readonly refit = new Refit(this);
  route: Route | '' = '';
  /** What the card of a mission's end says while it is open, but for its clock. */
  private ended = '';
  padMode = false;
  readonly wrist = new Wrist();
  readonly quick = new QuickCall();
  readonly orders = new SquadCall();
  readonly wheel = new WheelGesture();
  get orbitalsOpen() {
    return this.quick.open;
  }
  touchMode = false;
  waitForTrigger = false;
  held = false;
  // A short press can end before the next simulation tick, including on a high-refresh display.
  triggerTap = false;
  zoom = false;
  cursor: [number, number] | null = null;
  locked = false;
  readonly interaction = new Interaction();
  readonly bladeInput = new BladeInput();
  readonly pressed = new Set<string>();
  /** Each key down, by where it sits on the keyboard. */
  readonly keyOf = new Map<string, string>();
  readonly touches = new Map<number, Finger>();
  bindings: readonly boolean[] = [];
  /** Whether a menu was open at the pad's last read: the press that closed it is not the game's. */
  menuHeld = false;
  initialized = false;
  prefs: Prefs;
  run: FieldRun | null = null;
  /** The look the mouse or a finger left the player at, which the next tick takes. */
  look: [number, number] | null = null;
  private readonly acts = new ActQueue();
  /** What the open form changed and the run has not yet taken. */
  edits: Partial<Pick<MissionFile, 'look' | 'origin' | 'path' | 'intro'>> = {};
  private skipLabel: SkipLabel = 'scene';
  private practiceShown: { shown: boolean; pad: boolean } | null = null;
  private wantLock = false;
  /** The player left the campaign to choose another commander: the title opens the commander screen as it shows. */
  switching = false;
  readonly out: ShellOut;
  private readonly kit: Kit;

  constructor(out: ShellOut, prefs: Prefs, kit: Kit) {
    [this.out, this.prefs, this.kit] = [out, prefs, kit];
    this.commanders = new CommanderSelect(this, out);
  }
  get localCrew(): boolean {
    return !this.out.account;
  }
  /** Whether the run is paused, with the pauses asked and not yet taken: each turns the run's pause over. */
  get paused(): boolean {
    return !!this.run && this.run.paused !== this.acts.turnsPause;
  }
  /** The staged appearance, history or hull preview overlays the authoritative file until the next scene. */
  get profile(): MissionFile | null {
    const file = this.run?.profile;
    if (!file) return null;
    const { look = file.look } = this.edits;
    // Preview a wardrobe change even if a turn arrived in the same frame.
    return { ...file, ...this.edits, look: { ...look, ...this.acts.wardrobe } };
  }
  /** What a run made again does, as it stands at the title: `go` on through the crossing to its file, where it had left
   *  the title for the campaign; `choose` a commander; or stay (null). A practice file is never kept, so a practice
   *  run made again stays at the title. */
  get next(): 'choose' | 'go' | null {
    if (this.commanders.next) return this.commanders.next;
    return this.run && stageOf(this.run.step).screen !== 'title' && !this.run.profile.practice ? 'go' : null;
  }
  /** `playable()`: a step the player moves in, not paused or down. */
  playable(): boolean {
    const run = this.run;
    const form = this.route === 'foundry' || this.refit.open;
    return !!run && !form && stageOf(run.step).play && !this.paused && !run.dead;
  }
  /** What the mission asks of the page where the run is now. */
  get stage(): MissionStage | undefined {
    return this.run ? stageOf(this.run.step) : undefined;
  }
  /** Asks the next tick to apply `act`. */
  act(act: MissionAct): void {
    this.acts.add(act);
  }
  /** Paint the commander's portrait with pending edits applied. */
  portrait(): void {
    if (this.profile && this.run) this.out.portrait(this.profile, this.run.t);
  }
  /** What the next tick applies besides the controls: the look and the acts. Taken once. */
  take(): Pick<MissionInput, 'look' | 'acts' | 'fire' | 'aim' | 'interact'> {
    if (this.quick.active && this.run && this.playable()) {
      const command = this.quick.take(this.run);
      if (command) this.acts.first(command);
    }
    const acts = this.acts.take();
    const taken = {
      ...(this.triggerTap && this.playable() && { fire: true }),
      ...(this.playable() && this.interaction.takeRelease() && { interact: false }),
      ...(this.look && { look: this.look }),
      ...(acts.length > 0 && { acts }),
    };
    [this.triggerTap, this.look] = [false, null];
    return taken;
  }

  made(run: FieldRun, events: readonly MissionEvent[]): void {
    this.resetInput();
    this.speech.stop();
    this.dialogue = new OrbitDialogue();
    this.music = new ThreatMusic();
    this.wrist.reset();
    this.acts.clear();
    [this.look, this.edits] = [null, {}];
    if (!this.commanders.stays) this.closeMenu();
    this.commanders.made();
    this.stepped(run, events);
  }
  /** The run after a tick, and what it said. */
  stepped(run: FieldRun, events: readonly MissionEvent[]): void {
    if (this.run?.step !== run.step || run.dead || run.paused)
      for (const chord of [this.quick, this.orders]) chord.reset();
    // Finish can arrive on an early skip. Never announce a deck line over the next scene.
    const { note, say } = events.some((event) => event.kind === 'finish')
      ? { note: null, say: '' }
      : this.dialogue.read(run, this.wrist.active);
    const cue = pickupCue(run.loot, this.run?.loot, run.t);
    if (cue && !run.dead && !run.paused) this.effect(cue);
    const effects = run.weaponEffects ?? fieldEffects(run);
    const previous = this.run;
    this.run = { ...run, note, ...(effects && { weaponEffects: effects }) };
    if (this.route === 'foundry' && run.profile.pledge) this.closeMenu();
    this.refit.follow();
    const change = this.music.update(run);
    if (change && !events.some((event) => event.kind === 'scene')) this.out.score({ kind: 'cue', name: change });
    for (const event of events) if (!originalCall(run, event)) this.hook(event);
    if (this.route === 'paused') syncReturn(this.out, previous, run);
    followCargo(this, previous);
    this.tracks.follow(this.run, this.prefs.steady, events);
    this.speech.follow(this.run, this.route === 'complete' || (this.wrist.active && stageOf(run.step).play));
    if (say && !this.route) this.announce(say);
  }
  /** `sound()`: the score at the player's volume; its cue follows the run's step. */
  sound(): void {
    this.tracks.volume(this.prefs);
  }

  resetInput(): void {
    this.interaction.clear();
    this.bladeInput.clear();
    for (const chord of [this.quick, this.orders]) chord.reset();
    for (const down of [this.pressed, this.keyOf, this.touches]) down.clear();
    this.triggerTap = this.zoom = this.held = false;
    this.cursor = null;
  }
  /** `release()`: the input let go, and the pointer's lock. */
  release(): void {
    this.resetInput();
    if (this.locked || this.wantLock) this.out.lock(false);
    this.wantLock = false;
  }
  /** Asks for the pointer's lock, as a press in play does. */
  takeLock(): void {
    this.wantLock = true;
    this.out.lock(true);
  }
  /** Of input nothing else reads now, whether the page has the mouse; under a `screen` of the page's it is let go. */
  hearLock(events: readonly InputEvent[], screen = false): void {
    for (const event of events) if (event.kind === 'lock') this.locked = event.held;
    if (screen && this.locked) this.release();
  }
  /** A screen shut over play, or over a walk the caller vouches for: the mouse is the view's again, with no press. */
  handBack(walks = !!this.stage?.play || !!this.stage?.cutIn): void {
    if (walks && !this.route && !this.wantLock && !this.padMode && !this.touchMode) this.takeLock();
  }
  wristKey(key: WristKey) {
    if (!this.run || !this.playable() || !this.wrist.input(key, this.run)) return;
    this.release();
    if (!this.wrist.raised) this.handBack();
    this.waitForTrigger = true;
    this.effect('click');
  }

  beginOrbitals(caller: Caller): void {
    if (!this.run || this.route || this.wrist.active || !this.playable()) return;
    if (this.orders.active) return this.orders.cancelTap();
    if (caller === 'tab' && this.orbitalsOpen) return this.quick.reset();
    if (!this.quick.begin(this.run, caller)) return;
    this.bladeInput.clear();
    this.triggerTap = this.held = false;
    this.pressed.delete('j');
    for (const [id, touch] of this.touches) if (touch.k === 'fire') this.touches.delete(id);
    this.waitForTrigger = true;
  }

  /** Handles a single press from any input device. */
  action(key: string): void {
    shellAction(this, this.out, this.dialogue, key);
  }

  /** The title's start: the commander screen. */
  begin(): void {
    if (this.stage?.screen !== 'title') return;
    this.sound();
    this.practiceKeys(false);
    this.commanders.open();
  }

  /** On from the title into the crossing, as the commander the room plays. */
  goOn(): void {
    if (this.stage?.screen !== 'title') return;
    this.closeMenu();
    this.sound();
    this.act('begin');
  }

  /** The commander screen, as `CommanderSelect` has it now. */
  showCommanders(menu: Commanders): void {
    if (this.route !== menu.kind) turn(0);
    this.route = menu.kind;
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
  }

  /** Back from the commander screen to the title. */
  toTitle(): void {
    this.closeMenu();
    this.practiceKeys(true);
  }

  /** `practiceVault()` and `practiceBeacon()`: the vault encounter, or the throw drill, from the title. */
  practice(drill: boolean): void {
    if (!this.initialized || this.stage?.screen !== 'title') return;
    this.sound();
    this.out.film(false);
    this.resetInput();
    this.act(drill ? 'throwDrill' : 'practiceVault');
    if (!drill) return;
    // The drill's file wears a new file's look, as the title's does.
    this.out.arms(this.profile ? handOf(this.run ?? {}, this.profile) : 2);
    this.announce(drillLine(this.padMode ? 'pad' : this.touchMode ? 'touch' : 'keys'));
  }

  togglePause(focus?: 'utility' | 'buffs', court?: SocialSnapshot): void {
    const run = this.run;
    if (!run || run.dead || (this.route && this.route !== 'paused')) return;
    if (focus && pauseContext(run, run.profile) !== 'deployment') return;
    const { screen, film } = stageOf(run.step);
    if (screen === 'title' || screen === 'crossing') return;
    // The meeting stays paused until boarding: on a first visit only the menu changes, as in the room's debriefed().
    const over = debriefed(run);
    if (this.route === 'paused' && cargoView(run)?.source) this.act({ cargo: CLOSE_CARGO });
    if (!over) this.act('pause');
    const paused = over ? !this.route : this.paused;
    if (paused) {
      this.release();
      this.wrist.reset();
      this.openMenu('paused', focus, court);
    } else {
      this.closeMenu();
      this.skip(!over && film ? this.skipLabel : null);
    }
    this.out.score({ kind: 'pause', paused });
  }

  /** The page was hidden or shown: the input is let go, and a step in play pauses as the page hides. */
  shown(hidden: boolean): void {
    this.resetInput();
    if (!this.run) return;
    if (hidden && ((this.playable() && this.stage?.screen !== 'hub') || (this.stage?.cutIn && !this.paused)))
      this.togglePause();
    this.out.score({ kind: 'pause', paused: this.paused && this.route !== 'complete' });
  }

  /** The settings as the page changed them: the run's options and the score's volume. */
  heardPrefs(prefs: Prefs): void {
    const before = this.prefs;
    this.prefs = prefs;
    if (!this.run) return;
    if (prefs.assist !== before.assist || prefs.story !== before.story || prefs.steady !== before.steady)
      this.act({ options: { assist: prefs.assist, story: prefs.story, steady: prefs.steady } });
    this.sound();
  }

  choose(choice: Choice): void {
    const run = this.run;
    if (!run) return;
    const profile = this.profile ?? run.profile;
    switch (choice.kind) {
      case 'click':
        return this.effect('click');
      case 'localPilot':
        // The local room owns the save. Rejoining here would discard the unsaved callsign.
        if (!this.out.account && stageOf(run.step).form === 'account') {
          this.act({ account: choice.alias });
          this.sound();
        }
        return;
      case 'register':
      case 'signIn':
        return this.commanders.account(choice.alias, choice.password, choice.kind === 'signIn');
      case 'account':
        return this.out.askAccount?.(choice.ask);
      case 'refit':
      case 'module':
      case 'ordnance':
      case 'bring':
        return this.refit.heard(choice);
      case 'commission':
      case 'livery':
      case 'look':
      case 'confirmLook':
      case 'history':
      case 'editLook':
      case 'signPledge':
      case 'confirmHistory': {
        if (choice.kind === 'commission' && this.refit.open) return this.refit.heard(choice);
        const { form } = stageOf(run.step);
        const change = creationChoice(choice, profile, form, this.route === 'foundry');
        if (!change) return;
        if ('preview' in change)
          return void (this.edits = change.preview.intro ? change.preview : { ...this.edits, ...change.preview });
        if (choice.kind === 'confirmLook') turn(0);
        this.act(change.act);
        if (choice.kind === 'confirmHistory') this.sound();
        return;
      }
      case 'cargo':
        if (this.route === 'paused' && this.paused && cargoView(run)) this.act({ cargo: choice.command });
        return;
      case 'armory':
      case 'packAction': {
        if (this.route !== 'paused' || !this.paused) return;
        const act = packAction(this.kit, run, choice);
        if (!act) return;
        if (typeof act === 'object') this.act(act);
        this.togglePause();
        if (typeof act === 'string') this.act(act);
        return;
      }
      case 'wardrobe': {
        const paused = this.route === 'paused' && this.paused;
        const { outfit, headset, trying } = choice;
        const wardrobe = trying ? null : wardrobeAct(run, profile, choice, { alone: this.localCrew, paused });
        if (wardrobe) this.acts.dress(wardrobe);
        else if (!trying) return;
        if (this.route === 'paused') this.out.pauseActor({ ...profile, look: { ...profile.look, outfit, headset } });
        return;
      }
      case 'wearTitle':
        if (this.route === 'paused' && profile.cleared) this.act({ wearTitle: choice.title });
        return;
      case 'turnCommander':
        if (this.route !== 'create' && (this.route !== 'paused' || !canDress(run))) return;
        turn(choice.direction);
        if (this.route === 'paused') this.out.pauseActor(profile);
        return;
      case 'resume':
        return this.route === 'paused' ? this.togglePause() : this.refit.leave();
      case 'saveTitle':
      case 'switchCommander':
        this.act({ title: true });
        this.switching = choice.kind === 'switchCommander';
        return this.out.score({ kind: 'pause', paused: false });
      case 'commander':
        return this.commanders.heard(choice);
      case 'retry':
        this.release();
        return this.act({ retry: false });
      case 'board':
        if (this.route !== 'complete' || !profile.cleared || profile.practice) return;
        // Ask the room to open the existing orbit checkpoint, using the same acts as a returning player.
        this.act({ title: false });
        return this.act('begin');
      case 'finish':
        return this.act({ title: false });
      case 'skip':
        return this.act('skip');
      case 'practice':
        return this.practice(choice.drill);
      case 'pointer':
        return void ([this.padMode, this.touchMode] = [false, choice.touch]);
      case 'envoy': // Each of these is heard by its own desk alone.
      case 'social':
      case 'crew':
      case 'briefing':
    }
  }

  // The encounter clock owns Fletcher, including late joins and pauses.
  private effect(name: string, pan = 0, voice: string | null = name, spot?: Spot): void {
    if (spot && this.run) this.tracks.open(this.run);
    if (voice && voice !== 'strafe') this.out.score({ kind: 'fx', voice, pan, ...(spot && { at: spot }) });
  }

  private announce(text: string): void {
    this.out.menus({ kind: 'announce', text });
  }

  private skip(label: SkipLabel | null): void {
    this.out.menus({ kind: 'skip', label });
  }

  practiceKeys(shown: boolean): void {
    const now = { shown, pad: this.padMode };
    if (this.practiceShown?.shown === now.shown && this.practiceShown.pad === now.pad) return;
    this.practiceShown = now;
    this.out.menus({ kind: 'practice', ...now });
  }

  openMenu(kind: Opened, focus?: 'utility' | 'buffs', court?: SocialSnapshot): void {
    const { run, profile } = this;
    if (!run || !profile) return;
    const played = { touch: this.touchMode, pad: this.padMode, localCrew: this.localCrew };
    const menu =
      kind === 'paused'
        ? pausedOf(this.kit, run, profile, played, focus, court)
        : menuOf(this.kit, kind, run, profile, {
            ...played,
            online: !!this.out.account,
            discord: this.commanders.discord,
            settled: this.out.settled(),
          });
    const ended = menu.kind === 'outcome' ? JSON.stringify({ ...menu, seconds: 0 }) : '';
    // A page's own copy of a shared mission can end before the room's does, whose end says the same again.
    if (ended && this.route === 'outcome' && ended === this.ended) return;
    [this.route, this.ended] = [menu.kind, ended];
    const actor = menu.kind === 'paused' && menu.context !== 'intro';
    if (kind === 'create' || actor) turn(0);
    if (kind === 'create' || kind === 'history') this.out.portrait(profile, run.t);
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
    if (actor) this.out.pauseActor(profile);
  }

  closeMenu(): void {
    if (!this.route) return;
    if (this.route === 'commanders') this.commanders.closed();
    this.route = '';
    this.out.menus({ kind: 'menu', menu: null, prefs: this.prefs });
    this.handBack();
  }

  /** A large batch of acts can delay boarding until a later tick. */
  get boarding(): boolean {
    return this.acts.asks('boardVessel');
  }

  /** Switch the paused, completed meeting to its deck on the same tick in the page and the room. */
  boardVessel(): boolean {
    const run = this.run;
    if (!run || !run.profile.cleared || run.profile.practice || run.dead || this.route || this.wrist.active)
      return false;
    const { screen } = stageOf(run.step);
    if (screen === 'hub') return true;
    if (!debriefed(run) || !run.paused || !this.paused || stageOf(run.profile.save).screen !== 'hub') return false;
    if (this.boarding) return true;
    this.release();
    this.act('boardVessel');
    return true;
  }

  /** Leave the local view of Sol Court on the mission's original completion screen. */
  debrief(): void {
    this.openMenu('complete');
  }

  /** What the run said, as its hooks were answered. */
  private hook(event: MissionEvent): void {
    switch (event.kind) {
      case 'fx':
        return this.effect(...bodySound(event, this.run));
      case 'scene':
        return this.show(event.step, event.prev);
      case 'announce':
        return this.announce(event.text);
      case 'cross':
        return this.out.film(false);
      case 'finish':
        this.release();
        if (this.stage?.screen === 'debrief' && this.profile?.cleared && !this.profile.practice && this.out.land)
          return this.out.land();
        return this.debrief();
      case 'defeat':
        this.release();
        return this.openMenu('defeat');
      case 'save':
      case 'damage':
      case 'burst':
      case 'clear':
      case 'ordnance':
        return; // The room keeps the file; impact effects belong to the frame, and a strike's sounds to its track.
    }
  }

  /** `show(step, prev)`: the score's cue, the menus, the skip button and the canvas's name as a step begins. */
  private show(step: Step, prev: Step): void {
    this.out.score({ kind: 'cue', name: this.music.scene(step) });
    // A scene ends the pause of a mission played alone. A Company's begins under the menu of one who waited for it.
    if (!this.commanders.stays && !this.paused) this.closeMenu();
    this.edits = {};
    const stage = stageOf(step);
    this.skipLabel = stage.cutIn ? (this.padMode ? 'pad' : this.touchMode ? 'touch' : 'keys') : 'scene';
    this.skip(stage.skippable ? this.skipLabel : null);
    this.practiceKeys(stage.screen === 'title' && !this.commanders.stays);
    if (stage.cutIn) {
      this.resetInput();
      this.waitForTrigger = true;
    } else if (stage.screen === 'title') {
      this.waitForTrigger = false;
      this.release();
    } else if (!stage.play) this.release();
    if (stage.screen === 'title') {
      if (!this.prefs.steady) this.out.film(true);
      this.out.menus({ kind: 'playing', where: 'title' });
      if (this.switching) this.begin();
      this.switching = false;
    } else if (stage.screen === 'crossing') this.effect('flyby');
    else if (stage.form === 'account' && this.commanders.callsign) this.act({ account: this.commanders.callsign });
    else if (stage.form) this.openMenu(stage.form === 'pledge' ? 'foundry' : stage.form);
    else if (stage.firstFilm) this.out.film(false);
    else if (stage.handsSeen) this.out.arms(this.profile ? handOf(this.run ?? {}, this.profile) : 2);
    if (stage.play && !stageOf(prev).play) {
      this.out.menus({ kind: 'playing', where: playedAt(this.run) });
      if (stage.screen === 'hub' && this.profile && needsFoundry(this.profile)) {
        this.release();
        this.openMenu('foundry');
      }
    }
  }

  /** `run.p` with the look the next tick takes, as the reference's run held it between ticks. */
  facing(): { yaw: number; pitch: number } | null {
    const player = this.run?.p;
    if (!player) return null;
    const [yaw, pitch] = this.look ?? [player.yaw, player.pitch];
    return { yaw, pitch };
  }

  turn(yaw: number, pitch: number): void {
    const phase = this.run && rescueStep(this.run);
    const facing = this.facing();
    if (!facing || (phase && !rescueCanMove(phase))) return;
    const [down, up] = (this.run && mountOf(this.run)?.tilt) ?? [-1.28, 1.26];
    this.look = [angle(facing.yaw + yaw), clamp(facing.pitch - pitch, down, up)];
  }
}

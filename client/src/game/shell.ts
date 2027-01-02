// Maps controls, menus and sound hooks to the mission clock. controls.ts reads input, and the room applies changes.
import { turnView } from './seatControls.ts';
import { bodySound } from './bodySound.ts';
import { Refit } from './refit.ts';
import { creationChoice, needsFoundry } from './foundry.ts';
import { CargoDesk, cargoView, LootScene } from './cargoView.ts';
import { CLOSE_CARGO } from '../../../shared/fieldCargo.ts';
import { ActQueue } from './actQueue.ts';
import { BladeInput, Interaction, WheelGesture } from './controls.ts';
import { CommanderSelect } from './commanderSelect.ts';
import { MissionAir } from './missionAir.ts';
import { OrbitDialogue, originalCall } from '../mission/dialogue.ts';
import { pickupCue } from '../mission/loot.ts';
import { mountOf } from '../mission/mount.ts';
import { Wrist, type WristKey } from '../mission/wrist.ts';
import { turn } from '../mission/crew/native.ts';
import type { Finger } from '../mission/scene/frame.ts';
import { fieldEffects } from '../platform/fieldEffects.ts';
import { handOf } from '../platform/fieldIdentity.ts';
import { stageOf } from '../platform/introStage.ts';
import type { InputEvent } from '../platform/input.ts';
import type { MissionStage } from '../platform/missionStage.ts';
import { boardingFrom, debriefed, fieldLoot, pauseContext } from '../platform/missionAccess.ts';
import type { SocialSnapshot } from '../platform/social.ts';
import type { Commanders } from '../platform/accountMessages.ts';
import type { Choice, Menu, Prefs, RelayVisit, SkipLabel } from '../platform/messages.ts';
import type { MissionAct, MissionInput } from '../rules/input.ts';
import type { MissionEvent, MissionFile, Step } from '../rules/mission.ts';
import { canDress, packAction, playedAt, syncReturn, type FieldRun, type Kit, menuOf, pausedOf } from './menuState.ts';
import { wardrobeAct } from './pauseChoices.ts';
import { QuickCall, type Caller } from './quickCall.ts';
import { SquadCall } from './squadCall.ts';
import { commands } from '../mission/scene/squadHud.ts';
import { shellAction } from './shellAction.ts';
import { ThreatMusic } from './threatMusic.ts';
import { SoundTracks } from './soundTracks.ts';
import { SpeechTrack } from './speechTrack.ts';
import type { ShellOut } from './shellOut.ts';

type Route = Menu['kind'];
/** What the shell opens by name: the commander screen opens itself, and a mission's end stands in for a defeat. */
type Opened = Exclude<Route, 'commanders' | 'outcome'>;

export class Shell {
  readonly air = new MissionAir();
  private dialogue = new OrbitDialogue();
  private music = new ThreatMusic();
  private readonly tracks = new SoundTracks((command) => this.out.score(command));
  private readonly speech = new SpeechTrack(
    (command) => this.out.score(command),
    () => {
      // Keep the channel open for Venn's final answer during the hand release.
      if (this.run?.rescue?.phase !== 'loss') this.tracks.effect(this.run, 'comm');
    },
  );
  private cargo = new CargoDesk();
  looting: LootScene | undefined;
  readonly commanders: CommanderSelect;
  readonly refit = new Refit(this);
  route: Route | '' = '';
  /** What the card of a mission's end says while it is open, but for its clock. */
  private ended = '';
  padMode = false;
  vehicleThirdPerson = false;
  readonly wrist = new Wrist();
  readonly quick = new QuickCall();
  readonly orders = new SquadCall();
  readonly wheel = new WheelGesture();
  get orbitalsOpen() {
    return this.quick.open;
  }
  touchMode = false;
  waitForTrigger = false;
  /** Buttons the mounted Codex took. A continuous seat action needs a fresh press after it closes. */
  readonly mapButtons = new Set<number>();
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
  private wantLock = false;
  /** The player left the campaign to choose another commander: the title opens the commander screen as it shows. */
  switching = false;
  readonly out: ShellOut;
  private readonly kit: Kit;

  constructor(out: ShellOut, prefs: Prefs, kit: Kit) {
    [this.out, this.prefs, this.kit] = [out, prefs, kit];
    this.commanders = new CommanderSelect(this, out);
  }
  /** Whether a scripted voice has the shared speech channel. */
  get speaking(): boolean {
    return this.speech.active;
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
  /** The same on-foot layout drives key events and walking after a menu closes. */
  get fieldKeyboard() {
    const stage = this.stage;
    return this.run && stage?.play && stage.screen !== 'hub' && !mountOf(this.run) ? this.prefs : undefined;
  }
  act(act: MissionAct): void {
    this.acts.add(act);
  }
  /** Paint the commander's portrait with pending edits applied. */
  portrait(): void {
    if (this.profile && this.run) this.out.portrait(this.profile, this.run.t);
  }
  /** What the next tick applies besides the controls: the look and the acts. Taken once. */
  take(): Pick<MissionInput, 'look' | 'acts' | 'fire' | 'aim' | 'interact' | 'orbitals'> {
    if (this.quick.active && this.run && this.playable()) {
      const command = this.quick.take(this.run);
      if (command) this.acts.first(command);
    }
    const consumed = this.cargo.take(this, this.playable() && this.interaction.takeRelease());
    const acts = this.acts.take();
    const taken = {
      ...(this.orbitalsOpen && this.playable() && { orbitals: true }),
      ...(this.triggerTap && this.playable() && { fire: true }),
      ...(consumed && { interact: false }),
      ...(this.look && { look: this.look }),
      ...(acts.length > 0 && { acts }),
    };
    [this.triggerTap, this.look] = [false, null];
    return taken;
  }

  made(run: FieldRun, events: readonly MissionEvent[], behind = false): void {
    this.resetInput();
    this.speech.stop();
    this.dialogue = new OrbitDialogue();
    this.cargo = new CargoDesk();
    this.air.reset();
    this.music = new ThreatMusic();
    this.wrist.reset();
    this.mapButtons.clear();
    this.acts.clear();
    [this.look, this.edits] = [null, {}];
    if (!this.commanders.stays) this.closeMenu();
    this.commanders.made();
    this.stepped(run, events, behind);
    this.handBack();
  }
  stepped(run: FieldRun, events: readonly MissionEvent[], behind = false): void {
    if (this.run?.step !== run.step || run.dead || run.paused)
      for (const chord of [this.quick, this.orders]) chord.reset();
    if (this.orders.active && (!commands(run) || mountOf(run))) this.orders.reset();
    // Simulation follows the input frame. Never paint a seat's open map on the soldier who just got out.
    if (this.wrist.active && !this.wrist.current(run)) {
      this.wrist.reset();
      this.handBack(stageOf(run.step).play && !run.dead && !run.paused);
    }
    // Finish can arrive on an early skip. Never announce a deck line over the next scene.
    const finished = events.some((event) => event.kind === 'finish');
    const field = finished ? null : this.dialogue.read(run, this.wrist.active, events, behind);
    if (finished || behind) this.air.reset();
    const extra = finished || behind ? null : this.air.read(run, !!field?.note || this.wrist.active || !!this.route);
    const said = extra ?? field;
    const cue = pickupCue(run.loot, this.run?.loot, run.t);
    if (cue && !run.dead && (!run.paused || this.looting?.live)) this.tracks.effect(this.run, cue);
    const effects = run.weaponEffects ?? fieldEffects(run);
    const previous = this.run;
    this.run = { ...run, note: this.speech.caption(run, said?.note), ...(effects && { weaponEffects: effects }) };
    if (this.route === 'foundry' && run.profile.pledge) this.closeMenu();
    this.refit.follow();
    const change = this.music.update(run);
    if (change && !events.some((event) => event.kind === 'scene')) this.out.score({ kind: 'cue', name: change });
    for (const event of events) if (!originalCall(run, event)) this.hook(event);
    if (this.route === 'paused') syncReturn(this.out, previous, run);
    this.cargo.follow(this, previous, behind);
    const played = { ...this.run, paused: run.paused && !this.looting?.live };
    this.tracks.follow(played, this.prefs.steady, events);
    const hidden = behind || finished || this.route === 'complete' || (this.wrist.active && stageOf(run.step).play);
    this.speech.follow(played, hidden);
    if (said?.say && !this.route) this.announce(said.say);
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
  /** A screen or a film ended over play, or over a walk the caller vouches for: the mouse is the view's, unpressed. */
  handBack(walks = !!this.stage?.play || !!this.stage?.cutIn): void {
    if (walks && !this.route && !this.wantLock && !this.padMode && !this.touchMode) this.takeLock();
  }
  wristKey(key: WristKey) {
    if (!this.run || !this.playable() || !this.wrist.input(key, this.run)) return;
    this.release();
    if (!this.wrist.raised) this.handBack();
    this.waitForTrigger = true;
    this.tracks.effect(this.run, 'click');
  }

  beginOrbitals(caller: Caller): void {
    this.quick.begin(this, caller);
  }

  action(key: string): void {
    shellAction(this, this.out, this.dialogue, key);
  }

  begin(): void {
    if (this.stage?.screen !== 'title') return;
    this.sound();
    this.commanders.open();
  }

  /** On from the title into the crossing, as the commander the room plays. */
  goOn(): void {
    if (this.stage?.screen !== 'title') return;
    this.closeMenu();
    this.sound();
    this.act('begin');
  }

  showCommanders(menu: Commanders): void {
    if (this.route !== menu.kind) turn(0);
    this.looting = undefined;
    this.route = menu.kind;
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
  }

  toTitle(): void {
    this.closeMenu();
  }

  // The relay captures deck inputs but recovered voices still use the game's audio context.
  private atTerminal = false;
  togglePause(focus?: 'utility' | 'buffs', court?: SocialSnapshot, terminal?: RelayVisit): void {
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
      this.openMenu('paused', focus, court, terminal);
    } else {
      this.closeMenu();
      this.skip(!over && film ? this.skipLabel : null);
    }
    this.out.score({ kind: 'pause', paused: paused && !this.atTerminal && !this.looting?.live });
  }

  /** The page was hidden or shown: the input is let go, and a step in play pauses as the page hides. */
  shown(hidden: boolean): void {
    this.resetInput();
    if (!this.run) return;
    if (hidden && ((this.playable() && this.stage?.screen !== 'hub') || (this.stage?.cutIn && !this.paused)))
      this.togglePause();
    const silent = this.paused && !this.atTerminal && !this.looting?.live && this.route !== 'complete';
    this.out.score({ kind: 'pause', paused: silent });
  }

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
    if (!run || choice.kind === 'union' || choice.kind === 'inspection') return; // Handled by unionControls.
    const profile = this.profile ?? run.profile;
    switch (choice.kind) {
      case 'click':
        return this.tracks.effect(this.run, 'click');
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
      case 'wearGlyph':
        if (this.route === 'paused') this.commanders.wear(choice.glyph);
        return;
      case 'wearTitle':
        if (this.route === 'paused' && this.commanders.canWearTitle(profile, choice.title))
          this.act({ wearTitle: choice.title });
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
      case 'pointer':
        return void ([this.padMode, this.touchMode] = [false, choice.touch]);
      case 'firstWatch':
        if (this.route === 'paused' && boardingFrom(run) && this.out.watch?.change(choice.action, profile))
          this.togglePause();
        return;
      case 'courtRecords':
      case 'envoy': // Each of these is heard by its own desk alone.
      case 'welcome':
      case 'chat':
      case 'social':
      case 'crew':
      case 'briefing':
    }
  }

  private announce(text: string): void {
    this.out.menus({ kind: 'announce', text });
  }

  private skip(label: SkipLabel | null): void {
    this.out.menus({ kind: 'skip', label });
  }

  openMenu(kind: Opened, focus?: 'utility' | 'buffs', court?: SocialSnapshot, terminal?: RelayVisit): void {
    const { run, profile } = this;
    if (!run || !profile) return;
    const played = { touch: this.touchMode, pad: this.padMode, localCrew: this.localCrew };
    const pause = () => ({ ...played, prefs: this.prefs, insignia: this.commanders.insignia });
    const menu =
      kind === 'paused'
        ? {
            ...pausedOf(this.kit, run, profile, pause(), focus, court),
            ...(terminal && { terminal }),
          }
        : menuOf(this.kit, kind, run, profile, {
            ...played,
            online: !!this.out.account,
            discord: this.commanders.discord,
            settled: this.out.settled(),
          });
    const ended = menu.kind === 'outcome' ? JSON.stringify({ ...menu, seconds: 0 }) : '';
    // A page's own copy of a shared mission can end before the room's does, whose end says the same again.
    if (ended && this.route === 'outcome' && ended === this.ended) return;
    this.atTerminal = !!terminal;
    [this.route, this.ended] = [menu.kind, ended];
    this.looting = menu.kind === 'paused' && fieldLoot(menu) ? new LootScene(run) : undefined;
    const actor = menu.kind === 'paused' && menu.context !== 'intro' && !this.looting;
    if (kind === 'create' || actor) turn(0);
    if (kind === 'create' || kind === 'history') this.out.portrait(profile, run.t);
    const shown = this.out.watch?.present(menu, profile) ?? menu;
    this.out.menus({ kind: 'menu', menu: shown, prefs: this.prefs });
    if (actor && !terminal) this.out.pauseActor(profile);
  }

  closeMenu(): void {
    if (!this.route) return;
    this.atTerminal = false;
    this.looting = undefined;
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
    const from = this.route || this.wrist.active ? null : boardingFrom(this.run);
    if (from !== 'met' || !this.paused) return from === 'aboard';
    if (!this.boarding) {
      this.release();
      this.act('boardVessel');
    }
    return true;
  }

  /** Leave the local view of Sol Court on the mission's original completion screen. */
  debrief(): void {
    this.openMenu('complete');
  }

  /** What the run said, as its hooks were answered. */
  private hook(event: MissionEvent): void {
    const ends = event.kind === 'finish' || event.kind === 'defeat';
    if (ends) this.release();
    if (ends) this.out.score({ kind: 'pause', paused: false }); // It can end over a menu that had silenced it.
    switch (event.kind) {
      case 'fx':
        return this.tracks.effect(this.run, ...bodySound(event, this.run));
      case 'scene':
        return this.show(event.step, event.prev);
      case 'announce':
        return this.announce(event.text);
      case 'cross':
        return this.out.film(false);
      case 'finish':
        if (this.stage?.screen === 'debrief' && this.profile?.cleared && !this.profile.practice && this.out.land)
          return this.out.land();
        return this.debrief();
      case 'defeat':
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
    } else if (stage.screen === 'crossing') this.tracks.effect(this.run, 'flyby');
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
      this.handBack();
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
    turnView(this, yaw, pitch);
  }
}

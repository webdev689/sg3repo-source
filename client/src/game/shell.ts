// Maps controls, menus and sound hooks to the mission clock. Input is read in controls.ts,
// and the room applies each change to the run on the next tick.
import { rescueCanMove, rescueStep } from '../mission/scene/rescueGuide.ts';
import { BladeInput, Interaction, WheelGesture } from './controls.ts';
import { OrbitDialogue, originalCall } from '../mission/dialogue.ts';
import { pickupCue } from '../mission/loot.ts';
import { Wrist, type WristKey } from '../mission/wrist.ts';
import { turn } from '../mission/crew/native.ts';
import { style } from '../mission/crew/look.ts';
import type { Finger } from '../mission/scene/frame.ts';
import { angle, clamp } from '../mission/scene/shared.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { liveries } from '../platform/liveries.ts';
import { validVesselName } from '../platform/vesselName.ts';
import { stageOf } from '../platform/introStage.ts';
import type { MissionStage } from '../platform/missionStage.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { SocialSnapshot } from '../platform/social.ts';
import type { Choice, Menu, Prefs, SkipLabel } from '../platform/messages.ts';
import type { MissionAct, MissionEvent, MissionFile, MissionInput, Step } from '../rules/mission.ts';
import { canDress, packAction, type FieldRun, type Kit, menuOf, pausedOf } from './menuState.ts';
import { FallTrack } from './fallTrack.ts';
import { MomentTrack } from './momentTrack.ts';
import { RescueTrack } from './rescueTrack.ts';
import { SurveyTrack } from './surveyTrack.ts';
import { PantherTrack } from './pantherTrack.ts';
import { QuickCall, type Caller } from './quickCall.ts';
import { shellAction } from './shellAction.ts';
import { ThreatMusic } from './threatMusic.ts';
import { SpeechTrack } from './speechTrack.ts';
import { ACTS_MOST } from '../../../generated/messages/ts/rules.ts';
import type { ShellOut } from './shellOut.ts';

type Route = Menu['kind'];

export class Shell {
  private dialogue = new OrbitDialogue();
  private music = new ThreatMusic();
  private readonly falls = new FallTrack();
  private readonly moments = new MomentTrack();
  private readonly rescue = new RescueTrack((cue) => this.out.score(cue));
  private readonly survey = new SurveyTrack((command) => this.out.score(command));
  private readonly panthers = new PantherTrack((cue) => this.out.score(cue));
  private readonly speech = new SpeechTrack(
    (command) => this.out.score(command),
    () => {
      // Keep the channel open for Venn's final answer during the hand release.
      if (this.run?.rescue?.phase !== 'loss') this.effect('comm');
    },
  );
  route: Route | '' = '';
  padMode = false;
  readonly wrist = new Wrist();
  readonly quick = new QuickCall();
  readonly wheel = new WheelGesture();
  get orbitalsOpen() {
    return this.quick.open;
  }
  touchMode = false;
  /** Session preference. The room always reads the same aim and movement. */
  thirdPerson = false;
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
  initialized = false;
  readonly storable = true;
  prefs: Prefs;
  run: FieldRun | null = null;
  /** The look the mouse or a finger left the player at, which the next tick takes. */
  look: [number, number] | null = null;
  private acts: MissionAct[] = [];
  /** What the open form changed and the run has not yet taken. */
  private edits: Partial<Pick<MissionFile, 'look' | 'origin' | 'path' | 'intro'>> = {};
  private skipLabel: SkipLabel = 'scene';
  private practiceShown: { shown: boolean; pad: boolean } | null = null;
  private wantLock = false;
  private readonly out: ShellOut;
  private readonly kit: Kit;

  constructor(out: ShellOut, prefs: Prefs, kit: Kit) {
    [this.out, this.prefs, this.kit] = [out, prefs, kit];
  }
  get localCrew(): boolean {
    return !this.out.account;
  }
  /** Whether the run is paused, with the pauses asked and not yet taken: each turns the run's pause over. */
  get paused(): boolean {
    return !!this.run && this.run.paused !== (this.acts.filter((act) => act === 'pause').length % 2 === 1);
  }
  /** The staged appearance, history or hull preview overlays the authoritative file until the next scene. */
  get profile(): MissionFile | null {
    const file = this.run?.profile;
    if (!file) return null;
    const { look = file.look } = this.edits;
    // Preview a wardrobe change even if a turn arrived in the same frame.
    const edit = this.acts.findLast((act) => typeof act === 'object' && 'wardrobe' in act);
    return { ...file, ...this.edits, look: edit ? { ...look, ...edit.wardrobe } : look };
  }
  /** Whether a run made again goes on through the crossing to its file: it had left the title for the campaign. A
   *  practice file is never kept, so a practice run made again stays at the title. */
  get goesOn(): boolean {
    return !!this.run && stageOf(this.run.step).screen !== 'title' && !this.run.profile.practice;
  }
  /** `playable()`: a step the player moves in, not paused or down. */
  playable(): boolean {
    const run = this.run;
    return !!run && stageOf(run.step).play && !this.paused && !run.dead;
  }
  /** What the mission asks of the page where the run is now. */
  get stage(): MissionStage | undefined {
    return this.run ? stageOf(this.run.step) : undefined;
  }
  /** Asks the next tick to apply `act`. */
  act(act: MissionAct): void {
    this.acts.push(act);
  }
  /** Paint the commander's portrait with pending edits applied. */
  portrait(): void {
    const profile = this.profile;
    if (profile && this.run) this.out.portrait(profile, this.run.t);
  }
  /** What the next tick applies besides the controls: the look and the acts. Taken once. Acts past what the room
   *  takes in one tick wait for the next, the first always taken, so none waits for good. */
  take(): Pick<MissionInput, 'look' | 'acts' | 'fire' | 'aim' | 'interact'> {
    if (this.quick.active && this.run && this.playable()) {
      const command = this.quick.take(this.run);
      // Keep the two support ticks together even if other inputs fill the room's act budget.
      if (command) this.acts.unshift(command);
    }
    const fits = (count: number) =>
      new TextEncoder().encode(JSON.stringify(this.acts.slice(0, count))).length <= ACTS_MOST;
    let count = 1;
    while (count < this.acts.length && fits(count + 1)) count++;
    const acts = this.acts.splice(0, count);
    const taken = {
      ...(this.triggerTap && this.playable() && { fire: true }),
      ...(this.playable() && this.interaction.takeRelease() && { interact: false }),
      ...(this.look && { look: this.look }),
      ...(acts.length > 0 && { acts }),
    };
    this.triggerTap = false;
    this.look = null;
    return taken;
  }

  made(run: FieldRun, events: readonly MissionEvent[]): void {
    this.resetInput();
    this.speech.stop();
    this.dialogue = new OrbitDialogue();
    this.music = new ThreatMusic();
    this.wrist.reset();
    this.quick.reset();
    [this.acts, this.look, this.edits] = [[], null, {}];
    this.closeMenu();
    this.stepped(run, events);
  }
  /** The run after a tick, and what it said. */
  stepped(run: FieldRun, events: readonly MissionEvent[]): void {
    if (this.run?.step !== run.step || run.dead || run.paused) this.quick.reset();
    // Finish can arrive on an early skip. Never announce a deck line over the next scene.
    const { note, say } = events.some((event) => event.kind === 'finish')
      ? { note: null, say: '' }
      : this.dialogue.read(run, this.wrist.active);
    const cue = pickupCue(run.loot, this.run?.loot, run.t);
    if (cue && !run.dead && !run.paused) this.effect(cue);
    this.run = note === run.note ? run : { ...run, note };
    const change = this.music.update(run);
    if (change && !events.some((event) => event.kind === 'scene')) this.out.score({ kind: 'cue', name: change });
    for (const event of events) if (!originalCall(run, event)) this.hook(event);
    this.falls.follow(this.run, (cue) => this.out.score({ kind: 'aftermath', cue }));
    this.moments.follow(this.run, (voice, pan, gain) => this.out.score({ kind: 'fx', voice, pan, gain }));
    this.survey.follow(this.run, this.prefs.steady);
    this.panthers.follow(this.run);
    this.rescue.follow(this.run);
    this.speech.follow(this.run, this.route === 'complete' || (this.wrist.active && stageOf(run.step).play));
    if (say && !this.route) this.announce(say);
  }
  /** `sound()`: the score at the player's volume; its cue follows the run's step. */
  sound(): void {
    const { volume, speech, music, ambience, effects } = this.prefs;
    this.out.score({
      kind: 'volume',
      level: volume,
      ...(speech !== undefined && { speech }),
      ...(music !== undefined && { music }),
      ...(ambience !== undefined && { ambience }),
      ...(effects !== undefined && { effects }),
    });
  }

  resetInput(): void {
    this.interaction.clear();
    this.bladeInput.clear();
    this.quick.reset();
    this.pressed.clear();
    this.keyOf.clear();
    this.touches.clear();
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

  wristKey(key: WristKey) {
    if (!this.run || !this.playable() || !this.wrist.input(key, this.run)) return;
    this.release();
    this.waitForTrigger = true;
    this.out.score({ kind: 'fx', voice: 'click', pan: 0 });
  }

  beginOrbitals(caller: Caller): void {
    if (!this.run || this.route || this.wrist.active || !this.playable()) return;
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

  begin(): void {
    if (this.stage?.screen !== 'title') return;
    this.sound();
    this.act('begin');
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
    this.out.arms(this.profile ? fieldIdentity(this.profile).look.skin : 2);
    this.announce(
      this.padMode
        ? 'Throw drill. Hold D-pad up and press A to call the Gatling. RB throws a frag grenade.'
        : this.touchMode
          ? 'Throw drill. Tap Orbitals, then Gatling. Tap Throw for a frag grenade.'
          : 'Throw drill. Hold Q and press 1 to call the Gatling. G throws a frag grenade.',
    );
  }

  togglePause(focus?: 'utility' | 'buffs', court?: SocialSnapshot): void {
    const run = this.run;
    if (!run || run.dead || (this.route && this.route !== 'paused')) return;
    if (focus && pauseContext(run, run.profile) !== 'deployment') return;
    const { screen, film } = stageOf(run.step);
    if (screen === 'title' || screen === 'crossing' || screen === 'transit') return;
    // The meeting stays paused until boarding: on a first visit only the menu changes, as in the room's debriefed().
    const debriefed = screen === 'debrief' && run.age >= 10;
    if (!debriefed) this.act('pause');
    const paused = debriefed ? !this.route : this.paused;
    if (paused) {
      this.release();
      this.wrist.reset();
      this.openMenu('paused', focus, court);
    } else {
      this.closeMenu();
      this.skip(!debriefed && film ? this.skipLabel : null);
    }
    this.out.score({ kind: 'pause', paused });
  }

  /** The page was hidden or shown: the input is let go, and a step in play pauses as the page hides. */
  shown(hidden: boolean): void {
    this.resetInput();
    const run = this.run;
    if (!run) return;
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
      case 'envoy':
        return; // Only HomeRoute can own the active conversation.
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
        return this.account(choice.alias, choice.password, choice.kind === 'signIn');
      case 'commission':
      case 'livery': {
        const { livery } = choice;
        const { intro } = profile;
        if (!intro || this.stage?.form !== 'commission' || !Number.isInteger(livery) || !liveries[livery]) return;
        if (choice.kind === 'livery') {
          const vessel = validVesselName(choice.vessel) ? choice.vessel : '';
          this.edits = { intro: { ...intro, vessel, livery } };
        } else if (validVesselName(choice.name)) this.act({ commission: { name: choice.name, livery } });
        return;
      }
      case 'look':
        if (this.stage?.form === 'create') this.edits = { ...this.edits, look: choice.look };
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
        if (!canDress(run)) return;
        const { outfit, headset, owner } = choice;
        const valid = style({ outfit, headset });
        if (valid.outfit !== outfit || valid.headset !== headset) return;
        if (owner !== undefined) {
          if (this.out.account || owner !== profile.alias || !profile.cleared || stageOf(profile.save).screen !== 'hub')
            return;
          const { screen } = stageOf(run.step);
          if (screen !== 'hub' && !(screen === 'debrief' && run.paused && run.age >= 10)) return;
        } else if (this.route !== 'paused' || !this.paused) return;
        if (profile.look.outfit === outfit && profile.look.headset === headset) return;
        const last = this.acts.at(-1);
        if (typeof last === 'object' && 'wardrobe' in last) this.acts.pop();
        this.act({ wardrobe: { outfit, headset } });
        if (this.route === 'paused') this.out.pauseActor({ ...profile, look: { ...profile.look, outfit, headset } });
        return;
      }
      case 'turnCommander':
        if (this.route !== 'create' && (this.route !== 'paused' || !canDress(run))) return;
        turn(choice.direction);
        if (this.route === 'paused') this.out.pauseActor(profile);
        return;
      case 'confirmLook':
        if (this.stage?.form !== 'create') return;
        turn(0);
        return this.act({ look: profile.look });
      case 'history':
        if (this.stage?.form === 'history') this.edits = { ...this.edits, origin: choice.origin, path: choice.path };
        return;
      case 'editLook':
        if (this.stage?.form !== 'history') return;
        return this.act({ editLook: { origin: profile.origin, path: profile.path } });
      case 'confirmHistory':
        if (this.stage?.form !== 'history') return;
        this.act({ history: { origin: profile.origin, path: profile.path } });
        return this.sound();
      case 'resume':
        if (this.route === 'paused') this.togglePause();
        return;
      case 'saveTitle':
        this.act({ title: true });
        return this.out.score({ kind: 'pause', paused: false });
      case 'erase':
        // shortcut: the room keeps the file, and nothing here erases it yet; erase it once the room can.
        this.act({ title: false });
        this.sound();
        return this.out.score({ kind: 'pause', paused: false });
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
        [this.padMode, this.touchMode] = [false, choice.touch];
        return;
    }
  }

  /** The account form's entry, through the accounts: the reference's act once they take it, else their words. */
  private account(alias: string, password: string, returning: boolean): void {
    if (!this.out.account || this.stage?.form !== 'account') return;
    const refused = (why: string) => this.out.menus({ kind: 'accountRefused', why });
    this.out.account(alias, password, returning).then(
      (why) => {
        if (why !== null) return refused(why);
        if (this.stage?.form !== 'account') return;
        this.act({ account: alias });
        this.sound();
        if (returning) this.out.rejoin();
      },
      (error: unknown) => refused(error instanceof Error ? error.message : String(error)),
    );
  }

  // The encounter clock owns Fletcher, including late joins and pauses.
  private effect(name: string, pan = 0, voice: string | null = name): void {
    if (voice && voice !== 'strafe') this.out.score({ kind: 'fx', voice, pan });
  }

  private announce(text: string): void {
    this.out.menus({ kind: 'announce', text });
  }

  private skip(label: SkipLabel | null): void {
    this.out.menus({ kind: 'skip', label });
  }

  /** The title's practice buttons, shown or not, their keys by how the player last played; said as they change. */
  practiceKeys(shown: boolean): void {
    const now = { shown, pad: this.padMode };
    if (this.practiceShown?.shown === now.shown && this.practiceShown.pad === now.pad) return;
    this.practiceShown = now;
    this.out.menus({ kind: 'practice', ...now });
  }

  private openMenu(kind: Route, focus?: 'utility' | 'buffs', court?: SocialSnapshot): void {
    const run = this.run;
    const profile = this.profile;
    if (!run || !profile) return;
    this.route = kind;
    const played = { touch: this.touchMode, pad: this.padMode, storable: this.storable, localCrew: this.localCrew };
    const menu =
      kind === 'paused'
        ? pausedOf(this.kit, run, profile, played, focus, court)
        : menuOf(this.kit, kind, run, profile, this.storable, !!this.out.account);
    const actor = menu.kind === 'paused' && menu.context !== 'intro';
    if (kind === 'create' || actor) turn(0);
    if (kind === 'create' || kind === 'history') this.out.portrait(profile, run.t);
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
    if (actor) this.out.pauseActor(profile);
  }

  private closeMenu(): void {
    if (!this.route) return;
    this.route = '';
    this.out.menus({ kind: 'menu', menu: null, prefs: this.prefs });
  }

  /** A large batch of acts can delay boarding until a later tick. */
  get boarding(): boolean {
    return this.acts.includes('boardVessel');
  }

  /** Switch the paused, completed meeting to its deck on the same tick in the page and the room. */
  boardVessel(): boolean {
    const run = this.run;
    if (!run || !run.profile.cleared || run.profile.practice || run.dead || this.route || this.wrist.active)
      return false;
    const { screen } = stageOf(run.step);
    if (screen === 'hub') return true;
    if (
      screen !== 'debrief' ||
      !run.paused ||
      !this.paused ||
      run.age < 10 ||
      stageOf(run.profile.save).screen !== 'hub'
    )
      return false;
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
      case 'fx': {
        // The rules share two event names across traversal. Use the pose on this tick so
        // only a boost fires the pack and a ledge grab precedes the later foot plant.
        const motion = this.run?.p.motion;
        if (event.voice === 'dash' && motion?.kind === 'slide') return this.effect(event.name, event.pan, 'scrape');
        if (event.voice === 'step' && motion) {
          if (motion.kind === 'jump') return this.effect(event.name, event.pan, 'boot');
          if (motion.kind === 'ground' && motion.impact > 0.27) return this.effect(event.name, event.pan, 'landing');
          if ((motion.kind === 'climb' || motion.kind === 'mantle') && motion.tick <= 2)
            return this.effect(event.name, event.pan, 'cloth');
        }
        if (event.voice?.startsWith('blade'))
          return this.effect(event.voice + (this.run?.profile.starter || 'Crimson'), event.pan);
        return this.effect(event.name, event.pan, event.voice);
      }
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
      case 'burst':
      case 'clear':
        // The room keeps the file; the particles are the frame's.
        return;
    }
  }

  /** `show(step, prev)`: the score's cue, the menus, the skip button and the canvas's name as a step begins. */
  private show(step: Step, prev: Step): void {
    this.out.score({ kind: 'cue', name: this.music.scene(step) });
    this.closeMenu();
    this.edits = {};
    const stage = stageOf(step);
    this.skipLabel = stage.cutIn ? (this.padMode ? 'pad' : this.touchMode ? 'touch' : 'keys') : 'scene';
    this.skip(stage.skippable ? this.skipLabel : null);
    this.practiceKeys(stage.screen === 'title');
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
    } else if (stage.screen === 'crossing') this.effect('flyby');
    else if (stage.form) this.openMenu(stage.form);
    else if (stage.firstFilm) this.out.film(false);
    else if (stage.handsSeen) this.out.arms(this.profile ? fieldIdentity(this.profile).look.skin : 2);
    if (stage.play && !stageOf(prev).play) {
      const where = this.profile?.drill ? 'drill' : stage.screen === 'hub' ? 'orbit' : 'raum';
      this.out.menus({ kind: 'playing', where });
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
    if (phase && !rescueCanMove(phase)) return;
    const facing = this.facing();
    if (!facing) return;
    this.look = [angle(facing.yaw + yaw), clamp(facing.pitch - pitch, -1.28, 1.26)];
  }
}

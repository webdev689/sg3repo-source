// Maps controls, menus and sound hooks to the mission clock. Input is read in controls.ts,
// and the room applies each change to the run on the next tick.
import { rescueCanMove, rescueStep } from '../mission/scene/rescueGuide.ts';
import { Interaction, KEYED } from './controls.ts';
import { OrbitDialogue, originalCall } from '../mission/dialogue.ts';
import { Wrist, type WristKey } from '../mission/wrist.ts';
import { turn } from '../mission/crew/native.ts';
import type { Finger } from '../mission/scene/frame.ts';
import { angle, clamp, manual, reels } from '../mission/scene/shared.ts';
import type { Choice, Menu, MenuSaid, Prefs, ScoreCommand, SkipLabel } from '../platform/messages.ts';
import type { LookPart, MissionAct, MissionEvent, MissionFile, MissionInput, Step } from '../rules/mission.ts';
import { type FieldRun, type Kit, menuOf, pausedOf } from './menuState.ts';
import { FallTrack } from './fallTrack.ts';
import { RescueTrack } from './rescueTrack.ts';
import { PantherTrack } from './pantherTrack.ts';
import { ThreatMusic } from './threatMusic.ts';
import { SpeechTrack } from './speechTrack.ts';

/** The room rejects a tick exceeding ACTS_MOST bytes of JSON (crates/protocol/src/to_room.rs). */
const ACTS_MOST = 256;

/** What the shell asks of the page and the game around it. */
export interface ShellOut {
  menus(said: MenuSaid): void;
  /** Optional while a standalone mission is used without Sol Court. */
  land?(): void;
  score(command: ScoreCommand): void;
  /** Takes the pointer's lock, or lets it go. */
  lock(want: boolean): void;
  /** Plays the title film, or pauses it. */
  film(play: boolean): void;
  /** Sends the menus the recruit's portrait, as `profile` wears it at `t`. */
  portrait(profile: MissionFile, t: number): void;
  pauseActor(profile: MissionFile): void;
  /** Only online rooms have an account service. A successful online request returns null. */
  account: ((alias: string, password: string, returning: boolean) => Promise<string | null>) | null;
  /** After a sign-in: joins the room again, for the account's own file. */
  rejoin(): void;
  /** Readies the first-person arms in the skin `skin`, by its number in the crew's skins, or the bionic hand. */
  arms(skin: number | 'Bionic'): void;
}

type Route = Menu['kind'];

export class Shell {
  private dialogue = new OrbitDialogue();
  private music = new ThreatMusic();
  private readonly falls = new FallTrack();
  private readonly rescue = new RescueTrack((cue) => this.out.score(cue));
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
  readonly pressed = new Set<string>();
  /** Each key down, by where it sits on the keyboard. */
  readonly keyOf = new Map<string, string>();
  readonly touches = new Map<number, Finger>();
  bindings: readonly boolean[] = [];
  /** Whether the run is made and its first frame drawn: input before it is not heard. */
  initialized = false;
  /** Whether a save is kept between visits: the room keeps every file, so it always is. */
  readonly storable = true;
  prefs: Prefs;
  run: FieldRun | null = null;
  /** The look the mouse or a finger left the player at, which the next tick takes. */
  look: [number, number] | null = null;
  private acts: MissionAct[] = [];
  /** What the open form changed and the run has not yet taken. */
  private edits: { look?: Readonly<Record<LookPart, number>>; origin?: number; path?: number } = {};
  private skipLabel: SkipLabel = 'scene';
  private practiceShown: { shown: boolean; pad: boolean } | null = null;
  private wantLock = false;
  private readonly out: ShellOut;
  private readonly kit: Kit;

  constructor(out: ShellOut, prefs: Prefs, kit: Kit) {
    [this.out, this.prefs, this.kit] = [out, prefs, kit];
  }

  /** Whether the run is paused, with the pauses asked and not yet taken: each turns the run's pause over. */
  get paused(): boolean {
    return !!this.run && this.run.paused !== (this.acts.filter((act) => act === 'pause').length % 2 === 1);
  }

  /** The player's file as the menus have changed it: the look, the origin and the path as the forms show them. */
  get profile(): MissionFile | null {
    const file = this.run?.profile;
    if (!file) return null;
    const { look = file.look, origin = file.origin, path = file.path } = this.edits;
    return { ...file, look, origin, path };
  }

  /** Whether a run made again goes on through the crossing to its file: it had left the title for the campaign. A
   *  practice file is never kept, so a practice run made again stays at the title. */
  get goesOn(): boolean {
    return !!this.run && this.run.step !== 'title' && !this.run.profile.practice;
  }

  /** `playable()`: a step the player moves in, not paused or down. */
  playable(): boolean {
    const run = this.run;
    return !!run && manual.includes(run.step) && !this.paused && !run.dead;
  }

  /** Asks the next tick to apply `act`. */
  act(act: MissionAct): void {
    this.acts.push(act);
  }

  /** Sends the menus the recruit's portrait as the open form wears it, as each paint of a form redraws it. */
  portrait(): void {
    const profile = this.profile;
    if (profile && this.run) this.out.portrait(profile, this.run.t);
  }

  /** What the next tick applies besides the controls: the look and the acts. Taken once. Acts past what the room
   *  takes in one tick wait for the next, the first always taken, so none waits for good. */
  take(): Pick<MissionInput, 'look' | 'acts' | 'fire' | 'interact'> {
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
    [this.acts, this.look, this.edits] = [[], null, {}];
    this.closeMenu();
    this.stepped(run, events);
  }

  stepped(run: FieldRun, events: readonly MissionEvent[]): void {
    // Finish can arrive on an early skip. Never announce a deck line over the next scene.
    const { note, say } = events.some((event) => event.kind === 'finish')
      ? { note: null, say: '' }
      : this.dialogue.read(run, this.wrist.active);
    this.run = note === run.note ? run : { ...run, note };
    const change = this.music.update(run);
    if (change && !events.some((event) => event.kind === 'scene')) this.out.score({ kind: 'cue', name: change });
    for (const event of events) if (!originalCall(run, event)) this.hook(event);
    this.falls.follow(this.run, (cue) => this.out.score({ kind: 'aftermath', cue }));
    this.panthers.follow(this.run);
    this.rescue.follow(this.run);
    this.speech.follow(this.run, this.route === 'complete' || (this.wrist.active && manual.includes(run.step)));
    if (say && !this.route) this.announce(say);
  }

  /** `sound()`: the score at the player's volume; its cue follows the run's step. */
  sound(): void {
    const { volume, speech } = this.prefs;
    this.out.score({ kind: 'volume', level: volume, ...(speech !== undefined && { speech }) });
  }

  resetInput(): void {
    this.interaction.clear();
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

  wristKey(key: WristKey | number) {
    if (!this.run || !this.playable() || !this.wrist.input(key, this.run)) return;
    this.release();
    this.waitForTrigger = true;
    this.out.score({ kind: 'fx', voice: 'click', pan: 0 });
  }

  /** `action(key)`: what a key, a button or a touch control does. */
  action(key: string): void {
    const run = this.run;
    if (!this.initialized || !run) return;
    if (key !== 'u' && !this.route && this.playable() && run.step !== 'orbit') {
      if (key === 'q' && !this.wrist.active && !run.support?.selected) return this.wristKey('o');
      if (key === 'i' || key === 'p') return this.togglePause();
      if (key === 'm' || key === 'o') return this.wristKey(key);
      if (this.wrist.active) {
        const keys: Readonly<Record<string, WristKey>> = {
          escape: 'escape',
          arrowleft: 'prev',
          arrowright: 'next',
          arrowup: 'up',
          arrowdown: 'down',
          enter: 'enter',
          e: 'enter',
          ' ': 'enter',
        };
        const unitKey = keys[key];
        if (unitKey) this.wristKey(unitKey);
        return;
      }
    }
    if ((key === 'm' && run.step === 'title') || key === 'u') {
      this.prefs = { ...this.prefs, volume: this.prefs.volume ? 0 : 0.78 };
      this.sound();
      return;
    }
    if (this.route) {
      if ((key === 'escape' || key === 'p' || key === 'i') && this.route === 'paused') this.togglePause();
      return;
    }
    if (run.step === 'title' && key === 'v') return this.practice(false);
    if (run.step === 'title' && key === 'b') return this.practice(true);
    if (run.step === 'title' && (key === 'enter' || key === ' ' || key === 'start')) return this.begin();
    if (key === 'escape' || key === 'p') return this.togglePause();
    if (reels[run.step] && ['enter', ' ', 'start'].includes(key)) {
      this.pressed.delete(' ');
      return this.act('skip');
    }
    if (!this.playable()) return;
    if (key === 'v' && rescueStep(run) !== 'blast') {
      this.thirdPerson = !this.thirdPerson;
      return this.announce(this.thirdPerson ? 'Third-person view.' : 'First-person view.');
    }
    const profile = this.profile;
    if (profile?.drill && key === 'h' && run.step !== 'inbound' && run.action !== 'frag') {
      const steel = !profile.steel;
      this.act('steel');
      this.out.arms(steel ? 'Bionic' : profile.look.skin);
      this.announce(steel ? 'Bionic hand.' : 'Human hand.');
      return;
    }
    if (key === 'e' && run.step === 'orbit' && profile?.cleared && !profile.practice && this.out.land)
      return this.out.land();
    if (key === 'e' && this.dialogue.replay(run)) return;
    const command = KEYED[key];
    if (command) this.act(command);
  }

  begin(): void {
    if (this.run?.step !== 'title') return;
    this.sound();
    this.act('begin');
  }

  /** `practiceVault()` and `practiceBeacon()`: the vault encounter, or the throw drill, from the title. */
  practice(drill: boolean): void {
    if (!this.initialized || this.run?.step !== 'title') return;
    this.sound();
    this.out.film(false);
    this.resetInput();
    this.act(drill ? 'throwDrill' : 'practiceVault');
    if (!drill) return;
    // The drill's file wears a new file's look, as the title's does.
    this.out.arms(this.profile?.look.skin ?? 2);
    this.announce('Throw drill. G throws a frag grenade. Choose Gatling on the wrist, then press Q to throw.');
  }

  togglePause(inspectBuffs = false): void {
    const run = this.run;
    if (!run || run.dead || (this.route && this.route !== 'paused')) return;
    if (['title', 'crossing', 'transit'].includes(run.step)) return;
    this.act('pause');
    const paused = this.paused;
    if (paused) {
      this.release();
      this.wrist.reset();
      this.openMenu('paused', inspectBuffs);
    } else {
      this.closeMenu();
      this.skip(reels[run.step] ? this.skipLabel : null);
    }
    this.out.score({ kind: 'pause', paused });
  }

  /** The page was hidden or shown: the input is let go, and a step in play pauses as the page hides. */
  shown(hidden: boolean): void {
    this.resetInput();
    const run = this.run;
    if (!run) return;
    if (hidden && ((this.playable() && run.step !== 'orbit') || (run.step === 'awaken' && !this.paused)))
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
        if (!this.out.account && run.step === 'account') {
          this.act({ account: choice.alias });
          this.sound();
        }
        return;
      case 'register':
      case 'signIn':
        return this.account(choice.alias, choice.password, choice.kind === 'signIn');
      case 'look':
        this.edits = { ...this.edits, look: choice.look };
        return;
      case 'packAction':
        if (
          this.route === 'paused' &&
          manual.includes(run.step) &&
          run.gun &&
          (run.action === 'idle' || run.action === 'fire')
        ) {
          const gun =
            choice.action === 'secondary' ? 'Gatling' : choice.action === 'primary' ? profile.starter : run.gun;
          if (
            !gun ||
            run.ammo[gun] === undefined ||
            (choice.action === 'reload' ? run.ammo[gun] >= this.kit.guns[gun].mag : gun === run.gun)
          )
            return;
          this.togglePause();
          this.act(choice.action);
        }
        return;
      case 'turnCommander':
        if (this.route === 'create' || this.route === 'paused') turn(choice.direction);
        if (this.route === 'paused') this.out.pauseActor(profile);
        return;
      case 'confirmLook':
        turn(0);
        return this.act({ look: profile.look });
      case 'history':
        this.edits = { ...this.edits, origin: choice.origin, path: choice.path };
        return;
      case 'editLook':
        return this.act({ editLook: { origin: profile.origin, path: profile.path } });
      case 'resumeSearch':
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
    if (!this.out.account || this.run?.step !== 'account') return;
    const refused = (why: string) => this.out.menus({ kind: 'accountRefused', why });
    this.out.account(alias, password, returning).then(
      (why) => {
        if (why !== null) return refused(why);
        if (this.run?.step !== 'account') return;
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

  private openMenu(kind: Route, inspectBuffs = false): void {
    const run = this.run;
    const profile = this.profile;
    if (!run || !profile) return;
    this.route = kind;
    if (kind === 'create' || kind === 'paused') turn(0);
    const played = { touch: this.touchMode, pad: this.padMode, storable: this.storable };
    const menu =
      kind === 'paused'
        ? { ...pausedOf(this.kit, run, profile, played), ...(inspectBuffs && { inspectBuffs }) }
        : menuOf(this.kit, kind, run, profile, this.storable, !!this.out.account);
    if (kind === 'create' || kind === 'history') this.out.portrait(profile, run.t);
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
    if (kind === 'paused') this.out.pauseActor(profile);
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
    if (run.step === 'orbit') return true;
    if (run.step !== 'meeting' || !run.paused || !this.paused || run.age < 10 || run.profile.save !== 'orbit')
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
        // Only the commit hook seats a magazine. Aborting a reload cannot play its latch.
        // The v3 mix has one magazine removal for every gun.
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
        if (this.run?.step === 'meeting' && this.profile?.cleared && !this.profile.practice && this.out.land)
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
    this.skipLabel = step === 'awaken' ? (this.padMode ? 'pad' : this.touchMode ? 'touch' : 'keys') : 'scene';
    this.skip(reels[step] && step !== 'eyes' ? this.skipLabel : null);
    this.practiceKeys(step === 'title');
    if (step === 'awaken') {
      this.resetInput();
      this.waitForTrigger = true;
    } else if (step === 'title') {
      this.waitForTrigger = false;
      this.release();
    } else if (!manual.includes(step)) this.release();
    if (step === 'title') {
      if (!this.prefs.steady) this.out.film(true);
      this.out.menus({ kind: 'playing', where: 'title' });
    } else if (step === 'crossing') this.effect('flyby');
    else if (step === 'account' || step === 'create' || step === 'history') this.openMenu(step);
    else if (step === 'survey') this.out.film(false);
    else if (step === 'eyes' || step === 'search') this.out.arms(this.profile?.look.skin ?? 2);
    if (manual.includes(step) && !manual.includes(prev)) {
      const where = this.profile?.drill ? 'drill' : step === 'orbit' ? 'orbit' : 'raum';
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

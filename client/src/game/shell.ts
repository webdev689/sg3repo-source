// The Hollow Orbit's shell, as ChatGPT built it (`src/game.js`, and the acts of `src/interface.js`'s menus): what a
// key or a button does, when the game pauses, the menus each step opens and closes, and the sound the run's hooks
// ask for. The reference wrote into its run between ticks; here each such write is an act the next tick applies, so
// the room steps the same run. The input itself is read in `controls.ts`.
import type { Finger } from '../mission/scene/frame.ts';
import { angle, clamp, manual, phases, reels } from '../mission/scene/shared.ts';
import type { Choice, Menu, MenuSaid, Prefs, ScoreCommand, SkipLabel } from '../platform/messages.ts';
import type {
  LookPart,
  MissionAct,
  MissionCommand,
  MissionEvent,
  MissionFile,
  MissionInput,
  MissionState,
  Step,
} from '../rules/mission.ts';
import { type Kit, menuOf, pausedOf } from './menuState.ts';

/** What the shell asks of the page and the game around it. */
export interface ShellOut {
  menus(said: MenuSaid): void;
  score(command: ScoreCommand): void;
  /** Takes the pointer's lock, or lets it go. */
  lock(want: boolean): void;
  /** Plays the title film, or pauses it. */
  film(play: boolean): void;
  /** Sends the menus the recruit's portrait, as `profile` wears it at `t`. */
  portrait(profile: MissionFile, t: number): void;
  /** The account form's entry, as the accounts answer it: null once named or signed in, else their refusal. */
  account(alias: string, password: string, returning: boolean): Promise<string | null>;
  /** After a sign-in: joins the room again, for the account's own file. */
  rejoin(): void;
  /** Readies the first-person arms in the skin `skin`, by its number in the crew's skins, or the bionic hand. */
  arms(skin: number | 'Bionic'): void;
}

/** A menu the game opens. */
type Route = Menu['kind'];

/** The keys' commands in play (`action`'s table). */
const KEYED: Readonly<Record<string, MissionCommand>> = {
  e: 'use',
  f: 'evade',
  q: 'ordnance',
  g: 'frag',
  r: 'reload',
  '1': 'primary',
  '2': 'secondary',
  tab: 'switch',
  x: 'switch',
};

export class Shell {
  route: Route | '' = '';
  padMode = false;
  touchMode = false;
  waitForTrigger = false;
  held = false;
  zoom = false;
  cursor: [number, number] | null = null;
  locked = false;
  readonly pressed = new Set<string>();
  readonly touches = new Map<number, Finger>();
  bindings: readonly boolean[] = [];
  /** Whether the run is made and its first frame drawn: input before it is not heard. */
  initialized = false;
  /** Whether a save is kept between visits: the room keeps every file, so it always is. */
  readonly storable = true;
  prefs: Prefs;
  /** The run as the last tick left it. */
  run: MissionState | null = null;
  /** The look the mouse or a finger left the player at, which the next tick takes. */
  look: [number, number] | null = null;
  private acts: MissionAct[] = [];
  /** Pauses asked and not yet applied: each turns the run's pause over. */
  private toggles = 0;
  /** What the open form changed and the run has not yet taken. */
  private edits: { look?: Readonly<Record<LookPart, number>>; origin?: number; path?: number } = {};
  private skipLabel: SkipLabel = 'scene';
  private practiceShown: { shown: boolean; pad: boolean } | null = null;
  private wantLock = false;
  private readonly out: ShellOut;
  private readonly kit: Kit;

  /** The shell with what it asks of the page and the game, `out`, the settings `prefs`, and the menus' `kit`. */
  constructor(out: ShellOut, prefs: Prefs, kit: Kit) {
    [this.out, this.prefs, this.kit] = [out, prefs, kit];
  }

  /** Whether the run is paused, with the pauses asked of the next tick. */
  get paused(): boolean {
    return !!this.run && this.run.paused !== (this.toggles % 2 === 1);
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

  /** What the next tick applies besides the controls: the look and the acts. Taken once. */
  take(): Pick<MissionInput, 'look' | 'acts'> {
    const taken = {
      ...(this.look && { look: this.look }),
      ...(this.acts.length > 0 && { acts: this.acts }),
    };
    [this.look, this.acts, this.toggles] = [null, [], 0];
    return taken;
  }

  /** A run made anew, at the title: nothing asked of the one before carries over. */
  made(run: MissionState, events: readonly MissionEvent[]): void {
    [this.acts, this.toggles, this.look, this.edits] = [[], 0, null, {}];
    this.closeMenu();
    this.stepped(run, events);
  }

  /** The run after a tick, and what it said. */
  stepped(run: MissionState, events: readonly MissionEvent[]): void {
    this.run = run;
    for (const event of events) this.hook(event);
  }

  /** `sound()`: the score at the player's volume; its cue follows the run's step. */
  sound(): void {
    this.out.score({ kind: 'volume', level: this.prefs.volume });
  }

  /** `resetInput()`. */
  resetInput(): void {
    this.pressed.clear();
    this.touches.clear();
    this.zoom = this.held = false;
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

  /** `action(key)`: what a key, a button or a touch control does. */
  action(key: string): void {
    const run = this.run;
    if (!this.initialized || !run) return;
    if (key === 'm') {
      this.prefs = { ...this.prefs, volume: this.prefs.volume ? 0 : 0.78 };
      this.out.score({ kind: 'volume', level: this.prefs.volume });
      return;
    }
    if (this.route) {
      if ((key === 'escape' || key === 'p') && this.route === 'paused') this.togglePause();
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
    const profile = this.profile;
    if (profile?.drill && key === 'h' && run.step !== 'inbound' && run.action !== 'frag') {
      const steel = !profile.steel;
      this.act('steel');
      this.out.arms(steel ? 'Bionic' : profile.look.skin);
      this.announce(steel ? 'Bionic hand.' : 'Human hand.');
      return;
    }
    const command = KEYED[key];
    if (command) this.act(command);
  }

  /** The title's start: the crossing. */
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
    this.announce('Throw drill. G throws a frag grenade. Q calls in a Gatling.');
  }

  /** `togglePause()`. */
  togglePause(): void {
    const run = this.run;
    if (!run || run.dead || (this.route && this.route !== 'paused')) return;
    if (['title', 'crossing', 'transit'].includes(run.step)) return;
    this.act('pause');
    this.toggles++;
    const paused = this.paused;
    if (paused) {
      this.release();
      this.openMenu('paused');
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
    this.out.score({ kind: 'volume', level: prefs.volume });
  }

  /** What the player chose in a menu. */
  choose(choice: Choice): void {
    const run = this.run;
    if (!run) return;
    const profile = this.profile ?? run.profile;
    switch (choice.kind) {
      case 'click':
        return this.effect('click');
      case 'register':
      case 'signIn':
        return this.account(choice.alias, choice.password, choice.kind === 'signIn');
      case 'look':
        this.edits = { ...this.edits, look: choice.look };
        return;
      case 'confirmLook':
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
        this.out.score({ kind: 'volume', level: this.prefs.volume });
        return this.out.score({ kind: 'pause', paused: false });
      case 'retry':
        this.release();
        return this.act({ retry: false });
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

  /** `effect(key, pan, voice)`: a sound, unless its voice is none. */
  private effect(name: string, pan = 0, voice: string | null = name): void {
    if (voice) this.out.score({ kind: 'fx', voice, pan });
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

  /** `menu(kind)`. */
  private openMenu(kind: Route): void {
    const run = this.run;
    const profile = this.profile;
    if (!run || !profile) return;
    this.route = kind;
    const played = { touch: this.touchMode, pad: this.padMode, storable: this.storable };
    const menu =
      kind === 'paused'
        ? pausedOf(this.kit, run, profile, played)
        : menuOf(this.kit, kind, run, profile, this.storable);
    if (kind === 'paused' || kind === 'create' || kind === 'history') this.out.portrait(profile, run.t);
    this.out.menus({ kind: 'menu', menu, prefs: this.prefs });
  }

  private closeMenu(): void {
    if (!this.route) return;
    this.route = '';
    this.out.menus({ kind: 'menu', menu: null, prefs: this.prefs });
  }

  /** What the run said, as its hooks were answered. */
  private hook(event: MissionEvent): void {
    switch (event.kind) {
      case 'fx':
        return this.effect(event.name, event.pan, event.voice);
      case 'scene':
        return this.show(event.step, event.prev);
      case 'announce':
        return this.announce(event.text);
      case 'cross':
        return this.out.film(false);
      case 'finish':
        this.release();
        return this.openMenu('complete');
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
    this.out.score({ kind: 'cue', name: phases[step] });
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

  /** Turns the look by `yaw` and `pitch` radians, as the reference turned `run.p` between ticks. */
  turn(yaw: number, pitch: number): void {
    const facing = this.facing();
    if (!facing) return;
    this.look = [angle(facing.yaw + yaw), clamp(facing.pitch - pitch, -1.28, 1.26)];
  }
}

// The room keeps its own mission at the completed debrief or on the deck.
// Court exploration consumes its own input and never writes to that save.
import { Passage, TRANSFER } from '../gpu/passage.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import type { Shell } from './shell.ts';
import { HOME_TIMING, HomeInput, type HomeFrame } from './homeInput.ts';
import { CourtSpeech } from './homeSpeech.ts';

interface Arrival {
  draw(target: GPUTexture, ctx: OffscreenCanvasRenderingContext2D, frame: HomeFrame): void;
  reset?(): void;
}

export class HomeRoute {
  private readonly platform: Platform;
  private readonly load: () => Promise<Arrival>;
  private readonly input = new HomeInput();
  private readonly speech: CourtSpeech;
  private scene: Arrival | null = null;
  private pending = false;
  private source: 'meeting' | 'orbit' | null = null;
  private hideSkip = false;
  private started = false;
  private time = 0;
  private frame: HomeFrame | null = null;
  private error: unknown = null;
  private hidden = false;
  private closing = false;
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
    this.age = 0;
    this.closing = false;
    this.input.reset(touch, this.platform.pad);
    this.speech.stop();
    this.platform.sound.score({ kind: 'home', action: 'transmit' });
    this.passage.begin(this.clock, () => {
      this.deck = direction === 'up';
      if (!this.deck) {
        this.time = HOME_TIMING.skip + TRANSFER.cover;
        this.started = true;
        this.platform.sound.score({ kind: 'home', action: HOME_TIMING.score });
      } else {
        this.platform.sound.score({ kind: 'home', action: 'stop' });
        this.platform.sound.score({ kind: 'cue', name: this.source === 'orbit' ? 'arrival' : 'aftermath' });
      }
    });
  }

  constructor(platform: Platform, load: () => Promise<Arrival>) {
    this.platform = platform;
    this.speech = new CourtSpeech((command) => platform.sound.score(command));
    this.load = load;
  }

  /** Start fetching in extraction so Venn's line can cut straight to orbit. */
  prepare(): void {
    if (this.pending || this.scene) return;
    this.pending = true;
    this.error = null;
    this.platform.sound.score({ kind: 'home', action: 'prepare' });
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

  enter(shell: Shell): void {
    const run = shell.run;
    if (
      this.active ||
      !run ||
      (run.step !== 'meeting' && run.step !== 'orbit') ||
      run.profile.practice ||
      !run.profile.cleared
    )
      return;
    this.prepare();
    this.source = run.step;
    this.time = 0;
    this.queuedSkip = false;
    this.deck = this.source === 'orbit';
    this.age = -1;
    this.crossing = null;
    this.passage = new Passage();
    this.started = false;
    this.closing = false;
    this.frame = null;
    this.scene?.reset?.();
    shell.release();
    this.input.reset(shell.touchMode, this.platform.pad);
    if (this.deck) this.travel('down', shell.touchMode);
    this.hideSkip = this.deck;
    this.platform.menus({ kind: 'skip', label: this.hideSkip ? null : 'scene' });
    this.platform.menus({ kind: 'playing', where: 'raum' });
    this.platform.menus({
      kind: 'announce',
      text: this.deck ? 'Transmitting to Sol Court.' : 'Returning to Raum. Enter skips the flight.',
    });
    this.platform.menus({ kind: 'cursor', cursor: 'default' });
  }

  /** Keep the clock still while the page's audio context is suspended. */
  shown(hidden: boolean): void {
    this.hidden = hidden;
    this.input.reset(this.frame?.touch, this.platform.pad);
  }

  /** Called also on reconnection, before the room restores its checkpoint. */
  stop(shell?: Shell): void {
    if (!this.source) return;
    this.speech.stop();
    const source = this.source;
    const restored = this.deck && !this.crossing && this.started;
    this.source = null;
    this.age = -1;
    this.crossing = null;
    this.frame = null;
    this.platform.menus({ kind: 'skip', label: null });
    if (!restored) this.platform.sound.score({ kind: 'home', action: 'stop' });
    if (!shell) return;
    if (!restored) this.platform.sound.score({ kind: 'cue', name: source === 'orbit' ? 'arrival' : 'aftermath' });
    shell.bindings = this.platform.pad?.pressed ?? [];
    shell.release();
    if (source === 'meeting') shell.debrief();
    else this.platform.menus({ kind: 'playing', where: 'orbit' });
  }

  /** An uncapped flight clock keeps music in sync under load. Input caps movement independently. */
  step(shell: Shell, elapsed: number, events: readonly InputEvent[], skipPressed: boolean): void {
    if (!this.source) return;
    if (this.error) {
      this.stop(shell);
      this.platform.fault(this.error);
      return;
    }
    if (this.hidden) return;
    if (this.closing) this.travel('up');
    this.clock += elapsed;
    const inTransit = this.crossing;
    const onDeck = this.deck;
    if (this.crossing) {
      this.age = this.passage.sample(this.clock, !!this.scene);
      if (this.age < 0) {
        this.crossing = null;
        if (this.deck) return this.stop(shell);
      }
      if (this.deck) return;
    }
    this.queuedSkip ||= skipPressed;
    if (!this.scene) {
      if (events.some((event) => event.kind === 'key' && event.down && event.key === 'Escape')) this.stop(shell);
      return;
    }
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
    // Track held pad buttons through arrival so a held A cannot trigger the next transfer.
    const frame = this.input.pull(
      inTransit ? [] : events,
      inTransit === 'up' ? null : this.platform.pad,
      this.platform.view,
      {
        time: this.time,
        dt: elapsed,
        steady: shell.prefs.steady,
        sens: shell.prefs.sens,
        alias: profile?.alias ?? '',
        leave: () => {
          this.closing = true;
        },
        mute: () => shell.action('u'),
        skip,
        transmit: () => this.platform.sound.score({ kind: 'home', action: 'transmit' }),
      },
    );
    if (this.closing) this.travel('up');
    if (this.time >= HOME_TIMING.skip && !this.hideSkip) {
      this.hideSkip = true;
      this.platform.menus({ kind: 'skip', label: null });
    }
    if (this.time >= HOME_TIMING.control && (this.frame?.time ?? 0) < HOME_TIMING.control)
      this.platform.menus({
        kind: 'announce',
        text: 'Sol Court. Walk with WASD, drag to look, E to interact and P to leave.',
      });
    this.frame = {
      ...frame,
      time: this.time,
      speech: this.speech,
      padMode: shell.padMode,
      ...(this.source === 'meeting' && {
        photoClick: () => this.platform.sound.score({ kind: 'fx', voice: 'click', pan: 0 }),
      }),
      ...(profile && { look: profile.look }),
      ...(this.crossing === 'up' && { departure: this.age }),
    };
  }

  /** Reuse the existing world layer and 2D overlay. All submission stays under the game's frame guard. */
  draw(target: GPUTexture, ctx: OffscreenCanvasRenderingContext2D): void {
    if (this.hidden) return;
    ctx.save();
    try {
      ctx.clearRect(0, 0, target.width, target.height);
      if (this.frame && this.scene) {
        this.scene.draw(target, ctx, this.frame);
        if (this.frame.time >= HOME_TIMING.control && !this.crossing)
          this.input.paint(ctx, this.platform.view, target.width);
      } else {
        ctx.fillStyle = '#070f17';
        ctx.fillRect(0, 0, target.width, target.height);
        ctx.fillStyle = '#c2e4de';
        ctx.textAlign = 'center';
        ctx.font = '13px monospace';
        ctx.fillText('RAUM   /   ACQUIRING SIGNAL', target.width / 2, target.height / 2);
      }
    } catch (error) {
      this.error = error;
    } finally {
      ctx.restore();
    }
  }
}

/** The command bay's transfer prompt, aligned to the safe area and clear of the pause control. */
function deckButton(screen: Screen) {
  const [top, right] = screen.safe;
  return { x: screen.width - right - 179, y: top + 14, w: 163, h: 37 };
}

export function deckTapped(screen: Screen, platform: Platform, event: InputEvent): boolean {
  if (event.kind !== 'pointer' || event.phase !== 'down' || event.button !== 0) return false;
  const { width, height, ratio } = platform.view;
  const x = (event.x * screen.width * ratio) / width,
    y = (event.y * screen.height * ratio) / height;
  const button = deckButton(screen);
  return x >= button.x && y >= button.y && x < button.x + button.w && y < button.y + button.h;
}

export function deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell): void {
  const { x, y, w, h } = deckButton(screen);
  ctx.save();
  ctx.fillStyle = '#07131eec';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#b5e4dc';
  ctx.fillRect(x, y, 2, h);
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText((shell.touchMode ? 'TAP' : shell.padMode ? 'A' : 'E') + '   /   SOL COURT', x + w / 2, y + 22);
  ctx.restore();
}

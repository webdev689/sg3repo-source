import type { UiMotion } from '../platform/uiMotion.ts';
// Route from the physical bridge into the same chart that paints the glass. The room keeps
// stepping the orbit run throughout. Inspecting a world never sends a move or writes a save.
import { ChartFocus, gatherChart, WARP_RETURN_SECONDS } from '../gpu/chartFocus.ts';
import { ConquestPass } from '../gpu/conquestPass.ts';
import type { Stamps } from '../gpu/gpuTimer.ts';
import { type Aboard, Keel, type Camera, type Registry } from '../mission/keel/keel.ts';
import type { Camera as Viewpoint } from '../mission/render/g.ts';
import { EYE_FOV } from '../mission/render/geometry.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { ChartDeck } from './frigateChart.ts';
import { clamp, ease } from '../mission/scene/shared.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import { fetchArt } from '../platform/fetchArt.ts';
import type { InputEvent } from '../platform/input.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { vesselAccess } from './vesselAccess.ts';
import type { Ties } from '../net/socialLink.ts';
import type { SquadLink } from '../net/squadLink.ts';
import { chartHull } from './chartHulls.ts';
import { ChartSignals } from './conquestSignal.ts';
import type { Conquest } from './conquest.ts';
import type { Atlas } from './conquestPaint.ts';
import type { Campaign, ChartState, Landing, Topology } from './conquestTypes.ts';
import type { Theater } from './conquestWar.ts';
import { GalaxyPad } from './galaxyPad.ts';
import { deckFree, GlassTap, stationPrompt } from './deckStation.ts';
import { atTable, chartLens, chartPane, hitsGlass, projectionLayout, tablePlate } from './galaxyTable.ts';
import type { Layers } from './layers.ts';
import type { Shell } from './shell.ts';

export type ConsoleView = Pick<
  Conquest,
  'open' | 'step' | 'draw' | 'glass' | 'landing' | 'settle' | 'asked' | 'course' | 'tell'
> &
  Partial<Pick<Conquest, 'signalState' | 'union'>>;
interface Chart {
  ship?: OffscreenCanvas;
  map: ConsoleView;
  glass: GPUTexture;
  focus: Pick<ChartFocus, 'draw' | 'release'>;
}

// The deck carries the same Keel as the chart even without a ship frame in the atlas.
export function chartShip() {
  const ship = new OffscreenCanvas(24, 24);
  const ctx = ship.getContext('2d')!;
  ctx.beginPath();
  for (const [x, y] of chartHull('icon-ship')!.outline) ctx.lineTo(12 + x * 24, 12 + y * 24);
  ctx.fillStyle = C.gold;
  ctx.fill();
  return ship;
}

async function loadChart(device: GPUDevice): Promise<Chart> {
  const [{ Conquest }, data, topology, frames, png] = await Promise.all([
    import('./conquest.ts'),
    fetchArt('mission/keel/chart-scenario').then((response) => response.json() as Promise<Campaign>),
    fetchArt('mission/keel/chart-territories').then((response) => response.json() as Promise<Topology>),
    fetchArt('mission/keel/chart-hud').then((response) => response.json() as Promise<Atlas>),
    fetchArt('mission/keel/chart-atlas').then((response) => response.blob()),
  ]);
  const bitmap = await createImageBitmap(png, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    const focus = await ChartFocus.create(device, format);
    const pass = await ConquestPass.create(device, format, bitmap);
    try {
      return {
        map: new Conquest(data, topology, frames, pass),
        glass: pass.screen,
        focus,
        ship: chartShip(),
      };
    } catch (error) {
      pass.destroy();
      throw error;
    }
  } finally {
    bitmap.close();
  }
}

const enterSeconds = 0.82;
const exitSeconds = 0.7;

export class GalaxyRoute {
  private readonly platform: Pick<Platform, 'pad' | 'menus'>;
  private readonly signal: Signal;
  private readonly load: () => Promise<Chart>;
  private chart: Chart | null = null;
  private pending: Promise<void> | null = null;
  private failed = false;
  /** The vessel as last drawn: another's, where the player's Company is aboard it. */
  private registry: Registry | undefined;
  private queued = false;
  private hidden = false;
  private blur = false;
  private camera: Camera | null = null;
  /** Reuse the deck's logical texture between updates while the lens is still. */
  private backdrop?: { texture: GPUTexture; time: number; planet: string; steady: boolean };
  private size: View = { width: 1, height: 1, ratio: 1 };
  private projection = projectionLayout(this.size);
  private readonly tap = new GlassTap();
  private readonly pad = new GalaxyPad();
  /** Set by the deck's confirmed trip, never by inspecting or choosing a destination. */
  underway = false;
  private outgoing: { destination: string; valid: boolean } | undefined;
  private desired = false;
  private progress = 0;
  private last: number | null = null;
  deckEvents: readonly InputEvent[] = [];
  /** The planet the vessel underfoot is at, and whether it is another's, whom it then waits on to go elsewhere. */
  berth = { planet: 'Raum', guest: false };
  /** The Union frigate the commander is aboard, whose table then opens the map in the bridge's place. */
  deck: () => ChartDeck | undefined = () => undefined;
  private frigate: ChartDeck | undefined;
  /** The same as the open chart has it. */
  private charted = this.berth;
  private readonly signals: ChartSignals;
  private channel: Pick<SquadLink, 'rally' | 'beacon'> | null = null;
  /** Plans a mission at the site asked for, over the chart. */
  plans: (shell: Shell, site: Landing) => void = () => undefined;

  constructor(
    device: GPUDevice,
    platform: Pick<Platform, 'pad' | 'menus'> & { sound?: Pick<Platform['sound'], 'score'> },
    signal: Signal,
    load = () => loadChart(device),
  ) {
    this.platform = platform;
    this.load = load;
    this.signal = signal;
    this.signals = new ChartSignals(
      (cue) => platform.sound?.score(cue),
      (target) => !!this.channel?.beacon(target),
    );
  }

  /** Read before input, including the frame that sends a warp. The accounts can hand command
   * to somebody else before the vessel room has delivered their ship. */
  station(planet: string, guest: boolean, ties: Pick<Ties, 'username' | 'company'> | null | undefined) {
    const follows = !!ties?.company && (!ties.company.leader || ties.company.leader !== ties.username);
    this.berth = { planet, guest: guest || follows };
  }

  private get here() {
    return this.frigate?.berth ?? this.berth;
  }

  get shipIcon() {
    return this.chart?.ship;
  }

  /** Where the mission locked in goes down. */
  get landing() {
    return this.chart?.map.landing;
  }

  /** A mission is locked in there, or none is any more. */
  settle(site?: ConsoleView['landing']) {
    this.chart?.map.settle(site);
  }

  /** Back to the deck, with everything decided, or for whatever `words` say. */
  shut(shell: Shell, words: string) {
    if (this.desired) this.change(shell, false, words);
    else this.handBack(shell);
  }

  get active() {
    return this.desired || this.progress > 0;
  }
  get full() {
    return this.progress === 1;
  }
  /** A closing projection can still be at full size for one frame. Only the live chart takes input. */
  get openChart(): ChartState | undefined {
    return this.full && this.desired ? this.chart?.map.signalState : undefined;
  }

  /** Called after the bridge has advanced the neighbours' motion and the Company has heard its room. */
  contacts(
    now: number,
    channel: Pick<SquadLink, 'rally' | 'beacon'> | null,
    ships: ChartSignals['contacts'],
    steady: boolean,
  ) {
    if (!this.active) return;
    // What the vessel sees out of its windows is not what a frigate does.
    this.channel = this.frigate ? null : channel;
    this.signals.update(now, this.channel?.rally, this.frigate ? new Map() : ships, steady);
  }

  /** What the war is, each frame on deck, or null where none is heard, and the mission chosen by whoever leads the
   *  player. What is new in it the deck hears, unless the map is up to show it. */
  tell(theater: Theater | null, chosen: ChartState['chosen'] = null) {
    const news = this.chart?.map.tell(theater, chosen) ?? [];
    if (!this.active) for (const text of news) this.platform.menus({ kind: 'news', text });
  }

  /** Load only when the ship is relevant. A failed optional fetch leaves the deck playable. */
  prepare(): Promise<void> {
    if (this.chart) return Promise.resolve();
    this.failed = false;
    return (this.pending ??= this.load()
      .then((chart) => {
        this.chart = chart;
      })
      .catch((error: unknown) => {
        this.failed = true;
        this.queued = false;
        throw error;
      })
      .finally(() => {
        this.pending = null;
      }));
  }

  private warm() {
    void this.prepare().catch(() => {
      this.platform.menus({ kind: 'announce', text: 'The galaxy map did not load. Open it again.' });
    });
  }

  fit(view: View) {
    if (
      this.size.width !== view.width ||
      this.size.height !== view.height ||
      this.size.ratio !== view.ratio ||
      this.size.safe !== view.safe
    ) {
      this.projection = projectionLayout(view);
      this.tap.clear();
      this.blur = true;
    }
    this.size = view;
  }

  shown(hidden: boolean) {
    this.hidden = hidden;
    if (hidden && this.outgoing) this.outgoing.valid = false;
    this.last = null;
    this.tap.clear();
    this.queued = false;
    this.blur = true;
    this.pad.reset();
  }

  /** A fresh room or an interrupted transfer must never inherit the previous visit's inputs. */
  stop() {
    if (this.chart?.map.signalState) delete this.chart.map.signalState.firstWatch;
    if (this.outgoing) this.missed();
    this.channel = null;
    this.signals.reset();
    this.chart?.focus.release();
    this.desired = this.queued = false;
    this.outgoing = undefined;
    this.progress = 0;
    this.camera = null;
    delete this.backdrop;
    this.last = null;
    this.tap.clear();
    this.pad.reset();
    this.deckEvents = [];
  }

  /** A frigate's deck is a walk of its own, which the shell knows nothing of. */
  private handBack(shell: Shell) {
    if (this.frigate) shell.handBack(true);
    else shell.handBack();
  }

  lens(eye: Viewpoint): Camera {
    return (this.camera = { ...eye, fov: eye.fov ?? EYE_FOV });
  }

  private canUse(shell: Shell) {
    return !this.hidden && (this.frigate ? this.frigate.free(shell) : deckFree(shell));
  }

  // The rendered look can lead the next fixed step by one input sample.
  private atConsole(shell: Shell) {
    if (this.frigate) return this.frigate.near();
    const facing = shell.facing();
    return !!shell.run && !!facing && atTable(shell.run.p, facing);
  }

  private change(shell: Shell, opening: boolean, words?: string) {
    if (!opening && this.chart?.map.signalState) delete this.chart.map.signalState.firstWatch;
    this.desired = opening;
    delete this.backdrop;
    this.queued = false;
    this.tap.clear();
    // The closing frame can still be at full size. Retire the old cursor in place.
    this.pad.reset(opening && shell.padMode);
    shell.release();
    shell.bindings = this.platform.pad?.pressed ?? [];
    const course = opening ? undefined : this.chart?.map.course;
    if (opening) this.locate();
    else this.handBack(shell);
    // Keep the ship in the old orbit until the chart is physically back
    // inside the table. Only the room moving us starts the jump outside.
    this.outgoing = course ? { destination: course, valid: !this.charted.guest && !this.underway } : undefined;
    shell.choose({ kind: 'click' });
    const { frigate } = this;
    const deck = frigate
      ? frigate.name + '. Union deck.'
      : vesselName((this.registry ?? shell.run!.profile).intro) + '. Command deck.';
    this.platform.menus({
      kind: 'announce',
      text: opening
        ? `Galaxy map. B returns to the ${frigate ? 'deck' : 'bridge'}.`
        : course
          ? `Warp to ${course}.`
          : (words ?? deck),
    });
  }

  /** The player was told of a warp that is not going to be asked for. */
  private missed() {
    this.outgoing = undefined;
    this.platform.menus({ kind: 'announce', text: 'Warp canceled.' });
  }

  private locate() {
    this.channel = null;
    this.signals.reset();
    const view = this.chart?.map.signalState;
    if (view) view.signals = this.signals;
    this.charted = this.here;
    this.chart!.map.union?.(this.frigate?.orders);
    this.chart!.map.open(this.charted.planet, this.charted.guest);
  }

  /** Offer the frame to the console after the Sol Court hold. A consumed frame has neutral controls. */
  step(shell: Shell, screen: Screen, now: number, events: readonly InputEvent[], menuChoice = false): boolean {
    const host = this.deck();
    if (host !== this.frigate) {
      if (this.active) this.stop();
      this.frigate = host;
    }
    this.deckEvents = events;
    const dt = this.last === null ? 0 : clamp((now - this.last) / 1000, 0, 0.14);
    this.last = now;
    const pad = this.platform.pad;
    const pressed = pad?.standard ? pad.pressed : [];
    const cancel =
      events.some(
        (event) =>
          event.kind === 'blur' ||
          (event.kind === 'key' && event.down && ['escape', 'p'].includes(event.key.toLowerCase())),
      ) ||
      !!pressed[9] ||
      !!pressed[8];
    if (this.hidden) return this.active;
    if (!this.canUse(shell)) {
      if (this.active) this.stop();
      this.queued = false;
      this.tap.clear();
      return false;
    }
    const previous = shell.bindings;
    const back =
      events.some(
        (event) =>
          event.kind === 'key' && event.down && !event.repeat && ['escape', 'b'].includes(event.key.toLowerCase()),
      ) ||
      (pressed[1] && !previous[1]);
    const wasActive = this.active;
    const wasOpening = this.desired;
    if (!wasActive) {
      if (this.underway || !this.atConsole(shell) || menuChoice || cancel) {
        this.queued = false;
        this.tap.clear();
        if (host) shell.bindings = pressed;
        return false;
      }
      const eye = host ? host.eye : this.camera;
      const { next, open } = this.tap.read(
        events,
        this.size,
        screen,
        (x, y) => !!eye && hitsGlass(eye, screen, x, y),
        shell.locked,
      );
      this.deckEvents = next;
      const key = events.some(
        (event) => event.kind === 'key' && event.down && !event.repeat && ['e', 'm'].includes(event.key.toLowerCase()),
      );
      const button = !!pressed[0] && !previous[0];
      if (key || button || open) {
        shell.padMode = button;
        shell.touchMode = open === 'touch';
        this.queued = true;
        if (!this.chart && !this.pending) this.warm();
      }
      if (!this.queued || !this.chart) {
        if (host) shell.bindings = pressed;
        return false;
      }
      this.change(shell, true);
    }
    for (const event of events)
      if (event.kind === 'lock') {
        shell.locked = event.held;
        // One granted late is let go while the chart is up. The way out of it has asked for its own.
        if (event.held && this.desired) shell.release();
      }
    const { planet, guest } = this.here;
    if (this.outgoing && (this.underway || guest || planet !== this.charted.planet)) this.outgoing.valid = false;
    if (wasActive && this.desired && this.underway) this.change(shell, false, 'Under way.');
    if (wasActive && this.desired && (planet !== this.charted.planet || guest !== this.charted.guest)) {
      // Whoever leads went elsewhere, or the player is aboard another vessel than they were.
      this.locate();
      this.platform.menus({
        kind: 'announce',
        text: `Galaxy map. Your ${host ? 'frigate' : 'vessel'} is at ${planet}.`,
      });
    }
    if (wasActive && this.desired) {
      if (this.full) {
        const input = this.pad.read(events, pad, previous, dt, this.projection.settled);
        // The map owns input here. The deck cannot update the prompts when the player
        // switches devices. GalaxyPad preserves page events and adds its own presses.
        const press = input.findLast(
          (event) => (event.kind === 'key' && event.down) || (event.kind === 'pointer' && event.phase === 'down'),
        );
        if (press) {
          shell.padMode = !events.includes(press);
          shell.touchMode = press.kind === 'pointer' && press.type === 'touch';
        }
        if (this.blur) input.unshift({ kind: 'blur' });
        this.blur = false;
        const { map } = this.chart!;
        if (map.step(now, this.projection.settled, input, shell.prefs.steady)) this.change(shell, false);
        const asked = map.asked();
        if (asked && this.desired) this.plans(shell, asked);
      } else if (back) this.change(shell, false);
    }
    shell.bindings = pressed;
    // Keep the viewed planet and its animation live through the return. Only the
    // settled chart owns input, even when the opening is interrupted halfway.
    const advance = wasActive && wasOpening === this.desired ? dt : 0;
    const wasFull = this.full;
    if (!wasFull) this.chart!.map.step(now, this.projection.moving, [], shell.prefs.steady);
    const closing = this.outgoing ? WARP_RETURN_SECONDS : exitSeconds;
    this.progress = shell.prefs.steady
      ? Number(this.desired)
      : clamp(this.progress + advance / (this.desired ? enterSeconds : -closing));
    if (!this.active && this.outgoing) {
      const { destination: warp, valid } = this.outgoing;
      this.outgoing = undefined;
      if (valid && !this.underway && !guest && planet === this.charted.planet && planet !== warp) {
        // The mission locked in here goes with the order, never with one that was cancelled on the way out.
        // It is the vessel's: one a frigate takes keeps it.
        if (host) host.warp(warp);
        else {
          this.settle();
          shell.act({ warp });
        }
      } else this.missed();
    }
    if (!this.active || (this.full && !wasFull)) this.chart!.focus.release();
    // Even on the last frame, the closing press belongs to the chart.
    return true;
  }

  glass(shell: Shell, now: number) {
    const run = shell.run;
    const { frigate } = this;
    if (!run || this.hidden || (!frigate && !vesselAccess(run))) return;
    if (!this.chart) {
      if (!this.failed && !this.pending) this.warm();
      return;
    }
    // Wake the centre aperture before the first projected pixel leaves the glass.
    this.chart.map.union?.(frigate?.orders);
    this.chart.map.glass(this.chart.glass, this.here.planet, now, shell.prefs.steady, this.progress >= 0.32);
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, motion?: UiMotion) {
    if (this.active || this.underway || !this.canUse(shell) || !this.atConsole(shell)) return;
    const plate = tablePlate(this.failed ? 'RETRY MAP' : this.queued ? 'OPENING…' : undefined);
    stationPrompt(ctx, screen, shell, plate, this.signal, this.size, motion);
  }

  /** The bridge stays behind the projection throughout. Only a moving lens
   * needs a temporary surface to fit the chart to the four corners of the glass. */
  draw(
    layers: Layers,
    stamps: Stamps,
    shell: Shell,
    screen: Screen,
    foreground?: () => void,
    registry?: Registry & { readonly planet?: string },
    aboard?: Aboard,
    motion?: UiMotion,
  ) {
    const run = shell.run;
    const { frigate } = this;
    if (!this.active || !this.chart || !run) return false;
    if (frigate ? !frigate.free(shell) : vesselAccess(run) !== 'command' || run.dead || shell.paused || shell.route) {
      this.stop();
      return false;
    }
    const { map, focus } = this.chart;
    const ctx = layers.ctx;
    ctx.clearRect(0, 0, screen.width, screen.height);
    const { steady } = shell.prefs;
    const eye = (frigate ? frigate.eye : this.camera) ?? { ...run.p, fov: EYE_FOV };
    const lens = chartLens(eye, this.progress, screen);
    this.registry = registry;
    const planet = frigate?.berth.planet ?? registry?.planet ?? this.berth.planet;
    const time = frigate ? frigate.time : run.t;
    const lift = this.outgoing ? -this.progress : this.progress;
    const readings = 1 - ease(this.progress / 0.28);
    const previous = this.backdrop;
    // At rest only the crew and windows move behind the chart. Refresh them at
    // 15 Hz, keeping the controls and projection at the game's full cadence.
    if (
      !this.full ||
      !previous ||
      previous.texture !== layers.bridge ||
      previous.planet !== planet ||
      previous.steady !== steady ||
      time < previous.time ||
      time - previous.time >= 1 / 15
    ) {
      if (frigate) frigate.behind(layers.bridge, lens, lift, readings);
      else Keel.show(lens, steady ? 0 : time, layers.bridge, planet, registry ?? run.profile, aboard, 0, lift);
      if (this.full) this.backdrop = { texture: layers.bridge, time, planet, steady };
    }
    layers.draw({ screenHidden: true, bridgeHidden: false }, stamps);
    if (this.full) {
      map.draw(layers.chart(stamps), this.projection.settled, steady, stamps(), true);
      if (!map.signalState?.cinematic) this.pad.draw(ctx, screen, motion);
      return true;
    }
    const drawChart = (target: GPUTexture) => map.draw(target, this.projection.moving, steady, stamps(), false);
    const pane = chartPane(lens, this.projection.pane, this.progress);
    if (pane && this.outgoing) gatherChart(pane, this.progress);
    if (pane) focus.draw(layers.chart(stamps), pane, drawChart, stamps(), this.projection.moving);
    if (foreground && !frigate && readings > 0) {
      ctx.save();
      ctx.globalAlpha = readings;
      foreground();
      ctx.restore();
    }
    if (!this.desired && !this.outgoing && !this.underway && this.progress < 0.19)
      stationPrompt(ctx, screen, shell, tablePlate(), this.signal, this.size, motion);
    return true;
  }
}

import type { UiMotion } from '../platform/uiMotion.ts';
// Route from the physical bridge into the same chart that paints the glass. The room keeps
// stepping the orbit run throughout. Inspecting a world never sends a move or writes a save.
import { ChartFocus } from '../gpu/chartFocus.ts';
import { ConquestPass } from '../gpu/conquestPass.ts';
import type { Stamps } from '../gpu/gpuTimer.ts';
import { type Aboard, Keel, type Camera, type Registry } from '../mission/keel/keel.ts';
import type { Camera as Viewpoint } from '../mission/render/g.ts';
import { EYE_FOV } from '../mission/render/geometry.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { clamp, ease } from '../mission/scene/shared.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import { fetchArt } from '../platform/fetchArt.ts';
import type { InputEvent } from '../platform/input.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { vesselAccess } from './vesselAccess.ts';
import type { Conquest } from './conquest.ts';
import type { Atlas } from './conquestPaint.ts';
import type { Campaign, ChartState, Landing, Topology } from './conquestTypes.ts';
import type { Theater } from './conquestWar.ts';
import { GalaxyPad } from './galaxyPad.ts';
import { deckFree, GlassTap, stationPrompt } from './deckStation.ts';
import { atTable, chartLens, chartPane, hitsGlass, tablePlate } from './galaxyTable.ts';
import type { Layers } from './layers.ts';
import type { Shell } from './shell.ts';

export type ConsoleView = Pick<
  Conquest,
  'open' | 'step' | 'draw' | 'glass' | 'landing' | 'settle' | 'asked' | 'course' | 'tell'
>;
interface Chart {
  ship?: OffscreenCanvas;
  map: ConsoleView;
  glass: GPUTexture;
  focus: Pick<ChartFocus, 'draw' | 'release'>;
}

// Retain only the chart's ship marker before closing the atlas. Conquest uses
// the original alpha and supplies the tint, as does the deck location plate.
export function chartShip(bitmap: ImageBitmap, frames: Atlas) {
  const frame = frames['icon-ship'];
  if (!frame) return {};
  const [x, y, w, h] = frame;
  const ship = new OffscreenCanvas(24, 24);
  const ctx = ship.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, x, y, w, h, 0, 0, 24, 24);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = C.gold;
  ctx.fillRect(0, 0, 24, 24);
  return { ship };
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
        ...chartShip(bitmap, frames),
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
  private size: View = { width: 1, height: 1, ratio: 1 };
  private readonly tap = new GlassTap();
  private readonly pad = new GalaxyPad();
  private desired = false;
  private progress = 0;
  private last: number | null = null;
  deckEvents: readonly InputEvent[] = [];
  /** The planet the vessel underfoot is at, and whether it is another's, whom it then waits on to go elsewhere. */
  berth = { planet: 'Raum', guest: false };
  /** The same as the open chart has it. */
  private charted = this.berth;
  /** Plans a mission at the site asked for, over the chart. */
  plans: (shell: Shell, site: Landing) => void = () => undefined;

  constructor(
    device: GPUDevice,
    platform: Pick<Platform, 'pad' | 'menus'>,
    signal: Signal,
    load = () => loadChart(device),
  ) {
    this.platform = platform;
    this.load = load;
    this.signal = signal;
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
    else shell.handBack();
  }

  get active() {
    return this.desired || this.progress > 0;
  }
  get full() {
    return this.progress === 1;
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
    if (this.size.width !== view.width || this.size.height !== view.height || this.size.ratio !== view.ratio) {
      this.tap.clear();
      this.blur = true;
    }
    this.size = view;
  }

  shown(hidden: boolean) {
    this.hidden = hidden;
    this.last = null;
    this.tap.clear();
    this.queued = false;
    this.blur = true;
    this.pad.reset();
  }

  /** A fresh room or an interrupted transfer must never inherit the previous visit's inputs. */
  stop() {
    this.chart?.focus.release();
    this.desired = this.queued = false;
    this.progress = 0;
    this.camera = null;
    this.last = null;
    this.tap.clear();
    this.pad.reset();
    this.deckEvents = [];
  }

  lens(eye: Viewpoint): Camera {
    return (this.camera = { ...eye, fov: eye.fov ?? EYE_FOV });
  }

  private canUse(shell: Shell) {
    return !this.hidden && deckFree(shell);
  }

  // The rendered look can lead the next fixed step by one input sample.
  private atConsole(shell: Shell) {
    const facing = shell.facing();
    return !!shell.run && !!facing && atTable(shell.run.p, facing);
  }

  private change(shell: Shell, opening: boolean, words?: string) {
    this.desired = opening;
    this.queued = false;
    this.tap.clear();
    // The closing frame can still be full-screen. Retire the old cursor in place.
    this.pad.reset(opening && shell.padMode);
    shell.release();
    shell.bindings = this.platform.pad?.pressed ?? [];
    const course = opening ? undefined : this.chart?.map.course;
    if (opening) this.locate();
    else shell.handBack();
    if (course) shell.act({ warp: course });
    shell.choose({ kind: 'click' });
    this.platform.menus({
      kind: 'announce',
      text: opening
        ? 'Galaxy map. B returns to the bridge.'
        : course
          ? `Warp to ${course}.`
          : (words ?? vesselName((this.registry ?? shell.run!.profile).intro) + '. Command deck.'),
    });
  }

  private locate() {
    this.charted = this.berth;
    this.chart!.map.open(this.berth.planet, this.berth.guest);
  }

  /** Offer the frame to the console after the Sol Court hold. A consumed frame has neutral controls. */
  step(shell: Shell, screen: Screen, now: number, events: readonly InputEvent[], menuChoice = false): boolean {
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
      if (!this.atConsole(shell) || menuChoice || cancel) {
        this.queued = false;
        this.tap.clear();
        return false;
      }
      const { next, open } = this.tap.read(
        events,
        this.size,
        screen,
        (x, y) => !!this.camera && hitsGlass(this.camera, screen, x, y),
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
      if (!this.queued || !this.chart) return false;
      this.change(shell, true);
    }
    for (const event of events)
      if (event.kind === 'lock') {
        shell.locked = event.held;
        // One granted late is let go while the chart is up. The way out of it has asked for its own.
        if (event.held && this.desired) shell.release();
      }
    const { planet, guest } = this.berth;
    if (wasActive && this.desired && (planet !== this.charted.planet || guest !== this.charted.guest)) {
      // Whoever leads went elsewhere, or the player is aboard another vessel than they were.
      this.locate();
      this.platform.menus({ kind: 'announce', text: `Galaxy map. Your vessel is at ${planet}.` });
    }
    if (wasActive && this.desired) {
      if (this.full) {
        const input = this.pad.read(events, pad, previous, dt, this.size);
        if (this.blur) input.unshift({ kind: 'blur' });
        this.blur = false;
        const { map } = this.chart!;
        if (map.step(now, this.size, input, shell.prefs.steady)) this.change(shell, false);
        const asked = map.asked();
        if (asked) this.plans(shell, asked);
      } else if (back) this.change(shell, false);
    }
    shell.bindings = pressed;
    // Keep the viewed planet and its animation live through the return. Only the
    // settled chart owns input, even when the opening is interrupted halfway.
    const advance = wasActive && wasOpening === this.desired ? dt : 0;
    const wasFull = this.full;
    if (!wasFull) this.chart!.map.step(now, this.size, [], shell.prefs.steady);
    this.progress = shell.prefs.steady
      ? Number(this.desired)
      : clamp(this.progress + advance / (this.desired ? enterSeconds : -exitSeconds));
    if (!this.active || (this.full && !wasFull)) this.chart!.focus.release();
    // Even on the last frame, the closing press belongs to the chart.
    return true;
  }

  glass(shell: Shell, now: number) {
    const run = shell.run;
    if (!run || this.hidden || this.full || !vesselAccess(run)) return;
    if (!this.chart) {
      if (!this.failed && !this.pending) this.warm();
      return;
    }
    this.chart.map.glass(this.chart.glass, this.berth.planet, now, shell.prefs.steady);
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, motion?: UiMotion) {
    if (this.active || !this.canUse(shell) || !this.atConsole(shell)) return;
    const plate = tablePlate(this.failed ? 'RETRY MAP' : this.queued ? 'OPENING…' : undefined);
    stationPrompt(ctx, screen, shell, plate, this.signal, this.size, motion);
  }

  /** The same chart fills the projected pane and the native display. Only a
   * moving lens needs the bridge underneath and a temporary chart surface. */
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
    if (!this.active || !this.chart || !run) return false;
    if (vesselAccess(run) !== 'command' || run.dead || shell.paused || shell.route) {
      this.stop();
      return false;
    }
    const { map, focus } = this.chart;
    const ctx = layers.ctx;
    ctx.clearRect(0, 0, screen.width, screen.height);
    const drawChart = (target: GPUTexture) => map.draw(target, this.size, shell.prefs.steady, stamps());
    if (this.full) {
      drawChart(layers.chart(stamps));
      this.pad.draw(ctx, screen, motion);
      return true;
    }
    const eye = this.camera ?? { ...run.p, fov: EYE_FOV };
    const lens = chartLens(eye, this.progress);
    this.registry = registry;
    const time = shell.prefs.steady ? 0 : run.t;
    const planet = registry?.planet ?? this.berth.planet;
    Keel.show(lens, time, layers.bridge, planet, registry ?? run.profile, aboard);
    layers.draw({ screenHidden: true, bridgeHidden: false }, stamps);
    const pane = chartPane(eye, lens, screen, this.progress);
    if (pane) focus.draw(layers.chart(stamps), pane, drawChart, stamps());
    if (foreground && this.progress < 0.28) {
      ctx.save();
      ctx.globalAlpha = 1 - ease(this.progress / 0.28);
      foreground();
      ctx.restore();
    }
    if (!this.desired && this.progress < 0.19)
      stationPrompt(ctx, screen, shell, tablePlate(), this.signal, this.size, motion);
    return true;
  }
}

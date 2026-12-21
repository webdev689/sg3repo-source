// Route from the physical bridge into the same chart that paints the glass. The room keeps
// stepping the orbit run throughout. Inspecting a world never sends a move or writes a save.
import { fetchPart } from '../gpu/conquestAtlas.ts';
import { ConquestPass } from '../gpu/conquestPass.ts';
import type { Stamps } from '../gpu/gpuTimer.ts';
import { Keel, type Camera } from '../mission/keel/keel.ts';
import type { Camera as Viewpoint } from '../mission/render/g.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { clamp, ease } from '../mission/scene/shared.ts';
import type { InputEvent } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { vesselAccess } from '../rules/mission.ts';
import type { Conquest } from './conquest.ts';
import type { Atlas } from './conquestPaint.ts';
import type { Campaign, Topology } from './conquestTypes.ts';
import { GalaxyPad } from './galaxyPad.ts';
import { atTable, chartLens, GlassTap, tablePrompt } from './galaxyTable.ts';
import type { Layers } from './layers.ts';
import type { Shell } from './shell.ts';

export type ConsoleView = Pick<Conquest, 'open' | 'step' | 'draw' | 'glass'>;
interface Chart {
  map: ConsoleView;
  glass: GPUTexture;
}

async function loadChart(device: GPUDevice): Promise<Chart> {
  const [{ Conquest }, data, topology, frames, png] = await Promise.all([
    import('./conquest.ts'),
    fetchPart('mission/keel/chart-scenario').then((response) => response.json() as Promise<Campaign>),
    fetchPart('mission/keel/chart-territories').then((response) => response.json() as Promise<Topology>),
    fetchPart('mission/keel/chart-hud').then((response) => response.json() as Promise<Atlas>),
    fetchPart('mission/keel/chart-atlas').then((response) => response.blob()),
  ]);
  const bitmap = await createImageBitmap(png, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  try {
    const pass = await ConquestPass.create(device, navigator.gpu.getPreferredCanvasFormat(), bitmap);
    try {
      return { map: new Conquest(data, topology, frames, pass), glass: pass.screen };
    } catch (error) {
      pass.destroy();
      throw error;
    }
  } finally {
    bitmap.close();
  }
}

const dwell = 0.54;
const reveal = 0.16;

export class GalaxyRoute {
  private readonly platform: Pick<Platform, 'pad' | 'menus'>;
  private readonly load: () => Promise<Chart>;
  private chart: Chart | null = null;
  private pending: Promise<void> | null = null;
  private failed = false;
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

  constructor(device: GPUDevice, platform: Pick<Platform, 'pad' | 'menus'>, load = () => loadChart(device)) {
    this.platform = platform;
    this.load = load;
  }

  get active() {
    return this.desired || this.progress > 0;
  }
  get full() {
    return this.progress >= dwell;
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
      this.platform.menus({ kind: 'announce', text: 'Galaxy map unavailable. Interact again to retry.' });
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
    this.desired = this.queued = false;
    this.progress = 0;
    this.camera = null;
    this.last = null;
    this.tap.clear();
    this.pad.reset();
    this.deckEvents = [];
  }

  lens(eye: Viewpoint): Camera {
    return (this.camera = { ...eye, fov: eye.fov ?? 1.04 });
  }

  private canUse(shell: Shell) {
    const run = shell.run;
    return (
      !this.hidden &&
      !!run &&
      vesselAccess(run) === 'command' &&
      !run.dead &&
      !shell.paused &&
      !shell.route &&
      !shell.wrist.active &&
      shell.playable()
    );
  }

  private change(shell: Shell, opening: boolean) {
    this.desired = opening;
    this.queued = false;
    this.tap.clear();
    this.pad.reset(shell.padMode);
    shell.release();
    shell.bindings = this.platform.pad?.pressed ?? [];
    if (opening) this.chart!.map.open(shell.run!.profile.planet);
    shell.choose({ kind: 'click' });
    this.platform.menus({
      kind: 'announce',
      text: opening ? 'Galaxy map. B returns to the bridge.' : 'Iron Vow. Command deck.',
    });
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
    const run = shell.run!;
    const previous = shell.bindings;
    const back =
      events.some(
        (event) =>
          event.kind === 'key' && event.down && !event.repeat && ['escape', 'b'].includes(event.key.toLowerCase()),
      ) ||
      (pressed[1] && !previous[1]);
    const wasActive = this.active;
    if (!wasActive) {
      if (!atTable(run.p) || menuChoice || cancel) {
        this.queued = false;
        this.tap.clear();
        return false;
      }
      const { next, open } = this.tap.read(events, this.size, screen, this.camera, shell.locked);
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
        if (event.held) shell.release();
      }
    if (wasActive && this.desired) {
      if (this.full) {
        const input = this.pad.read(events, pad, previous, dt, this.size);
        if (this.blur) input.unshift({ kind: 'blur' });
        this.blur = false;
        if (this.chart!.map.step(now, this.size, input, shell.prefs.steady)) this.change(shell, false);
      } else if (back) this.change(shell, false);
    }
    shell.bindings = pressed;
    const duration = dwell + reveal;
    const full = this.full;
    const amount = shell.prefs.steady ? duration : dt;
    this.progress = clamp(this.progress + (this.desired ? amount : -amount), 0, duration);
    if (!full && this.full) this.chart!.map.step(now, this.size, [], shell.prefs.steady);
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
    this.chart.map.glass(this.chart.glass, run.profile.planet, now, shell.prefs.steady);
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell) {
    if (this.active || !this.canUse(shell) || !atTable(shell.run!.p)) return;
    const mode = shell.touchMode ? 'touch' : shell.padMode ? 'pad' : 'keys';
    const label = this.failed ? 'RETRY MAP' : this.queued ? 'OPENING…' : 'GALAXY MAP';
    tablePrompt(ctx, screen, mode, label);
  }

  /** During the short camera move only the ship is visible. The map then owns the native
   * swapchain so its type and markers retain display resolution, even on a high-DPI phone. */
  draw(layers: Layers, stamps: Stamps, shell: Shell, screen: Screen) {
    const run = shell.run;
    if (!this.active || !this.chart || !run) return false;
    if (vesselAccess(run) !== 'command' || run.dead || shell.paused || shell.route) {
      this.stop();
      return false;
    }
    const { width, height } = screen;
    const ctx = layers.ctx;
    ctx.clearRect(0, 0, width, height);
    let veil: number;
    if (this.full) {
      this.chart.map.draw(layers.chart(stamps), this.size, shell.prefs.steady, stamps());
      veil = 1 - ease((this.progress - dwell) / reveal);
      this.pad.draw(ctx, screen);
    } else {
      const lens = chartLens(this.camera ?? { ...run.p, fov: 1.04 }, this.progress / dwell);
      Keel.show(lens, shell.prefs.steady ? 0 : run.t, layers.bridge, run.profile.planet);
      layers.draw({ screenHidden: true, bridgeHidden: false }, stamps);
      veil = ease((this.progress - dwell + 0.12) / 0.12);
    }
    if (veil > 0) {
      ctx.save();
      ctx.globalAlpha = veil;
      ctx.fillStyle = '#05121b';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return true;
  }
}

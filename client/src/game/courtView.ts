import type { Choice } from '../platform/messages.ts';
import { CourtMemorial } from './courtMemorial.ts';
import { courtPulse } from './courtConditions.ts';
import type { CourtReply, CourtArchive, CourtPulse } from '../platform/courtPulse.ts';
import type { WarLink, Reported } from '../net/warLink.ts';
import type { FirstWatch } from './firstWatch.ts';
import { trackWatch } from './watchTracker.ts';
import type { Registry } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import type { Platform } from '../platform/platform.ts';
import { HOME_TIMING, type HomeInput, type HomeFrame } from './homeInput.ts';
import type { CourtPresence } from './homecoming.ts';

// Receipt and clock updates can be delivered together in either order.
// Keep the last time correction without dropping a settled purchase.
export function stockSignal(choices: readonly Choice[]) {
  let stock: HomeFrame['stock'];
  for (const next of choices) {
    if (next.kind !== 'envoy' || next.action !== 'stock') continue;
    stock = stock?.prepared && !next.prepared && stock.id === next.id ? { ...stock, ahead: next.ahead } : next;
  }
  return stock;
}

export interface Arrival {
  readonly presence?: CourtPresence;
  draw(target: GPUTexture, ctx: OffscreenCanvasRenderingContext2D, frame: HomeFrame, signal: Signal): void;
  reset?(): void;
  /** Lets go of what the court holds per screen, once it is left. */
  release?(): void;
  canBoard(): boolean;
}

// Owns the visit's private data and both layers of the local view. The
// travel route keeps control of time, menus and the room connection.
export class CourtView {
  readonly controlsMotion = new UiMotion();
  readonly memorial: CourtMemorial;
  private readonly platform: Platform;
  private readonly war: WarLink | null;
  private visitId = 0;
  private archive: CourtArchive | undefined;
  private report: Reported | null = null;
  private cached: CourtPulse | undefined;
  constructor(platform: Platform, war: WarLink | null) {
    this.platform = platform;
    this.war = war;
    this.memorial = new CourtMemorial(
      (line) => platform.sound.score({ kind: 'blurb', line, offset: 0 }),
      (text) => platform.menus({ kind: 'announce', text }),
    );
  }
  subscribe(alias = '', localCrew = false) {
    this.memorial.close();
    this.archive = undefined;
    this.report = null;
    this.cached = undefined;
    this.memorial.update();
    this.controlsMotion.clear();
    this.platform.menus({ kind: 'courtRecords', alias, localCrew, visit: ++this.visitId });
  }
  receive(choice: CourtReply, alias: string | undefined) {
    if (choice.visit !== this.visitId || choice.alias !== alias) return;
    this.archive = choice.archive;
    this.cached = undefined;
    this.memorial.update(choice.archive);
  }
  poll() {
    this.war?.frame(true);
  }
  // Rebuild the bulletin and district balance on report changes. Between
  // reports the slow sky and clock only need ten updates per second.
  state(reading: boolean) {
    const stamp = this.war ? this.war.hour * 3600 : Date.now() / 1000;
    const report = this.war?.war ?? null;
    if (!this.cached || this.report !== report || Math.abs(stamp - this.cached.clock) >= 0.1) {
      this.report = report;
      this.cached = courtPulse(stamp, report, !!this.archive?.fallen.length, !!this.archive?.decorated);
    }
    return {
      pulse: this.cached,
      ...(this.archive && { archive: this.archive }),
      ...(reading && {
        x: 0,
        z: 0,
        use: false,
        turn: 0,
        tilt: 0,
        reading: this.memorial.active,
        honoring: this.memorial.honoring,
      }),
    };
  }
  /** Reuse the existing world layer and 2D overlay. All submission stays under the game's frame guard. Behind a menu
   *  the last picture stays. Layers just `resized` have lost it, so it is painted again, with no time or input. */
  draw(
    {
      frame,
      scene,
      clock,
      input,
      held,
      free,
      showControls,
      watch,
    }: {
      frame: HomeFrame | null;
      scene: Arrival | null;
      clock: number;
      input: HomeInput;
      held: boolean;
      free: boolean;
      showControls: () => boolean;
      watch: FirstWatch | undefined;
    },
    target: GPUTexture,
    ctx: OffscreenCanvasRenderingContext2D,
    signal: Signal,
    resized = false,
    registry?: Registry,
  ): void {
    if (held && !resized) return;
    ctx.save();
    try {
      ctx.clearRect(0, 0, target.width, target.height);
      if (resized) this.controlsMotion.clear();
      this.controlsMotion.begin(clock, frame?.steady ?? this.platform.prefs?.steady ?? false);
      if (frame && scene) {
        const { view } = this.platform;
        const { city } = frame;
        const still = { dt: 0, turn: 0, tilt: 0, x: 0, z: 0, use: false, back: false, nextLine: false };
        scene.draw(
          target,
          ctx,
          {
            ...frame,
            ...(held && { ...still, ...(city && { city: { ...city, view } }) }),
            safe: input.insets(view, target.width),
            ...(registry && { registry }),
          },
          signal,
        );
        if (this.memorial.active) {
          this.controlsMotion.draw(
            ctx,
            'memorial',
            () => this.memorial.paint(ctx, target.width, view, frame.touch, !!frame.padMode, frame.largeCaptions),
            5,
          );
          this.controlsMotion.end();
          return;
        }
        this.controlsMotion.draw(ctx, 'memorial', null);
        if (frame.time >= HOME_TIMING.control && showControls()) {
          input.paint(ctx, view, target.width, free && scene.canBoard(), signal, this.controlsMotion);
          if (city && scene.canBoard())
            trackWatch(watch, this.controlsMotion, ctx, view, target.width, frame.touch, !!frame.padMode, city);
        }
      } else {
        ctx.fillStyle = '#070f17';
        ctx.fillRect(0, 0, target.width, target.height);
        const { width, height } = target;
        this.controlsMotion.draw(
          ctx,
          'signal',
          () => {
            ctx.fillStyle = '#c2e4de';
            ctx.textAlign = 'center';
            ctx.font = '13px DM, monospace';
            ctx.fillText('RAUM   /   ACQUIRING SIGNAL', width / 2, height / 2);
          },
          4,
        );
      }
      this.controlsMotion.end();
    } finally {
      ctx.restore();
    }
  }
}

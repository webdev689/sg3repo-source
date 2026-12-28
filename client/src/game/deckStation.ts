import type { UiMotion } from '../platform/uiMotion.ts';
// What every station on the vessel's deck shares: whether the commander faces its glass, the prompt over the deck and
// the press that opens it. Each station keeps the place of its own glass (`galaxyTable.ts`, `operations.ts`).
import { C, type Painter, type Signal } from '../mission/arms/painter.ts';
import type { Camera } from '../mission/keel/keel.ts';
import { drawFieldStrip, fieldCell, gearPlate, stripWidth } from '../mission/scene/gear.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { MissionState } from '../rules/mission.ts';
import { locationLabel } from './courtHud.ts';
import type { Shell } from './shell.ts';
import { vesselAccess } from './vesselAccess.ts';

export type Commander = Pick<MissionState['p'], 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'motion'>;
export type Facing = Pick<Commander, 'yaw' | 'pitch'>;

/** Whether the player walks a deck of theirs to use, with no menu, pause or field unit over it. */
export function deckFree(shell: Shell): boolean {
  const run = shell.run;
  return !!run && vesselAccess(run) === 'command' && !shell.route && !shell.wrist.active && shell.playable();
}

/** Whether the commander stands on the deck looking within 45 degrees of a point, no reticle on it required. */
export function faces({ x, y, z, motion }: Commander, { yaw, pitch }: Facing, to: { x: number; y: number; z: number }) {
  if (motion && (motion.kind !== 'ground' || motion.low)) return false;
  const [across, rise, depth] = [to.x - x, to.y - y, to.z - z];
  const along = across * Math.sin(yaw) - depth * Math.cos(yaw);
  return along * Math.cos(pitch) + rise * Math.sin(pitch) >= Math.SQRT1_2 * Math.hypot(across, rise, depth);
}

/** The way the lens looks through a pixel, in ship coordinates; null off the screen. */
export function sightLine(eye: Camera, screen: Screen, x: number, y: number) {
  const { width: w, height: h } = screen;
  if (x < 0 || x >= w || y < 0 || y >= h) return null;
  const scale = (Math.tan(eye.fov / 2) * Math.max(16 / 9, w / h)) / w;
  const right = (2 * x - w) * scale;
  const up = (h - 2 * y) * scale;
  const forward = Math.cos(eye.pitch) - up * Math.sin(eye.pitch);
  return {
    x: Math.sin(eye.yaw) * forward + Math.cos(eye.yaw) * right,
    y: Math.sin(eye.pitch) + up * Math.cos(eye.pitch),
    z: -Math.cos(eye.yaw) * forward + Math.sin(eye.yaw) * right,
  };
}

export function stationButton({ width, height, safe: [top, right, bottom, left] }: Screen, view?: View) {
  // Match Sol Court's interaction width. Stack above the two corner strips on a narrow phone.
  const unit = view && view.width > 0 ? Math.max(1, (width * view.ratio) / view.width) : 1;
  const span = width - left - right;
  const w = Math.min(248 * unit, span - 16);
  const h = 48 * unit;
  return {
    x: Math.round((width + left - right - w) / 2),
    y: Math.max(top, height - bottom - (span < 732 * unit ? 124 : 66) * unit),
    w,
    h,
  };
}

/** What a station's prompt says: what it opens, whose station it is, and its symbol, drawn 24 by 24. */
export interface Plate {
  readonly label: string;
  readonly detail: string;
  readonly symbol: (pen: Painter, ctx: OffscreenCanvasRenderingContext2D) => void;
  /** What the key does there, `OPEN` where it is not said; none where it does nothing yet. */
  readonly action?: string;
}

export function stationPrompt(
  ctx: OffscreenCanvasRenderingContext2D,
  screen: Screen,
  { touchMode: touch, padMode }: Pick<Shell, 'touchMode' | 'padMode'>,
  plate: Plate,
  signal: Signal,
  view?: View,
  motion?: UiMotion,
): void {
  if (motion) {
    const mode = { touchMode: touch, padMode };
    return motion.draw(ctx, 'station', () => stationPrompt(ctx, screen, mode, plate, signal, view), 5);
  }
  const { label, detail, symbol, action = 'OPEN' } = plate;
  const { x, y, w, h } = stationButton(screen, view);
  const scale = h / 48;
  const cells = action ? [fieldCell(touch ? '' : padMode ? 'A' : 'E', touch ? 'TAP' : action, C.ice)] : [];
  const strip = cells.length ? stripWidth(cells) : 0;
  const panel = Math.round(w / scale) - (strip && strip + 3);
  ctx.save();
  ctx.translate(x, y + h / 2 - 18 * scale);
  ctx.scale(scale, scale);
  const pen = locationLabel(ctx, signal, panel, label, detail, C.teal);
  gearPlate(pen, 0, 0, 36, 36, C.teal);
  ctx.save();
  ctx.translate(6, 6);
  symbol(pen, ctx);
  ctx.restore();
  if (strip) {
    ctx.translate(panel + 3, touch ? 4 : 6);
    drawFieldStrip(pen, { cells, width: strip, height: touch ? 29 : 24 });
  }
  ctx.restore();
}

type Press = Extract<InputEvent, { kind: 'pointer' }>;

/** Defer only a press over the glass, which `hits` knows by the pixel. A drag still belongs to walking or looking and
 * an unlocked mouse click on a station must never request pointer lock. */
export class GlassTap {
  private held: Press | null = null;
  clear() {
    this.held = null;
  }
  read(
    input: readonly InputEvent[],
    view: View,
    screen: Screen,
    hits: (x: number, y: number) => boolean,
    locked: boolean,
  ) {
    const next: InputEvent[] = [];
    const box = stationButton(screen, view);
    let open: 'touch' | 'keys' | null = null;
    for (const event of input) {
      if (event.kind === 'blur' || event.kind === 'lock') this.clear();
      if (event.kind === 'pointer' && event.phase === 'down' && event.button === 0 && !this.held) {
        const fixed = locked && event.type === 'mouse';
        const x = fixed ? screen.width / 2 : (event.x * screen.width * view.ratio) / view.width;
        const y = fixed ? screen.height / 2 : (event.y * screen.height * view.ratio) / view.height;
        const prompt = !fixed && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
        if (prompt || hits(x, y)) {
          this.held = event;
          continue;
        }
      }
      const press = this.held;
      if (
        press &&
        ((event.kind === 'pointer' && event.id === press.id) || (event.kind === 'move' && press.type === 'mouse'))
      ) {
        const moved = Math.hypot(event.x - press.x, event.y - press.y) > 8;
        if (event.kind === 'pointer' && (event.phase === 'lost' || event.phase === 'cancel')) {
          this.clear();
          continue;
        }
        if (moved || (locked && event.kind === 'move' && Math.hypot(event.dx, event.dy) > 3)) {
          this.clear();
          next.push(press);
        } else {
          if (event.kind === 'pointer' && event.phase === 'up') {
            if (event.button === 0) open = press.type === 'touch' ? 'touch' : 'keys';
            this.clear();
          }
          continue;
        }
      }
      next.push(event);
    }
    return { next, open };
  }
  /** The events left for the deck, and whether the player asked for the station: by a press on its glass or its prompt,
   *  by E, or by a pad's A. Which of them it was says what they play with. */
  asked(
    shell: Shell,
    { pad, view }: Pick<Platform, 'pad' | 'view'>,
    screen: Screen,
    events: readonly InputEvent[],
    hits: (x: number, y: number) => boolean,
  ) {
    const { next, open } = this.read(events, view, screen, hits, shell.locked);
    const key = events.some(
      (event) => event.kind === 'key' && event.down && !event.repeat && event.key.toLowerCase() === 'e',
    );
    const button = !!pad?.standard && !!pad.pressed[0] && !shell.bindings[0];
    const asked = key || button || !!open;
    if (asked) {
      [shell.padMode, shell.touchMode] = [button, open === 'touch'];
      this.clear();
    }
    return { next, asked };
  }
}

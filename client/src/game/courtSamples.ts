// A projection of public stock. Account balances, purchases and holdings never
// enter a shelf texture. The fitting follows this visitor’s commander.
import { isMovingSkin } from '../../../shared/armory.ts';
import { artPicture, retryMs } from '../mission/fetch.ts';
import type { CounterArt } from '../gpu/marketSigns.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { marketDay } from '../../../shared/crew/marketLimits.ts';
import type { MarketSignal } from '../platform/envoys.ts';
import { itemCell, itemColumns, itemSide } from '../platform/loot.ts';
import { canvas } from '../platform/portrait/pen.ts';
import type { HomeFrame } from './homeInput.ts';
import { marketStock } from './marketStock.ts';

function cut(sheet: ImageBitmap, x: number, y: number, w: number, h: number) {
  const piece = canvas(w, h);
  const ink = piece.getContext('2d')!;
  ink.imageSmoothingEnabled = false;
  ink.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  return piece;
}

export async function courtSamples(timeMs: number) {
  const tailored = marketStock('atelier', timeMs);
  const tins = tailored.items.filter((item) => item.kind === 'skin');
  const skin = tins.find((item) => !isMovingSkin(item.id));
  const animated = tins.find((item) => isMovingSkin(item.id));
  const patch = tailored.items.find((item) => item.kind === 'glyph');
  const uniform = tailored.items.find((item) => item.kind === 'outfit');
  const [marks, icons] = await Promise.all([
    artPicture('pause/glyphs').catch(() => null),
    artPicture('mission/items/icons').catch(() => null),
  ]);
  try {
    const glyph =
      patch?.kind === 'glyph' && marks?.width === 16 * 32 && marks.height === 10 * 32
        ? cut(marks, patch.id * 32, presets[patch.id]![1] * 32, 32, 32)
        : null;
    // The deployed inventory sheet is four times the logical HUD size.
    // Work in native texels so the full icon survives at every art scale.
    const icon = (id: Parameters<typeof itemCell>[0], tier: number) =>
      icons && icons.width === itemColumns * icons.height
        ? cut(icons, (itemCell(id, tier) / itemSide) * icons.height, 0, icons.height, icons.height)
        : null;
    return {
      glyph,
      swatch: skin && !isMovingSkin(skin.id) ? icon(skin.id, 0) : null,
      finishName: skin?.name ?? '',
      ...(animated && isMovingSkin(animated.id) && { animated: { id: animated.id, name: animated.name } }),
      uniform: uniform?.name ?? '',
      outfitId: uniform?.kind === 'outfit' ? uniform.id : undefined,
      emblem: patch?.name ?? '',
      resetsAt: tailored.resetsAt,
    };
  } finally {
    marks?.close();
    icons?.close();
  }
}

type Body = (look: HomeFrame['look'], age: number, pose: string) => OffscreenCanvas;
type Samples = Awaited<ReturnType<typeof courtSamples>>;

function missing(samples: Samples) {
  return Number(!samples.glyph) + Number(!samples.swatch);
}

/** The clock may cross midnight in either direction as the accounts reply.
 * Discard any older asynchronous decal load for this viewer. */
export class CourtRack {
  private samples: Samples;
  private readonly exhibit: (art: CounterArt) => void;
  private readonly body: Body;
  private ahead = 0;
  private ticket = 0;
  private pending: number | null = null;
  private failed: number | null = null;
  private worn: HomeFrame['look'];
  private dirty = true;
  private retry = Infinity;
  changed = false;
  constructor(samples: Samples, exhibit: (art: CounterArt) => void, body: Body) {
    this.samples = samples;
    if (missing(samples)) this.retry = Date.now() + retryMs;
    this.exhibit = exhibit;
    this.body = body;
  }
  reset() {
    this.ticket++;
    this.pending = null;
    this.failed = null;
    this.dirty = true;
    this.ahead = 0;
    this.retry = missing(this.samples) ? Date.now() + retryMs : Infinity;
  }
  follow(look: HomeFrame['look'], signal?: MarketSignal) {
    if (signal && Number.isFinite(signal.ahead)) this.ahead = signal.ahead;
    const device = Date.now();
    const now = Math.max(0, device + this.ahead);
    const resetsAt = (Math.floor(now / marketDay) + 1) * marketDay;
    const { samples, worn } = this;
    this.changed = false;
    if (this.pending && this.pending !== resetsAt) {
      this.ticket++;
      this.pending = null;
      this.dirty = true;
    }
    const changed = resetsAt !== samples.resetsAt;
    if (this.failed && this.failed !== resetsAt) {
      this.failed = null;
      this.dirty = true;
      this.retry = missing(samples) ? device + retryMs : Infinity;
    }
    if (this.failed && device < this.retry && changed) return now;
    if (!this.pending && (changed || device >= this.retry)) {
      const ticket = ++this.ticket;
      this.pending = resetsAt;
      if (changed) {
        this.changed = true;
        // Clear the previous samples while new decals load.
        this.exhibit({ uniform: '', emblem: '', glyph: null, outfit: null, swatch: null, finishName: '' });
      }
      void courtSamples(now).then(
        (fresh) => {
          if (ticket !== this.ticket) return;
          this.pending = null;
          this.failed = null;
          // A retry can lose a different sheet. Retain every good crop
          // from this exact shipment, without re-uploading unchanged art.
          if (!changed) {
            fresh.glyph ??= samples.glyph;
            fresh.swatch ??= samples.swatch;
          }
          const absent = missing(fresh);
          this.retry = absent ? Date.now() + retryMs : Infinity;
          if (!changed && absent === missing(samples)) return;
          this.samples = fresh;
          this.dirty = true;
        },
        () => {
          if (ticket !== this.ticket) return;
          this.failed = this.pending;
          this.pending = null;
          this.retry = Date.now() + retryMs;
        },
      );
    }
    if (changed) return now;
    if (
      this.dirty ||
      (look !== worn &&
        (!look ||
          !worn ||
          look.skin !== worn.skin ||
          look.face !== worn.face ||
          look.hair !== worn.hair ||
          look.beard !== worn.beard ||
          look.headset !== worn.headset ||
          look.color !== worn.color))
    ) {
      const outfit =
        look && samples.outfitId !== undefined ? this.body({ ...look, outfit: samples.outfitId }, 0, 'idle') : null;
      this.exhibit({ ...samples, outfit });
      this.dirty = false;
      this.changed = true;
      this.worn = look && { ...look };
    }
    return now;
  }
}

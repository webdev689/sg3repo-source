// A projection of public stock. Account balances, purchases and holdings never
// enter a shelf texture. The pledge and fitted commander belong to this viewer.
import { artPicture, artTable, retryMs } from '../mission/fetch.ts';
import type { CounterArt, RackLot } from '../gpu/marketSigns.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { marketDay } from '../../../shared/crew/marketLimits.ts';
import type { Foundry } from '../platform/armory.ts';
import type { MarketSignal } from '../platform/envoys.ts';
import { itemCell, itemColumns, itemSide } from '../platform/loot.ts';
import { canvas } from '../platform/portrait/pen.ts';
import { enamelPicture } from '../platform/weaponEnamel.ts';
import type { HomeFrame } from './homeInput.ts';
import { marketStock } from './marketStock.ts';

function cut(sheet: ImageBitmap, x: number, y: number, w: number, h: number) {
  const piece = canvas(w, h);
  const ink = piece.getContext('2d')!;
  ink.imageSmoothingEnabled = false;
  ink.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  return piece;
}

interface Pictures {
  founders: Record<Foundry, { arms: string[] }>;
  icons: Record<string, string[]>;
  fits?: Record<string, string>;
}
let pictures: Promise<Pictures | null> | undefined;
function catalog() {
  return (pictures ??= artTable<Pictures>('mission/arms/catalog').catch(() => {
    pictures = undefined;
    return null;
  }));
}

/** Only decode the two issued frames. No external URL or inspector HTML. */
async function gun(book: Pictures, maker: Foundry, variant: number) {
  const model = book.founders[maker]?.arms[variant >> 1];
  if (!model) return null;
  const mag = variant > 7 && variant & 1 && book.fits?.[model + '/001'];
  const png = mag || book.fits?.[model + '/000'];
  const data = png || book.icons[model]?.[0];
  if (!data) return null;
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  let sheet = await createImageBitmap(new Blob([bytes], { type: png ? 'image/png' : 'image/webp' }));
  try {
    sheet = enamelPicture(sheet);
    return cut(sheet, 0, 0, sheet.width, sheet.height);
  } finally {
    sheet.close();
  }
}

export async function courtSamples(timeMs: number, pledge: Foundry | null = null) {
  const tailored = marketStock('convenience', timeMs);
  const patch = tailored.items.find((item) => item.kind === 'glyph');
  const uniform = tailored.items.find((item) => item.kind === 'outfit');
  const [marks, icons, book] = await Promise.all([
    artPicture('pause/glyphs').catch(() => null),
    artPicture('mission/items/icons').catch(() => null),
    pledge ? catalog() : null,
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
    const hardware = marketStock('black', timeMs, { pledge }).items;
    const rack: RackLot[] = await Promise.all(
      hardware.map(async (item) => {
        const picture =
          item.kind === 'weapon' && book
            ? await gun(book, item.id, item.variant).catch(() => null)
            : item.kind === 'part' || item.kind === 'skin'
              ? icon(item.id, 'tier' in item ? item.tier : 0)
              : null;
        return { item, picture };
      }),
    );
    const materials: RackLot[] = marketStock('tailor', timeMs).items.flatMap((item) =>
      item.kind === 'material' ? [{ item, picture: icon(item.id, 0) }] : [],
    );
    return {
      glyph,
      rack,
      materials,
      pledge,
      uniform: uniform?.name ?? '',
      outfitId: uniform?.kind === 'outfit' ? uniform.id : undefined,
      emblem: patch?.name ?? '',
      resetsAt: tailored.resetsAt!,
    };
  } finally {
    marks?.close();
    icons?.close();
  }
}

type Body = (look: HomeFrame['look'], age: number, pose: string) => OffscreenCanvas;
type Samples = Awaited<ReturnType<typeof courtSamples>>;

function missing(samples: Samples) {
  return (
    Number(!samples.glyph) +
    samples.rack.filter((lot) => !lot.picture).length +
    samples.materials.filter((lot) => !lot.picture).length
  );
}

/** The shop clock may cross midnight either way when the accounts reply. Keep
 * stale asynchronous loads from painting a previous visitor's pledge or outfit. */
export class CourtRack {
  private samples: Samples;
  private readonly exhibit: (art: CounterArt) => void;
  private readonly body: Body;
  private ahead = 0;
  private ticket = 0;
  private pending: { pledge: Foundry | null; resetsAt: number } | null = null;
  private failed: { pledge: Foundry | null; resetsAt: number } | null = null;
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
  follow(look: HomeFrame['look'], foundry?: Foundry | null, signal?: MarketSignal) {
    if (signal && Number.isFinite(signal.ahead)) this.ahead = signal.ahead;
    const device = Date.now();
    const now = Math.max(0, device + this.ahead);
    const pledge = foundry ?? null;
    const resetsAt = (Math.floor(now / marketDay) + 1) * marketDay;
    const { samples, worn } = this;
    this.changed = false;
    if (this.pending && (this.pending.pledge !== pledge || this.pending.resetsAt !== resetsAt)) {
      this.ticket++;
      this.pending = null;
      this.dirty = true;
    }
    const changed = resetsAt !== samples.resetsAt || pledge !== samples.pledge;
    if (this.failed && (this.failed.pledge !== pledge || this.failed.resetsAt !== resetsAt)) {
      this.failed = null;
      this.dirty = true;
      this.retry = missing(samples) ? device + retryMs : Infinity;
    }
    if (this.failed && device < this.retry && changed) return now;
    if (!this.pending && (changed || device >= this.retry)) {
      const ticket = ++this.ticket;
      this.pending = { pledge, resetsAt };
      if (changed) {
        this.changed = true;
        // Clear the previous gun display and garment while new decals load.
        this.exhibit({ uniform: '', emblem: '', glyph: null, outfit: null, rack: [] });
      }
      void courtSamples(now, pledge).then(
        (fresh) => {
          if (ticket !== this.ticket) return;
          this.pending = null;
          this.failed = null;
          // A retry can lose a different sheet. Retain every good crop
          // from this exact shipment, without re-uploading unchanged art.
          if (!changed) {
            fresh.glyph ??= samples.glyph;
            for (const key of ['rack', 'materials'] as const)
              for (const [i, lot] of fresh[key].entries()) lot.picture ??= samples[key][i]!.picture;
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

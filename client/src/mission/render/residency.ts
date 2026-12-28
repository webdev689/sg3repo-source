import type { Picture } from './g.ts';
import type { Piece } from './pieces.ts';

// Evict only entries that were absent from this submitted frame. A working set
// larger than the target remains complete. Dynamic buffers and textures have their own lifetime.
type Resident = { touched: number; batch: { buffer: { size: number; destroy(): void } | null } };
export function trimGround(cache: Map<string, Resident>, frame: number, bytes: number, total?: number) {
  let held = total ?? 0;
  if (total === undefined) for (const { batch } of cache.values()) held += batch.buffer?.size ?? 0;
  if (held <= bytes) return held;
  const cold = [...cache.entries()].filter(([, e]) => e.touched < frame).sort((a, b) => a[1].touched - b[1].touched);
  for (const [key, { batch }] of cold) {
    // Try for some headroom among cold entries. Keep the last two frames when they fit.
    if (held <= bytes && (held <= bytes * 0.88 || cache.get(key)!.touched >= frame - 2)) break;
    held -= batch.buffer?.size ?? 0;
    batch.buffer?.destroy();
    cache.delete(key);
  }
  return held;
}

/** A picture's texture, and the bind group the shader reads it through. */
export interface Shown {
  readonly texture: GPUTexture;
  readonly group: GPUBindGroup;
}

/** How many frames a picture's texture is kept undrawn: ten seconds at 60 a second. */
export const UNDRAWN_MOST = 600;

type HeldPicture = Shown & { drawn: number };

// A gate can release while a teammate waits beside it. Spread the nearby unseen
// chamber's first texture uploads across the approach without submitting a draw.
export function warmGallery(
  pieces: readonly Piece[],
  textures: ReadonlyMap<Picture, HeldPicture>,
  frame: number,
  upload: (picture: Picture) => void,
) {
  let budget = 2;
  for (const piece of pieces)
    for (const { tex } of piece.specs) {
      if (!tex) continue;
      const ready = textures.get(tex);
      if (ready) ready.drawn = frame;
      else {
        upload(tex);
        if (!--budget) return;
      }
    }
}

export function prunePictures<T extends HeldPicture>(textures: Map<Picture, T>, oldest: number) {
  for (const [picture, { texture, drawn }] of textures) {
    if (drawn >= oldest) continue;
    texture.destroy();
    textures.delete(picture);
  }
}

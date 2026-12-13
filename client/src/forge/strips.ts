// The forge's strips as textures, fetched as a figure first needs them: a layer's colour strip with its depth strip
// laid under it in one texture, so a card binds one texture a layer. The browser decodes each picture as it is, its
// colours and its alpha untouched, because the depth's bytes are numbers, not colours.
import { TEXTURE_USAGE } from '../gpu/usage.ts';
import { stripPath } from './looks.ts';

/** A layer's strips on the GPU: the texture, and the colour strip's height, under which its depth strip starts. */
export interface StripTexture {
  readonly texture: GPUTexture;
  readonly height: number;
}

/** How many bytes of strips are kept before the ones not drawn lately are let go. */
const MOST_BYTES = 512 * 1024 * 1024;

/** A picture's bytes as the GPU takes them, never coloured or blended on the way. */
const AS_IS: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };

interface Kept {
  strip: StripTexture | null;
  bytes: number;
  used: number;
}

/** The strips of one folder of the forge's renders, served under `root` (ending in a slash). */
export class StripStore {
  private readonly device: GPUDevice;
  private readonly root: string;
  private readonly fetched: (path: string) => Promise<Response>;
  private readonly kept = new Map<string, Kept>();
  private readonly loading = new Set<string>();
  private frame = 0;
  private bytes = 0;

  constructor(device: GPUDevice, root: string, fetched: (path: string) => Promise<Response> = (path) => fetch(path)) {
    [this.device, this.root, this.fetched] = [device, root, fetched];
  }

  /** A new frame: what is drawn from now on counts as drawn lately. */
  nextFrame(): void {
    this.frame++;
  }

  /** The strips of `layer` in `move` on `body`: undefined while they load, null where the forge has none. */
  strip(body: string, layer: string, move: string): StripTexture | null | undefined {
    const key = stripPath(body, layer, move);
    const kept = this.kept.get(key);
    if (kept) {
      kept.used = this.frame;
      return kept.strip;
    }
    if (!this.loading.has(key)) {
      this.loading.add(key);
      void this.load(key, body, layer, move).finally(() => this.loading.delete(key));
    }
    return undefined;
  }

  private async load(key: string, body: string, layer: string, move: string): Promise<void> {
    const strip = await this.fetchStrip(body, layer, move).catch((error: unknown) => {
      console.warn(`The strips of ${key} did not load:`, error);
      return null;
    });
    const bytes = strip ? strip.texture.width * strip.texture.height * 4 : 0;
    this.kept.set(key, { strip, bytes, used: this.frame });
    this.bytes += bytes;
    this.letGo();
  }

  private async fetchStrip(body: string, layer: string, move: string): Promise<StripTexture | null> {
    const pictures = await Promise.all(
      [false, true].map(async (depth) => {
        const response = await this.fetched(`${this.root}${stripPath(body, layer, move, depth)}`);
        return response.ok ? createImageBitmap(await response.blob(), AS_IS) : null;
      }),
    );
    const [colour, depth] = pictures;
    if (!colour || !depth) return null;
    if (colour.width !== depth.width || colour.height !== depth.height)
      throw new Error(`its colour is ${colour.width}x${colour.height}, its depth ${depth.width}x${depth.height}`);
    const texture = this.device.createTexture({
      size: [colour.width, colour.height * 2],
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
    const queue = this.device.queue;
    queue.copyExternalImageToTexture({ source: colour }, { texture }, [colour.width, colour.height]);
    queue.copyExternalImageToTexture({ source: depth }, { texture, origin: [0, colour.height] }, [
      depth.width,
      depth.height,
    ]);
    // A closed picture's size reads 0, so the height is taken first.
    const height = colour.height;
    colour.close();
    depth.close();
    return { texture, height };
  }

  /** Lets go of the strips drawn longest ago while more are kept than the budget allows; never one drawn this frame,
   *  which a card may still be bound to. */
  private letGo(): void {
    if (this.bytes <= MOST_BYTES) return;
    const oldest = [...this.kept].filter(([, kept]) => kept.strip && kept.used < this.frame);
    oldest.sort(([, first], [, second]) => first.used - second.used);
    for (const [key, kept] of oldest) {
      if (this.bytes <= MOST_BYTES) return;
      kept.strip?.texture.destroy();
      this.bytes -= kept.bytes;
      this.kept.delete(key);
    }
  }
}

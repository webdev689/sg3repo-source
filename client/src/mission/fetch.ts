// The mission's modules carried their atlases and tables inside their scripts; the port fetches each from the art, by
// its name in `platform/art.ts`, as the drawing wants it.
import type { ArtName } from '../platform/art.ts';
import { fetchArt } from '../platform/fetchArt.ts';

/** How long art that failed to load waits before a draw that still needs it asks again, milliseconds. */
export const retryMs = 5000;

/** The file `name` of the art, its bytes. */
export async function artBytes(name: ArtName): Promise<ArrayBuffer> {
  return (await fetchArt(name)).arrayBuffer();
}

/** The packed file `name` of the art, its bytes unpacked. */
export async function inflated(name: ArtName, packing: CompressionFormat = 'deflate'): Promise<ArrayBuffer> {
  const stream = new Blob([await artBytes(name)]).stream();
  return new Response(stream.pipeThrough(new DecompressionStream(packing))).arrayBuffer();
}

/** The table `name` of the art, parsed. */
export async function artTable<T>(name: ArtName): Promise<T> {
  return (await (await fetchArt(name)).json()) as T;
}

/** The picture `name` of the art, decoded. */
export async function artPicture(name: ArtName): Promise<ImageBitmap> {
  return createImageBitmap(await (await fetchArt(name)).blob());
}

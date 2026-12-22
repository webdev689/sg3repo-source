// The chart and the bridge belong to the same device. Keep the world atlas there
// for the whole voyage, even when the player closes and reopens the command table.
import { artAt, type ArtName } from '../platform/art.ts';
import { mipmapper } from './mipmaps.ts';
import { TEXTURE_USAGE } from './usage.ts';

/** `image` as a texture of `copies` levels, its colour premultiplied, each copy half the size of the one above it. */
export async function upload(device: GPUDevice, image: ImageBitmap, copies = 1) {
  const texture = device.createTexture({
    size: [image.width, image.height],
    mipLevelCount: copies,
    format: 'rgba8unorm',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
  });
  device.queue.copyExternalImageToTexture({ source: image }, { texture, premultipliedAlpha: true }, [
    image.width,
    image.height,
  ]);
  if (copies === 1) return texture;
  const encoder = device.createCommandEncoder();
  (await mipmapper(device, 'rgba8unorm'))(encoder, texture);
  device.queue.submit([encoder.finish()]);
  return texture;
}

export async function fetchPart(name: ArtName) {
  const response = await fetch(artAt(name));
  if (!response.ok) throw new Error('Could not restore ' + name + ' (' + response.status + ')');
  return response;
}

export async function atlas(device: GPUDevice, name: ArtName, copies: number) {
  const bitmap = await createImageBitmap(await (await fetchPart(name)).blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  try {
    return await upload(device, bitmap, copies);
  } finally {
    bitmap.close();
  }
}

const maps = new WeakMap<GPUDevice, Promise<GPUTexture>>();

export function worldAtlas(device: GPUDevice) {
  let worlds = maps.get(device);
  if (!worlds) {
    // The window's ground reads the first three smaller copies: a map's pixels stay its own that far down.
    worlds = atlas(device, 'mission/keel/worlds', 4).catch((error: unknown) => {
      maps.delete(device);
      throw error;
    });
    maps.set(device, worlds);
  }
  return worlds;
}

// A screen is published only after the first complete draw. Until then the bridge
// reads its original static map, including during loading, failure or device loss.
export const chartGlass = new WeakMap<GPUDevice, GPUTexture>();

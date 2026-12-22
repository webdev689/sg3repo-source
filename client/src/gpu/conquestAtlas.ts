// The chart and the bridge belong to the same device. Keep the world atlas there
// for the whole voyage, even when the player closes and reopens the command table.
import { artAt, type ArtName } from '../platform/art.ts';
import { TEXTURE_USAGE } from './usage.ts';

export function upload(device: GPUDevice, image: ImageBitmap) {
  const texture = device.createTexture({
    size: [image.width, image.height],
    format: 'rgba8unorm',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
  });
  device.queue.copyExternalImageToTexture({ source: image }, { texture, premultipliedAlpha: false }, [
    image.width,
    image.height,
  ]);
  return texture;
}

export async function fetchPart(name: ArtName) {
  const response = await fetch(artAt(name));
  if (!response.ok) throw new Error('Could not restore ' + name + ' (' + response.status + ')');
  return response;
}

export async function atlas(device: GPUDevice, name: ArtName) {
  const bitmap = await createImageBitmap(await (await fetchPart(name)).blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  try {
    return upload(device, bitmap).createView();
  } finally {
    bitmap.close();
  }
}

const maps = new WeakMap<GPUDevice, Promise<GPUTextureView>>();

export function worldAtlas(device: GPUDevice) {
  let worlds = maps.get(device);
  if (!worlds) {
    worlds = atlas(device, 'mission/keel/worlds').catch((error: unknown) => {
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

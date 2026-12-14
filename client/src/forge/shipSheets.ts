// The ships' sheets on the GPU: every page of colour in one layered texture and every page of depth in another, each
// page a layer, so one sprite pass draws any frame of any ship or effect. The forge packs them few (two pages hold
// every view of the Vesper), so they load once, whole. The browser decodes each picture as it is, its colours and
// its alpha untouched, because the depth's bytes are numbers, not colours.
import { TEXTURE_USAGE } from '../gpu/usage.ts';
import type { ShipsIndex } from './ships.ts';

/** The sheets as textures: the colour pages and the depth pages, a layer a page. */
export interface ShipSheets {
  readonly colour: GPUTexture;
  readonly depth: GPUTexture;
}

const AS_IS: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };

/** Loads every page of `index` served under `root` (ending in a slash); throws, naming the page, where one fails. */
export async function loadSheets(device: GPUDevice, root: string, index: ShipsIndex): Promise<ShipSheets> {
  const picture = async (name: string) => {
    const response = await fetch(`${root}${name}`);
    if (!response.ok) throw new Error(`the sheet ${name} did not load: ${response.status}`);
    return createImageBitmap(await response.blob(), AS_IS);
  };
  const pages = await Promise.all(index.pages.map((page) => Promise.all([picture(page.colour), picture(page.depth)])));
  const width = Math.max(1, ...pages.map(([colour]) => colour.width));
  const height = Math.max(1, ...pages.map(([colour]) => colour.height));
  const layered = () =>
    device.createTexture({
      size: [width, height, Math.max(1, pages.length)],
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
  const sheets = { colour: layered(), depth: layered() };
  pages.forEach(([colour, depth], layer) => {
    for (const [source, texture] of [
      [colour, sheets.colour],
      [depth, sheets.depth],
    ] as const) {
      device.queue.copyExternalImageToTexture({ source }, { texture, origin: [0, 0, layer] }, [
        source.width,
        source.height,
      ]);
      source.close();
    }
  });
  return sheets;
}

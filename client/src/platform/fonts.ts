// The Hollow Orbit's three faces, from the art: DM Mono, Barlow Condensed and Space Grotesk, under the names its
// style and its 2D layer ask for. The page's menus and the game's thread each load them into their own fonts.
import { artAt } from './art.ts';
import { fetchArt } from './fetchArt.ts';

// Menu CSS and canvas text share the same fallback metrics while a face is loading.
export const fontFamily = {
  Barlow: 'Barlow, sans-serif',
  Space: 'Space, sans-serif',
  DM: 'DM, monospace',
} as const;
export type Face = keyof typeof fontFamily;

const FILES = ['fonts/dm-mono', 'fonts/barlow', 'fonts/space-grotesk'] as const;

/** The three faces from their `sources`, by the names the style gives them, declared as it declares them: with no
 *  weight or style of their own. Not yet loaded. */
const made = ([mono, condensed, grotesk]: (string | ArrayBuffer)[]) => [
  new FontFace('DM', mono!),
  new FontFace('Barlow', condensed!),
  new FontFace('Space', grotesk!),
];

/** The three faces, which the browser fetches as they are loaded. */
export const faces = (): FontFace[] => made(FILES.map((name) => `url(${artAt(name)}) format("woff2")`));

/** The same three, loaded, for the game's thread, which draws no word without them. */
export async function loadedFaces(): Promise<FontFace[]> {
  const files = await Promise.all(FILES.map(async (name) => (await fetchArt(name)).arrayBuffer()));
  return Promise.all(made(files).map((face) => face.load()));
}

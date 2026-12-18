// The Hollow Orbit's three faces, from the art: DM Mono, Barlow Condensed and Space Grotesk, under the names its
// style and its 2D layer ask for. The page's menus and the game's thread each load them into their own fonts.
import { artAt } from './art.ts';

/** The three faces, by the names the style gives them, declared as it declares them: with no weight or style of
 *  their own. Not yet loaded. */
export function faces(): FontFace[] {
  return [
    new FontFace('DM', `url(${artAt('fonts/dm-mono')}) format("woff2")`),
    new FontFace('Barlow', `url(${artAt('fonts/barlow')}) format("woff2")`),
    new FontFace('Space', `url(${artAt('fonts/space-grotesk')}) format("woff2")`),
  ];
}

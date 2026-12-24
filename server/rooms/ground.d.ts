// The one part of the client the rooms run: what makes a mission's ground, and where there is any (`missionAt.ts`),
// which must come out in the room as it does in the pages. `package.json` maps `#ground` to it, and to these types for
// the compiler, as the client's own files are typed for a browser.
import type { MakeGround } from '../../shared/rooms/rally.ts';
export const makeGround: MakeGround;
/** Whether the galaxy map has a landing site by this name. */
export const isPlace: (at: string) => boolean;
/** The names a landing site is shown by. */
export const siteAt: (at: string) => { readonly world: string; readonly site: string };

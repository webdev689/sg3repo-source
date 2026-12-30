import { defaults, options } from '../../../shared/crew/look.ts';
import type { Body } from './arrivalShots.ts';
import type { HomeFrame } from './homeInput.ts';

/** The Commander rig reuses one canvas. Snapshot the same garments in either
 * location, once per visit, including those the next UTC rotation can offer. */
export function relayOutfits(body: Body, look: HomeFrame['look']) {
  return options.outfit.map((_name, outfit) => {
    const actor = body({ ...defaults, ...look, outfit }, 0, 'idle');
    return actor.getContext('2d')!.getImageData(0, 0, actor.width, actor.height);
  });
}

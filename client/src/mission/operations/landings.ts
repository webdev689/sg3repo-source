// Where on a planet a mission goes down. The galaxy map names every place there is to land (`cairn/stone-choir`), and a
// place is always the same ground: its name stands for one seed and one landform.
import { landingSeed } from '../../../../shared/rooms/missionSeed.ts';
import { hasGround } from '../../../../shared/war/galaxy.ts';
import type { Shape } from './geography.ts';
import { provinces, type Province, type Terrain } from './provinces.ts';

/** The landforms a terrain's planets are made of. */
const landforms: Record<Terrain, readonly Shape[]> = {
  spore: ['Timberline', 'Rift canyon', 'Switchbacks'],
  frost: ['Switchbacks', 'Rift canyon', 'Sea cliffs', 'Timberline'],
  cinder: ['Lava branches', 'Impact basin', 'Rift canyon'],
  ocean: ['Archipelago', 'Sea cliffs', 'Timberline'],
  desert: ['Impact basin', 'Rift canyon', 'Switchbacks'],
  crystal: ['Fallen city', 'Rift canyon', 'Impact basin'],
  storm: ['Sea cliffs', 'Switchbacks', 'Rift canyon'],
};
export interface Landing {
  province: Province;
  seed: number;
  /** The land around a mission in the open. A place to hold always has a walled city's. */
  shape: Shape;
}

/** The land of the map's place `at`, where the map has it and its planet has ground. */
export function landing(at: string): Landing | undefined {
  const province = hasGround(at) && provinces.find(({ id }) => at.startsWith(`${id}/`));
  if (!province) return undefined;
  const seed = landingSeed(at);
  // The last bits of the mark change with every letter, so the landform takes the first ones.
  const shapes = landforms[province.terrain];
  return { province, seed, shape: shapes[(seed >>> 23) % shapes.length]! };
}

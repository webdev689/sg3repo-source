// Where on a planet a mission goes down. The galaxy map names every place there is to land (`cairn/stone-choir`), and a
// place is always the same ground: its name stands for one seed and one landform.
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

/** The map's place `at` by its names, which it is made of. */
export function siteAt(at: string) {
  const [world = '', site = ''] = at
    .split('/')
    .map((name) =>
      name.replace(/(^|-)([a-z])/g, (_all, gap: string, first: string) => (gap && ' ') + first.toUpperCase()),
    );
  return { at, world, site };
}

/** The land of the map's place `at`, where the map has it and its planet has ground. */
export function landing(at: string): Landing | undefined {
  const province = hasGround(at) && provinces.find(({ id }) => at.startsWith(`${id}/`));
  if (!province) return undefined;
  let mark = 0x811c9dc5;
  for (const letter of at) mark = Math.imul(mark ^ letter.charCodeAt(0), 0x01000193);
  // The last bits of the mark change with every letter, so the landform takes the first ones.
  const shapes = landforms[province.terrain];
  return { province, seed: mark >>> 1, shape: shapes[(mark >>> 24) % shapes.length]! };
}

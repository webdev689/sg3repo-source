import { withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { siteKit } from './siteKit.ts';
import { colony } from './colony.ts';
import { ramparts } from './ramparts.ts';
import { drawShutter } from './shutter.ts';
import { district, hamlet } from './hamlets.ts';
import { mine, platform, substation } from './industry.ts';
import { convoy, wreck } from './salvage.ts';
import { checkpoint, evacuation } from './relief.ts';

export type LandmarkKind =
  'village' | 'wreck' | 'checkpoint' | 'mine' | 'convoy' | 'power' | 'overrun' | 'evac' | 'city' | 'platform';

/** Landmark coordinates stay fixed across mission choices. Reserve a 40 m radius on
 * land, 74 m in the collapsed district. Offshore, put y on the platform deck. */
export function drawLandmark(
  g: G,
  kind: LandmarkKind,
  x: number,
  y: number,
  z: number,
  angle: number,
  seed: number,
  world: string,
  interiorOnly = false,
) {
  const kit = colony(siteKit(g, x, y, z, angle, seed), world);
  withFieldSeed(seed ^ 0xb27441, () => {
    switch (kind) {
      case 'village':
        return hamlet(kit, false);
      case 'overrun':
        return hamlet(kit, true);
      case 'city':
        district(kit);
        if (!interiorOnly) {
          ramparts(colony(siteKit(g, x, y, z, angle, seed), world));
          drawShutter(kit, 4);
        }
        return;
      case 'power':
        return substation(kit);
      case 'platform':
        return platform(kit);
      case 'mine':
        return mine(kit);
      case 'convoy':
        return convoy(kit);
      case 'wreck':
        return wreck(kit);
      case 'checkpoint':
        return checkpoint(kit);
      case 'evac':
        return evacuation(kit);
    }
  });
}

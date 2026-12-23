import { withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { siteKit } from './siteKit.ts';
import { planYard, type YardKind } from './townPlan.ts';
import { colony } from './colony.ts';
import { drawTown, township } from './hamlets.ts';
import { mine, platform, substation } from './industry.ts';
import { convoy, wreck } from './salvage.ts';
import { checkpoint, evacuation } from './relief.ts';
import type { Terrain } from './provinces.ts';

export type LandmarkKind =
  'village' | 'wreck' | 'checkpoint' | 'mine' | 'convoy' | 'power' | 'overrun' | 'evac' | 'city' | 'platform';

/** Landmark coordinates stay fixed across mission choices. Everything keeps inside `radius`, 40 m where it is not
 *  given. Offshore, put y on the platform deck. */
export function drawLandmark(
  g: G,
  kind: LandmarkKind,
  x: number,
  y: number,
  z: number,
  angle: number,
  seed: number,
  terrain: Terrain,
  radius = 40,
  far = false,
) {
  const kit = colony(siteKit(g, x, y, z, angle, seed), terrain);
  withFieldSeed(seed ^ 0xb27441, () => {
    switch (kind) {
      case 'village':
        return township(kit, false, radius, far);
      case 'overrun':
        return township(kit, true, radius, far);
      case 'city':
        return; // `cityScene.ts` draws a city street by street.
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

/** One of the yards along a city's gate roads. */
export function drawYardAt(
  g: G,
  h: { x: number; y: number; z: number; angle: number; seed: number; radius: number; kind: YardKind },
  terrain: Terrain,
  far: boolean,
) {
  const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain);
  withFieldSeed(h.seed ^ 0xb27441, () => drawTown(kit, planYard(h.kind, h.seed, h.radius), false, far));
}

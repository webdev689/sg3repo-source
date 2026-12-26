import { withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { siteKit } from './siteKit.ts';
import type { Damage } from './cityScene.ts';
import { planTown, planYard, type YardKind } from './townPlan.ts';
import { colony } from './colony.ts';
import { drawTown, lotFalling, township, type LotStage } from './hamlets.ts';
import { mine, platform, substation } from './industry.ts';
import { convoy, wreck } from './salvage.ts';
import { checkpoint, evacuation } from './relief.ts';
import type { XZ } from './land.ts';
import type { Terrain } from './provinces.ts';

export type LandmarkKind =
  'village' | 'wreck' | 'checkpoint' | 'mine' | 'convoy' | 'power' | 'overrun' | 'evac' | 'city' | 'platform';

type Place = Readonly<Record<'x' | 'y' | 'z' | 'angle' | 'seed' | 'radius', number>>;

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
  down?: LotStage,
  eye: XZ = { x, z },
) {
  const kit = colony(siteKit(g, x, y, z, angle, seed), terrain);
  withFieldSeed(seed ^ 0xb27441, () => {
    switch (kind) {
      case 'village':
        return township(kit, false, radius, far, down, eye);
      case 'overrun':
        return township(kit, true, radius, far, down, eye);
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
  h: Place & { kind: YardKind },
  terrain: Terrain,
  far: boolean,
  down?: LotStage,
  eye: XZ = h,
) {
  const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain);
  withFieldSeed(h.seed ^ 0xb27441, () => drawTown(kit, planYard(h.kind, h.seed, h.radius), false, far, down, eye));
}

/** The lots of the town or yard at `h`, named `name`, that are on their way down at `time`. */
export function drawFalls(
  g: G,
  h: Place & { kind: LandmarkKind | YardKind },
  name: string,
  terrain: Terrain,
  { down }: Pick<Damage, 'down'>,
  time: number,
) {
  for (const [of, { stage, was, at }] of down) {
    const age = time - at;
    if (age > 4 || !of.startsWith(name)) continue;
    const { kind, radius, seed } = h,
      town = kind === 'village' || kind === 'overrun' ? planTown(seed, radius, kind === 'overrun') : null,
      { lots } = town ?? planYard(kind as YardKind, seed, radius);
    const lot = lots[Number(of.slice(name.length))]!;
    if (lot.kind === 'truck') continue;
    const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, seed), terrain);
    withFieldSeed(seed ^ 0xb27441, () => lotFalling(kit, lot, stage, was, age));
  }
}

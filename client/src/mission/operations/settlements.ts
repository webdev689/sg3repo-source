import { withFieldSeed } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import { bulk } from './breakable.ts';
import { siteFrame, siteKit } from './siteKit.ts';
import type { Damage } from './cityScene.ts';
import type { Cleared } from './clearance.ts';
import { planOf, type YardKind } from './townPlan.ts';
import { colony } from './colony.ts';
import { drawTown, lotFalling, township, townRooms, type LotStage } from './hamlets.ts';
import { mine, platform, substation } from './industry.ts';
import { convoy, wreck } from './salvage.ts';
import { checkpoint, evacuation } from './relief.ts';
import type { Inside } from './roomArt.ts';
import type { Terrain } from './provinces.ts';

export type LandmarkKind =
  'village' | 'wreck' | 'checkpoint' | 'mine' | 'convoy' | 'power' | 'overrun' | 'evac' | 'city' | 'platform';

type Place = Readonly<Record<'x' | 'y' | 'z' | 'angle' | 'seed' | 'radius', number>>;

/** Landmark coordinates stay fixed across mission choices. Everything keeps inside its radius. Offshore, put y on the
 *  platform deck. */
export function drawLandmark(
  g: G,
  h: Place & { readonly kind: LandmarkKind },
  terrain: Terrain,
  far = false,
  down?: LotStage,
  inside: Inside = 'plain',
  cleared?: Cleared,
) {
  const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain, cleared);
  withFieldSeed(h.seed ^ 0xb27441, () => {
    switch (h.kind) {
      case 'village':
      case 'overrun':
        return township(kit, planOf(h), h.kind === 'overrun', h.radius, far, down, inside);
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
  inside: Inside = 'plain',
) {
  const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain);
  withFieldSeed(h.seed ^ 0xb27441, () => drawTown(kit, planOf(h), false, far, down, inside));
}

/** The rooms of the town or yard at `h` by themselves, as much of each as `inside` says. */
export function drawRoomsAt(
  g: G,
  h: Place & { readonly kind: LandmarkKind | YardKind },
  terrain: Terrain,
  down: LotStage,
  inside: (lot: number) => Inside,
) {
  const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain);
  withFieldSeed(h.seed ^ 0xb27441, () => townRooms(kit, planOf(h), down, inside));
}

/** How far the eye is outside the walls of each lot of the town or yard at `h`. */
export function lotGaps(
  h: Place & { readonly kind: LandmarkKind | YardKind },
  eye: Readonly<Record<'x' | 'y' | 'z', number>>,
) {
  const { p } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
  return planOf(h).lots.map(({ x, z, spin, kind, rise = 0 }) => {
    const [c, s] = [Math.cos(spin), Math.sin(spin)],
      [u, , v] = p(x, 0, z),
      off = ([a, , b]: Point) => Math.abs((eye.x - u) * (a - u) + (eye.z - v) * (b - v)),
      [w, d, tall] = bulk(kind);
    return Math.max(off(p(x + c, 0, z + s)) - w / 2, off(p(x - s, 0, z + c)) - d / 2, eye.y - h.y - rise - tall);
  });
}

/** The lots of the town or yard at `h`, named `name`, that are on their way down at `time`, each with as much of its
 *  rooms as `inside` says. */
export function drawFalls(
  g: G,
  h: Place & { readonly kind: LandmarkKind | YardKind },
  name: string,
  terrain: Terrain,
  { down }: Pick<Damage, 'down'>,
  time: number,
  inside: (lot: number) => Inside = () => 'none',
  cleared?: Cleared,
) {
  for (const [of, { stage, was, at }] of down) {
    const age = time - at;
    if (age > 4 || !of.startsWith(name)) continue;
    const i = Number(of.slice(name.length)),
      lot = planOf(h).lots[i]!;
    if (lot.kind === 'truck') continue;
    const kit = colony(siteKit(g, h.x, h.y, h.z, h.angle, h.seed), terrain, cleared);
    withFieldSeed(h.seed ^ 0xb27441, () => lotFalling(kit, lot, stage, was, age, inside(i)));
  }
}

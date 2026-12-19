// RAUM • Peat basin, lee of the breached frigate. SI units. All ship assets authored in world space except Fletcher,
// whose local nose faces +Z. The cached basin surrounds a separate deformable relay apron.
import type { G, Picture } from '../render/g.ts';
import { artAt, type ArtName } from '../../platform/art.ts';
import { craterRevision, excavate, fieldLights, perimeter, relayTrail, type Crater } from './apron.ts';
import { firefight } from './fronts.ts';
import { peat } from './paint.ts';
import { conflict } from './conflict.ts';
import { district, viaduct } from './district.ts';
import { drift, gust } from './drift.ts';
import { height } from './ground.ts';
import { infection } from './infection.ts';
import { beached } from './beached.ts';
import { wreckage } from './wreckage.ts';
import { floor, flora, panthers, reseed, rgba, species } from './kit.ts';
import { scars } from './scars.ts';
import { fletcher, impactTrack } from './strike.ts';
import { surface } from './surface.ts';
import { survey } from './survey.ts';
import { grit, terrain } from './terrain.ts';
import { trench } from './trench.ts';
import { weather } from './weather.ts';

// The page's Image is not in a worker: the atlas is fetched and decoded to a bitmap, then cut as the reference cuts it.
async function atlas(
  png: ArtName,
  cells: readonly (readonly [number, number, number, number])[],
  out: Picture[],
): Promise<void> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(await (await fetch(artAt(png))).blob());
  } catch {
    throw new Error('Raum atlas could not be decoded');
  }
  for (const [x, y, w, h] of cells) {
    const c = rgba(w, h);
    c.getContext('2d')!.drawImage(img, x, y, w, h, 0, 0, w, h);
    out.push(c);
  }
  img.close();
}
const infantry: Picture[] = [];
const ready = Promise.all([
  atlas('mission/field/fireteams', [[0, 0, 23 * 96, 32 * 80]], infantry),
  atlas(
    'mission/field/herbarium',
    species.map((a) => a.rect),
    flora,
  ),
  atlas(
    'mission/field/convoy',
    Array.from({ length: 24 }, (_, i) => [(i % 8) * 144, floor(i / 8) * 96, 144, 96] as const),
    panthers,
  ),
]);

let soil: Picture | undefined;
function draw(
  g: G,
  t: number,
  strafe = -1,
  craters: readonly Crater[] = [],
  depth: (x: number, z: number) => number = () => 0,
): void {
  g.cache('raum', () => {
    reseed();
    terrain(g);
    beached(g);
    scars(g);
    weather(g);
    district(g);
    infection(g);
    trench(g);
    viaduct(g);
    surface(g);
    perimeter(g);
    soil ??= peat();
    wreckage(g);
  });
  g.cache(
    'raum-soil',
    () => {
      reseed();
      excavate(g, soil!, craters, depth);
      grit(g, depth);
      relayTrail(g, depth);
    },
    craterRevision(craters),
  );
  fieldLights(g, t, depth);
  firefight(g, infantry[0]!, t);
  conflict(g, t);
  drift(g, t);
  gust(g, t, strafe);
  if (strafe >= 0 && strafe <= 6) fletcher(g, strafe);
  if (strafe >= 0) impactTrack(g, strafe);
}

/** Raum, the basin outside the wreck. `draw(g, t, strafe)` draws it at clock `t`, seconds, the cached ground, hull
 *  and city first; `strafe` is the strike's clock, -1 before it and on reset, 0 to 6 through it, 7 to keep its 60
 *  cooled impacts. `survey(t)` is the 18 s reveal's camera; `height(x, z)` the ground's height, metres; `ready`
 *  settles once the flora and convoy atlases are cut, before which nothing of Raum may be drawn. */
export const Raum = { draw, survey, height, ready };

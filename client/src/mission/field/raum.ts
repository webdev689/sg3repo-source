// RAUM • Peat basin, lee of the breached frigate. SI units. All ship assets authored in world space except Fletcher,
// whose local nose faces +Z. The cached basin surrounds a separate deformable relay apron.
import type { G, Picture } from '../render/g.ts';
import { combat, loadCombat } from '../crew/combat.ts';
import type { ArtName } from '../../platform/art.ts';
import { artPicture } from '../fetch.ts';
import { craterRevision, excavate, fieldLights, perimeter, relayTrail, type Crater } from './apron.ts';
import { assault } from './assault.ts';
import { loadMotors, motors } from '../vehicles/motorPool.ts';
import { firefight } from './fronts.ts';
import { peat, plating } from './paint.ts';
import { conflict } from './conflict.ts';
import { district, viaduct } from './district.ts';
import { drift, gust } from './drift.ts';
import { height } from './ground.ts';
import { yardRevision, type Footprints } from './fringes.ts';
import { infection } from './infection.ts';
import { beached } from './beached.ts';
import { wreckage } from './wreckage.ts';
import { floor, flora, panthers, reseed, rgba, species } from './kit.ts';
import { plantSheet } from '../render/foliage.ts';
import { understory } from './understory.ts';
import { scars } from './scars.ts';
import { fletcher, impactTrack, type Track } from './strike.ts';
import { surface } from './surface.ts';
import { survey } from './survey.ts';
import { grit, terrain } from './terrain.ts';
import { trench } from './trench.ts';
import { weather } from './weather.ts';

// The page's Image is not in a worker: the atlas is decoded to a bitmap, then cut as the reference cuts it.
async function atlas(
  png: ArtName,
  cells: readonly (readonly [number, number, number, number])[],
  out: Picture[],
): Promise<void> {
  const img = await artPicture(png);
  for (const [x, y, w, h] of cells) {
    const c = rgba(w, h);
    c.getContext('2d')!.drawImage(img, x, y, w, h, 0, 0, w, h);
    out.push(c);
  }
  img.close();
}
const infantry: Picture[] = [];
const load = () =>
  Promise.all([
    loadCombat(),
    loadMotors(),
    atlas('mission/field/understory', [plantSheet], understory),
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
let loading: ReturnType<typeof load> | undefined;

let soil: Picture | undefined;
function draw(
  g: G,
  t: number,
  strafe = -1,
  craters: readonly Crater[] = [],
  depth: (x: number, z: number) => number = () => 0,
  track: Track = [],
  steady = false,
  counterattack?: number,
  open = -1,
  panels: Footprints = [],
): void {
  g.cache('raum', () => {
    reseed();
    const skin = plating();
    terrain(g);
    beached(g, skin);
    scars(g);
    weather(g);
    district(g);
    infection(g);
    trench(g);
    viaduct(g);
    surface(g);
    soil ??= peat();
    wreckage(g, skin);
  });
  g.cache('raum-fence', () => perimeter(g, open), String(open));
  const revision = craterRevision(craters);
  g.cache(
    'raum-grit',
    () => {
      reseed();
      grit(g, depth, panels);
      relayTrail(g, depth);
    },
    revision + '/' + yardRevision(panels),
  );
  excavate(g, soil!, craters, depth);
  fieldLights(g, t, depth);
  firefight(g, infantry[0]!, t, combat);
  // Only the far, opening survey uses the looping convoy. In play
  // leave the road clear until the real formation enters.
  conflict(g, t, counterattack === undefined);
  if (counterattack !== undefined && counterattack >= 0) assault(g, motors.panther, counterattack, steady, t);
  drift(g, t);
  gust(g, t, strafe, steady);
  if (strafe >= 0 && strafe <= 6) fletcher(g, strafe, track, depth, steady);
  if (strafe >= 7) {
    // The last embers are cold. Reuse the 420 triangles until a new
    // crater changes their grade or a replay leaves a different trail.
    g.cache('raum-strike', () => impactTrack(g, 7, track, depth, craters), revision + '/' + JSON.stringify(track));
  } else if (strafe >= 0) impactTrack(g, strafe, track, depth, craters);
}

/** Raum, the basin outside the wreck. `draw(g, t, strafe)` draws it at clock `t`, seconds, the cached ground, hull
 *  and city first; `strafe` is the strike's clock, -1 before it and on reset, 0 to 6 through it, 7 to keep its 60
 *  cooled impacts; `open` the bay of the north fence that something has gone through. `survey(t)` is the 18 s
 *  reveal's camera; `height(x, z)` the ground's height, metres; `ready` fetches the atlases and v13
 *  vehicle meshes on first asking, and again after a failure; until it settles nothing of Raum may be drawn. */
export const Raum = {
  draw,
  survey,
  height,
  get ready() {
    return (loading ??= load().catch((error: unknown) => {
      loading = undefined;
      throw error;
    }));
  },
  // The wrist uses the same cached terrain painting as the ground mesh.
  get soil() {
    return soil;
  },
};

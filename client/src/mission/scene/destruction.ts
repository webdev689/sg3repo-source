// A panel’s paint, direction and damage are carried into the debris. The room owns impact and
// collateral damage. Only light chips tumble locally and they never affect collision.
import { g, prefs, run } from './frame.ts';
import { bearing, depthOf, scatter, skins } from './fragments.ts';
export { depthOf, debrisAt } from './fragments.ts';

export function craterDepth(x: number, z: number) {
  return depthOf(run.craters, x, z);
}

const ground = (x: number, z: number) => -craterDepth(x, z);

export function drawDestruction(exterior: boolean, t: number) {
  for (const [i, p] of run.cover.entries()) {
    if (p.z < -85 !== exterior || Math.abs(p.z - g.cam.z) > 54) continue;
    const paint = skins[i % 4]!;
    if (p.hp > 0) bearing(g, p, i, paint);
    else {
      const close = Math.abs(g.cam.x - p.x) + Math.abs(g.cam.z - p.z) < 22;
      scatter(g, p, i, paint, prefs.steady ? 8 : Math.max(0, t - p.at), ground, close ? 12 : 5);
    }
  }
}

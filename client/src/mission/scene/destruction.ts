// A panel’s paint, direction and damage are carried into the debris. The room owns impact and
// collateral damage. Only light chips tumble locally and they never affect collision.
import { g, prefs, run } from './frame.ts';
import { bearing, scatter, skins } from './fragments.ts';
import { relief } from './level.ts';
export { depthOf, debrisAt } from './fragments.ts';

/** The length of ground whose standing panels are kept as one, metres: a hit builds only its own stretch again. */
const STRETCH = 9;

export function drawDestruction(exterior: boolean, t: number) {
  const standing = new Map<number, number[]>();
  for (const [i, p] of run.cover.entries()) {
    const at = Math.floor(p.z / STRETCH);
    if (p.z < -85 !== exterior || Math.abs((at + 0.5) * STRETCH - g.cam.z) > 54 + STRETCH / 2) continue;
    if (p.hp > 0) standing.set(at, [...(standing.get(at) ?? []), i]);
    else {
      const paint = skins[i % 4]!;
      const close = Math.abs(g.cam.x - p.x) + Math.abs(g.cam.z - p.z) < 22;
      scatter(g, p, i, paint, prefs.steady ? 8 : Math.max(0, t - p.at), relief, close ? 12 : 5);
    }
  }
  for (const [at, panels] of standing) {
    const marks = panels.map((i) => {
      const { x, z, side, high, hp, scar } = run.cover[i]!;
      return [i, x, z, side, high, hp, hp < 4 && scar];
    });
    const build = () => panels.forEach((i) => bearing(g, run.cover[i]!, i, skins[i % 4]!));
    g.cache('panels/' + at, build, JSON.stringify(marks), 'visible');
  }
}

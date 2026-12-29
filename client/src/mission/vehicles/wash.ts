// The old road breaks over the drainage cut. Survey stakes pick out the dirt ramps and the
// maintenance spurs from which Dorset can intercept. All cross-sections sample the driven bed.
import type { RoadState } from '../../rules/vehicles.ts';
import { abs, max, min, sin, sm, type V } from '../field/kit.ts';
import type { FieldG, Soil } from '../render/g.ts';
import { FINISH } from '../render/geometry.ts';
import { distanceOn, junctions, roadRidge, roadX, roughAt, wetAt } from './road.ts';
import { chance } from './roadLand.ts';

/** Signed offset to the feeder, opening before the car enters and merging into the near lane. */
export function spur(z: number) {
  for (const entry of junctions) {
    const along = distanceOn(z) - abs(entry);
    if (along >= -100 && along <= 80) return Math.sign(entry) * (22 - 17 * sm((along + 16) / 96));
  }
  return 0;
}

/** Keep the entrance to a spur, the ravine and the upper road clear of fixed objects. */
export function clearance(z: number, side: number) {
  const distance = distanceOn(z);
  if (side > 0 && distance >= 720 && distance < 805) return 69;
  if (spur(z) * side > 0 || (distance >= 660 && distance < 850)) return 27;
  if (side > 0 && roadRidge(z) > 0) return 27;
  return roughAt(z) > 0 ? 14 : 10.9;
}

const lamp = (FINISH.light << 24) | 0xffae51;
const foam = (shore: number): Soil => ({ light: [0.31, 0.28, 0.24], sun: 1, slope: -0.5 - 0.35 * shore });
const wash = [foam(1.28), foam(0.61), foam(0.06), foam(0.61), foam(1.28)];

const widthAt = (z: number) => wetAt(z) * (9.3 + 1.2 * sin(z * 0.23) + 0.56 * sin(z * 0.61));

/** Both the wake and the dust trail follow the actual waterline. */
export function waterAt(road: RoadState, x: number, z: number) {
  const width = widthAt(z);
  return width ? wetAt(z) * sm((width - abs(x - roadX(road, z))) / 1.6) : 0;
}

/** Use the same runoff material as the field streams, with a submerged outer row
 *  so the shallow edges move into the gravel without exposing a vertical lip. */
function ford(g: FieldG, at: (u: number, z: number, lift: number) => V, z: number, step: number) {
  const section = (v: number) => {
    const wet = wetAt(v),
      width = widthAt(v);
    const rise = wet * 0.19 - 0.04;
    return [-1, -0.81, 0, 0.81, 1].map((u) => at(u * width, v, abs(u) === 1 ? -0.065 : rise));
  };
  const a = section(z),
    b = section(z - step);
  for (let i = 0; i < 4; i++) {
    const near = wash[i]!,
      far = wash[i + 1]!;
    g.ground(a[i]!, a[i + 1]!, b[i]!, near, far, near);
    g.ground(a[i + 1]!, b[i + 1]!, b[i]!, far, far, near);
  }
}

type Height = (x: number, z: number) => number;

export function crossings(g: FieldG, road: RoadState, z0: number, length: number, step: number, height: Height) {
  const at = (u: number, z: number, lift: number): V => {
    const x = roadX(road, z) + u;
    return [x, height(x, z) + lift, z];
  };
  for (let z = z0; z > z0 - length; z -= step) {
    const end = z - step,
      d = distanceOn(z);
    const path = (a: number, b: number, wide: number, lift: number, ink: number, to = wide) =>
      g.quad(at(a - wide, z, lift), at(a + wide, z, lift), at(b + to, end, lift), at(b - to, end, lift), ink);
    const off = roughAt(z);
    if (off > 0) {
      // Parallel ruts split around the shingle bars. Skip the deeply flooded lengths.
      const cut = (v: number) => 1.4 * sin(v / 19) + 0.41 * sin(v / 6);
      if (wetAt(z) < 0.75)
        for (const s of [-1, 1]) {
          const tread = (v: number) => 0.12 + 0.095 * chance(v, s);
          path(cut(z) + s * 1.14, cut(end) + s * 1.14, tread(z), 0.026, 0x5e4d40, tread(end));
          const worn = (v: number) => 0.16 * sm(0.56 + 0.66 * sin(v / 14) + 0.27 * sin(v / 5 + s));
          if (worn(z) || worn(end)) path(4.1 + s * 1.18, 4.1 + s * 1.18, worn(z), 0.023, 0x675241, worn(end));
        }
      if (wetAt(z) > 0 || wetAt(end) > 0) ford(g, at, z, step);
      if (d % 20 === 0 && wetAt(z) < 0.2) {
        const side = chance(z, 101) > 0.5 ? 1 : -1;
        const [x, y] = at(side * 9.1, z, 0);
        g.box(x, y + 0.48, z, 0.084, 1.17, 0.084, 0x352d27);
        g.box(x, y + 0.97, z, 0.22, 0.17, 0.08, lamp);
      }
    }
    // Taper both ends. Clamp the offset on the two non-grid endpoints at 1762 m.
    const entry = junctions.find((v) => d < abs(v) + 80 && d + step > abs(v) - 100);
    if (entry) {
      const since = d - abs(entry);
      const scale = (v: number) => sm((v + 100) / 24) * sm((80 - v) / 24);
      const l = scale(since),
        r = scale(since + step);
      const s = Math.sign(entry),
        a = spur(z) || s * 22,
        b = spur(end) || s * 5;
      for (const u of [-1.7, 1.7]) path(a + u * l, b + u * r, 1.7 * l, 0.049, off > 0.2 ? 0x785f4a : 0x494540, 1.7 * r);
      for (const u of [-1.1, 1.1])
        path(a + u * l, b + u * r, 0.19 * l, 0.064, off > 0.2 ? 0x594637 : 0x373532, 0.19 * r);
      if (d % 20 === 0 && abs(a) > 9 && l > 0.8) {
        const [x, y] = at(a + s * 4, z, 0);
        g.box(x, y + 0.37, z, 0.14, 0.93, 0.14, 0x524b40);
        g.box(x, y + 0.73, z, 0.15, 0.12, 0.16, lamp);
      }
    }
    const hill = roadRidge(z),
      next = roadRidge(end);
    if (hill > 3 && next > 3) {
      const span = min(4.2, max(2, hill * 0.45));
      for (const s of [-1, 1]) {
        path(hill + s * span * 0.5, next + s * span * 0.5, span * 0.5, 0.036, 0x574f44);
        path(hill + s * 1.5, next + s * 1.5, 0.46, 0.05, 0x3f3c37);
      }
      if (d % 10 === 0 && hill > 9) {
        const [x, y] = at(hill + 4.6, z, 0);
        g.box(x, y + 0.31, z, 0.52, 0.85, 1.7, 0x645d53);
        g.box(x, y + 0.62, z, 0.54, 0.17, 1.6, 0xb07d44);
      }
    }
  }
}

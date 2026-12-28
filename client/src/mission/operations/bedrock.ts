// Coordinates for the large folds and the local drainage divide are independent.
// Neither depends on the survey axes, towns, roads or deployment order.
import { skyline } from './rockRelief.ts';
import { mix, sm } from '../field/kit.ts';
import { windAt } from './front.ts';
import { histories, range } from './geology.ts';
import type { Shape } from './geography.ts';
import { random, type noise } from './land.ts';
import type { Province } from './provinces.ts';

export function outcrop(province: Province, seed: number, shape: Shape, scale: number, n: ReturnType<typeof noise>) {
  const r = random(seed ^ 0x8597237),
    wind = windAt(seed);
  const horizon = skyline(province, 1024 * scale);
  const belt = range(province, seed, n);
  const { span, uplift, rock } = histories[province.id]!;
  const angle = r() * Math.PI * 2,
    co = Math.cos(angle),
    si = Math.sin(angle);
  const centre = r() * 522 - 261,
    head = r() * 476 - 238;
  const side = r() < 0.5 ? 1 : -1;
  const pitch = 0.43 + r() * 0.68,
    shift = 1297 * r(),
    width = 336 + r() * 221;
  const blowouts = Array.from({ length: 1 + Math.floor(4 * r()) }, () => ({
    x: r() * 1630 - 815,
    z: r() * 1630 - 815,
    radius: 62 + 124 * r(),
    rise: 13 + r() * 24,
  }));
  const bay = 128 + r() * 318,
    bed = 0.479 + (r() - 0.5) * 0.077;
  function at(X: number, Z: number) {
    const x = X / scale,
      z = Z / scale;
    const { p, q, a, b, c, kink, grit, wash, floor, hills, crown, bedding, exposed, fine } = belt(x, z);
    const u = x * co + z * si - centre,
      v = z * co - x * si - head;
    const down = v + 94 * (b - 0.5) + 23 * (c - 0.5);
    const east = u + 0.82 * kink + 14 * fine;
    let y;
    switch (shape) {
      case 'Timberline': {
        // Patches of open meadow separated by forested blocks and occasional scarps.
        const grove = sm((n(p + shift, q, 433, 18) + 0.17 * b - 0.41) * 2.68);
        y = 11 + wash * 1.2 + 8 * a + (0.34 + 0.7 * grove) * hills + floor * 0.69;
        break;
      }
      case 'Switchbacks': {
        // An old ice tongue scoured a broad trough. Fine tributaries cut into its lips.
        const ice = Math.abs(east + (n(shift, down, 462, 38) - 0.5) * 358);
        const wall = sm((ice - 65 - 75 * b) / (228 + 150 * a));
        const shoulder = sm((Math.abs(q) - 235 - kink) / 556);
        const rise = 44 + 168 * crown + 38 * bedding;
        y =
          18 +
          8 * a +
          wash +
          floor * 0.88 +
          hills * (0.71 + 0.54 * wall) +
          uplift * (rise * (0.25 + 0.75 * wall) * sm(crown * 1.69) + shoulder * wall * (10 + 53 * exposed));
        break;
      }
      case 'Archipelago': {
        // Drown a warped shelf with two different joint directions. Reef flats can
        // link headlands, while the deepest channels still split the island chain.
        const shelf = n(p * 0.72, q, span * 1.07, 31),
          joints = n(east + shift, down * 0.91, 249, 77);
        const contour = 0.51 * shelf + 0.26 * joints + 0.12 * c + 0.11 * b + 0.043 * fine + 0.09 * crown;
        // The shelf gives way to deeper water offshore. The first metre of
        // subsidence is beyond the corners and the full drainage margin.
        const d = contour - bed - 0.05 * sm((Math.hypot(x, z) - 1540) / 240);
        y =
          -15 +
          23 * sm((d + 0.078) / 0.117) +
          sm((d + 0.012) / 0.18) * (11 + 0.62 * hills + 17 * bedding + 0.64 * floor);
        break;
      }
      case 'Rift canyon': {
        const gorge = east + 338 * (n(shift, down, 384, 347) - 0.5);
        const fork = Math.abs(down + side * 0.72 * gorge + 85 * (b - 0.5));
        const ravine = Math.min(Math.abs(gorge), fork + Math.max(0, -side * gorge) * 0.93 + 12);
        const bench =
          sm((ravine - 27) / (41 + 51 * a)) * (21 + 20 * b) + sm((ravine - 109 + 23 * c) / 58) * (28 + 32 * a);
        const wall = 7 + uplift * bench + 0.57 * hills + floor * 0.91;
        y = mix(-12 + 15 * sm((ravine - 10) / 25), wall, sm((ravine - 23) / 78));
        break;
      }
      case 'Impact basin': {
        const d = Math.hypot(east + floor * 1.7, down * (0.78 + pitch * 0.22)) - width;
        const rim = sm(1 - Math.abs(d) / (d < 0 ? 122 + 115 * a : 252 + 138 * b));
        const breach = sm((n(p, q, 236, 14) + 0.16 * c - 0.23) / 0.4);
        y =
          14 +
          wash +
          (0.18 + 0.64 * sm((d + 174) / 380)) * hills +
          floor * 0.44 +
          rim * (0.08 + 0.92 * breach) * uplift * (57 + 89 * bedding);
        for (const scar of blowouts) {
          const edge = Math.hypot(east - scar.x, down - scar.z) - scar.radius;
          y += scar.rise * sm(1 - Math.abs(edge) / (36 + scar.radius * 0.16)) - 9 * sm(-edge / 47);
        }
        break;
      }
      case 'Sea cliffs': {
        const inlet = n(shift, down, 255, 812);
        const shelf = bay - east + 318 * (inlet - 0.5) + 0.42 * kink + 1.47 * floor;
        const ledge = sm((shelf - 16) / (25 + 55 * c));
        const stacks = sm(-shelf / 65) * sm((n(p * 0.75, q, 113, 633) + 0.1 * c - 0.7) / 0.28);
        y =
          -17 +
          24 * sm((shelf + 32) / 59) +
          uplift * ledge * (18 + 48 * a + 0.43 * floor) +
          sm((shelf - 44) / 292) * (hills * 0.89 + floor) +
          stacks * uplift * (32 + 47 * b);
        break;
      }
      case 'Lava branches': {
        // A feeder joins from one side, then a younger tongue splits off on
        // the other. Taper each at its head instead of drawing a cross in the lava.
        const fissure = east + 259 * (n(shift, down, 265, 182) - 0.5);
        const bend = side * fissure;
        const northern = down + 231 + pitch * bend + 206 * (n(east, shift, 180, 514) - 0.5);
        const southern = down - 279 + 0.71 * bend + 277 * (n(east, shift, 242, 409) - 0.5);
        const stem = Math.abs(fissure) / (0.78 + 0.65 * b);
        const d = Math.min(
          stem,
          1.16 * Math.abs(northern) + Math.max(0, -bend),
          1.33 * Math.abs(southern) + Math.max(0, bend),
        );
        const basalt = 18 + sm((a + 0.11 * c - 0.46) / 0.25) * 21 + 0.77 * hills + 0.67 * floor;
        const cone = Math.hypot(bend + 384, down + 357 + 0.33 * kink);
        const neck = 62 * sm(1 - Math.abs(cone - 68) / (cone < 68 ? 50 : 166)) * uplift * (0.7 + 0.58 * bedding);
        y = mix(-7 + 11 * sm((d - 10) / 28), basalt + neck, sm((d - 23) / (68 + 67 * b)));
        break;
      }
      case 'Fallen city': {
        const rise = sm((Math.hypot(x + 0.63 * kink, z + 26 * b) - 233) / 393);
        y = 20 + 2.4 * a + wash + rise * (hills * 1.1 + floor + 11 * bedding);
        break;
      }
    }
    // Wind-cut beds lie parallel to the weather fronts on the planet. Gravel, frost
    // heave and shallow runnels leave sub-metre changes on quiet ground too.
    const dry = sm((y - 3) / 16);
    const cross = wind.x * Z - wind.z * X,
      along = wind.z * Z + wind.x * X;
    if (province.terrain === 'desert' || province.terrain === 'storm') {
      const scallop = n(cross + 0.25 * kink + 0.27 * floor, 0.24 * along, rock === 'sandstone' ? 43 : 67, 61);
      y += dry * (scallop - 0.42) * (province.terrain === 'storm' ? 19 : 7) * (0.25 + 0.75 * exposed);
    }
    if (province.terrain === 'crystal') y += dry * sm((bedding - 0.67) / 0.28) * 32 * exposed * sm((y - 25) / 26);
    if (province.terrain === 'frost') y += dry * sm((y - 95) / 98) * 7 * (c - 0.5);
    y += dry * (0.29 * grit + 0.42 * (n(p, q, 39, 576) - 0.5));
    if (shape === 'Timberline' || shape === 'Impact basin' || shape === 'Switchbacks' || shape === 'Fallen city')
      y = Math.max(y, 1.9);
    const margin = Math.max(Math.abs(X), Math.abs(Z)) - 1024 * scale;
    if (margin > 96) y += sm((margin - 96) / 210) * horizon(X, Z, a - 0.5, bedding);
    // The room stores signed centimetres. Keep skyline curvature at the limit.
    return y > 232 ? 232 + 95 * Math.tanh((y - 232) / 95) : y;
  }
  at.bedding = { ...belt.bedding, span: belt.bedding.span * scale };
  return at;
}

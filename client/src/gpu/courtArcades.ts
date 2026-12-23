import { marketFor } from '../../../shared/crew/market.ts';
import type { City, Part } from './raumData.ts';

const stride = 12;

// Raise the original festoon, bulbs and free ends of the two support arms
// together. The ends anchored to the roofing stay put. Only this part of
// the baked market occupies the strip at |X| 13.49.
function raiseLights(city: City, vertices: Float32Array, market: Part) {
  const lift = 1.84;
  const span = (x: number, y: number) => Math.abs(Math.abs(x) - 13.491) < 0.085 && y > 2.7;
  const end = (market.first + market.count) * stride;
  for (let i = market.first * stride; i < end; i += stride) {
    if (!span(vertices[i]!, vertices[i + 1]!)) continue;
    vertices[i + 1]! += lift;
    market.max[1] = Math.max(market.max[1], vertices[i + 1]!);
  }
  for (const [point, , , , parent] of city.glows) {
    if (!parent && Math.abs(point[2]) < 4.91 && span(point[0], point[1])) point[1] += lift;
  }
}

// Compact only the affected part. The renderer and its eye-height sight mesh use the
// new count while the next baked part still starts at its original address.
function clearShelves(vertices: Float32Array, part: Part) {
  const start = part.first * stride;
  const end = start + part.count * stride;
  const span = stride * 3;
  let write = start;
  for (let i = start; i < end; i += span) {
    let fixture = true;
    for (let j = i; j < i + span; j += stride) {
      const x = Math.abs(vertices[j]!),
        y = vertices[j + 1]!,
        z = Math.abs(vertices[j + 2]!);
      // The east shops trade their deep shelves for flush displays. Retain the backdrop,
      // the west stock shelves, major framing, worktops and hanging task lamps.
      const east = vertices[j]! > 0;
      const shelf = east && x > 17.77 && x < 18.24 && z > 0.89 && z < 4.84 && y > 1.53 && y < 2.32;
      const cable = east && x > 16.6 && x < 16.68 && z > 0.91 && z < 2.31 && y > 2.2 && y < 3.17;
      if (!shelf && !cable && !(x > 15.44 && x < 17.94 && z > 0.84 && z < 4.865 && y > 1.045 && y < 2.61)) {
        fixture = false;
        break;
      }
    }
    if (fixture) continue;
    if (i !== write) vertices.copyWithin(write, i, i + span);
    write += span;
  }
  vertices.fill(0, write, end);
  part.count = (write - start) / stride;
}

export function clearMarket(city: City, vertices: Float32Array) {
  const market = city.parts.find((part) => part.id === 'High market');
  if (!market) return;
  clearShelves(vertices, market);
  raiseLights(city, vertices, market);
  for (const vendor of city.people) {
    if (!marketFor(vendor.id)) continue;
    for (const pose of vendor.track) {
      pose[0] = Math.sign(pose[0]) * 16.84;
      pose[1] = Math.sign(pose[1]) * 2.86;
    }
  }
  // Removing the old cooker and lathe exposes the bright service lamps directly.
  for (const light of city.lights) {
    const [x, , z] = light[0];
    if (!light[4] && Math.abs(x) > 15 && Math.abs(x) < 17 && Math.abs(z) < 4.9) light[3] *= x < 0 ? 0.52 : 0.85;
  }
  city.parts = city.parts.filter(
    (part) => !(part.id.startsWith('High market / Bench ram') || part.id === 'High market / Blue seal'),
  );
  // Match the four existing halos to their new shades. Keep the market festoon warm.
  for (const halo of city.glows) {
    const [x, , z] = halo[0];
    if (halo[4] || Math.abs(Math.abs(x) - 15.64) > 0.01 || Math.abs(Math.abs(z) - 4.44) > 0.01) continue;
    halo[2] = x < 0 ? (z < 0 ? [1, 0.43, 0.13] : [0.56, 1, 0.79]) : z < 0 ? [0.65, 0.87, 1] : [1, 0.64, 0.34];
    halo[1] = 0.52;
    halo[3] = 0.87;
  }
  city.glows = city.glows.filter(([[x, y, z]]) => !(x < -15.5 && x > -16 && y < 1.4 && Math.abs(z) < 2));
  // Only the nursery's three nozzles belong on the planter. The cooker
  // and lathe use the same sprite for short bursts of a different size.
  city.movers = city.movers.filter(({ name, pts }) => name !== 'market.spray' || (pts[0]![0] < -16 && pts[0]![2] > 0));
  // Retain the old steam and mist tracks for the roof fixtures. Remove the
  // nursery's original potted foliage right back to the innermost shelf.
  city.flora = city.flora.filter(
    ([x, y, z]) => !(Math.abs(x) > 15 && Math.abs(x) < 18.23 && y < 2.83 && Math.abs(z) < 4.9),
  );
}

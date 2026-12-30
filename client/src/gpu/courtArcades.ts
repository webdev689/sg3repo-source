import { marketNames } from '../platform/market.ts';
import { atelierClerk } from '../platform/marketSigns.ts';
import type { City, Part } from './raumData.ts';
import { atelierPlot, atelierVendor, shopPoint } from './marketPlan.ts';
import type { V } from './raumPath.ts';

const stride = 12;
// The festoon is part of the baked geometry. Lift the entire chain above the
// balconies and move each halo with its bulb. Keep the piers behind both rows.
function festoon(x: number, y: number) {
  return Math.abs(Math.abs(x) - 13.491) < 0.085 && y > 2.7;
}
function raise(point: V) {
  point[0] -= Math.sign(point[0]) * 1.17;
  point[1] += 3.62;
}
function rebuildRow(vertices: Float32Array, part: Part) {
  const start = part.first * stride,
    end = start + part.count * stride;
  let write = start;
  for (let i = start; i < end; i += 36) {
    let wire = true,
      pier = true;
    for (let j = i; j < i + 36; j += stride) {
      if (!festoon(vertices[j]!, vertices[j + 1]!)) wire = false;
      if (Math.abs(vertices[j]!) < 20.47) pier = false;
    }
    if (!wire && !pier) continue;
    if (wire)
      for (let j = i; j < i + 36; j += stride) {
        const point: V = [vertices[j]!, vertices[j + 1]!, vertices[j + 2]!];
        raise(point);
        vertices[j] = point[0];
        vertices[j + 1] = point[1];
        part.max[1] = Math.max(part.max[1], vertices[j + 1]!);
      }
    if (i !== write) vertices.copyWithin(write, i, i + 36);
    write += 36;
  }
  vertices.fill(0, write, end);
  part.count = (write - start) / stride;
}

export function clearMarket(city: City, vertices: Float32Array) {
  const market = city.parts.find((part) => part.id === 'High market');
  if (!market) return;
  rebuildRow(vertices, market);
  // Retire exactly the four original solid footprints. Customers can now walk
  // up to the worktops. The side galleries and service passages remain public.
  city.blocks = city.blocks.filter(
    ({ x, z, w, d }) =>
      !(
        Math.abs(Math.abs(x) - 17.84) < 0.01 &&
        Math.abs(Math.abs(z) - 2.86) < 0.01 &&
        Math.abs(w - 4.03) < 0.01 &&
        Math.abs(d - 4.75) < 0.01
      ),
  );
  // Reuse the authored west-side clerk rig and work cycle. The four retired IDs
  // and their baked names, errands and lines cannot be addressed in the new city.
  const rig = city.people.find((person) => person.id === 'vendor-1');
  city.people = city.people.filter((person) => !person.id.startsWith('vendor-'));
  if (rig) {
    const [x, , z] = shopPoint(atelierPlot, 0, 0, 0.84);
    city.people.push({
      id: atelierVendor,
      name: atelierClerk,
      role: marketNames.atelier,
      outfit: rig.outfit,
      lines: [],
      track: rig.track.map(([, , , action, age]) => [x, z, (-Math.sign(x) * Math.PI) / 2, action, age]),
    });
  }
  city.parts = city.parts.filter(
    (part) => !(part.id.startsWith('High market / Bench ram') || part.id === 'High market / Blue seal'),
  );
  const oldShop = (x: number, z: number) => Math.abs(x) > 15 && Math.abs(x) < 20.24 && Math.abs(z) < 4.95;
  city.lights = city.lights.filter(([[x, , z], , , , parent]) => parent || !oldShop(x, z));
  city.glows = city.glows.filter(([point, , , , parent]) => {
    if (parent) return true;
    const [x, y, z] = point;
    if (Math.abs(z) < 4.91 && festoon(x, y)) raise(point);
    return !oldShop(x, z);
  });
  // The atelier keeps the rooftop planters. Remove the disused exhaust and tools.
  city.movers = city.movers.filter(
    ({ name, pts }) => name !== 'market.steam' && (name !== 'market.spray' || (pts[0]![0] < -16 && pts[0]![2] > 0)),
  );
  city.flora = city.flora.filter(([x, y, z]) => !(oldShop(x, z) && y < 2.83));
}

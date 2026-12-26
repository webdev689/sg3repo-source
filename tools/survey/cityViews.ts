// Survey cameras inside a city. Each stands on the plan it looks at, so a new seed keeps every view's subject.
import { middle, storey, type Building, type Rect } from '../../client/src/mission/operations/cityPlan.ts';
import type { CityPlace } from '../../client/src/mission/operations/cityPlace.ts';
import { wallParts } from '../../client/src/mission/operations/ramparts.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';

export const cityLabels = {
  city: 'City from the air',
  skyline: 'Approach road',
  outskirts: 'Gate yards',
  roadside: 'Roadside yard',
  gate: 'South gate',
  avenue: 'South avenue',
  plaza: 'Exchange plaza',
  exchange: 'East avenue',
  housing: 'Housing street',
  market: 'Market hall',
  industry: 'Cooling towers',
  freight: 'Freight yard',
  park: 'Settlers’ park',
  scar: 'The scar',
  crane: 'Unfinished tower',
  cutting: 'Freight cutting',
  station: 'Elevated station',
  fallen: 'Fallen span',
  alley: 'Back alley',
  roofs: 'Over the roofs',
  ring: 'Wall road',
  parapet: 'East parapet',
  breach: 'Outer wall',
  dockyard: 'Receiving bay',
  rail: 'Gate barricade',
  earth: 'Outer verge',
};
export const cityKeys = Object.keys(cityLabels);
/** Those that find their subject in a place to hold, which has no towers, rails or scar. */
export const heldKeys = ['city', 'gate', 'ring', 'breach', 'earth'];

const facing = (b: Building) => ({ x: -Math.sin((b.spin * Math.PI) / 2), z: Math.cos((b.spin * Math.PI) / 2) });

export function cityShot(place: CityPlace, kind: string, u: number): Camera {
  const { plan } = place;
  const { half, inner, plaza, line, cut, blocks, centre } = plan;
  const [south, east] = plan.gates;
  const local = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 0.98): Camera => {
    const [px, py, pz] = place.p(x, y, z),
      [qx, qy, qz] = place.p(a, b, c);
    return {
      x: px,
      y: py,
      z: pz,
      yaw: Math.atan2(qx - px, pz - qz),
      pitch: Math.atan2(qy - py, Math.hypot(qx - px, qz - pz)),
      fov,
    };
  };
  const all = blocks.flatMap((b) => b.buildings);
  const only = (form: Building['form']) => all.find((b) => b.form === form);
  const largest = (of: Building[]) => of.sort((p, q) => q.w * q.d - p.w * p.d)[0];
  // Stand in the street on a lot's plaza side and look up at it.
  const before = (b: Building | undefined, back: number, eye: number, aim: number, slide = 14): Camera => {
    if (!b) return cityShot(place, 'avenue', u);
    const sx = Math.sign(centre.x - b.x) || 1,
      sz = Math.sign(centre.z - b.z) || 1;
    const block: Rect = blocks.find((k) => k.buildings.includes(b))!;
    const z = (sz > 0 ? block.z1 : block.z0) + sz * back,
      x = b.x + sx * (b.w / 2 - 4) - sx * slide * u;
    return local(x, eye, z, b.x - sx * 4, aim, b.z, 1.12);
  };
  switch (kind) {
    case 'skyline': {
      return local(south.x + 26 - 12 * u, 11, half.z + 190 - 96 * u, south.x - 14, 36, 0, 0.94);
    }
    case 'outskirts': {
      return local(half.x + 176 - 60 * u, 48 - 18 * u, east.z + 74, half.x + 34, 4, east.z - 16, 0.98);
    }
    case 'roadside': {
      return local(south.x + 2, 2.6, half.z + 128 - 70 * u, south.x + 34, 6, half.z + 40, 1.1);
    }
    case 'gate':
      return local(south.x - 5 + 4 * u, 5.2 - 2 * u, half.z + 42 - 26 * u, south.x + 1, 12, half.z - 8, 1);
    case 'avenue':
      return local(south.x - 4 + u * 5, 2.6 + 1.5 * u, inner.z - 14 - 66 * u, centre.x, 25, centre.z, 1.12);
    case 'plaza':
      return local(plaza.x0 + 3 + 14 * u, 2.4, plaza.z1 - 2 - 6 * u, centre.x + 2, 30, centre.z, 1.22);
    case 'exchange':
      return local(inner.x - 16 - 70 * u, 2.4, east.z + 3, centre.x, 26, centre.z, 1.12);
    case 'housing': {
      const b =
          all
            .filter((h) => h.form === 'slab' && h.ward === 'housing' && !h.damage)
            .sort((p, q) => q.floors - p.floors)[0] ?? all[0]!,
        f = facing(b),
        d = b.d / 2 + 9;
      return local(
        b.x + f.x * d - f.z * (28 - 16 * u),
        2.2,
        b.z + f.z * d + f.x * (28 - 16 * u),
        b.x + f.x * 6 + f.z * 12,
        9,
        b.z + f.z * 6 - f.x * 12,
        1.12,
      );
    }
    case 'market':
      return before(only('hall'), 8, 2.4, 7);
    case 'industry':
      return before(only('plant'), 9, 2.6, 23);
    case 'freight':
      return before(largest(all.filter((b) => b.form === 'yard')), 8, 7, 7);
    case 'park':
      return before(only('park'), 7, 3.4, 4);
    case 'scar':
      return before(only('crater'), 12, 5, 17, 26);
    case 'crane': {
      const b = only('crane');
      return before(b, 9, 2.3, (b?.floors ?? 0) * storey * 0.6);
    }
    case 'cutting':
      return local(
        (cut.x0 + cut.x1) / 2 + 3.6,
        1.9 - cut.depth,
        inner.z - 30 - 50 * u,
        (cut.x0 + cut.x1) / 2 - 1,
        0.6 - cut.depth,
        0,
        1.1,
      );
    case 'station':
      return local(line.x - 5.4, 3.9, line.stop[1] + 34 - 16 * u, line.x + 1, line.deck + 1, line.stop[0] + 20, 1.12);
    case 'fallen': {
      const z = (line.piers[line.gap]! + (line.piers[line.gap + 1] ?? line.z1)) / 2,
        s = z < 0 ? 1 : -1;
      return local(line.x - 5.4, 3.9, z + s * (40 - 12 * u), line.x + 1, 6, z, 1.05);
    }
    case 'alley': {
      const alleys = [...blocks]
        .sort((p, q) => Number(q.ward === 'market') - Number(p.ward === 'market'))
        .flatMap((b) => b.alleys);
      const a = alleys[0]!,
        m = middle(a),
        x = a.x1 - a.x0 > a.z1 - a.z0;
      return x
        ? local(a.x0 + 3 + 20 * u, 1.9, m.z + 0.6, a.x1, 5, m.z, 1.2)
        : local(m.x + 0.6, 1.9, a.z1 - 3 - 20 * u, m.x, 5, a.z0, 1.2);
    }
    case 'roofs':
      return local(centre.x + 96 - 60 * u, 41, centre.z + 128 - 20 * u, centre.x - 6, 34, centre.z - 10, 1.08);
    case 'ring':
      return local(inner.x + 4, 2.2, inner.z - 20 - 60 * u, inner.x + 7, 5, -inner.z, 1.1);
    case 'parapet': {
      // The longest walk between two towers of the east wall.
      const ends = wallParts(plan)
        .filter((b) => b.fixed && Math.abs(b.x - half.x) < 4)
        .map((b) => b.z)
        .sort((a, b) => a - b);
      const k = ends.slice(1).reduce((best, z, i) => (z - ends[i]! > ends[best + 1]! - ends[best]! ? i : best), 0),
        from = ends[k]!,
        to = ends[k + 1]!;
      const z = to - 9 - (to - from - 20) * u;
      return local(half.x + 0.4, 10.8, z, half.x - 40, 14, z - 60, 1.1);
    }
    case 'breach':
      return local(south.x + 25 - 7 * u, 3.7 + 0.93 * u, half.z + 18 - 5 * u, south.x + 19, 4.15, half.z, 0.98);
    case 'dockyard': {
      const b = all.find((h) => h.dock && h.damage < 2) ?? all.find((h) => h.dock)!,
        f = facing(b),
        d = b.d / 2 + 8.4 - 2 * u;
      return local(
        b.x + f.x * d - f.z * (2.6 - 3 * u),
        2.18,
        b.z + f.z * d + f.x * (2.6 - 3 * u),
        b.x + f.x * (b.d / 2),
        1.7,
        b.z + f.z * (b.d / 2),
        1.02,
      );
    }
    case 'rail':
      // Stand on the road side of the checkpoint booth so both end supports remain exposed.
      return local(south.x + 4.6 + 1.4 * u, 2.28, half.z + 20 - 3 * u, south.x + 8.4, 1, half.z + 10, 0.92);
    case 'earth':
      return local(south.x - 23 + 3 * u, 5.2, half.z + 19 - 5 * u, south.x - 20, 0.06, half.z + 9, 0.94);
    default:
      return local(half.x * (1.05 - 0.9 * u), 172 - 24 * u, half.z * 1.42, 4, 6, -26, 1.06);
  }
}

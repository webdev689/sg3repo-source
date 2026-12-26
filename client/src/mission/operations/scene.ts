import { basis, modelPlanes, zoom } from '../render/geometry.ts';
import { drawEscorts, pantherHeading } from './escorts.ts';
import { outcrops } from './outcrops.ts';
import { drawYard } from './yards.ts';
import { forecast, drift } from './weather.ts';
export { forecast } from './weather.ts';
import { panthers, withFieldSeed } from '../field/kit.ts';
import type { Camera, FieldG } from '../render/g.ts';
import { backdrop, earthOf, groundTile, paintField } from './ecology.ts';
import { groundCover } from './groundCover.ts';
import { dressDeployment, isDeployment } from './deployments.ts';
import type { FieldWear } from './fieldDamage.ts';
import { cityScene } from './cityScene.ts';
import { drawFalls, drawLandmark, drawYardAt } from './settlements.ts';
import { gridLink, plotDetail, isRegion, snowShed } from './districts.ts';
import { gridOf, step, type XZ } from './land.ts';
import { clearances, type Orders } from './clearance.ts';
import { paving, trailMarkers, verges } from './lanes.ts';
import type { Operation } from './layout.ts';
import { drawSite } from './sites.ts';

export function operationScene(
  op: Operation,
  paint = paintField(op),
  damage?: FieldWear,
  landings: readonly XZ[] = [],
  orders?: Orders,
) {
  const { extent, count } = gridOf(op);
  const ground = [op.province.id, op.seed, ...(isRegion(op) ? [op.shape, op.radius] : [])];
  const { cleared, key, keyAt } = clearances(op.trails, landings, orders);
  const revision = ground.join('-'),
    mission = revision + '/' + key;
  const planting = { ...paint, cleared };
  const roadside = verges(op, planting);
  const chunk = 32,
    tiles = (count - 1) / chunk;
  const deploy = op.itinerary[0]!;
  const soil = (x: number, z: number) => {
    const at = (v: number) => Math.min(count - 1, Math.max(0, Math.round((v + extent) / step)));
    return paint.albedo[at(z) * count + at(x)]!;
  };
  const earth = earthOf(op, paint);
  const escorts: number[] = [];
  let heading: number | undefined;
  const town = isRegion(op) ? op.landmarks.find((h) => h.city)?.city : undefined,
    city = town && cityScene(town, op.province.terrain, damage, cleared);
  const sunlightKey = isRegion(op) && isDeployment(op) ? [mission, op.brief.mode, op.missionSeed].join('/') : mission;
  // Include neighbouring elevations. The longest rock fans extend past their parent tile.
  const bounds = Array.from({ length: tiles * tiles }, (_, id) => {
    const x = (id % tiles) * chunk,
      z = Math.floor(id / tiles) * chunk;
    let bottom = 0,
      top = 0;
    for (let j = Math.max(z - 15, 0); j <= Math.min(z + chunk + 15, count - 1); j++)
      for (let i = Math.max(x - 15, 0); i <= Math.min(x + chunk + 15, count - 1); i++) {
        const h = op.heights[i + j * count]!;
        bottom = Math.min(bottom, h);
        top = Math.max(top, h);
      }
    // A change of orders leaves the road network and remote ground in the cache. Allow
    // for a neighbouring wet stand and for the offset spikes of a crystal.
    const stamp = keyAt(x * step - extent, z * step - extent, chunk * step, op.province.climate === 'rain' ? 11 : 2.5);
    return { y: (top + bottom) * 0.5, margin: (top - bottom) * 0.5 + 55, revision: revision + stamp };
  });
  /** Settlements past 260 m that are drawn as masses. One keeps its state until the eye is well past the line. */
  const masses = new Set<string>();
  /** How far down each lot of a town or yard is. */
  const down = (name: string) => (lot: number) => damage?.stage(`${name}-lot-${lot}`) ?? 0;
  return function draw(
    g: FieldG,
    cam: Camera,
    t: number,
    setting = -1,
    closure?: number,
    holdWeather = false,
    fieldTime = t,
    steady = false,
    /** Drawn into the same frame, before the weather. */
    also?: (g: FieldG) => void,
  ) {
    const air = forecast(op, cam, t, setting);
    if (holdWeather || steady) air.weather.lightning = 0;
    g.begin(
      {
        ...cam,
        atmosphere: {
          ...air,
          terrainKey: revision,
          sunKey: sunlightKey + '/' + (closure ?? -1) + '/' + (damage?.version ?? 0),
        },
        skyTime: t,
        steadyLeaves: steady,
      },
      true,
    );
    const far = air.visibility * 1.07;
    const viewport = g.viewport?.() ?? [768, 432];
    const planes = modelPlanes(cam, basis(cam), ...zoom(...viewport)).slice(0, 5);
    // A fixed 12 m square reuses the town's cached mesh through a walk. Each lot's detail radius
    // includes the farthest corner of its footprint and the offset from snapping the camera.
    const townView = ({ x, z, radius }: { x: number; z: number; radius: number }) =>
      Math.hypot(cam.x - x, cam.z - z) < radius + 32
        ? { x: Math.round(cam.x / 12) * 12, z: Math.round(cam.z / 12) * 12 }
        : { x: Infinity, z: Infinity };
    const remote = (key: string, h: { x: number; z: number }, radius: number) => {
      const far = Math.hypot(h.x - cam.x, h.z - cam.z) - radius > (masses.has(key) ? 240 : 270);
      if (far) masses.add(key);
      else masses.delete(key);
      return far;
    };
    const visible = (
      x: number,
      z: number,
      r: number,
      y: number,
      margin: number,
    ): 'both' | 'light' | 'visible' | undefined => {
      const u = x - cam.x,
        v = z - cam.z;
      const distance = Math.hypot(u, v);
      // The eye and the shadow window need different sets of tiles.
      const cast = distance < 350 + r;
      const show =
        distance <= far + r &&
        planes.every(([a, b, c, d]) => a * x + b * y + c * z + d + Math.hypot(a, c) * r + Math.abs(b) * margin >= 0);
      return show ? (cast ? 'both' : 'visible') : cast ? 'light' : undefined;
    };
    if (far > extent - Math.max(Math.abs(cam.x), Math.abs(cam.z)))
      g.cache('ops-range', () => backdrop(g, op, paint), revision, 'visible');
    for (let j = 0; j < tiles; j++)
      for (let i = 0; i < tiles; i++) {
        const x = (i + 0.5) * chunk * step - extent,
          z = (j + 0.5) * chunk * step - extent;
        const id = j * tiles + i,
          bound = bounds[id]!;
        const usage = visible(x, z, chunk * step * 0.73 + 72, bound.y, bound.margin);
        if (!usage) continue;
        const distant = Math.hypot(x - cam.x, z - cam.z) > 542,
          dug = damage?.tileKey(id) ?? '',
          cuts = damage?.tileCuts(id);
        g.cache(
          'ops-cell' + id,
          () =>
            withFieldSeed(op.seed + 19391 * id, () => {
              groundTile(g, op, planting, i * chunk, j * chunk, chunk, distant, cuts);
              outcrops(
                g,
                op,
                paint.wear,
                i * chunk * step - extent,
                j * chunk * step - extent,
                chunk * step,
                id,
                distant,
                undefined,
                undefined,
                cuts,
                cleared,
              );
              if (!distant) roadside(g, id, cuts);
            }),
          bound.revision + (distant ? '-far' : '-near') + dug,
          usage,
        );
        if (usage !== 'light') groundCover(g, op, planting, cam, i, j, bound.revision, damage);
      }
    g.cache(
      'ops-lanes',
      () => {
        op.roads.forEach((road, i) => {
          if (!road.street) paving(g, road, op.seed, i, op, undefined, earth);
        });
        trailMarkers(g, op, soil);
        if (isRegion(op)) {
          gridLink(g, op);
          snowShed(g, op.tunnel);
        }
      },
      revision,
    );
    if (isRegion(op))
      op.landmarks.forEach((h, i) => {
        if (h.city) return city?.(g, cam, mission, visible, steady ? undefined : fieldTime);
        const usage = visible(h.x, h.z, h.radius + 132, h.y, 142);
        if (!usage) return;
        if (h.kind === 'convoy') drawEscorts(g, cam, h, escorts);
        const far = remote('landmark' + i, h, h.radius);
        const eye = h.kind === 'village' || h.kind === 'overrun' ? townView(h) : undefined;
        g.cache(
          'ops-landmark' + i,
          () => {
            drawLandmark(
              g,
              h.kind,
              h.x,
              h.y,
              h.z,
              h.angle,
              h.seed,
              op.province.terrain,
              h.radius,
              far,
              down(h.kind),
              eye,
            );
            plotDetail(g, op, h);
          },
          revision + (far ? '-far' : eye ? '-' + eye.x + '/' + eye.z : '') + (damage?.marks(h.kind + '-lot-') ?? ''),
          usage,
        );
        if (damage && !steady && usage !== 'light')
          drawFalls(g, h, h.kind + '-lot-', op.province.terrain, damage, fieldTime);
      });
    if (isRegion(op))
      op.outskirts.forEach((h, i) => {
        const usage = visible(h.x, h.z, h.radius + 6, h.y, 12);
        if (!usage) return;
        const far = remote('yard' + i, h, h.radius),
          eye = townView(h);
        g.cache(
          'ops-yard' + i,
          () => drawYardAt(g, h, op.province.terrain, far, down('yard' + i), eye),
          revision + (far ? '-far' : '-' + eye.x + '/' + eye.z) + (damage?.marks(`yard${i}-lot-`) ?? ''),
          usage,
        );
        if (damage && !steady && usage !== 'light')
          drawFalls(g, h, `yard${i}-lot-`, op.province.terrain, damage, fieldTime);
      });
    op.sites.forEach((s, i) => {
      const usage = visible(s.x, s.z, 52, s.y, 85);
      if (usage)
        g.cache(
          'ops-site' + i,
          () => {
            drawYard(g, s, op.seed + s.id, op.province.terrain);
            drawSite(g, s.kind, s.x, s.y, s.z, s.angle, op.seed + s.id * 1111);
          },
          revision,
          usage,
        );
    });
    if (isRegion(op) && isDeployment(op)) {
      const closed = closure ?? op.brief.closed;
      g.cache(
        'ops-brief',
        () => dressDeployment(g, op, closed),
        [revision, op.brief.mode, op.missionSeed, closed].join('/'),
      );
    }
    // The stationary convoy heading uses Raum's original 24-view sheet.
    const a = deploy.angle + Math.PI / 2,
      x = deploy.x + 11 * Math.cos(a),
      z = deploy.z + 11 * Math.sin(a);
    const direction = Math.atan2(cam.z - z, cam.x - x) - a;
    heading = pantherHeading(direction, heading);
    const image = panthers[heading];
    if (image) g.sprite(image, x, deploy.y - 0.26, z, 6, 4);
    damage?.draw(g, mission, fieldTime, steady, visible);
    also?.(g);
    drift(g, op, t, air);
    g.end();
  };
}

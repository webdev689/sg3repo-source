import { basis, modelPlanes, zoom } from '../render/geometry.ts';
import { drawEscorts, pantherHeading } from './escorts.ts';
import { outcrops } from './outcrops.ts';
import { drawYard } from './yards.ts';
import { forecast, drift } from './weather.ts';
export { forecast } from './weather.ts';
import { panthers, withFieldSeed } from '../field/kit.ts';
import type { Camera, FieldG, Usage } from '../render/g.ts';
import { backdrop, earthOf, groundTile, paintField, worn } from './ecology.ts';
import { dressDeployment, isDeployment } from './deployments.ts';
import type { FieldWear } from './fieldDamage.ts';
import { cityScene } from './cityScene.ts';
import { drawFalls, drawLandmark, drawYardAt } from './settlements.ts';
import { gridLink, plotDetail, isRegion, snowShed } from './districts.ts';
import { gridOf, step, type XZ } from './land.ts';
import { paving, trailMarkers } from './lanes.ts';
import type { Operation } from './layout.ts';
import { drawSite } from './sites.ts';

/** Metres round where a squad lands that nothing grows, so that nobody comes down with their face in a tree. */
const glade = 12;

export function operationScene(
  op: Operation,
  paint = paintField(op),
  damage?: FieldWear,
  landings: readonly XZ[] = [],
) {
  const { extent, count } = gridOf(op);
  const ground = [op.province.id, op.seed, ...(isRegion(op) ? [op.shape, op.radius] : [])];
  const revision = [...ground, ...landings.flatMap(({ x, z }) => [x, z])].join('-');
  for (const { x, z } of landings)
    for (let v = z - glade; v <= z + glade; v += step)
      for (let u = x - glade; u <= x + glade; u += step)
        if (Math.hypot(u - x, v - z) <= glade)
          paint.wear[Math.round((u + extent) / step) + Math.round((v + extent) / step) * count] ||= 1;
  /** The rocks lie as the rules have them (`structures.ts`), who know nothing of a glade. */
  const loose = worn(op);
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
    city = town && cityScene(town, op.province.terrain, damage);
  const sunlightKey = isRegion(op) && isDeployment(op) ? [revision, op.brief.mode, op.missionSeed].join('/') : revision;
  /** The ground's squares: the corner each starts from, its middle, and what it was last made with. The heights take in
   *  what lies beside a square, as the longest rock fans reach past their own. */
  const cells = Array.from({ length: tiles * tiles }, (_, id) => {
    const i = (id % tiles) * chunk,
      j = Math.floor(id / tiles) * chunk;
    let bottom = 0,
      top = 0;
    for (let v = Math.max(j - 15, 0); v <= Math.min(j + chunk + 15, count - 1); v++)
      for (let u = Math.max(i - 15, 0); u <= Math.min(i + chunk + 15, count - 1); u++) {
        const h = op.heights[u + v * count]!;
        bottom = Math.min(bottom, h);
        top = Math.max(top, h);
      }
    const [x, z] = [i, j].map((corner) => (corner + chunk / 2) * step - extent) as [number, number];
    const made: { distant?: boolean; cuts?: string } = {};
    return { id, key: 'ops-cell' + id, i, j, x, z, y: (top + bottom) * 0.5, margin: (top - bottom) * 0.5 + 55, made };
  });
  /** What is drawn plain, being far off: settlements as masses, and the land. Each keeps its state until the eye is
   *  well past the line, so that a step aside and back makes nothing again. */
  const plain = new Set<string>();
  const lay = (g: FieldG, { id, key, i, j, made }: (typeof cells)[number], usage: Usage | 'unseen') => {
    const distant = plain.has(key),
      cuts = damage?.tileKey(id) ?? '',
      span = chunk * step;
    [made.distant, made.cuts] = [distant, cuts];
    const draw = () =>
      withFieldSeed(op.seed + 19391 * id, () => {
        groundTile(g, op, paint, i, j, chunk, distant, cuts ? damage!.craters : undefined);
        outcrops(g, op, loose, i * step - extent, j * step - extent, span, id, distant, undefined, paint.wear);
      });
    g.cache(key, draw, revision + (distant ? '-far' : '-near') + cuts, usage);
  };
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
      },
      true,
    );
    const far = air.visibility * 1.07;
    const viewport = g.viewport?.() ?? [768, 432];
    const planes = modelPlanes(cam, basis(cam), ...zoom(...viewport)).slice(0, 5);
    const remote = (key: string, h: XZ, radius: number, near = 240, away = 270) => {
      const far = Math.hypot(h.x - cam.x, h.z - cam.z) - radius > (plain.has(key) ? near : away);
      if (far) plain.add(key);
      else plain.delete(key);
      return far;
    };
    const visible = (x: number, z: number, r: number, y: number, margin: number): Usage | undefined => {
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
    const reach = chunk * step * 0.73 + 72;
    let next: (typeof cells)[number] | undefined,
      nearest = far + reach,
      busy = false;
    for (const cell of cells) {
      const usage = visible(cell.x, cell.z, reach, cell.y, cell.margin),
        away = Math.hypot(cell.x - cam.x, cell.z - cam.z);
      if (!usage && away > nearest) continue;
      const distant = remote(cell.key, cell, 0, 520, 542),
        made = cell.made.distant === distant && cell.made.cuts === (damage?.tileKey(cell.id) ?? '');
      if (usage) lay(g, cell, usage);
      else if (!made) [next, nearest] = [cell, away];
      busy ||= !!usage && !made;
    }
    // One behind the eye is made on each frame that made none before it, so that turning round makes nothing.
    if (next && !busy) lay(g, next, 'unseen');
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
        if (h.city) return city?.(g, cam, revision, visible, steady ? undefined : fieldTime);
        const usage = visible(h.x, h.z, h.radius + 132, h.y, 142);
        if (!usage) return;
        if (h.kind === 'convoy') drawEscorts(g, cam, h, escorts);
        const far = remote('landmark' + i, h, h.radius);
        g.cache(
          'ops-landmark' + i,
          () => {
            drawLandmark(g, h, op.province.terrain, far, down(h.kind));
            plotDetail(g, op, h);
          },
          revision + (far ? '-far' : '') + (damage?.marks(h.kind + '-lot-') ?? ''),
          usage,
        );
        if (damage && !steady && usage !== 'light')
          drawFalls(g, h, h.kind + '-lot-', op.province.terrain, damage, fieldTime);
      });
    if (isRegion(op))
      op.outskirts.forEach((h, i) => {
        const usage = visible(h.x, h.z, h.radius + 6, h.y, 12);
        if (!usage) return;
        const far = remote('yard' + i, h, h.radius);
        g.cache(
          'ops-yard' + i,
          () => drawYardAt(g, h, op.province.terrain, far, down('yard' + i)),
          revision + (far ? '-far' : '') + (damage?.marks(`yard${i}-lot-`) ?? ''),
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
    damage?.draw(g, revision, fieldTime, steady, visible);
    also?.(g);
    drift(g, op, t, air);
    g.end();
  };
}

import { basis, modelPlanes, zoom } from '../render/geometry.ts';
import { drawEscorts, pantherHeading } from './escorts.ts';
import { outcrops, strewn } from './outcrops.ts';
import { drawYard } from './yards.ts';
import { forecast, drift } from './weather.ts';
export { forecast } from './weather.ts';
import { panthers, withFieldSeed } from '../field/kit.ts';
import type { Camera, FieldG, Usage } from '../render/g.ts';
import { backdrop, earthOf, groundTile, paintField } from './ecology.ts';
import { groundCover } from './groundCover.ts';
import { dressDeployment, isDeployment } from './deployments.ts';
import type { FieldWear } from './fieldDamage.ts';
import { cityScene } from './cityScene.ts';
import { drawFalls, drawLandmark, drawYardAt } from './settlements.ts';
import { gridLink, plotDetail, snowShed } from './districts.ts';
import { gridOf, step, type XZ } from './land.ts';
import { roundEdge, type SortieGround } from './sortieGround.ts';
import type { HoldGround } from './holdGround.ts';
import { deckOver } from './decks.ts';
import { perimeter } from './perimeter.ts';
import type { ConquestPlan } from './conquestPlan.ts';
import { drawOutposts, clearWorks } from './outpostArt.ts';
import { clearances, type Orders } from './clearance.ts';
import { paving, trailMarkers, verges } from './lanes.ts';
import type { Region } from './regions.ts';
import { drawSite } from './sites.ts';

export function operationScene(
  op: Region,
  paint = paintField(op),
  damage?: FieldWear,
  landings: readonly XZ[] = [],
  orders?: Orders & {
    conquest?: ConquestPlan;
    works?: SortieGround['works'];
    plan?: Pick<SortieGround['plan'], 'centre'>;
    hold?: Pick<HoldGround['hold'], 'sides'>;
  },
) {
  const { extent, count } = gridOf(op);
  const conquest = orders?.conquest,
    sites = conquest ?? orders?.works;
  // These posts belong to the outdoor scene, including the ground beneath a bridge.
  const centre = orders?.plan?.centre ?? conquest?.centre;
  const markers = perimeter(orders?.hold?.sides ?? (centre ? roundEdge(centre) : []));
  const deck = deckOver(damage?.parts.filter(({ kind }) => kind === 'deck') ?? []);
  const floor = (x: number, z: number) => Math.max(deck(x, z) ?? -Infinity, damage?.grade(x, z) ?? op.height(x, z));
  const { cleared: glade, key, keyAt } = clearances(op.trails, landings, orders);
  const revision = [op.province.id, op.seed, op.shape, op.radius].join('-');
  const works = conquest
    ? [conquest.seed, conquest.level, conquest.sides.ours, conquest.sides.theirs].join('-')
    : (orders?.works?.key ?? '');
  const surface = works ? revision + '/' + works : revision;
  const mission = surface + '/' + key;
  // Tint the bare soil but keep the region's original wear for the seeded boulder and plant streams.
  // Only the final decoration yields to the engineers, just as it does to a landing zone.
  let cleared = glade;
  if (sites) {
    const wear = paint.wear.slice();
    clearWorks(sites, { ...paint, wear });
    cleared = (x, z) => {
      const at = Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
      return wear[at] !== paint.wear[at] || glade(x, z);
    };
  }
  const planting = { ...paint, cleared };
  const roadside = verges(op, planting);
  const chunk = 32,
    tiles = (count - 1) / chunk;
  const deploy = op.itinerary[0]!;
  const earth = earthOf(op, paint);
  const escorts: number[] = [];
  let heading: number | undefined;
  const town = op.landmarks.find((h) => h.city)?.city,
    city = town && cityScene(town, op.province.terrain, damage, cleared);
  const sunlightKey = isDeployment(op) ? [mission, op.brief.mode, op.missionSeed].join('/') : mission;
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
    const span = chunk * step,
      [x, z] = [i, j].map((corner) => (corner + chunk / 2) * step - extent) as [number, number];
    // A change of orders leaves the road network and remote ground in the cache. Allow
    // for a neighbouring wet stand and for the offset spikes of a crystal.
    const spread = op.province.climate === 'rain' ? strewn.east : 2.5,
      ground = surface + keyAt(x - span / 2, z - span / 2, span, spread);
    const made: { distant?: boolean; cuts?: string } = {};
    const [y, margin] = [(top + bottom) * 0.5, (top - bottom) * 0.5 + 55];
    return { id, key: 'ops-cell' + id, i, j, x, z, y, margin, ground, made };
  });
  /** What is drawn plain, being far off: settlements as masses, and the land. Each keeps its state until the eye is
   *  well past the line, so that a step aside and back makes nothing again. */
  const plain = new Set<string>();
  const lay = (g: FieldG, { id, key, i, j, ground, made }: (typeof cells)[number], usage: Usage | 'unseen') => {
    const distant = plain.has(key),
      dug = damage?.tileKey(id) ?? '',
      cuts = damage?.tileCuts(id),
      span = chunk * step,
      [x, z] = [i * step - extent, j * step - extent];
    [made.distant, made.cuts] = [distant, dug];
    const draw = () =>
      withFieldSeed(op.seed + 19391 * id, () => {
        groundTile(g, op, planting, i, j, chunk, distant, cuts);
        outcrops(g, op, paint.wear, x, z, span, id, distant, undefined, cuts, cleared);
        if (!distant) roadside(g, id, cuts);
      });
    g.cache(key, draw, ground + (distant ? '-far' : '-near') + dug, usage);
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
      if (usage && usage !== 'light')
        groundCover(g, op, planting, cam, cell.i / chunk, cell.j / chunk, cell.ground, damage);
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
        trailMarkers(g, op);
        gridLink(g, op);
        snowShed(g, op.tunnel);
      },
      revision,
    );
    op.landmarks.forEach((h, i) => {
      if (h.city) return city?.(g, cam, mission, visible, steady ? undefined : fieldTime);
      const usage = visible(h.x, h.z, h.radius + 132, h.y, 142);
      if (!usage) return;
      if (h.kind === 'convoy') drawEscorts(g, cam, h, escorts);
      const far = remote('landmark' + i, h, h.radius),
        eye = h.kind === 'village' || h.kind === 'overrun' ? townView(h) : undefined;
      g.cache(
        'ops-landmark' + i,
        () => {
          drawLandmark(g, h, op.province.terrain, far, down(h.kind), eye);
          plotDetail(g, op, h);
        },
        revision + (far ? '-far' : eye ? '-' + eye.x + '/' + eye.z : '') + (damage?.marks(h.kind + '-lot-') ?? ''),
        usage,
      );
      if (damage && !steady && usage !== 'light')
        drawFalls(g, h, h.kind + '-lot-', op.province.terrain, damage, fieldTime);
    });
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
    if (isDeployment(op)) {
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
    if (image && !conquest) g.sprite(image, x, deploy.y - 0.26, z, 6, 4);
    damage?.draw(g, mission, fieldTime, steady, visible);
    if (sites && damage) drawOutposts(g, sites, damage, mission, visible, remote, steady ? undefined : fieldTime);
    markers(g, floor);
    also?.(g);
    drift(g, op, t, air);
    g.end();
  };
}

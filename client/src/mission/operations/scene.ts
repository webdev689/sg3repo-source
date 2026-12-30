import { drawBunker } from './bunkerArt.ts';
import { aftermath } from './aftermath.ts';
import { ridgeScreen } from './ridgeline.ts';
import { drawWashout } from './tide.ts';
import { fabric } from './rockRelief.ts';
import { seaGate } from './horizon.ts';
import { channelTile, streams, stageOf } from './runoff.ts';
import { roadsideWorks } from './roadWorks.ts';
import { airOf, geologyFrame } from './biosphere.ts';
import { daylight } from '../render/daylight.ts';
import { basis, modelPlanes, zoom } from '../render/geometry.ts';
import { drawEscorts, pantherHeading } from './escorts.ts';
import { outcrops, strewn } from './outcrops.ts';
import { drawYard } from './yards.ts';
import { surfaceWeather, drift } from './weather.ts';
import { shelterAt } from './shelter.ts';
export { forecast } from './weather.ts';
import { panthers, withFieldSeed } from '../field/kit.ts';
import type { Camera, FieldG, Usage } from '../render/g.ts';
import { dugCell, dugSquares, type DugCell } from './dugGround.ts';
import { backdrop, crystalReach, earthOf, groundTile, paintField } from './ecology.ts';
import { groundCover } from './groundCover.ts';
import { dressDeployment, isDeployment } from './deployments.ts';
import type { FieldWear } from './fieldDamage.ts';
import { cityScene } from './cityScene.ts';
import { drawLandmark, drawYardAt } from './settlements.ts';
import { gridLink, snowShed } from './districts.ts';
import { gateRoads } from './junctions.ts';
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
import { townScene } from './townScene.ts';
import { wayIn } from './wayIn.ts';

export function operationScene(
  op: Region,
  paint = paintField(op),
  damage?: FieldWear,
  landings: readonly XZ[] = [],
  orders?: Orders & {
    /** Local sight distance through a screened deployment. No effect on simulation. */
    woodland?: number;
    overhead?: (x: number, y: number, z: number) => boolean;
    conquest?: ConquestPlan;
    works?: SortieGround['works'];
    plan?: Pick<SortieGround['plan'], 'centre'>;
    hold?: Pick<HoldGround['hold'], 'sides'>;
  },
) {
  const occluded = ridgeScreen(op),
    remains = aftermath(op);
  const { extent, count } = gridOf(op);
  const strata = geologyFrame(op.province.id, op.land.bedding);
  const [sun, fill] = daylight[op.province.id]!;
  const beam = airOf[op.province.id]![2];
  const keyGain = (shift: number) => Math.min(255, Math.round(((sun >> shift) & 255) * beam)) << shift;
  const skyLight = [keyGain(16) | keyGain(8) | keyGain(0), fill] as const;
  const conquest = orders?.conquest,
    sites = conquest ?? orders?.works;
  // These posts belong to the outdoor scene, including the ground beneath a bridge.
  const centre = orders?.plan?.centre ?? conquest?.centre;
  const markers = perimeter(orders?.hold?.sides ?? (centre ? roundEdge(centre) : []));
  const deck = deckOver(damage?.parts.filter(({ kind, overhead }) => kind === 'deck' && !overhead) ?? []);
  const floor = (x: number, z: number) => Math.max(deck(x, z) ?? -Infinity, damage?.grade(x, z) ?? op.height(x, z));
  const { cleared: glade, key, keyAt } = clearances(op.trails, landings, orders);
  // The keep and the open city can share a formation, seed and radius but have different grades and streets.
  const held = op.landmarks.some((h) => h.city?.plan.keep);
  const cut = op.shelter;
  const district = [op.province.id, op.seed, op.shape, op.radius, held ? 'hold' : 'open'].join('-');
  const revision = cut ? district + '/shelter/' + [cut.x, cut.z, cut.floor].join('/') : district;
  const works = conquest
    ? [conquest.seed, conquest.level, conquest.sides.ours, conquest.sides.theirs, conquest.sides.scars ?? 0].join('-')
    : (orders?.works?.key ?? '');
  const surface = works ? revision + '/' + works : revision;
  const mission = surface + '/' + key;
  // Tint the bare soil but keep the region's original wear for the seeded boulder and plant streams.
  // Only the final decoration yields to the engineers, just as it does to a landing zone.
  let cleared = glade;
  if (sites) {
    const wear = paint.wear.slice();
    clearWorks(sites, { ...paint, wear });
    cleared = (x, z, tip) => {
      const at = Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
      return wear[at] !== paint.wear[at] || glade(x, z, tip);
    };
  }
  const planting = { ...paint, cleared };
  const roadside = verges(op, planting);
  const water = streams(op);
  const { bedding } = fabric(op.province, op.seed);
  let flood = 0;
  const chunk = 32,
    tiles = (count - 1) / chunk;
  const deploy = op.itinerary[0]!;
  const earth = earthOf(op, paint);
  const escorts: number[] = [];
  let heading: number | undefined;
  const town = op.landmarks.find((h) => h.city)?.city,
    city = town && cityScene(town, op.province.terrain, damage, cleared, gateRoads(op, town));
  const sunlightKey = isDeployment(op) ? [mission, op.brief.mode, op.missionSeed].join('/') : mission;
  /** The ground's squares: the corner each starts from, its middle, and what it was last made with. The heights take in
   *  what lies beside a square, as the longest rock fans reach past their own. */
  const cells = Array.from({ length: tiles * tiles }, (_, id) => {
    const i = (id % tiles) * chunk,
      j = Math.floor(id / tiles) * chunk;
    let bottom = 0,
      top = 0,
      relief = false;
    for (let v = j; v < j + chunk; v++) for (let u = i; u < i + chunk; u++) relief ||= !!op.detail?.lift[u + v * count];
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
    const spread = Math.max(strewn.east, crystalReach),
      ground = surface + keyAt(x - span / 2, z - span / 2, span, spread);
    const made: { fine?: boolean; distant?: boolean; cuts?: string; dug: ReturnType<typeof dugSquares> } = { dug: [] };
    const [y, margin] = [(top + bottom) * 0.5, (top - bottom) * 0.5 + 55];
    return { id, key: 'ops-cell' + id, i, j, x, z, y, margin, ground, relief, made };
  });
  /** What is drawn plain, being far off: settlements as masses, and the land. Each keeps its state until the eye is
   *  well past the line, so that a step aside and back makes nothing again. */
  const plain = new Set<string>();
  const lay = (g: FieldG, { id, key, i, j, ground, relief, made }: (typeof cells)[number], usage: Usage | 'unseen') => {
    const fine = relief && !plain.has(key + '-foot'),
      distant = plain.has(key),
      dug = damage?.tileKey(id) ?? '',
      cuts = damage?.tileCuts(id),
      span = chunk * step,
      [x, z] = [i * step - extent, j * step - extent];
    [made.fine, made.distant, made.cuts] = [fine, distant, dug];
    const draw = () =>
      withFieldSeed(op.seed + 19391 * id, () => {
        const apart: DugCell[] = [];
        groundTile(g, op, planting, i, j, chunk, distant, cuts, fine, (cell) => void apart.push(cell));
        made.dug = dugSquares(apart, ground);
        outcrops(g, op, paint.wear, x, z, span, id, distant, undefined, cuts, cleared);
        if (!distant) roadside(g, id, cuts);
      });
    g.cache(key, draw, ground + (fine ? '-foot' : distant ? '-far' : '-near') + dug, usage);
    for (const { key, within, revision } of made.dug)
      g.cache(key, () => within.forEach((cell) => dugCell(g, op, cell)), revision, usage);
  };
  const towns = townScene(op, revision, damage, cleared);
  const weatherHere = surfaceWeather();
  const roof = shelterAt(damage),
    canopy = orders?.overhead;
  const covered = canopy ? (x: number, y: number, z: number) => canopy(x, y, z) || !!roof?.(x, y, z) : roof;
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
    prefetch = true,
    defer?: (work: () => void) => void,
  ) {
    const air = weatherHere(op, cam, t, setting);
    if (cam.economy) air.visibility = Math.min(air.visibility, 405);
    if (orders?.woodland) air.visibility = Math.min(air.visibility, orders.woodland);
    if (holdWeather || steady) air.weather.lightning = 0;
    g.begin(
      {
        ...cam,
        sheltered: cam.sheltered || !!covered?.(cam.x, cam.y, cam.z),
        atmosphere: {
          ...air,
          bedding,
          daylight: skyLight,
          ...(strata && { strata }),
          terrainKey: revision,
          sunKey: sunlightKey + '/' + (closure ?? -1) + '/' + (damage?.version ?? 0),
        },
        skyTime: t,
        steadyLeaves: steady,
      },
      true,
    );
    flood = stageOf(water, air.front, flood);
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
      const cast = distance < (cam.economy ? 218 : orders?.woodland ? 264 : 350) + r;
      const show =
        distance <= far + r &&
        planes.every(([a, b, c, d]) => a * x + b * y + c * z + d + Math.hypot(a, c) * r + Math.abs(b) * margin >= 0);
      return show && !occluded(cam, x, z, r, y + margin) ? (cast ? 'both' : 'visible') : cast ? 'light' : undefined;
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
      if (!usage && (!prefetch || away > nearest)) continue;
      const distant = remote(cell.key, cell, 0, cam.economy ? 234 : 520, cam.economy ? 266 : 542),
        fine = cell.relief && !remote(cell.key + '-foot', cell, 0, cam.economy ? 92 : 164, cam.economy ? 122 : 205),
        made =
          cell.made.fine === fine &&
          cell.made.distant === distant &&
          cell.made.cuts === (damage?.tileKey(cell.id) ?? '');
      if (usage) lay(g, cell, usage);
      else if (!made) [next, nearest] = [cell, away];
      if (usage && !distant && water.byTile[cell.id]!.length) {
        const key = revision + '/' + flood + '/' + (damage?.streamKey(cell.id, water.byTile[cell.id]!) ?? '');
        g.cache(
          'ops-stream' + cell.id,
          () => channelTile(g, op, water, cell.id, flood, damage?.grade ?? op.height),
          key,
          usage,
        );
      }
      if (usage && usage !== 'light')
        groundCover(g, op, planting, cam, cell.i / chunk, cell.j / chunk, cell.ground, damage, fieldTime);
      busy ||= !!usage && !made;
    }
    // With time to spare, prepare one tile behind the eye for a turn.
    if (next && !busy) {
      const tile = next;
      const warm = () => lay(g, tile, 'unseen');
      if (defer) defer(warm);
      else warm();
    }
    g.cache(
      'ops-lanes',
      () => {
        damage?.traces.roads.clear();
        op.roads.forEach((road, i) => {
          if (!road.street) paving(g, road, op.seed, i, op, undefined, earth, damage?.traces.roads.record);
        });
        trailMarkers(g, op);
        gridLink(g, op);
        snowShed(g, op.tunnel);
        for (const pass of op.otherPasses) snowShed(g, pass);
        roadsideWorks(g, op);
        seaGate(g, op);
      },
      damage ? revision + '/' + damage.traces.session : revision,
    );
    towns.look(cam);
    op.landmarks.forEach((h, i) => {
      if (h.city) return city?.(g, cam, mission, visible, steady ? undefined : fieldTime);
      const usage = visible(h.x, h.z, h.radius + 132, h.y, 142);
      if (!usage) return;
      if (h.kind === 'convoy') drawEscorts(g, cam, h, escorts);
      const far = remote('landmark' + i, h, h.radius),
        key = 'ops-landmark' + i;
      g.cache(
        key,
        () => {
          drawLandmark(g, h, op.province.terrain, far, towns.down(h.kind), 'none', cleared);
          wayIn(g, op, h);
        },
        (h.kind === 'overrun' ? mission : revision) + (far ? '-far' : '') + (damage?.marks(h.kind + '-lot-') ?? ''),
        usage,
      );
      if (h.kind !== 'village' && h.kind !== 'overrun') return;
      if (!far) towns.furnish(g, key, h, h.kind, usage);
      if (!steady && usage !== 'light') towns.fall(g, h, h.kind, fieldTime);
    });
    op.outskirts.forEach((h, i) => {
      const usage = visible(h.x, h.z, h.radius + 6, h.y, 12);
      if (!usage) return;
      const far = remote('yard' + i, h, h.radius),
        name = 'yard' + i,
        key = 'ops-' + name;
      g.cache(
        key,
        () => drawYardAt(g, h, op.province.terrain, far, towns.down(name), 'none'),
        revision + (far ? '-far' : '') + (damage?.marks(name + '-lot-') ?? ''),
        usage,
      );
      if (!far) towns.furnish(g, key, h, name, usage);
      if (!steady && usage !== 'light') towns.fall(g, h, name, fieldTime);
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
    if (sites && damage)
      drawOutposts(g, sites, damage, mission, visible, remote, steady ? undefined : fieldTime, conquest?.sides.scars);
    if (cut) drawBunker(g, cut, fieldTime, steady);
    markers(g, floor);
    also?.(g);
    remains(g, t, revision, steady, damage?.grade ?? op.height);
    drawWashout(g, op, t, setting);
    drift(g, op, t, air, covered);
    g.end();
  };
}

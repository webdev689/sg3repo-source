// The survey's cameras. Each finds its subject in the region it is given, so a new seed keeps every view.
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import { galleryCamera } from '../../client/src/mission/operations/gallery.ts';
import { defaults } from '../../client/src/mission/operations/geography.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Station } from '../../client/src/mission/operations/layout.ts';
import { orders, type SiteKind } from '../../client/src/mission/operations/provinces.ts';
import { landmarkNames, type Landmark } from '../../client/src/mission/operations/regions.ts';
import { roadStyle, type RoadStyle } from '../../client/src/mission/operations/roadWear.ts';
import type { planRoute } from '../../client/src/mission/operations/route.ts';
import { siteFrame } from '../../client/src/mission/operations/siteKit.ts';
import type { Camera, Point } from '../../client/src/mission/render/g.ts';
import { cityKeys, cityLabels, cityShot, heldKeys } from './cityViews.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';

type Spot = XZ & { y: number };

const labels: Record<string, string> = {
  ...landmarkNames,
  ...cityLabels,
  growth: 'Ground cover',
  rail: 'Roadside cover',
  hollow: 'Hunt basin',
  asphalt: 'Broken asphalt',
  track: 'Twin track',
  haul: 'Freight road',
  gravel: 'Gravel',
  bridge: 'Causeway',
  span: 'Bridge deck',
  pass: 'Rockfall tunnel',
  gallery: 'Shaft gallery',
  wide: 'Settlement approach',
  over: 'Aerial survey',
  hairpin: 'Hairpin bends',
  ridge: 'Rim lookout',
};
/** The view that shows each kind of road, by its surface. */
export const roadViews: Record<RoadStyle, string> = {
  'Broken asphalt': 'asphalt',
  'Gravel': 'gravel',
  'Twin track': 'track',
  'Causeway': 'span',
  'Freight': 'haul',
};

export const subject = (key: string) => key.split('-')[0]!;
export const title = (key: string) => labels[subject(key)] ?? orders[subject(key) as SiteKind][0];

// Fixed camera marks on one reproducible survey of each terrain. These only choose the lens. The region,
// rooted plants and rubble are exactly those of the mission, including the effects of a blast.
const plots = {
  spore: [-400.97, -93.43],
  frost: [-104.59, 243.12],
  cinder: [29.2, 223.08],
  ocean: [460.9, 105.52],
  desert: [-7.13, -102.87],
  crystal: [368.5, 366.11],
  storm: [-80.66, 500],
} as const;
export const studySeed = 7314;
export const hasPlot = (op: Deployment) =>
  op.seed === studySeed && op.radius === 1024 && op.shape === defaults[op.province.terrain] && !heldPlace(op);

/** Every view a region has, in the groups the menu lists. */
export function viewGroups(op: Deployment): [string, string[]][] {
  const styles = new Set(op.roads.filter((r) => !r.street).map((r) => roadStyle(op, r, op.roads.indexOf(r))));
  const onFoot = (h: Landmark) => (h.kind === 'platform' || h.kind === 'wreck' ? [h.kind] : [h.kind, h.kind + '-foot']);
  const city = op.landmarks.some((h) => h.city);
  const groups: [string, string[]][] = [
    ['City', heldPlace(op) ? heldKeys : city ? cityKeys : []],
    ['Places', [...op.landmarks.filter((h) => !h.city).flatMap(onFoot), 'gallery', ...(city ? [] : ['rail'])]],
    ['Order sites', ['relay', 'relay-foot', 'works', 'works-foot', 'siphon', 'siphon-foot', 'dock', 'drop', 'cache']],
    [
      'Roads',
      [
        ...Object.entries(roadViews).flatMap(([style, key]) => (styles.has(style as RoadStyle) ? [key] : [])),
        ...(styles.has('Causeway') ? ['bridge'] : []),
        ...(op.tunnel.length ? ['hairpin', 'pass'] : []),
      ],
    ],
    [
      'Land',
      [
        ...(hasPlot(op) ? ['growth'] : []),
        'wide',
        'over',
        'ridge',
        ...(op.brief.mode === 'Boss hunt' ? ['hollow'] : []),
      ],
    ],
  ];
  return groups.filter(([, keys]) => keys.length);
}
export const viewKeys = (op: Deployment) => viewGroups(op).flatMap(([, keys]) => keys);

/** A point on a road between its stations. */
function along(line: Station[], at: number): Spot {
  const t = Math.max(0, Math.min(line.length - 1, at)),
    j = Math.min(line.length - 2, Math.floor(t)),
    [a, b] = [line[j]!, line[j + 1]!];
  const mix = (axis: 'x' | 'y' | 'z') => a[axis] + (b[axis] - a[axis]) * (t - j);
  return { x: mix('x'), y: mix('y'), z: mix('z') };
}
/** The driver's eye on a road. The bearing is measured over several stations, so it never turns in steps. */
export function roadCamera(line: Station[], at: number): Camera {
  const i = at * (line.length - 1),
    p = along(line, i),
    near = along(line, i - 1.25),
    ahead = along(line, i + 3.25);
  const [dx, dz] = [ahead.x - near.x, ahead.z - near.z];
  return {
    ...p,
    y: p.y + 2.52,
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(ahead.y - near.y, Math.hypot(dx, dz)) - 0.148,
    fov: 1.04,
  };
}

const look = ([x, y, z]: Point, to: Spot, fov = 0.93): Camera => ({
  x,
  y,
  z,
  yaw: Math.atan2(to.x - x, z - to.z),
  pitch: Math.atan2(to.y - y, Math.hypot(to.x - x, to.z - z)),
  fov,
});

export function shot(op: Deployment, key: string, u = 0): Camera {
  const kind = subject(key),
    near = key.endsWith('-foot');
  const land = (x: number, z: number) => Math.max(0, op.height(x, z));
  /** An eye raised until the land between it and its subject falls below the line of sight. */
  const clear = ([x, y, z]: Point, to: Spot, fov: number, over = 3) => {
    for (let f = 0.02; f < 0.85; f += 0.02)
      y = Math.max(y, (land(x + (to.x - x) * f, z + (to.z - z) * f) + over - f * to.y) / (1 - f));
    return look([x, y, z], to, fov);
  };

  if (kind === 'growth' && hasPlot(op)) {
    const [x, z] = plots[op.province.terrain];
    // Track the same clump from boot level to standing height. Keep the centre sight on nearby soil.
    const t = u - 0.41,
      angle = t * 0.94,
      back = 2.8 + t * 1.42;
    const target = { x, y: land(x, z - 2.8) + 0.15, z: z - 2.8 };
    const px = x - Math.sin(angle) * back,
      pz = target.z + Math.cos(angle) * back;
    return look([px, land(px, pz) + 0.85 + 0.84 * u * u, pz], target, 0.72 + 0.4 * u);
  }
  if (kind === 'gallery') return galleryCamera(op, u);
  const town = op.landmarks.find((h) => h.city)?.city;
  if (town && cityKeys.includes(kind)) {
    const cam = cityShot(town, kind, u);
    return { ...cam, y: Math.max(cam.y, land(cam.x, cam.z) + 1.8) };
  }
  if (kind === 'hollow') {
    const s = op.brief.centre,
      a = s.angle - 0.5 + u,
      [x, z] = [s.x + 87 * Math.cos(a), s.z + 87 * Math.sin(a)];
    return look([x, Math.max(land(x, z) + 28, s.y + 70 - 28 * u), z], { ...s, y: s.y + 3 }, 0.96);
  }
  const post = op.landmarks.find((h) => h.kind === 'checkpoint') ?? op.landmarks.find((h) => h.kind === 'village');
  if (kind === 'rail' && post) {
    const { p } = siteFrame(post.x, post.y, post.z, post.angle, post.seed);
    const [x, y, z] = p(6.9, 2.17, post.radius + 10 - 2 * u),
      [tx, , tz] = p(6, 0.89, post.radius + 1.7);
    return look([x, Math.max(y, land(x, z) + 1.85), z], { x: tx, y: op.height(tx, tz) + 0.85, z: tz }, 0.97);
  }
  const high = { wide: [287, 112], over: [749, 569], ridge: [480, 237], hairpin: [342, 345] }[kind];
  if (high) {
    // From whichever of eight sides the land hides the subject least, for the whole of the slow move.
    const [far, lift] = high as [number, number],
      line = op.roads[0]!.line,
      to = {
        wide: op.landmarks[0]!,
        hairpin: line[Math.floor(line.length * 0.52)]!,
      }[kind] ?? { x: 0, y: land(0, 0), z: 0 };
    const from = (turn: number, v: number, r = far * (1 - 0.26 * v)): XZ => {
      const a = 0.2 + v * 0.65 + (turn * Math.PI) / 4;
      return { x: to.x + Math.sin(a) * r, z: to.z + Math.cos(a) * r };
    };
    const rise = (turn: number) => {
      let steep = 0;
      for (const v of [0, 0.5, 1])
        for (let r = far * 0.3; r < far; r += 12) {
          const p = from(turn, v, r);
          steep = Math.max(steep, (land(p.x, p.z) - to.y) / r);
        }
      return steep;
    };
    const side = [0, 1, 2, 3, 4, 5, 6, 7].reduce((a, b) => (rise(b) < rise(a) ? b : a)),
      { x, z } = from(side, u),
      eye: Point = [x, Math.max(land(x, z) + 55, to.y + lift * (1 - u * 0.26)), z];
    return kind === 'wide' ? clear(eye, { ...to, y: to.y + 5 }, 0.97) : look(eye, { ...to, y: to.y + 5 }, 0.97);
  }
  const place = op.landmarks.find((h) => h.kind === kind);
  if (place) {
    const { angle, radius } = place,
      far = place.kind === 'platform' ? 85 : 34 + radius;
    const from = (turn: number, v: number): XZ => {
      const d = near ? radius - 4 - 17 * v : far * (1 - 0.38 * v),
        b = angle + (near ? 0.07 : -0.57 + 0.84 * v) + (turn * Math.PI) / 4;
      return { x: place.x - Math.sin(b) * d, z: place.z + Math.cos(b) * d };
    };
    // A rig under a cliff is seen from the open water.
    const shore = (turn: number) => Math.max(...[0, 0.5, 1].map((v) => from(turn, v)).map((p) => land(p.x, p.z)));
    const sides = place.kind === 'platform' && !near ? [0, 1, 7, 2, 6, 3, 5, 4] : [0],
      { x, z } = from(
        sides.reduce((a, b) => (shore(b) < shore(a) ? b : a)),
        u,
      ),
      to = { x: place.x + Math.sin(angle) * 6, y: place.y + (near ? 5 : 6), z: place.z - Math.cos(angle) * 6 };
    return near
      ? look([x, place.y + 2.6, z], to, 1.01)
      : clear([x, Math.max(land(x, z) + 11, place.y + 36 * (1 - 0.48 * u)), z], to, 0.91);
  }
  const roads = op.roads.map((r, i) => ({ ...r, style: roadStyle(op, r, i) }));
  const longest = (view: string) =>
    roads.filter((r) => !r.street && roadViews[r.style] === view).sort((a, b) => b.length - a.length)[0] ?? roads[0]!;
  if (kind === 'bridge') {
    const deck = longest('span').line.filter((v) => v.bridge),
      mid = deck[Math.floor(deck.length / 2)]!,
      first = deck[0]!;
    const a = Math.atan2(mid.z - first.z, mid.x - first.x),
      [d, v] = [-174 + u * 95, 132 - u * 68];
    const x = mid.x + d * Math.cos(a) - v * Math.sin(a),
      z = mid.z + d * Math.sin(a) + v * Math.cos(a);
    return clear([x, Math.max(land(x, z) + 25, mid.y + 88 - u * 46), z], mid, 0.87, 6);
  }
  if (kind === 'pass') {
    const at = (0.05 + u * 0.6) * (op.tunnel.length - 1),
      [p, q] = [along(op.tunnel, at), along(op.tunnel, Math.min(op.tunnel.length - 1.01, at + 5))];
    return look([p.x, p.y + 2.8, p.z], { ...q, y: q.y + 3 }, 1.04);
  }
  if (Object.values(roadViews).includes(kind)) {
    const { line } = longest(kind),
      at = (0.23 + 0.41 * u) * (line.length - 1);
    const deck = line.findIndex((p) => p.bridge);
    return roadCamera(
      line,
      kind === 'span' && deck >= 0 ? (deck + 2 + 10 * u) / (line.length - 1) : at / (line.length - 1),
    );
  }
  const site = op.sites.find((v) => v.kind === kind)!,
    tall = { relay: 14, works: 10, siphon: 7, dock: 4, drop: 3, cache: 2 }[site.kind] * (near ? 0.9 : 0.83);
  const b = site.angle + (near ? -0.025 : -0.46 + u * 0.68),
    d = near ? 23 - 10 * u : 48 - 16 * u;
  const x = site.x - Math.sin(b) * d,
    z = site.z + Math.cos(b) * d,
    to = { x: site.x + Math.sin(site.angle) * 8, y: site.y + tall, z: site.z - Math.cos(site.angle) * 8 };
  return near
    ? look([x, site.y + 1.74, z], to, 1.13)
    : clear([x, Math.max(site.y + 26 - u * 12, land(x, z) + 17), z], to, 0.93);
}

/** A walker's next eye: stepped along the volumes a shot meets, sliding along a wall or the foot of a mountain, on the
 * ground as it is cut. Who starts on a mountain can walk off it. */
export function walkEye(
  damage: Pick<FieldDamage, 'blocked' | 'grade'>,
  steep: (x: number, z: number) => boolean,
  from: XZ,
  eye: Camera,
): Camera {
  let { x, z } = from;
  const steps = Math.max(1, Math.ceil(Math.hypot(eye.x - x, eye.z - z) / 0.16)),
    [dx, dz] = [(eye.x - x) / steps, (eye.z - z) / steps];
  const open = (a: number, b: number) =>
    !damage.blocked(a, damage.grade(a, b) + 0.04, b) && (!steep(a, b) || steep(x, z));
  for (let i = 0; i < steps; i++) {
    if (open(x + dx, z + dz)) {
      x += dx;
      z += dz;
    } else if (open(x + dx, z)) x += dx;
    else if (open(x, z + dz)) z += dz;
  }
  return { ...eye, x, z, y: Math.max(0, damage.grade(x, z)) + 1.75 };
}

/** Over a whole route, from above, with north kept up: the eye by how far along it is, 0 to 1. */
export function routeCamera(
  site: Pick<Deployment, 'height'>,
  { points, distance: total }: Pick<ReturnType<typeof planRoute>, 'points' | 'distance'>,
): (along: number) => Camera {
  const runs = [0];
  points.forEach((point, i) => i && runs.push(runs[i - 1]! + distance(points[i - 1]!, point)));
  return (t) => {
    const i = Math.max(
        1,
        runs.findIndex((run) => run >= t * total),
      ),
      [a, b] = [points[i - 1]!, points[i]!],
      part = (t * total - runs[i - 1]!) / (runs[i]! - runs[i - 1]! || 1);
    const [x, y, z] = [a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part, a.z + (b.z - a.z) * part];
    let high = y + 63;
    for (let j = 1; j <= 6; j++) high = Math.max(high, site.height(x, z + 8 * j) + 44);
    return { x, y: high, z: z + 48, yaw: 0, pitch: Math.atan2(y - high, 48), fov: 1.11 };
  };
}

/** A short arc round a living stand. Free look stays at the selected height until the player walks. */
export function plotRail(op: Deployment) {
  const at = (t: number) => shot(op, 'growth', t);
  return {
    seconds: 12,
    at,
    says(t: number) {
      const p = at(t);
      return (p.y - op.height(p.x, p.z)).toFixed(2) + ' m above ground';
    },
  };
}

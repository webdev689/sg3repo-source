import { random, distance, type XZ } from './land.ts';
import { type Site, type Station } from './layout.ts';
import type { CityPlace } from './cityPlace.ts';
import { gapTo, type Region } from './regions.ts';
import { roadBed } from './roadBed.ts';
import { siteKit } from './siteKit.ts';
import type { G } from '../render/g.ts';
import { withFieldSeed } from '../field/kit.ts';
import { crystal } from '../field/terrain.ts';

export const missionTypes = ['Operations', 'Defense', 'Linear', 'Assault', 'Survival', 'Boss hunt'] as const;
export type MissionType = (typeof missionTypes)[number];
export type Focus = XZ & { y: number; angle: number; kind: string; city?: CityPlace };
export type Brief = {
  mode: MissionType;
  missionSeed: number;
  centre: Focus;
  radius: number;
  name: string;
  detail: string;
  closed: number;
  view: string;
};
export type Deployment = Region & { brief: Brief; missionSeed: number };
function gameTrail(region: Region, seed: number): Focus {
  const r = random(seed ^ region.seed ^ 0x49c9a);
  let centre: Focus | undefined,
    score = -Infinity;
  for (let j = 0; j < 750; j++) {
    const x = (r() - 0.5) * 1.45 * region.radius,
      z = (r() - 0.5) * 1.45 * region.radius;
    const p = { x, z },
      y = region.height(x, z);
    if (
      y < 1 ||
      region.roadDistance(x, z) < 48 ||
      region.sites.some((s) => distance(s, p) < 90) ||
      region.landmarks.some((h) => gapTo(h, x, z) < 70)
    )
      continue;
    let shelter = 0;
    for (let k = 0; k < 12; k++) {
      const dx = Math.sin((Math.PI * k) / 6),
        dz = Math.cos((Math.PI * k) / 6);
      const pad = region.height(x + dx * 31, z + dz * 31);
      const wall = region.height(x + dx * 106, z + dz * 106);
      shelter += Math.min(55, wall - y) - 5 * Math.abs(y - pad) - (pad < 1 ? 140 : 0);
    }
    if (shelter > score) {
      score = shelter;
      centre = { x, y, z, angle: r() * 6.28, kind: 'hollow' };
    }
  }
  if (!centre) throw new Error('No basin on this island group');
  return centre;
}
// Mission data is a view over the permanent survey. Do not mutate the terrain,
// active yard positions, lane surfaces or cached scenery when rerolling the orders.
export function deploy(region: Region, mode: MissionType, missionSeed: number): Deployment {
  const r = random(missionSeed ^ region.seed ^ 0x1c681a);
  const active = missionSeed % 2 === 1 ? 'works' : 'siphon';
  const sites: Site[] = region.sites.map((s) => ({
    ...s,
    priority:
      s.kind === 'drop'
        ? 'Insertion'
        : s.kind === 'dock'
          ? 'Extraction'
          : s.kind === active || s.kind === 'relay'
            ? 'Primary'
            : 'Optional',
  }));
  const drop = sites.find((s) => s.kind === 'drop')!,
    dock = sites.find((s) => s.kind === 'dock')!;
  const primary = sites.filter((s) => s.priority === 'Primary').sort((a, b) => distance(drop, a) - distance(drop, b));
  if (missionSeed % 4 === 0) primary.reverse();
  const itinerary = [drop, ...primary, dock];
  const anchor = (kind: string): Focus => [...sites, ...region.landmarks].find((p) => p.kind === kind)!;
  const select = (a: string, b: string) => anchor(missionSeed % 2 ? a : b);
  const closure = region.roads.flatMap((road, i) => (road.minor || road.street ? [] : [i]));
  const closed = missionSeed % 3 === 1 ? -1 : closure[Math.floor(r() * closure.length)]!;
  function area(centre: Focus, radius: number, name: string, detail: string, view = centre.kind): Brief {
    return { mode, missionSeed, centre, radius, name, detail, closed, view };
  }
  function issue(): Brief {
    switch (mode) {
      case 'Operations':
        return area(
          drop,
          region.radius,
          'Full region',
          'Survey the primary route, both optional sites and the transmat.',
          'wide',
        );
      case 'Defense':
        return area(
          select('works', 'relay'),
          162,
          'Industrial perimeter',
          'Study the vehicle entrance and the flanks of the operating yard. The ring encloses the same road cut used by Operations.',
        );
      case 'Linear':
        return area(
          anchor('mine'),
          95,
          'Below the headframe',
          'Start at the lift. Follow the lower tracks through the pump siding to the crystalline chamber 105 m below the mine.',
          'gallery',
        );
      case 'Assault': {
        const target = region.landmarks.some((p) => p.city)
          ? select('city', 'checkpoint')
          : select('checkpoint', 'siphon');
        const half = target.city?.plan.half;
        return area(
          target,
          half ? Math.round(Math.hypot(half.x, half.z)) + 24 : 233,
          'Fortified approach',
          'Trace the approaches from the roadside hardpoints into the compound. The surrounding lanes stay in place.',
        );
      }
      case 'Survival':
        return area(
          select('village', 'evac'),
          134,
          'Isolated settlement',
          'A short perimeter holds the last civilian buildings and their access track. Look for the supply stacks and emergency lights.',
        );
      case 'Boss hunt':
        return area(
          gameTrail(region, missionSeed),
          184,
          'Enclosed hollow',
          'The survey favors a dry basin with a low floor, enclosing slopes and room away from buildings. The red mineral seam marks the center.',
        );
    }
  }
  return { ...region, sites, itinerary, missionSeed, brief: issue() };
}
export function isDeployment(region: Region): region is Deployment {
  return 'brief' in region;
}
function barricade(g: G, p: Station, q: Station, seed: number) {
  const yaw = Math.atan2(q.x - p.x, p.z - q.z);
  const { box, bar, rnd } = siteKit(g, p.x, p.y, p.z, yaw, seed);
  for (const side of [-1, 1]) {
    box(side * 2.7, 0.75, 0, 4.7, 1.25, 1.27, 0x393c39, side * 0.055);
    box(side * 2.7, 1.18, 0, 4.63, 0.46, 1.31, 0xbd6937, side * 0.055);
    box(side * 4.7, 1.86, 0, 0.14, 2, 0.14, 0x211e1d);
    box(side * 4.7, 2.81, 0, 0.4, 0.38, 0.4, 0xff5123);
    for (let j = 0; j < 4; j++) bar([side * (j + 0.75), 1.01, 0.8], [side * (j + 1.16), 1.4, 0.8], 0.14, 0xffd48a);
    for (let j = 0; j < 11; j++)
      box(
        side * (0.22 + rnd() * 4),
        0.21,
        1 + rnd() * 2.7,
        0.23 + rnd() * 0.47,
        0.22,
        0.32,
        0x303734,
        rnd(),
        rnd(),
        rnd(),
      );
  }
}
export function dressDeployment(g: G, op: Deployment, closed: number) {
  const { mode, centre: s, missionSeed } = op.brief;
  if (closed >= 0) {
    const line = roadBed(op, op.roads[closed]!);
    const first = line.findIndex((p) => p.bridge),
      last = line.findLastIndex((p) => p.bridge);
    for (const i of [
      first < 0 ? 9 : Math.max(6, first - 3),
      last < 0 ? line.length - 10 : Math.min(line.length - 7, last + 3),
    ])
      barricade(g, line[i]!, line[i + 1]!, op.seed + i);
  }
  if (mode === 'Operations' || mode === 'Linear') return;
  // At a city the line is drawn outside the south gate.
  const gate = s.city?.plan.gates[0];
  const [x, y, z] = gate ? s.city!.p(gate.x, 0, gate.z) : [s.x, s.y, s.z];
  const { box, rnd, bar } = siteKit(g, x, y, z, s.angle, missionSeed);
  if (mode === 'Boss hunt') {
    withFieldSeed(missionSeed, () => {
      for (let i = 0; i < 19; i++) {
        const a = rnd() * 6.28,
          d = 3 + rnd() * 17,
          x = s.x + d * Math.sin(a),
          z = s.z + d * Math.cos(a),
          y = op.height(x, z);
        if (y > 0) crystal(g, x, y - 0.88, z, 3 + 15 * rnd(), 0.45 + rnd(), 3 * Math.sin(a), 3 * Math.cos(a), true);
      }
    });
    return;
  }
  const d = s.kind === 'works' || s.kind === 'relay' || s.kind === 'siphon' ? 23 : gate ? 27 : 30;
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * (6 + j * 2.71);
      if (mode === 'Survival') {
        box(x, 0.48, d, 2.4, 0.88, 1.58, 0x504837);
        box(x, 1.04, d, 2.42, 0.25, 1.6, 0xb5783d);
      } else {
        box(x, 0.72, d, 2.46, 1.56, 1.72, 0x333b3c);
        box(x, 1.55, d, 2.28, 0.23, 1.76, 0x7b827b);
        for (let k = 0; k < 4; k++) box(x - 0.93 + k * 0.61, 1, d + 0.88, 0.29, 0.18, 0.09, 0xd49234);
      }
    }
    bar([side * 5, 0, d], [side * 5, 5.3, d], 0.105, 0x282c2e);
    box(side * 5, 5.4, d, 0.44, 0.48, 0.48, mode === 'Assault' ? 0xff5935 : 0x77efdf);
  }
}

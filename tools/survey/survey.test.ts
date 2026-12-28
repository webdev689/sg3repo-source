import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploy } from '../../client/src/mission/operations/deployments.ts';
import { fieldParts } from '../../client/src/mission/operations/fieldDamage.ts';
import { pavingProfile } from '../../client/src/mission/operations/lanes.ts';
import { highway } from '../../client/src/mission/operations/highways.ts';
import { formations } from '../../client/src/mission/operations/geography.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/surveyRegion.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';
import { drawMap } from './chart.ts';
import { cityKeys } from './cityViews.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { footing } from '../../client/src/mission/operations/footing.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { standingEye } from './eye.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { horizon } from '../../client/src/mission/operations/horizon.ts';
import { obstruction } from './naturalViews.ts';
import { fieldStop, highwayRide, walkingViews } from './fieldStops.ts';
import { notes } from './notes.ts';
import { checkRegion } from './regionCheck.ts';
import { roadCamera, shot, subject, title, viewKeys } from './views.ts';

const seeds = [7314, 1041, 8821, 1942, 3460, 7242];
const regions = seeds.map((seed, i) => generateRegion(provinces[i]!, seed));

test('one region of each landform holds to what every region must', () => {
  formations.forEach((shape, i) => {
    checkRegion(generateRegion(provinces[i % 6]!, 7000 + 31 * i, shape, i % 2 ? 1472 : 1024));
  });
  // A landing ground at the foot of the city's own slope.
  checkRegion(generateRegion(provinces[5], 21867764));
});

test('the survey catches a buried highway edge beyond the old five-metre width', () => {
  const op = regions[0]!;
  const road = highway(op).legs.find(({ road }) => road.line.length > 28)!.road;
  const { samples, start, end } = pavingProfile(road, op.seed, op.roads.indexOf(road), op);
  const point = samples.slice(start + 1, end - 1).find((s) => s.right > 5.8)!;
  const [x, y, z] = point.p(point.right);
  const height = (a: number, b: number) => (a === x && b === z ? y + 0.01 : op.height(a, b));
  assert.throws(() => checkRegion({ ...op, height }), /land cuts/);
});

test('every view stands in the open, over the ground, and has a name and a note', () => {
  const seen = new Set<string>();
  const more = [
    generateRegion(provinces[1], 1234, 'Fallen city', 1472),
    generateRegion(provinces[1], 1234, 'Fallen city', 1024, planHold),
  ];
  for (const region of [...regions, ...more]) {
    const op = deploy(region, 'Operations', 1),
      parts = fieldParts(region),
      city = region.landmarks.find((h) => h.city)?.city;
    for (const key of viewKeys(op)) {
      const kind = subject(key),
        said = `${region.province.id} ${region.seed} ${key}`;
      seen.add(kind);
      assert.ok(title(key), said);
      assert.ok(notes[kind] ?? op.sites.some((s) => s.kind === kind), said + ' has no note');
      if (['gallery', 'pass', 'cutting'].includes(kind)) continue;
      for (const u of [0, 0.41, 1]) {
        const { x, y, z } = shot(op, key, u),
          floor = city?.gap(x, z) === 0 ? city.floor(x, z) : region.height(x, z);
        assert.ok(y > floor + 0.8, `${said} at ${u} is ${(y - floor).toFixed(1)} m over the ground`);
        const inside = parts.find((b) => {
          const [dx, dz, cos, sin] = [x - b.x, z - b.z, Math.cos(b.yaw), Math.sin(b.yaw)];
          const [across, deep] = [dx * cos - dz * sin, dx * sin + dz * cos];
          return (
            Math.abs(across) < b.w / 2 + 0.2 && Math.abs(deep) < b.d / 2 + 0.2 && Math.abs(y - b.y) < b.h / 2 + 0.2
          );
        });
        assert.equal(inside?.id, undefined, `${said} at ${u}`);
      }
    }
  }
  const unused = Object.keys(notes).filter((key) => !seen.has(key) && key !== 'hollow');
  assert.deepEqual(unused, [], 'a note no view shows');
  assert.ok(cityKeys.every((key) => seen.has(key)));
});

test('the eye on a road never turns or climbs in steps', () => {
  for (const { line } of regions[1]!.roads) {
    const end = line.length - 1;
    for (let i = 0; i <= end; i++) {
      const [a, b] = [-1e-9, 1e-9].map((d) => roadCamera(line, Math.max(0, Math.min(1, i / end + d)))) as [
        ReturnType<typeof roadCamera>,
        ReturnType<typeof roadCamera>,
      ];
      const turn = Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw));
      assert.ok(Math.abs(turn) < 1e-5 && Math.abs(a.pitch - b.pitch) < 1e-5);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-5);
      assert.ok(Math.abs(roadCamera(line, i / end).y - line[i]!.y - 2.52) < 1e-5);
    }
  }
});

test('the map leaves out each wall bay that is down, by the name its contacts give it', () => {
  const op = deploy(regions[5]!, 'Operations', 1),
    route = planRoute(op, 'drive');
  const bays = (gaps: string[]) => {
    let drawn = 0;
    const kept: Record<string | symbol, unknown> = {
      measureText: () => ({ width: 40 }),
      fillRect: () => (drawn += Number(kept['fillStyle'] === '#daa463')),
    };
    const pen = new Proxy(kept, { get: (_kept, key): unknown => kept[key] ?? (() => undefined) });
    drawMap(pen as unknown as CanvasRenderingContext2D, op, {} as CanvasImageSource, {
      route,
      closed: -1,
      selected: 'relay',
      gaps,
    });
    return drawn;
  };
  const wall = fieldParts(op).filter(({ id, kind }) => kind === 'bay' && id.startsWith('wall-'));
  assert.equal(bays([]), wall.length);
  assert.equal(bays([wall[0]!.id, 'shutter-1']), wall.length - 1);
});

test('Breakwater keeps the sea gate in view without removing a tree from the old sightline', () => {
  const { province, seed, shape } = landing('nacre/breakwater')!;
  const op = generateRegion(province, seed, shape);
  const gate = horizon(op);
  const cam = fieldStop(op, 'bearing');
  assert.ok(gate.width > 0);
  assert.ok(obstruction(op, { x: -444, z: 396 }, gate, -0.016) > 0);
  assert.equal(obstruction(op, cam, gate, Math.tan(cam.pitch)), 0);
  assert.ok(Math.abs(Math.cos(cam.yaw - gate.angle)) > 0.74);
  assert.ok(op.height(cam.x + Math.sin(cam.yaw) * 16, cam.z - Math.cos(cam.yaw) * 16) <= 0);
});

test('all eight walks start on dry footing and the highway camera stays above the surface', () => {
  for (const op of regions) {
    const blocked = footing(op);
    for (const key of walkingViews) {
      const cam = fieldStop(op, key);
      const { x, y, z, yaw, pitch } = cam;
      const land = op.height(x, z);
      assert.ok(Number.isFinite(x + y + z + pitch + yaw));
      assert.ok(land > 0 && !blocked(x, z), key);
      assert.ok(Math.abs(y - land - standingEye) < 1e-4, key);
      assert.equal(cam.fov, EYE_FOV);
    }
    const high = fieldStop(op, 'upland'),
      low = fieldStop(op, 'lowland');
    assert.ok(Math.hypot(high.x - low.x, high.z - low.z) > 24);
    const ride = highwayRide(op);
    assert.ok(ride.seconds > 0);
    let last = ride.at(0);
    for (let i = 1; i <= 400; i++) {
      const eye = ride.at(i / 400);
      assert.ok(eye.y - op.height(eye.x, eye.z) > 0.8);
      assert.equal(eye.fov, EYE_FOV);
      assert.ok(Math.hypot(eye.x - last.x, eye.z - last.z) < (ride.seconds * 16) / 400 + 3.31);
      last = eye;
    }
  }
});

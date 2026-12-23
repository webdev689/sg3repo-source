import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploy } from '../../client/src/mission/operations/deployments.ts';
import { fieldParts } from '../../client/src/mission/operations/fieldDamage.ts';
import { formations } from '../../client/src/mission/operations/geography.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';
import { drawMap } from './chart.ts';
import { cityKeys } from './cityViews.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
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

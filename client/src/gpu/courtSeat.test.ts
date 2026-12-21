import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, inflateSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { benchLife } from './courtBenches.ts';
import { actorMaterial, seatFabric } from './raumCards.ts';
import { residentPixel, seatPanels, seatReach, sitting, type ActorCut } from './courtSeat.ts';
import { settleTicks } from './courtShift.ts';
import { residentHz, type City, type Person } from './raumData.ts';
import { diff, plus, type V } from './raumPath.ts';

const person: Person = {
  id: 'bench-user',
  outfit: 26,
  name: '',
  role: '',
  seat: { height: 0.4685 },
  lines: [],
  track: [],
};
function poseAt(action: string, age: number) {
  return sitting({ person, pose: { x: 0, z: 0, yaw: 0, action, age } });
}
const clothes: ActorCut[] = [
  [0, 0, 13, 11, 6, 60],
  [0, 0, 21, 7, 10, 49],
  [0, 0, 23, 9, 11, 42],
  [0, 0, 25, 11, 12, 33],
  [0, 0, 19, 14, 9, 22],
  [0, 0, 21, 8, 10, 8],
];

test('the bench holds one complete pose per resident tick in both directions', () => {
  const duration = settleTicks / residentHz;
  const poses = Array.from({ length: settleTicks }, (_unused, index) => poseAt('sitDown', index / residentHz)!);
  assert.equal(new Set(poses.map((pose) => pose.bend)).size, settleTicks);
  assert.equal(poses[0]!.bend, 0);
  assert.deepEqual(poses.at(-1), poseAt('sit', 0));
  assert.deepEqual(poseAt('getUp', 0), poses.at(-1));
  assert.deepEqual(poseAt('getUp', duration), poses[0]);
  for (const [tick, pose] of poses.entries()) {
    for (const fraction of [0, 0.01, 0.5, 0.99]) {
      const age = (tick + fraction) / residentHz;
      assert.deepEqual(poseAt('sitDown', age), pose);
      assert.deepEqual(poseAt('getUp', duration - age), pose);
    }
  }
  for (const [action, clip] of [
    ['sitRead', 'read'],
    ['sitLeft', 'glanceLeft'],
    ['sitRight', 'glanceRight'],
  ] as const) {
    assert.deepEqual(poseAt(action, 0.4), { ...poses.at(-1), clip });
  }
});

test('sitting down and standing up reverse the same planted motion across all eight views', () => {
  assert.equal(poseAt('walk', 0), undefined);
  assert.equal(poseAt('sitRead', 1)!.clip, 'read');
  assert.equal(poseAt('sitLeft', 1)!.clip, 'glanceLeft');
  const end = settleTicks / residentHz;
  assert.deepEqual(poseAt('sitDown', end)!.hip, [0, person.seat!.height, -seatReach]);
  for (let step = 0; step <= 32; step++) {
    const t = (end * step) / 32;
    const down = poseAt('sitDown', t)!,
      up = poseAt('getUp', end - t)!;
    assert.ok(Math.abs(down.hip[1] - up.hip[1]) < 1e-8);
    assert.ok(Math.abs(down.hip[2] - up.hip[2]) < 1e-8);
    for (const key of ['socket', 'knee', 'foot'] as const) {
      assert.ok(Math.hypot(...diff(down[key], up[key])) < 1e-7);
    }
    for (let dir = 0; dir < 8; dir++) {
      const angle = (dir * Math.PI) / 4;
      const axis: V = [Math.cos(angle), 0, Math.sin(angle)];
      const panels = seatPanels(down, axis, clothes, clothes[4]!, clothes[4]!, [
        -axis[2] * 2.1,
        1.65,
        down.hip[2] + axis[0] * 2.1,
      ]);
      for (const panel of panels) {
        assert.ok([...panel.centre, ...panel.across, ...panel.up].every(Number.isFinite));
        assert.ok(panel.texels[2] > 0 && panel.texels[3] > 0);
      }
      const boots = panels.find((panel) => panel.texels[5] === 8)!;
      assert.ok(Math.abs(boots.centre[1] - boots.up[1] - 0.021) < 1e-8);
      assert.ok(Math.abs(boots.centre[2] - boots.up[2] - (0.5 * axis[2] * 1.72) / 60) < 1e-8);
    }
  }
});

test('only civilian and market head crops select the eye treatment', () => {
  for (let outfit = 0; outfit < 48; outfit++) {
    assert.equal(actorMaterial(outfit, 60), outfit >= 8 && outfit < 36 ? 35 : 14);
    for (const row of [49, 42, 33, 22, 8]) assert.equal(actorMaterial(outfit, row), 14);
  }
});

test('a planted boot and two fixed leg lengths reach all three bench heights without stretching', () => {
  const duration = settleTicks / residentHz;
  const distance = (a: V, b: V) => Math.hypot(...diff(a, b));
  const standing = poseAt('sitDown', 0)!;
  for (const height of [0.4685, 0.4955, 0.56]) {
    for (let frame = 0; frame <= 64; frame++) {
      const pose = { x: 0, z: 0, yaw: Math.PI / 4, action: 'sitDown', age: (duration * frame) / 64 };
      const { socket, knee, foot } = sitting({ person: { ...person, seat: { height } }, pose })!;
      assert.deepEqual(foot, standing.foot);
      assert.ok(Math.abs(distance(socket, knee) - distance(standing.socket, standing.knee)) < 1e-7);
      assert.ok(Math.abs(distance(foot, knee) - distance(standing.foot, standing.knee)) < 1e-7);
    }
  }
});

test('the original hem stays joined until both thigh panels span the hip and knee', () => {
  const axis: V = [0, 0, 1];
  for (let frame = 0; frame <= 64; frame++) {
    const seat = poseAt('sitDown', (frame * settleTicks) / (64 * residentHz))!;
    const panels = seatPanels(seat, axis, clothes, clothes[4]!, clothes[4]!, [-2.1, 1.65, seat.hip[2]]);
    const hem = panels.find((panel) => panel.texels[5] === 33)!;
    const leg = panels.find((panel) => panel.texels[5] >= 18 && panel.texels[5] <= 22)!;
    const lower = diff(hem.centre, hem.up),
      upper = plus(leg.centre, leg.up);
    if (Math.hypot(lower[1] - upper[1], lower[2] - upper[2]) < residentPixel) continue;
    const thighs = panels.filter((panel) => panel.texels[5] === 0 && panel.texels[3] === 10);
    assert.equal(thighs.length, 2);
    for (const { centre, up, across } of thighs) {
      assert.ok(Math.hypot(...across) > residentPixel);
      const hipEnd = plus(centre, up),
        kneeEnd = diff(centre, up);
      assert.ok(hipEnd[1] > lower[1] && Math.abs(hipEnd[2] - lower[2]) < 4 * residentPixel);
      assert.ok(Math.abs(kneeEnd[2] - seat.knee[2]) < residentPixel);
    }
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('the actual seat, thighs and knee folds sample solid cloth on every bench outfit', () => {
    const scene = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const city = JSON.parse(scene.toString('utf8', 4, 4 + scene.readUInt32LE())) as City;
    for (const key of ['poses', 'samples'] as const)
      city.cutData[key] = Buffer.from(city.cutData[key], 'base64').toString('latin1');
    benchLife(city);
    const people = city.people.filter((resident) => resident.seat);
    assert.equal(people.length, 6);
    // The published atlas has one IDAT with unfiltered RGBA rows.
    const image = readFileSync(join(stage, ART['raum/actors'][0]));
    const stride = image.readUInt32BE(16) * 4 + 1;
    const rows = inflateSync(image.subarray(41, 41 + image.readUInt32BE(33)));
    for (const { outfit } of people) {
      const [front, side] = seatFabric(city.cutData, outfit);
      const cloth = seatPanels(poseAt('sit', 1)!, [1, 0, 0], [], front, side, [0, 1.65, 2]);
      assert.ok(cloth.length > 0);
      for (const {
        texels: [x, y, w, h],
      } of cloth) {
        for (let row = y; row < y + h; row++) {
          assert.equal(rows[row * stride], 0);
          for (let col = x; col < x + w; col++) {
            assert.equal(rows[row * stride + 4 * col + 4], 255, 'outfit ' + outfit + ' at ' + col + ',' + row);
          }
        }
      }
    }
  });

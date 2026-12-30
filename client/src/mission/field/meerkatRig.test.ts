import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Model, Picture, Point } from '../render/g.ts';
import { gauge, SCALE } from './meerkatGauge.ts';
import { SHOES, decodeMeerkat, mountMeerkat, shoes, type MeerkatPose, type MeerkatRig } from './meerkatRig.ts';
import { move, type Axes } from './pantherRig.ts';

const names = [
  'hull',
  'turret',
  'wheelL',
  'wheelR',
  'sprocketL',
  'sprocketR',
  'idlerL',
  'idlerR',
  'link',
  'hatch',
  'head',
  'armL',
  'armR',
].concat(['auto', 'cannon', 'launcher'].flatMap((gun) => ['Kit', 'Mount', 'Gun'].map((part) => gun + part)));
const rig = Object.fromEntries(names.map((name) => [name, {}])) as MeerkatRig;
const still: MeerkatPose = {
  x: 5,
  y: 2,
  z: -9,
  yaw: 0,
  pitch: 0,
  roll: 0,
  left: 0,
  right: 0,
  turret: 0,
  gun: 0,
  kick: 0,
};

interface Drawn {
  axes: Axes;
  at: Point;
  tint: Point;
}
function drawn(pose: Partial<MeerkatPose>) {
  const models = new Map<Model, Drawn[]>();
  const g = {
    model(mesh: Model, x: Point, y: Point, z: Point, at: Point, tint: Point) {
      models.set(mesh, [...(models.get(mesh) ?? []), { axes: [x, y, z], at, tint }]);
    },
    quad() {},
  } as unknown as G;
  const tank = mountMeerkat(g, rig, { ...still, ...pose });
  return { models, tank };
}
const close = (a: Point, b: Point, slack = 1e-9) =>
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < slack, `${String(a)} is not ${String(b)}`);

test('the loader separates the twenty-two moving parts on one texture and refuses a damaged mesh', () => {
  const picture = {} as Picture;
  const data = new ArrayBuffer(96 + 14 + names.length * 6);
  const v = new DataView(data);
  v.setUint32(0, 0x4d4b5431);
  v.setUint32(4, 1, true);
  for (let i = 0; i < names.length; i++) v.setUint32(8 + i * 4, 3, true);
  v.setInt16(96, 8600, true);
  const meshes = decodeMeerkat(data, picture);
  assert.deepEqual(Object.keys(meshes), names);
  for (const mesh of Object.values(meshes)) {
    assert.equal(mesh.texture, picture);
    assert.ok(Math.abs(mesh.vertices[0]! - gauge.track) < 1e-6);
  }
  v.setUint16(110, 1, true);
  assert.throws(() => decodeMeerkat(data, picture), /index/);
  assert.throws(() => decodeMeerkat(data.slice(0, 60), picture), /Meerkat/);
});

test('the shoes lie evenly round the belt, and those on the ground stand still as the tank rolls forward', () => {
  const at = shoes(0);
  assert.equal(at.length, SHOES);
  const gaps = at.map(([f, y], i) => Math.hypot(f - at[(i + 1) % SHOES]![0], y - at[(i + 1) % SHOES]![1]));
  // A chord is a little shorter than the bend it spans, never longer than the pitch.
  assert.ok(Math.max(...gaps) < 0.1082 && Math.min(...gaps) > 0.1);
  assert.ok(Math.min(...at.map(([, y]) => y)) > 0.02, 'no shoe is driven into the ground');
  const under = shoes(0.03).filter(([f, y], i) => at[i]![1] < 0.026 && y < 0.026 && Math.abs(f) < 1);
  assert.ok(under.length > 15);
  for (const [i, [f, y]] of shoes(0.03).entries()) {
    if (at[i]![1] < 0.026 && y < 0.026 && Math.abs(at[i]![0]) < 1) assert.ok(Math.abs(at[i]![0] - f - 0.03) < 1e-9);
  }
  for (const [i, shoe] of shoes(-0.02).entries())
    close(shoe, shoes(-0.02 + SHOES * 40 * (7.570761353554268 / SHOES))[i]!);
});

test('each track turns its own wheels, whose rims meet the ground without slipping', () => {
  const far = 0.01;
  const { models } = drawn({ right: far });
  assert.equal(models.get(rig.link)?.length, SHOES * 2);
  for (const [mesh, run] of [
    [rig.wheelL, 0],
    [rig.wheelR, far],
  ] as const) {
    const wheels = models.get(mesh)!;
    assert.equal(wheels.length, gauge.stations.length);
    for (const [i, { axes, at }] of wheels.entries()) {
      const x = mesh === rig.wheelL ? -gauge.track : gauge.track;
      const back = still.z - gauge.stations[i]! * SCALE;
      // The hub is where the belt expects it, and the tread under it moves back as far as the track has run.
      close(move(axes, [x, gauge.hub, 0], at), [still.x + x * SCALE, still.y + gauge.hub * SCALE, back]);
      const tread = move(axes, [x, gauge.hub - gauge.wheel - gauge.belt / 2, 0], at);
      assert.ok(Math.abs(tread[2] - back - run) < 1e-5);
    }
  }
});

test('the gun turns with the turret, rises, recoils along its own barrel and answers with its muzzle', () => {
  const ahead = drawn({}).tank;
  close(ahead.muzzle, [still.x, still.y + 1.5 * SCALE, still.z - 2.02 * SCALE]);
  const right = drawn({ turret: Math.PI / 2 }).tank;
  const ring = gauge.ring[2] * SCALE;
  close(right.muzzle, [still.x + 2.02 * SCALE + ring, still.y + 1.5 * SCALE, still.z + ring]);
  const up = drawn({ gun: 0.5 });
  assert.ok(up.tank.muzzle[1] > ahead.muzzle[1] + 0.7);
  const back = drawn({ gun: 0.5, kick: 1 });
  const [rest, thrown] = [up, back].map(({ models }) => models.get(rig.cannonGun)![0]!.at) as [Point, Point];
  close(thrown, move(up.tank.gun, [0, 0, 0.3], rest));
  assert.deepEqual(back.models.get(rig.cannonMount), up.models.get(rig.cannonMount));
});

test('each trade carries its own fittings alone, and a wreck is scorched with its gun down', () => {
  for (const arms of ['auto', 'cannon', 'launcher'] as const) {
    const { models } = drawn({ arms });
    const fitted = names.filter((name) => /Kit|Mount|Gun/.test(name) && models.has(rig[name as keyof MeerkatRig]));
    assert.deepEqual(fitted, [`${arms}Kit`, `${arms}Mount`, `${arms}Gun`]);
  }
  const whole = drawn({}).models.get(rig.hull)![0]!.tint;
  const { models, tank } = drawn({ wrecked: true, gun: 0.4 });
  assert.ok(models.get(rig.hull)![0]!.tint[0] < whole[0] / 2);
  assert.ok(tank.muzzle[1] < tank.joint[1]);
  assert.deepEqual(drawn({ tint: [1, 0, 0] }).models.get(rig.turret)![0]!.tint, [1, 0, 0]);
});

test('each wheel hangs from an arm that swings until it meets the wheel, and stays on the hull', () => {
  const up = 0.06;
  const { models } = drawn({ springs: stationsLifted(up) });
  const arms = models.get(rig.armL)!;
  assert.equal(arms.length, gauge.stations.length);
  const [behind, hung] = gauge.arm;
  for (const [i, { axes, at }] of arms.entries()) {
    const back = still.z - gauge.stations[i]! * SCALE;
    const x = still.x - gauge.track * SCALE;
    close(move(axes, [-gauge.track, hung, -behind], at), [x, still.y + hung * SCALE, back - behind * SCALE]);
    // Its far end is as high as the hub it carries.
    const end = move(axes, [-gauge.track, gauge.hub, 0], at);
    assert.ok(Math.abs(end[1] - still.y - (gauge.hub + up) * SCALE) < 1e-9);
    assert.ok(Math.abs(end[2] - back) < 0.05);
  }
});
const stationsLifted = (up: number) => gauge.stations.flatMap(() => [up, up]);

test('the hatch lifts at its hinge, and the sight head turns to the place looked at while the gun stays', () => {
  const { models: shut } = drawn({});
  const { models: open } = drawn({ lid: 1 });
  const { hatch, head } = gauge;
  const at = ({ axes, at }: Drawn, point: Point) => move(axes, point, at);
  const [was, now] = [shut.get(rig.hatch)![0]!, open.get(rig.hatch)![0]!];
  close(at(was, hatch), at(now, hatch));
  const lip: Point = [0, hatch[1], hatch[2] - 0.5];
  assert.ok(at(now, lip)[1] > at(was, lip)[1] + 0.4 * SCALE, 'the lid opens upward');
  // A place to the right and above: the head's front points there, and the gun has not moved.
  const eyes = at(shut.get(rig.head)![0]!, head);
  const { models } = drawn({ sight: [eyes[0] + 30, eyes[1] + 5, eyes[2]] });
  const face = models.get(rig.head)![0]!;
  const front = at(face, [head[0], head[1], head[2] - 1]);
  assert.ok(front[0] - eyes[0] > 0.95 * SCALE && front[1] > eyes[1] && Math.abs(front[2] - eyes[2]) < 1e-9);
  assert.deepEqual(models.get(rig.cannonGun), shut.get(rig.cannonGun));
});

test('the lowered periscope keeps its mount and sliding tube without moving the field gun', () => {
  const unused = () => assert.fail('a periscope frame must skip the exterior');
  const silent = { model: unused, quad: unused };
  for (const arms of ['auto', 'cannon', 'launcher'] as const) {
    for (const y of [2.38, 3.56]) {
      const pose = { ...still, arms, gun: 0.55, kick: 0.45 };
      const outside = drawn(pose);
      const shown = new Map<Model, Drawn>();
      const eye = {
        cam: { ...still, y: still.y + y, pitch: -0.25 },
        model(mesh: Model, x: Point, y: Point, z: Point, at: Point, tint: Point) {
          shown.set(mesh, { axes: [x, y, z], at, tint });
        },
        quad() {},
      };
      const { sight, muzzle, gun } = mountMeerkat(silent, rig, pose, eye);
      assert.ok(sight);
      assert.deepEqual([...shown.keys()], [rig[`${arms}Mount`], rig[`${arms}Gun`]]);
      close(muzzle, outside.tank.muzzle);
      assert.deepEqual(gun, outside.tank.gun);
      const [socket, tube] = [...shown.values()];
      close(move(socket!.axes, gauge.joint, socket!.at), sight.joint);
      close(move(tube!.axes, gauge.joint, tube!.at), sight.slide);
      assert.deepEqual(tube!.axes, socket!.axes);
      const ready = mountMeerkat(silent, rig, { ...pose, kick: 0 }, eye).sight!;
      close(ready.joint, sight.joint);
      assert.notDeepEqual(ready.slide, sight.slide);
    }
  }
});

// What a charge, a shot and a walker meet in a region, held against the field's contacts in the mission's WebAssembly.
// The survey's build runs it, as the game's own WebAssembly leaves the field out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FieldDamage, fieldRay } from '../../client/src/mission/operations/fieldDamage.ts';
import { groundTile, paintField } from '../../client/src/mission/operations/ecology.ts';
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import { gridOf } from '../../client/src/mission/operations/land.ts';
import { firsts, provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion, type Region } from '../../client/src/mission/operations/regions.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import { basis, project } from '../../client/src/mission/render/geometry.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { shot, walkEye } from './views.ts';
import { deploy } from '../../client/src/mission/operations/deployments.ts';

const field = new WebAssembly.Module(
  readFileSync(new URL('../../target/operations/wasm32-unknown-unknown/release/mission_wasm.wasm', import.meta.url)),
);
const make = (region: Region) => new FieldDamage(region, new WebAssembly.Instance(field, {}));
const cityOf = (region: Region) => region.landmarks.find((h) => h.city)!.city!;
const region = generateRegion(provinces[5], 7242),
  order = deploy(region, 'Operations', 1),
  { p, plan, local, y: street } = cityOf(region);
const strike = (d: FieldDamage, view: string, time: number, kind: 'blast' | 'shot' = 'blast', op = order) => {
  const cam = shot(op, view, 0.41);
  return d.fire(cam, fieldRay(cam, 844, 390), kind, time);
};
const down = (d: FieldDamage) => d.parts.filter((b) => b.kind === 'bay' && !b.loose && !d.hp(b.id)).map((b) => b.id);

test('every gate and its avenue are open to a squad, and the wall beside them is not', () => {
  const d = make(region);
  for (const g of plan.gates) {
    const out = [-Math.sin(g.yaw), Math.cos(g.yaw)] as const;
    for (let k = 32; k > -24; k -= 0.2)
      assert.ok(
        !d.blocked(...p(g.x + out[0] * k + 3 * out[1], 0.06, g.z + out[1] * k - 3 * out[0])),
        `${g.name} at ${k.toFixed(1)}`,
      );
    for (const s of [-1, 1]) assert.ok(d.blocked(...p(g.x + s * 18 * out[1], 0.06, g.z - s * 18 * out[0])), g.name);
  }
});

test('the contacts take every place there is to hold, and both of its walls stop a squad', () => {
  firsts.forEach((province, i) => {
    const held = generateRegion(province, 7000 + 31 * i, 'Fallen city', i % 2 ? 1472 : 1024, planHold),
      place = cityOf(held),
      d = make(held);
    for (const { gates } of [place.plan, place.plan.keep!])
      for (const { x, z, yaw } of gates) {
        assert.ok(!d.blocked(...place.p(x, 0.06, z)));
        for (const s of [-1, 1])
          assert.ok(d.blocked(...place.p(x + s * 18 * Math.cos(yaw), 0.06, z + s * 18 * Math.sin(yaw))));
      }
  });
});

test('a charge opens the wall, another opens a loading bay, and a restore closes both', () => {
  const d = make(region);
  assert.equal(strike(d, 'breach', 1), 'Breached');
  const [wall] = down(d);
  assert.equal(d.broken, 1);
  assert.match(wall!, /^wall-/);
  const { x, z } = d.parts.find((b) => b.id === wall)!;
  assert.ok(!d.blocked(x, street + 0.06, z));
  assert.equal(strike(d, 'dockyard', 3), 'Breached');
  assert.match(down(d)[1]!, /^shutter-/);
  d.reset();
  assert.equal(d.broken, 0);
  assert.ok(d.blocked(x, street + 0.06, z));
});

test('every bay of the wall opens on its own from outside, on every terrain', () => {
  let bays = 0;
  firsts.forEach((province, i) => {
    const made = generateRegion(province, 7242 + i, 'Fallen city', i % 2 ? 1024 : 1472),
      op = deploy(made, 'Operations', 1),
      d = make(made),
      { x: cx, z: cz } = cityOf(made);
    for (let n = 1; n <= 4; n++) assert.equal(strike(d, 'breach', n, 'shot', op), n === 4 ? 'Breached' : 'Hit');
    d.reset();
    for (const { x, y, z, yaw, id } of d.parts.filter((b) => b.kind === 'bay' && b.id.startsWith('wall-'))) {
      const side = Math.sign(Math.sin(yaw) * (x - cx) + Math.cos(yaw) * (z - cz)),
        [dx, dz] = [Math.sin(yaw) * side, Math.cos(yaw) * side];
      const shut = (k: number) => d.blocked(x + dx * k, y - 4.4, z + dz * k);
      assert.ok(shut(0), id);
      assert.equal(d.fire({ x: x + dx * 6, y, z: z + dz * 6 }, [-dx, 0, -dz], 'blast', ++bays), 'Breached', id);
      assert.deepEqual(down(d), [id]);
      for (let k = -2; k <= 2; k += 0.2) assert.ok(!shut(k), id);
      d.reset();
    }
  });
  assert.ok(bays > 600, String(bays));
});

test('a tap finds the support under it on every shape of screen', () => {
  const cam = shot(order, 'rail', 0.41);
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1024, 768],
    [2100, 900],
  ] as const) {
    const d = make(region),
      away = (b: { x: number; z: number }) => Math.hypot(b.x - cam.x, b.z - cam.z);
    const near = d.parts.filter((b) => b.kind === 'rail').reduce((a, b) => (away(b) < away(a) ? b : a)),
      row = near.id.replace(/-\d$/, '');
    for (const id of [row + '-0', row + '-3']) {
      const post = d.parts.find((b) => b.id === id)!,
        { x, y } = project(cam, basis(cam), post.x, post.y, post.z, width, height);
      for (let n = 1; n <= 4; n++) d.fire(cam, fieldRay(cam, width, height, x / width, y / height), 'shot', n);
      assert.equal(d.hp(id), 0, `${id} at ${width} by ${height}`);
    }
    const mounted = d.parts.find((part) => part.mount === row + '-1')!;
    assert.equal(d.hp(mounted.id), 0);
    assert.equal(d.broken, 5, 'the two bearings bring down both panels and the case resting on them');
  }
});

test('a crater cuts the drawn ground and its own tile, never the land itself, a street or a yard', () => {
  const d = make(region),
    before = region.heights.slice();
  assert.equal(strike(d, 'earth', 0.2), 'Ground strike');
  const { x, z } = d.craters[0]!;
  assert.ok(Math.abs(d.grade(x, z) - region.height(x, z) + 0.36) < 1e-6);
  d.fire({ x, y: region.height(x, z) + 6, z }, [0, -1, 0], 'blast', 0.5);
  assert.equal(d.craters.length, 1);
  assert.ok(region.height(x, z) - d.grade(x, z) <= 0.361);
  const { extent } = gridOf(region),
    [i, j] = [Math.floor((x + extent) / 128), Math.floor((z + extent) / 128)];
  assert.ok(d.tileKey(i + (j * extent) / 64));
  let depth = 0;
  const pen = {
    box() {},
    rod() {},
    quad() {},
    tri() {},
    sprite() {},
    ground: (...points: Parameters<FieldG['ground']>) => {
      for (const [a, y, b] of points.slice(0, 3) as [number, number, number][])
        if (Math.hypot(a - x, b - z) < 1) depth = Math.max(depth, region.height(a, b) - y);
    },
  } as unknown as FieldG;
  groundTile(pen, region, paintField(region), 32 * i, 32 * j, 32, false, d.craters);
  assert.ok(depth > 0.31);
  assert.deepEqual(before, region.heights);
  d.reset();
  assert.equal(d.grade(x, z), region.height(x, z));
  const yard = region.outskirts[0]!,
    gate = plan.gates[0];
  for (const [a, b, c] of [p(gate.x, 20, gate.z - 30), [yard.x, yard.y + 20, yard.z] as const])
    d.fire({ x: a, y: b, z: c }, [0, -1, 0], 'blast', 2);
  assert.equal(d.craters.length, 0);
});

test('roadside cover breaks outside the cities of every terrain', () => {
  const shapes: Shape[] = [
    'Timberline',
    'Switchbacks',
    'Lava branches',
    'Archipelago',
    'Impact basin',
    'Rift canyon',
    'Sea cliffs',
  ];
  firsts.forEach((province, i) => {
    const made = generateRegion(province, 8127 + i, shapes[i]),
      d = make(made);
    assert.equal(strike(d, 'rail', 1, 'blast', deploy(made, 'Operations', 1)), 'Breached', province.id);
    const fallen = d.parts.filter((part) => !d.hp(part.id));
    assert.equal(fallen.filter((part) => part.kind === 'rail').length, 4, province.id);
    assert.equal(fallen.filter((part) => part.mount).length, 1, province.id);
    assert.equal(d.broken, 5, province.id);
  });
});

test('a walker stops at the wall and at a house, and passes through the breach', () => {
  const d = make(region);
  strike(d, 'breach', 1);
  const [id] = down(d),
    { x, y, z, yaw } = d.parts.find((b) => b.id === id)!;
  d.reset();
  const across = (k: number) => ({ x: x + Math.sin(yaw) * k, y, z: z + Math.cos(yaw) * k, yaw, pitch: 0 });
  const crossed = () => {
    const eye = walkEye(d, () => false, across(6), across(-6)),
      [a, b] = [local(eye.x, eye.z), local(across(-6).x, across(-6).z)];
    return Math.hypot(a.x - b.x, a.z - b.z) < 0.01;
  };
  assert.ok(!crossed());
  strike(d, 'breach', 2);
  assert.ok(crossed());
  const town = make(generateRegion(provinces[0], 7314)),
    home = town.parts.find((b) => b.id.startsWith('village-lot'))!,
    inside = walkEye(
      town,
      () => false,
      { ...across(0), x: home.x + 16, z: home.z },
      { ...across(0), x: home.x, z: home.z },
    );
  assert.ok(Math.hypot(inside.x - home.x, inside.z - home.z) > 2);
});

test('a survey tap finds the first permanent face without drilling through or damaging the bay behind it', () => {
  const area = new WebAssembly.Instance(field, {}).exports as unknown as {
    field_part(...args: number[]): number;
    field_fire(...args: number[]): number;
    field_contact(...args: number[]): number;
  };
  assert.equal(area.field_part(0, 2, -6, 5, 4, 1, 0, 0), 1);
  assert.equal(area.field_part(0, 2, -9, 5, 4, 1, 0, 1), 1);
  const ray = [0, 1.6, 0, 0, 0, -1];
  assert.equal(area.field_fire(...ray, 20, 0, 1, 0), 0);
  assert.equal(area.field_contact(...ray, 20), 5.5);
  assert.equal(area.field_contact(...ray, 5), -1);
  assert.equal(area.field_contact(0, 1.6, 0, 0, 0, NaN, 20), -1);
  assert.equal(area.field_fire(...ray, 20, 0, 2, 0), 0);
});

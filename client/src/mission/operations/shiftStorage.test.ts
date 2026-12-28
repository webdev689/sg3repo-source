import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containers, findsAt, pile, type Find } from '../../../../shared/missionPay.ts';
import { expeditionGround, screenId, type ExpeditionGround } from './expeditionGround.ts';
import { crosses, directions } from './expeditionPath.ts';
import { deck, opening, type Room } from './expeditionPlan.ts';
import { distance, type XZ } from './land.ts';
import { Bytes } from './missionGround.ts';
import { provinces } from './provinces.ts';
import { searchPoint } from './searchPlaces.ts';
import { cacheCover } from './shiftStorage.ts';
import { elevation, tier } from './shiftStrata.ts';

const open = { powered: true, recovered: true, shortcut: true };
const tripped = { ...open, incident: { job: 0 as const, intake: false, isolated: false, spent: true, age: 13 } };

function checkApproaches(ground: ExpeditionGround, room: Room, find: Find, path: ReturnType<typeof directions>) {
  const label = [ground.shift.seed, room.name, find.container].join(' / ');
  const y = deck + elevation(ground.shift, find.z);
  const solids = ground.parts
    .filter((p) => p.y - p.h / 2 < y + 1.84 && p.y + p.h / 2 > y + 0.2)
    .map(({ x, z, w, d, yaw }) => {
      // A fitting on an east or west wall has its wide axis along z.
      const c = Math.abs(Math.cos(yaw)),
        s = Math.abs(Math.sin(yaw));
      return { x, z, w: w * c + d * s, d: d * c + w * s };
    });
  function check(from: XZ, radius: number) {
    const way = path(from, find, open);
    assert.deepEqual(way.at(-1), [find.x, find.z], label);
    for (const [x, z] of way) {
      const to = { x, z };
      assert.ok(!solids.some((p) => crosses(p, from, to, radius)), label);
      from = to;
    }
  }
  check(room, 0.38);
  // Enter on each shoulder of every opening. A diagonal to an off-centre
  // cabinet can cut through the jamb even when the central aisle is clear.
  for (const side of room.opens)
    for (const offset of [0.25 - opening / 2, opening / 2 - 0.25]) {
      const x = side === 'W' ? 0.01 - room.w / 2 : side === 'E' ? room.w / 2 - 0.01 : offset;
      const z = side === 'N' ? 0.01 - room.d / 2 : side === 'S' ? room.d / 2 - 0.01 : offset;
      check({ x: room.x + x, z: room.z + z }, 0.23);
    }
}

function checkStores(ground: ExpeditionGround) {
  const { shift: plan, containers: stores, samples, parts, orders } = ground;
  const path = directions(plan);
  const all = [...plan.finds, ...stores];
  assert.equal(stores.length, 6 + plan.level);
  assert.deepEqual(new Set(stores.map((s) => s.container)), new Set(containers));
  const wire = new Bytes().finds(ground.secret ? [...all, ground.secret] : all).done();
  const vault = stores.find((v) => v.cache === 'vault');
  assert.equal(vault?.container, 'safe');
  assert.equal(stores.filter((v) => v.cache).length, stores.length - 1);
  const marked = cacheCover(plan);
  assert.equal(!!ground.secret, marked >= 0);
  if (ground.secret) {
    const bay = plan.rooms.find((r) => r.role === 'box')!;
    const cache = ground.secret;
    const host = parts[cache.solid!]!;
    assert.equal(host.kind, 'bay');
    assert.equal(host.id, screenId(bay.id, marked));
    assert.equal(cache.y, deck + elevation(plan, bay.z));
    assert.equal(cache.storey, tier(plan, bay.z) - 1);
    assert.ok(bay.cover.every((piece, i) => i === marked || !crosses(piece, bay, cache, 0.38)));
    assert.equal(cache.cache, 'hold');
    assert.deepEqual([cache.x, cache.z], [host.x, host.z]);
    assert.ok(all.every((f) => distance(f, cache) > 4.4));
  }
  assert.deepEqual(orders.subarray(-wire.length), wire);
  for (const kind of ['alloy', 'shards'] as const)
    assert.equal(plan.finds.filter((f) => f.kind === kind).length, findsAt(plan.level)[kind]);
  const cases = all.filter((f) => f.kind === 'weapon');
  assert.deepEqual(cases, [{ kind: 'weapon', count: pile.weapon, x: plan.box.x + 4, z: plan.box.z }]);
  assert.deepEqual(path(plan.landing, cases[0]!, { ...open, recovered: false }), []);
  assert.ok(path(plan.landing, cases[0]!, open).length);
  for (const find of stores) {
    const room = plan.rooms.find((r) => Math.abs(find.x - r.x) < r.w / 2 && Math.abs(find.z - r.z) < r.d / 2)!;
    assert.ok(room);
    assert.equal(samples.shut[samples.near(find)], 0);
    assert.ok(distance(find, room) > 5);
    assert.ok(all.every((other) => other === find || distance(other, find) > 4.4));
    const y = deck + elevation(plan, find.z);
    assert.equal(y, deck + elevation(plan, room.z));
    if (find.container === 'crate' || find.container === 'satchel') {
      assert.equal(find.solid, undefined);
    } else {
      assert.ok(find.solid !== undefined);
      const part = parts[find.solid]!;
      assert.equal(part.storage, find.container);
      assert.equal(part.yaw, find.yaw);
      assert.equal(part.storageY, y);
      assert.equal(find.y, y);
      assert.equal(part.storey, tier(plan, find.z) - 1);
      assert.equal(find.storey, part.storey);
      assert.ok(Math.abs(part.y - part.h / 2 - y) < 0.001);
      assert.deepEqual(searchPoint(part.x, part.z, part.yaw), { x: find.x, z: find.z });
    }
    for (const locks of [open, tripped]) {
      assert.deepEqual(path(plan.landing, find, locks).at(-1), [find.x, find.z]);
      assert.deepEqual(path(find, plan.exit, locks).at(-1), [plan.exit.x, plan.exit.z]);
    }
    checkApproaches(ground, room, find, path);
  }
}

// Include the crowded safe wall on survey 3179 and all four assignments.
for (const seed of [0, 1, 2, 12, 19, 29, 51, 3179]) {
  test('survey ' + seed + ' keeps its search points reachable as difficulty adds stores', () => {
    const world = provinces[seed % provinces.length]!;
    let previous: readonly Find[] = [];
    for (let level = 0; level < 5; level++) {
      const ground = expeditionGround(world, seed, level);
      checkStores(ground);
      assert.deepEqual(ground.containers.slice(0, previous.length), previous);
      previous = ground.containers;
    }
  });
}

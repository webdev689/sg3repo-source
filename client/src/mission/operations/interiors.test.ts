import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { breakable, bulk, lotOf, solids, standsAt, type Solid } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity, type Form } from './cityPlan.ts';
import { colony } from './colony.ts';
import { whole } from './drawnForTests.ts';
import { drawTown } from './hamlets.ts';
import { planHold } from './holdPlan.ts';
import { cityRoom, townRoom, type Room } from './interiors.ts';
import type { FieldPart } from './fieldDamage.ts';
import type { Region } from './regions.ts';
import { OpenGround } from './sortiePlan.ts';
import { atDoor, searchPlaces } from './searchPlaces.ts';
import { siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';
import type { Lot, LotKind } from './townPlan.ts';

/** A street-to-room ray in the triangles actually submitted, looking for a facade left across the doorway. */
function through(mesh: readonly number[], front: number, door: number, name: string) {
  for (const y of [0.6, 1.65])
    for (const x of [door - 0.28, door + 0.28]) {
      for (let i = 0; i < mesh.length; i += 3 * FLOATS) {
        const a = i,
          b = i + FLOATS,
          c = i + 2 * FLOATS;
        const u = mesh[b]! - mesh[a]!,
          v = mesh[b + 1]! - mesh[a + 1]!,
          w = mesh[c]! - mesh[a]!,
          h = mesh[c + 1]! - mesh[a + 1]!;
        const det = u * h - v * w;
        if (Math.abs(det) < 1e-9) continue;
        const dx = x - mesh[a]!,
          dy = y - mesh[a + 1]!;
        const j = (dx * h - dy * w) / det,
          k = (dy * u - dx * v) / det;
        if (j < 0 || k < 0 || j + k > 1) continue;
        const z = (1 - j - k) * mesh[a + 2]! + j * mesh[b + 2]! + k * mesh[c + 2]!;
        assert.ok(Math.abs(z - front) > 1.35, name + ' closed at ' + [x, y, z].join());
      }
    }
}

const doorOf = (room: Room) => (room.dock ? (room.door + 6) / 4 : 0);

/** A full-width soldier reaches the spine of the room through the opening, even beside an intact shutter. */
function walk(parts: readonly Solid[], room: Room, name: string) {
  const front = room.z + room.d / 2,
    door = doorOf(room);
  const check = (x: number, z: number, feet = 0) => {
    for (const [a, b, w, d, low, high] of parts) {
      if (high < feet + 0.3 || low > feet + 1.85) continue;
      assert.ok(
        Math.abs(x - a) > w / 2 + 0.4 || Math.abs(z - b) > d / 2 + 0.4,
        name + ' blocked at ' + [x, z].join() + ' by ' + [a, b, w, d].join(),
      );
    }
  };
  if (room.dock) assert.ok(door > 3.45, name);
  for (let z = front + 1; z > front - 1.33; z -= 0.15) check(door, z);
  for (let x = door; x > 0; x -= 0.15) check(x, front - 1.2);
  for (let z = front - 1.2; z > room.z - room.d / 2 + 2.4; z -= 0.15) check(0, z);
  // A setback may put the upstairs locker over a workstation on another floor. Probe each
  // approach in its actual vertical band, all the way from the central aisle to the search point.
  const stores = parts.filter((part) => part.storage);
  assert.ok(stores.length, name);
  for (const [x, z, , , feet] of stores) for (let step = 0; step <= 8; step++) check((x * step) / 8, z + atDoor, feet);
}

test('a soldier walks into each standing city and defence building and can stand at its storage', () => {
  const seen = new Set<Form>();
  for (const plan of [planCity(7242), planCity(51), planHold(101), planHold(127)])
    for (const b of plan.blocks.flatMap((block) => block.buildings)) {
      const room = cityRoom(b);
      if (!room) continue;
      const name = b.form + ' ' + b.id;
      walk(solids(b), room, name);
      const changes = breakable(b);
      if (changes)
        walk(
          changes.pieces.filter(([, stages]) => standsAt(stages, 1)).map(([part]) => part),
          room,
          name + ' torn',
        );
      if (seen.has(b.form)) continue;
      seen.add(b.form);
      for (const level of [0, 1] as const) {
        const mesh = capture((g) => drawLot(colony(siteKit(g, 0, 0, 0, 0, b.seed), 'storm'), b, level));
        through(mesh, room.z + room.d / 2, doorOf(room), name);
      }
    }
  assert.deepEqual([...seen].sort(), ['office', 'plant', 'row', 'shed', 'slab', 'spire', 'tower']);
});

test('town interiors keep their approach through the first stage of damage and lose storage on collapse', () => {
  const kinds: LotKind[] = ['cottage', 'terrace', 'store', 'workshop', 'hall', 'tower', 'cabin'];
  for (const kind of kinds) {
    const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed: 33, broken: false };
    const room = townRoom(lot, bulk(kind))!;
    walk(whole(lot), room, kind);
    const changes = lotOf(lot);
    if (changes) {
      walk(
        changes.pieces.filter(([, stages]) => standsAt(stages, 1)).map(([part]) => part),
        room,
        kind + ' torn',
      );
      assert.ok(!changes.pieces.some(([part, stages]) => part.storage && standsAt(stages, 2)));
    }
    for (const stage of [0, 1] as const) {
      if (stage && !changes) continue;
      const mesh = capture((g) =>
        drawTown(
          colony(siteKit(g, 0, 0, 0, 0, 3), 'storm'),
          { lots: [lot], lanes: [], radius: 20 },
          false,
          false,
          () => stage,
        ),
      );
      through(mesh, room.d / 2, 0, kind);
    }
  }
});

test('a road cabin has a passage from the service yard to its back wall', () => {
  const mesh = capture((g) => siteKit(g, 0, 0, 0, 0, 7).cabin(0, 0, 0xffffff));
  through(mesh, 2.35, 0, 'road cabin');
});

const flat = (parts: FieldPart[], reach: number) => {
  const region = { radius: 400, height: () => 1, bed: () => 1, trails: [], roads: [] } as unknown as Region;
  const here = { x: 0, z: 0 };
  const ground = new OpenGround(region, here, parts, reach);
  ground.flood(ground.near(here), 1, 2);
  return ground;
};
const locker = (id: string, x: number, z: number): FieldPart => ({
  id,
  x,
  z: z - atDoor,
  y: 2.07,
  w: 1.26,
  d: 0.8,
  h: 2.14,
  yaw: 0,
  kind: 'shell',
  paint: 0,
  storage: 'locker',
});

test('a rotated wall between a locker and the nearest connected sample blocks its last stride', () => {
  const part = locker('room-1', 0.98, 0.98);
  part.yaw = Math.PI;
  part.z = 0.98 + atDoor;
  const wall: FieldPart = {
    id: 'wall',
    x: 0.49,
    z: 0.49,
    w: 55,
    d: 0.16,
    h: 3,
    y: 2.5,
    yaw: Math.PI / 4,
    kind: 'shell',
    paint: 0,
  };
  assert.equal(searchPlaces(flat([part], 24), [part], [], [], 1).length, 1);
  const ground = flat([part, wall], 24);
  assert.equal(ground.room[ground.near({ x: 0.98, z: 0.98 })], 2);
  assert.equal(searchPlaces(ground, [part, wall], [], [], 1).length, 0);
});

test('a blocked first drawer cannot crowd another room out of a full city', () => {
  const parts: FieldPart[] = [];
  for (let n = 0; n < 200; n++) {
    const x = (n % 20) * 16 - 152,
      z = Math.floor(n / 20) * 10 - 45;
    parts.push(locker('room-' + n + '-0', x, z), locker('room-' + n + '-1', x + 6, z));
  }
  const ground = flat(parts, 200);
  const found = searchPlaces(ground, parts, [], [], 12, ({ x, z }) => z !== 5 || x % 16 !== 8);
  assert.equal(found.length, 390);
  assert.equal(new Set(found.map(({ x, z }) => Math.floor((x + 152) / 16) + '/' + z)).size, 200);
});

test('every authored storey has independent storage even over a wall, a lower fitting or a reserved sample', () => {
  const parts = Array.from({ length: 5 }, (_, storey) => ({
    ...locker('tower-' + storey, 0, 0),
    storey,
    storageY: 1 + storey * 3.2,
    y: 2.07 + storey * 3.2,
    building: 'tower',
  }));
  const ground = flat(parts, 24);
  const here = { x: 0, z: 0 };
  ground.room[ground.near(here)] = 0;
  const found = searchPlaces(ground, parts, [], [here], 9);
  assert.deepEqual(
    found.map(({ storey, y, solid }) => [storey, y, solid]),
    [
      [0, 1, 0],
      [1, 4.2, 1],
      [2, 7.4, 2],
      [3, 10.6, 3],
      [4, 13.8, 4],
    ],
  );
});

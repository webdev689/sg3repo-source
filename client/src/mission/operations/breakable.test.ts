import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { breakable, bulk, lotOf, solids, standsAt, type Piece, type Solid, type Stage } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity } from './cityPlan.ts';
import { colony } from './colony.ts';
import { sinking, sunk } from './comingDown.ts';
import { fieldParts, FieldWear, type FieldPart, type Snapshot } from './fieldDamage.ts';
import { MissionField } from './missionField.ts';
import { cityFloors, floorSolids, townFloors } from './storeys.ts';
import { drawTown } from './hamlets.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { insetKit, siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';
import { beside } from './townCover.ts';
import { size, type Lot, type LotKind } from './townPlan.ts';

const region = generateRegion(provinces[5], 7242, 'Fallen city');
const parts = fieldParts(region);
const byName = new Map<string, FieldPart[]>();
for (const part of parts) if (part.built) byName.set(part.built.of, [...(byName.get(part.built.of) ?? []), part]);
const buildings = [...byName.values()];

/** Whether a point is over a solid seen from above. */
const over = ({ x, z, w, d, yaw }: FieldPart, px: number, pz: number, by = 0) => {
  const [u, v, c, s] = [px - x, pz - z, Math.cos(yaw), Math.sin(yaw)];
  return Math.abs(u * c - v * s) <= w / 2 + by && Math.abs(u * s + v * c) <= d / 2 + by;
};
const corners = ({ x, z, w, d, yaw }: FieldPart) =>
  [-1, 1].flatMap((i) =>
    [-1, 1].map((j) => {
      const [u, v, c, s] = [(i * w) / 2, (j * d) / 2, Math.cos(yaw), Math.sin(yaw)];
      return [x + u * c + v * s, z - u * s + v * c] as const;
    }),
  );

test('what a building comes down to stays inside its old walls and leaves a way through', () => {
  assert.ok(buildings.length > 200, String(buildings.length));
  let fell = 0;
  for (const pieces of buildings) {
    const { of, make } = pieces[0]!.built!,
      at = (stage: Stage) => pieces.filter(({ built }) => standsAt(built!.stages, stage)),
      [whole, torn, down] = [at(0), at(1), at(2)],
      foot = pieces[0]!.y - pieces[0]!.h / 2,
      top = (some: FieldPart[]) => Math.max(...some.map(({ y, h }) => y + h / 2)) - foot;
    assert.ok(whole.length && torn.length && (make.stays || down.length), of);
    assert.ok(top(torn) <= top(whole) + 1e-9, of);
    for (const piece of [...torn, ...down])
      for (const [x, z] of corners(piece))
        assert.ok(
          whole.some((wall) => over(wall, x, z, 0.02)),
          of,
        );
    if (make.stays || make.metal) continue;
    fell++;
    assert.ok(top(down) < top(whole) * 0.75, of);
    // Somewhere along its front a soldier walks straight through where it stood.
    const wall = whole.reduce((a, b) => (a.w * a.d > b.w * b.d ? a : b)),
      [c, s] = [Math.cos(wall.yaw), Math.sin(wall.yaw)];
    const clear = Array.from({ length: 41 }, (_, i) => (i / 40 - 0.5) * (wall.w - 0.8)).some((u) =>
      Array.from({ length: 41 }, (_, j) => (j / 40 - 0.5) * wall.d).every(
        (v) => !down.some((piece) => over(piece, wall.x + u * c + v * s, wall.z - u * s + v * c, 0.38)),
      ),
    );
    assert.ok(clear, of + ' leaves no way through');
  }
  assert.ok(fell > 60, String(fell));
});

/** The highest corner of what is drawn within a disc. */
function highest(data: readonly number[], [x, z, r]: readonly [number, number, number]) {
  let top = -Infinity;
  for (let i = 0; i < data.length; i += FLOATS)
    if (Math.hypot(data[i]! - x, data[i + 2]! - z) < r) top = Math.max(top, data[i + 1]!);
  return top;
}

test('a ruin is drawn where the rules have it: a stump, a bank to fire over, and a strip to walk', () => {
  const plan = planCity(7242);
  for (const b of plan.blocks.flatMap((k) => k.buildings)) {
    const breaks = breakable(b);
    if (!breaks || breaks.make.stays) continue;
    const draw = (stage: Stage, level: 0 | 1 | 2 = 0) =>
      capture((g) => drawLot(colony(siteKit(g, 0, 0, 0, 0, b.seed), 'storm'), b, level, stage));
    const [[stump], [bank]] = breaks.pieces.slice(-2) as unknown as [[number[]], [number[]]];
    const kit = siteKit({} as never, 0, 0, 0, 0, b.seed);
    const place = (x: number, r: number) => [kit.mirror * x, 0, r] as const;
    for (const level of [0, 1, 2] as const) {
      const ruin = draw(2, level);
      assert.ok(highest(ruin, place(stump[0]!, stump[2]!)) >= stump[5]! - 0.4, `${b.id} at ${level} has no stump`);
      const strip = Math.sign(bank[0]!) * b.w * 0.42;
      if (!level) assert.ok(highest(ruin, place(strip, 0.5)) < 0.55, `${b.id} is in the way`);
    }
    const [was, torn, down] = ([0, 1, 2] as const).map((stage) => highest(draw(stage), [0, 0, 200]));
    assert.ok(torn! <= was! + 2 && down! < was!, `${b.id}: ${was}, ${torn}, ${down}`);
  }
});

test('a home torn open or down is its own walls cut lower, and never drawn over what it was', () => {
  for (const kind of Object.keys(size) as LotKind[]) {
    if (kind === 'garden' || kind === 'truck') continue;
    const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed: 71, broken: false };
    const draw = (stage: Stage, far = false) =>
      capture((g) =>
        drawTown(
          colony(siteKit(g, 0, 0, 0, 0, 5), 'spore'),
          { radius: 30, lanes: [], lots: [lot] },
          false,
          far,
          () => stage,
        ),
      );
    if (!lotOf(lot)) continue;
    const all: readonly [number, number, number] = [0, 0, 40],
      [whole, torn, down] = [draw(0), draw(1), draw(2)].map((mesh) => highest(mesh, all)) as [number, number, number];
    assert.ok(torn <= whole + 0.8 && down <= torn + 0.8, `${kind}: ${whole}, ${torn}, ${down}`);
    assert.ok(draw(2).every(Number.isFinite) && draw(2, true).length > 0, kind);
  }
});

test('a building sinks into the ground and is gone when all of it is under', () => {
  assert.equal(sunk(0, 30), 0);
  assert.equal(sunk(9, 30), null);
  let last = -1;
  for (let t = 0; t < 3; t += 0.1) {
    const drop = sunk(t, 40)!;
    assert.ok(drop >= last);
    last = drop;
  }
  const at = (drop: number) =>
    highest(
      capture((g) =>
        insetKit(siteKit(g, 0, 0, 0, 0, 3), 0, 0, 0, 3, 0, sinking(drop, 0.1)).box(0, 15, 0, 10, 30, 10, 0x777777),
      ),
      [0, 0, 60],
    );
  assert.ok(Math.abs(at(0) - 30) < 1);
  assert.ok(Math.abs(at(12) - 18) < 1.2);
  assert.equal(at(31), -Infinity);
});

test('the page has each solid up or down as the rules say its building is', () => {
  const wear = new FieldWear(region, parts),
    pieces = buildings.find(([first]) => !first!.built!.make.stays)!,
    first = parts.indexOf(pieces[0]!);
  const snap = (stage: Stage): Snapshot => ({
    parts: [],
    craters: [],
    buildings: [{ id: first, stage, at: 3, dx: 1, dz: 0 }],
  });
  const standing = () => pieces.map((part) => wear.stands(part));
  const wanted = (stage: Stage) => pieces.map(({ built }) => standsAt(built!.stages, stage));
  assert.deepEqual(standing(), wanted(0));
  for (const stage of [1, 2] as const) {
    wear.take(snap(stage), 3);
    assert.deepEqual(standing(), wanted(stage));
    assert.deepEqual(wear.down.get(pieces[0]!.built!.of), { stage, was: stage - 1, at: 3, dx: 1, dz: 0 });
  }
  const { version } = wear;
  wear.take(snap(2), 4);
  assert.equal(wear.down.get(pieces[0]!.built!.of)!.at, 3, 'it falls once');
  assert.equal(wear.version, version);
  wear.reset();
  assert.deepEqual(standing(), wanted(0));
  assert.ok(wear.version > version);
});

test('the sun’s shadows are drawn again for what breaks and what is dug, and not for a scar', () => {
  const wear = new FieldWear(region, parts),
    rail = parts.findIndex(({ kind }) => kind === 'rail'),
    house = parts.findIndex(({ built }) => built && !built.make.stays);
  let land: Snapshot = { parts: [], craters: [], buildings: [] };
  const shows = (change: Partial<Snapshot>) => {
    const { version } = wear;
    wear.take((land = { ...land, ...change }), 1);
    return wear.version !== version;
  };
  const hit = (hp: number) => ({ parts: [{ id: rail, hp, scar: 0.4, dx: 1, dz: 0, at: 1 }] });
  const pit = { x: 3, z: 4, radius: 2.6, depth: 0.36 };
  assert.deepEqual([3, 2, 1].map(hit).map(shows), [false, false, false]);
  assert.ok(shows(hit(0)));
  assert.ok(!shows({}));
  assert.ok(shows({ craters: [pit] }) && shows({ craters: [{ ...pit, depth: 0.72 }] }));
  assert.ok(shows({ buildings: [{ id: house, stage: 1, at: 1, dx: 1, dz: 0 }] }));
  assert.ok(!shows({}));
});

/** Geometry and tags on both sides of a break, accounting for repeated parts and their positions in the wire list. */
function checkStages(name: string, pieces: readonly Piece[], whole: Solid[], torn: Solid[]) {
  const key = (p: Solid) => JSON.stringify([p, p.storage, p.storey, p.stair, p.ceiling]);
  const standing = (stage: Stage) => pieces.filter(([, mask]) => standsAt(mask, stage)).map(([p]) => p);
  assert.deepEqual(standing(0), whole, name);
  assert.deepEqual(standing(1).map(key).sort(), torn.map(key).sort(), name);
  assert.ok(
    pieces.some(([, mask]) => standsAt(mask, 0) && !standsAt(mask, 1)),
    name + ' never opens',
  );
  for (const [index, source] of whole.entries()) {
    if (!source.storage) continue;
    const survives = torn.some((p) => p.storage && p.storey === source.storey);
    assert.equal(standsAt(pieces[index]![1], 1), survives, name + ' source ' + index);
  }
  assert.ok(!standing(2).some((p) => p.stair || p.storage || p.ceiling), name);
}

test('a breach keeps every surviving source at its original index, including behind a removed sill', () => {
  const checked = new Set<string>();
  for (const b of planCity(7242).blocks.flatMap((k) => k.buildings)) {
    if (b.damage >= 2) continue;
    const broken = breakable(b);
    if (!broken) continue;
    const torn = { ...b, damage: 2 as const };
    const floors = cityFloors(torn);
    const name = b.form + ' ' + b.id;
    checkStages(name, broken.pieces, solids(b), solids(torn));
    assert.equal(floors.at(-1)!.slab.length, 2, name);
    assert.ok(
      floors[0]!.windows.some((w) => !w.sill),
      name,
    );
    if (b.dock) assert.ok(broken.make.stays, name);
    checked.add(b.dock ? 'dock' : b.form);
  }
  assert.deepEqual([...checked].sort(), ['dock', 'office', 'row', 'shed', 'slab', 'tower']);
  for (const kind of ['store', 'workshop', 'cottage', 'cabin', 'terrace'] as const) {
    const lot: Lot = { kind, seed: 123, x: 0, z: 0, spin: 0, broken: false };
    const whole = townFloors(lot, bulk(kind)),
      torn = townFloors(lot, bulk(kind), true);
    checkStages(kind, lotOf(lot)!.pieces, [...floorSolids(whole), ...beside(lot)], floorSolids(torn));
    assert.equal(torn.length, 1);
    assert.equal(torn[0]!.slab.length, 0);
  }
});

test('a shutter stays separately breakable and a corrected room snapshot restores missing pieces', () => {
  const gate = parts.findIndex((p) => p.id.startsWith('shutter-') && p.building && byName.has(p.building));
  assert.ok(gate >= 0);
  const dock = byName.get(parts[gate]!.building!)!;
  const first = parts.indexOf(dock[0]!);
  const gap = parts.indexOf(dock.find((p) => p.built!.stages === 1)!);
  assert.ok(gap >= 0 && !parts[gate]!.built);
  const field = new MissionField({} as never, {
    region,
    parts,
    facing: 0,
    orders: new Uint8Array(),
    land: new Uint8Array(),
  });
  const show = (open: boolean, broken: boolean) => {
    const hit = { dx: 1, dz: 0, at: 2 };
    const changes = open ? [{ id: gate, hp: 0, scar: 0, ...hit }] : [];
    const damaged = broken ? [{ id: first, stage: 1 as const, left: 3, ...hit }] : [];
    field.follow({ t: 2, craters: [], land: { print: 1, parts: changes, buildings: damaged } });
    assert.equal(field.stands(gap), !broken);
    assert.equal(field.stands(gate), !open);
    assert.ok(field.stands(first));
  };
  show(false, true);
  show(true, true);
  show(true, false);
  show(false, false);
});

test('debris starts at the lost parts, staggering the sill and roof without disturbing a surviving solid', () => {
  class Probe extends FieldWear {
    bursts() {
      return Array.from(this.effects.entries());
    }
  }
  const wear = new Probe(region, parts);
  const block = buildings.find((ps) => ps.some((p) => p.stair) && ps.some((p) => p.ceiling && p.built!.stages === 1))!;
  const id = parts.indexOf(block[0]!);
  wear.take({ parts: [], buildings: [{ id, stage: 1, at: 9, dx: 1, dz: 0 }], craters: [] }, 9);
  const bursts = wear.bursts();
  assert.equal(bursts.length, 3);
  let last = 8,
    y = -Infinity;
  for (const [index, { at, e }] of bursts) {
    const from = parts[index]!;
    assert.equal(from.built!.stages, 1);
    assert.deepEqual([e.x, e.y, e.z], [from.x, from.y, from.z]);
    assert.ok(at > last && e.y >= y);
    last = at;
    y = e.y;
  }
  assert.ok(parts[bursts.at(-1)![0]]!.ceiling);
});

/** Intersect a vertical line with the drawn triangles. Even a single uncut sheet across the opening hides the sky. */
function roofOver(mesh: number[], x: number, z: number, ceiling: number) {
  for (let i = 0; i < mesh.length; i += 3 * FLOATS) {
    const j = i + FLOATS,
      k = j + FLOATS;
    if (Math.max(mesh[i + 1]!, mesh[j + 1]!, mesh[k + 1]!) < ceiling) continue;
    const edge = (a: number, b: number) => (mesh[a]! - x) * (mesh[b + 2]! - z) - (mesh[a + 2]! - z) * (mesh[b]! - x);
    const a = edge(j, k),
      b = edge(k, i),
      c = edge(i, j),
      area = a + b + c;
    if (Math.abs(area) < 1e-9 || (Math.min(a, b, c) < 0 && Math.max(a, b, c) > 0)) continue;
    const at = (mesh[i + 1]! * a + mesh[j + 1]! * b + mesh[k + 1]! * c) / area;
    if (at >= ceiling) return true;
  }
  return false;
}

test('a torn city roof keeps shelter to the rear and the open corner shows the floor below', () => {
  const seen = new Set<string>();
  for (const b of planCity(7242).blocks.flatMap((k) => k.buildings)) {
    const name = b.dock ? 'dock' : b.form;
    if (seen.has(name) || b.damage >= 2 || !breakable(b)) continue;
    seen.add(name);
    const roof = cityFloors({ ...b, damage: 2 }).at(-1)!;
    const { w, d, z } = roof.room;
    const y = roof.slab[0]![4] - 0.02;
    for (const level of [0, 1] as const) {
      let mirror = 1;
      const mesh = capture((g) => {
        const lot = colony(siteKit(g, 0, 0, 0, 0, b.seed), 'storm');
        mirror = lot.mirror;
        drawLot(lot, b, level, 1);
      });
      assert.ok(roofOver(mesh, mirror * w * 0.24, z - d * 0.24, y), name + ' lost its entire roof');
      assert.ok(!roofOver(mesh, mirror * w * 0.24, z + d * 0.24, y), name + ' has a false ceiling at level ' + level);
    }
  }
  assert.equal(seen.size, 6);
  for (const kind of ['store', 'workshop', 'cottage', 'cabin', 'terrace'] as const) {
    const lot: Lot = { kind, seed: 71, x: 0, z: 0, spin: 0, broken: false };
    const [lower] = townFloors(lot, bulk(kind), true);
    const mesh = capture((g) =>
      drawTown(
        colony(siteKit(g, 0, 0, 0, 0, 5), 'spore'),
        { lots: [lot], lanes: [], radius: 30 },
        false,
        false,
        () => 1,
      ),
    );
    assert.ok(!roofOver(mesh, 0.45, 0.55, lower!.room.height), kind + ' still covered');
  }
});

test('a falling shell cannot intrude into an occupied storey through its torn roof', () => {
  const mesh = capture((g) => {
    const kit = insetKit(siteKit(g, 0, 0, 0, 0, 3), 0, 0, 0, 3, 0, sinking(1, 0.13, 4));
    kit.box(0, 5, 0, 18, 3, 12, 0x888888);
    kit.bar([0, 0, 0], [0, 8, 3], 0.08, 0x777777);
    kit.tri([0, 2, 1], [3, 9, 1], [1, 6, 4], 0x777777);
    kit.quad([-2, 1, 0], [-2, 8, 0], [2, 8, 0], [2, 1, 0], 0x777777);
  });
  assert.ok(highest(mesh, [0, 0, 20]) >= 7);
  for (let i = 1; i < mesh.length; i += FLOATS) assert.ok(mesh[i]! >= 4 - 1e-6);
});

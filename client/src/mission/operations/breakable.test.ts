import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATS } from '../render/geometry.ts';
import { breakable, standsAt, type Stage } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity } from './cityPlan.ts';
import { colony } from './colony.ts';
import { sinking, sunk } from './comingDown.ts';
import { fieldParts, FieldWear, type FieldPart, type Snapshot } from './fieldDamage.ts';
import { drawTown } from './hamlets.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { insetKit, siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';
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
    if (!parts.length) continue;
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

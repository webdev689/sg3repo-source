import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalHull, drumAngle, flagshipHull, type HullFace, type Point } from './capitalHulls.ts';

test('each opening vessel keeps its section count, drive sockets and bow in the three cached views', () => {
  // Nondegenerate plates in the opening renderer, plus the mast stays and running lights.
  const counts = [6816 + 556, 7472 + 360, 6868 + 1648, 4956 + 184];
  for (const [index, count] of counts.entries()) {
    const full = flagshipHull(index);
    assert.equal(full.faces.length, count);
    assert.equal(full.engines.length, index === 0 ? 6 : 5);
    assert.equal(flagshipHull(index), full);
    for (const far of [false, true]) {
      const sky = capitalHull(index, far);
      assert.equal(capitalHull(index, far), sky);
      assert.ok(sky.faces.length < (far ? 1400 : 4100));
      assert.ok(sky.faces.length < (far ? capitalHull(index) : full).faces.length);
      assert.equal(sky.engines.length, full.engines.length);
      for (const [i, { at: position, color }] of sky.engines.entries()) {
        const drive = full.engines[i]!;
        assert.equal(color, drive.color);
        assert.ok(position[0] < -14);
        assert.deepEqual(position, drive.at);
      }
    }
    for (const mesh of [full, capitalHull(index), capitalHull(index, true)]) {
      let nose = -Infinity,
        stern = Infinity;
      for (const { a, b, c: third, color } of mesh.faces) {
        for (const point of [a, b, third]) {
          assert.ok(point.every(Number.isFinite));
          nose = Math.max(nose, point[0]);
          stern = Math.min(stern, point[0]);
        }
        assert.match(color, /^#[0-9a-f]{6}$/i);
      }
      // All bow plates cover the leading chart section. Beyond it, the grille, lamps and
      // observation collar are finer than a pixel in the sky. Only the portrait retains them all.
      assert.ok(nose > 15.5 && nose <= 16.000001);
      assert.ok(Math.abs(stern + 16) < 0.000001);
      if (mesh === full) assert.ok(Math.abs(nose - 16) < 0.000001);
    }
  }
  assert.throws(() => flagshipHull(4), RangeError);
});

test('drive plates can go dark without extinguishing the bridge or running lights', () => {
  for (let faction = 0; faction < 4; faction++) {
    const full = flagshipHull(faction);
    assert.ok(full.faces.some((face) => face.lit && !face.drive && face.a[0] > 0));
    for (const hull of [full, capitalHull(faction), capitalHull(faction, true)]) {
      const plates = hull.faces.filter((face) => face.drive);
      assert.ok(plates.every((face) => face.lit && face.a[0] < -11));
      for (const { at: centre, radius } of hull.engines) {
        assert.ok(plates.some(({ a }) => Math.hypot(a[0] - centre[0], a[1] - centre[1], a[2] - centre[2]) < radius));
      }
    }
  }
});

test('no broad end plate lies in one plane with another of a different colour, or they would flicker', () => {
  /** Along the hull, over zero where the point is on the face; at its middle, two thirds of the face's area. */
  const inside = ([, y, z]: Point, { a, b, c }: HullFace) => {
    const turn = (from: Point, end: Point) => (end[1] - from[1]) * (z - from[2]) - (end[2] - from[2]) * (y - from[1]);
    const turns = [turn(a, b), turn(b, c), turn(c, a)];
    return Math.max(Math.min(...turns), -Math.max(...turns));
  };
  for (let faction = 0; faction < 4; faction++)
    for (const far of [false, true]) {
      const ends = capitalHull(faction, far).faces.filter(
        ({ a, b, c }) => Math.abs(a[0] - b[0]) + Math.abs(a[0] - c[0]) < 1e-6,
      );
      for (const face of ends) {
        const { a, b, c } = face;
        const middle = a.map((along, i) => (along + b[i]! + c[i]!) / 3) as Point;
        // From three square units a plate is broad enough to be seen from where the hulls pass.
        if (inside(middle, face) < 2) continue;
        for (const other of ends)
          if (Math.abs(other.a[0] - a[0]) < 1e-3 && inside(middle, other) > 0) assert.equal(other.color, face.color);
      }
    }
});

test('the two moving habitats belong only to the Saturnian ark and turn against each other', () => {
  for (let faction = 0; faction < 4; faction++) {
    for (const model of [flagshipHull(faction), capitalHull(faction), capitalHull(faction, true)]) {
      const directions = new Set(model.faces.map((face) => face.drum ?? 0));
      assert.deepEqual(directions, new Set(faction === 2 ? [-1, 0, 1] : [0]));
    }
  }
  assert.equal(drumAngle(4.8, 1), Math.PI / 2);
  assert.equal(drumAngle(4.8, -1), -Math.PI / 2);
  assert.equal(drumAngle(19.2, 1), 0);
});

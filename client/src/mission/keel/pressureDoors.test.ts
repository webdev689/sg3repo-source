import assert from 'node:assert/strict';
import { test } from 'node:test';
import { behindSeal, jambs, pressureDoors, pressureMotors, throughDoors } from './pressureDoors.ts';
import { viewOf } from './frame.ts';

test('two independent pairs fit in the original view block and own distinct instance selectors', () => {
  assert.deepEqual(
    pressureDoors.map(({ slide }) => slide),
    [1, 2, 3, 4],
  );
  const view = viewOf({ eye: [0, 1, 2], pitch: 0, yaw: 0, hfov: 90, gaps: [0.25, 1.5] }, 720, 400, 1);
  assert.equal(view.byteLength, 80);
  assert.deepEqual([...view.slice(18)], [0.25, 1.5]);
});

test('a leaf opens ahead of a walker, holds through a second crossing, then closes once', () => {
  const drive = pressureMotors();
  const events: boolean[] = [];
  const peek = (dt: number, ...z: number[]) =>
    drive(
      dt,
      z.map((z) => ({ x: 0.75, z })),
      (_, up) => events.push(up),
    );
  assert.deepEqual(peek(0, 0), [0, 0]);
  const crack = peek(0.1, 2.5);
  assert.ok(crack[1] > 0 && crack[1] < 1);
  assert.deepEqual(peek(0.02, 5.1), [0, 1.54], 'late arrival has immediate clearance');
  assert.deepEqual(peek(0.75, 9), [0, 1.54]);
  assert.deepEqual(peek(0.2, 9, 4.9), [0, 1.54]);
  assert.deepEqual(peek(0.8), [0, 1.54]);
  assert.ok(peek(0.1)[1] < 1.54);
  assert.deepEqual(peek(0.7), [0, 0]);
  assert.deepEqual(events, [true, false]);
});

test('both sides of each threshold hide text and protect the full walking width', () => {
  for (const z of jambs)
    for (const dir of [-1, 1]) {
      const eye = { x: 0.9, z: z + dir * 3 },
        actor = { x: 0.9, z: z - dir * 3 };
      assert.ok(!throughDoors(eye, actor, [0, 0]));
      assert.ok(!throughDoors(eye, actor, [0.45, 0.45]));
      assert.ok(throughDoors(eye, actor, [1.54, 1.54]));
      const motor = pressureMotors();
      for (let i = 0; i < 200; i++) {
        const distance = 5 - i * 0.05;
        const gaps = motor(1 / 120, [{ x: 1.19, z: z + dir * distance }]);
        if (Math.abs(distance) < 0.8) assert.equal(gaps[z < 0 ? 0 : 1], 1.54);
      }
    }
  assert.ok(!throughDoors({ x: 0, z: -8 }, { x: 0, z: 7 }, [1.54, 0]));
  assert.ok(throughDoors({ x: 0, z: 1 }, { x: 1, z: 3 }, [0, 0]));
});

test('a slow frame charges only time past the hold to closing, and a bad sample cannot jam either leaf', () => {
  const held = (steps: number) => {
    const drive = pressureMotors();
    const person = { x: 0, z: jambs[1] };
    assert.deepEqual(drive(0, [{ x: NaN, z: NaN }, person]), [0, 1.54]);
    assert.deepEqual(drive(NaN, []), [0, 1.54]);
    for (let i = 0; i < steps; ++i) drive(1.16 / steps, []);
    return drive(0, [])[1];
  };
  for (const steps of [1, 2, 60, 144]) assert.ok(Math.abs(held(steps) - 0.77) < 1e-8);
});

test('oblique lines must clear both faces of the hatch, even from the sill', () => {
  const z = jambs[0];
  const eye = { x: 1.44, z: z - 1 };
  const head = { x: -0.56, z: z + 1 };
  assert.equal(throughDoors(eye, head, [0.45, 0]), false);
  assert.equal(throughDoors(head, eye, [0.5, 0]), true);
  assert.equal(throughDoors({ x: 0, z }, { x: 1, z }, [0.5, 0]), false);
  assert.equal(throughDoors({ x: 0, z }, { x: 1, z }, [1.54, 0]), true);
  assert.equal(behindSeal(eye, head, [0, 0]), true);
  assert.equal(behindSeal(eye, head, [0.1, 0]), false, 'the GPU still gets partial silhouettes');
});

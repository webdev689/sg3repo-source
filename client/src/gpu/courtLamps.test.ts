import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtLights } from './courtLamps.ts';
import { type V, lens } from './raumPath.ts';

test('the lamps of Union Avenue leave the streets either side their own light, and go without a step', () => {
  const avenue = Array.from({ length: 24 }, (_unused, i): V => [i % 2 ? 2.68 : -2.68, 2.2, 28 + 1.7 * i]);
  for (const side of [-1, 1]) {
    const street = Array.from({ length: 16 }, (_unused, i): V => [side * (i % 2 ? 9 : 20), 3, 28 + 2.7 * i]);
    const light = courtLights([...avenue, ...street].map((point) => [point, 3.6, [1, 1, 1], 1 / 2.14, null]));
    const params = new Float32Array(152);
    const given = (x: number, z: number) => {
      light(params, new Map(), lens([x, 1.65, z], Math.PI, 0, 0, 1.1));
      const shares = new Map<string, number>();
      for (let i = 20; i < 148; i += 8) if (params[i + 3]) shares.set(params.subarray(i, i + 3).join(), params[i + 4]!);
      return [...avenue, ...street].map((point) => shares.get(new Float32Array(point).join()) ?? 0);
    };
    const up = given(side * 15.5, 42);
    assert.ok(up.slice(0, 24).every((share) => share === 0));
    assert.ok(up.slice(24).every((share, i) => share > 0 || street[i]![2] < 42));
    assert.ok(given(0, 42).some((share, i) => i < 24 && share === 1));
    // A frame's walk at the walker's pace, from the square past the line of the Arrivals doors.
    let before = given(side * 15.5, 20);
    for (let z = 20.085; z < 36; z += 0.085) {
      const after = given(side * 15.5, z);
      assert.ok(
        after.every((share, i) => Math.abs(share - before[i]!) < 0.2),
        `a step at ${z.toFixed(1)}`,
      );
      before = after;
    }
  }
});

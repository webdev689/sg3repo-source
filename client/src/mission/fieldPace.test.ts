import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { FieldPace } from './fieldPace.ts';
import { smokeTiles } from './render/smokeTiles.ts';
test('a burst or a suspended tab cannot lower quality, sustained overload can and headroom restores it slowly', () => {
  const pace = new FieldPace();
  let t = 0;
  const send = (n: number, dt: number, limit: number | null = null) => {
    for (let i = 0; i < n; i++) pace.sample((t += dt), limit);
    return pace.tier;
  };
  assert.equal(send(37, 30), 2);
  assert.equal(send(1, 3000), 2);
  assert.equal(send(72, 29), 1);
  assert.equal(send(72, 25), 0);
  assert.equal(send(323, 16.7), 0);
  assert.equal(send(1, 16.7), 1);
  assert.equal(send(324, 16.7), 2);
  assert.equal(send(500, 33.333, 30), 2);
  assert.equal(send(96, 50, 30), 0);
});
test('four small smoke maps are deterministic, varied and baked once per device', () => {
  const a = smokeTiles();
  assert.deepEqual(a, smokeTiles());
  assert.equal(a.byteLength, 4096);
  assert.ok(new Set(a).size > 160);
  assert.notDeepEqual(a.slice(0, 32), a.slice(32, 64));
});

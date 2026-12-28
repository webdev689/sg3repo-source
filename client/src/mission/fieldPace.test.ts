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
test('detail that a screen cannot hold is tried ever more rarely, and a 50 Hz screen on time gets it back', () => {
  const pace = new FieldPace();
  let t = 0,
    rises = 0;
  // The full picture takes this machine 30 ms, and the next one down 16.7.
  for (let i = 0; i < 60 * 300; i++) {
    const was = pace.tier;
    if (pace.sample((t += was === 2 ? 30 : 16.7)) > was) rises++;
  }
  assert.ok(rises >= 3 && rises < 8, `${rises} tries in five minutes`);
  const slow = new FieldPace();
  for (let i = 0; i < 73; i++) slow.sample((t += 40));
  assert.equal(slow.tier, 1);
  for (let i = 0; i < 400; i++) slow.sample((t += 20));
  assert.equal(slow.tier, 2);
});
test('four small smoke maps are deterministic, varied and baked once per device', () => {
  const a = smokeTiles();
  assert.deepEqual(a, smokeTiles());
  assert.equal(a.byteLength, 4096);
  assert.ok(new Set(a).size > 160);
  assert.notDeepEqual(a.slice(0, 32), a.slice(32, 64));
});

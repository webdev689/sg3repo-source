import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latticeLook, latticePigment } from './appearance.ts';

for (const [kind, total] of [
  ['husk', 80],
  ['skitter', 24],
  ['flicker', 30],
] as const) {
  test(kind + ' covers the authored families without repeating adjacent hosts', () => {
    for (const run of [0, 1, 1847, 0xabcdaaaa, 0xffffffff]) {
      const shapes = new Set<number>();
      const seeds = new Set<number>();
      let previous = -1;
      for (let id = 1; id <= total; id++) {
        const look = latticeLook(run, kind, id);
        const { host, family, seed, growthSeed } = look;
        assert.notEqual(previous, host);
        previous = host;
        assert.ok(host >= 0 && host < (kind === 'skitter' ? 3 : 10));
        assert.ok(family >= 0 && family < (kind === 'flicker' ? 3 : 8));
        shapes.add(host * 8 + family);
        seeds.add(seed);
        assert.equal(seed, seed >>> 0);
        assert.equal(growthSeed, growthSeed >>> 0);
        if (kind === 'flicker') assert.equal(growthSeed % 3, family);
        if (kind === 'husk') {
          assert.equal((growthSeed - 1) & 7, family);
          assert.equal((host + family + 1) % 4, id % 4, 'gait and exact ground contact stay on the original track');
        }
      }
      assert.equal(shapes.size, total);
      assert.equal(seeds.size, total);
    }
  });

  test(kind + ' is reproducible across clients, seeks, new runs and uint32 boundaries', () => {
    const ids = [0, 1, 15, 256, 0x80000000, 0xfffffffe, 0xffffffff];
    const original = ids.map((id) => latticeLook(0xabc123, kind, id));
    for (const id of ids) assert.notEqual(latticeLook(8, kind, id).seed, latticeLook(9, kind, id).seed);
    assert.deepEqual(
      ids
        .toReversed()
        .map((id) => latticeLook(0xabc123, kind, id))
        .reverse(),
      original,
    );
    assert.equal(new Set(original.map((s) => s.seed)).size, ids.length);
  });
}

test('the ruby core, black outlines and alpha survive all wear and tint extremes', () => {
  for (const wear of [0, 1])
    for (const tint of [-1, 1]) {
      const look = { wear, tint };
      for (const p of [0, 0x00ff0000, 0xfff0f0ff, 0xff100a18]) assert.equal(latticePigment(p, look), p);
      assert.equal(latticePigment(0x7f3022cd, look) >>> 24, 0x7f);
    }
  assert.notEqual(latticePigment(0xff1f35c5, { tint: 1, wear: 0 }), latticePigment(0xff1f35c5, { tint: -1, wear: 0 }));
  assert.notEqual(latticePigment(0xff757c31, { tint: 0, wear: 1 }), 0xff757c31);
});

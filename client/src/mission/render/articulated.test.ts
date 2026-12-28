import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAM, made, picture } from './rendererForTests.ts';
import type { Point } from './g.ts';
test('a moving shell reuses its vertex allocation and writes each new sample once', async () => {
  const { g, passes, writes } = await made();
  const stream = { low: [-100, 0, -50] as Point, high: [100, 160, 50] as Point, revision: 1 };
  const mesh = { texture: picture('shell'), vertices: new Float32Array(24), stream };
  function paint() {
    g.begin(CAM, true);
    g.model(mesh, [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -20], [1, 1, 1]);
    g.end();
    return passes.at(-1)!.find((s) => 'vertices' in s)!.vertices;
  }
  const first = paint();
  assert.equal(paint(), first);
  assert.equal(writes.filter(([b]) => b === first).length, 1);
  mesh.vertices[0] = 3;
  stream.revision++;
  assert.equal(paint(), first);
  assert.equal(writes.filter(([b]) => b === first).length, 2);
  assert.equal(first.data[0], 3);
  mesh.vertices = new Float32Array(144);
  stream.revision++;
  const next = paint();
  assert.ok(first.destroyed);
  assert.notEqual(next, first);
  mesh.vertices = new Float32Array(72);
  stream.revision++;
  assert.equal(paint(), next);
  assert.deepEqual(
    passes.at(-1)!.find((s) => 'instances' in s),
    { count: 9, instances: 1, start: 0 },
  );
});

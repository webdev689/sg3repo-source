import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { BRIDGE_MESH } from './bridge.ts';
import { lens } from './raumPath.ts';
import { tableOf, unionCabin } from './unionCabin.ts';
import type { UnionDeck } from './unionDeck.ts';

const CORNER = BRIDGE_MESH.arrayStride / 4;
/** A triangle of the bridge's mesh through three points. */
const face = (...points: [number, number, number][]) =>
  points.flatMap((point) => [...point, ...Array<number>(CORNER - 3).fill(7)]);

test('the table is cut whole out of the bridge, without the floor it stands on or the walls around it', () => {
  const top = face([-1.4, 1, -0.9], [1.4, 1, -0.9], [0, 1.03, 0.9]);
  const foot = face([-0.5, 0, 0], [0.5, 0, 0], [0, 0.6, 0]);
  const bridge = Float32Array.from([
    ...face([-1, 0, -1], [1, 0, -1], [0, 0, 1]),
    ...top,
    ...face([-1, 1, 0], [2, 1, 0], [0, 1, 1]),
    ...foot,
    ...face([-1, 2, 0], [1, 2, 0], [0, 2, 1]),
  ]);
  assert.deepEqual(tableOf(bridge), Float32Array.from([...top, ...foot]));
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test("the staged bridge's own table is all of it, its glass where the map opens from", () => {
    const bytes = readFileSync(join(stage, ART['mission/keel/bridge'][0]));
    const table = tableOf(new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
    assert.equal(table.length / CORNER / 3, 1426);
    const ends = [0, 1, 2].map((axis) => {
      const values = Array.from({ length: table.length / CORNER }, (_unused, i) => table[i * CORNER + axis]!);
      return [Math.min(...values), Math.max(...values)].map((value) => Math.round(value * 100) / 100);
    });
    assert.deepEqual(ends[1], [0, 1.03]);
    for (const [low, high] of [ends[0]!, ends[2]!]) assert.ok(low! < -0.9 && high! > 0.9 && low! > -1.5 && high! < 1.5);
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test("the table's art comes with the first deck, a failed load comes again with the next, and a left deck draws none", async () => {
  const { fetch: real } = globalThis;
  let asked = 0;
  globalThis.fetch = () => {
    asked++;
    return Promise.reject(Error('offline'));
  };
  const freed: unknown[] = [];
  const device = {
    createShaderModule: () => ({}),
    createRenderPipelineAsync: () => Promise.resolve({}),
    createBuffer: ({ size }: { size: number }) => ({ destroy: () => freed.push(size) }),
    queue: { writeBuffer: () => undefined },
  } as unknown as GPUDevice;
  try {
    const cabin = unionCabin(device, 'rgba8unorm', { format: 'depth24plus' });
    const deck = (corners: number) =>
      ({ vertices: new Float32Array(corners), trim: [1, 1, 1] }) as unknown as UnionDeck;
    const first = deck(36);
    cabin.load(first);
    const { mesh } = cabin;
    cabin.load(first);
    assert.equal(cabin.mesh, mesh);
    const once = asked;
    assert.ok(once > 0);
    await new Promise((done) => setTimeout(done, 5));
    cabin.draw({} as GPURenderPassEncoder, lens([0, 1, 0], 0, 0, 0, 1), 1.6, 0.5, 0);
    cabin.load(deck(72));
    assert.deepEqual([freed, asked], [[144], 2 * once]);
    cabin.load();
    assert.deepEqual([freed, cabin.mesh], [[144, 288], undefined]);
  } finally {
    globalThis.fetch = real;
  }
});

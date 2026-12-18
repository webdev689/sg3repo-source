import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  culled,
  type DeckCamera,
  type Group,
  inflate,
  look,
  shown,
  VERTEX,
  VERTEX_BYTES,
  vertexAt,
  viewOf,
  widened,
} from './frame.ts';

const group = (over: Partial<Group>): Group => ({
  name: 'Bulkhead',
  slot: 'fixed',
  tier: 0,
  zone: 'passage',
  first: 0,
  count: 3,
  ...over,
});
const close = (got: ArrayLike<number>, want: readonly number[]) =>
  want.forEach((value, i) => assert.ok(Math.abs(got[i]! - value) < 1e-6, `${i}: ${got[i]} is not ${value}`));

test('a vertex is 20 bytes: position f32×3, uv unorm16×2 and lighting unorm8×4, read as the GPU reads them', () => {
  const data = new DataView(new ArrayBuffer(2 * VERTEX_BYTES));
  const k = VERTEX_BYTES;
  [1.5, -2.25, 11.3].forEach((v, i) => data.setFloat32(k + 4 * i, v, true));
  data.setUint16(k + 12, 65535, true);
  data.setUint16(k + 14, 16384, true);
  [255, 0, 51, 128].forEach((v, i) => data.setUint8(k + 16 + i, v));
  const vertex = vertexAt(data, 1);
  close(vertex.position, [1.5, -2.25, 11.3]);
  close(vertex.uv, [1, 16384 / 65535]);
  close(vertex.lighting, [1, 0, 0.2, 128 / 255]);
  assert.equal(VERTEX.arrayStride, VERTEX_BYTES);
  assert.deepEqual(
    [...VERTEX.attributes].map(({ offset, format }) => [offset, format]),
    [
      [0, 'float32x3'],
      [12, 'unorm16x2'],
      [16, 'unorm8x4'],
    ],
  );
});

test("a ship's gzipped buffer comes back whole", async () => {
  const bytes = Uint8Array.from({ length: 4000 }, (_, i) => (i * 37) & 255);
  const stream = new Response(gzipSync(bytes)).body;
  assert.ok(stream);
  assert.deepEqual(new Uint8Array(await inflate(stream)), bytes);
});

test('a group is drawn when it is fixed or its slot carries its tier', () => {
  const state = { bays: 1, drives: 2 };
  assert.ok(shown(group({}), state));
  assert.ok(shown(group({ slot: 'bays', tier: 1 }), state));
  assert.ok(!shown(group({ slot: 'drives', tier: 1 }), state));
  assert.ok(!shown(group({ slot: 'bridge', tier: 1 }), state));
});

test('from the command bay looking forward, only the command zone is drawn', () => {
  const ahead: DeckCamera = { eye: [0, 1.61, -6.15], yaw: 0, pitch: -0.13, hfov: 96 };
  const wide = 16 / 9;
  assert.ok(culled(group({}), ahead, wide));
  assert.ok(!culled(group({ zone: 'command' }), ahead, wide));
  for (const cam of [
    { ...ahead, eye: [0, 1.61, -5.4] as const },
    { ...ahead, yaw: 0.4 },
    { ...ahead, pitch: 0.45 },
    { ...ahead, hfov: 111 },
  ])
    assert.ok(!culled(group({}), cam, wide));
  assert.ok(!culled(group({}), ahead, 1.2));
});

test("the camera's view: eye and fog, an orthonormal basis, focal lengths from the field of view, and the spin", () => {
  const view = viewOf({ eye: [1, 2, 3], yaw: 0.7, pitch: -0.3, hfov: 90 }, 768, 432, 1, [0.5, 0.25]);
  assert.equal(view.length, 20);
  close(view.subarray(0, 4), [1, 2, 3, 1]);
  const [right, up, forward] = [4, 8, 12].map((at) => [...view.subarray(at, at + 3)]);
  for (const [a, b] of [
    [right, up],
    [up, forward],
    [forward, right],
  ])
    assert.ok(Math.abs(a!.reduce((sum, v, i) => sum + v * b![i]!, 0)) < 1e-6);
  for (const axis of [right, up, forward]) assert.ok(Math.abs(Math.hypot(...axis!) - 1) < 1e-6);
  assert.deepEqual([view[7], view[11], view[15]], [0, 0, 0]);
  close(view.subarray(16), [1, 768 / 432, 0.5, 0.25]);
});

test('a camera looking at a point faces it', () => {
  const cam = look({ eye: [-14, 6.5, 15], target: [0.4, 0, 0], hfov: 51 });
  const view = viewOf(cam, 768, 432, 0, [0, 0]);
  const toward = [14.4, -6.5, -15].map((v) => v / Math.hypot(14.4, -6.5, -15));
  close(view.subarray(12, 15), toward);
  assert.equal(cam.hfov, 51);
});

test('a wider picture than 16∶9 widens the field of view across and keeps it down; a narrower one keeps it across', () => {
  assert.equal(widened(51, 768, 432), 51);
  assert.equal(widened(51, 576, 432), 51, 'narrower: the same across, more above and below');
  // The vertical focal length the reference's 16∶9 picture has, kept on a picture 2.4 times as wide as it is tall.
  const down = (hfov: number, w: number, h: number) =>
    viewOf({ eye: [0, 0, 0], yaw: 0, pitch: 0, hfov }, w, h, 0, [0, 0])[17]!;
  close([down(widened(51, 1024, 432), 1024, 432)], [down(51, 768, 432)]);
});

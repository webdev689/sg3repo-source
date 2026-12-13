import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CardJob, type CardLayer, packCard } from './cardDraw.ts';
import { CARD_FLOATS, MOST_LAYERS } from './stackShader.ts';

const texture = {} as GPUTexture;
const layer = (frames: number, root: readonly [number, number], weights = [0, 0, 0]): CardLayer => ({
  texture,
  stripHeight: 300,
  cell: { cell: [40, 60], frames, root },
  order: weights[0] ?? 0,
  cover: weights[1] ?? 0,
  under: weights[2] ?? 0,
  skin: frames > 2 ? 1 : 0,
});
const job: CardJob = {
  box: { cell: [50, 70], frames: 4, root: [25, 66] },
  view: 3,
  frame: 2,
  mirrored: true,
  layers: [layer(4, [20, 60], [5, 6, 7]), layer(1, [25, 66])],
  depth: { base: -3, scale: 10000 },
  skin: { from: [[1, 2, 3]], to: [[4, 5, 6]] },
};
const row = (values: Float32Array, place: number) => [...values.slice(place * 4, place * 4 + 4)];

test('a card in the world stands on its feet, across the eye’s right, facing away from it', () => {
  // The eye stands south of the feet, so the card faces north and its right is east.
  const values = packCard(job, { kind: 'world', feet: [2, 3, 0.5], eye: [2, 10] });
  assert.equal(values.length, CARD_FLOATS);
  assert.deepEqual(row(values, 0), [2, 3, 0.5, 1]);
  assert.deepEqual(row(values, 1).slice(0, 3), [1, 0, 0]);
  assert.ok(Math.abs((row(values, 1)[3] ?? 0) - 1 / 62) < 1e-7);
  assert.deepEqual(row(values, 2), [0, -1, 0, 0]);
  assert.deepEqual(row(values, 3), [50, 70, 25, 66]);
  assert.deepEqual(row(values, 4), [-3, 10000, 2, 1]);
});

test("each layer's cell, frame, view and weights are packed in its own rows", () => {
  const values = packCard(job, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] });
  assert.deepEqual(row(values, 38), [40, 60, -5, -6]);
  assert.deepEqual(row(values, 39), [80, 180, 300, 1]);
  assert.deepEqual(row(values, 40), [5, 6, 7, 0]);
  // A layer of one frame holds it.
  assert.deepEqual(row(values, 42), [0, 180, 300, 0]);
  assert.deepEqual(row(values, 44), [0, 0, 0, 0]);
});

test("the skin's swap is packed step by step, steps not given left black", () => {
  const values = packCard(job, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] });
  assert.deepEqual(row(values, 6), [1, 2, 3, 0]);
  assert.deepEqual(row(values, 7), [0, 0, 0, 0]);
  assert.deepEqual(row(values, 22), [4, 5, 6, 0]);
});

test('a card on the screen is placed by its corner on the design screen, and no more layers than the shader binds', () => {
  const many = { ...job, mirrored: false, layers: Array.from({ length: MOST_LAYERS + 3 }, () => layer(1, [0, 0])) };
  const values = packCard(many, { kind: 'screen', at: [12, 30], design: [320, 200] });
  assert.deepEqual(row(values, 0), [0, 0, 0, 0]);
  assert.deepEqual(row(values, 5), [12, 30, 320, 200]);
  assert.equal(row(values, 4)[2], MOST_LAYERS);
});

test('an eye standing on the feet still gives the card a way to face', () => {
  const values = packCard(job, { kind: 'world', feet: [1, 1, 0], eye: [1, 1] });
  assert.deepEqual(row(values, 2), [0, -1, 0, 0]);
});

test('the parts whose skin a worn layer hides are packed beside the way to the eye, in the world and on the screen', () => {
  const hiding = { ...job, hides: (1 << 1) | (1 << 3) };
  assert.equal(row(packCard(hiding, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] }), 2)[3], 10);
  const screen = packCard(hiding, { kind: 'screen', at: [0, 0], design: [320, 200] });
  assert.deepEqual(row(screen, 2), [0, 0, 0, 10]);
  assert.equal(row(packCard(job, { kind: 'screen', at: [0, 0], design: [320, 200] }), 2)[3], 0);
});

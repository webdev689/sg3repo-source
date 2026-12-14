import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CardJob, type CardLayer, packCard } from './cardDraw.ts';
import { litIndex, packPalette, pulsedIndex, UNLIT } from './cardLight.ts';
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

test("a shot's light is packed in the card's last row, none unless given", () => {
  const lit = { lift: 3, tint: 0.25, flare: 8 };
  assert.deepEqual(row(packCard(job, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] }), 62), [0, 0, 0, 0]);
  assert.deepEqual(row(packCard(job, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] }, lit, 11), 62), [3, 0.25, 8, 11]);
  assert.equal(CARD_FLOATS, 67 * 4);
});

test("a blade's element's mark and its pulse are packed in the card's own row, none unless given", () => {
  const place = { kind: 'world', feet: [0, 0, 0], eye: [0, 5] } as const;
  assert.deepEqual(row(packCard(job, place), 65), [0, 0, 0, 0]);
  assert.deepEqual(row(packCard({ ...job, element: 3 }, place, UNLIT, 11, 1.5), 65), [3, 1.5, 0, 0]);
});

test("the colour channels' first mark and each one's ramp are packed in their own rows, none unless given", () => {
  const place = { kind: 'world', feet: [0, 0, 0], eye: [0, 5] } as const;
  assert.deepEqual(row(packCard(job, place), 66), [-1, -1, -1, -1]);
  const dyed = packCard({ ...job, dyes: { mark: 4, ramps: [3, -1, 7, 2] } }, place);
  assert.deepEqual(row(dyed, 65), [0, 0, 4, 0]);
  assert.deepEqual(row(dyed, 66), [3, -1, 7, 2]);
});

test("the pulse lifts the element up its own ramp, the dither's share of texels a step more, kept on the ramp", () => {
  // Ember's step 10 in ramp 2: a whole step, then the half by the dither, two pixels of four.
  const lifted = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].map(([x, y]) => pulsedIndex(32 + 10, [x ?? 0, y ?? 0], 1.5));
  assert.deepEqual(lifted.sort(), [32 + 11, 32 + 11, 32 + 12, 32 + 12]);
  assert.equal(pulsedIndex(32 + 15, [0, 0], 2), 32 + 15);
  assert.equal(pulsedIndex(32 + 10, [0, 0], 0), 32 + 10);
});

test("a shot's light climbs each texel's own ramp, tints one in four in the shot's ramp, and flares the weapon's glow", () => {
  const lit = { lift: 3, tint: 0.25, flare: 8 };
  // Gunmetal's step 4 (ramp 1), at the dither's untinted pixel: three steps up its own ramp.
  assert.equal(litIndex(16 + 4, 0, [1, 0], lit, 11), 16 + 7);
  // At the dither's first pixel, the shot's ramp at that step.
  assert.equal(litIndex(16 + 4, 0, [0, 0], lit, 11), 11 * 16 + 7);
  // The rifle's own glow in the shot's ramp climbs the flare beyond, held to the top step; a figure's is not flared.
  assert.equal(litIndex(11 * 16 + 6, 9, [1, 1], lit, 11), 11 * 16 + 15);
  assert.equal(litIndex(11 * 16 + 6, 3, [1, 1], lit, 11), 11 * 16 + 9);
  assert.equal(litIndex(40, 9, [0, 0], UNLIT, 11), 40);
  const ramps = new Map([
    ['void', Array.from({ length: 16 }, (_unused, step) => [step, step, step] as const)],
    ['gunmetal', Array.from({ length: 16 }, (_unused, step) => [step, 0, 0] as const)],
  ]);
  const packed = packPalette(ramps);
  assert.deepEqual([...packed.slice(17 * 4, 18 * 4)], [1, 0, 0, 1]);
});

test('a card on the design screen packs the ellipse cut out of it, none unless given', () => {
  const place = { kind: 'screen', at: [12, 30], design: [320, 200] } as const;
  assert.deepEqual(row(packCard(job, place), 63), [0, 0, 0, 0]);
  assert.deepEqual(row(packCard(job, { ...place, cut: [160, 100, 42.5, 42.5] }), 63), [160, 100, 42.5, 42.5]);
});

test('the parts whose skin a worn layer hides are packed beside the way to the eye, in the world and on the screen', () => {
  const hiding = { ...job, hides: (1 << 1) | (1 << 3) };
  assert.equal(row(packCard(hiding, { kind: 'world', feet: [0, 0, 0], eye: [0, 5] }), 2)[3], 10);
  const screen = packCard(hiding, { kind: 'screen', at: [0, 0], design: [320, 200] });
  assert.deepEqual(row(screen, 2), [0, 0, 0, 10]);
  assert.equal(row(packCard(job, { kind: 'screen', at: [0, 0], design: [320, 200] }), 2)[3], 0);
});

test('a smear packs its colour in the card’s own row, and only a smear does', () => {
  const place = { kind: 'world', feet: [0, 0, 0], eye: [0, 5] } as const;
  assert.deepEqual(row(packCard(job, place), 64), [0, 0, 0, 0]);
  assert.deepEqual(row(packCard(job, { ...place, smear: [0.5, 0.25, 0] }), 64), [0.5, 0.25, 0, 1]);
});

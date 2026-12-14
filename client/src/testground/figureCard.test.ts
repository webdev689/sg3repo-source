import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readIndex } from '../forge/looks.ts';
import type { StripStore } from '../forge/strips.ts';
import { type CardAsk, cardJob, KeptCard } from './figureCard.ts';

const INDEX = readIndex({
  bodies: {
    man: {
      moves: { idle: { cell: [40, 80], frames: 4, root: [20, 76] } },
      cells: { outfit_usc_patrol: { idle: { cell: [44, 82], frames: 4, root: [22, 78] } } },
      layers: { body: ['idle'], head: ['idle'], outfit_usc_patrol: ['idle'], blade: [] },
    },
  },
  order: { outfit_usc_patrol: 0.002 },
  cover: { outfit_usc_patrol: 0.001 },
  under: { blade: 0.05 },
  depth: { base: -3, scale: 10000 },
  tones: { skin: 1, hair: 2 },
  hides: { outfit_usc_patrol: ['torso', 'arm_L'] },
});
const SKIN = { from: [], to: [] };
const ASK: CardAsk = {
  body: 'man',
  layers: ['body', 'head', 'outfit_usc_patrol'],
  move: 'idle',
  frame: 9,
  view: 2,
  mirrored: false,
};

/** Strips as the store answers them: each a stand-in texture named for its layer, those in `loading` not in yet,
 *  those in `missing` not found, and those in `letGo` no longer held. */
function strips(loading: readonly string[] = [], missing: readonly string[] = [], letGo: readonly string[] = []) {
  const strip = (_body: string, layer: string) =>
    loading.includes(layer)
      ? undefined
      : missing.includes(layer)
        ? null
        : { texture: layer as unknown as GPUTexture, height: 80 };
  const keep = (texture: GPUTexture) => !letGo.includes(texture as unknown as string);
  return { strip, keep } as unknown as StripStore;
}

test('a card stacks each layer the forge draws in the move, with its cell, its weights and the skin’s mark', () => {
  const job = cardJob(INDEX, strips(), ASK, SKIN);
  assert.ok(job);
  assert.deepEqual(
    job.layers.map(({ texture, cell, order, cover, skin }) => [texture, cell.cell, order, cover, skin]),
    [
      ['body', [40, 80], 0, 0, 1],
      ['head', [40, 80], 0, 0, 1],
      ['outfit_usc_patrol', [44, 82], 20, 10, 1],
    ],
  );
  assert.deepEqual(job.box.cell, [44, 82]);
  assert.equal(job.frame, 3, 'a frame past the move’s last shows its last');
  assert.equal(job.view, 2);
});

test('a card hides the skin of the parts its worn layers cover, and only of those stacked in the move', () => {
  assert.equal(cardJob(INDEX, strips(), ASK, SKIN)?.hides, (1 << 1) | (1 << 2));
  assert.equal(cardJob(INDEX, strips(), { ...ASK, layers: ['body', 'head'] }, SKIN)?.hides, 0);
  assert.equal(cardJob(INDEX, strips([], ['outfit_usc_patrol']), ASK, SKIN)?.hides, 0);
});

test('a card waits for its strips, holding the last one drawn meanwhile, and one with no strip found draws none', () => {
  assert.equal(cardJob(INDEX, strips(['head']), ASK, SKIN), undefined);
  assert.equal(cardJob(INDEX, strips(), { ...ASK, move: 'walk' }, SKIN), null);
  const kept = new KeptCard();
  assert.equal(kept.now(INDEX, strips(['head']), ASK, SKIN), null);
  assert.equal(kept.shown, null);
  const drawn = kept.now(INDEX, strips(), ASK, SKIN);
  assert.ok(drawn);
  assert.equal(kept.now(INDEX, strips(['head']), { ...ASK, frame: 1 }, SKIN), drawn);
  assert.equal(kept.shown, ASK, 'the marks are read from the picture drawn, not the one loading');
  assert.equal(kept.now(INDEX, strips([], ['blade']), { ...ASK, layers: ['blade'] }, SKIN), null);
  assert.equal(kept.shown, null);
});

test('a card kept from an earlier frame is not drawn once the store has let one of its strips go', () => {
  const kept = new KeptCard();
  assert.ok(kept.now(INDEX, strips(), ASK, SKIN));
  assert.ok(kept.now(INDEX, strips(['outfit_usc_patrol']), { ...ASK, move: 'idle', frame: 1 }, SKIN));
  assert.equal(kept.now(INDEX, strips(['outfit_usc_patrol'], [], ['head']), ASK, SKIN), null);
  assert.equal(kept.shown, null);
});

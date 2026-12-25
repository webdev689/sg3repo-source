import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dressed, rankCells } from './aftermathLook.ts';
import { cells, short, type FallPack } from './aftermathPack.ts';
import { Cels } from './cels.ts';
import { beginSoldiers, LOOKS, looks, soldierLook } from './soldierLooks.ts';
import { CLEAR, Spans } from './spans.ts';

test("each class of every army wears the looks its rows of the bake's table hold", () => {
  const table = readFileSync(new URL('../../../../tools/stargrim/soldier-looks.tsv', import.meta.url), 'utf8');
  const rows = table.trim().split('\n').slice(1);
  for (const army of ['Crimson', 'Jovian', 'Saturnian', 'Dorset']) {
    const own = rows.map((row) => row.split('\t')).filter(([faction]) => faction === army);
    assert.equal(own.length, LOOKS);
    for (const [kind, worn] of Object.entries(looks))
      assert.deepEqual(
        own.flatMap((row, i) => (row[2]!.toLowerCase() === kind ? [i] : [])),
        worn,
      );
  }
});

test('a run deals its looks evenly, keeps each soldier in his own, and another run deals them afresh', () => {
  const ids = Array.from({ length: 300 }, (_, id) => id);
  const deal = (seed: number) => {
    beginSoldiers(seed);
    return ids.map((id) => soldierLook(id, { class: 'light' }));
  };
  const first = deal(7);
  assert.deepEqual(deal(7), first);
  assert.notDeepEqual(deal(8), first);
  for (const look of looks.light) assert.ok(first.filter((worn) => worn === look).length > 70);
  assert.equal(soldierLook(3, { class: 'scout' }), 5);
});

/** A pack in which each listed cell inks one pixel. */
function inked(count: number, ink: Readonly<Record<number, readonly [pixel: number, colour: number]>>) {
  const at = Object.keys(ink).map(Number);
  const out = new ArrayBuffer(12 + 4 * (count + 1) + 12 * at.length);
  new Uint32Array(out, 0, 3).set([0x32524f44, count, 0]);
  const index = new Uint32Array(out, 12, count + 1);
  const refs = new Uint32Array(out, 12 + index.byteLength);
  at.forEach((cell, i) => {
    index.fill(i + 1, cell + 1);
    refs.set([65536 + ink[cell]![0], i], 2 * i);
    refs[2 * at.length + i] = ink[cell]![1];
  });
  return new Spans(out, count);
}

test("a look and a take are laid over the kit's own soldier, and wait for their file", () => {
  const each = cells + 2 * short;
  const kit = { copy: (_cell: number, out: Uint32Array) => out.set([1, 2, 3]) } as unknown as FallPack;
  const ranks = inked(rankCells(3), {
    [short + 9]: [0, 4],
    [2 * short + 3 * each + 9]: [1, CLEAR],
    [2 * short + 3 * each + cells + short + 9]: [2, 5],
  });
  const shown = (from: Spans | undefined, look: number, take: number) => {
    const out = new Uint32Array(3);
    dressed(kit, from, look, 3, take).copy(9, out);
    return [...out];
  };
  assert.deepEqual(shown(undefined, 3, 2), [1, 2, 3]);
  assert.deepEqual(shown(ranks, 0, 0), [1, 2, 3]);
  assert.deepEqual(shown(ranks, 3, 0), [1, 0, 3]);
  assert.deepEqual(shown(ranks, 3, 2), [4, 0, 5]);
});

test('a full set of cells paints over the one shown longest ago, and tells the GPU', () => {
  globalThis.OffscreenCanvas = class {
    readonly width = 4;
    readonly height = 4;
    readonly getContext = () => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
      putImageData() {},
    });
  } as unknown as typeof OffscreenCanvas;
  const again: unknown[] = [];
  const g = { dirty: (ink: unknown) => again.push(ink) };
  const cels = new Cels<string>(4, 4, 2);
  const show = (key: string) => cels.get(g, key, (pixels) => (assert.ok(pixels.every((pixel) => !pixel)), key));
  const [a, b] = [show('a'), show('b')];
  assert.equal(show('a'), a);
  const c = show('c');
  assert.deepEqual([c.ink === b.ink, c.note, again.length], [true, 'c', 1]);
  assert.equal(show('a'), a);
});

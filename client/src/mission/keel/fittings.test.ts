import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckFittings, emptied, fitOut, type Fitting } from './fittings.ts';
import { type Group, VERTEX_BYTES } from './frame.ts';

/** A ship of one bulkhead and one bay, two vertices each. */
function ship() {
  const places = [
    [9, 9, 9],
    [8, 8, 8],
    [1, 0, -2],
    [3, 4, 2],
  ];
  const buffer = new ArrayBuffer(places.length * VERTEX_BYTES);
  const view = new DataView(buffer);
  for (const [vertex, place] of places.entries()) {
    for (const [axis, value] of place.entries()) view.setFloat32(vertex * VERTEX_BYTES + axis * 4, value, true);
    view.setUint32(vertex * VERTEX_BYTES + 16, 0xaabbcc00 + vertex, true);
  }
  const groups: Group[] = [
    { name: 'Bulkhead', slot: 'fixed', tier: 0, zone: 'exterior', first: 0, count: 2 },
    { name: 'Bay', slot: 'bays', tier: 1, zone: 'exterior', first: 2, count: 2 },
  ];
  return { groups, buffer, name: 'Keel' };
}

test('a fitting is a copy of a part of the ship, scaled about its middle where it is put, with its light', () => {
  const before = ship();
  const fitting: Fitting = { from: 'Bay', slot: 'bays', tier: 2, at: [10, 0, 0], scale: [1, 0.5, 2] };
  const { groups, buffer, name } = fitOut(before, [fitting]);
  assert.equal(name, 'Keel');
  assert.deepEqual(groups.slice(0, 2), before.groups);
  assert.deepEqual(groups[2], { ...before.groups[1], name: 'Bay 2', tier: 2, first: 4 });
  const view = new DataView(buffer);
  const vertex = (index: number) => [0, 4, 8].map((byte) => view.getFloat32(index * VERTEX_BYTES + byte, true));
  assert.deepEqual(
    [vertex(4), vertex(5)],
    [
      [9, -1, -4],
      [11, 1, 4],
    ],
  );
  assert.equal(view.getUint32(5 * VERTEX_BYTES + 16, true), 0xaabbcc03);
  assert.deepEqual(new Uint8Array(buffer, 0, before.buffer.byteLength), new Uint8Array(before.buffer));
  assert.throws(() => fitOut(before, [{ ...fitting, from: 'Mast' }]), /no part named Mast/);
});

test('a fitting can be some of a part, and a hoist hangs on shorter cables under its trolley', () => {
  const buffer = new ArrayBuffer(6 * VERTEX_BYTES);
  const view = new DataView(buffer);
  // A trolley's triangle at 3 metres, and its hook's a metre up.
  for (let vertex = 0; vertex < 6; vertex++) {
    for (const [axis, value] of [vertex % 3, vertex < 3 ? 3 : 1, vertex % 2].entries())
      view.setFloat32(vertex * VERTEX_BYTES + axis * 4, value, true);
  }
  const hoist: Group = { name: 'Hoist', slot: 'bays', tier: 1, zone: 'bay', first: 0, count: 6 };
  const made = (fitting: Partial<Fitting>) => {
    const fitted = fitOut({ groups: [hoist], buffer }, [
      { from: 'Hoist', slot: 'bays', tier: 2, at: [1, 0, 0.5], ...fitting },
    ]);
    const part = new DataView(fitted.buffer, buffer.byteLength);
    const heights = Array.from({ length: fitted.groups[1]!.count }, (_none, vertex) =>
      part.getFloat32(vertex * VERTEX_BYTES + 4, true),
    );
    return heights;
  };
  assert.deepEqual(
    made({ wound: 0.5 }),
    [0.75, 0.75, 0.75, -0.75, -0.75, -0.75],
    'two metres apart, now one and a half',
  );
  const within = [
    [0, 0, 0],
    [2, 1.5, 1],
  ] as const;
  assert.deepEqual(made({ within }), [0, 0, 0], 'the hook alone, about its own middle');
});

test('the deck keeps none of the prototype’s own vehicles, and marks a lift free by what stands on it', () => {
  const deck = ship();
  const part = (name: string): Group => ({ ...deck.groups[0]!, name });
  const groups = ['Stores', 'Six-wheel rover', 'Freight tug', 'Transfer hoist', 'Free berth'].map(part);
  const fitted = emptied(
    fitOut(
      { ...deck, groups },
      deckFittings.filter(({ within }) => !within),
    ),
  );
  assert.deepEqual(
    fitted.groups.map(({ name, slot, tier }) => [name, slot, tier]),
    [
      ['Stores', 'fixed', 0],
      ['Transfer hoist 1', 'bays', 1],
      ['Transfer hoist 2', 'bays', 2],
      ['Free berth 0', 'port', 0],
      ['Free berth 0', 'starboard', 0],
    ],
  );
});

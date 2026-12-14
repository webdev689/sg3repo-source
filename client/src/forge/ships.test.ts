import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellAt, framesOf, readShips, viewAt } from './ships.ts';

const INDEX = {
  pxPerM: 10,
  elevation: 12,
  views: { yaws: [-10, 0, 10], pitches: [0, 10], rolls: [-15, 0, 15] },
  depth: { base: -16, scale: 2000 },
  pages: [{ colour: 'ships_0.png', depth: 'ships_0_z.png' }],
  ships: {
    vesper: {
      layers: { hull: [[[0, 1, 2, 30, 20, -15, -10], null]], gear: [[], [null, [0, 40, 0, 4, 4, 2, 2]]] },
      channels: [{ name: 'primary', ramp: 'sand', step: 13 }],
    },
  },
  effects: { blast: [null, [0, 50, 0, 8, 8, -4, -4]] },
};

test('the index reads as the forge writes it', () => {
  const index = readShips(INDEX);
  const vesper = index.ships.vesper;
  assert.ok(vesper);
  assert.deepEqual(cellAt(vesper, 'hull', 0, 0), [0, 1, 2, 30, 20, -15, -10]);
  assert.equal(cellAt(vesper, 'hull', 0, 1), null);
  assert.equal(cellAt(vesper, 'gear', 0, 1), null);
  assert.deepEqual(cellAt(vesper, 'gear', 1, 1), [0, 40, 0, 4, 4, 2, 2]);
  assert.equal(cellAt(vesper, 'wings', 0, 0), null);
  assert.equal(framesOf(vesper, 'gear'), 2);
  assert.equal(framesOf(vesper, 'wings'), 0);
  assert.deepEqual(vesper.channels, [{ name: 'primary', ramp: 'sand', step: 13 }]);
  assert.deepEqual(index.effects.blast?.[1], [0, 50, 0, 8, 8, -4, -4]);
});

test('a broken index says what is wrong', () => {
  assert.throws(() => readShips({ ...INDEX, pages: 'none' }), /its pages is no list/);
  const offPage = { ...INDEX, effects: { blast: [[1, 0, 0, 8, 8, 0, 0]] } };
  assert.throws(() => readShips(offPage), /blast's cell 0 is no cell on the sheets/);
  const short = { ...INDEX, effects: { blast: [[0, 0, 0, 8]] } };
  assert.throws(() => readShips(short), /no cell on the sheets/);
});

test('a turn takes the nearest view, rolls fastest, and the grid edge past it', () => {
  const { views } = readShips(INDEX);
  assert.equal(viewAt(views, 0, 0, 0), 7);
  assert.equal(viewAt(views, -10, 0, -15), 0);
  assert.equal(viewAt(views, 4, 6, 9), 11);
  assert.equal(viewAt(views, 40, 30, 90), 17);
  assert.equal(viewAt(views, -90, -90, -90), 0);
});

test('a view shown last holds until another is nearer by more than the margin, on each axis', () => {
  const { views } = readShips(INDEX);
  assert.equal(viewAt(views, 6, 0, 0, 7, 3), 7, 'past the middle, but not by the margin');
  assert.equal(viewAt(views, 7, 0, 0, 7, 3), 13);
  assert.equal(viewAt(views, 4, 0, 0, 13, 3), 13, 'and back the same way');
  assert.equal(viewAt(views, 3, 0, 0, 13, 3), 7);
  assert.equal(viewAt(views, 0, 6, -10, 7, 3), 6, 'each axis holds or moves on its own');
  assert.equal(viewAt(views, 0, 0, 0, 7, 0), viewAt(views, 0, 0, 0));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, draws, framesOf, layerCell, movesOf, readIndex, stripPath } from './looks.ts';

const INDEX = {
  bodies: {
    man: {
      moves: {
        idle: { cell: [40, 80], frames: 4, root: [20, 76] },
        walk: { cell: [44, 80], frames: 8, root: [22, 76] },
      },
      cells: { blade: { idle: { cell: [70, 90], frames: 4, root: [30, 86] } } },
      layers: { body: ['idle', 'walk'], blade: ['idle'] },
    },
  },
  order: { blade: 4 },
  depth: { base: -2, scale: 5000 },
};

test('the index is read with each move, each layer’s own cells and the weights', () => {
  const index = readIndex(INDEX);
  assert.deepEqual(index.bodies.man?.moves.idle, { cell: [40, 80], frames: 4, root: [20, 76] });
  assert.equal(index.order.blade, 4);
  assert.deepEqual(index.cover, {});
  assert.deepEqual(index.depth, { base: -2, scale: 5000 });
  assert.equal(framesOf(index, 'man', 'walk'), 8);
  assert.equal(framesOf(index, 'woman', 'walk'), 0);
  assert.deepEqual(movesOf(index, 'man'), ['idle', 'walk']);
  assert.ok(draws(index, 'man', 'blade', 'idle'));
  assert.ok(!draws(index, 'man', 'blade', 'walk'));
  assert.deepEqual(layerCell(index, 'man', 'blade', 'idle')?.cell, [70, 90]);
  assert.deepEqual(layerCell(index, 'man', 'body', 'idle')?.cell, [40, 80]);
});

test("No Shores' `anims`, a first-person cell's place on the screen and a missing depth are read too", () => {
  const index = readIndex({
    bodies: { man: { anims: { blade_idle: { cell: [100, 60], frames: 1, at: [180, 140] } }, layers: {} } },
  });
  assert.deepEqual(index.bodies.man?.moves.blade_idle?.root, [-180, -140]);
  assert.deepEqual(index.depth, { base: -3, scale: 10000 });
});

test('an index that is not one says what is wrong', () => {
  assert.throws(() => readIndex(null), /the index is no object/);
  assert.throws(
    () => readIndex({ bodies: { man: { moves: { idle: { cell: [1, 1], frames: 0, root: [0, 0] } } } } }),
    /no frames/,
  );
  assert.throws(() => readIndex({ bodies: { man: { moves: {}, layers: { body: [1] } } } }), /lists no moves/);
  assert.throws(() => readIndex({ bodies: {}, depth: { base: 0, scale: 0 } }), /no base and scale/);
});

test('the box holds every layer about the root', () => {
  const index = readIndex(INDEX);
  assert.deepEqual(boxOf(index, 'man', ['body', 'blade'], 'idle'), { cell: [70, 90], frames: 4, root: [30, 86] });
  assert.deepEqual(boxOf(index, 'man', ['body'], 'idle'), { cell: [40, 80], frames: 4, root: [20, 76] });
  assert.equal(boxOf(index, 'man', ['body'], 'fly'), null);
  // A first-person cell placed on the screen: the box runs from the screen's corner to the cell's far side.
  const first = readIndex({
    bodies: { man: { moves: { rest: { cell: [10, 20], frames: 1, at: [300, 180] } }, layers: {} } },
  });
  assert.deepEqual(boxOf(first, 'man', ['body'], 'rest'), { cell: [310, 200], frames: 1, root: [0, 0] });
});

test("a strip's path names its body, layer and move, and its depth", () => {
  assert.equal(stripPath('man', 'body', 'idle'), 'man/body_idle.png');
  assert.equal(stripPath('woman', 'blade_hip', 'walk', true), 'woman/blade_hip_walk_z.png');
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  boxOf,
  draws,
  FIRST_PERSON,
  framesOf,
  hiddenParts,
  layerCell,
  movesOf,
  muzzleOf,
  readIndex,
  stripPath,
} from './looks.ts';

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
  assert.deepEqual(index.tones, {});
  assert.deepEqual(readIndex({ ...INDEX, tones: { skin: 1, hair: 2 } }).tones, { skin: 1, hair: 2 });
  assert.deepEqual(index.depth, { base: -2, scale: 5000 });
  assert.equal(framesOf(index, 'man', 'walk'), 8);
  assert.equal(framesOf(index, 'woman', 'walk'), 0);
  assert.deepEqual(movesOf(index, 'man'), ['idle', 'walk']);
  assert.ok(draws(index, 'man', 'blade', 'idle'));
  assert.ok(!draws(index, 'man', 'blade', 'walk'));
  assert.deepEqual(layerCell(index, 'man', 'blade', 'idle')?.cell, [70, 90]);
  assert.deepEqual(layerCell(index, 'man', 'body', 'idle')?.cell, [40, 80]);
});

test("No Shores' `anims` and a missing depth are read too", () => {
  const index = readIndex({
    bodies: { man: { anims: { blade_idle: { cell: [100, 60], frames: 1, root: [50, 58] } }, layers: {} } },
  });
  assert.deepEqual(index.bodies.man?.moves.blade_idle?.root, [50, 58]);
  assert.deepEqual(index.depth, { base: -3, scale: 10000 });
});

test('first person’s index, its one figure’s moves at its top, is read as a body whose strips lie in its folder', () => {
  const first = readIndex({
    moves: { blade_idle: { cell: [215, 67], frames: 1, hold: 'blade', root: [-201, -133] } },
    layers: { body: ['blade_idle'] },
    screen: [320, 200],
    tones: { skin: 1 },
  });
  assert.ok(draws(first, FIRST_PERSON, 'body', 'blade_idle'));
  assert.deepEqual(first.tones, { skin: 1 });
  assert.equal(stripPath(FIRST_PERSON, 'body', 'blade_idle'), 'fp/body_blade_idle.png');
  // The cell lies right of and below the screen's corner: the box runs from that corner to the cell's far side.
  assert.deepEqual(boxOf(first, FIRST_PERSON, ['body'], 'blade_idle'), { cell: [416, 200], frames: 1, root: [0, 0] });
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

test('a worn layer’s hidden parts are read as bits by their numbers, and the stack’s hide them all between them', () => {
  const index = readIndex({
    ...INDEX,
    hides: { suit: ['torso', 'arm_L', 'barefoot_R'], helmet: ['skull'] },
  });
  assert.equal(index.hides.suit, (1 << 1) | (1 << 2) | (1 << 8));
  assert.equal(hiddenParts(index, ['body', 'suit', 'helmet']), (1 << 1) | (1 << 2) | (1 << 6) | (1 << 8));
  assert.equal(hiddenParts(index, ['body', 'blade']), 0);
  assert.deepEqual(readIndex(INDEX).hides, {});
  assert.throws(() => readIndex({ ...INDEX, hides: { suit: ['tail'] } }), /name no part tail for suit/);
  assert.throws(() => readIndex({ ...INDEX, hides: { suit: 'torso' } }), /list no parts for suit/);
});

test('the box holds every layer about the root', () => {
  const index = readIndex(INDEX);
  assert.deepEqual(boxOf(index, 'man', ['body', 'blade'], 'idle'), { cell: [70, 90], frames: 4, root: [30, 86] });
  assert.deepEqual(boxOf(index, 'man', ['body'], 'idle'), { cell: [40, 80], frames: 4, root: [20, 76] });
  assert.equal(boxOf(index, 'man', ['body'], 'fly'), null);
});

test("a strip's path names its body, layer and move, and its depth", () => {
  assert.equal(stripPath('man', 'body', 'idle'), 'man/body_idle.png');
  assert.equal(stripPath('woman', 'blade_hip', 'walk', true), 'woman/blade_hip_walk_z.png');
});

test('a move’s muzzle is read a frame in each view, and first person’s aim, lens and window a frame each', () => {
  const figure = readIndex({
    bodies: {
      man: {
        moves: {
          rifle_shot: {
            cell: [90, 90],
            frames: 2,
            root: [45, 88],
            muzzle: [0, 1, 2, 3, 4].map((view) => [
              [60 + view, 30],
              [61 + view, 29],
            ]),
          },
        },
        layers: { rifle: ['rifle_shot'] },
      },
    },
  });
  assert.deepEqual(muzzleOf(figure, 'man', 'rifle_shot', 3, 1), [64, 29]);
  assert.equal(muzzleOf(figure, 'man', 'rifle_shot', 0, 2), null);
  const first = readIndex({
    moves: {
      rifle_aim_optic: {
        cell: [200, 120],
        frames: 1,
        root: [-120, -80],
        muzzle: [[170, 96]],
        aim: [[160, 100]],
        lens: [[160, 100, 30]],
      },
      rifle_aim_reddot: { cell: [200, 120], frames: 1, root: [-120, -80], window: [[160, 101, 9, 7]] },
    },
    layers: {},
  });
  assert.deepEqual(muzzleOf(first, FIRST_PERSON, 'rifle_aim_optic', 0, 0), [170, 96]);
  assert.deepEqual(first.bodies.fp?.moves.rifle_aim_optic?.lens, [[160, 100, 30]]);
  assert.deepEqual(first.bodies.fp?.moves.rifle_aim_reddot?.window, [[160, 101, 9, 7]]);
  assert.equal(first.bodies.fp?.moves.rifle_aim_reddot?.aim, undefined);
  const short = { moves: { rifle_shot: { cell: [9, 9], frames: 2, root: [0, 0], muzzle: [[1, 2]] } }, layers: {} };
  assert.throws(() => readIndex(short), /muzzle has not one a frame/);
  const bent = { moves: { rifle_shot: { cell: [9, 9], frames: 1, root: [0, 0], lens: [[1, 2]] } }, layers: {} };
  assert.throws(() => readIndex(bent), /lens in frame 0 is not 3 numbers/);
});

test('the rifle’s counter is read as its glass’s corners or null a frame, and a move without one has none', () => {
  // A fragment of the first-person index in the shape the forge writes: one value a frame, null where it is hidden.
  const glass = [150, 160, 162, 161, 162, 167, 150, 166];
  const first = readIndex({
    moves: {
      rifle_shot: { cell: [251, 127], frames: 3, root: [-165, -73], counter: [glass, null, glass] },
      rifle_ready: { cell: [239, 113], frames: 1, root: [-177, -87] },
    },
    layers: { rifle: ['rifle_shot', 'rifle_ready'] },
  });
  assert.deepEqual(first.bodies.fp?.moves.rifle_shot?.counter, [glass, null, glass]);
  assert.equal(first.bodies.fp?.moves.rifle_ready?.counter, undefined);
  const bent = { moves: { rifle_shot: { cell: [9, 9], frames: 1, root: [0, 0], counter: [[1, 2, 3]] } }, layers: {} };
  assert.throws(() => readIndex(bent), /counter in frame 0 is not 8 numbers/);
  const hidden = { moves: { rifle_shot: { cell: [9, 9], frames: 1, root: [0, 0], lens: [null] } }, layers: {} };
  assert.throws(() => readIndex(hidden), /lens in frame 0 is not 3 numbers/);
});

// The index as the forge writes it for a figure's run and for first person's; tools/forge/test_output.py keeps the
// sample equal to what the forge writes, so the page and the forge cannot drift apart unseen.
const SAMPLE = JSON.parse(readFileSync(new URL('./forge-index.sample.json', import.meta.url), 'utf8')) as {
  figure: unknown;
  firstPerson: unknown;
};

test('the page reads the index the forge writes, for a figure and for first person', () => {
  const figure = readIndex(SAMPLE.figure);
  assert.equal(framesOf(figure, 'man', 'rifle_shot'), 2);
  assert.deepEqual(movesOf(figure, 'man'), ['idle', 'rifle_shot']);
  assert.deepEqual(layerCell(figure, 'man', 'rifle', 'rifle_shot'), { cell: [96, 112], frames: 2, root: [47, 100] });
  assert.equal(figure.bodies.man?.moves.rifle_shot?.muzzle?.length, 5);
  assert.deepEqual(figure.order, { rifle: 0.5 });
  assert.equal(hiddenParts(figure, ['attire']), (1 << 1) | (1 << 2));
  assert.deepEqual(figure.tones, { skin: 1, hair: 2, element: 3 });
  const firstPerson = readIndex(SAMPLE.firstPerson).bodies[FIRST_PERSON];
  assert.deepEqual(firstPerson?.moves.rifle_aim_reddot?.aim, [[160, 100]]);
  assert.deepEqual(firstPerson?.moves.rifle_aim_reddot?.window, [[160, 100, 9, 7]]);
  assert.deepEqual(firstPerson?.moves.rifle_ready?.counter, [[200, 150, 214, 148, 215, 156, 201, 158], null]);
  assert.deepEqual(firstPerson?.layers.rifle, ['rifle_ready', 'rifle_aim_reddot']);
  assert.equal(framesOf(readIndex(SAMPLE.firstPerson), FIRST_PERSON, 'run'), 8);
  assert.deepEqual(firstPerson?.layers.body, ['rifle_ready', 'run']);
});

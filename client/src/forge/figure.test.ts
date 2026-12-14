import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLADE, type Figure, layersOf, mirroredLayers, RIFLE } from './figure.ts';
import { readIndex } from './looks.ts';

/** An index where each layer named draws in every move named, and the closed helmet hides the face. */
function indexOf(layers: readonly string[], moves = ['idle', 'blade_draw', 'blade_idle']) {
  const cell = { cell: [10, 10], frames: 1, root: [5, 9] };
  const man = {
    moves: Object.fromEntries(moves.map((move) => [move, cell])),
    layers: Object.fromEntries(layers.map((layer) => [layer, moves])),
  };
  return readIndex({ bodies: { man }, hides: { helmet_meridian: ['skull'] } });
}

const ALL = [
  'body',
  'head_ears',
  'hair_crop',
  'hair_long',
  'hair_long_suited',
  'brows',
  'outfit_usc_patrol',
  'helmet_usc_patrol',
  'outfit_meridian',
  'helmet_meridian',
  'blade',
  'blade_folded',
  'blade_hip',
  'rifle',
  'rifle_back',
];
const bare: Figure = { body: 'man', hair: 'crop', outfit: 'none', helmet: false, carried: [] };

test('a bare figure stacks its body, its head parts, its hair and brows', () => {
  assert.deepEqual(layersOf(bare, 'idle', indexOf(ALL)), ['body', 'head_ears', 'hair_crop', 'brows']);
});

test('the outfit chosen is worn over the body, its helmet hides the hair, and a closed one the brows', () => {
  const index = indexOf(ALL);
  assert.deepEqual(layersOf({ ...bare, outfit: 'usc_patrol' }, 'idle', index), [
    'body',
    'head_ears',
    'hair_crop',
    'brows',
    'outfit_usc_patrol',
  ]);
  assert.deepEqual(layersOf({ ...bare, outfit: 'usc_patrol', helmet: true }, 'idle', index), [
    'body',
    'head_ears',
    'brows',
    'outfit_usc_patrol',
    'helmet_usc_patrol',
  ]);
  assert.deepEqual(layersOf({ ...bare, outfit: 'meridian', helmet: true }, 'idle', index), [
    'body',
    'head_ears',
    'outfit_meridian',
    'helmet_meridian',
  ]);
  assert.deepEqual(layersOf({ ...bare, helmet: true }, 'idle', index), ['body', 'head_ears', 'hair_crop', 'brows']);
});

test('hair that hangs is hung clear of an outfit where one is worn', () => {
  const index = indexOf(ALL);
  const long: Figure = { ...bare, hair: 'long' };
  assert.deepEqual(layersOf(long, 'idle', index).slice(2, 3), ['hair_long']);
  assert.deepEqual(layersOf({ ...long, outfit: 'meridian' }, 'idle', index).slice(2, 3), ['hair_long_suited']);
  // A style the forge draws no way over an outfit (it hangs nothing) keeps its own.
  assert.deepEqual(layersOf({ ...bare, outfit: 'meridian' }, 'idle', index).slice(2, 3), ['hair_crop']);
});

test('each weapon shows where it is: stowed where it hangs, in hand, or the layer a draw shows', () => {
  const index = indexOf(ALL);
  const carried = (blade: Figure['carried'][number]['carry'], rifle: Figure['carried'][number]['carry']) =>
    layersOf(
      {
        ...bare,
        carried: [
          { weapon: BLADE, carry: blade },
          { weapon: RIFLE, carry: rifle },
        ],
      },
      'idle',
      index,
    );
  assert.deepEqual(carried('stowed', 'stowed').slice(-2), ['blade_hip', 'rifle_back']);
  assert.deepEqual(carried('held', 'stowed').slice(-2), ['blade', 'rifle_back']);
  assert.deepEqual(carried('stowed', 'held').slice(-2), ['blade_hip', 'rifle']);
  // Through a draw the folded blade shows where the forge draws it, else the lit one.
  assert.deepEqual(carried('moving', 'stowed').slice(-2), ['blade_folded', 'rifle_back']);
  const unfolded = indexOf(ALL.filter((layer) => layer !== 'blade_folded'));
  const drawn = layersOf({ ...bare, carried: [{ weapon: BLADE, carry: 'moving' }] }, 'idle', unfolded);
  assert.deepEqual(drawn.slice(-1), ['blade']);
});

test('only what the forge draws in the move is stacked', () => {
  const index = readIndex({
    bodies: {
      man: {
        moves: { idle: { cell: [1, 1], frames: 1, root: [0, 0] }, roll: { cell: [1, 1], frames: 1, root: [0, 0] } },
        layers: { body: ['idle', 'roll'], blade_hip: ['idle'] },
      },
    },
  });
  const figure: Figure = { ...bare, carried: [{ weapon: BLADE, carry: 'stowed' }] };
  assert.deepEqual(layersOf(figure, 'idle', index), ['body', 'blade_hip']);
  assert.deepEqual(layersOf(figure, 'roll', index), ['body']);
});

test("mirrored, each side's pieces wear their twins together where every one has its twin", () => {
  const index = indexOf([...ALL, 'blade_hip_l', 'blade_l', 'hair_sidebraid', 'hair_sidebraid_l']);
  assert.deepEqual(mirroredLayers(['body', 'hair_sidebraid', 'blade_hip'], 'idle', index, 'man'), [
    'body',
    'hair_sidebraid_l',
    'blade_hip_l',
  ]);
  assert.deepEqual(mirroredLayers(['body', 'blade'], 'idle', index, 'man'), ['body', 'blade_l']);
  // The rifle has no twin drawn, so a held group with it keeps the plain mirror.
  assert.deepEqual(mirroredLayers(['body', 'blade', 'rifle'], 'idle', index, 'man'), ['body', 'blade', 'rifle']);
  // A piece slung across the back keeps the hips' plain mirror.
  assert.deepEqual(mirroredLayers(['body', 'blade_hip', 'rifle_back'], 'idle', index, 'man'), [
    'body',
    'blade_hip',
    'rifle_back',
  ]);
});

test('the fitted sight rides on the rifle, in hand and slung, and only the fitted one is drawn', () => {
  const sights = ['iron', 'reddot', 'optic'].flatMap((sight) => [`sight_${sight}`, `sight_${sight}_back`]);
  const index = indexOf([...ALL, ...sights]);
  const armed = (carry: Figure['carried'][number]['carry'], sight?: string) =>
    layersOf({ ...bare, carried: [{ weapon: RIFLE, carry }], ...(sight ? { sight } : {}) }, 'idle', index);
  assert.deepEqual(armed('held', 'reddot').slice(-2), ['rifle', 'sight_reddot']);
  assert.deepEqual(armed('stowed', 'optic').slice(-2), ['rifle_back', 'sight_optic_back']);
  assert.deepEqual(armed('held').slice(-1), ['rifle']);
  const undrawn = layersOf(
    { ...bare, carried: [{ weapon: RIFLE, carry: 'held' }], sight: 'iron' },
    'idle',
    indexOf(ALL),
  );
  assert.deepEqual(undrawn.slice(-1), ['rifle']);
});

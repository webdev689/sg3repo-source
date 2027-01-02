import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { hear } from './hear.ts';

const all = (line: string) => hear(line).entities.map(({ kind, head, named }) => `${kind} ${head}${named ? '*' : ''}`);

test('every planet is known by its name', () => {
  for (const id of PLANETS.keys()) assert.deepEqual(all(`i went to ${id}`), [`planet ${id}*`], id);
});

test("the game's own names, however they are written", () => {
  assert.deepEqual(all('skitties and a bulwark at cold harbor'), [
    'enemy skitterling',
    'enemy bulwark',
    'place cold harbor*',
  ]);
  assert.deepEqual(all('bring the meerkat cannon'), ['vehicle meerkat']);
  assert.deepEqual(all('2 med patches and a repair kit'), ['number medpatch', 'gear medpatch', 'gear repair kit']);
  assert.deepEqual(all('CRIMSON all the way'), ['faction crimson*']);
  assert.deepEqual(all('the ice house is next'), ['mission ice house*']);
  assert.deepEqual(all('see you in sol court'), ['place sol court*']);
  assert.deepEqual(all('the lattice took it'), ['enemy lattice']);
});

test('a planet named for an everyday word is one only where a planet can stand', () => {
  assert.deepEqual(all('is thorn still ours'), ['planet thorn*']);
  assert.deepEqual(all('we go to ember'), ['planet ember*']);
  assert.ok(!all('got a thorn in my foot').includes('planet thorn*'));
  assert.ok(!all('the last ember went out').includes('planet ember*'));
});

test('a name given to somebody is theirs, not the game’s', () => {
  assert.deepEqual(all('my cat is called Ember'), ['animal cat', 'animal ember*']);
  assert.deepEqual(all('her name is Thorn'), ['person thorn*']);
});

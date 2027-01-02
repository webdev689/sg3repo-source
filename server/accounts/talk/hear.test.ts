import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

test('a line is heard whole', () => {
  const heard = hear('wait no my dog Biscuit sees the vet on tuesday, what day did i say?');
  assert.equal(heard.clean, 'wait no my dog biscuit sees the vet on tuesday, what day did i say?');
  assert.deepEqual(
    heard.entities.map(({ kind, text }) => `${kind} ${text}`),
    ['animal dog', 'animal Biscuit', 'person vet', 'day tuesday'],
  );
  assert.deepEqual(heard.questions, [{ wants: 'when', about: ['day'], of: 'you', recalls: true }]);
  assert.ok(heard.corrects);
});

test('entities stand in the order of the line, and where their words do', () => {
  const { entities, words } = hear('on friday 3 cats and my uncle Theo went to Leeds');
  for (const [spot, { from, to }] of entities.entries()) {
    assert.ok(from >= 0 && to > from && to <= words.length);
    assert.ok(spot === 0 || entities[spot - 1]!.from <= from);
  }
});

test('the same line is always heard the same, and a name from an object is no surprise', () => {
  const line = 'my friend constructor and toString went to hasOwnProperty';
  assert.deepEqual(hear(line), hear(line));
});

test('a line takes well under a millisecond', () => {
  const lines = [
    'hey just got home, my dog ate the sofa',
    'do we go left or right',
    'ugh failed my driving test again lol',
  ];
  for (let warm = 0; warm < 200; warm++) lines.forEach(hear);
  const from = performance.now();
  for (let round = 0; round < 300; round++) lines.forEach(hear);
  assert.ok((performance.now() - from) / 900 < 1);
});

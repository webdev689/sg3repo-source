import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namesIn, plain } from './factsNames.ts';

test('a line is put in plain words', () => {
  assert.equal(plain("What's the DMG on a Longwatch??"), 'what is the damage on a longwatch');
  assert.equal(plain('i need 1,200 creds rn'), 'i need 1200 credits right now');
  assert.equal(plain('we hold three of six'), 'we hold 3 of 6');
});

test('planets, regions and sides are found, a region before a planet of the same word', () => {
  assert.deepEqual(namesIn(plain('who has Ember and cold harbour')).planets, ['ember']);
  assert.deepEqual(namesIn(plain('who has Ember and cold harbour')).regions, ['tern/cold-harbor']);
  assert.deepEqual(namesIn(plain('is coldharbor safe')).regions, ['tern/cold-harbor']);
  assert.deepEqual(namesIn(plain('did the collective take it from dorset')).sides, ['Saturnian', 'Dorset']);
});

test('a name with one letter wrong is still that name, and a real word is not', () => {
  assert.equal(namesIn('the longwach').guns[0]?.name, 'Longwatch');
  assert.deepEqual(namesIn('i follow you, rough day').planets, []);
  assert.deepEqual(namesIn('what does a carbine do').guns, []);
  assert.deepEqual(namesIn('call an orbital barrage').guns, []);
});

test('grades, ranks, difficulties and kinds of fire are found', () => {
  const names = namesIn(plain('a legendary sniper on slow fire, for hard, my sergeant wants it'));
  assert.deepEqual([names.tier, names.models, names.fires, names.levels, names.rank], [3, [2], ['low'], [2], 3]);
});

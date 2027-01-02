import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { take } from './take.ts';
import type { Sense } from './types.ts';

const first = (line: string, before = {}, soFar?: Sense) => take(hear(line), before, soFar).reads[0]!.move;

test('a line of several sentences is known by any one of them', () => {
  const { reads } = take(hear('The bus was late again. My cat will not eat. Anyway.'), {});
  assert.ok(reads.some(({ move }) => move.startsWith('pets.')));
  assert.ok(reads.every(({ sure }) => sure >= 0 && sure <= 1));
});

test('what the talk is on counts for more, and fades with every line', () => {
  const pets = take(hear('my dog is ill and will not eat'), {}).sense;
  assert.ok(pets.about['pets']! > 0.5);
  assert.ok(pets.feel < 0);
  const chance = (soFar?: Sense) =>
    take(hear('he is much better today'), {}, soFar)
      .reads.filter(({ move }) => move.startsWith('pets.'))
      .reduce((sum, { sure }) => sum + sure, 0);
  assert.ok(chance(pets) > chance());
  const later = take(hear('ok'), {}, pets).sense;
  assert.ok(later.about['pets']! > 0 && later.about['pets']! <= pets.about['pets']! / 2 + 0.05);
});

test('a joke at the door goes its whole way', () => {
  assert.equal(first('heres one. knock knock'), 'play.knock');
  assert.equal(first('Olive you too', { mine: 'play.knock_who' }), 'play.knock_punch');
  assert.equal(first('out of ten?', { mine: 'play.knock_punch' }), 'play.rate_joke');
});

test('words that leave no doubt are not left to the reader', () => {
  assert.equal(first('which faction are you'), 'self.faction_which');
  assert.equal(first('can i ask you something'), 'short.can_i_ask');
  assert.equal(first('are you there?'), 'hello.there');
  assert.equal(first('r u a bot'), 'real.plain');
  assert.notEqual(first('are you bringing a person with you'), 'real.plain');
});

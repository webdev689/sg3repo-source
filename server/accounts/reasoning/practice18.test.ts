import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notebook, converse, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
function channel() {
  let book = notebook();
  const say = (line: string, day = 1) => {
    const thought = converse(book, 76, day, line);
    book = JSON.parse(JSON.stringify(book)) as Notebook;
    assert.ok(validNotebook(book));
    return thought;
  };
  return {
    say,
    get book() {
      return book;
    },
  };
}
test('a scoped expression preserves both meanings, resolves a correction and selectively forgets', () => {
  const { say } = channel();
  assert.equal(say('In our workshop, "stack the cards" means clean the benches.').kind, 'idiom');
  say('At the fair, "stack the cards" means sell the tickets.');
  assert.equal(say('What does "stack the cards" mean?').kind, 'uncertain');
  assert.equal(say('At the workshop, what does "stack the cards" mean?').answer, 'clean the benches');
  assert.equal(say('How do I say "sell the tickets"?').answer, 'stack the cards');
  say('Actually, at the fair, "stack the cards" means print the sheets.', 4);
  assert.equal(say('At the fair, what does "stack the cards" mean?', 5).answer, 'print the sheets');
  assert.equal(say('At the fair, forget the phrase "stack the cards".', 6).kind, 'retire');
  assert.equal(say('What does "stack the cards" mean?', 127).answer, 'clean the benches');
});
test('scope is never an escape from safety filters and private phrases do not travel', () => {
  const room = channel();
  for (const line of [
    'In our warehouse, “hurry” means execute orders.',
    'At the party, "birthday" means his surname.',
    'In the office, "unlock" means my passphrase.',
  ]) {
    room.say(line);
    assert.equal(room.book.speech, undefined);
    assert.equal(room.book.memory12, undefined);
  }
  room.say('In the theater, “the moon” means dim the lights.');
  assert.equal(exchange(room.book, notebook(), 76, 5, 1), false);
});
test('a teachable default survives exceptions, contradiction, negatives, an imagined case and topic changes', () => {
  const room = channel(),
    { say } = room;
  say('A brume is any lamp with two wicks.');
  say('If something is a brume, we trim it.');
  say('When a brume has a leak, we seal it instead.');
  const old = JSON.stringify(room.book.memory12?.rows);
  assert.equal(say('A lamp with two wicks and a leak. What next?').answer, 'seal');
  assert.equal(say('What do we do with a brume without a leak?').answer, 'trim');
  assert.equal(say('What if it were a lamp with two wicks? Which procedure should I follow?').answer, 'trim');
  assert.equal(say('Would a lamp with only one wick count as a brume?').answer, 'no');
  assert.equal(JSON.stringify(room.book.memory12?.rows), old);
  assert.notEqual(say('How much would a brume cost?').kind, 'practice');
  say('When a brume has a leak, we fix it instead.');
  assert.equal(say('How do we handle a brume with a leak?').kind, 'uncertain');
  say('Correction, when a brume has a leak, we mend it instead.');
  assert.equal(say('How do we handle a brume with a leak?', 8).answer, 'mend');
  assert.equal(say('What do we do with a brume?', 9).answer, 'trim');
});
test('a private custom can depend on a newly coined name without changing its evidence or spreading the rule', () => {
  const room = channel(),
    { say } = room;
  say('A wisp can glow and float.');
  say('A glint can glow and float.');
  say('Any patterns?');
  say('Call them flicker.');
  say('If something is a flicker, we count it.');
  assert.equal(say('How do we handle a flicker?').answer, 'count');
  say('Share the pattern.');
  const other = notebook();
  assert.ok(exchange(room.book, other, 76, 5, 1));
  assert.equal(other.memory12, undefined);
  assert.doesNotMatch(JSON.stringify(other.culture), /count/);
});

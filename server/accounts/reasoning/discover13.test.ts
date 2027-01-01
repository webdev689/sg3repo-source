import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notebook, converse, initiate, validNotebook, exchange } from '../commandOpen.ts';
import { mine, samples } from './discover13.ts';

function pair(id = 8) {
  const book = notebook();
  for (const line of ['A wisp can glow and float.', 'A glint can float and glow.']) converse(book, id, 1, line);
  return book;
}
test('a new word arises unprompted from live examples and never becomes an observed fact', () => {
  const book = pair();
  const before = JSON.stringify(book.memory12);
  const proposal = initiate(book, 8, 2);
  assert.ok(proposal);
  assert.match(proposal, /float and can glow/);
  assert.equal(initiate(book, 8, 2), undefined);
  const [word] = book.discovery!;
  assert.equal(before, JSON.stringify(book.memory12));
  assert.ok(!JSON.stringify(book.facts).includes(word));
  assert.equal(converse(book, 8, 3, 'What does ' + word + ' mean?').answer, word);
  assert.equal(converse(book, 8, 3, 'Call them sparks').answer, 'sparks');
  assert.equal(converse(book, 8, 10, 'What are sparks?').answer, 'sparks');
  assert.ok(validNotebook(JSON.parse(JSON.stringify(book))));
  assert.ok(!validNotebook({ ...book, discovery: ['fake', ['can glow', 'can glow'], 2] }));
  assert.ok(!validNotebook({ ...book, discovery: ['fake', ['can float', 'can glow'], 11] }));
});
test('positive, unknown and refuted examples have different consequences', () => {
  const book = pair();
  const say = (words: string) => converse(book, 8, 2, words);
  assert.equal(say('Hey, spot any patterns?').kind, 'discovery');
  say('Mica can float.');
  assert.equal(say('Does mica fit?').answer, 'unknown');
  say('Mica can glow.');
  assert.equal(say('Does mica fit?').answer, 'yes');
  say('Actually mica cannot glow.');
  assert.equal(say('Does mica fit?').answer, 'no');
  say('Actually a wisp cannot float.');
  assert.equal(say('Does the pattern still hold?').answer, 'withdrawn');
  assert.deepEqual(mine(book), []);
  say('forget everything');
  assert.ok(!book.discovery);
  assert.equal(samples(book).size, 0);
});
test('repetition, hearsay and private expressions are not corroboration', () => {
  const book = notebook();
  for (let i = 0; i < 5; i++) converse(book, 2, i, 'A wisp can glow and float.');
  assert.equal(mine(book).length, 0);
  const other = pair();
  exchange(other, book, 8, 2, 6);
  assert.equal(mine(book).length, 0);
  const before = JSON.stringify(book);
  assert.equal(converse(book, 2, 6, 'My password is test. Spot any patterns?').kind, 'private');
  assert.equal(before, JSON.stringify(book));
});
test('supports competing patterns, deterministic reranking, and targeted exploration', () => {
  const book = pair();
  for (const name of ['kite', 'lark']) converse(book, 8, 2, 'A ' + name + ' can fly and sing.');
  assert.equal(mine(book).length, 2);
  const first = converse(book, 8, 2, 'Any patterns for lark and kite?');
  assert.match(first.text, /fly and can sing/);
  const second = converse(book, 8, 2, 'Another one?');
  assert.match(second.text, /float and can glow/);
  assert.notEqual(second.answer, first.answer);
  assert.equal(converse(book, 8, 2, 'Forget the pattern').kind, 'retire');
  assert.equal(book.discovery, undefined);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const word = (line: string, which: string) => hear(line).words.find(({ word }) => word === which)!;
const tagOf = (line: string, which: string) => word(line, which).tag;

test('a word of many uses is what the words beside it make it', () => {
  assert.equal(tagOf('i play every sunday', 'play'), 'verb');
  assert.equal(tagOf('she is in the school play', 'play'), 'noun');
  assert.equal(tagOf('do i just farm the easy ones', 'farm'), 'verb');
  assert.equal(tagOf('we live on a farm', 'farm'), 'noun');
  assert.equal(tagOf('i need a drink', 'drink'), 'noun');
  assert.equal(tagOf('the water is cold', 'cold'), 'adjective');
  assert.equal(tagOf('were you just waiting around', 'waiting'), 'verb');
  assert.equal(tagOf('youre way too calm', 'way'), 'adverb');
  assert.equal(tagOf('it is a long way', 'way'), 'noun');
});

test('the small words have their own tags', () => {
  assert.equal(tagOf('not him', 'not'), 'not');
  assert.equal(tagOf('lol ok', 'lol'), 'shout');
  assert.equal(tagOf('why though', 'why'), 'question');
  assert.equal(tagOf('12 seats', '12'), 'number');
  assert.equal(tagOf('hello Petra', 'petra'), 'name');
  assert.equal(tagOf('and then', 'and'), 'joiner');
  assert.equal(tagOf('hm.', '.'), 'mark');
});

test('each word has its plain form', () => {
  const plain = (line: string) => hear(line).words.map(({ lemma }) => lemma);
  assert.deepEqual(plain('we went home'), ['we', 'go', 'home']);
  assert.deepEqual(plain('two cats ate boxes'), ['two', 'cat', 'eat', 'box']);
  assert.equal(word('i was hoping for it', 'hoping').lemma, 'hope');
  assert.equal(word('i was hopping about', 'hopping').lemma, 'hop');
  assert.equal(word('the children are here', 'children').lemma, 'child');
});

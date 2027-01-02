// The pieces a planning line falls into, whom each is about, and the player's words turned for the commander to say.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { actOf, bare, type Cast, core, meet, piecesIn, sentencesOf, shared, turn, whoStarts } from './planWords.ts';

const castOf = (line: string): Cast => {
  const cast: Cast = { names: new Map(), sex: new Map() };
  meet(cast, { heard: hear(line) }, []);
  return cast;
};

test('what people say before they say it is put aside', () => {
  assert.equal(bare('ok so you take the left'), 'you take the left');
  assert.equal(bare('alright change of plan, me first'), 'me first');
  assert.equal(bare('no wait hard first'), 'hard first');
});

test('a line falls into sentences, and a sentence into pieces', () => {
  const texts = (line: string) => sentencesOf({ by: 'you', heard: hear(line) }).map(({ text }) => text);
  assert.deepEqual(texts('You left. Me right?'), ['you left', 'me right']);
  assert.deepEqual(texts('hard first, and if she does well we go up'), ['hard first', 'and if she does well we go up']);
  assert.deepEqual(
    piecesIn('me first, then you, and kai last').map(({ text, then }) => [text, then]),
    [
      ['me first', false],
      ['you', true],
      ['kai last', false],
    ],
  );
});

test('the words of the player turn round', () => {
  const cast = castOf('Kai comes too');
  assert.equal(turn('cover me and my guy', 'you', cast), 'cover you and your guy');
  assert.equal(turn('wait until i say', 'you', cast), 'wait until you say');
  assert.equal(turn('follow kai to the mine', 'you', cast), 'follow Kai to the mine');
  assert.equal(turn('the one behind you', 'you', cast), 'the one behind me');
});

test('whom a piece is about', () => {
  const cast = castOf('Bram is strong and Tilly is quick, she runs');
  assert.equal(whoStarts('you take it', 'you', cast)?.who, 'me');
  assert.equal(whoStarts('i take it', 'you', cast)?.who, 'you');
  assert.equal(whoStarts('bram goes first', 'you', cast)?.who, 'Bram');
  assert.equal(whoStarts('she goes first', 'you', cast)?.who, 'Tilly');
  assert.equal(whoStarts('my brother goes first', 'you', cast)?.who, 'your brother');
});

test('verbs of doing, and the words two things share', () => {
  assert.equal(actOf('covers'), 'cover');
  assert.equal(actOf('left'), undefined);
  assert.ok(core('the small nest by the river').length >= 2);
  assert.ok(shared('fix the breaker', 'the breaker') > 0);
  assert.equal(shared('the left gate', 'the core'), 0);
});

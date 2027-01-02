import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const same = (lines: Readonly<Record<string, string>>) => {
  for (const [line, clean] of Object.entries(lines)) assert.equal(hear(line).clean, clean);
};

test('slang and contractions are written out in the same order', () => {
  same({
    "i'm gonna b late, dont w8 up": 'i am going to be late, do not wait up',
    'u good? wyd tmrw': 'you good? what are you doing tomorrow',
    'idk tbh': 'i do not know to be honest',
    "she's been out, he's here": 'she has been out, he is here',
    "i shouldn't of gone": 'i should not have gone',
    'hw do i heal': 'how do i heal',
  });
});

test('an apostrophe left out is put back only where the words around it say so', () => {
  same({
    'ill go first': 'i will go first',
    'my nan is ill': 'my nan is ill',
    'its raining and its tail is wet': 'it is raining and its tail is wet',
    'were leaving now': 'we are leaving now',
    'they were leaving': 'they were leaving',
    'my cats being weird': 'my cat is being weird',
    'my cats are weird': 'my cats are weird',
    'her names pepper': 'her name is pepper',
    'the shed is on fire': 'the shed is on fire',
    'shed like that': 'she would like that',
  });
});

test('a typo is put right where it can only be one word', () => {
  same({
    'i beleive teh vet': 'i believe the vet',
    'see you tommorow mornign': 'see you tomorrow morning',
    'i definately recieved it': 'i definitely received it',
    'yesss soooo good': 'yes so good',
  });
});

test('a name or a word of the game is never taken for a typo', () => {
  same({
    'my friend Jonhas and his dog Piza': 'my friend jonhas and his dog piza',
    'skitters on nacre, ravagers on orra': 'skitters on nacre, ravagers on orra',
    'she is called Tusday': 'she is called tusday',
  });
});

test('every word keeps what was written for it', () => {
  const { words } = hear("she's gonna win");
  assert.deepEqual(
    words.map(({ raw, word }) => [raw, word]),
    [
      ["she's", 'she'],
      ['', 'is'],
      ['gonna', 'going'],
      ['', 'to'],
      ['win', 'win'],
    ],
  );
  assert.deepEqual(Object.keys(words[0]!), ['raw', 'word', 'lemma', 'tag']);
});

test('nothing, noise and very long lines are heard without harm', () => {
  for (const line of ['', '   ', '???', ':)', '\n', '👍👍', 'a'.repeat(5000), 'so '.repeat(2000), "'''", '@', '$'])
    assert.equal(typeof hear(line).clean, 'string');
  assert.ok(hear('so '.repeat(2000)).words.length <= 160);
});

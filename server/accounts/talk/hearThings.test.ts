import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const all = (line: string) =>
  hear(line).entities.map(({ kind, text, of }) => `${kind} ${text}${of ? ` of ${of}` : ''}`);
const same = (lines: Readonly<Record<string, string[]>>) => {
  for (const [line, found] of Object.entries(lines)) assert.deepEqual(all(line), found, line);
};

test('what a line is about, with its describing words and whose it is', () => {
  same({
    'get rid of the old sofa': ['thing old sofa'],
    'my sister is a pain': ['person sister of you'],
    'whats your favourite food': ['food favorite food of me'],
    'my small blue car wont start': ['thing small blue car of you'],
    'i made noodles': ['food noodles'],
    'the school play is soon': ['event school play'],
    'im opening a noodle place': ['place noodle place'],
    'i like gardening': ['activity gardening'],
  });
});

test('a thing of somebody named is theirs', () => {
  assert.deepEqual(all("Pepper's bowl is empty").slice(0, 2), ['person Pepper', 'thing bowl of Pepper']);
  const costume = hear('my daughter needs help with her costume').entities.find(({ head }) => head === 'costume');
  assert.equal(costume?.of, 'daughter');
});

test('sayings and what somebody is are not things', () => {
  same({
    'that was a piece of cake': [],
    'its raining cats and dogs': [],
    'are you a person or a bot': [],
    'im the manager': [],
    'watch our backs': [],
    'it came out like a brick': [],
    'im off to bed': [],
  });
});

test('a word of many uses is a thing only where it stands for one', () => {
  same({
    'can you book it': [],
    'i read a book': ['thing book'],
    'dont duck now': [],
    'my duck is loud': ['animal duck of you'],
    'we had duck for dinner': ['food duck', 'food dinner'],
  });
});

test('"she", "he" and "it" are tied to whoever the line named', () => {
  const pronoun = (line: string, head: string) => hear(line).entities.find((one) => one.head === head)?.pronoun;
  assert.equal(pronoun('my dog is ill, she wont eat', 'dog'), 'she');
  assert.equal(pronoun('my neighbour is loud and he never stops', 'neighbor'), 'he');
  assert.equal(pronoun('the vet can see her on friday', 'vet'), undefined);
  assert.equal(pronoun('my sisters are here', 'sister'), 'they');
});

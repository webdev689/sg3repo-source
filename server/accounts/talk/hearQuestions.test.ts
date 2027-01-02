import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const all = (line: string) =>
  hear(line).questions.map(
    ({ wants, of, options, recalls }) =>
      `${wants} ${of}${options ? ` {${options.join('/')}}` : ''}${recalls ? ' again' : ''}`,
  );
const same = (lines: Readonly<Record<string, string[]>>) => {
  for (const [line, found] of Object.entries(lines)) assert.deepEqual(all(line), found, line);
};

test('a question needs no mark', () => {
  same({
    'you in': ['yes me'],
    'how long til dawn': ['how long other'],
    'what do you want to eat': ['what me'],
    'do we wait here': ['yes us'],
    'why are they like this': ['why other'],
    'ok so who goes first': ['who other'],
    'any tips': ['yes other'],
    'how many of those did you get': ['how many me'],
  });
});

test('words that open questions elsewhere are no question here', () => {
  same({
    'i know who did it': [],
    'when the lights go we run': [],
    'what a mess': [],
    'the place where i grew up': [],
    'i had it since march': [],
    'you are right': [],
    'that is how it goes': [],
  });
});

test('a second language makes questions its own way', () => {
  same({
    'how i can land there?': ['how you'],
    'why you fight here': ['why me'],
    'you like fish?': ['yes me'],
    'what means this word': ['what other'],
  });
});

test('what a question offers to choose from', () => {
  same({
    'hot or smoky?': ['yes other {hot/smoky}'],
    'do we push on or pull back': ['yes us {push on/pull back}'],
    'who carries it, me or you': ['who other {me/you}'],
    'you coming or not': ['yes me'],
    'can we go or what': ['yes us'],
  });
});

test('asking for something said before', () => {
  same({
    'how many seats did i say': ['how many you again'],
    'whats my dog called': ['what you again'],
    'what was the plan again': ['what other again'],
    'remind me what she wanted': ['what other again'],
    'where were we': ['where us again'],
    'what did you just say': ['what me again'],
    'what did i do wrong': ['what you'],
    'can we do that again': ['yes us'],
    'remind me to call mum': [],
  });
});

test('two questions in one line are two', () => {
  same({ 'who are you with and why do you stay': ['who me', 'why me'], 'you there? you ok?': ['yes me', 'yes me'] });
});

test('what a question is about, in plain forms', () => {
  assert.deepEqual(hear('what was your first mission').questions[0]!.about, ['mission']);
  assert.deepEqual(hear('do you like cold places').questions[0]!.about, ['cold', 'place']);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followOf } from './follow.ts';
import { libraryOf } from './library.ts';
import type { Moves } from './moves.ts';
import type { Before } from './read.ts';
import { react } from './react.ts';
import { PARTS, talk, talkWith } from './talk.ts';
import { askOf, heardAs, NOW } from './talkForTests.ts';
import type { Heard, Move, Part, Turn } from './types.ts';

const moves: Moves = new Map<string, Move>([
  [
    'pets.ill',
    {
      when: 'says an animal is ill',
      replies: [{ say: "Is it drinking? Don't wait if not.", yes: 'Good.', no: 'Ring them now, then.' }],
    },
  ],
  ['short.yes', { when: 'agrees', replies: ['Right.'] }],
]);
/** Reads by one word, and keeps what it was told came before. */
const told: (Before & { clean: string })[] = [];
const sense = { about: {}, wants: {}, feel: 0 };
const read = ({ clean }: Heard, before: Before) => {
  told.push({ clean, ...before });
  return { sense, reads: [/cat/.test(clean) ? { move: 'pets.ill', sure: 0.9 } : { move: 'short.yes', sure: 0.4 }] };
};
const parts = [followOf(moves), libraryOf(moves)];
const turn = (whose: Turn['by'], text: string, mark?: Turn['mark']): Turn => ({
  by: whose,
  text,
  at: NOW - 60_000,
  ...(mark && { mark }),
});

test('a line is heard, read, answered and said in the voice of the commander', () => {
  const answer = talkWith(heardAs, read, parts)(askOf('my cat is ill'));
  assert.equal(answer.say, 'Is it drinking? Don’t wait if not.');
  assert.deepEqual(answer.mark, { move: 'pets.ill', reply: 0 });
  assert.equal(answer.sure, 0.9 * (0.88 * 0.94));
});

test('each past line is heard once, and the reader is told what came before', () => {
  told.length = 0;
  const heard: string[] = [];
  const past = [
    turn('you', 'my cat is ill'),
    turn('other', 'oh no'),
    turn('me', 'Is it drinking?', { move: 'pets.ill', reply: 0 }),
  ];
  const hear = (text: string) => {
    heard.push(text);
    return heardAs(text);
  };
  const answer = talkWith(hear, read, parts)(askOf('no', { past }));
  assert.equal(answer.say, 'Ring them now, then.');
  assert.deepEqual(heard, ['my cat is ill', 'oh no', 'Is it drinking?', 'no']);
  assert.deepEqual(told, [
    { clean: 'my cat is ill' },
    { clean: 'oh no', yours: 'pets.ill' },
    { clean: 'no', yours: 'pets.ill', mine: 'pets.ill' },
  ]);
  assert.deepEqual(
    answer.moment.past.map(({ reads }) => reads[0]?.move),
    ['pets.ill', 'short.yes', undefined],
  );
});

test('a part that knows better is heard over the library, and with nothing to go by they react', () => {
  const knows: Part = () => [{ say: 'Tuesday at 4.', sure: 0.98, mark: { move: 'recall.when' } }];
  assert.equal(talkWith(heardAs, read, [...parts, knows])(askOf('cat when')).say, 'Tuesday at 4.');
  const lost = talkWith(heardAs, () => ({ reads: [], sense }), [...parts, react])(askOf('blorp'));
  assert.equal(lost.mark.move, 'react.told');
});

test('a part that fails leaves the others to answer', ({ mock }) => {
  const logged = mock.method(console, 'error', () => undefined);
  const broken: Part = () => {
    throw new Error('no such region');
  };
  assert.match(talkWith(heardAs, read, [broken, ...parts])(askOf('my cat is ill')).say, /^Is it drinking/);
  assert.equal(logged.mock.callCount(), 1);
});

test('whoever asks whether this is a person is told, in every way it is put', () => {
  for (const line of [
    'are you a bot',
    'hey, are u a real person?',
    'is this an ai or a human',
    'am i talking to a computer',
    'so are you like an actual human being or a bot lol',
    'would you tell me if you were a bot',
  ]) {
    const { say } = talk(askOf(line));
    assert.match(say, /\b(?:AI|software|not a person|no to person|machine|code)\b/i, `${line}: ${say}`);
  }
});

test('the same ask has the same answer, whatever a player types', () => {
  assert.ok(PARTS.length >= 2);
  for (const line of [
    'hey',
    '',
    '?',
    '\u0000',
    '{who} {ship}',
    'x'.repeat(240),
    '😀😀',
    '"\'’“',
    'SELECT * FROM; --',
  ]) {
    const ask = askOf(line, { past: [turn('you', line), turn('me', line), turn('me', 'Ok?', { move: 'no.such' })] });
    const answer = talk(ask);
    assert.ok(answer.say.trim(), line);
    assert.ok(!/[{}]/.test(answer.say), answer.say);
    assert.equal(talk(ask).say, answer.say);
  }
});

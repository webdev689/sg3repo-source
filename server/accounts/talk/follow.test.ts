import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followOf } from './follow.ts';
import type { Moves } from './moves.ts';
import { entity, heardAs, momentAs, NOW, said } from './talkForTests.ts';
import type { HeardTurn, Move, Question } from './types.ts';

const moves: Moves = new Map<string, Move>([
  [
    'pets.ill',
    {
      when: 'says an animal is ill',
      replies: [
        {
          say: 'Is {who} drinking, at least?',
          why: 'A cat can skip a meal. Water, not for long.',
          yes: 'Good. Then {who} can wait for the vet.',
          no: 'Then ring the vet tonight, not Wednesday.',
          other: 'Keep an eye on {their} bowl.',
        },
        { say: 'Wednesday is fine if {they} will drink.', why: 'Water matters more than food.' },
        'Poor thing.',
      ],
    },
  ],
  ['food.pick', { when: 'asks to pick', replies: [{ say: 'What goes in it?', other: '{thing}. Now I am jealous.' }] }],
]);
const follow = followOf(moves);
const pepper = entity('Pepper', 'animal', { named: true, pronoun: 'she' });
const told = said('you', 'pepper wont eat', undefined, heardAs('pepper wont eat', { entities: [pepper] }));
const asked = [told, said('me', 'Is Pepper drinking, at least?', { move: 'pets.ill', reply: 0 })];
const stated = [told, said('me', 'Wednesday is fine if she will drink.', { move: 'pets.ill', reply: 1 })];
const best = (line: string, past: HeardTurn[], more: Parameters<typeof heardAs>[1] = {}) =>
  follow(momentAs(heardAs(line, more), [], past))[0];

test('asked why, they give the reason for what they said', () => {
  for (const line of ['why', 'why?', 'hm ok why', 'how come', "Why's that?", 'but why tho', 'why not', 'says who'])
    assert.equal(best(line, stated)?.say, 'Water matters more than food.', line);
  assert.deepEqual(best('why', stated)?.mark, { move: 'pets.ill', reply: 1 });
  for (const line of ['why is my cat like this', 'why does nobody land on ice'])
    assert.equal(best(line, stated), undefined, line);
});

test('a reply with no reason to it leaves why to the library', () => {
  assert.equal(best('why', [told, said('me', 'Poor thing.', { move: 'pets.ill', reply: 2 })]), undefined);
});

test('a word of these in another question asks for nothing to be said again', () => {
  for (const line of [
    'couldnt she simply switch to ours',
    'whats the simplest mission',
    'what was that planet with the ice',
    'does it get easier or no',
  ])
    assert.equal(best(line, stated), undefined, line);
});

test('yes, no and anything else are taken as answers to what they asked', () => {
  for (const line of ['yeah', 'yes she is', 'yep a bit', 'she did', 'ok yeah some', 'Sure.'])
    assert.equal(best(line, asked)?.say, 'Good. Then Pepper can wait for the vet.', line);
  for (const line of ['no', 'nah', 'not really', 'nope nothing', 'oh no not yet', "she hasn't", 'yeah no'])
    assert.equal(best(line, asked)?.say, 'Then ring the vet tonight, not Wednesday.', line);
  for (const line of ['idk', 'maybe', 'i dunno tbh', 'the bowl is where it was'])
    assert.equal(best(line, asked)?.say, 'Keep an eye on her bowl.', line);
  assert.ok(best('yeah', asked)!.sure > best('yeah she had a whole bowl after lunch', asked)!.sure);
  const pork = entity('pork', 'food', { to: 1 });
  const what = [said('you', 'chili night'), said('me', 'What goes in it?', { move: 'food.pick', reply: 0 })];
  assert.equal(best('pork', what, { entities: [pork] })?.say, 'Pork. Now I am jealous.');
});

test('a question, a line that asked nothing and an answer already taken have no answer here', () => {
  const question: Question = { wants: 'yes', about: ['pet'], of: 'me', recalls: false };
  assert.equal(best('do you have any pets', asked, { questions: [question] }), undefined);
  assert.equal(best('yeah', stated), undefined);
  const taken = [
    ...asked,
    said('you', 'yeah'),
    said('me', 'Good. Then Pepper can wait for the vet.', { move: 'pets.ill', reply: 0 }),
  ];
  assert.equal(best('no', taken), undefined);
  assert.equal(best('why', taken)?.say, 'A cat can skip a meal. Water, not for long.');
});

test('they say it again in the same words, and simpler in fewer', () => {
  for (const line of ['say that again', 'can you repeat that?', 'what was that', 'one more time pls', 'sorry what'])
    assert.match(best(line, stated)!.say, /Wednesday is fine if she will drink\.$/, line);
  assert.equal(best('what do you mean', stated)?.say, 'Water matters more than food.');
  const text = 'Right. Nests pay less but they are quick. Shall we?';
  const plan = [said('you', 'which'), said('me', text, { move: 'plan.pick' })];
  assert.equal(best('say it simpler', plan)?.say, 'Short version: Nests pay less but they are quick.');
  const twice = [
    ...stated,
    said('you', 'again'),
    said('me', 'I said: Wednesday is fine if she will drink.', stated[1]!.mark),
  ];
  assert.equal(best('say it again', twice)!.say.match(/I said|Once more|Again/g)?.length, 1);
});

test('orders are said again as steps', () => {
  const text = 'Talk to an envoy. Hire one soldier. Take an easy mission.';
  const heard = heardAs(text);
  const verbs = heard.words.map((word) =>
    /talk|hire|take/.test(word.word) ? { ...word, tag: 'verb' as const } : word,
  );
  const past = [said('you', 'now what'), said('me', text, { move: 'start.first' }, { ...heard, words: verbs })];
  assert.equal(
    best('sry im slow can u say that again but like step by step', past)?.say,
    'First, talk to an envoy. Then hire one soldier. After that, take an easy mission.',
  );
});

test('doubted, they stand by it', () => {
  for (const line of ['really?', 'are you sure', 'u sure about that', 'final answer?', 'you mean it?'])
    assert.equal(best(line, stated)?.say, 'Yes. Water matters more than food.', line);
  const plain = [told, said('me', 'Poor thing.', { move: 'pets.ill', reply: 2 })];
  assert.equal(best('seriously?', plain), undefined);
  const odd = momentAs(heardAs('cross your heart'), [{ move: 'short.sure', sure: 0.8 }], stated);
  assert.equal(follow(odd)[0]?.say, 'Yes. Water matters more than food.');
});

test('a line long past is no longer being answered', () => {
  const old = [told, { ...asked[1]!, at: NOW - 9 * 3_600_000 }];
  assert.equal(best('yeah', old), undefined);
  assert.equal(best('yeah', [...asked, said('you', 'hang on'), said('you', 'kettle')]), undefined);
  assert.equal(best('yeah', []), undefined);
});

test('whoever is at the door is asked for by the name that was given', () => {
  const door = [said('me', "Who's there?", { move: 'play.knock', reply: 0 })];
  assert.deepEqual(best('harbor', door), { say: 'Harbor who?', sure: 0.97, mark: { move: 'play.knock_who' } });
});

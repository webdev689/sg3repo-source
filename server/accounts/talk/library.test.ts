import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { libraryOf } from './library.ts';
import { MOVES, type Moves } from './moves.ts';
import { commander, entity, heardAs, momentAs, said } from './talkForTests.ts';
import type { Move } from './types.ts';

const moves: Moves = new Map<string, Move>([
  [
    'pets.ill',
    {
      when: 'says an animal is ill',
      replies: [
        'Is she drinking, at least?',
        { say: 'Off {their} food is never nothing. Ring the vet if it lasts.', tone: 'blunt' },
        'Ring the vet. They would rather hear early.',
        '{who} gets to be the boss today.',
        { say: '{soldier} sat up all night with a sick dog once.', if: ['lost'] },
        { say: 'Nobody here has ever seen a dog.', if: ['mission'] },
      ],
    },
  ],
  ['bye.night', { when: 'goes to bed', replies: ['Sleep well.', 'Good night. Deck lights are going down here too.'] }],
]);
const offers = libraryOf(moves);
const pepper = entity('Pepper', 'animal', { named: true, pronoun: 'she' });
const ill = [{ move: 'pets.ill', sure: 0.8 }];
const says = (moment: Parameters<typeof offers>[0]) => offers(moment).map(({ say }) => say);

test('a reply is offered only where its slots and its conditions are there', () => {
  const unnamed = says(momentAs(heardAs('sick cat again'), ill));
  assert.deepEqual(unnamed, [
    'Is she drinking, at least?',
    'Ring the vet. They would rather hear early.',
    'Tove sat up all night with a sick dog once.',
  ]);
  const named = says(momentAs(heardAs('pepper wont eat', { entities: [pepper] }), ill));
  assert.ok(named.includes('Pepper gets to be the boss today.'));
  assert.ok(named.includes('Off her food is never nothing. Ring the vet if it lasts.'));
  const unhurt = says(momentAs(heardAs('sick cat'), ill, [], { self: { ...commander, lost: [] } }));
  assert.ok(!unhurt.some((say) => say.startsWith('Tove')));
});

test('a reply that takes up what the player said is worth more than one that does not', () => {
  const all = offers(momentAs(heardAs('pepper wont eat', { entities: [pepper] }), ill));
  const sure = (start: string) => all.find(({ say }) => say.startsWith(start))!.sure;
  assert.ok(sure('Pepper') > sure('Is she'));
  const drinks = offers(momentAs(heardAs('not drinking either'), ill));
  assert.equal(drinks.find(({ say }) => say.startsWith('Is she'))!.sure, 0.8 * 0.88);
});

test('no reply is said twice in a talk, and no opening word twice running', () => {
  const past = [
    said('you', 'cat is sick'),
    said('me', 'Is she drinking, at least?', { move: 'pets.ill', reply: 0 }),
    said('you', 'no'),
    said('me', 'Ring somebody, then.', { move: 'plan.x' }),
  ];
  const left = says(momentAs(heardAs('sick cat'), ill, past));
  assert.deepEqual(left, ['Tove sat up all night with a sick dog once.']);
  const curly = [said('me', 'Sleep well', { move: 'other.x' })];
  const night = says(momentAs(heardAs('night'), [{ move: 'bye.night', sure: 1 }], curly));
  assert.deepEqual(night, ['Good night. Deck lights are going down here too.']);
});

test('only moves near the likeliest are answered, and a move with no replies offers nothing', () => {
  const near = offers(momentAs(heardAs('night'), [...ill, { move: 'bye.night', sure: 0.1 }]));
  assert.ok(near.every(({ mark }) => mark.move === 'pets.ill'));
  const both = offers(momentAs(heardAs('night'), [...ill, { move: 'bye.night', sure: 0.5 }]));
  assert.ok(both.some(({ mark }) => mark.move === 'bye.night' && mark.reply === 0));
  assert.deepEqual(offers(momentAs(heardAs('x'), [{ move: 'no.move', sure: 1 }])), []);
  assert.deepEqual(offers(momentAs(heardAs('x'), [])), []);
});

test('what the commander tells of their own life is news', () => {
  const all = offers(momentAs(heardAs('sick cat'), ill));
  assert.deepEqual(
    all.map(({ news }) => news),
    [false, false, true],
  );
});

test('every file of the library is in moves.ts', () => {
  const files = readdirSync(join(import.meta.dirname, 'library')).filter((name) => name.endsWith('.json'));
  const domains = new Set([...MOVES.keys()].map((move) => `${move.split('.')[0]!}.json`));
  assert.deepEqual(
    files.filter((name) => !domains.has(name)),
    [],
  );
});

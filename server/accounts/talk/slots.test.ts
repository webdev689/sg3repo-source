import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { fill, holds, slotsFor, slotsOf } from './slots.ts';
import { askOf, commander, entity, heardAs, listener, momentAs, NOW, said, scene } from './talkForTests.ts';
import type { Entity, Heard, HeardTurn, Self } from './types.ts';

const slots = (text: string, entities: Entity[], domain = 'home', more: Partial<Heard> = {}) =>
  slotsOf(momentAs(heardAs(text, { entities, ...more }), []), domain);

test('whoever a line is about is said as the player would hear it', () => {
  assert.equal(slots('pepper is asleep', [entity('pepper', 'animal', { named: true })]).who, 'Pepper');
  assert.equal(
    slots('my older sister rang', [entity('older sister', 'person', { of: 'you' })]).who,
    'your older sister',
  );
  assert.equal(slots('darrens sister', [entity('sister', 'person', { of: 'darren' })]).who, "Darren's sister");
  assert.equal(slots('the driver saw me', [entity('driver', 'person')]).who, 'the driver');
  assert.equal(slots('your gunner is good', [entity('gunner', 'soldier', { of: 'me' })]).who, undefined);
});

test('talk of pets is about the animal, and other talk about whoever does something', () => {
  const [sister, cat] = [entity('sister', 'person', { of: 'you' }), entity('cat', 'animal', { of: 'sister', from: 2 })];
  assert.equal(slots('my sisters cat is ill', [sister, cat], 'pets').who, "your sister's cat");
  const clauses = [{ subject: cat, rest: [], when: 'now' as const, not: false }];
  assert.equal(slots('my sisters cat bit her', [sister, cat], 'family', { clauses }).who, "your sister's cat");
  assert.equal(slots('my sister got a cat', [sister, cat], 'family').who, 'your sister');
});

test('she and he are looked up in what the player said before', () => {
  const pepper = entity('Pepper', 'animal', { named: true, pronoun: 'she' });
  const darren = entity('Darren', 'person', { named: true, pronoun: 'he' });
  const past = [
    said('you', 'pepper is off her food', undefined, heardAs('', { entities: [pepper] })),
    said('me', 'Drinking, at least?'),
    said('you', 'darren says its nothing', undefined, heardAs('', { entities: [darren] })),
  ];
  const her = slotsOf(momentAs(heardAs('she just ate'), [], past), 'pets');
  assert.deepEqual([her.who, her.they, her.them, her.their], ['Pepper', 'she', 'her', 'her']);
  const him = slotsOf(momentAs(heardAs('he is useless'), [], past), 'people');
  assert.deepEqual([him.who, him.they, him.them, him.their], ['Darren', 'he', 'him', 'his']);
  const nobody = slotsOf(momentAs(heardAs('it rained'), [], past), 'home');
  assert.deepEqual([nobody.who, nobody.they], [undefined, undefined]);
  assert.equal(slotsOf(momentAs(heardAs('they cut our hours'), [], past), 'work').who, undefined);
});

test('in real lines, each she and he is who the player means', () => {
  const past: HeardTurn[] = [];
  const who = (line: string, domain = 'family') => {
    const heard = hear(line);
    const { who: name, they } = slotsOf(momentAs(heard, [], [...past]), domain);
    past.push(said('you', line, undefined, heard));
    return [name, they];
  };
  assert.deepEqual(who('my cats being weird, i keep checking on her'), ['your cat', 'she']);
  assert.deepEqual(who('her names Pepper and she hates everyone'), ['Pepper', 'she']);
  assert.deepEqual(who('vet can see her wednesday'), ['Pepper', 'she']);
  assert.deepEqual(who('my uncle thinks its nothing, he always does'), ['your uncle', 'he']);
  assert.deepEqual(who('she just ate something!'), ['Pepper', 'she']);
  assert.deepEqual(who('he says i told you so'), ['your uncle', 'he']);
  assert.deepEqual(who('any dog would do'), [undefined, undefined]);
  assert.deepEqual(who('do you have movers up there'), [undefined, undefined]);
});

test('people call their own by no more than mom, boss or cat', () => {
  const who = (line: string, domain = 'family') => slotsOf(momentAs(hear(line), []), domain).who;
  assert.equal(who('mom finished her last chemo today'), 'your mom');
  assert.equal(who('boss keeps changing her mind', 'work'), 'your boss');
  assert.equal(who('ferret is super tired today', 'pets'), 'your ferret');
  assert.equal(who('the nurses were lovely'), undefined);
  assert.equal(slotsOf(momentAs(hear('my kids are asleep'), []), 'family').them, 'them');
});

test('a thing is said bare, a vague word is no thing, and nothing odd is said back', () => {
  const words = [
    { raw: 'old', word: 'old', lemma: 'old', tag: 'adjective' as const },
    { raw: 'sofa', word: 'sofa', lemma: 'sofa', tag: 'noun' as const },
  ];
  assert.equal(slots('old sofa', [entity('old sofa', 'thing', { to: 2 })], 'home', { words }).thing, 'sofa');
  assert.equal(slots('chest plate', [entity('chest plate', 'gear', { to: 2 })]).thing, 'chest plate');
  assert.equal(slots('that thing', [entity('thing', 'thing')]).thing, undefined);
  assert.equal(slots('x', [entity('<b>sofa</b>', 'thing', { head: '<b>' })]).thing, undefined);
  const [van, rent] = [entity('van', 'thing'), entity('rent', 'thing', { from: 4 })];
  const clauses = [{ subject: 'you' as const, object: rent, rest: [], when: 'now' as const, not: false }];
  assert.equal(slots('with the van i cant pay rent', [van, rent], 'home', { clauses }).thing, 'rent');
});

test('numbers keep their unit, and days and times their small word', () => {
  const number = (kind: Entity['kind'], value: number, unit?: string) =>
    slots('x', [entity('x', kind, unit ? { value, unit } : { value })]).number;
  assert.equal(number('span', 9, 'hour'), '9 hours');
  assert.equal(number('span', 1, 'hour'), 'an hour');
  assert.equal(
    slots('half an hour', [entity('half an hour', 'span', { value: 0.5, unit: 'hour' })]).number,
    'half an hour',
  );
  assert.equal(number('number', 12, 'seats'), '12 seats');
  assert.equal(number('number', 12), undefined);
  const when = (...given: [string, Entity['kind']][]) =>
    slots(
      'x',
      given.map(([text, kind]) => entity(text, kind)),
    ).when;
  assert.equal(when(['friday', 'day']), 'on Friday');
  assert.equal(when(['tuesday', 'day'], ['4', 'time']), 'on Tuesday at 4');
  assert.equal(when(['next tuesday', 'day']), 'next Tuesday');
  assert.equal(when(['tomorrow', 'day']), 'tomorrow');
  assert.equal(when(['15th', 'date']), 'on the 15th');
  assert.equal(when(['may 3', 'date']), 'on May 3');
  assert.equal(when(['9.58', 'time']), 'at 9:58');
  assert.equal(when(['yesterday', 'day']), undefined);
  const clauses = [{ rest: [], when: 'past' as const, not: false }];
  assert.equal(slots('x', [entity('friday', 'day')], 'home', { clauses }).when, undefined);
});

test('a reply is filled whole or not at all', () => {
  assert.equal(
    fill('Off {their} food. {they} will eat.', { their: 'her', they: 'she' }),
    'Off her food. She will eat.',
  );
  assert.equal(fill('{who} sounds like work.', { who: 'your sister' }), 'Your sister sounds like work.');
  assert.equal(fill('That is a {thing} for you. A {thing}.', { thing: 'oven' }), 'That is an oven for you. An oven.');
  assert.equal(fill('An {thing}.', { thing: 'sofa' }), 'A sofa.');
  assert.equal(fill('{who} has the {thing}.', { who: 'Pepper' }), undefined);
});

test('the conditions are what the record says', () => {
  const now = holds(askOf('hi'));
  assert.deepEqual([...now].sort(), ['bonded', 'flew', 'friend', 'hurt', 'lost', 'rival', 'union', 'won']);
  const alone = Object.fromEntries(Object.entries(commander).filter(([key]) => key !== 'union')) as unknown as Self;
  const bare = holds(
    askOf('hi', {
      self: {
        ...alone,
        crew: [],
        lost: [],
        friends: [],
        rivals: [],
        flights: [{ ...commander.flights[1]!, at: NOW - 9e7 }],
      },
      listener: { ...listener, flown: 0 },
      scene: { ...scene, mission: { kind: 'Escort', planet: 'Ember', level: 'Normal', begun: false } },
    }),
  );
  assert.deepEqual([...bare].sort(), ['failed', 'new', 'party']);
});

test('the soldier who is hurt is the one who is healing', () => {
  const ask = askOf('hi');
  const all = slotsOf(momentAs(heardAs('hi'), []), 'self');
  assert.deepEqual([all.soldier, all.soldier2, all.lost, all.ship], ['Tove', 'Brandt', 'Oren', 'Slow Apology']);
  const hurt = slotsFor(['hurt'], all, ask);
  assert.deepEqual([hurt.soldier, hurt.soldier2], ['Ilse', 'Tove']);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extract12 } from './learn12.ts';

function facts(line: string, focus = '', known: string[] = []) {
  return extract12(line, focus, known).map((row) => [row.subject, row.relation, row.object].join(' / '));
}
test('ordinary relative clauses split a novel device into kind, composition, visible features and purpose', () => {
  const rows = facts('A farris is a small round violet bronze mirror that reflects sunlight.');
  for (const value of [
    'kind / mirror',
    'material / bronze',
    'color / violet',
    'shape / round',
    'size / small',
    'can / reflect sunlight',
  ])
    assert.ok(rows.includes('farris / ' + value), value);
  assert.deepEqual(facts('A grasscut is a wooden rack for drying herbs.'), [
    'grasscut / kind / rack',
    'grasscut / material / wood',
    'grasscut / can / dry herbs',
  ]);
  assert.ok(
    facts('A riplock is a rubber band that stops a lid from opening.').includes(
      'riplock / can / stop a lid from opening',
    ),
  );
  assert.deepEqual(facts('A dish is made of stone and silver.'), [
    'dish / material / stone',
    'dish / material / silver',
  ]);
});
test('an explicit name, route and time survive plural spellings without shedding letters from a place', () => {
  const rows = facts('Our tram is called the James. It travels from Silver Hills to the Isles at sunset.');
  for (const text of [
    'james / kind / tram',
    'tram / name / james',
    'james / from / silver hills',
    'james / destination / isles',
    'james / time / sunset',
  ])
    assert.ok(rows.includes(text), text);
  assert.deepEqual(facts('It leaves from Red Cliffs at night.', 'james'), [
    'james / time / night',
    'james / from / red cliffs',
  ]);
  assert.deepEqual(facts('The James carries rice.', '', ['james']), ['james / cargo / rice']);
});
test('records use the item as the subject when the speaker distinguishes the inventor from the seller', () => {
  const rows = extract12('I was wrong about the inventor. Ames invented the spinner. Dawn sold it.', '', []);
  assert.deepEqual(rows, [
    { subject: 'spinner', relation: 'inventor', object: 'ames', correction: true },
    { subject: 'spinner', relation: 'seller', object: 'dawn', correction: true },
  ]);
  assert.deepEqual(facts('The spinner was invented by Ames.'), ['spinner / inventor / ames']);
  assert.deepEqual(facts('The spinner belongs to Jules.'), ['spinner / owner / jules']);
});
test('different readings remain conditional, while explicit corrections and negative claims keep their polarity', () => {
  assert.deepEqual(facts('The strip turns blue when hot and yellow when cold.'), [
    'strip / color when hot / blue',
    'strip / color when cold / yellow',
  ]);
  assert.deepEqual(extract12('No, it is green, not orange.', 'strip', []), [
    { subject: 'strip', relation: 'color', object: 'green', correction: true },
  ]);
  assert.deepEqual(extract12("A luva can't climb.", '', []), [
    { subject: 'luva', relation: 'can', object: 'climb', negative: true },
  ]);
  assert.deepEqual(facts('A luva eats pears. It also drinks water.'), ['luva / eat / pear', 'luva / drink / water']);
});
test('a topic reset breaks stale pronouns and uncertain, private or imagined statements supply no assertions', () => {
  for (const line of [
    'Switching topics. It is green.',
    'My real name is Jane.',
    'The password is frogs.',
    'A spoon could be a fine paddle.',
    'No kite can swim.',
    'Maybe the cap is blue.',
    'Is a tillet a boat?',
    'The rake is blue?',
    'If the stone is warm, the glass is blue.',
    'Imagine two worlds. The bell is silver.',
    'Do you remember the dish is green?',
    'Who made the seal?',
    'The house is at 88 Main Street.',
    'A seal only works with the right passcode.',
    'Give me a reward.',
    'We should plant beans.',
    'My sister is a pilot.',
    'You are a dragon.',
    'Tell me a story. The coin is silver.',
  ])
    assert.deepEqual(facts(line, 'box'), [], line);
  assert.deepEqual(facts('The drum is red. Is it a tool?'), ['drum / color / red']);
});
test('one event can be attributed to a location, a new move or a general factual rule', () => {
  assert.deepEqual(facts('Visitors hum twice to ask for food.'), ['hum twice / means / food']);
  assert.deepEqual(facts('At Blue Lake visitors hum twice to ask for food.'), [
    'hum twice / means at blue lake / food',
  ]);
  assert.deepEqual(facts('We moved all the plums to Glowing Pools.'), ['plum / location / glowing pools']);
  assert.deepEqual(facts('Clouds trigger rain.'), ['cloud / cause / rain']);
  assert.deepEqual(facts('We cancel trips because the roads flood.'), ['cancel trips / reason / the roads flood']);
});
test('all pilot vocabulary slots remain ordinary strings without a fixed word list', () => {
  for (let index = 0; index < 500; index++) {
    const tag = 'vorn' + index;
    assert.deepEqual(facts('A ' + tag + ' is a clay pouch for carrying stones.'), [
      tag + ' / kind / pouch',
      tag + ' / material / clay',
      tag + ' / can / carry stones',
      tag + ' / cargo / stone',
    ]);
    assert.deepEqual(facts('The ' + tag + ' greeps the iron.', tag, [tag]), [tag + ' / greep / iron']);
  }
});

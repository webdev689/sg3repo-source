// What everybody learned once: capitals, planets, animals, who wrote what, old riddles and the debates that never end.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertSaid, left, quizzed, right } from './quizForTests.ts';
import facts from './quizFacts.json' with { type: 'json' };

test('capitals', () =>
  right(
    [
      ['capital of peru', 'Lima'],
      ['whats the capital of australia', 'Canberra. Not Sydney'],
      ['is sydney the capital of australia', 'No. Canberra'],
      ['is paris the capital of france', 'Yes'],
      ['captial of spain', 'Madrid'],
      ['capital of texas', 'Austin'],
      ['the capital of morocco is what', 'Rabat'],
      ['whats the capital of the moon', "I don't have that one"],
    ],
    'quiz.capital',
  ));

test('every country has its capital, by every name it goes by', () => {
  for (const country of facts.countries) {
    const [names, city] = country.split(';') as [string, string];
    for (const name of names.split(',')) {
      const say = quizzed([`what is the capital of ${name}`])[0]?.say ?? '';
      assert.ok(say.toLowerCase().includes(city.toLowerCase()), `${name}: "${say}" and not ${city}`);
      assertSaid(say);
    }
  }
});

test('places', () =>
  right(
    [
      ['what continent is egypt in', 'Africa'],
      ['what language do they speak in brazil', 'Portuguese'],
      ['lima is the capital of what', 'Peru'],
      ['what country is istanbul in', 'Turkey'],
      ['currency of sweden', 'The krona'],
    ],
    'quiz.country',
  ));

test('common knowledge', () =>
  right([
    ['whats the biggest planet', 'Jupiter'],
    ['is pluto a planet', 'A dwarf planet'],
    ['how many legs does a spider have', 'Eight'],
    ['is a whale a fish', 'A mammal'],
    ['chemical symbol for gold', 'Au'],
    ['what element is Na', 'Sodium'],
    ['at what temperature does water boil', '100 Celsius'],
    ['when did ww2 end', '1945'],
    ['who painted the mona lisa', 'Leonardo'],
    ['how high is everest', '8,849'],
    ['how many cards in a deck', '52'],
    ['what season comes after summer', 'Fall'],
    ['what color do you get if you mix blue and yellow', 'Green'],
    ['what does ephemeral mean', 'Here for a short while'],
  ]));

test('a riddle gets its answer and a debate gets a side', () =>
  right([
    ['what has keys but cant open locks', 'A piano'],
    ['is a hot dog a sandwich', 'No.'],
    ['is a hot dog a sandwich // why', 'Cut the hinge'],
  ]));

test('what it does not know it says so', () => {
  for (const line of ['who was the 14th king of france', 'what is the population of chad', 'capital of wakanda'])
    assert.match(quizzed([line])[0]?.say ?? '', /guessing|look up/, line);
});

test('a talk that only brushes a fact is left alone', () =>
  left([
    'i saw a spider today',
    'my dog ate my homework',
    'the moon looks nice tonight',
    'do you like paris',
    'who are you',
    'what is the lattice',
    'whats your favorite planet',
    'i hate mondays',
    'does my dog know that the cat is a cat',
    'you know why the sea is salty? is a joke',
  ]));

test('a question is asked, its answer taken, and the next one is another', () => {
  const [asked] = quizzed(['quiz me']);
  const row = facts.asks.find(([question]) => asked?.say === question)!;
  assert.ok(row, asked?.say);
  assert.match(quizzed(['quiz me', (row[2] as string[])[0]!])[0]!.say, /^(?!No|Not)/);
  assert.match(quizzed(['quiz me', 'banana'])[0]!.say, /^(?:No|Not)\b/);
  assert.notEqual(quizzed(['quiz me', 'idk', 'another'])[0]!.say, asked!.say);
});

test('everything it can say is in the voice and past the filter', () => {
  const says = [
    ...Object.values(facts.trivia).flatMap((one) => Object.values(one)),
    ...Object.values(facts.riddles),
    ...Object.values(facts.debates).flat(),
    ...Object.values(facts.words),
    ...facts.asks.map(([question]) => question as string),
  ];
  for (const say of says) assertSaid(say);
});

// What a commander keeps of a player from one talk to the next, and how they bring it up again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { keepNotes, notes, notesOf, validNotes } from './notes.ts';
import { askOf, listener, momentAs, NOW, said, scene } from './talkForTests.ts';
import { talk } from './talk.ts';
import type { HeardTurn, Note } from './types.ts';

const DAY = 24 * 3_600_000;
// A Tuesday, late in the evening.
const TODAY = Math.floor(NOW / DAY);
const heard = (text: string, past: HeardTurn[] = [], old: readonly Note[] = [], now = NOW) =>
  momentAs(hear(text), [], past, { listener: { ...listener, notes: old }, scene: { ...scene, now } });
const show = ({ what, about, is }: Note) => `${what} ${about}${is && ` ${is}`}`;
const told = (text: string, past: HeardTurn[] = []) => notesOf(heard(text, past)).map(show);
const note = (what: Note['what'], about: string, value = '', more: Partial<Note> = {}): Note => ({
  ...{ what, about, is: value, at: NOW - 10 * DAY },
  ...more,
});

test('what they tell of themselves is kept as a label', () => {
  for (const [line, kept] of [
    ['i have a dog called Biscuit', 'name dog Biscuit'],
    ['my cats name is miso', 'name cat Miso'],
    ['we have 2 cats', 'has cats'],
    ['i got a golden retriever', 'has retriever'],
    ['i love jazz', 'likes jazz'],
    ['my favourite food is ramen', 'likes ramen'],
    ['i really dont like mushrooms', 'hates mushrooms'],
    ['im learning the guitar', 'learns guitar'],
    ['i play chess a lot', 'plays chess'],
    ['im building a shed with my dad', 'makes shed'],
    ['drivers test tomorrow morning wish me luck', `soon driving test ${TODAY + 1}`],
    ['my job interview is on friday at 10', `soon job interview ${TODAY + 3}`],
    ['my exam is next friday', `soon exam ${TODAY + 10}`],
    ['we are moving house in 3 days', `soon move ${TODAY + 3}`],
  ] as const)
    assert.deepEqual(told(line), [kept], line);
});

test('a name given when it was asked for is the name of the pet they spoke of', () => {
  const past = [said('you', 'i got a puppy', undefined, hear('i got a puppy')), said('me', "What's the puppy called?")];
  assert.deepEqual(told('waffles', past), ['name puppy Waffles']);
  assert.deepEqual(told('waffles', [past[0]!, said('me', 'Puppies are loud.')]), []);
});

test('what is over, somebody else’s, in doubt, in play or too near is not kept', () => {
  for (const line of [
    'i look like a potato',
    'ive had like 5 coffees',
    'i love driving the panther',
    'i like running in with the sword',
    'i dont like not being the one driving',
    'i miss my cat',
    'my dog died last week',
    'i used to have a dog',
    'if i had a dog id call him rex',
    'my brother has an exam tomorrow',
    'i had my driving test yesterday',
    'the match tonight is going to be good',
    'third trip to the hardware store today',
    'i have a hospital test on friday',
    'my citizenship test is on monday',
    'do you think my dog is called Rex?',
  ])
    assert.deepEqual(told(line), [], line);
});

test('a later word puts an earlier one right, and nothing is kept twice', () => {
  const dog = note('has', 'dog');
  const named = keepNotes(heard('my dog is called Biscuit', [], [dog]));
  assert.deepEqual(named.map(show), ['name dog Biscuit']);
  assert.deepEqual(keepNotes(heard('i have a dog', [], named)).map(show), ['name dog Biscuit']);
  assert.deepEqual(keepNotes(heard('i hate mushrooms', [], [note('likes', 'mushrooms')])).map(show), [
    'hates mushrooms',
  ]);
  const many = Array.from({ length: 16 }, (_unused, i) => note('soon', 'exam', String(TODAY + i)));
  assert.ok(validNotes(keepNotes(heard('i love jazz', [], many.slice(0, 1)))));
});

test('a pet that died is never asked after again', () => {
  const [dog, cat] = [note('name', 'dog', 'Biscuit'), note('has', 'cat')];
  assert.deepEqual(keepNotes(heard('biscuit died last night', [], [dog, cat])), [cat]);
  assert.deepEqual(keepNotes(heard('she passed away', [], [dog, cat])), []);
  assert.deepEqual(keepNotes(heard('my grandma died. i loved her', [], [dog, cat])), [dog, cat]);
});

test('an exam is asked after once it has been, and only once', () => {
  const exam = note('soon', 'exam', String(TODAY));
  const later = NOW + 2 * DAY;
  const hello = { ...heard('hey', [], [exam], later), reads: [{ move: 'hello.hi', sure: 0.9 }] };
  const offers = notes(hello);
  assert.ok(offers.length && offers.every(({ say, note: about }) => /exam/.test(say) && about === exam));
  assert.deepEqual(keepNotes(hello, exam), []);
  // They told it themselves, so nobody has to ask.
  assert.deepEqual(keepNotes(heard('the exam went great', [], [exam], later)), []);
  // The same evening it may not have been yet.
  assert.deepEqual(notes({ ...heard('hey', [], [exam]), reads: [{ move: 'hello.hi', sure: 0.9 }] }).length > 0, true);
  assert.match(notes({ ...heard('hey', [], [exam]), reads: [{ move: 'hello.hi', sure: 0.9 }] })[0]!.say, /today/);
});

test('a pet is asked after at a greeting or a lull, and then left alone for days', () => {
  const dog = note('name', 'dog', 'Biscuit');
  const hello = (kept: Note, past: HeardTurn[] = []) =>
    notes({ ...heard('hey', past, [kept]), reads: [{ move: 'hello.hi', sure: 0.9 }] });
  assert.match(hello(dog)[0]!.say, /Biscuit/);
  const [kept] = keepNotes(heard('hey', [], [dog]), dog);
  assert.equal(kept!.raised, NOW);
  assert.deepEqual(hello(kept!), []);
  assert.deepEqual(hello({ ...dog, at: NOW - DAY }), []);
  const talked = [said('you', 'biscuit is asleep', undefined, hear('biscuit is asleep')), said('me', 'Good dog.')];
  const lull = { ...heard('yeah', talked, [dog]), reads: [{ move: 'short.ok', sure: 0.9 }] };
  assert.deepEqual(notes(lull), []);
});

test('asked what they know, they say what they were told and by whom', () => {
  const kept = [note('name', 'dog', 'Biscuit'), note('likes', 'jazz')];
  const ask = (line: string) => notes(heard(line, [], kept)).map(({ say }) => say);
  assert.ok(ask('what do you know about me?').includes('I know that your dog is called Biscuit, and you like jazz.'));
  assert.deepEqual(ask("what's my dog called?")[0], 'Biscuit.');
  assert.deepEqual(ask('do you remember my dog?'), ['I do. Your dog is called Biscuit.']);
  assert.deepEqual(ask('what is your dog called?'), []);
});

test('a saved page holds nothing but labels from the lists', () => {
  assert.ok(validNotes([note('name', 'dog', 'Biscuit'), note('soon', 'driving test', '20828', { raised: NOW })]));
  for (const bad of [
    note('name', 'daughter', 'Anna'),
    note('likes', 'my neighbour'),
    note('has', 'dog', 'lives at 5 Mill Lane'),
    note('soon', 'biopsy', '20828'),
    note('name', 'dog', 'call me on 555'),
    { ...note('likes', 'jazz'), text: 'i love jazz' },
  ])
    assert.equal(validNotes([bad]), false, show(bad));
  assert.equal(validNotes(Array.from({ length: 17 }, () => note('likes', 'jazz'))), false);
});

test('the talk hands back what is to be kept only where a line changed it', () => {
  assert.deepEqual(talk(askOf('i have a dog called Biscuit')).notes?.map(show), ['name dog Biscuit']);
  assert.equal(talk(askOf('how do i hold the ring?')).notes, undefined);
});

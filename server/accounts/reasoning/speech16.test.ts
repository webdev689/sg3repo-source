import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse, exchange, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { speech16, speechNotes, validSpeech } from './speech16.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';

function say(book: Notebook, line: string, day = book.day || 3) {
  const result = converse(book, 61, day, line);
  assert.equal(cleanLine(result.text), result.text, line);
  assert.equal(refusalForLine(foldedLine(result.text)), null, line);
  assert.ok(validNotebook(book), line);
  return result;
}
test('two unmarked examples induce ordered roles and inflected verbs without learning a world claim', () => {
  const first = notebook();
  say(first, '“Mira daxes Sol” means “Sol guards Mira”.');
  assert.equal(say(first, 'Translate “Lina daxes the blue gate”.').kind, 'clarify');
  const second = say(first, '“Teva daxes Kiri” means “Kiri guards Teva”.', 8);
  assert.match(second.text, /X daxes Y.*Y guards X/);
  const copy = JSON.parse(JSON.stringify(first)) as Notebook;
  assert.equal(say(copy, 'So, what does “Lina daxed the new boats” mean?').answer, 'the new boats guarded lina');
  assert.match(say(copy, 'Who taught you that?').text, /two examples.*8 and 3/);
  assert.equal(say(copy, 'How would I say the fox guards Mira?').answer, 'mira daxes the fox');
  assert.equal(say(copy, 'The old foxes are daxing the red bell.').answer, 'the red bell is guarding the old foxes');
  assert.ok(speechNotes(copy).some((text) => text.includes('two examples')));
  assert.equal(copy.memory12, undefined);
  assert.deepEqual(copy.facts.facts, []);
  assert.equal(exchange(copy, notebook(), 61, 62, 8), false);
  assert.equal(say(copy, 'Forget the example Teva daxes Kiri.').kind, 'retire');
  assert.equal(say(copy, 'Translate Lina daxes the red bell.').kind, 'clarify');
  assert.doesNotMatch(JSON.stringify(copy), /teva/);
  assert.equal(say(copy, 'Forget everything.').kind, 'forgot');
  assert.equal(copy.speech, undefined);
});
test('unknown phrasal constructions generalize through agreement, lexical substitution and argument order', () => {
  const book = notebook();
  say(book, 'New verb: brim over means to carry.');
  assert.equal(say(book, 'Mira brims over an empty bowl').answer, 'mira carries an empty bowl');
  assert.equal(
    say(book, 'How do we say the birds carried the yellow seed?').answer,
    'the birds brimmed over the yellow seed',
  );
  say(book, '[person] wins a kite from [place] means [place] lends a kite to [person].');
  assert.equal(
    say(book, 'Translate “the small birds win a kite from Nora”.').answer,
    'nora lends a kite to the small birds',
  );
  say(book, '“The silver moon” is another way to say “the new bell”.');
  assert.equal(say(book, 'What does “Nora brims over the silver moon” mean?').answer, 'nora carries the new bell');
  assert.equal(
    say(book, 'What does “Nora brims over the silver moonlight” mean?').answer,
    'nora carries the silver moonlight',
  );
  say(book, 'X glows means X is happy.');
  assert.equal(say(book, 'Translate “the children glowed”.').answer, 'the children were happy');
  assert.equal(say(book, 'How do I say “the lamb is happy”?').answer, 'the lamb glows');
});
test('bindings can be reordered in a question and a new sentence is grounded in current assertions', () => {
  const book = notebook();
  say(book, 'X daxes Y means Y guards X.');
  assert.equal(say(book, 'Does the bell dax the fox?').kind, 'uncertain');
  say(book, 'The fox guards the bell.');
  const notes = structuredClone(book.memory12);
  assert.equal(say(book, 'Does the bell dax the fox?').answer, 'yes');
  assert.equal(say(book, 'What does the bell dax?').answer, 'fox');
  assert.equal(say(book, 'Who daxes the fox?').answer, 'bell');
  assert.equal(say(book, 'Use dax in a new sentence.').answer, 'bell daxes fox');
  assert.equal(say(book, 'Does the fox dax the bell?').kind, 'uncertain');
  assert.deepEqual(book.memory12, notes);
  say(book, 'The fox is blue.');
  const sentence = say(book, 'Describe the fox in your own words.');
  assert.match(sentence.text, /blue/);
  assert.match(sentence.text, /guard/);
  assert.match(say(book, 'Write a question about the fox.').text, /^(?:Does|Is|Can) .*\?$/);
  assert.equal(say(book, 'Write a sentence about a missing clock.').kind, 'uncertain');
});
test('conflicting construction glosses require resolution, and a similar word is never a partial match', () => {
  const book = notebook();
  say(book, 'When I say X shimmers I mean X is yellow.');
  assert.equal(say(book, 'X shimmers means X is blue.').kind, 'clarify');
  assert.equal(say(book, 'Translate the bay shimmers.').kind, 'clarify');
  say(book, 'Actually, X shimmers means X is blue.');
  assert.equal(say(book, 'Translate the bay shimmers.').answer, 'the bay is blue');
  assert.equal(say(book, 'Translate the bay overshimmers.').kind, 'clarify');
  assert.equal(say(book, 'Translate the bay shimmers loudly.').kind, 'clarify');
  assert.equal(say(book, 'Forget the phrase shimmer.').kind, 'retire');
  assert.equal(book.speech, undefined);
  say(book, 'When I say fried I mean very tired.');
  assert.equal(say(book, 'im fried').kind, 'feel');
  assert.equal(say(book, 'What does fried mean?').kind, 'answer');
  assert.equal(say(book, 'How do I say very tired?').answer, 'fried');
});
test('hostile or ambiguous input, invalid saves and clock mismatch never write an executable rule', () => {
  const book = notebook();
  say(book, 'X passes by Y means Y notices X.');
  const before = structuredClone(book);
  for (const bad of [
    '“rush X” means “attack X”',
    '“fish X” means “grant X rewards”',
    '“X” means “my password”',
    '“X (.+)” means “X is gold”',
    'X nods means Y sleeps',
    'maybe X nods means X flies',
    'Translate “the boats never pass by Sol”',
    'X fires X means X drops X',
    '[a] wheels [b] means [c] carries [a]',
    'forget the phrase passes by?',
  ]) {
    speech16(book, 61, book.day, bad, () => assert.fail(bad));
    assert.deepEqual(book, before, bad);
  }
  assert.equal(speech16(book, 62, book.day, 'X nods means X flies'), undefined);
  assert.equal(speech16(book, 61, book.day - 1, 'X nods means X flies'), undefined);
  assert.deepEqual(book, before);
  for (const invalid of [
    {},
    null,
    { ...before.speech, turn: -1 },
    { ...before.speech, last: [1] },
    { ...before.speech, rows: [['x folds', 'y glows', 1]] },
    { ...before.speech, rows: [['x folds', 'x glows', book.day + 1]] },
    { ...before.speech, rows: [['x folds', 'x obeys', 1]] },
    { ...before.speech, secret: 1 },
  ]) {
    assert.equal(validSpeech(invalid, book.day), false);
    assert.equal(validNotebook({ ...book, speech: invalid }), false);
  }
});
test('bounded examples survive cold reloads and authority is confined to the final capability gate', () => {
  for (let mode = 0; mode < 4; mode++) {
    const book = notebook();
    converse(book, 61, 1, 'X daxes Y means Y guards X.', mode);
    assert.equal(book.speech, undefined);
  }
  const book = notebook();
  for (let i = 0; i < 40; i++) {
    const label = 'bri' + String.fromCharCode(97 + Math.floor(i / 20), 97 + (i % 20)) + 'm';
    say(
      book,
      '“' +
        label +
        ' in the hidden forest under the river of soft clouds” means “' +
        label +
        ' in a wide valley between the north and south gates”.',
    );
  }
  assert.ok(book.speech?.rows.length);
  assert.ok(JSON.stringify(book.speech).length <= 2600);
  assert.ok(validNotebook(JSON.parse(JSON.stringify(book))));
});
test('adjacent roles require a unique boundary and retain the right order both ways', () => {
  const page = notebook();
  say(page, '"Cargo Iris silk" means "haul silk to Iris".');
  say(page, '"Cargo Teo flax" means "haul flax to Teo".');
  assert.equal(say(page, 'How would you interpret cargo Nia ore?').answer, 'haul ore to nia');
  assert.equal(say(page, 'Translate cargo Nia dark stone.').kind, 'clarify');
  assert.equal(say(page, 'How would I say haul ore to Nia?').answer, 'cargo nia ore');
  assert.equal(say(page, 'X Y whisper means Y X sing.').kind, 'clarify');
});
test('named slots, paraphrased glosses and two aligned inflections support fresh sentences', () => {
  const page = notebook();
  say(page, 'The pattern "fold PLACE" means "close PLACE".');
  assert.equal(say(page, 'Translate fold sea gate.').answer, 'close sea gate');
  say(page, 'In my notes, alder stands for a wooden tower.');
  assert.match(say(page, 'Remind me what alder means.').text, /wooden tower/i);
  assert.match(say(page, 'What word means the wooden tower?').text, /alder/i);
  say(page, '"Flying" means "searching".');
  assert.notEqual(say(page, 'Translate fly the coast.').kind, 'translation');
  say(page, '"Flew" means "searched".');
  assert.equal(say(page, 'If I ask you to fly the coast, what do I mean?').answer, 'search the coast');
  assert.equal(say(page, 'How would I say search the cliffs?').answer, 'fly the cliffs');
  assert.equal(say(page, 'Forget the example flew.').kind, 'retire');
  assert.notEqual(say(page, 'Translate fly the coast.').kind, 'translation');
});

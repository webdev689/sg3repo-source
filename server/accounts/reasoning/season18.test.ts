import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../../shared/chat.ts';
import { converse, notebook, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
import { POPULATION } from '../commandPopulation.ts';
import { cultureReport } from './culture17.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';

function turn(page: Notebook, id: number, day: number, line: string) {
  const thought = converse(page, id, day, line);
  assert.equal(cleanLine(thought.text), thought.text);
  assert.equal(refusalForLine(foldedLine(thought.text)), null);
  const json = JSON.stringify(page);
  assert.ok(json.length <= 16000);
  const next: unknown = JSON.parse(json);
  assert.ok(validNotebook(next), line);
  assert.deepEqual(next, page);
  return thought;
}

test('last answer requests stay with the new subject on switching between conversation systems', () => {
  const book = notebook();
  const say = (line: string) => turn(book, 12, 3, line);
  say('A mira is a luma.');
  say('A luma can sing.');
  say('Can a mira sing?');
  assert.equal(say('How confident are you?').kind, 'confidence');
  say('Man, I’m running on fumes today.');
  assert.doesNotMatch(say('What makes you say that?').text, /mira|luma/);
  say('Can a mira sing?');
  say('A tembo is a skiff.');
  say('A belgro is a skiff.');
  say('A noro is a skiff.');
  say('A tembo can float.');
  say('A belgro can float.');
  say('Can a noro float?');
  assert.doesNotMatch(say('How sure are you?').text, /mira|luma/);
});
test('the whole roster learns a category, branches privately, corrects a prediction and teaches one distinct neighbor', () => {
  assert.equal(POPULATION, 500);
  for (let id = 0; id < POPULATION; id++) {
    const book = notebook(),
      other = notebook();
    const say = (line: string) => turn(book, id, 1, line);
    say('A wisp can float and glow.');
    say('A glint can glow and float.');
    const label = say('Have you noticed any patterns?').answer;
    assert.ok(label);
    say('A mica can float.');
    assert.equal(say('Predict whether mica can glow.').answer, 'yes');
    assert.match(say('A mica cannot glow.').text, /guessed/);
    assert.deepEqual(book.review?.score, [0, 1]);
    say('The pump needs power.');
    assert.match(say('Imagine power fails. Would the pump work?').text, /off/);
    assert.match(say('Then restore power.').text, /on/);
    say('Back to reality.');
    assert.equal(book.imagination, undefined);
    say('“Mira daxes Sol” means “Sol guards Mira”.');
    say('“Teva daxes Kiri” means “Kiri guards Teva”.');
    assert.equal(say('What does “Lina daxed the new boats” mean?').answer, 'the new boats guarded lina');
    assert.equal(say('Share the pattern.').kind, 'share');
    const restored = JSON.parse(JSON.stringify(book)) as Notebook;
    const next = (id + 1) % POPULATION;
    assert.ok(exchange(restored, other, id, next, 1));
    assert.equal(turn(other, next, 2, 'What did you hear about the pattern?').answer, label);
    assert.equal(cultureReport(other)[0]?.origins, 1);
    assert.equal(other.speech, undefined);
    assert.equal(other.memory12, undefined);
    assert.equal(other.review, undefined);
    const before = JSON.stringify(book);
    assert.equal(say('My phone number is 55555555.').kind, 'private');
    assert.equal(before, JSON.stringify(book));
    assert.equal(say('Forget everything.').kind, 'forgot');
    assert.deepEqual(book, { ...notebook(), pilot: id, day: 1 });
  }
});
test('mixed memory stays within a single account row through churn and rejects tampered pointers', () => {
  const page = notebook();
  const say = (words: string) => turn(page, 227, 1, words);
  say('A flit can turn and dive.');
  say('A gull can dive and turn.');
  say('Spot any patterns?');
  say('Share the pattern.');
  say('A glider can dive.');
  say('Predict whether glider can turn.');
  say('“Mira daxes Sol” means “Sol guards Mira”.');
  say('“Teva daxes Kiri” means “Kiri guards Teva”.');
  assert.ok(!validNotebook({ ...page, speech: { ...page.speech, turn: page.turns + 1 } }));
  assert.ok(!validNotebook({ ...page, review: { ...page.review, focus: page.turns + 1 } }));
  for (let i = 0; i < 150; i++) {
    const name = 'quiver' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
    say('A ' + name + ' can gather moonlight and store water.');
    say('The ' + name + ' is made of silver.');
    if (i % 5 === 0) say('The ' + name + ' needs a fuse.');
  }
});

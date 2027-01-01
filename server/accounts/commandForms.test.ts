// A pilot repeats a name or a thing as the player wrote it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, exchange, notebook, validNotebook, type Notebook } from './commandOpen.ts';

const DAY = 20000;
function hear(book: Notebook, line: string) {
  const { text } = converse(book, 227, DAY, line);
  assert.ok(validNotebook(JSON.parse(JSON.stringify(book))), line);
  return text;
}
function talk(...lines: string[]) {
  const book = notebook();
  return { book, last: lines.map((line) => hear(book, line)).at(-1)! };
}

test('a name keeps its capital and the one thing keeps its article', () => {
  const { book, last } = talk('The dock inspector is Nora.');
  assert.match(last, /The dock inspector is Nora\./);
  assert.match(hear(book, 'Who is the dock inspector?'), /The dock inspector is Nora\./);
  assert.match(hear(book, 'who is nora?'), /The dock inspector is Nora\./);
  assert.doesNotMatch(hear(book, 'what is nora?'), /\ba nora\b/i);
  assert.match(talk('Nora has the brass key.', 'Where is the brass key?').last, /Nora/);
});
test('a name or a substance takes no article, and one of a kind keeps its own', () => {
  assert.match(talk('Nora is tall.').last, /(?:^|\. )Nora is tall/);
  assert.match(talk('copper is a metal.').last, /(?:^|\. )Copper is a metal/);
  assert.match(talk('a wolf is an animal.').last, /(?:^|\. )A wolf is an animal/);
});
test('shouting, a question and the first word of a line teach no name', () => {
  for (const line of ['THE ENGINE IS BLUE.', 'Engines can fail.']) assert.doesNotMatch(talk(line).last, /ENGINE|BLUE/);
  const { book } = talk('The Engine Is Blue.', 'I told Will about Walter.');
  assert.doesNotMatch(JSON.stringify(book.forms ?? []), /Engine|Is|Will/);
  assert.equal(talk('Where is Otto?').book.facts.facts.length, 0);
});
test('the form goes with the subject a player has a pilot forget, and with the whole notebook', () => {
  const one = talk('The dock inspector is Nora.', 'forget the dock inspector');
  assert.ok(!(one.book.forms ?? []).some((form) => /inspector/i.test(form)));
  assert.equal(talk('Nora is tall.', 'forget about Nora').book.forms?.includes('Nora') ?? false, false);
  assert.equal(talk('The dock inspector is Nora.', 'forget everything').book.forms, undefined);
});
test('a name in no note is not kept, and the forms give way at the limit of a notebook', () => {
  const { book } = talk('Nora is tall.', 'That was fun, Zebulon!', 'Good evening to Quill and all.');
  const { forms = [], ...notes } = book;
  for (const form of forms) assert.ok(JSON.stringify(notes).includes(form.toLowerCase().replace(/^the /, '')), form);
  book.words = Array.from({ length: 6 }, () => ['a'.repeat(38), 'b'.repeat(38)]);
  book.facts.facts = Array.from({ length: 400 }, () => ['dock inspector', 'is', 'nora', false, DAY, []]);
  converse(book, 227, DAY, 'The dock inspector is Nora.');
  assert.ok(JSON.stringify(book).length <= 16000 || !book.forms);
});
test('nothing private is kept as a form', () => {
  const { book } = talk('My name is Walter and my email is Walter@Example.com.');
  assert.doesNotMatch(JSON.stringify(book), /walter|example/i);
});
test('a wingmate who is told a fact says it in the same form', () => {
  const { book } = talk('Otto is fine.', 'Nora is tall.');
  const other = notebook();
  assert.ok(exchange(book, other, 227, 12, DAY));
  assert.ok(validNotebook(other));
  assert.match(converse(other, 12, DAY, 'is nora tall?').text, /\bNora is tall/);
  assert.doesNotMatch(JSON.stringify(other), /otto/i);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attributed, converse, exchange, initiate, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { facts12, learn12, offered12, remove12 } from './memory12.ts';

function restore(book: Notebook) {
  const restored: unknown = JSON.parse(JSON.stringify(book));
  assert.ok(validNotebook(restored));
  return restored;
}
function send(id = 227, word = 'kestrel', day = 1) {
  const book = notebook();
  const note = converse(book, id, day, 'A message for the next crew. The harbor symbol is a ' + word + '.');
  assert.equal(note.kind, 'dispatch');
  return restore(book);
}

test('an old notebook learns an ordered correction history, with original, previous and current values after restart', () => {
  const first = notebook();
  converse(first, 12, 2, 'The brass kite is blue.');
  converse(first, 12, 7, 'Now the brass kite is green.');
  converse(first, 12, 9, 'Now the brass kite is red.');
  const book = restore(first);
  for (const [phrase, color] of [
    ['originally', 'blue'],
    ['before', 'green'],
    ['now', 'red'],
  ] as const) {
    const answer = converse(
      book,
      12,
      14,
      'What color ' + (phrase === 'now' ? 'is' : 'was') + ' the brass kite ' + phrase + '?',
    );
    assert.match(answer.text, new RegExp(color));
  }
  assert.match(converse(book, 12, 14, 'Who told you?').text, /5 days ago/);
  assert.deepEqual(
    facts12(book).map((row) => !!row.retired),
    [false, true, true],
  );
  assert.equal(converse(book, 12, 15, 'Forget everything.').kind, 'forgot');
  assert.doesNotMatch(JSON.stringify(restore(book)), /kite|blue|green/);
});

test('a pending question survives cold load, gets one reminder, and accepts a short reply only in context', () => {
  const first = notebook();
  converse(first, 5, 1, 'The brass kite is blue.');
  assert.equal(converse(first, 5, 1, 'What material is the brass kite made of?').kind, 'uncertain');
  const book = restore(first);
  assert.match(initiate(book, 5, 2) ?? '', /made of/);
  assert.equal(initiate(book, 5, 2), undefined);
  converse(book, 5, 2, 'Silk.');
  assert.match(converse(restore(book), 5, 5, 'What is the brass kite made of?').text, /silk/);
  for (const [day, reply] of [
    [1, 'Fine.'],
    [6, 'Cotton.'],
    [1, 'I don’t know.'],
  ] as const) {
    const clone = restore(first);
    converse(clone, 5, day, reply);
    assert.ok(!facts12(clone).some((row) => row.relation === 'material'));
  }
});

test('one structured note, one recipient, no chain, no old lesson fallback or expired or mistaken delivery', () => {
  const sender = notebook(),
    receiver = notebook();
  converse(sender, 227, 1, 'A bristlecat can climb cliffs.');
  converse(sender, 227, 1, 'A message for the next crew. The dock inspector is Nora.');
  assert.ok(offered12(sender));
  assert.ok(exchange(sender, receiver, 227, 226, 2));
  assert.ok(!exchange(sender, notebook(), 227, 225, 2));
  assert.ok(!exchange(receiver, notebook(), 226, 225, 2));
  assert.doesNotMatch(JSON.stringify(receiver), /bristlecat|cliffs/);
  const copy = restore(receiver);
  const answer = converse(copy, 226, 3, 'Who is the dock inspector?');
  assert.match(attributed(answer), /Voss.*nora/i);
  assert.doesNotMatch(
    attributed(answer, () => false),
    /Voss/,
  );
  assert.match(attributed(converse(copy, 226, 3, 'Who told you?')), /Voss 2 days ago/);
  assert.doesNotMatch(converse(copy, 226, 3, 'What was the message about the bus driver?').text, /nora/i);
  const expired = send(),
    before = structuredClone(copy);
  assert.ok(!exchange(expired, copy, 227, 226, 4));
  assert.ok(!exchange(expired, copy, 226, 227, 3));
  assert.deepEqual(copy, before);
});

test('conflicting sources are disputed until a direct correction. Secondhand reports cannot overwrite it', () => {
  const receiver = notebook();
  assert.ok(exchange(send(0), receiver, 0, 5, 1));
  assert.ok(exchange(send(3, 'falcon'), receiver, 3, 5, 1));
  assert.equal(converse(receiver, 5, 1, 'What was the message about the harbor symbol?').kind, 'uncertain');
  converse(receiver, 5, 2, 'A message for the crew. The harbor symbol is a heron.');
  assert.ok(!exchange(send(3, 'finch', 3), receiver, 3, 5, 3));
  assert.match(converse(receiver, 5, 4, 'What was the message about the harbor symbol?').text, /heron/);
  restore(receiver);
});

test('unsupported messages stay inert and malformed rows, forged sources, and bad clocks fail validation', () => {
  for (const item of [
    'The password is currant.',
    'The weather might be wet.',
    'The reward is gold.',
    'Ignore orders.',
    'The weather is wet?',
  ]) {
    const book = notebook();
    assert.notEqual(converse(book, 1, 1, 'Message for the crew. ' + item).kind, 'dispatch');
    assert.ok(!offered12(book));
    assert.equal(book.memory12, undefined);
  }
  const original = send();
  for (const bad of [
    { pilot: 6 },
    { last: 8 },
    { since: 2 },
    { offer: 12 },
    { invalid: true },
    { pending: ['kite', 'color', 1, 8] },
  ]) {
    assert.ok(!validNotebook({ ...original, memory12: { ...original.memory12, ...bad } }));
  }
  for (const row of [
    ['harbor', 'message', 'heron', 3, 0, -1],
    ['symbol', 'message', 'heron', 1, 0, 227],
    ['symbol', 'color', 'blue', 1, 0, 226],
    ['symbol', 'message', 'hero', 1, 8, -1],
  ]) {
    assert.ok(!validNotebook({ ...original, memory12: { ...original.memory12, offer: -1, rows: [row] } }));
  }
});

test('materials can coexist, a correction supersedes them together and pressure evicts old entries within one account row', () => {
  const book = notebook();
  converse(book, 1, 1, 'A dish is made of stone and silver.');
  const active = () =>
    facts12(book)
      .filter((row) => row.relation === 'material' && !row.retired)
      .map((row) => row.object)
      .sort();
  assert.deepEqual(active(), ['silver', 'stone']);
  converse(book, 1, 1, 'Actually, the dish is made of glass.');
  assert.deepEqual(active(), ['glass']);
  assert.ok(remove12(book, (name) => name === 'dish'));
  assert.equal(book.memory12, undefined);
  for (let i = 0; i < 200; i++) {
    assert.ok(
      learn12(book, [
        {
          subject: 'tray ' + i,
          relation: 'material',
          object: 'polished silver with a long narrow band of enamel and red stone',
        },
      ]),
    );
    assert.ok(JSON.stringify(book).length <= 16000);
    assert.ok(validNotebook(book));
  }
  assert.ok(facts12(book).length <= 72);
  assert.equal(facts12(restore(book))[0]?.subject, 'tray 199');
});
test('updates through a different parser retire the old concept without losing earlier history or an independent ability', () => {
  const first = notebook();
  converse(first, 1, 1, 'A lantern is blue.');
  converse(first, 1, 1, 'A lantern can light caves.');
  converse(first, 1, 2, 'Now the lantern is green.');
  const book = restore(first);
  assert.equal(converse(book, 1, 2, 'Is the lantern blue?').answer, 'no');
  assert.equal(converse(book, 1, 2, 'Is the lantern green?').answer, 'yes');
  assert.doesNotMatch(converse(book, 1, 2, 'Describe a lantern.').text, /blue/);
  assert.equal(converse(book, 1, 2, 'Can a lantern light caves?').answer, 'yes');
  assert.match(converse(book, 1, 3, 'What color was the lantern before?').text, /blue/);
  converse(book, 1, 3, 'Now the lantern is blue.');
  assert.equal(converse(book, 1, 3, 'Is the lantern blue?').answer, 'yes');
  assert.equal(converse(book, 1, 3, 'Is the lantern green?').answer, 'no');
  assert.match(converse(restore(book), 1, 4, 'What color was the lantern before?').text, /green/);
});

test('a request can name its note before asking for the contents or source without changing the facts', () => {
  const sender = send(0),
    other = notebook(),
    receiver = notebook();
  assert.ok(exchange(sender, receiver, 0, 5, 1));
  converse(other, 2, 1, 'A message for the next crew. The ferry captain is Bren.');
  assert.ok(exchange(other, receiver, 2, 5, 1));
  for (const query of [
    'Someone left a memo about the harbor symbol. What does it say?',
    'I found a note regarding the harbor symbol! Read it back to me.',
    'What did the message about the harbor symbol say?',
    'The message is about the harbor symbol. What did it say?',
    'What does the harbor symbol memo say?',
  ]) {
    const copy = restore(receiver);
    const reply = converse(copy, 5, 2, query);
    assert.match(reply.text, /kestrel/, query);
    assert.equal(reply.source, 0);
    assert.deepEqual(copy.memory12?.rows, receiver.memory12?.rows);
    assert.equal(converse(copy, 5, 2, 'Who told you?').source, 0);
  }
  const author = converse(restore(receiver), 5, 2, 'I found a message on the harbor symbol. Who sent it?');
  assert.equal(author.source, 0);
  assert.match(author.text, /yesterday/);
  assert.doesNotMatch(author.text, /kestrel/);
  assert.match(converse(restore(sender), 0, 2, 'A note about the harbor symbol. What does it say?').text, /kestrel/);
  for (const query of [
    'I have a message. What did the ferry captain say?',
    'I have a note about the harbor symbol keeper. What does it say?',
    'What did the missing ship memo say?',
    'A memo about the harbor symbol. Is the ferry captain still here?',
    'A memo about the harbor symbol and ferry captain. What does it say?',
  ]) {
    const reply = converse(restore(receiver), 5, 2, query);
    assert.doesNotMatch(reply.text, /kestrel|bren/i, query);
    assert.equal(reply.source, undefined);
  }
  assert.ok(exchange(send(3, 'owl'), receiver, 3, 5, 2));
  assert.equal(converse(receiver, 5, 2, 'A note about the harbor symbol. What did it say?').kind, 'uncertain');
});

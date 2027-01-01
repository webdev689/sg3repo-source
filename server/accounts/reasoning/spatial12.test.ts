import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributed, converse, exchange, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { facts12 } from './memory12.ts';

function reload(book: Notebook) {
  const copy: unknown = JSON.parse(JSON.stringify(book));
  assert.ok(validNotebook(copy));
  return copy;
}
const ask = (book: Notebook, text: string) => converse(reload(book), book.pilot, book.day + 1, text);

test('a movement retires stale location aliases without sharing the move or deleting independent abilities', () => {
  const book = notebook();
  converse(book, 6, 1, 'The courier is based in Harbour.');
  converse(book, 6, 1, 'The courier can mend sails.');
  assert.match(ask(book, 'Where is the courier?').text, /harbour/i);
  converse(book, 6, 1, 'The courier moved to the lighthouse.');
  assert.match(ask(book, 'Where is the courier?').text, /lighthouse/i);
  assert.match(ask(book, 'Please remind me where I can find the courier.').text, /lighthouse/i);
  assert.equal(ask(book, 'Can the courier mend sails?').answer, 'yes');
  assert.ok(facts12(book).some((row) => row.relation === 'location' && row.object === 'harbour' && row.retired));
  const recipient = notebook();
  exchange(book, recipient, 6, 8, 2);
  assert.doesNotMatch(JSON.stringify(reload(recipient)), /harbour|lighthouse/i);
});

test('a typed location for a container updates its contents in the existing scene without inventing a witness', () => {
  const book = notebook();
  converse(book, 6, 1, 'The marble is in the case.');
  converse(book, 6, 1, 'Nia sees the case on the bench.');
  converse(book, 6, 2, 'Turns out the case is under the shelf.');
  assert.match(ask(book, 'Where is the case?').text, /under the shelf/i);
  assert.match(ask(book, 'Where is the marble?').text, /case.*shelf/i);
  assert.match(ask(book, 'Where could I find the marble?').text, /case.*shelf/i);
  assert.match(ask(book, 'Where does Nia think the case is?').text, /bench/i);
  assert.match(ask(book, 'Where was the case before?').text, /bench/i);
  assert.match(ask(book, 'If Rae moved the case to the desk, where would the marble be?').text, /desk/i);
  assert.doesNotMatch(JSON.stringify(reload(book)), /desk/i);
});

test('hearsay and hypothetical moves leave direct knowledge alone, but observations can update it', () => {
  const book = notebook();
  converse(book, 11, 1, 'The cart is based in Dover.');
  converse(book, 11, 1, 'Ari believes the cart is in Kent.');
  assert.match(ask(book, 'Can you tell me where I can find the cart?').text, /dover/i);
  assert.match(ask(book, 'If Ari moved the cart to the beach, where would the cart be?').text, /beach/i);
  assert.ok(facts12(book).some((row) => !row.retired && row.object === 'dover'));
  converse(book, 11, 2, 'Nia sees the cart in the orchard.');
  assert.match(ask(book, 'Where could I find the cart?').text, /orchard/i);
  assert.match(ask(book, 'Where does Ari think the cart is?').text, /kent/i);
  assert.ok(facts12(book).some((row) => row.retired && row.object === 'dover'));
});

test('a dropped possession does not regain its obsolete place through an alternate question', () => {
  const book = notebook();
  converse(book, 12, 1, 'For the record, the compass is in the cave.');
  converse(book, 12, 2, 'Rae picks up the compass.');
  converse(book, 12, 2, 'Rae goes to the pier.');
  assert.match(ask(book, 'Could you tell me where I can find the compass?').text, /Rae.*pier/i);
  converse(book, 12, 3, 'Rae drops the compass.');
  assert.doesNotMatch(ask(book, 'Could you tell me where I can find the compass?').text, /cave/i);
  assert.doesNotMatch(ask(book, 'Where is the compass?').text, /cave/i);
});

test('legacy spatial concepts retain their source, stay secondhand and yield to local observations', () => {
  const sender = notebook(),
    receiver = notebook();
  converse(sender, 227, 1, 'Vesper is based in Arbour.');
  assert.ok(exchange(sender, receiver, 227, 5, 2));
  for (const phrase of ['Where is Vesper?', 'Could you tell me where Vesper is?', 'Where would I find Vesper?']) {
    const answer = ask(receiver, phrase);
    assert.match(answer.text, /arbour/i);
    assert.equal(answer.source, 227);
    assert.match(attributed(answer), /Voss/i);
    assert.doesNotMatch(
      attributed(answer, () => false),
      /Voss/i,
    );
  }
  assert.equal(receiver.memory12, undefined);
  assert.equal(receiver.extra11, undefined);
  assert.doesNotMatch(ask(receiver, 'Where is another ship?').text, /arbour/i);
  converse(receiver, 5, 3, 'Vesper moved to Cobalt.');
  assert.match(ask(receiver, 'Where would I find Vesper?').text, /cobalt/i);
  assert.doesNotMatch(JSON.stringify(reload(receiver).facts), /arbour/i);
});

test('conflicting inherited locations remain uncertain and separate from a directly observed location', () => {
  const receiver = notebook();
  for (const [id, place] of [
    [18, 'Portland'],
    [25, 'Brighton'],
  ] as const) {
    const sender = notebook();
    converse(sender, id, 1, 'Vesper is based in ' + place + '.');
    assert.ok(exchange(sender, receiver, id, 2, 1));
  }
  const answer = ask(receiver, 'Where is Vesper?');
  assert.equal(answer.kind, 'uncertain');
  assert.doesNotMatch(answer.text, /brighton|portland/i);
  converse(receiver, 2, 2, 'Vesper is in Bristol.');
  assert.match(ask(receiver, 'Where is Vesper?').text, /bristol/i);
});

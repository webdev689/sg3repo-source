import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notebook, converse, initiate, exchange, validNotebook, attributed, type Notebook } from '../commandOpen.ts';
import { cultureReport } from './culture17.ts';
const say = (book: Notebook, id: number, line: string, day = book.day || 1) => {
  const answer = converse(book, id, day, line);
  assert.ok(validNotebook(JSON.parse(JSON.stringify(book))), line);
  return answer;
};
function origin(id: number, term = 'sparks') {
  const book = notebook();
  for (const line of [
    'A wisp can float and glow.',
    'A glint can float and glow.',
    'Any patterns?',
    'Call them ' + term + '.',
  ])
    say(book, id, line);
  return book;
}
function send(from: Notebook, to: Notebook, id: number, day: number, line = 'Share the pattern.') {
  const turn = say(from, from.pilot, line, day);
  assert.equal(turn.kind, 'share', JSON.stringify(turn));
  assert.ok(exchange(from, to, from.pilot, id, day));
  assert.ok(!exchange(from, to, from.pilot, id, day));
  assert.ok(validNotebook(from) && validNotebook(to));
}
test('consensual transfer sends a definition only and deduplicates a returning source', () => {
  const one = origin(227),
    two = notebook(),
    three = notebook();
  say(one, 227, 'When I say blue rain I mean tired.');
  send(one, two, 226, 2);
  const report = say(two, 226, 'What did you hear about the pattern?');
  assert.equal(report.answer, 'sparks');
  assert.match(attributed(report), /Voss/);
  assert.doesNotMatch(
    attributed(report, () => false),
    /Voss/,
  );
  assert.doesNotMatch(JSON.stringify(two), /glint|wisp|tired|blue rain/);
  assert.equal(two.memory12, undefined);
  assert.deepEqual(two.facts.facts, []);
  assert.equal(say(two, 226, 'Adopt the shared word').kind, 'uncertain');
  assert.match(initiate(two, 226, 3)!, /sparks/);
  assert.equal(initiate(two, 226, 3), undefined);
  send(two, three, 4, 3);
  assert.equal(cultureReport(three)[0]?.origins, 1);
  assert.equal(say(three, 4, 'Share the pattern.').kind, 'share');
  assert.equal(exchange(three, one, 4, 227, 3), false);
  assert.equal(cultureReport(one)[0]?.origins, 1);
  assert.equal(cultureReport(three)[0]?.local, 0);
});
test('a second verified label competes and withdrawals propagate through stale copies', () => {
  const one = origin(1),
    two = notebook(),
    three = notebook(),
    stale = notebook();
  send(one, two, 2, 2);
  send(two, stale, 4, 3);
  say(two, 2, 'A lamp can float and glow.');
  say(two, 2, 'A lantern can float and glow.');
  assert.equal(say(two, 2, 'Call it shine.').answer, 'shine');
  send(two, three, 3, 4);
  assert.equal(cultureReport(three)[0]?.origins, 2);
  assert.match(say(three, 3, 'How many sources?').text, /2 sources/);
  send(one, two, 2, 5, 'Withdraw my endorsement.');
  send(two, three, 3, 5);
  assert.deepEqual(cultureReport(three)[0]?.ranked, [['shine', 1]]);
  assert.equal(cultureReport(three)[0]?.withdrawn, 1);
  say(stale, 4, 'Share the pattern.', 6);
  assert.equal(exchange(stale, three, 4, 3, 6), false);
  assert.equal(cultureReport(three)[0]?.origins, 1);
  assert.match(say(three, 3, 'What did you hear about the pattern?', 37).text, /out of date/);
  assert.equal(say(three, 3, 'Share the pattern.').kind, 'uncertain');
});
test('each new transfer requires a fresh request and malformed provenance is rejected', () => {
  const one = origin(1),
    two = notebook();
  say(one, 1, 'Share the pattern.');
  assert.equal(exchange(one, two, 1, 2, 5), false);
  assert.equal(two.pilot, -1);
  send(one, two, 2, 5);
  const copy = structuredClone(two);
  const row = copy.culture!.pages[0]!;
  row.votes.push(row.votes[0]!);
  assert.equal(validNotebook(copy), false);
  row.votes.pop();
  row.votes[0]![2] = 20;
  assert.equal(validNotebook(copy), false);
  assert.equal(validNotebook({ ...two, pilot: 8 }), false);
  say(two, 2, 'Forget the shared words.');
  assert.equal(two.culture, undefined);
  say(one, 1, 'Forget our chats.');
  assert.equal(one.discovery, undefined);
  assert.equal(one.culture, undefined);
});
test('repeated replays in a large contact group cap memory and retain the local voice', () => {
  const recipient = origin(0, 'azure');
  say(recipient, 0, 'Share the pattern.');
  for (let id = 1; id <= 50; id++) {
    const sender = origin(id, id % 2 ? 'sparks' : 'shine');
    send(sender, recipient, 0, id + 1);
  }
  const report = cultureReport(recipient)[0]!;
  assert.equal(report.origins, 14);
  assert.ok(JSON.stringify(recipient.culture).length <= 2400);
  assert.equal(recipient.discovery?.[0], 'azure');
  assert.ok(!report.ranked.some(([key]) => key === 'azure'));
});
test('a vocabulary changes under sustained local support, never from an unchecked echo', () => {
  const one = origin(0, 'azure');
  const next = notebook();
  send(one, next, 9, 1);
  send(origin(2, 'sparks'), one, 0, 2);
  send(origin(3, 'sparks'), one, 0, 3);
  say(one, 0, 'Share the pattern.', 4);
  assert.equal(one.discovery?.[0], 'azure');
  send(origin(4, 'sparks'), one, 0, 5);
  say(one, 0, 'Share the pattern.', 6);
  assert.equal(one.discovery?.[0], 'sparks');
  assert.equal(cultureReport(one)[0]?.origins, 4);
});

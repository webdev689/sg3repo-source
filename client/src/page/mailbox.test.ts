import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveryMail, type Letter, type MailSaid } from '../platform/mail.ts';
import { commanderStorage, forgetCommander, mailKey } from './commanderStorage.ts';
import { clearDeliveries, fileMail, openMailbox, watchMailbox } from './mailbox.ts';

function browser() {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    length: data.size,
  });
  return { storage, data };
}
const alias = 'Kestrel';
const note = deliveryMail(2, {
  alias,
  receipts: [
    { subject: 'For the watch', body: 'Thank you.', id: 'supply', credits: 10, alloy: 0, shards: 0, at: 1000 },
  ],
});
const story = (i: number): Letter => ({
  id: 'war/' + i,
  subject: 'Report',
  body: 'The Axis was driven off Tern.',
  sender: 'Galactic Command',
  at: 2000 + i,
  kind: 'conquest',
});
const report: MailSaid = { kind: 'mail', slot: 2, alias, letters: [story(1)] };

test('one mailbox per commander, slot and service with read state retained over replay, storage reload and new arrivals', () => {
  const { storage } = browser();
  const shelf = commanderStorage(storage, 2);
  let calls = 0;
  const stop = watchMailbox(shelf, alias, false, () => calls++);
  assert.equal(openMailbox(shelf, alias, false).messages.length, 0);
  assert.ok(fileMail(storage, note));
  assert.ok(fileMail(storage, note));
  assert.equal(calls, 1);
  assert.equal(openMailbox(storage, alias, false).messages.length, 0);
  assert.equal(openMailbox(shelf, alias, true).messages.length, 0);
  assert.equal(openMailbox(shelf, 'Other', false).messages.length, 0);
  const old = openMailbox(shelf, alias, false);
  assert.equal(old.messages[0]?.read, false);
  assert.ok(fileMail(storage, report));
  assert.equal(calls, 2);
  stop();
  assert.ok(old.read('dev/2/1000/supply'));
  assert.ok(!old.read('absent'));
  assert.ok(fileMail(storage, note));
  assert.deepEqual(
    openMailbox(shelf, alias, false).messages.map((mail) => [mail.id, mail.read]),
    [
      ['war/1', false],
      ['dev/2/1000/supply', true],
    ],
  );
  assert.ok(fileMail(storage, { ...report, letters: Array.from({ length: 100 }, (_entry, i) => story(i)) }));
  const messages = openMailbox(shelf, alias, false).messages;
  assert.equal(messages.length, 65);
  assert.equal(messages.at(-1)?.read, true);
  assert.doesNotMatch(shelf().getItem(mailKey(alias, true))!, /For the watch|Thank you|Credits/);
  clearDeliveries();
  assert.equal(openMailbox(shelf, alias, false).messages.length, 64);
  let restored = false;
  const close = watchMailbox(shelf, alias, false, () => {
    restored = true;
  });
  assert.ok(fileMail(storage, note));
  close();
  assert.ok(restored);
  assert.equal(openMailbox(shelf, alias, false).messages.at(-1)?.read, true);
  assert.equal(calls, 2);
  forgetCommander(shelf, alias, true);
  assert.deepEqual(openMailbox(shelf, alias, false).messages, []);
});
test('corrupt or refused storage is reported without overwriting a mailbox or granting anything', () => {
  const { storage } = browser();
  const shelf = commanderStorage(storage, 2);
  const key = mailKey(alias, true);
  shelf().setItem(key, 'broken');
  assert.equal(fileMail(storage, note), false);
  assert.equal(openMailbox(shelf, alias, false).missing, true);
  assert.equal(shelf().getItem(key), 'broken');
  const locked = (): Storage => {
    throw Error('blocked');
  };
  assert.equal(fileMail(locked, note), false);
  assert.equal(openMailbox(locked, alias, false).missing, true);
  assert.equal(fileMail(storage, { ...note, slot: 4 }), false);
});

test('leaving an account clears an open private reader and prevents a stale read from marking mail', () => {
  const { storage } = browser();
  const shelf = commanderStorage(storage, note.slot);
  assert.ok(fileMail(storage, note));
  const old = openMailbox(shelf, alias, false);
  assert.equal(old.messages.length, 1);
  const counts: number[] = [];
  const stop = watchMailbox(shelf, alias, false, () => counts.push(openMailbox(shelf, alias, false).messages.length));
  clearDeliveries();
  assert.deepEqual(counts, [0]);
  assert.ok(!old.read(note.letters[0]!.id));
  assert.ok(fileMail(storage, note));
  assert.deepEqual(counts, [0, 1]);
  assert.equal(openMailbox(shelf, alias, false).messages[0]?.read, false);
  stop();
  clearDeliveries();
});

test('a full previous delivery shelf cannot hide the latest authenticated commander snapshot', () => {
  const { storage } = browser();
  const shelf = commanderStorage(storage, note.slot);
  assert.ok(fileMail(storage, report));
  const receipts = Array.from({ length: 128 }, (_entry, index) => ({
    id: 'past-' + index,
    subject: 'Earlier account',
    body: 'Archive',
    credits: 0,
    shards: 0,
    alloy: 0,
    at: 2000 + index,
  }));
  assert.ok(fileMail(storage, deliveryMail(note.slot, { alias, receipts })));
  clearDeliveries();
  assert.ok(fileMail(storage, note));
  assert.deepEqual(
    openMailbox(shelf, alias, false).messages.map(({ subject }) => subject),
    ['Report', 'For the watch'],
  );
  assert.ok(!fileMail(storage, { ...note, slot: 1 }));
  assert.ok(!fileMail(storage, { ...note, letters: [...note.letters, ...note.letters] }));
  clearDeliveries();
});

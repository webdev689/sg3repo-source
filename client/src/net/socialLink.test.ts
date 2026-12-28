import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { READ_MS, SocialLink, tiesOf } from './socialLink.ts';

/** Accounts that the test answers, one ask at a time. */
function asking() {
  const clock = new HandClock();
  const asks: { ask: string | null; answer: (body: Record<string, unknown> | string) => void; fail: () => void }[] = [];
  const social = (ask?: { ask: string; name: string }) =>
    new Promise<Record<string, unknown> | string>((answer, fail) => {
      asks.push({ ask: ask ? `${ask.ask} ${ask.name}` : null, answer, fail: () => fail(new Error('down')) });
    });
  const accounts = { social, revision: 0 };
  return { clock, asks, accounts, link: new SocialLink(accounts, clock) };
}

test('the accounts’ answer is taken with nothing of another shape in it', () => {
  const ties = tiesOf({
    username: 'Rey',
    friends: [{ name: 'Sol', online: true, city: 'open' }, { name: 'Tor', online: 1, city: 'moon' }, { name: 7 }, null],
    asking: ['Cal', '', 4],
    company: { leader: 'Rey', members: [{ name: 'Sol', online: true, city: 'full' }] },
    invites: 'Cal',
  });
  assert.deepEqual(ties, {
    username: 'Rey',
    friends: [
      { name: 'Sol', online: true, city: 'open' },
      { name: 'Tor', online: false, city: null },
    ],
    asking: ['Cal'],
    asked: [],
    company: { leader: 'Rey', members: [{ name: 'Sol', online: true, city: 'full' }] },
    invites: [],
    invited: [],
    blocked: [],
  });
  assert.equal(tiesOf({ username: null }).username, null);
});

test('friends are read each half minute the page is shown, and at once as it is shown again', async () => {
  const { clock, asks, link } = asking();
  link.shown(false);
  assert.equal(asks.length, 0, 'nothing before the first read');
  link.read();
  asks[0]!.answer({ username: 'Rey' });
  await settled();
  clock.advance(READ_MS);
  assert.equal(asks.length, 2);
  asks[1]!.fail();
  await settled();
  assert.equal(link.ties?.username, 'Rey', 'a read that fails leaves the last one');
  link.shown(true);
  clock.advance(READ_MS);
  assert.equal(asks.length, 2);
  link.shown(false);
  assert.equal(asks.length, 3);
  assert.equal(clock.waiting, 1);
});

test('a guest is not asked after again until something may have named them', async () => {
  const { clock, asks, link } = asking();
  link.read();
  asks[0]!.answer({ username: null });
  await settled();
  clock.advance(READ_MS);
  assert.equal(asks.length, 1);
  link.read();
  assert.equal(asks.length, 2);
});

test('an ask answered after a read made later is still told: how things stand is read again', async () => {
  const { asks, link } = asking();
  const done = link.ask('request', 'Sol');
  link.read();
  asks[1]!.answer({ username: 'Rey' });
  await settled();
  asks[0]!.answer({ username: 'Rey', asked: ['Sol'] });
  await settled();
  asks[2]!.answer({ username: 'Rey', asked: ['Sol'] });
  assert.equal(await done, null);
  assert.deepEqual(link.ties?.asked, ['Sol']);
});

test('an answer that comes after a newer one is no news, and a refusal changes nothing', async () => {
  const { asks, link } = asking();
  link.read();
  const done = link.ask('request', 'Sol');
  asks[1]!.answer({ username: 'Rey', asked: ['Sol'] });
  assert.equal(await done, null);
  asks[0]!.answer({ username: 'Rey' });
  await settled();
  assert.deepEqual(link.ties?.asked, ['Sol']);
  const refused = link.ask('request', 'Nobody');
  assert.equal(asks[2]!.ask, 'request Nobody');
  asks[2]!.answer('No player has that username.');
  assert.equal(await refused, 'No player has that username.');
  assert.deepEqual(link.ties?.asked, ['Sol']);
});

test('a session change hides the previous roster and rejects replies from the old account', async () => {
  const { asks, link, accounts } = asking();
  link.read();
  asks[0]!.answer({ username: 'Rey', blocked: ['Ace'] });
  await settled();
  assert.equal(link.ties?.username, 'Rey');
  const old = link.ask('block', 'Jax');
  accounts.revision++;
  assert.equal(link.ties, null);
  asks[1]!.answer({ username: 'Rey', blocked: ['Ace', 'Jax'] });
  assert.equal(await old, 'Account changed. Try again.');
  assert.equal(link.ties, null);
  link.read();
  asks[2]!.answer({ username: 'Pax' });
  await settled();
  assert.deepEqual(link.ties, tiesOf({ username: 'Pax' }));
});

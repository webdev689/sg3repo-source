import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Paused } from '../platform/messages.ts';
import type { CrewBook } from './crewBook.ts';
import { openPage } from './deskPageForTests.ts';
import type { SocialDesk } from './socialDesk.ts';
import { solRelay } from './solRelay.ts';

test('a crew the accounts refuse is told of on the terminal, its memorials and its mailbox', async () => {
  const page = openPage();
  const panel = Object.assign(document.body, { classList: { add: () => {}, remove: () => {} } });
  let refuse = (_why: Error) => {};
  const book: CrewBook = {
    open: () => {
      throw Error('not said yet');
    },
    ask: () => new Promise((_done, failed) => (refuse = failed)),
    ...{ watch: () => () => {}, now: () => 0, titles: () => null },
  };
  const social = { heard: () => {}, subscribe: () => () => {}, snapshot: () => ({}) } as unknown as SocialDesk;
  const storage = () => ({ getItem: () => null }) as unknown as Storage;
  const run = { alias: 'Mariner', online: true, context: 'city', terminal: { outfits: [] } } as unknown as Paused;
  const relay = solRelay({ panel, run, book, social, storage, sound: () => {}, voice: () => {}, choose: () => {} });
  const words = (selector: string) => page.find(selector).textContent;

  assert.equal(words('#rlCount'), 'No messages');
  page.find('[data-key="2"]').click();
  assert.equal(words('h3'), 'Loading records…');
  refuse(Error('The accounts did not answer.'));
  await new Promise(setImmediate);
  assert.equal(words('h3'), 'Records unavailable');
  page.find('#rlBack').click();
  assert.equal(words('#rlCount'), 'Unavailable');
  page.find('[data-key="3"]').click();
  assert.deepEqual([words('h3'), words('p')], ['Mailbox unavailable', 'The accounts did not answer.']);
  relay.dispose();
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AccountSaid } from '../platform/accountMessages.ts';
import { AccountPart, accountRows } from './accountPart.ts';
import { recordKeys } from './menuKeys.ts';
import { pausedCard } from './menuPauseText.ts';
import type { Choice } from '../platform/messages.ts';
import { freshPrefs } from '../platform/preferences.ts';
import { pausedAt } from './pausedForTests.ts';

const named: AccountSaid = { username: 'Mariner', discord: false, hasPassword: true, asksPassword: true };
const has = (account: AccountSaid) => {
  const rows = accountRows(account);
  return ['acOut', 'acDiscord', 'acNow', 'acNew', 'acEverywhere', 'acDelete'].filter((id) =>
    new RegExp(`<(button|input)[^>]* id="${id}"`).test(rows),
  );
};

test('each account is offered what it can do, and the password is asked only where there is one to show', () => {
  assert.deepEqual(has(named), ['acOut', 'acDiscord', 'acNow', 'acNew', 'acEverywhere', 'acDelete']);
  assert.deepEqual(has({ ...named, discord: true }), ['acOut', 'acNow', 'acNew', 'acEverywhere', 'acDelete']);
  const byDiscord = { ...named, discord: true, asksPassword: false };
  assert.deepEqual(has(byDiscord), ['acOut', 'acNew', 'acEverywhere', 'acDelete'], 'a forgotten password is set anew');
  assert.match(accountRows({ ...byDiscord, hasPassword: false }), />Set password</);
  // Signed out, a guest could not come back: only this browser reaches it.
  assert.deepEqual(has({ username: null, discord: false, hasPassword: false, asksPassword: false }), [
    'acDiscord',
    'acDelete',
  ]);
});

test("the player's name is words, never markup", () => {
  assert.match(accountRows({ ...named, username: '<b>' }), /&lt;b&gt;/);
});

test('Settings has an Account section online, and none in a game played alone', () => {
  const online = pausedCard(pausedAt('outskirts', { online: true }), freshPrefs(false));
  assert.match(online, /id="stPick-account"/);
  assert.match(online, /<div id="account"><\/div>/);
  assert.doesNotMatch(pausedCard(pausedAt('orbit'), freshPrefs(false)), /stPick-account/);
});

test("in Settings' password every letter is typed, and Escape still leaves", () => {
  const done: string[] = [];
  const menu = {
    ...{ panel: {} as HTMLElement, route: 'paused', pauseTab: 3, firstPauseTab: 1 },
    pauseSelect: () => done.push('tab'),
    back: () => done.push('back'),
    resume: () => done.push('resume'),
    changed: () => done.push('changed'),
  };
  const press = (key: string, type: string) => {
    let stopped = false;
    const event = { key, target: { type }, preventDefault: () => (stopped = true), stopPropagation: () => undefined };
    recordKeys(menu, event as unknown as KeyboardEvent);
    return stopped;
  };
  for (const letter of ['q', 'E', 'u', 'm', 'p', 'i', ' ', '7']) assert.equal(press(letter, 'password'), false, letter);
  assert.deepEqual(done, []);
  press('Escape', 'password');
  press('q', 'button');
  assert.deepEqual(done, ['resume', 'tab']);
});

test('an account is deleted by a key held to the end, never by one a Mac does not say was let go', () => {
  const press = { key: 'Enter' },
    command = { key: 'Meta', metaKey: true };
  for (const [keys, deleted] of [
    [[press], 1],
    [[press, command], 0],
    [[{ ...press, metaKey: true }], 0],
  ] as const) {
    const asked: Choice[] = [];
    const page = { activeElement: null, getElementById: () => null };
    const button: Record<string, unknown> = { ownerDocument: page, style: { setProperty() {} } };
    const part = {
      ...{ ownerDocument: page, contains: () => false, innerHTML: '', insertAdjacentHTML() {} },
      querySelector: (query: string) => ({ '#acDelete': button, '#acSaid': { toggleAttribute() {} } })[query] ?? null,
    };
    const account = new AccountPart(part as unknown as HTMLElement, (choice) => asked.push(choice));
    account.heard({ username: null, discord: true, hasPassword: false, asksPassword: false }, '');
    for (const key of keys) (button['onkeydown'] as (event: unknown) => void)(key);
    for (let now = 0; now < 3000; now += 100) account.frame(now, false);
    assert.equal(asked.length, deleted, JSON.stringify(keys));
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { soloRoster, type SocialHost, type SocialResult, type SocialSnapshot } from '../platform/social.ts';
import { openPage, settled } from './deskPageForTests.ts';
import { wireSocial } from './menuForms.ts';
import { socialDialog, socialPanel } from './socialPanel.ts';

const base = soloRoster('Kestrel', 'orbit', 'Iron Vow');
const peer = { id: '@Rey', name: 'Harrow', online: true, company: true };
const service = { name: 'Rey', faction: 'Jovian Syndicate', missions: 7, wins: 4, kills: 25, rescues: 3 };
const remote = '[data-group="game"] button[data-player="@Rey"]';

function social(inspectId?: string) {
  const page = openPage();
  page.body.innerHTML =
    '<div id="pause"><button id="pauseTab2">Social</button><div id="pauseView2">' +
    socialPanel() +
    '</div>' +
    socialDialog() +
    '</div>';
  const calls: string[][] = [];
  const now: SocialSnapshot = {
    ...base,
    account: 'named',
    game: [...base.game, peer],
    friends: [peer],
    leads: true,
    ...(inspectId && { inspectId }),
  };
  const state = { now, read: (): SocialResult | Promise<SocialResult> => ({ ok: true }) };
  const host: SocialHost = {
    snapshot: () => state.now,
    act(action, id) {
      calls.push([action, id]);
      if (action === 'leave') state.now = { ...base, account: 'named' };
      if (action === 'inspect' && id) return state.read();
      return { ok: true };
    },
  };
  const wired = wireSocial(page.find('#pause') as unknown as HTMLElement, host, now);
  return { page, calls, state, ...wired };
}

test('only the own card offers Leave Company and it cannot fire twice', async () => {
  const { page, calls } = social();
  page.find('button[data-self]').click();
  assert.ok(page.find('#soCard').open);
  assert.equal(page.querySelectorAll('#soBody button').length, 1);
  assert.match(page.find('#soBody').textContent, /Union membership stays unchanged/);
  page.find('button[data-social-action="leave"]').click();
  page.find('button[data-social-action="leave"]').click();
  await settled();
  assert.deepEqual(calls, [['leave', base.selfId]]);
  assert.match(page.find('#soBody').textContent, /You left the Company/);
  assert.equal(page.querySelector('button[data-self]'), null);
  page.find('#soClose').click();
  await settled();
  assert.ok(page.activeElement === page.find('#pauseTab2'));
});

test('selecting another player opens actions, Inspect reads that account and Back releases it', async () => {
  const { page, calls, state, refresh } = social();
  page.find(remote).click();
  assert.deepEqual(calls, []);
  assert.equal(page.querySelector('button[data-social-action="leave"]'), null);
  page.find('button[data-profile]').click();
  state.now = { ...state.now, game: [...base.game, { ...peer, service }] };
  await settled();
  assert.deepEqual(calls, [['inspect', peer.id]]);
  assert.match(page.find('#soBody').textContent, /7 missions/);
  assert.equal(page.querySelector('button[data-social-action]'), null);
  assert.ok(page.activeElement === page.find('button[data-profile]'));
  page.find('button[data-profile]').click();
  refresh();
  assert.deepEqual(calls, [
    ['inspect', peer.id],
    ['inspect', ''],
  ]);
  assert.doesNotMatch(page.find('#soBody').textContent, /7 missions/);
  page.press('Escape');
  await settled();
  assert.ok(page.activeElement === page.find(remote));
});

test('a direct Inspect opens the record and a late answer cannot replace the next card', async () => {
  const { page, calls, state } = social(peer.id);
  let reply!: (result: SocialResult) => void;
  state.read = () =>
    new Promise((resolve) => {
      reply = resolve;
    });
  await settled();
  assert.match(page.find('#soBody').textContent, /Reading service record/);
  page.find('#soClose').click();
  page.find('button[data-self]').click();
  reply({ ok: false, reason: 'Old reply' });
  await settled();
  assert.deepEqual(calls, [
    ['inspect', peer.id],
    ['inspect', ''],
  ]);
  assert.doesNotMatch(page.find('#soBody').textContent, /Old reply/);
  assert.ok(page.find('button[data-social-action="leave"]'));
});

test('a block during Inspect removes both cached details and record controls', async () => {
  const { page, calls, state, refresh } = social();
  page.find(remote).click();
  page.find('button[data-profile]').click();
  state.now = { ...state.now, game: [...base.game, { ...peer, service }], friends: [{ ...peer, blocked: true }] };
  refresh();
  await settled();
  assert.deepEqual(calls, [
    ['inspect', peer.id],
    ['inspect', ''],
  ]);
  assert.doesNotMatch(page.find('#soBody').textContent, /7 missions/);
  assert.equal(page.querySelector('button[data-profile]'), null);
});

test('an offline profile switches to working Unblock actions if the relationship changes', async () => {
  const { page, calls, state, refresh } = social();
  const away = { ...peer, online: false, company: false };
  state.now = { ...state.now, game: base.game, friends: [away] };
  refresh();
  page.find('[data-group="friends"] button[data-player="@Rey"]').click();
  page.find('button[data-profile]').click();
  assert.deepEqual(calls, []);
  state.now = { ...state.now, friends: [{ ...away, blocked: true }] };
  refresh();
  page.find('button[data-social-action="unblock"]').click();
  await settled();
  assert.deepEqual(calls, [['unblock', peer.id]]);
});

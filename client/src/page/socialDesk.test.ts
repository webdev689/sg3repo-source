import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Choice } from '../platform/messages.ts';
import { soloRoster } from '../platform/social.ts';
import { SocialDesk } from './socialDesk.ts';

test('each ask is sent numbered, and answered by its number, whichever answer comes first', async () => {
  const sent: Choice[] = [];
  const desk = new SocialDesk((choice) => sent.push(choice));
  const [first, second] = [desk.act('request', '@Rey'), desk.act('invite', '@Sol')];
  assert.deepEqual(sent, [
    { kind: 'social', ask: 1, action: 'request', id: '@Rey' },
    { kind: 'social', ask: 2, action: 'invite', id: '@Sol' },
  ]);
  desk.heard({ kind: 'socialAnswer', ask: 2, refused: 'Your Company is full.' });
  desk.heard({ kind: 'socialAnswer', ask: 1, refused: null });
  desk.heard({ kind: 'socialAnswer', ask: 9, refused: null });
  assert.deepEqual([await first, await second], [{ ok: true }, { ok: false, reason: 'Your Company is full.' }]);
});

test('the tab follows who the game says is there until it closes', () => {
  const desk = new SocialDesk(() => undefined);
  let updates = 0;
  const closed = desk.subscribe(() => void updates++);
  const social = soloRoster('Kestrel', 'space', 'Sol Court');
  desk.heard({ kind: 'roster', social });
  assert.equal(desk.snapshot(), social);
  closed();
  desk.heard({ kind: 'roster', social });
  assert.equal(updates, 1);
});

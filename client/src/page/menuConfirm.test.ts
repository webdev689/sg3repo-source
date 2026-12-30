import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breaches } from '../../../tools/words/breaches.ts';
import { deployedAt } from './pausedForTests.ts';
import { firstOf } from './menuFirst.ts';
import { confirmCard, openWelcome } from './menuConfirm.ts';

test('leaving a mission is asked first, with what it costs the player and what becomes of their Starfarers', () => {
  const asked = (alone: boolean) => confirmCard({ kind: 'clear', leaves: { to: 'saveTitle', alone } });
  for (const card of [asked(true), asked(false)]) {
    assert.match(card, /Leave the mission\?.*You give up mission pay and everything in your field packs/s);
    assert.match(card, /id="keep" class="primary".*id="erase"[^>]*>Leave</s, 'Cancel is the button it opens on');
  }
  assert.match(asked(true), /down is left behind\. Anyone with an enemy near comes back injured/);
  assert.match(asked(false), /fight on with the squad/);
});

test('a settings reset over a live mission never says the game is paused', () => {
  const reset = confirmCard({ kind: 'clear' });
  assert.match(reset, /Reset settings\?.*default settings on this device.*campaign progress/s);
  assert.doesNotMatch(reset, /paused/i);
  assert.match(reset, /id="keep" class="primary".*id="erase"[^>]*>Reset</s);
});

test('a live countdown follows the squad into Leave and Reset confirmations', () => {
  const run = deployedAt('operation', { shared: true, returnIn: '6 s' });
  for (const leaves of [undefined, { to: 'saveTitle' as const, alone: false }]) {
    const ask = { kind: 'clear' as const, ...(leaves && { leaves }) };
    assert.match(confirmCard(ask, run), /data-return data-live>Return to mission area · 6 s</);
    assert.match(confirmCard(ask, { ...run, returnIn: null }), /data-live>Mission live</);
    assert.doesNotMatch(confirmCard(ask, { ...run, alone: true }), /data-live/);
  }
});

test('the first arrival thanks the player and offers two explicit choices', () => {
  const panel = { innerHTML: '' } as HTMLElement;
  const actions = new Map<string, () => void>();
  const choices: unknown[] = [];
  openWelcome({
    panel,
    click: (id, act) => actions.set(id, act),
    choose: (choice) => choices.push(choice),
  });
  assert.match(panel.innerHTML, /role="dialog" aria-modal="true"/);
  assert.match(panel.innerHTML, /Welcome to Sol Court.*Thank you for playing Stargrim.*development/s);
  assert.match(panel.innerHTML, /Raum.*Axis.*Lattice/s);
  assert.match(
    panel.innerHTML,
    /First Watch.*Shard Atelier.*envoy.*vessel.*gear.*ordnance.*firing range.*Galaxy map.*landing sites.*Intel/s,
  );
  assert.match(panel.innerHTML, /No purchase or flight required.*Replay in Settings under Gameplay/s);
  assert.match(panel.innerHTML, />Start tutorial<\/button>/);
  assert.match(panel.innerHTML, />Skip tutorial<\/button>/);
  for (const [, text] of panel.innerHTML.matchAll(/<(?:p|span)[^>]*>([^<]+)<\//g)) {
    for (const sentence of text!.split(/(?<=\.)\s+/))
      assert.deepEqual(breaches({ text: sentence, kind: 'message' }), [], sentence);
  }
  assert.equal(firstOf({ kind: 'welcome' }), 'beginWatch');
  assert.deepEqual(choices, []);
  for (const [id, guide] of [
    ['beginWatch', true],
    ['exploreCourt', false],
  ] as const) {
    assert.ok(panel.innerHTML.includes('id="' + id + '"'));
    actions.get(id)!();
    assert.deepEqual(choices.pop(), { kind: 'welcome', guide });
  }
});

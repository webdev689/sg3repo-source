import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmCard } from './menuConfirm.ts';

test('leaving a mission is asked first, with what it costs the player and what becomes of their Starfarers', () => {
  const asked = (alone: boolean) => confirmCard({ kind: 'clear', leaves: { to: 'saveTitle', alone } });
  for (const card of [asked(true), asked(false)]) {
    assert.match(card, /Leave the mission\?.*You give up mission pay and everything in your field packs/s);
    assert.match(card, /id="keep" class="primary".*id="erase"[^>]*>Leave</s, 'Cancel is the button it opens on');
  }
  assert.match(asked(true), /down is left behind\. Anyone with an enemy near comes back injured/);
  assert.match(asked(false), /fight on with the squad/);
  assert.match(confirmCard({ kind: 'clear' }), /Reset settings\?/);
});

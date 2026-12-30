import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recruitCalls } from '../../shared/crew/recruitIdentity.ts';
import { callsignOf } from './names.ts';

test('every generated base callsign can be shared over the room connection', () => {
  for (const call of recruitCalls) {
    assert.equal(callsignOf(call), call);
    assert.equal(callsignOf(call + '-2'), call + '-2');
  }
});

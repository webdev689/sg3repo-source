import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountOf } from './mount.ts';

test('a gun is had in the chase for as long as its step lasts, and on open ground for as long as they are at it', () => {
  const sights = { heat: 0, overheated: false } as never as Omit<NonNullable<ReturnType<typeof mountOf>>, 'id'>;
  const chase = { ...sights, ride: 4 } as never;
  assert.equal(mountOf({ step: 'chase', pursuit: chase })?.id, 4);
  assert.equal(mountOf({ step: 'operation', pursuit: chase }), undefined, 'the chase is over');
  assert.equal(mountOf({ step: 'operation', conquest: { ride: { ...sights, id: 7 } } })?.id, 7);
  assert.equal(mountOf({ step: 'operation', conquest: {} }), undefined, 'on foot');
  assert.equal(mountOf({ step: 'operation' }), undefined);
});

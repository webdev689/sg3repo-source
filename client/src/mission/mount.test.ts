import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mastiffDue, mountOf } from './mount.ts';
import { PIECE } from './ordnance/clock.ts';

test('a gun is had in the chase for as long as its step lasts, and on open ground for as long as they are at it', () => {
  const sights = { heat: 0, overheated: false } as never as Omit<NonNullable<ReturnType<typeof mountOf>>, 'id'>;
  const chase = { ...sights, ride: 4 } as never;
  assert.equal(mountOf({ step: 'chase', pursuit: chase })?.id, 4);
  assert.equal(mountOf({ step: 'operation', pursuit: chase }), undefined, 'the chase is over');
  assert.equal(mountOf({ step: 'operation', ride: { ...sights, id: 7 } as never })?.id, 7);
  assert.equal(mountOf({ step: 'operation' }), undefined, 'on foot');
});

test('a Mastiff is made ready for as soon as one is brought, called down or on its way to an army', () => {
  const due = (run: object) => mastiffDue(run);
  const drop = (frame: string) => [{ frame }];
  const sent = (frame: string) => ({ conquest: { armour: { falls: drop(frame) } } });
  for (const run of [{}, { brought: [{ slot: PIECE.artillery }] }, { falls: drop('panther') }, sent('panther')])
    assert.equal(due(run), false, JSON.stringify(run));
  for (const run of [
    ...[PIECE.mastiff, PIECE.mastiffAuto, PIECE.mastiffCannon, PIECE.mastiffLauncher].map((slot) => ({
      brought: [{ slot }],
    })),
    { falls: drop('mastiff') },
    sent('mastiff'),
  ])
    assert.equal(due(run), true, JSON.stringify(run));
});

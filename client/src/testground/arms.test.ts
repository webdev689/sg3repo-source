import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armed, readArms } from '../rules/combat.ts';
import { standingAt } from '../rules/walker.ts';
import { armsOf, carriedBy } from './arms.ts';

const STOWED = readArms(armed(standingAt(0, 0, 0, 0)));

test('a draw under way plays as its move, the weapon coming to hand, the other stowed', () => {
  const drawing = armsOf({ ...STOWED, wanted: 'blade', moving: { weapon: 'blade', draw: true, progress: 0.25 } });
  assert.deepEqual(
    [drawing.ready, drawing.shown, drawing.act],
    ['none', 'blade', { move: 'blade_draw', progress: 0.25 }],
  );
  assert.deepEqual(
    carriedBy(drawing).map(({ weapon, carry }) => [weapon.held, carry]),
    [
      ['blade', 'moving'],
      ['rifle', 'stowed'],
    ],
  );
});

test('a holster plays as its move, and a weapon in hand with none under way is held and ready', () => {
  const holstering = {
    ...STOWED,
    wanted: 'rifle',
    hand: 'blade',
    moving: { weapon: 'blade', draw: false, progress: 0.5 },
  } as const;
  assert.deepEqual(armsOf(holstering).act, { move: 'blade_holster', progress: 0.5 });
  const held = armsOf({ ...STOWED, wanted: 'rifle', hand: 'rifle', ready: 'rifle' });
  assert.deepEqual(
    [held.ready, held.act, held.carryOf('rifle'), held.carryOf('blade')],
    ['rifle', null, 'held', 'stowed'],
  );
});

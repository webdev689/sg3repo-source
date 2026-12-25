import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { HOLD, pads } from './missionForTests.ts';

test('the pads are open only while whoever leads has the mission locked in, wherever they are', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { at: 'console', locked: false, flight: HOLD }),
    ben = await arrives('ben', { ready: true });
  pass(5);
  assert.deepEqual([ben.rally!.planned?.at, ben.rally!.locked, ben.rally!.count], [HOLD.at, false, null]);
  assert.deepEqual(
    ben.rally!.commanders.map(({ name, at }) => [name, at]),
    [
      ['Harrow', 'console'],
      ['Quill', 'pads'],
    ],
    'whoever leads is told of first, wherever they are',
  );
  ada.says({ at: 'pads', ready: true });
  pass(5);
  assert.deepEqual([ada.rally!.locked, ada.rally!.start], [false, null], 'being there is not enough');
  ada.says({ at: 'vessel', locked: true, ready: false });
  pass(1);
  assert.deepEqual([ben.rally!.locked, ben.rally!.count], [true, null], 'and nobody goes without whoever leads');
  ada.says({ at: 'pads', ready: true });
  pass(0.2);
  assert.equal(ben.rally!.count, 3);
  ada.says({ at: 'console', locked: false });
  pass(5);
  assert.deepEqual([ben.rally!.locked, ben.rally!.count, ben.rally!.start], [false, null, null], 'a change shuts them');
});

test('a lock holds while whoever leads is away or has yet to say again, and goes with its mission', async () => {
  const { arrives, pass, gone, over } = pads();
  const ada = await arrives('ada', { at: 'vessel', locked: true, flight: HOLD }),
    ben = await arrives('ben');
  pass(0.1);
  gone(ada);
  pass(0.1);
  assert.deepEqual([ben.rally!.planned?.at, ben.rally!.locked], [HOLD.at, true]);
  const back = await arrives('ada', { at: 'pads', locked: false, flight: null });
  pass(0.1);
  assert.equal(ben.rally!.locked, true, 'one at the pads who names no mission goes on from the one there is');
  for (const page of [back, ben]) page.says({ ready: true });
  pass(3.2);
  for (const page of [back, ben]) page.lands();
  pass(1);
  over.how = true;
  pass(6);
  assert.deepEqual([ben.rally!.planned, ben.rally!.locked, ben.rally!.start], [null, false, null]);
});

test('a commander who names nobody goes down with their crew’s own squad', async () => {
  const crew = crewOf(3, 'Harrow'),
    { arrives, pass } = pads({ ada: crew }),
    { squad, soldiers } = crew.crew();
  const ada = await arrives('ada', { flight: HOLD, squad: [], ready: true });
  pass(3.2);
  assert.deepEqual(
    ada.rally!.start!.soldiers.map(({ name }) => name),
    squad.flatMap((id) => soldiers.filter((soldier) => soldier.id === id).map(({ name }) => name)),
  );
});

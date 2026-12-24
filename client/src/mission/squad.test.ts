import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fall } from '../rules/squad.ts';
import { carries, handsFull, ownCarry, stance } from './squad.ts';
import type { Run } from './run.ts';

const body = (x: number) => ({ x, z: 0, y: 1.6, yaw: 0, pitch: 0 });
const fall = (state: Fall['state'], by: number | null, age = 1): Fall => ({ state, by, age });
/** Three soldiers in a row, the player on the first pad. */
function squadOf(...falls: (Fall | null)[]) {
  const [me = null, ...rest] = falls;
  const mates = [1, 2].map((slot) => ({ slot, p: body(slot), fall: rest[slot - 1] ?? null }));
  return { p: body(0), squad: { me: 0, fall: me, mates } } as unknown as Run;
}

test('a carry is known by whoever does it, the player among them or not', () => {
  assert.deepEqual(carries(squadOf()), []);
  assert.equal(ownCarry({ p: body(0) } as unknown as Run), undefined, 'a soldier alone has nobody to carry');
  const mine = squadOf(null, fall('carry', 0));
  assert.deepEqual(
    carries(mine).map(({ by, slot, carrier, lying }) => [by, slot, carrier.x, lying.x]),
    [[0, 1, 0, 1]],
  );
  assert.equal(ownCarry(mine)!.action.phase, 'carry');
  const theirs = squadOf(null, fall('lift', 2));
  assert.equal(carries(theirs).length, 1);
  assert.equal(ownCarry(theirs), undefined);
  assert.equal(ownCarry(squadOf(fall('lower', 1)))!.by, 1, 'the player is the one carried');
  for (const waits of [fall('down', null), fall('revive', 0)]) assert.deepEqual(carries(squadOf(null, waits)), []);
});

test('the player is down, on one knee over somebody, or on their feet, and only then with their hands free', () => {
  const cases: [Run, string, boolean][] = [
    [squadOf(), 'stands', false],
    [squadOf(null, fall('down', null)), 'stands', false],
    [squadOf(null, fall('revive', 1), fall('revive', 0)), 'kneels', true],
    [squadOf(null, fall('revive', 2)), 'stands', false],
    [squadOf(null, fall('carry', 0)), 'stands', true],
    [squadOf(fall('revive', 1)), 'down', true],
  ];
  for (const [run, how, full] of cases) assert.deepEqual([stance(run), handsFull(run)], [how, full]);
});
